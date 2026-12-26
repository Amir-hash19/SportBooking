import re
from django.contrib.auth import authenticate, get_user_model
from django.core.validators import RegexValidator
from django.db import transaction
from django.utils import timezone
from phonenumber_field.serializerfields import PhoneNumberField
from rest_framework import serializers

from backend.apps.accounts.models import ComplexManagerRequest, UserAccount, Profile
from backend.apps.bookings.serializers import BookingDetailSerializer
from backend.apps.notifications.models import Notification

from .models import Profile, UserAccount
from .permissions import (
    SUPER_ADMIN_GROUP,
    get_super_admin_group,
    is_super_admin,
    super_admin_count,
)

User = get_user_model()

MAX_AVATAR_SIZE = 5 * 1024 * 1024


def get_super_admin_group_or_error():
    group = get_super_admin_group()
    if group is None:
        raise serializers.ValidationError("SuperAdmin group is not configured.")
    return group


def validate_avatar_size(value):
    if value.size > MAX_AVATAR_SIZE:
        raise serializers.ValidationError("Avatar image must be smaller than 5 MB.")



class UserSignupSerializer(serializers.ModelSerializer):
    """
        Serializer for user registration. Validates Iranian phone number format,
        enforces strong password policy, and ensures password confirmation match.
        Creates user atomically after stripping confirm_password from validated data.
        Returns 400 for duplicate phone, weak password, or mismatched passwords.

    """
    password = serializers.CharField(
        write_only=True,
        required=True,
        style={"input_type": "password"},
        validators=[
            RegexValidator(
                regex=r"^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$",
                message="Password must be at least 8 characters and contain uppercase, lowercase, number and special character",
            )
        ],
    )
    confirm_password = serializers.CharField(
        write_only=True, style={"input_type": "password"}
    )

    class Meta:
        model = User
        fields = [
            "name",
            "last_name",
            "phone_number",
            "email",
            "password",
            "confirm_password",
        ]
        extra_kwargs = {
            "email": {"required": True},
            "phone_number": {"required": True},
        }

    def validate_phone_number(self, value):

        value = re.sub(r"[\s\-]", "", value)

        if not re.match(r"^(09|00989|\+989|989)[0-9]{9}$", value):
            raise serializers.ValidationError("Enter a valid Iranian phone number")

        if User.objects.filter(phone_number=value).exists():
            raise serializers.ValidationError(
                "A user with this phone number already exists"
            )

        return value

    def validate_name(self, value):

        if len(value.strip()) < 2:
            raise serializers.ValidationError("Name must be at least 2 characters")
        return value.strip()

    def validate_last_name(self, value):

        if len(value.strip()) < 2:
            raise serializers.ValidationError("Last name must be at least 2 characters")
        return value.strip()

    def validate(self, attrs):

        password = attrs.get("password")
        confirm_password = attrs.get("confirm_password")

        if password != confirm_password:
            raise serializers.ValidationError(
                {"confirm_password": "Passwords do not match"}
            )

        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["phone_number"] = str(instance.phone_number)
        return data

    @transaction.atomic
    def create(self, validated_data):

        validated_data.pop("confirm_password")
        user = User.objects.create_user(**validated_data)
        return user



class LoginSerializer(serializers.ModelSerializer):
    """
        Serializer for user login via phone number and password.
        Checks user existence, authenticates credentials, and verifies active status.
        Returns 400 if phone not found, credentials are wrong, or account is deactivated.
    """
    phone_number = serializers.CharField()
    password = serializers.CharField(write_only=True, style={"input": "password"})

    class Meta:
        model = UserAccount
        fields = ["phone_number", "password"]

    def validate(self, data):
        phone_number = data.get("phone_number")
        password = data.get("password")
        try:
            UserAccount.objects.get(phone_number=phone_number)

        except UserAccount.DoesNotExist:
            raise serializers.ValidationError(
                "user did not find with given phone_number"
            )

        user = authenticate(phone_number=phone_number, password=password)
        if not user:
            raise serializers.ValidationError("phone number or passoword is wrong")
        if not user.is_active:
            raise serializers.ValidationError("this user is deactivated")

        data["user"] = user
        return data



class AddAdminUserSerializer(serializers.Serializer):
    """

    Validate a user by phone number and promote them to SuperAdmin.
    Adds the user to the SuperAdmin group upon successful validation.

    """

    phone_number = PhoneNumberField()

    def validate(self, attrs):
        get_super_admin_group_or_error()
        return attrs

    def validate_phone_number(self, value):
        try:
            user = UserAccount.objects.get(phone_number=value)
        except UserAccount.DoesNotExist:
            raise serializers.ValidationError("User not found.")

        if user.groups.filter(name=SUPER_ADMIN_GROUP).exists():
            raise serializers.ValidationError("User is already a SuperAdmin.")

        return user

    def create(self, validated_data):
        """
        Add the validated user to the SuperAdmin group.
        Returns the updated user instance.
        """
        user = validated_data["phone_number"]
        group = get_super_admin_group_or_error()

        with transaction.atomic():
            # Lock current SuperAdmin members to serialize membership changes.
            list(
                UserAccount.objects.select_for_update()
                .filter(groups=group)
                .order_by("id")
            )
            locked_user = UserAccount.objects.select_for_update().get(pk=user.pk)
            if locked_user.groups.filter(pk=group.pk).exists():
                raise serializers.ValidationError(
                    {"phone_number": "User is already a SuperAdmin."}
                )
            locked_user.groups.add(group)
            return locked_user



class CreateComplexManagerRequestSerializer(serializers.ModelSerializer):
    """
        Serializer for submitting a complex manager role request.
        Blocks request if user is already a manager or has a pending request.
        Creates request tied to the authenticated user from context.
    """
    class Meta:
        model = ComplexManagerRequest
        fields = []

    def validate(self, attrs):
        user = self.context["request"].user

        if user.is_complex_manager:
            raise serializers.ValidationError("You are already a complex manager")

        if ComplexManagerRequest.objects.filter(
            user=user, status=ComplexManagerRequest.Status.PENDING
        ).exists():
            raise serializers.ValidationError("You already have a pending request")

        return attrs

    def create(self, validated_data):
        user = self.context["request"].user
        existing = ComplexManagerRequest.objects.filter(user=user).first()

        if existing:
            if existing.status != ComplexManagerRequest.Status.REJECTED:
                raise serializers.ValidationError("You already have a request")

            existing.status = ComplexManagerRequest.Status.PENDING
            existing.review_note = ""
            existing.reviewed_by = None
            existing.reviewed_at = None
            existing.save()
            return existing

        return ComplexManagerRequest.objects.create(user=user)



class ProfileUserSerializer(serializers.ModelSerializer):
    avatar = serializers.ImageField(
        required=False,
        allow_null=True,
        use_url=True,
        validators=[validate_avatar_size],
    )
    gender = serializers.ChoiceField(choices=Profile.GENDER_TYPE, required=False)
    gender_display = serializers.CharField(source="get_gender_display", read_only=True)
    is_complete = serializers.BooleanField(read_only=True)

    class Meta:
        model = Profile
        fields = [
            "avatar",
            "birth_date",
            "address",
            "gender",
            "gender_display",
            "is_complete",
            "second_number",
            "sport_fame",
            "medical_fame",
            "updated_at",
        ]



class ListUserSerializer(serializers.ModelSerializer):
    """
        Serializer for retrieving and updating user account with nested profile.
        Handles partial profile update separately if profile data is provided.
        Exposes name, last name, phone, email, date created, role flags, and profile fields.
    """
    profile = ProfileUserSerializer(required=False)
    avatar = serializers.ImageField(
        write_only=True,
        required=False,
        allow_null=True,
        validators=[validate_avatar_size],
    )
    full_name = serializers.SerializerMethodField()
    is_super_admin = serializers.SerializerMethodField()

    class Meta:
        model = UserAccount
        fields = [
            "id",
            "name",
            "last_name",
            "full_name",
            "avatar",
            "phone_number",
            "email",
            "is_complex_manager",
            "is_super_admin",
            "date_created",
            "profile",
        ]
        extra_kwargs = {
            "is_complex_manager": {"read_only": True},
        }

    def get_full_name(self, obj):
        return f"{obj.name} {obj.last_name}".strip()

    def get_is_super_admin(self, obj):
        return is_super_admin(obj)

    def to_internal_value(self, data):
        profile_field = self.fields.get("profile")
        if profile_field is not None and self.instance is not None:
            profile_field.instance = self.instance.profile
        return super().to_internal_value(data)

    def update(self, instance, validated_data):
        profile_data = validated_data.pop("profile", None)
        avatar_provided = "avatar" in validated_data
        avatar = validated_data.pop("avatar", None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        instance.save()

        if profile_data or avatar_provided:
            profile = instance.profile

            for attr, value in (profile_data or {}).items():
                setattr(profile, attr, value)

            if avatar_provided:
                profile.avatar = avatar

            profile.save()

        return instance



class AdminUserSerializer(serializers.ModelSerializer):
    """Read-only user representation for SuperAdmin user management."""

    profile = ProfileUserSerializer(read_only=True)
    full_name = serializers.SerializerMethodField()
    is_super_admin = serializers.SerializerMethodField()
    groups = serializers.SlugRelatedField(
        many=True, read_only=True, slug_field="name"
    )

    class Meta:
        model = UserAccount
        fields = [
            "id",
            "name",
            "last_name",
            "full_name",
            "phone_number",
            "email",
            "is_active",
            "is_complex_manager",
            "is_super_admin",
            "is_staff",
            "groups",
            "date_created",
            "updated_at",
            "profile",
        ]
        read_only_fields = [
            "name",
            "last_name",
            "phone_number",
            "email",
            "is_active",
            "is_complex_manager",
            "is_staff",
            "date_created",
            "updated_at",
        ]

    def get_full_name(self, obj):
        return f"{obj.name} {obj.last_name}".strip()

    def get_is_super_admin(self, obj):
        return any(group.name == SUPER_ADMIN_GROUP for group in obj.groups.all())


class UserStatusSerializer(serializers.Serializer):
    """Validate an explicit activation or deactivation decision."""

    is_active = serializers.BooleanField()

    def validate(self, attrs):
        request = self.context.get("request")
        target_user = self.context.get("target_user")

        if (
            request is not None
            and target_user is not None
            and request.user.pk == target_user.pk
        ):
            raise serializers.ValidationError(
                {"is_active": "You cannot change your own account status."}
            )

        new_value = attrs["is_active"]
        if (
            target_user is not None
            and not new_value
            and target_user.groups.filter(name=SUPER_ADMIN_GROUP).exists()
            and super_admin_count() <= 1
        ):
            raise serializers.ValidationError(
                {"is_active": "Cannot deactivate the last SuperAdmin."}
            )

        return attrs



class ChangePasswordSerializer(serializers.Serializer):
    """
        Serializer for changing user password.
        Validates that new_password and confirm_password match, with 8 char minimum.
        Raises 400 if passwords don't match or requirements aren't met.
    """
    old_password = serializers.CharField(required=True)
    new_password = serializers.CharField(required=True, min_length=8)
    confirm_password = serializers.CharField(required=True)

    def validate(self, data):
        if data["new_password"] != data["confirm_password"]:
            raise serializers.ValidationError("Passwords don't match")
        return data



class RemoveAdminUserSerializer(serializers.Serializer):
    """
        Serializer for removing a user from the SuperAdmin group by phone number.
        Validates that the user exists and is currently a SuperAdmin.
        Raises 400 if user not found or doesn't belong to SuperAdmin group.
    """
    phone_number = PhoneNumberField()

    def validate_phone_number(self, value):
        try:
            user = UserAccount.objects.get(phone_number=value)
        except UserAccount.DoesNotExist:
            raise serializers.ValidationError("User not found")

        group = get_super_admin_group_or_error()
        if not user.groups.filter(id=group.id).exists():
            raise serializers.ValidationError("User is Not SuperAdmin.")

        request = self.context.get("request")
        if request is not None and request.user == user:
            raise serializers.ValidationError(
                "You cannot remove your own SuperAdmin privileges."
            )

        if super_admin_count() <= 1:
            raise serializers.ValidationError("Cannot remove the last SuperAdmin.")

        return user

    def save(self, **kwargs):
        user = self.validated_data["phone_number"]
        group = get_super_admin_group_or_error()

        with transaction.atomic():
            # Lock the full SuperAdmin set so the last-admin invariant is atomic.
            super_admin_ids = list(
                UserAccount.objects.select_for_update()
                .filter(groups=group)
                .order_by("id")
                .values_list("id", flat=True)
            )
            locked_user = UserAccount.objects.select_for_update().get(pk=user.pk)
            if locked_user.id not in super_admin_ids:
                raise serializers.ValidationError(
                    {"phone_number": "User is Not SuperAdmin."}
                )
            if len(super_admin_ids) <= 1:
                raise serializers.ValidationError(
                    {"phone_number": "Cannot remove the last SuperAdmin."}
                )
            locked_user.groups.remove(group)
            return locked_user



class ReviewUserManagerRequestSerializer(serializers.ModelSerializer):
    """
    Serializer for admin review of complex manager requests.

    Only explicit status transitions are allowed. ``review_note`` is required
    for rejection; reviewer and review time are always set server-side.
    """

    _ALLOWED_TRANSITIONS = {
        ComplexManagerRequest.Status.PENDING: {
            ComplexManagerRequest.Status.APPROVED,
            ComplexManagerRequest.Status.REJECTED,
        },
        ComplexManagerRequest.Status.APPROVED: {
            ComplexManagerRequest.Status.REJECTED,
        },
        ComplexManagerRequest.Status.REJECTED: set(),
    }

    class Meta:
        model = ComplexManagerRequest

        fields = ["status", "review_note", "reviewed_by"]
        extra_kwargs = {"reviewed_by": {"read_only": True}}

    def validate(self, attrs):
        new_status = attrs.get("status")
        if new_status is None:
            raise serializers.ValidationError(
                {"status": "A review decision is required."}
            )

        previous_status = self.instance.status
        if new_status not in self._ALLOWED_TRANSITIONS.get(previous_status, set()):
            raise serializers.ValidationError(
                {
                    "status": (
                        f"Cannot change status from '{previous_status}' "
                        f"to '{new_status}'."
                    )
                }
            )

        if new_status == ComplexManagerRequest.Status.REJECTED:
            review_note = str(attrs.get("review_note") or "").strip()
            if not review_note:
                raise serializers.ValidationError(
                    {"review_note": "A review note is required when rejecting."}
                )

        return attrs

    def update(self, instance, validated_data):
        user = instance.user

        with transaction.atomic():
            instance.status = validated_data.get("status", instance.status)
            instance.review_note = validated_data.get(
                "review_note", instance.review_note
            )
            instance.reviewed_by = self.context["request"].user
            instance.reviewed_at = timezone.now()
            instance.save()

            user.is_complex_manager = (
                instance.status == ComplexManagerRequest.Status.APPROVED
            )
            user.save(update_fields=["is_complex_manager", "is_staff"])

            Notification.objects.create(
                user=user,
                title="Manager request reviewed",
                message=(
                    "Your complex manager request was "
                    f"{instance.get_status_display().lower()}."
                ),
                notification_type=Notification.NotificationType.SYSTEM_ALERT,
                link="",
            )

        return instance





class UserRequestManagerSerializer(serializers.ModelSerializer):
    """

        Serializer for listing complex manager requests with full user profile and reviewer name.
        Returns reviewer's full name via SerializerMethodField, null if not yet reviewed.
    
    """
    user = ListUserSerializer(read_only=True)
    reviewed_by = serializers.SerializerMethodField()

    def get_reviewed_by(self, obj):
        if obj.reviewed_by:
            return f"{obj.reviewed_by.name} {obj.reviewed_by.last_name}"
        return None
    

    class Meta:
        model = ComplexManagerRequest
        fields = [
        "id", "status", "user",
        "review_note", 
        "reviewed_at", "created_at","reviewed_by"
        ]


class ManagerRequestDetailSerializer(UserRequestManagerSerializer):
    """Read-only detail representation of a single manager application."""

    class Meta(UserRequestManagerSerializer.Meta):
        fields = [
            "id",
            "status",
            "user",
            "review_note",
            "reviewed_by",
            "reviewed_at",
            "created_at",
            "updated_at",
        ]


class DashboardStatsSerializer(serializers.Serializer):
    """Read-only dashboard counters aggregated for the authenticated user."""

    total_bookings = serializers.IntegerField()
    pending_bookings = serializers.IntegerField()
    confirmed_bookings = serializers.IntegerField()
    cancelled_bookings = serializers.IntegerField()
    expired_bookings = serializers.IntegerField()
    upcoming_bookings = serializers.IntegerField()
    next_upcoming_booking = BookingDetailSerializer(read_only=True, allow_null=True)
    total_paid = serializers.DecimalField(max_digits=15, decimal_places=0)
    unread_notifications_count = serializers.IntegerField()


class AdminDashboardUsersSerializer(serializers.Serializer):
    """User counters. Each counter is computed independently.

    ``venue_managers`` counts users that currently own a venue through the
    ``Venue.manager`` OneToOne relation (not the ``is_complex_manager`` flag).
    ``super_admins`` comes from the authoritative SuperAdmin group membership.
    """

    total_users = serializers.IntegerField()
    active_users = serializers.IntegerField()
    inactive_users = serializers.IntegerField()
    venue_managers = serializers.IntegerField()
    super_admins = serializers.IntegerField()


class AdminDashboardManagerRequestsSerializer(serializers.Serializer):
    """ComplexManagerRequest counters using the model's Status values."""

    total_applications = serializers.IntegerField()
    pending_applications = serializers.IntegerField()
    approved_applications = serializers.IntegerField()
    rejected_applications = serializers.IntegerField()


class AdminDashboardVenuesSerializer(serializers.Serializer):
    """Venue counters from the actual ``is_active`` / ``is_verified`` fields."""

    total_venues = serializers.IntegerField()
    active_venues = serializers.IntegerField()
    inactive_venues = serializers.IntegerField()
    verified_venues = serializers.IntegerField()
    unverified_venues = serializers.IntegerField()


class AdminDashboardPitchesSerializer(serializers.Serializer):
    """Pitch counters from the actual ``is_active`` field."""

    total_pitches = serializers.IntegerField()
    active_pitches = serializers.IntegerField()
    inactive_pitches = serializers.IntegerField()


class AdminDashboardBookingsSerializer(serializers.Serializer):
    """Booking counters from ``Booking.STATUS_CHOICES`` only."""

    total_bookings = serializers.IntegerField()
    pending_bookings = serializers.IntegerField()
    confirmed_bookings = serializers.IntegerField()
    cancelled_bookings = serializers.IntegerField()
    expired_bookings = serializers.IntegerField()


class AdminDashboardTimeStatsSerializer(serializers.Serializer):
    """Registration and booking-creation counts for calendar windows.

    "Today" is ``timezone.localdate()``. The 7/30-day windows are inclusive
    calendar-day ranges ending today (today-6..today and today-29..today),
    aligned with the booking trend buckets.
    """

    users_registered_today = serializers.IntegerField()
    users_registered_last_7_days = serializers.IntegerField()
    users_registered_last_30_days = serializers.IntegerField()
    bookings_created_today = serializers.IntegerField()
    bookings_created_last_7_days = serializers.IntegerField()
    bookings_created_last_30_days = serializers.IntegerField()


class AdminDashboardTrendPointSerializer(serializers.Serializer):
    """One day of a booking trend: ISO date and booking count (0 if none)."""

    date = serializers.DateField()
    count = serializers.IntegerField()


class AdminDashboardPaymentsSerializer(serializers.Serializer):
    """Payment counters and mock-only amount totals.

    ``mock_paid_amount_total`` sums ``Payment.amount`` only for records the
    existing business logic treats as successfully paid (``status="success"``),
    matching the user dashboard's ``total_paid`` rule. It is NOT provider
    verified revenue. ``verified_revenue`` and ``refunded_amount_total`` are
    null because no provider verification or refund system exists.
    """

    successful_payment_records = serializers.IntegerField()
    failed_payment_records = serializers.IntegerField()
    pending_payment_records = serializers.IntegerField()
    mock_paid_amount_total = serializers.DecimalField(max_digits=15, decimal_places=0)
    verified_revenue = serializers.DecimalField(
        max_digits=15, decimal_places=0, allow_null=True
    )
    refunded_amount_total = serializers.DecimalField(
        max_digits=15, decimal_places=0, allow_null=True
    )
    refunds_supported = serializers.BooleanField()
    is_provider_verified = serializers.BooleanField()
    data_source = serializers.CharField()


class AdminDashboardStatsSerializer(serializers.Serializer):
    """Complete SuperAdmin dashboard overview (all groups aggregate-only)."""

    users = AdminDashboardUsersSerializer()
    manager_applications = AdminDashboardManagerRequestsSerializer()
    venues = AdminDashboardVenuesSerializer()
    pitches = AdminDashboardPitchesSerializer()
    bookings = AdminDashboardBookingsSerializer()
    time_based = AdminDashboardTimeStatsSerializer()
    booking_trends = serializers.DictField(child=AdminDashboardTrendPointSerializer(many=True))
    payments = AdminDashboardPaymentsSerializer()
