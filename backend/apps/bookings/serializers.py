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

    class Meta:
        model = Booking
        fields = [
            "id", "pitch", "pitch_name", "venue_name",
            "booking_date", "start_time", "end_time",
            "total_price", "status", "tracking_code", "expires_at", "created_at",
        ]
        read_only_fields = fields


class PaymentSerializer(serializers.ModelSerializer):
    """Read-only serializer for payment result data."""
    class Meta:
        model = Payment
        fields = ["id", "amount", "status", "transaction_id", "created_at"]