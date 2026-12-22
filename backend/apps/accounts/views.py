import logging

from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Count, OuterRef, Q, Subquery, Sum
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, status
from rest_framework.generics import (
    CreateAPIView,
    ListAPIView,
    RetrieveAPIView,
    UpdateAPIView,
)
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken, TokenError

from backend.apps.bookings.models import Booking, Payment
from backend.apps.notifications.models import Notification
from backend.apps.venues.models import Image as PitchImage, Pitch, Venue

from . import serializers
from .filters import UserFilter, ComplexManagerRequestFilter
from .models import UserAccount, Profile, ComplexManagerRequest
from .paginations import UserPagination
from .permissions import IsSuperAdmin, SUPER_ADMIN_GROUP, is_super_admin, super_admin_count
from .throttles import UserListThrottle

from drf_spectacular.utils import (
    extend_schema,
    OpenApiExample,
    OpenApiResponse,
)

from drf_spectacular.utils import extend_schema
    


logger = logging.getLogger(__name__)


def log_admin_user_action(
    request,
    *,
    event,
    action,
    target_user_id,
    previous_value,
    new_value,
):
    """Log privileged user-management actions without personal identifiers."""
    logger.info(
        "Admin user management action",
        extra={
            "event": event,
            "admin_id": getattr(request.user, "id", None),
            "target_user_id": target_user_id,
            "action": action,
            "previous_value": previous_value,
            "new_value": new_value,
            "timestamp": timezone.now().isoformat(),
        },
    )


class CreateUserAccountView(APIView):
    """
    Docstring for CreateUserAccountView

    :args:
        name,
        last_name,
        phone_number,
        email,
        password,
        password_confirm
    :kwargs:
        national_id,
        is_complex_manager,
        is_active,
        is_staff,
        date_created,
        updated_at

    :OutPut:
            status code 201 created
            access token and refresh token
            data = data
    :success: True | and the message is User account created successfully
    """

    permission_classes = [AllowAny]

    @extend_schema(
            summary="user registration.",
            request=serializers.UserSignupSerializer
    )
    def post(self, request):
        logger.info(f"User signup attempt from IP: {self.get_client_ip(request)}")

        try:
            serializer = serializers.UserSignupSerializer(data=request.data)

            if not serializer.is_valid():
                logger.warning(f"User signup validation failed: {serializer.errors}")
                return Response(
                    {
                        "success": False,
                        "errors": serializer.errors,
                        "message": "Validation failed",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            try:
                user = serializer.save()
                logger.info(f"User created successfully: {user.email} (ID: {user.id})")
            except IntegrityError as e:
                logger.error(f"Integrity error creating user: {str(e)}")
                return Response(
                    {
                        "success": False,
                        "message": "User with this email or phone number already exists",
                    },
                    status=status.HTTP_409_CONFLICT,
                )

            try:
                refresh = RefreshToken.for_user(user)
                logger.info(
                    f"Tokens generated for user {user.id}", extra={"user_id": user.id}
                )
            except TokenError as e:
                logger.error(f"Token generation failed for user {user.id}: {str(e)}")
                return Response(
                    {
                        "success": False,
                        "message": "User created but failed to generate tokens",
                        "error_code": "TOKEN_GENERATION_FAILED",
                    },
                    status=status.HTTP_401_UNAUTHORIZED,
                )

            return Response(
                {
                    "success": True,
                    "message": "User account created successfully",
                    "data": {
                        "user_id": user.id,
                        "name": user.name,
                        "last_name": user.last_name,
                        "email": user.email,
                        "phone_number": str(user.phone_number),
                    },
                    "tokens": {
                        "access": str(refresh.access_token),
                        "refresh": str(refresh),
                        "token_type": "Bearer",
                    },
                },
                status=status.HTTP_201_CREATED,
            )

        except Exception as e:
            logger.exception(f"Unexpected error in user signup: {str(e)}")
            return Response(
                {
                    "success": False,
                    "message": "An unexpected error occurred",
                    "error_code": "INTERNAL_SERVER_ERROR",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    def get_client_ip(self, request):
        x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
        if x_forwarded_for:
            ip = x_forwarded_for.split(",")[0]
        else:
            ip = request.META.get("REMOTE_ADDR")
        return ip


class LoginView(APIView):
    """Login API

    permission level is allow any
    every body can login
    HEADER is empty

    args:
        1) phone_number as string
        2) password as string
    kwargs:
        None

    OutPut:
        status code 200 Ok
        success: True
        tokens :
            refresh token
            access token
    """

    permission_classes = [AllowAny]

    @extend_schema(
            summary="user login.",
            request=serializers.LoginSerializer
    )

    def post(self, request):
        serializer = serializers.LoginSerializer(data=request.data)

        if not serializer.is_valid():
            logger.error(f"User Login validation failed: {serializer.errors}")
            return Response(
                {
                    "success": False,
                    "errors": serializer.errors,
                    "message": "Login validation failed, data was invalid",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.validated_data["user"]

        try:
            refresh = RefreshToken.for_user(user)
        except TokenError as e:
            logger.error(f"Token creation failed for user {user.id}: {str(e)}")
            return Response(
                {"success": False, "message": "Failed to create authentication token"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        
        logger.info(
            "User login successful",
            extra={
                "event": "user_login_success",
                "user_id": user.id,
            },
        )

        return Response(
            {
                "success": True,
                "message": "Login was successful",
                "data": {
                    "access": str(refresh.access_token),
                    "refresh": str(refresh),
                    "user": {
                        "id": user.id,
                        "name": user.name,
                        "last_name": user.last_name,
                        "phone_number": str(user.phone_number),
                        "email": user.email,
                        "is_super_admin": is_super_admin(user),
                        "is_complex_manager": user.is_complex_manager,
                    },
                },
            },
            status=status.HTTP_200_OK,
        )


class CreateAdminUserView(APIView):
    """
    Promote an existing user to the SuperAdmin role.
    Accessible only by users with SuperAdmin privileges.
    """

    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.AddAdminUserSerializer

    @extend_schema(
            summary="add user admin account.",
            request=serializers.AddAdminUserSerializer
    )
    def post(self, request):
        serializer = self.serializer_class(
            data=request.data, context={"request": request}
        )

        serializer.is_valid(raise_exception=True)

        try:
            user = serializer.save()
        except Exception:
            logger.exception(
                "Failed to promote user to SuperAdmin"
            )    
            raise

        log_admin_user_action(
            request,
            event="promote_superadmin",
            action="promote_superadmin",
            target_user_id=user.id,
            previous_value=False,
            new_value=True,
        )

        return Response(
            {
                "message": "User Promoted to SuperAdmin",
                "user_email": user.email,
                "phone_number": str(user.phone_number),
            },
            status=status.HTTP_200_OK,
        )


class SubmitComplexManagerRequestView(APIView):
    """
    users send rquest to be a Complex Manager
    this request would be accept by admin

    args:
        user must have access to this endpoint 
        should be Authenticated
        send request without body data
        JWT token

    returns:
            "message": "Your request has been submitted",
            "request_id": manager_request.id,
            "status": manager_request.status,
            status code 201 created
    """
    permission_classes = [IsAuthenticated]
    serializer_class = serializers.CreateComplexManagerRequestSerializer


    @extend_schema(
            summary="send complex manager request.",
            request=serializers.CreateComplexManagerRequestSerializer
    )
    def post(self, request):
        serializer = self.serializer_class(
            data=request.data, context={"request": request}
        )

        serializer.is_valid(raise_exception=True)

        manager_request = serializer.save()

        logger.info(
            "request has been sent",
            extra={
                "event":"Request_for_complex_manager",
                "performed_by":request.user.id,
                "ip":request.META.get("REMOTE_ADDR"),
                "method": request.method
            }
        )

        return Response(
            {
                "message": "Your request has been submitted",
                "request_id": manager_request.id,
                "status": manager_request.status,
            },
            status=status.HTTP_201_CREATED,
        )


class UserListView(ListAPIView):
    """
        api will return a list of users with their profiles for admin

        args:
            required IsSuperAdmin permission
            HTTP method : GET
            JWT token
        returns:
                list of users 
                provides searching and filtering data
                200 OK status code  

    """
    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.AdminUserSerializer
    throttle_classes = [UserListThrottle]
    pagination_class = UserPagination
    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        filters.OrderingFilter,
    ]

    search_fields = ["name", "last_name", "phone_number", "email"]
    filterset_class = UserFilter
    
    def list(self, request, *args, **kwargs):
        
        logger.info(
            "User list requested",
            extra={
                "event":"user_list_view",
                "admin_id":request.user.id,
                "search": request.query_params.get("search"),
                "page":request.query_params.get("page"),
            }
        )
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return (
            UserAccount.objects.select_related("profile")
            .prefetch_related("groups")
            .all()
        )


class DetailUserAccount(RetrieveAPIView):
    """
        the endpoint returns user details account and profile together

        args:
            must be authenticated
            HTTP method : GET
        returns:
                user data without password
                users can not send request more than the limitaions sets
                status code 200 OK    

    """
    permission_classes = [IsAuthenticated]
    throttle_classes = [UserListThrottle]
    serializer_class = serializers.ListUserSerializer

    def get_object(self):
        return UserAccount.objects.select_related("profile").get(
            pk=self.request.user.pk
        )


class AdminUserDetailView(RetrieveAPIView):
    """Retrieve one user's administrative fields for SuperAdmins only."""

    permission_classes = [IsSuperAdmin]
    throttle_classes = [UserListThrottle]
    serializer_class = serializers.AdminUserSerializer

    def get_queryset(self):
        return (
            UserAccount.objects.select_related("profile")
            .prefetch_related("groups")
            .all()
        )

    def get_object(self):
        user = super().get_object()
        log_admin_user_action(
            self.request,
            event="admin_user_detail_viewed",
            action="view",
            target_user_id=user.id,
            previous_value=None,
            new_value=None,
        )
        return user


class AdminUserStatusView(APIView):
    """Activate or deactivate a user via one explicit PATCH operation."""

    permission_classes = [IsSuperAdmin]
    throttle_classes = [UserListThrottle]
    serializer_class = serializers.UserStatusSerializer
    http_method_names = ["patch", "options"]

    def patch(self, request, pk):
        with transaction.atomic():
            target_user = get_object_or_404(
                UserAccount.objects.select_for_update().prefetch_related("groups"),
                pk=pk,
            )

            serializer = self.serializer_class(
                data=request.data,
                context={"request": request, "target_user": target_user},
            )
            serializer.is_valid(raise_exception=True)

            previous_value = target_user.is_active
            new_value = serializer.validated_data["is_active"]

            # Re-check the last-SuperAdmin invariant under row lock.
            if (
                previous_value
                and not new_value
                and target_user.groups.filter(name=SUPER_ADMIN_GROUP).exists()
                and super_admin_count() <= 1
            ):
                return Response(
                    {"is_active": ["Cannot deactivate the last SuperAdmin."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if previous_value != new_value:
                target_user.is_active = new_value
                target_user.save(update_fields=["is_active", "updated_at"])

        action = "activate" if new_value else "deactivate"
        log_admin_user_action(
            request,
            event="admin_user_status_changed",
            action=action,
            target_user_id=target_user.id,
            previous_value=previous_value,
            new_value=new_value,
        )

        if previous_value == new_value:
            state_message = "active" if new_value else "inactive"
            message = f"User is already {state_message}."
        else:
            message = "User activated." if new_value else "User deactivated."

        return Response(
            {
                "message": message,
                "user_id": target_user.id,
                "is_active": new_value,
            },
            status=status.HTTP_200_OK,
        )


class DashboardStatsView(APIView):
    """Aggregate dashboard counters for the authenticated user only."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [UserListThrottle]

    @extend_schema(
        summary="get current user dashboard statistics",
        responses=serializers.DashboardStatsSerializer,
    )
    def get(self, request):
        upcoming = Q(
            booking_date__gte=timezone.localdate(),
            status__in=["pending", "confirmed"],
        )
        stats = Booking.objects.filter(user=request.user).aggregate(
            total_bookings=Count("id"),
            pending_bookings=Count("id", filter=Q(status="pending")),
            confirmed_bookings=Count("id", filter=Q(status="confirmed")),
            cancelled_bookings=Count("id", filter=Q(status="cancelled")),
            expired_bookings=Count("id", filter=Q(status="expired")),
            upcoming_bookings=Count("id", filter=upcoming),
            total_paid=Sum("payment__amount", filter=Q(payment__status="success")),
        )
        stats["total_paid"] = stats["total_paid"] or 0
        first_image = PitchImage.objects.filter(pitch=OuterRef("pitch")).order_by(
            "uploaded_at"
        ).values("image")[:1]
        stats["next_upcoming_booking"] = (
            Booking.objects.select_related("pitch__venue", "payment")
            .annotate(_venue_image_name=Subquery(first_image))
            .filter(user=request.user)
            .filter(upcoming)
            .order_by("booking_date", "start_time", "id")
            .first()
        )
        stats["unread_notifications_count"] = Notification.objects.filter(
            user=request.user, is_read=False
        ).count()

        return Response(
            serializers.DashboardStatsSerializer(
                stats, context={"request": request}
            ).data
        )


class AdminDashboardStatsView(APIView):
    """SuperAdmin-only global dashboard overview built from ORM aggregates.

    Every counter is computed with a database-level aggregate; no model
    instances are loaded for the statistics. Payment figures are explicitly
    based on mock payment records and are never presented as verified revenue.
    """

    permission_classes = [IsSuperAdmin]

    @staticmethod
    def _daily_booking_counts(start, end, tzinfo):
        """Return ``[{"date": ..., "count": ...}]`` with zero-filled days."""
        rows = (
            Booking.objects.filter(created_at__date__range=(start, end))
            .annotate(day=TruncDate("created_at", tzinfo=tzinfo))
            .values("day")
            .annotate(count=Count("id"))
            .order_by("day")
        )
        counts = {row["day"]: row["count"] for row in rows}
        days = []
        for offset in range((end - start).days + 1):
            day = start + timedelta(days=offset)
            days.append({"date": day, "count": counts.get(day, 0)})
        return days

    @extend_schema(
        summary="get SuperAdmin dashboard statistics",
        responses=serializers.AdminDashboardStatsSerializer,
    )
    def get(self, request):
        today = timezone.localdate()
        last_7_start = today - timedelta(days=6)
        last_30_start = today - timedelta(days=29)
        tzinfo = timezone.get_current_timezone()

        users = UserAccount.objects.aggregate(
            total_users=Count("id"),
            active_users=Count("id", filter=Q(is_active=True)),
            inactive_users=Count("id", filter=Q(is_active=False)),
            venue_managers=Count("managed_venue"),
        )
        users["super_admins"] = super_admin_count()

        applications = ComplexManagerRequest.objects.aggregate(
            total_applications=Count("id"),
            pending_applications=Count("id", filter=Q(status="pending")),
            approved_applications=Count("id", filter=Q(status="approved")),
            rejected_applications=Count("id", filter=Q(status="rejected")),
        )

        venues = Venue.objects.aggregate(
            total_venues=Count("id"),
            active_venues=Count("id", filter=Q(is_active=True)),
            inactive_venues=Count("id", filter=Q(is_active=False)),
            verified_venues=Count("id", filter=Q(is_verified=True)),
            unverified_venues=Count("id", filter=Q(is_verified=False)),
        )

        pitches = Pitch.objects.aggregate(
            total_pitches=Count("id"),
            active_pitches=Count("id", filter=Q(is_active=True)),
            inactive_pitches=Count("id", filter=Q(is_active=False)),
        )

        bookings = Booking.objects.aggregate(
            total_bookings=Count("id"),
            pending_bookings=Count("id", filter=Q(status="pending")),
            confirmed_bookings=Count("id", filter=Q(status="confirmed")),
            cancelled_bookings=Count("id", filter=Q(status="cancelled")),
            expired_bookings=Count("id", filter=Q(status="expired")),
        )

        time_based = {
            **UserAccount.objects.aggregate(
                users_registered_today=Count(
                    "id", filter=Q(date_created__date=today)
                ),
                users_registered_last_7_days=Count(
                    "id", filter=Q(date_created__date__range=(last_7_start, today))
                ),
                users_registered_last_30_days=Count(
                    "id", filter=Q(date_created__date__range=(last_30_start, today))
                ),
            ),
            **Booking.objects.aggregate(
                bookings_created_today=Count("id", filter=Q(created_at__date=today)),
                bookings_created_last_7_days=Count(
                    "id", filter=Q(created_at__date__range=(last_7_start, today))
                ),
                bookings_created_last_30_days=Count(
                    "id", filter=Q(created_at__date__range=(last_30_start, today))
                ),
            ),
        }

        payments = Payment.objects.aggregate(
            successful_payment_records=Count("id", filter=Q(status="success")),
            failed_payment_records=Count("id", filter=Q(status="failed")),
            pending_payment_records=Count("id", filter=Q(status="pending")),
            mock_paid_amount_total=Sum("amount", filter=Q(status="success")),
        )
        payments["mock_paid_amount_total"] = (
            payments["mock_paid_amount_total"] or Decimal("0")
        )
        payments.update(
            verified_revenue=None,
            refunded_amount_total=None,
            refunds_supported=False,
            is_provider_verified=False,
            data_source="mock_payment_records",
        )

        stats = {
            "users": users,
            "manager_applications": applications,
            "venues": venues,
            "pitches": pitches,
            "bookings": bookings,
            "time_based": time_based,
            "booking_trends": {
                "last_7_days": self._daily_booking_counts(
                    last_7_start, today, tzinfo
                ),
                "last_30_days": self._daily_booking_counts(
                    last_30_start, today, tzinfo
                ),
            },
            "payments": payments,
        }

        return Response(serializers.AdminDashboardStatsSerializer(stats).data)


class EditUserProfileView(UpdateAPIView):
    """
        client can edit their own account and profile
        but can not edit the password
        must be authenticated

        args:
            JWT token in header
            HTTP method: PUT or PATCH (for partial update)
        
        returns:
                user data
                status code 200 OK
                
    """
    permission_classes = [IsAuthenticated]
    throttle_classes = [UserListThrottle]
    serializer_class = serializers.ListUserSerializer

    def get_object(self):
        return self.request.user
    
    def perform_update(self, serializer):
        user = serializer.save()

        logger.info(
            "user profile updated",
            extra={
                "event": "profile_updated",
                "user_id": user.id
            }
        )


class LogOutView(APIView):
    """
        Logout user by blacklisting the provided JWT refresh token.
        Requires authentication. Accepts POST request with 'refresh' token in body.
        Returns 205 on success, 400 if token is invalid or missing.

    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
            summary="user logout",
            description="user must send the refresh token",
            
    )
    def post(self, request):
        try:
            refresh_token = request.data.get("refresh")
            if not refresh_token:
                return Response(
                    {"detail": "Refresh token required"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            token = RefreshToken(refresh_token)
            token.blacklist()
            return Response(
                {"message": "User Logout was Successful"},
                status=status.HTTP_205_RESET_CONTENT,
            )
        except TokenError:
            return Response(
                {"detail": "Invalid Token"}, status=status.HTTP_400_BAD_REQUEST
            )


class ChangePasswordView(APIView):
    """
        Change authenticated user's password via POST request.
        Validates old password before setting the new one.
        Returns 200 on success, 409 if old password is wrong, 400 for invalid data.

    """
    permission_classes = [IsAuthenticated]
    throttle_classes = [UserListThrottle]
    serializer_class = serializers.ChangePasswordSerializer



    @extend_schema(
            summary="user can change their password.",
            request=serializers.ChangePasswordSerializer
    )
    def post(self, request):
        serializer = self.serializer_class(data=request.data)

        if serializer.is_valid():
            user = request.user

            if not user.check_password(serializer.validated_data["old_password"]):
                logger.warning(
                    "Password change failed due to incorrect old password",
                    extra={
                        "event": "password_change_failed",
                        "user_id": user.id,
                    },
                )
                return Response(
                    {"detail": "Old password is incorrect"},
                    status=status.HTTP_409_CONFLICT,
                )

            user.set_password(serializer.validated_data["new_password"])
            user.save(update_fields=["password"])

            logger.info(
                "Password changed successfully",
                extra={
                    "event": "password_changed",
                    "user_id": user.id,
                },
            )

            return Response(
                {"detail": "Password changed successfully"}, status=status.HTTP_200_OK
            )

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class RemoveAdminUserView(CreateAPIView):
    """
        Remove a user from the SuperAdmin group. Accessible only by SuperAdmins.
        Accepts POST with user data, validates via serializer, then downgrades the user.
        Returns 200 with phone number on success, 400 for invalid data.

    """
    permission_classes = [IsSuperAdmin]
    throttle_classes = [UserListThrottle]

    serializer_class = serializers.RemoveAdminUserSerializer

    @extend_schema(
            summary="admin can remove other users.",
            request=serializers.RemoveAdminUserSerializer
    )
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(
            data=request.data, context={"request": request}
        )

        serializer.is_valid(raise_exception=True)

        target_user = serializer.validated_data["phone_number"]
        user = serializer.save()

        log_admin_user_action(
            request,
            event="remove_superadmin",
            action="remove_superadmin",
            target_user_id=user.id,
            previous_value=True,
            new_value=False,
        )

        return Response(
            {
                "message": "User removed from SuperAdmin group successfully.",
                "phone_number": str(user.phone_number),
            },
            status=status.HTTP_200_OK,
        )



class ReviewUserManagerRequestView(UpdateAPIView):
    """

        Update status and review note of a complex manager request by SuperAdmin.
        Accepts partial PATCH request. Sets reviewed_by automatically from authenticated user.
        Returns 200 on success, 400 for invalid data, 404 if request not found.
   
    """
    permission_classes = [IsSuperAdmin]
    throttle_classes = [UserListThrottle]
    serializer_class = serializers.ReviewUserManagerRequestSerializer
    lookup_field = "pk"
    queryset = ComplexManagerRequest.objects.all()


    @extend_schema(
            request=serializers.ReviewUserManagerRequestSerializer
    )
    def update(self, request, *args, **kwargs):
        # DRF passes partial=True here for PATCH. This endpoint has always
        # behaved as a partial update, so consume the kwarg and keep that
        # contract for both PUT and PATCH.
        kwargs.pop("partial", None)

        with transaction.atomic():
            instance = get_object_or_404(
                ComplexManagerRequest.objects.select_for_update().select_related("user"),
                pk=kwargs.get(self.lookup_field),
            )
            self.check_object_permissions(request, instance)

            previous_status = instance.status
            serializer = self.get_serializer(instance, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            application = serializer.save()

        logger.info(
            "Manager application reviewed",
            extra={
                "event": "review_manager_application",
                "application_id": application.id,
                "admin_id": request.user.id,
                "previous_status": previous_status,
                "new_status": application.status,
                "timestamp": application.reviewed_at.isoformat(),
            },
        )

        return Response(
            {"message":"Request reviewed successfully"}
        ,status=status.HTTP_200_OK)
        



class ManagerRequestDetailView(RetrieveAPIView):
    """Retrieve a single complex manager application for SuperAdmins."""

    permission_classes = [IsSuperAdmin]
    throttle_classes = [UserListThrottle]
    serializer_class = serializers.ManagerRequestDetailSerializer
    queryset = ComplexManagerRequest.objects.select_related(
        "user__profile", "reviewed_by__profile"
    )


class ListUserRequestManagerView(ListAPIView):
    """
        api will return a list of users request whoam want to be a complex manager for admin
        admin can review their request 

        args:
            required IsSuperAdmin permission
            HTTP method : GET
            JWT token
        returns:
                list of users requests 
                provides searching and filtering data
                200 OK status code  

    """
    permission_classes = [IsSuperAdmin]
    serializer_class = serializers.UserRequestManagerSerializer
    pagination_class = UserPagination
    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        filters.OrderingFilter,
    ]
    search_fields = ["status"]
    filterset_class = ComplexManagerRequestFilter
    throttle_classes = [UserListThrottle]

    def list(self, request, *args, **kwargs):
        
        logger.info(
            "User list requested",
            extra={
                "event":"user_list_view",
                "admin_id":request.user.id,
                "search": request.query_params.get("search"),
                "page":request.query_params.get("page"),
            }
        )
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return ComplexManagerRequest.objects.select_related("user__profile","reviewed_by__profile").all()
        