from datetime import datetime

from django.core.files.storage import default_storage
from django.utils import timezone
from rest_framework import serializers
from .models import Booking, Payment




class BookingCreateSerializer(serializers.ModelSerializer):
    """Serializer for creating a booking. Validates that start_time is before end_time."""
    class Meta:
        model = Booking
        fields = ["pitch", "booking_date", "start_time", "end_time"]

    def validate(self, attrs):
        if attrs["start_time"] >= attrs["end_time"]:
            raise serializers.ValidationError("stat time must be less than end time.")
        if not attrs["pitch"].is_active:
            raise serializers.ValidationError(
                {"pitch": "This pitch is not available for booking."}
            )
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