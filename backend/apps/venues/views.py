import logging

from datetime import datetime, timedelta, date as date_type
from datetime import datetime, timedelta, time
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import cache_page
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter
from rest_framework import filters, status
from rest_framework.generics import (
    CreateAPIView,
    ListAPIView,
    RetrieveAPIView,
    UpdateAPIView,
    RetrieveUpdateDestroyAPIView
)
from rest_framework.permissions import AllowAny, IsAuthenticated
from backend.apps.accounts.permissions import (
    IsComplexManager,
    IsPitchOwner,
    IsProfileComplete,
    IsSuperAdmin,
    is_super_admin,
)
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken, TokenError

from . import serializers
from .models import Venue, Pitch,PitchSchedule,Image
from backend.apps.bookings.models import Booking
from backend.apps.venues.mixins import VenueCreateMixin

from backend.apps.accounts.throttles import VenueCreateThrottle, VenueListThrottle
from backend.apps.venues.paginations import VenuePagination

from django.core.cache import cache

from .serializers import PitchSerializer, PitchScheduleSerializer

from .utils import merge_time_ranges
from .filters import Pitchfilter, VenueFilter, AdminPitchFilter
from .visibility import CUSTOMER_VENUE_VISIBILITY, CUSTOMER_PITCH_VISIBILITY

from drf_spectacular.utils import (
    extend_schema,
    OpenApiExample,
    OpenApiResponse,
)

from drf_spectacular.utils import extend_schema


logger = logging.getLogger(__name__)


def log_admin_venue_action(
    request,
    *,
    event,
    action,
    target_id,
    previous_value,
    new_value,
):
    """Log a privileged venue/pitch action without personal identifiers."""
    logger.info(
        "Admin venue management action",
        extra={
            "event": event,
            "admin_id": getattr(request.user, "id", None),
            "target_id": target_id,
            "action": action,
            "previous_value": previous_value,
            "new_value": new_value,
            "timestamp": timezone.now().isoformat(),
        },
    )


class CreateVenueView(VenueCreateMixin, CreateAPIView):
    """
        API endpoint for creating a new Venue.
        Restricts access to complex managers with completed profiles and
        applies rate limiting to prevent abuse.
    """
    permission_classes = [IsComplexManager & IsProfileComplete]
    serializer_class = serializers.CreateVenueSerializer
    throttle_classes = [VenueCreateThrottle]




class ListVenueView(ListAPIView):
    """
        API endpoint for listing publicly discoverable venues.
    """
    permission_classes = [IsAuthenticated]
    # throttle_classes = [VenueListThrottle]
    queryset = (
        Venue.objects.filter(**CUSTOMER_VENUE_VISIBILITY)
        .select_related("manager")
        .prefetch_related("pitches__images")
        .order_by("-created_at")
    )
    serializer_class = serializers.ListVenueSerializer
    pagination_class = VenuePagination
    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        filters.OrderingFilter,
    ]


class VenueDetailView(RetrieveAPIView):
    """
        API endpoint for retrieving a single publicly discoverable venue by id.
        Matches the venue list visibility and role-aware fields.
    """
    permission_classes = [IsAuthenticated]
    queryset = (
        Venue.objects.filter(**CUSTOMER_VENUE_VISIBILITY)
        .select_related("manager")
        .prefetch_related("pitches__images")
    )
    serializer_class = serializers.ListVenueSerializer



class PitchCreateView(APIView):
    """
        API endpoint for creating a new Pitch.
        Allows complex managers to create pitches under their managed venue,
        including nested schedule creation.
    """
    permission_classes = [IsComplexManager]
    serializer_class = serializers.PitchSerializer

    @extend_schema(
            summary="create a pitch by complex manager",
            request=serializers.PitchSerializer,
            responses={
                201: serializers.PitchSerializer
            }
    )
    def post(self, request):
        serializer = serializers.PitchSerializer(
            data=request.data,
            context={"request": request}  
        )
        serializer.is_valid(raise_exception=True)
        pitch = serializer.save()
        return Response(serializers.PitchSerializer(pitch).data, status=201)






class RetrievePitchView(RetrieveAPIView):
    """
        API endpoint for retrieving a single publicly discoverable Pitch.
        Exposes detailed pitch information including related venue data.
    """
    permission_classes = [AllowAny]
    queryset = (
        Pitch.objects.select_related("venue")
        .prefetch_related("images")
        .filter(**CUSTOMER_PITCH_VISIBILITY)
    )
    serializer_class = serializers.PitchRetrieveSerializer






class PitchListView(ListAPIView):
    """
        API endpoint for listing pitches with filtering and role-based output.
        Returns different serializer representations for super admins and
        customers, and restricts customers to publicly discoverable pitches.
    """
    permission_classes = [AllowAny]
    pagination_class = VenuePagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, OrderingFilter]
    filterset_class = Pitchfilter
    search_fields = ["pitch_name", "venue__venue_name"]
    ordering_fields = ['price_per_hour', 'created_at']
    ordering = ['created_at']

    def _is_super_admin(self):
        """
            Check whether the requesting user belongs to the SuperAdmin group.
        """
        return is_super_admin(self.request.user)
       


    def get_serializer_class(self):
        if self._is_super_admin():
            return serializers.PitchAdminListSerializer
        return serializers.CustomerPitchListSerializer

    def get_queryset(self):
        """
            Return queryset filtered by user permissions.
        """
        qs = Pitch.objects.select_related('venue').prefetch_related('images')
        if not self._is_super_admin():
            qs = qs.filter(**CUSTOMER_PITCH_VISIBILITY)
        return qs





class PitchUpdateDeleteView(RetrieveUpdateDestroyAPIView):
    """
        API endpoint for retrieving, updating, and deleting a Pitch.
        Access is restricted to the pitch owner (venue manager) with
        appropriate permissions.
    """
    permission_classes = [IsComplexManager, IsPitchOwner]
    serializer_class = serializers.PitchListSerializer

    def get_queryset(self):
        """
            Return pitches belonging to the requesting user's managed venue.
        """
        return Pitch.objects.select_related('venue').filter(
            venue__manager=self.request.user
        )


class AdminVenueListView(ListAPIView):
    """SuperAdmin-only global venue list with pagination and filtering."""

    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.AdminVenueSerializer
    pagination_class = VenuePagination
    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        filters.OrderingFilter,
    ]
    filterset_class = VenueFilter
    search_fields = [
        "venue_name",
        "description",
        "address",
        "phone",
        "manager__name",
        "manager__last_name",
    ]
    ordering_fields = ["venue_name", "created_at", "updated_at"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return Venue.objects.select_related("manager").all()


class AdminVenueDetailView(RetrieveAPIView):
    """SuperAdmin-only venue detail with manager and pitch information."""

    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.AdminVenueDetailSerializer

    def get_queryset(self):
        return Venue.objects.select_related("manager").prefetch_related("pitches")


class AdminVenueStatusView(APIView):
    """Activate/deactivate and verify/unverify a venue (SuperAdmin only)."""

    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.AdminVenueStatusSerializer
    http_method_names = ["patch", "options"]

    def patch(self, request, pk):
        with transaction.atomic():
            venue = get_object_or_404(
                Venue.objects.select_for_update(), pk=pk
            )
            serializer = self.serializer_class(data=request.data)
            serializer.is_valid(raise_exception=True)

            changes = {}
            for field_name in ("is_active", "is_verified"):
                if field_name in serializer.validated_data:
                    new_value = serializer.validated_data[field_name]
                    old_value = getattr(venue, field_name)
                    if old_value != new_value:
                        setattr(venue, field_name, new_value)
                        changes[field_name] = (old_value, new_value)

            if changes:
                venue.save(update_fields=list(changes.keys()) + ["updated_at"])

        for field_name, (old_value, new_value) in changes.items():
            log_admin_venue_action(
                request,
                event="admin_venue_status_changed",
                action=f"set_{field_name}",
                target_id=venue.id,
                previous_value=old_value,
                new_value=new_value,
            )

        payload = {
            "message": "Venue status updated."
            if changes
            else "Venue status unchanged.",
            "venue_id": venue.id,
            "is_active": venue.is_active,
            "is_verified": venue.is_verified,
        }
        return Response(payload, status=status.HTTP_200_OK)


class AdminPitchListView(ListAPIView):
    """SuperAdmin-only global pitch list with pagination and filtering."""

    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.AdminPitchSerializer
    pagination_class = VenuePagination
    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        filters.OrderingFilter,
    ]
    filterset_class = AdminPitchFilter
    search_fields = [
        "pitch_name",
        "venue__venue_name",
        "venue__manager__name",
        "venue__manager__last_name",
    ]
    ordering_fields = ["pitch_name", "price_per_hour", "created_at"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return Pitch.objects.select_related("venue", "venue__manager").all()


class AdminPitchDetailView(RetrieveAPIView):
    """SuperAdmin-only pitch detail with venue and owner information."""

    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.AdminPitchDetailSerializer

    def get_queryset(self):
        return Pitch.objects.select_related("venue", "venue__manager").prefetch_related(
            "schedules"
        )


class AdminPitchStatusView(APIView):
    """Activate/deactivate a pitch across any venue (SuperAdmin only)."""

    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.AdminPitchStatusSerializer
    http_method_names = ["patch", "options"]

    def patch(self, request, pk):
        with transaction.atomic():
            pitch = get_object_or_404(
                Pitch.objects.select_for_update(), pk=pk
            )
            serializer = self.serializer_class(data=request.data)
            serializer.is_valid(raise_exception=True)

            previous_value = pitch.is_active
            new_value = serializer.validated_data["is_active"]

            if previous_value != new_value:
                pitch.is_active = new_value
                pitch.save(update_fields=["is_active", "updated_at"])

        log_admin_venue_action(
            request,
            event="admin_pitch_status_changed",
            action="activate" if new_value else "deactivate",
            target_id=pitch.id,
            previous_value=previous_value,
            new_value=new_value,
        )

        if previous_value == new_value:
            state_message = "active" if new_value else "inactive"
            message = f"Pitch is already {state_message}."
        else:
            message = "Pitch activated." if new_value else "Pitch deactivated."

        return Response(
            {
                "message": message,
                "pitch_id": pitch.id,
                "is_active": new_value,
            },
            status=status.HTTP_200_OK,
        )