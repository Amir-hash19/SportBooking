from datetime import datetime

from django.core.files.storage import default_storage
from django.utils import timezone
from rest_framework import serializers

from backend.apps.venues.visibility import visible_pitches
from .models import Booking, Payment




class BookingCreateSerializer(serializers.ModelSerializer):
    """Validate booking input against publicly discoverable pitches."""

    pitch = serializers.PrimaryKeyRelatedField(
        queryset=visible_pitches(),
        error_messages={"does_not_exist": "This pitch is not available for booking."},
    )

    class Meta:
        model = Booking
        fields = ["pitch", "booking_date", "start_time", "end_time"]

    def validate(self, attrs):
        if attrs["start_time"] >= attrs["end_time"]:
            raise serializers.ValidationError("stat time must be less than end time.")
        if attrs["booking_date"] < timezone.localdate():
            raise serializers.ValidationError(
                {"booking_date": "Booking date cannot be in the past."}
            )
        return attrs


class BookingDetailSerializer(serializers.ModelSerializer):
    """Read-only serializer for booking details including price, status, and tracking code."""
    pitch_name = serializers.CharField(source="pitch.pitch_name", read_only=True)
    venue_name = serializers.CharField(source="pitch.venue.venue_name", read_only=True)
    venue_address = serializers.CharField(
        source="pitch.venue.address", read_only=True, allow_null=True
    )
    venue_image_url = serializers.SerializerMethodField()
    sport_type = serializers.CharField(source="pitch.sport_type", read_only=True)
    duration_minutes = serializers.SerializerMethodField()
    payment_status = serializers.CharField(
        source="payment.status", read_only=True, allow_null=True
    )
    payment_amount = serializers.DecimalField(
        source="payment.amount",
        read_only=True,
        allow_null=True,
        max_digits=10,
        decimal_places=0,
    )

    class Meta:
        model = Booking
        fields = [
            "id", "pitch", "pitch_name", "venue_name", "venue_address",
            "venue_image_url", "sport_type", "booking_date", "start_time",
            "end_time", "duration_minutes", "total_price", "status",
            "payment_status", "payment_amount", "tracking_code", "expires_at",
            "created_at",
        ]
        read_only_fields = fields

    def get_venue_image_url(self, obj):
        if hasattr(obj, "_venue_image_name"):
            image_name = obj._venue_image_name
            if not image_name:
                return None
            url = default_storage.url(image_name)
        else:
            image = next(iter(obj.pitch.images.all()[:1]), None)
            if not image or not image.image:
                return None
            url = image.image.url
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request else url

    def get_duration_minutes(self, obj):
        start = datetime.combine(obj.booking_date, obj.start_time)
        end = datetime.combine(obj.booking_date, obj.end_time)
        return int((end - start).total_seconds() // 60)


class PaymentSerializer(serializers.ModelSerializer):
    """Read-only serializer for payment result data."""
    class Meta:
        model = Payment
        fields = ["id", "amount", "status", "transaction_id", "created_at"]


class AdminBookingSerializer(serializers.ModelSerializer):
    """Read-only SuperAdmin view of a booking across all users and venues.

    Includes user, venue and pitch context required for administration while
    excluding authentication data, national id, role flags and payment
    transaction identifiers.
    """

    user_id = serializers.IntegerField(read_only=True)
    user_name = serializers.CharField(source="user.name", read_only=True)
    user_last_name = serializers.CharField(source="user.last_name", read_only=True)
    user_phone = serializers.CharField(source="user.phone_number", read_only=True)
    user_email = serializers.CharField(
        source="user.email", read_only=True, allow_null=True
    )
    pitch_id = serializers.IntegerField(read_only=True)
    pitch_name = serializers.CharField(source="pitch.pitch_name", read_only=True)
    venue_id = serializers.IntegerField(source="pitch.venue_id", read_only=True)
    venue_name = serializers.CharField(source="pitch.venue.venue_name", read_only=True)

    # Payment data is read-only and derived from the Payment record created by
    # process_mock_payment(). No admin endpoint may write these fields.
    payment_status = serializers.CharField(
        source="payment.status", read_only=True, allow_null=True
    )
    payment_amount = serializers.DecimalField(
        source="payment.amount",
        read_only=True,
        allow_null=True,
        max_digits=10,
        decimal_places=0,
    )

    class Meta:
        model = Booking
        fields = [
            "id",
            "user_id",
            "user_name",
            "user_last_name",
            "user_phone",
            "user_email",
            "pitch_id",
            "pitch_name",
            "venue_id",
            "venue_name",
            "booking_date",
            "start_time",
            "end_time",
            "status",
            "total_price",
            "payment_status",
            "payment_amount",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class AdminBookingDetailSerializer(AdminBookingSerializer):
    """Admin booking detail with venue/pitch context and expiry information."""

    venue_address = serializers.CharField(
        source="pitch.venue.address", read_only=True
    )
    venue_manager_id = serializers.IntegerField(
        source="pitch.venue.manager_id", read_only=True
    )
    venue_manager_name = serializers.CharField(
        source="pitch.venue.manager.name", read_only=True
    )
    sport_type = serializers.CharField(source="pitch.sport_type", read_only=True)
    surface_type = serializers.CharField(source="pitch.surface_type", read_only=True)
    duration_minutes = serializers.SerializerMethodField()

    class Meta(AdminBookingSerializer.Meta):
        fields = AdminBookingSerializer.Meta.fields + [
            "venue_address",
            "venue_manager_id",
            "venue_manager_name",
            "sport_type",
            "surface_type",
            "expires_at",
            "duration_minutes",
        ]

    def get_duration_minutes(self, obj):
        start = datetime.combine(obj.booking_date, obj.start_time)
        end = datetime.combine(obj.booking_date, obj.end_time)
        return int((end - start).total_seconds() // 60)


class AdminBookingStatusSerializer(serializers.Serializer):
    """Validate a SuperAdmin booking status decision.

    Only ``status`` is writable; ownership, price, user, venue and pitch can
    never be modified through this endpoint.
    """

    status = serializers.ChoiceField(choices=Booking.STATUS_CHOICES)

    def validate(self, attrs):
        if isinstance(self.initial_data, dict):
            extra_fields = set(self.initial_data) - {"status"}
            if extra_fields:
                raise serializers.ValidationError(
                    "Only the status field can be changed: "
                    + ", ".join(sorted(extra_fields))
                )
        return attrs
