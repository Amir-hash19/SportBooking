import re
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import Group
from django.core.validators import RegexValidator
from django.db import transaction
from django.utils.text import slugify
from phonenumber_field.serializerfields import PhoneNumberField
from rest_framework import serializers
from backend.apps.accounts.permissions import is_super_admin
from backend.apps.venues.models import Venue, PitchSchedule, Image, Pitch
User = get_user_model()

from backend.apps.venues.validations import check_schedule_overlap


class CreateVenueSerializer(serializers.ModelSerializer):

    """
    Serializer for creating a venue.

    Ensures the authenticated user has venue management permissions
    and automatically assigns them as the venue manager.
    """

    class Meta:
        model=Venue
        fields = ["id", "slug", "venue_name", "description",
        "address", "phone",
        "facilities", "rules", 
        "cancellation_policy",
        "is_active"]
        # is_active/is_verified are SuperAdmin-controlled administrative
        # fields; managers must not be able to self-activate a venue.
        read_only_fields = ["id", "slug", "is_active", "is_verified"]

    def validate(self, attrs):
        """
        Verify that the authenticated user is allowed to create venues.
        """
        user = self.context["request"].user
        if not user.is_complex_manager:
            raise serializers.ValidationError("You are not a complex manager")
        return attrs


    def create(self, validated_data):
        """
        Create a venue and assign the authenticated user as its manager.
        """
        user = self.context["request"].user

        base_slug = slugify(validated_data["venue_name"]) or "venue"
        slug = base_slug
        suffix = 2
        while Venue.objects.filter(slug=slug).exists():
            slug = f"{base_slug}-{suffix}"
            suffix += 1

        return Venue.objects.create(manager=user, slug=slug, **validated_data)

        
            


def _first_pitch_image_url(pitch, request):
    """Return the earliest uploaded image URL for a pitch, or None."""
    image = next(iter(pitch.images.all()[:1]), None)
    if not image or not image.image:
        return None
    url = image.image.url
    return request.build_absolute_uri(url) if request else url


class CustomerVenueSerializer(serializers.ModelSerializer):
    """Public venue representation without contact or internal status fields."""

    cover_image_url = serializers.SerializerMethodField()

    class Meta:
        model = Venue
        fields = [
            "id",
            "slug",
            "venue_name",
            "description",
            "address",
            "facilities",
            "rules",
            "cancellation_policy",
            "created_at",
            "cover_image_url",
        ]

    def get_cover_image_url(self, instance):
        request = self.context.get("request")
        for pitch in instance.pitches.all():
            if not pitch.is_active:
                continue
            url = _first_pitch_image_url(pitch, request)
            if url:
                return url
        return None


class ListVenueSerializer(CustomerVenueSerializer):
    """
        Serializer for displaying venue details.
        Includes additional administrative fields when the requesting
        user is a superuser.
    """

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")

        if request and is_super_admin(request.user):
            data["is_active"] = instance.is_active
            data["is_verified"] = instance.is_verified
            data["updated_at"] = instance.updated_at
        return data






class PitchScheduleSerializer(serializers.ModelSerializer):
    """
        Serializer for creating and validating pitch schedules.
        Ensures valid operating hours and accepted weekday values.
    """

    class Meta:
        model = PitchSchedule
        fields = ["day_of_week", "start_time", "end_time"]

    def validate(self, attrs):
        """
            Validate that the start time is earlier than the end time.
        """
        start = attrs["start_time"]
        end = attrs["end_time"]

        if start >= end:
            raise serializers.ValidationError("Invalid time range")

        return attrs 

    def validate_day_of_week(self, value):
        """
            Validate that the provided day of week is supported.
        """
        allowed = ["saturday","sunday","monday","tuesday","wednesday","thursday","friday"]
        if value not in allowed:
            raise serializers.ValidationError(
                "Invalid day"
            )
        return value


        



class PitchSerializer(serializers.ModelSerializer):
    """
        Serializer for creating and managing Pitch objects.
        Handles nested schedule creation and validates overlapping time slots
        both within the request payload and against existing database records.
    """
    schedules = PitchScheduleSerializer(many=True)
    venue_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = Pitch
        fields = [
            "id",
            "venue",
            "venue_id",
            "pitch_name",
            "sport_type",
            "surface_type",
            "capacity",
            "price_per_hour",
            "weekend_price",
            "has_lighting",
            "has_changing_room",
            "has_parking",
            "has_cafeteria",
            "schedules",
        ]
        extra_kwargs = {
            "venue": {"read_only": True}
        }

    def validate_schedules(self, schedules):
        for i, s1 in enumerate(schedules):
            for s2 in schedules[i+1:]:
                if s1["day_of_week"] == s2["day_of_week"]:
                    if (
                        s1["start_time"] < s2["end_time"]
                        and s1["end_time"] > s2["start_time"]
                    ):
                        raise serializers.ValidationError(
                            "Schedules in request overlap"
                        )
        return schedules

    @transaction.atomic
    def create(self, validated_data):
        """
            Create a pitch under the user's managed venue and attach schedules.
            Also validates against existing schedule overlaps in the database.
        """
        user = self.context["request"].user

        venue = getattr(user, "managed_venue", None)
        if not venue:
            raise serializers.ValidationError("You do not have any venue.")

        schedules_data = validated_data.pop("schedules", [])
        pitch = Pitch.objects.create(venue=venue, **validated_data)

        for s in schedules_data:
            if check_schedule_overlap(pitch, s["day_of_week"], s["start_time"], s["end_time"]):
                raise serializers.ValidationError("Overlapping schedule exists")
            PitchSchedule.objects.create(pitch=pitch, **s)

        return pitch
            




class PitchRetrieveSerializer(serializers.ModelSerializer):
    """
        Customer-facing serializer for retrieving detailed Pitch information.
        Includes safe venue details and pitch images without contact or
        internal status fields.
    """
    venue_name = serializers.CharField(source='venue.venue_name', read_only=True)
    venue_id = serializers.IntegerField(read_only=True)
    venue_address = serializers.CharField(source='venue.address', read_only=True)
    image_url = serializers.SerializerMethodField()
    schedules = PitchScheduleSerializer(many=True, read_only=True)
    class Meta:
        model  = Pitch
        fields = [
        'id', 'pitch_name', 'sport_type', 'price_per_hour', "weekend_price",
        "surface_type","capacity","has_lighting","has_changing_room",
        "has_parking","has_cafeteria","image_url","schedules","updated_at",
        "venue_id","venue_name","venue_address",
        ]

    def get_image_url(self, obj):
        return _first_pitch_image_url(obj, self.context.get("request"))



class PitchListSerializer(serializers.ModelSerializer):
    """
        Serializer for listing Pitch objects.
        Provides a lightweight representation of pitch data including
        basic attributes and the related venue name.
    """
    venue_name = serializers.CharField(source='venue.venue_name', read_only=True)
    venue_id = serializers.IntegerField(read_only=True)
    
    class Meta:
        model = Pitch
        fields = [
            'id',
            'venue_id',
            'pitch_name',
            'sport_type',
            'surface_type',
            'capacity',
            'price_per_hour',
            'weekend_price',
            'has_lighting',
            'has_changing_room',
            'has_parking',
            'has_cafeteria',
            'venue_name',
        ]


class CustomerPitchListSerializer(PitchListSerializer):
    """Customer-facing pitch list representation with safe venue/image fields."""

    venue_address = serializers.CharField(source='venue.address', read_only=True)
    image_url = serializers.SerializerMethodField()

    class Meta(PitchListSerializer.Meta):
        fields = PitchListSerializer.Meta.fields + ['venue_address', 'image_url']

    def get_image_url(self, obj):
        return _first_pitch_image_url(obj, self.context.get("request"))



class PitchAdminListSerializer(PitchListSerializer):
    """
        Admin serializer for listing Pitch objects.
        Extends the public list serializer by including administrative
        fields such as activity status and timestamps.
    """
    class Meta(PitchListSerializer.Meta):
        fields = PitchListSerializer.Meta.fields + ["is_active","created_at","updated_at"]


class AdminVenuePitchSummarySerializer(serializers.ModelSerializer):
    """Lightweight pitch summary embedded in the admin venue detail view."""

    class Meta:
        model = Pitch
        fields = ["id", "pitch_name", "sport_type", "is_active"]


class AdminVenueSerializer(serializers.ModelSerializer):
    """
    Read-only SuperAdmin view of a venue.

    Includes manager contact details needed for administration while
    excluding sensitive authentication data (password, national id,
    permissions, role flags, tokens).
    """

    manager_id = serializers.IntegerField(source="manager.id", read_only=True)
    manager_name = serializers.CharField(source="manager.name", read_only=True)
    manager_last_name = serializers.CharField(source="manager.last_name", read_only=True)
    manager_phone = serializers.CharField(source="manager.phone_number", read_only=True)
    manager_email = serializers.CharField(
        source="manager.email", read_only=True, allow_null=True
    )

    class Meta:
        model = Venue
        fields = [
            "id",
            "slug",
            "venue_name",
            "description",
            "address",
            "phone",
            "facilities",
            "rules",
            "cancellation_policy",
            "is_active",
            "is_verified",
            "created_at",
            "updated_at",
            "manager_id",
            "manager_name",
            "manager_last_name",
            "manager_phone",
            "manager_email",
        ]
        read_only_fields = fields


class AdminVenueDetailSerializer(AdminVenueSerializer):
    """Admin venue detail with a summary of the venue's pitches."""

    pitches = AdminVenuePitchSummarySerializer(many=True, read_only=True)

    class Meta(AdminVenueSerializer.Meta):
        fields = AdminVenueSerializer.Meta.fields + ["pitches"]


class AdminPitchSerializer(serializers.ModelSerializer):
    """
    Read-only SuperAdmin view of a pitch across all venues.

    Includes venue and owning-manager contact details while excluding
    sensitive user authentication fields.
    """

    venue_id = serializers.IntegerField(read_only=True)
    venue_name = serializers.CharField(source="venue.venue_name", read_only=True)
    venue_is_active = serializers.BooleanField(source="venue.is_active", read_only=True)
    venue_is_verified = serializers.BooleanField(source="venue.is_verified", read_only=True)
    owner_id = serializers.IntegerField(source="venue.manager.id", read_only=True)
    owner_name = serializers.CharField(source="venue.manager.name", read_only=True)
    owner_last_name = serializers.CharField(source="venue.manager.last_name", read_only=True)
    owner_phone = serializers.CharField(source="venue.manager.phone_number", read_only=True)
    owner_email = serializers.CharField(
        source="venue.manager.email", read_only=True, allow_null=True
    )

    class Meta:
        model = Pitch
        fields = [
            "id",
            "venue_id",
            "venue_name",
            "venue_is_active",
            "venue_is_verified",
            "owner_id",
            "owner_name",
            "owner_last_name",
            "owner_phone",
            "owner_email",
            "pitch_name",
            "sport_type",
            "surface_type",
            "capacity",
            "price_per_hour",
            "weekend_price",
            "has_lighting",
            "has_changing_room",
            "has_parking",
            "has_cafeteria",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class AdminPitchDetailSerializer(AdminPitchSerializer):
    """Admin pitch detail including its weekly schedules."""

    schedules = PitchScheduleSerializer(many=True, read_only=True)

    class Meta(AdminPitchSerializer.Meta):
        fields = AdminPitchSerializer.Meta.fields + ["schedules"]


class AdminVenueStatusSerializer(serializers.Serializer):
    """Validate a SuperAdmin venue status decision."""

    is_active = serializers.BooleanField(required=False)
    is_verified = serializers.BooleanField(required=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError(
                "At least one of is_active or is_verified is required."
            )
        return attrs


class AdminPitchStatusSerializer(serializers.Serializer):
    """Validate a SuperAdmin pitch activation decision."""

    is_active = serializers.BooleanField()
