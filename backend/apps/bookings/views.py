import logging
from datetime import date as date_type
from datetime import datetime, timedelta, time
from django.db import IntegrityError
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


from .serializers import BookingCreateSerializer, BookingDetailSerializer, PaymentSerializer
from .services import cancel_booking, create_booking, get_available_slots, process_mock_payment



from drf_spectacular.utils import (
    extend_schema,
    OpenApiExample,
    OpenApiResponse,
)

from drf_spectacular.utils import extend_schema
    

class PitchAvailableSlotsAPIView(APIView):
    """
    Return available time slots for a pitch 
    on a given date. Query params: `date` (YYYY-MM-DD),
    `slot` (minutes, default 60).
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

        try:
            pitch = Pitch.objects.get(id=pitch_id, is_active=True)
        except Pitch.DoesNotExist:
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
        except ValueError as e:
            return Response({"detail": str(e)}, status=status.HTTP_409_CONFLICT)
        except IntegrityError:
            return Response(
                {"detail": "You already have a pending booking."},
                status=status.HTTP_409_CONFLICT,
            )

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
    Process mock payment for a pending booking. 
    Returns 400 if payment conditions are not met.
    """
    permission_classes = [IsAuthenticated]


    @extend_schema(
            summary="user can pay the payment.",
            description="payment proccess is a mock!"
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
    


                