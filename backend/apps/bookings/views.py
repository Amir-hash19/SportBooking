import logging
from datetime import date as date_type
from datetime import datetime, timedelta, time
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter
from rest_framework import filters, status
from rest_framework.generics import (
    CreateAPIView,
    ListAPIView,
    ListCreateAPIView,
    RetrieveAPIView,
    UpdateAPIView,
    RetrieveUpdateDestroyAPIView
)
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from backend.apps.accounts.permissions import IsComplexManager, IsProfileComplete, IsSuperAdmin, IsPitchOwner
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken, TokenError

from . import serializers
from backend.apps.venues.models import Pitch, PitchSchedule
from .models import Booking


from backend.apps.venues.visibility import visible_pitches
from .serializers import BookingCreateSerializer, BookingDetailSerializer, PaymentSerializer
from .services import (
    BookingConflictError,
    BookingValidationError,
    cancel_booking,
    create_booking,
    get_available_slots,
    process_mock_payment,
)
from .filters import AdminBookingFilter


logger = logging.getLogger(__name__)


def log_admin_booking_action(
    request,
    *,
    event,
    action,
    booking_id,
    previous_status,
    new_status,
):
    """Log a privileged booking action without personal or payment data."""
    logger.info(
        "Admin booking management action",
        extra={
            "event": event,
            "admin_id": getattr(request.user, "id", None),
            "booking_id": booking_id,
            "action": action,
            "previous_status": previous_status,
            "new_status": new_status,
            "timestamp": timezone.now().isoformat(),
        },
    )


# Administrative transitions are intentionally narrow. Confirming a booking
# requires a verified payment via process_mock_payment(); a SuperAdmin must not
# be able to bypass that rule. Cancelling a confirmed booking would require a
# refund workflow that does not exist in this codebase.
ADMIN_BOOKING_TRANSITIONS = {
    "pending": {"cancelled", "expired"},
}



from drf_spectacular.utils import (
    extend_schema,
    OpenApiExample,
    OpenApiResponse,
)

from drf_spectacular.utils import extend_schema
    

class PitchAvailableSlotsAPIView(APIView):
    """
    Return available time slots for a publicly discoverable pitch on a given
    date. Query params: `date` (YYYY-MM-DD), `slot` (minutes, default 60).

    Dates and slot times use the project timezone (``TIME_ZONE``, UTC by
    default). Past dates return HTTP 200 with an empty ``slots`` list; past
    slots on the current date are omitted. Ineligible pitches return HTTP 404.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
            summary="check availible pitch for booking.",
            description="users can check the available pitch."
    )
    def get(self, request, pitch_id):
        date_str = request.query_params.get("date")
        slot_minutes = request.query_params.get("slot", 60)

        if not date_str:
            return Response({"detail": "date must be given. (YYYY-MM-DD)"}, status=400)

        try:
            booking_date = date_type.fromisoformat(date_str)
            slot_minutes = int(slot_minutes)
        except ValueError:
            return Response({"detail": "data or slot is invalid."}, status=400)

        if not 1 <= slot_minutes <= 480:
            return Response(
                {"detail": "slot must be between 1 and 480 minutes."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        pitch = visible_pitches().select_related("venue").filter(id=pitch_id).first()
        if pitch is None:
            return Response({"detail": "pitch did not find."}, status=404)

        slots = get_available_slots(pitch, booking_date, slot_minutes)

        return Response({
            "pitch_id": pitch_id,
            "date": date_str,
            "slot_minutes": slot_minutes,
            "slots": slots,
        })




class BookingPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 50


class BookingListCreateView(ListCreateAPIView):
    """
    List the authenticated user's bookings or create a new one.
    Creation returns 409 on time conflict or an existing pending booking.
    """
    permission_classes = [IsAuthenticated]
    pagination_class = BookingPagination
    ordering = ["-created_at"]
    ordering_fields = [
        "booking_date",
        "start_time",
        "end_time",
        "created_at",
        "status",
        "total_price",
        "pitch",
        "pitch__pitch_name",
        "pitch__sport_type",
        "pitch__venue__venue_name",
        "payment__status",
        "payment__amount",
    ]

    def get_queryset(self):
        queryset = (
            Booking.objects.select_related("pitch__venue", "payment")
            .prefetch_related("pitch__images")
            .filter(user=self.request.user)
            .order_by("-created_at")
        )

        status_param = self.request.query_params.get("status")
        if status_param in dict(Booking.STATUS_CHOICES):
            queryset = queryset.filter(status=status_param)

        if self.request.query_params.get("upcoming") == "true":
            queryset = queryset.filter(
                booking_date__gte=timezone.localdate(),
                status__in=["pending", "confirmed"],
            )

        return queryset

    def get_serializer_class(self):
        if self.request.method == "POST":
            return BookingCreateSerializer
        return BookingDetailSerializer

    @extend_schema(
            summary="booking the pitch by users",
            request=BookingCreateSerializer,
            responses={
                201: BookingDetailSerializer
            }
    )
    def create(self, request, *args, **kwargs):
        serializer = BookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            booking = create_booking(
                user=request.user,
                **serializer.validated_data,
            )
        except BookingValidationError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except (BookingConflictError, ValueError) as e:
            # ValueError is retained for any legacy service-level conflict.
            return Response({"detail": str(e)}, status=status.HTTP_409_CONFLICT)

        return Response(
            BookingDetailSerializer(booking, context={"request": request}).data,
            status=status.HTTP_201_CREATED
        )


class BookingDetailView(RetrieveAPIView):
    """Retrieve one of the authenticated user's bookings."""
    permission_classes = [IsAuthenticated]
    serializer_class = BookingDetailSerializer

    def get_queryset(self):
        return (
            Booking.objects.select_related("pitch__venue", "payment")
            .prefetch_related("pitch__images")
            .filter(user=self.request.user)
        )


class BookingCancelView(APIView):
    """Cancel a pending booking owned by the authenticated user."""
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            booking = Booking.objects.get(pk=pk, user=request.user)
        except Booking.DoesNotExist:
            return Response(
                {"detail": "booked reservation did not find."},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            booking = cancel_booking(booking)
        except ValueError as e:
            return Response({"detail": str(e)}, status=status.HTTP_409_CONFLICT)

        return Response(
            BookingDetailSerializer(booking, context={"request": request}).data
        )
    

class BookingPayView(APIView):
    """
    Process a deterministic mock payment for the authenticated user's booking.

    The mock always succeeds; amounts are taken from the booking (never the
    request body). Repeating a request for an already paid booking returns the
    original Payment record. Returns 400 if payment conditions are not met.
    """
    permission_classes = [IsAuthenticated]


    @extend_schema(
            summary="user can pay the payment.",
            description="Mock payment only (always succeeds, no real charge); "
                        "idempotent for already paid bookings."
    )
    def post(self, request, pk):
        try:
            booking = Booking.objects.get(pk=pk, user=request.user)
        except Booking.DoesNotExist:
            return Response({"detail": "booked reservation did not find."}, status=404)

        try:
            payment = process_mock_payment(booking)
        except ValueError as e:
            return Response({"detail": str(e)}, status=400)

        return Response(PaymentSerializer(payment).data)


class AdminBookingListView(ListAPIView):
    """SuperAdmin-only global booking list with pagination and filtering.

    SuperAdmins are deliberately not scoped to their own venue's bookings:
    the queryset intentionally spans all users and venues.
    """

    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.AdminBookingSerializer
    pagination_class = BookingPagination
    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        OrderingFilter,
    ]
    filterset_class = AdminBookingFilter
    search_fields = [
        "user__name",
        "user__last_name",
        "user__phone_number",
        "pitch__pitch_name",
        "pitch__venue__venue_name",
        "tracking_code",
    ]
    ordering_fields = [
        "booking_date",
        "start_time",
        "created_at",
        "updated_at",
        "status",
        "total_price",
    ]
    ordering = ["-created_at"]

    def get_queryset(self):
        return Booking.objects.select_related(
            "user", "pitch", "pitch__venue", "pitch__venue__manager", "payment"
        ).all()


class AdminBookingDetailView(RetrieveAPIView):
    """SuperAdmin-only booking detail across all users and venues."""

    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.AdminBookingDetailSerializer

    def get_queryset(self):
        return Booking.objects.select_related(
            "user", "pitch", "pitch__venue", "pitch__venue__manager", "payment"
        ).all()


class AdminBookingStatusView(APIView):
    """Change a booking status within the existing lifecycle (SuperAdmin only).

    Reuses ``cancel_booking()`` so the existing cancellation rules and
    notification side effects are preserved. Payment status is never touched.
    """

    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.AdminBookingStatusSerializer
    http_method_names = ["patch", "options"]

    def patch(self, request, pk):
        serializer = self.serializer_class(data=request.data)
        serializer.is_valid(raise_exception=True)
        target_status = serializer.validated_data["status"]

        with transaction.atomic():
            booking = get_object_or_404(
                Booking.objects.select_for_update(), pk=pk
            )
            previous_status = booking.status

            if target_status == previous_status:
                return Response(
                    {"detail": f"Booking is already {target_status}."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            allowed = ADMIN_BOOKING_TRANSITIONS.get(previous_status, set())
            if target_status not in allowed:
                return Response(
                    {
                        "detail": (
                            f"Invalid booking status transition: "
                            f"{previous_status} -> {target_status}."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if target_status == "cancelled":
                try:
                    # cancel_booking() performs its own atomic lock and enforces
                    # the pending/expiry rules. Call it after the transition check.
                    booking = cancel_booking(booking)
                except ValueError as exc:
                    return Response(
                        {"detail": str(exc)}, status=status.HTTP_409_CONFLICT
                    )
            elif target_status == "expired":
                if booking.expires_at > timezone.now():
                    return Response(
                        {"detail": "Booking has not expired yet."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                booking.status = "expired"
                booking.save(update_fields=["status", "updated_at"])

        log_admin_booking_action(
            request,
            event="admin_booking_status_changed",
            action=f"set_status_{target_status}",
            booking_id=booking.id,
            previous_status=previous_status,
            new_status=booking.status,
        )

        return Response(
            {
                "message": "Booking status updated.",
                "booking_id": booking.id,
                "previous_status": previous_status,
                "status": booking.status,
            },
            status=status.HTTP_200_OK,
        )
