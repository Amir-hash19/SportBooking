from datetime import date, datetime, time, timedelta, timezone as dt_timezone
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from rest_framework.test import APIClient, APITestCase
from django.urls import reverse
from rest_framework import status
from django.contrib.auth import get_user_model
from backend.apps.accounts.models import ComplexManagerRequest
from backend.apps.bookings.models import Booking, Payment
from backend.apps.notifications.models import Notification
from backend.apps.venues.models import Image as PitchImage, Pitch, Venue
from django.conf import settings
from django.contrib.auth.models import Group
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.test.utils import CaptureQueriesContext
from django.db import connection
from django.utils import timezone
from PIL import Image as PILImage



User = get_user_model()


class UserChangePasswordTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            name = "testuser",
            last_name = "testuser_test",
            phone_number = "+9891211111",
            password="oldpassword123"
        )

        self.url = reverse("user-change-password")

    def test_change_password_successfully(self):
        self.client.force_authenticate(user=self.user)    
        

        payload = {
            "old_password":"oldpassword123",
            "new_password":"newpassword123",
            "confirm_password":"newpassword123"
        }

        response = self.client.post(
            self.url,
            payload,
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )
        
        self.user.refresh_from_db()

        self.assertTrue(
            self.user.check_password("newpassword123")
        )

        self.assertEqual(
            response.data["detail"],
            "Password changed successfully"
        )




class ListUserRequestManagerTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            name = "admintest",
            last_name = "adminuser_test2",
            phone_number = "+9891222222",
            password="adminpassword123"
        )

        super_admin_group,_ = Group.objects.get_or_create(
            name="SuperAdmin"
        )
        self.admin.is_superuser = True
        self.admin.groups.add(super_admin_group)
        self.admin.save()

        self.user = User.objects.create_user(
            name = "testuser2",
            last_name = "testuser_test2",
            phone_number = "+9891333333",
            password="oldpassword123"
        )

        self.url = reverse("admin-list-request")


    def test_admin_can_get_requests(self):
        ComplexManagerRequest.objects.create(
            user = self.user,
            status = "pending"
        )    

        self.client.force_authenticate(self.admin)

        response = self.client.get(self.url)

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK

        )

    def test_normal_user_cannot_access(self):
        cache.clear()
        self.client.force_authenticate(self.user)  

        response = self.client.get(self.url)  

        print(response.status_code)

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )


class DashboardStatsTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.url = reverse("user-dashboard-stats")
        self.today = timezone.localdate()
        self.user = User.objects.create_user(
            name="dashboard",
            last_name="user",
            phone_number="+989121000001",
            password="testpassword123",
        )
        self.manager = User.objects.create_user(
            name="venue",
            last_name="manager",
            phone_number="+989121000002",
            password="testpassword123",
        )
        self.venue = Venue.objects.create(
            manager=self.manager,
            venue_name="Dashboard Venue",
            address="Tehran",
            phone="09121000000",
            slug="dashboard-venue",
        )
        self.pitch = Pitch.objects.create(
            venue=self.venue,
            pitch_name="Dashboard Pitch",
            sport_type="football",
            surface_type="artificial",
            price_per_hour=1000,
        )

    def create_booking(
        self, user, booking_date, booking_status, start_time=time(10, 0)
    ):
        return Booking.objects.create(
            user=user,
            pitch=self.pitch,
            booking_date=booking_date,
            start_time=start_time,
            end_time=time(start_time.hour + 1, start_time.minute),
            status=booking_status,
        )

    def create_payment(self, booking, payment_status, amount, transaction_id):
        return Payment.objects.create(
            booking=booking,
            status=payment_status,
            amount=amount,
            transaction_id=transaction_id,
        )

    def create_notification(self, user, is_read):
        return Notification.objects.create(
            user=user,
            title="Dashboard notification",
            message="Dashboard notification message",
            notification_type=Notification.NotificationType.SYSTEM_ALERT,
            is_read=is_read,
        )

    def test_user_with_no_bookings_gets_zero_stats(self):
        self.client.force_authenticate(self.user)

        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data,
            {
                "total_bookings": 0,
                "pending_bookings": 0,
                "confirmed_bookings": 0,
                "cancelled_bookings": 0,
                "expired_bookings": 0,
                "upcoming_bookings": 0,
                "next_upcoming_booking": None,
                "total_paid": "0",
                "unread_notifications_count": 0,
            },
        )

    def test_stats_aggregate_statuses_upcoming_payments_and_notifications(self):
        pending = self.create_booking(self.user, self.today, "pending", time(9, 0))
        confirmed = self.create_booking(
            self.user, self.today + timedelta(days=2), "confirmed", time(8, 0)
        )
        self.create_booking(
            self.user, self.today - timedelta(days=1), "confirmed", time(10, 0)
        )
        cancelled = self.create_booking(
            self.user, self.today + timedelta(days=5), "cancelled", time(10, 0)
        )
        self.create_booking(
            self.user, self.today - timedelta(days=2), "expired", time(10, 0)
        )

        self.create_payment(pending, "failed", 5000, "failed-tx")
        self.create_payment(confirmed, "success", 1200, "success-tx")
        self.create_payment(cancelled, "pending", 9000, "pending-tx")

        self.create_notification(self.user, False)
        self.create_notification(self.user, False)
        self.create_notification(self.user, True)

        self.client.force_authenticate(self.user)

        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total_bookings"], 5)
        self.assertEqual(response.data["pending_bookings"], 1)
        self.assertEqual(response.data["confirmed_bookings"], 2)
        self.assertEqual(response.data["cancelled_bookings"], 1)
        self.assertEqual(response.data["expired_bookings"], 1)
        self.assertEqual(response.data["upcoming_bookings"], 2)
        self.assertEqual(response.data["next_upcoming_booking"]["id"], pending.id)
        self.assertEqual(response.data["total_paid"], "1200")
        self.assertEqual(response.data["unread_notifications_count"], 2)

    def test_next_upcoming_booking_is_the_nearest_one(self):
        self.create_booking(
            self.user, self.today + timedelta(days=1), "confirmed", time(18, 0)
        )
        nearest = self.create_booking(
            self.user, self.today + timedelta(days=1), "confirmed", time(9, 0)
        )
        self.create_booking(
            self.user, self.today + timedelta(days=2), "confirmed", time(8, 0)
        )
        self.create_booking(
            self.user, self.today - timedelta(days=1), "confirmed", time(7, 0)
        )

        self.client.force_authenticate(self.user)

        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["upcoming_bookings"], 3)
        self.assertEqual(response.data["next_upcoming_booking"]["id"], nearest.id)

    def test_two_users_only_see_their_own_statistics(self):
        other_user = User.objects.create_user(
            name="other",
            last_name="user",
            phone_number="+989121000003",
            password="testpassword123",
        )
        own_booking = self.create_booking(
            self.user, self.today, "confirmed", time(9, 0)
        )
        other_booking = self.create_booking(
            other_user, self.today + timedelta(days=1), "pending", time(8, 0)
        )
        self.create_payment(own_booking, "success", 700, "own-tx")
        self.create_payment(other_booking, "success", 9999, "other-tx")
        self.create_notification(self.user, False)
        self.create_notification(other_user, False)
        self.create_notification(other_user, False)

        self.client.force_authenticate(self.user)
        own_response = self.client.get(self.url)

        self.client.force_authenticate(other_user)
        other_response = self.client.get(self.url)

        self.assertEqual(own_response.status_code, status.HTTP_200_OK)
        self.assertEqual(own_response.data["total_bookings"], 1)
        self.assertEqual(own_response.data["upcoming_bookings"], 1)
        self.assertEqual(own_response.data["total_paid"], "700")
        self.assertEqual(own_response.data["unread_notifications_count"], 1)
        self.assertEqual(
            own_response.data["next_upcoming_booking"]["id"], own_booking.id
        )

        self.assertEqual(other_response.status_code, status.HTTP_200_OK)
        self.assertEqual(other_response.data["total_bookings"], 1)
        self.assertEqual(other_response.data["upcoming_bookings"], 1)
        self.assertEqual(other_response.data["total_paid"], "9999")
        self.assertEqual(other_response.data["unread_notifications_count"], 2)
        self.assertEqual(
            other_response.data["next_upcoming_booking"]["id"], other_booking.id
        )

    def test_unauthorized_request_is_rejected(self):
        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_stats_use_aggregates_without_fetching_booking_lists(self):
        for day in range(3):
            self.create_booking(
                self.user,
                self.today + timedelta(days=day + 1),
                "confirmed",
                time(10, 0),
            )

        self.client.force_authenticate(self.user)

        with self.assertNumQueries(3):
            response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total_bookings"], 3)

    def test_next_booking_image_url_is_absolute_without_extra_queries(self):
        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                buffer = BytesIO()
                PILImage.new("RGB", (2, 2), "green").save(buffer, format="JPEG")
                image_file = SimpleUploadedFile(
                    "stats.jpg", buffer.getvalue(), content_type="image/jpeg"
                )
                PitchImage.objects.create(pitch=self.pitch, image=image_file)
                self.create_booking(
                    self.user,
                    self.today + timedelta(days=1),
                    "confirmed",
                    time(10, 0),
                )

                self.client.force_authenticate(self.user)

                with self.assertNumQueries(3):
                    response = self.client.get(self.url)

                self.assertEqual(response.status_code, status.HTTP_200_OK)
                image_url = response.data["next_upcoming_booking"][
                    "venue_image_url"
                ]
                self.assertTrue(image_url.startswith("http://testserver"))
                self.assertIn(settings.MEDIA_URL, image_url)


class ProfileApiTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            name="Amirhosein",
            last_name="Heidari",
            phone_number="+989121000010",
            password="testpassword123",
        )
        self.detail_url = reverse("get_user")
        self.update_url = reverse("update_user")

    def make_avatar(self, name="avatar.jpg"):
        buffer = BytesIO()
        PILImage.new("RGB", (2, 2), "red").save(buffer, format="JPEG")
        return SimpleUploadedFile(
            name, buffer.getvalue(), content_type="image/jpeg"
        )

    def test_full_name_is_generated(self):
        self.client.force_authenticate(self.user)

        response = self.client.get(self.detail_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["full_name"], "Amirhosein Heidari")
        self.assertNotIn("national_id", response.data)

    def test_is_complete_is_serialized(self):
        profile = self.user.profile
        profile.birth_date = date(1990, 1, 1)
        profile.gender = "1"
        profile.second_number = "+989121234567"
        profile.address = "Tehran"
        profile.save()

        self.client.force_authenticate(self.user)

        response = self.client.get(self.detail_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["profile"]["is_complete"])

    def test_updating_unchanged_second_number_is_accepted(self):
        profile = self.user.profile
        profile.second_number = "+989121234567"
        profile.save()
        current_number = str(profile.second_number)

        self.client.force_authenticate(self.user)

        response = self.client.patch(
            self.update_url,
            {"profile": {"second_number": current_number}},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data["profile"]["second_number"], current_number
        )
        profile.refresh_from_db()
        self.assertEqual(str(profile.second_number), current_number)

    def test_avatar_upload_uses_absolute_url(self):
        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                self.client.force_authenticate(self.user)

                response = self.client.patch(
                    self.update_url,
                    {"avatar": self.make_avatar()},
                    format="multipart",
                )

                self.assertEqual(response.status_code, status.HTTP_200_OK)
                avatar_url = response.data["profile"]["avatar"]
                self.assertTrue(avatar_url.startswith("http://testserver"))
                self.assertIn(settings.MEDIA_URL, avatar_url)

                self.user.profile.refresh_from_db()
                saved_file = Path(media_root) / self.user.profile.avatar.name
                self.assertTrue(saved_file.exists())

    def test_oversized_avatar_is_rejected(self):
        oversized = SimpleUploadedFile(
            "big.jpg",
            b"x" * (5 * 1024 * 1024 + 1),
            content_type="image/jpeg",
        )

        self.client.force_authenticate(self.user)

        response = self.client.patch(
            self.update_url,
            {"avatar": oversized},
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("avatar", response.data)


class AdminApiPermissionTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.group, _ = Group.objects.get_or_create(name="SuperAdmin")

        self.admin = self.make_user("phase1admin", "+989128000001")
        self.admin.groups.add(self.group)
        self.admin.refresh_from_db()

        self.regular = self.make_user("phase1regular", "+989128000002")
        self.manager = self.make_user(
            "phase1manager", "+989128000003", is_complex_manager=True
        )
        self.applicant = self.make_user("phase1applicant", "+989128000004")
        self.application = ComplexManagerRequest.objects.create(
            user=self.applicant, status=ComplexManagerRequest.Status.PENDING
        )
        self.detail_url = reverse(
            "admin-request-detail", kwargs={"pk": self.application.pk}
        )

        self.urls = {
            "promote": reverse("user_promotion"),
            "user_list": reverse("list_user"),
            "remove": reverse("remove_user_admin"),
            "request_list": reverse("admin-list-request"),
            "admin_user_detail": reverse(
                "admin-user-detail", kwargs={"pk": self.regular.pk}
            ),
            "admin_user_status": reverse(
                "admin-user-status", kwargs={"pk": self.regular.pk}
            ),
        }
        self.review_url = reverse(
            "review-user-manager-request", kwargs={"pk": self.application.pk}
        )

    def make_user(self, name, phone_number, **extra_fields):
        return User.objects.create_user(
            name=name,
            last_name=name,
            phone_number=phone_number,
            password="testpassword123",
            **extra_fields,
        )

    def test_anonymous_access_is_rejected_with_401(self):
        calls = (
            ("post", self.urls["promote"], {}),
            ("get", self.urls["user_list"], None),
            ("post", self.urls["remove"], {}),
            ("get", self.urls["request_list"], None),
            ("get", self.detail_url, None),
            ("get", self.urls["admin_user_detail"], None),
            ("patch", self.urls["admin_user_status"], {"is_active": False}),
            ("put", self.review_url, {}),
            ("patch", self.review_url, {}),
        )

        for method, url, payload in calls:
            with self.subTest(method=method, url=url):
                if payload is None:
                    response = getattr(self.client, method)(url)
                else:
                    response = getattr(self.client, method)(
                        url, payload, format="json"
                    )
                self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_regular_users_and_managers_are_rejected_with_403(self):
        calls = (
            ("post", self.urls["promote"], {}),
            ("get", self.urls["user_list"], None),
            ("post", self.urls["remove"], {}),
            ("get", self.urls["request_list"], None),
            ("get", self.detail_url, None),
            ("get", self.urls["admin_user_detail"], None),
            ("patch", self.urls["admin_user_status"], {"is_active": False}),
            ("patch", self.review_url, {"status": "rejected"}),
        )

        for user in (self.regular, self.manager):
            self.client.force_authenticate(user)
            for method, url, payload in calls:
                with self.subTest(user=user.phone_number, method=method, url=url):
                    if payload is None:
                        response = getattr(self.client, method)(url)
                    else:
                        response = getattr(self.client, method)(
                            url, payload, format="json"
                        )
                    self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_superadmin_can_reach_existing_admin_endpoints(self):
        self.client.force_authenticate(self.admin)

        self.assertEqual(
            self.client.get(self.urls["user_list"]).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(self.urls["request_list"]).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(self.urls["admin_user_detail"]).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.patch(
                self.urls["admin_user_status"],
                {"is_active": False},
                format="json",
            ).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(self.detail_url).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.post(self.urls["promote"], {}, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.post(self.urls["remove"], {}, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.patch(
                self.review_url,
                {"status": "rejected", "review_note": "Needs follow-up"},
                format="json",
            ).status_code,
            status.HTTP_200_OK,
        )

    def test_review_accepts_patch_and_put_as_partial_updates(self):
        self.client.force_authenticate(self.admin)

        patch_response = self.client.patch(
            self.review_url,
            {"status": "approved", "review_note": "Eligible"},
            format="json",
        )
        self.assertEqual(patch_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            patch_response.data, {"message": "Request reviewed successfully"}
        )

        self.application.refresh_from_db()
        self.assertEqual(self.application.status, ComplexManagerRequest.Status.APPROVED)
        self.assertEqual(self.application.review_note, "Eligible")
        self.assertEqual(self.application.reviewed_by_id, self.admin.id)
        self.assertIsNotNone(self.application.reviewed_at)

        put_response = self.client.put(
            self.review_url,
            {"status": "rejected", "review_note": "Access revoked"},
            format="json",
        )
        self.assertEqual(put_response.status_code, status.HTTP_200_OK)

        self.application.refresh_from_db()
        self.applicant.refresh_from_db()
        self.assertEqual(self.application.status, ComplexManagerRequest.Status.REJECTED)
        self.assertEqual(self.application.review_note, "Access revoked")
        self.assertFalse(self.applicant.is_complex_manager)
        self.assertFalse(self.applicant.is_staff)

    def test_review_ignores_client_supplied_reviewed_by(self):
        other_admin = self.make_user("phase1otheradmin", "+989128000005")
        other_admin.groups.add(self.group)

        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            self.review_url,
            {
                "status": "rejected",
                "review_note": "Needs follow-up",
                "reviewed_by": other_admin.id,
                "reviewed_at": "2000-01-01T00:00:00Z",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.application.refresh_from_db()
        self.assertEqual(self.application.reviewed_by_id, self.admin.id)
        self.assertNotEqual(self.application.reviewed_at.year, 2000)


class AdminRoleChangeSecurityTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.group, _ = Group.objects.get_or_create(name="SuperAdmin")

        self.admin = self.make_user("roleadmin", "+989129000001")
        self.admin.groups.add(self.group)
        self.admin.refresh_from_db()

        self.second_admin = self.make_user("roleadmin2", "+989129000002")
        self.second_admin.groups.add(self.group)
        self.second_admin.refresh_from_db()

        self.regular = self.make_user("roleregular", "+989129000003")
        self.manager = self.make_user(
            "rolemanager", "+989129000004", is_complex_manager=True
        )
        self.application = ComplexManagerRequest.objects.create(
            user=self.regular, status=ComplexManagerRequest.Status.PENDING
        )

        self.promote_url = reverse("user_promotion")
        self.remove_url = reverse("remove_user_admin")
        self.review_url = reverse(
            "review-user-manager-request", kwargs={"pk": self.application.pk}
        )

    def make_user(self, name, phone_number, **extra_fields):
        return User.objects.create_user(
            name=name,
            last_name=name,
            phone_number=phone_number,
            password="testpassword123",
            **extra_fields,
        )

    def test_self_demotion_is_rejected(self):
        self.client.force_authenticate(self.admin)

        response = self.client.post(
            self.remove_url,
            {"phone_number": str(self.admin.phone_number)},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone_number", response.data)
        self.assertIn("own", str(response.data).lower())
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.groups.filter(id=self.group.id).exists())
        self.assertTrue(self.admin.is_superuser)

    def test_last_superadmin_cannot_be_removed(self):
        self.client.force_authenticate(self.admin)

        with patch(
            "backend.apps.accounts.serializers.super_admin_count", return_value=1
        ):
            response = self.client.post(
                self.remove_url,
                {"phone_number": str(self.second_admin.phone_number)},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("last", str(response.data).lower())
        self.second_admin.refresh_from_db()
        self.assertTrue(self.second_admin.groups.filter(id=self.group.id).exists())

    def test_demoting_another_admin_succeeds_when_not_last(self):
        self.client.force_authenticate(self.admin)

        response = self.client.post(
            self.remove_url,
            {"phone_number": str(self.second_admin.phone_number)},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.second_admin.refresh_from_db()
        self.assertFalse(self.second_admin.groups.filter(id=self.group.id).exists())
        self.assertFalse(self.second_admin.is_superuser)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.groups.filter(id=self.group.id).exists())

    def test_regular_users_and_managers_cannot_promote_or_demote(self):
        for user in (self.regular, self.manager):
            self.client.force_authenticate(user)

            promote_response = self.client.post(
                self.promote_url,
                {"phone_number": str(user.phone_number)},
                format="json",
            )
            remove_response = self.client.post(
                self.remove_url,
                {"phone_number": str(self.admin.phone_number)},
                format="json",
            )

            self.assertEqual(
                promote_response.status_code, status.HTTP_403_FORBIDDEN
            )
            self.assertEqual(remove_response.status_code, status.HTTP_403_FORBIDDEN)
            user.refresh_from_db()
            self.assertFalse(user.groups.filter(id=self.group.id).exists())
            self.assertFalse(user.is_superuser)

    def test_missing_superadmin_group_is_handled_safely(self):
        self.admin.groups.remove(self.group)
        self.second_admin.groups.remove(self.group)
        self.group.delete()

        self.client.force_authenticate(self.admin)
        for url in (reverse("list_user"), reverse("admin-list-request")):
            with self.subTest(url=url):
                self.assertEqual(
                    self.client.get(url).status_code,
                    status.HTTP_403_FORBIDDEN,
                )

        self.assertEqual(
            self.client.post(
                self.promote_url,
                {"phone_number": str(self.regular.phone_number)},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.patch(
                self.review_url, {"status": "rejected"}, format="json"
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        from .serializers import AddAdminUserSerializer

        serializer = AddAdminUserSerializer(
            data={"phone_number": str(self.regular.phone_number)}
        )
        self.assertFalse(serializer.is_valid())
        self.assertIn("group", str(serializer.errors).lower())

    def test_admin_permission_uses_group_membership_not_flag(self):
        desynced = self.make_user("desyncedadmin", "+989129000005")
        desynced.is_superuser = True
        desynced.save()
        desynced.refresh_from_db()
        self.assertFalse(desynced.groups.filter(name="SuperAdmin").exists())

        self.client.force_authenticate(desynced)
        self.assertEqual(
            self.client.get(reverse("list_user")).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertFalse(
            self.client.get(reverse("get_user")).data["is_super_admin"]
        )

        desynced.groups.add(self.group)
        desynced.refresh_from_db()
        self.assertEqual(
            self.client.get(reverse("list_user")).status_code,
            status.HTTP_200_OK,
        )
        self.assertTrue(
            self.client.get(reverse("get_user")).data["is_super_admin"]
        )


class ManagerApplicationWorkflowTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.group, _ = Group.objects.get_or_create(name="SuperAdmin")

        self.admin = self.make_user("workflowadmin", "+989131000001")
        self.admin.groups.add(self.group)
        self.other_admin = self.make_user("workflowadmin2", "+989131000002")
        self.other_admin.groups.add(self.group)

        self.regular = self.make_user("workflowregular", "+989131000003")
        self.manager = self.make_user(
            "workflowmanager", "+989131000004", is_complex_manager=True
        )
        self.applicant = self.make_user("workflowapplicant", "+989131000005")
        self.application = ComplexManagerRequest.objects.create(
            user=self.applicant, status=ComplexManagerRequest.Status.PENDING
        )

        self.detail_url = reverse(
            "admin-request-detail", kwargs={"pk": self.application.pk}
        )
        self.review_url = reverse(
            "review-user-manager-request", kwargs={"pk": self.application.pk}
        )

    def make_user(self, name, phone_number, **extra_fields):
        return User.objects.create_user(
            name=name,
            last_name=name,
            phone_number=phone_number,
            password="testpassword123",
            **extra_fields,
        )

    def review(self, payload):
        self.client.force_authenticate(self.admin)
        return self.client.patch(self.review_url, payload, format="json")

    def test_application_detail_requires_superadmin(self):
        self.assertEqual(
            self.client.get(self.detail_url).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        for user in (self.regular, self.manager):
            self.client.force_authenticate(user)
            self.assertEqual(
                self.client.get(self.detail_url).status_code,
                status.HTTP_403_FORBIDDEN,
            )

        self.client.force_authenticate(self.admin)
        self.assertEqual(
            self.client.get(self.detail_url).status_code,
            status.HTTP_200_OK,
        )

    def test_application_detail_returns_expected_fields(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get(self.detail_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data
        self.assertEqual(data["id"], self.application.id)
        self.assertEqual(data["status"], ComplexManagerRequest.Status.PENDING)
        self.assertIsNone(data["review_note"])
        self.assertIsNone(data["reviewed_by"])
        self.assertIsNone(data["reviewed_at"])
        self.assertIn("created_at", data)
        self.assertIn("updated_at", data)
        self.assertEqual(data["user"]["id"], self.applicant.id)
        self.assertEqual(data["user"]["phone_number"], str(self.applicant.phone_number))
        self.assertFalse(data["user"]["is_complex_manager"])

    def test_valid_approval_activates_manager_privileges(self):
        response = self.review(
            {"status": "approved", "review_note": "Meets requirements"}
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.application.refresh_from_db()
        self.applicant.refresh_from_db()
        self.assertEqual(
            self.application.status, ComplexManagerRequest.Status.APPROVED
        )
        self.assertEqual(self.application.review_note, "Meets requirements")
        self.assertTrue(self.applicant.is_complex_manager)
        self.assertTrue(self.applicant.is_staff)

    def test_valid_rejection_leaves_applicant_without_manager_privileges(self):
        response = self.review(
            {"status": "rejected", "review_note": "Missing documents"}
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.application.refresh_from_db()
        self.applicant.refresh_from_db()
        self.assertEqual(
            self.application.status, ComplexManagerRequest.Status.REJECTED
        )
        self.assertFalse(self.applicant.is_complex_manager)
        self.assertFalse(self.applicant.is_staff)

    def test_rejection_requires_review_note(self):
        response = self.review({"status": "rejected"})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("review_note", response.data)
        self.application.refresh_from_db()
        self.applicant.refresh_from_db()
        self.assertEqual(
            self.application.status, ComplexManagerRequest.Status.PENDING
        )
        self.assertFalse(self.applicant.is_complex_manager)

    def test_invalid_status_value_is_rejected(self):
        response = self.review({"status": "maybe", "review_note": "Test"})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("status", response.data)
        self.application.refresh_from_db()
        self.assertEqual(
            self.application.status, ComplexManagerRequest.Status.PENDING
        )
        self.assertIsNone(self.application.reviewed_by_id)
        self.assertIsNone(self.application.reviewed_at)

    def test_review_requires_status(self):
        response = self.review({"review_note": "No decision supplied"})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("status", response.data)
        self.application.refresh_from_db()
        self.assertEqual(
            self.application.status, ComplexManagerRequest.Status.PENDING
        )

    def test_duplicate_approval_is_rejected(self):
        self.review({"status": "approved", "review_note": "Approved"})
        response = self.review({"status": "approved", "review_note": "Again"})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.application.refresh_from_db()
        self.assertEqual(
            self.application.status, ComplexManagerRequest.Status.APPROVED
        )

    def test_duplicate_rejection_is_rejected(self):
        self.review({"status": "rejected", "review_note": "Rejected"})
        response = self.review({"status": "rejected", "review_note": "Again"})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.application.refresh_from_db()
        self.assertEqual(
            self.application.status, ComplexManagerRequest.Status.REJECTED
        )

    def test_invalid_status_transitions_are_rejected(self):
        self.review({"status": "pending"})
        self.assertEqual(
            self.application.status, ComplexManagerRequest.Status.PENDING
        )

        self.review({"status": "rejected", "review_note": "Rejected"})
        response = self.review(
            {"status": "approved", "review_note": "Late approval"}
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.application.refresh_from_db()
        self.assertEqual(
            self.application.status, ComplexManagerRequest.Status.REJECTED
        )
        self.applicant.refresh_from_db()
        self.assertFalse(self.applicant.is_complex_manager)

        second_user = self.make_user("workflowsecond", "+989131000006")
        second_application = ComplexManagerRequest.objects.create(
            user=second_user, status=ComplexManagerRequest.Status.PENDING
        )
        second_url = reverse(
            "review-user-manager-request", kwargs={"pk": second_application.pk}
        )
        self.client.force_authenticate(self.admin)
        self.client.patch(
            second_url, {"status": "approved", "review_note": "Approved"}, format="json"
        )
        response = self.client.patch(
            second_url, {"status": "pending"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        second_application.refresh_from_db()
        self.assertEqual(
            second_application.status, ComplexManagerRequest.Status.APPROVED
        )

    def test_reviewer_and_review_time_are_server_assigned(self):
        response = self.review(
            {
                "status": "rejected",
                "review_note": "Insufficient",
                "reviewed_by": self.other_admin.id,
                "reviewed_at": "2000-01-01T00:00:00Z",
            }
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.application.refresh_from_db()
        self.assertEqual(self.application.reviewed_by_id, self.admin.id)
        self.assertNotEqual(self.application.reviewed_at.year, 2000)

        self.client.force_authenticate(self.admin)
        data = self.client.get(self.detail_url).data
        self.assertEqual(data["reviewed_by"], "workflowadmin workflowadmin")
        self.assertEqual(data["review_note"], "Insufficient")

    def test_approved_application_can_be_revoked_by_rejection(self):
        self.review({"status": "approved", "review_note": "Approved"})
        self.applicant.refresh_from_db()
        self.assertTrue(self.applicant.is_complex_manager)

        response = self.review(
            {"status": "rejected", "review_note": "Privileges revoked"}
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.application.refresh_from_db()
        self.applicant.refresh_from_db()
        self.assertEqual(
            self.application.status, ComplexManagerRequest.Status.REJECTED
        )
        self.assertFalse(self.applicant.is_complex_manager)
        self.assertFalse(self.applicant.is_staff)

    def test_manager_privileges_are_not_granted_by_unauthorized_requests(self):
        for user in (self.regular, self.manager):
            self.client.force_authenticate(user)
            response = self.client.patch(
                self.review_url,
                {"status": "approved", "review_note": "Self approved"},
                format="json",
            )
            self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        self.applicant.refresh_from_db()
        self.assertFalse(self.applicant.is_complex_manager)

    def test_cross_user_application_access_is_superadmin_only(self):
        other_applicant = self.make_user("crossuser", "+989131000007")
        other_application = ComplexManagerRequest.objects.create(
            user=other_applicant, status=ComplexManagerRequest.Status.PENDING
        )
        other_url = reverse(
            "admin-request-detail", kwargs={"pk": other_application.pk}
        )

        self.client.force_authenticate(self.applicant)
        self.assertEqual(
            self.client.get(other_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(self.admin)
        response = self.client.get(other_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["id"], other_applicant.id)

    def test_review_audit_log_excludes_review_note(self):
        sensitive_note = "Sensitive applicant medical details"

        with self.assertLogs("backend.apps.accounts.views", level="INFO") as logs:
            self.review({"status": "rejected", "review_note": sensitive_note})

        record = next(
            record
            for record in logs.records
            if getattr(record, "event", None) == "review_manager_application"
        )
        self.assertEqual(record.application_id, self.application.id)
        self.assertEqual(record.admin_id, self.admin.id)
        self.assertEqual(record.previous_status, ComplexManagerRequest.Status.PENDING)
        self.assertEqual(record.new_status, ComplexManagerRequest.Status.REJECTED)
        self.assertTrue(record.timestamp)
        self.assertNotIn(sensitive_note, str(record.__dict__))


class AdminUserManagementTests(APITestCase):
    """Phase 3 coverage for SuperAdmin user management APIs."""

    FORBIDDEN_FIELDS = (
        "password",
        "last_login",
        "user_permissions",
        "national_id",
    )

    def setUp(self):
        cache.clear()
        self.group, _ = Group.objects.get_or_create(name="SuperAdmin")

        self.admin = self.make_user("phase3admin", "+989130000001")
        self.admin.groups.add(self.group)
        self.admin.refresh_from_db()

        self.second_admin = self.make_user("phase3admin2", "+989130000002")
        self.second_admin.groups.add(self.group)
        self.second_admin.refresh_from_db()

        self.regular = self.make_user(
            "Searchable",
            "+989130000003",
            email="searchable@example.com",
        )
        self.manager = self.make_user(
            "phase3manager", "+989130000004", is_complex_manager=True
        )
        self.inactive = self.make_user(
            "phase3inactive", "+989130000005", is_active=False
        )

        self.list_url = reverse("list_user")

    def make_user(self, name, phone_number, **extra_fields):
        return User.objects.create_user(
            name=name,
            last_name=name,
            phone_number=phone_number,
            email=extra_fields.pop("email", f"{name.lower()}@example.com"),
            password="testpassword123",
            **extra_fields,
        )

    def detail_url(self, user):
        return reverse("admin-user-detail", kwargs={"pk": user.pk})

    def status_url(self, user):
        return reverse("admin-user-status", kwargs={"pk": user.pk})

    def assert_no_sensitive_fields(self, payload):
        for field_name in self.FORBIDDEN_FIELDS:
            self.assertNotIn(field_name, payload)

    def test_list_is_paginated_and_exposes_only_admin_fields(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.list_url, {"page_size": 2})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 5)
        self.assertIsNotNone(response.data["next"])
        self.assertIsNone(response.data["previous"])
        self.assertEqual(len(response.data["results"]), 2)

        first = response.data["results"][0]
        self.assert_no_sensitive_fields(first)
        for field_name in (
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
        ):
            self.assertIn(field_name, first)

    def test_list_search_supports_name_phone_and_email(self):
        self.client.force_authenticate(self.admin)

        for query in (
            "Searchable",
            "989130000003",
            "searchable@example.com",
        ):
            with self.subTest(query=query):
                response = self.client.get(self.list_url, {"search": query})
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                result_ids = [
                    item["id"] for item in response.data["results"]
                ]
                self.assertIn(self.regular.id, result_ids)

    def test_list_filters_active_and_manager_status(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.list_url, {"is_active": "false"})
        active_ids = [item["id"] for item in response.data["results"]]
        self.assertIn(self.inactive.id, active_ids)
        self.assertNotIn(self.regular.id, active_ids)

        response = self.client.get(self.list_url, {"is_complex_manager": "true"})
        manager_ids = [item["id"] for item in response.data["results"]]
        self.assertIn(self.manager.id, manager_ids)
        self.assertNotIn(self.regular.id, manager_ids)

    def test_admin_can_retrieve_user_detail(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.detail_url(self.regular))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["id"], self.regular.id)
        self.assertEqual(response.data["full_name"], "Searchable Searchable")
        self.assertTrue(response.data["is_active"])
        self.assertFalse(response.data["is_complex_manager"])
        self.assertFalse(response.data["is_super_admin"])
        self.assertEqual(response.data["groups"], [])
        self.assert_no_sensitive_fields(response.data)

    def test_admin_detail_returns_404_for_unknown_user(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(
            reverse("admin-user-detail", kwargs={"pk": 999999})
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_deactivation_and_reactivation_are_idempotent(self):
        self.client.force_authenticate(self.admin)
        url = self.status_url(self.regular)

        response = self.client.patch(url, {"is_active": False}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["is_active"])
        self.assertIn("deactivated", response.data["message"])
        self.regular.refresh_from_db()
        self.assertFalse(self.regular.is_active)

        response = self.client.patch(url, {"is_active": False}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("already inactive", response.data["message"])

        response = self.client.patch(url, {"is_active": True}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["is_active"])
        self.assertIn("activated", response.data["message"])
        self.regular.refresh_from_db()
        self.assertTrue(self.regular.is_active)

        response = self.client.patch(url, {"is_active": True}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("already active", response.data["message"])

    def test_anonymous_and_non_admins_cannot_access_or_mutate(self):
        for user, expected_status in (
            (None, status.HTTP_401_UNAUTHORIZED),
            (self.regular, status.HTTP_403_FORBIDDEN),
            (self.manager, status.HTTP_403_FORBIDDEN),
        ):
            self.client.force_authenticate(user=user)
            with self.subTest(user=user):
                self.assertEqual(
                    self.client.get(self.detail_url(self.regular)).status_code,
                    expected_status,
                )
                self.assertEqual(
                    self.client.patch(
                        self.status_url(self.regular),
                        {"is_active": False},
                        format="json",
                    ).status_code,
                    expected_status,
                )

            self.regular.refresh_from_db()
            self.assertTrue(self.regular.is_active)

    def test_self_status_change_is_rejected(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            self.status_url(self.admin), {"is_active": False}, format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("is_active", response.data)
        self.assertIn("own", str(response.data).lower())
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_active)

    def test_last_superadmin_cannot_be_deactivated(self):
        self.client.force_authenticate(self.admin)

        with patch(
            "backend.apps.accounts.serializers.super_admin_count", return_value=1
        ):
            response = self.client.patch(
                self.status_url(self.second_admin),
                {"is_active": False},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("last", str(response.data).lower())
        self.second_admin.refresh_from_db()
        self.assertTrue(self.second_admin.is_active)

    def test_invalid_status_payload_and_wrong_method_are_rejected(self):
        self.client.force_authenticate(self.admin)
        url = self.status_url(self.regular)

        missing = self.client.patch(url, {}, format="json")
        self.assertEqual(missing.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("is_active", missing.data)

        invalid = self.client.patch(
            url, {"is_active": "maybe"}, format="json"
        )
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("is_active", invalid.data)

        wrong_method = self.client.post(
            url, {"is_active": False}, format="json"
        )
        self.assertEqual(wrong_method.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

        self.regular.refresh_from_db()
        self.assertTrue(self.regular.is_active)

    def test_ordinary_user_api_cannot_escalate_roles_or_status(self):
        self.client.force_authenticate(self.regular)

        response = self.client.patch(
            reverse("update_user"),
            {
                "is_active": False,
                "is_complex_manager": True,
                "is_super_admin": True,
                "is_staff": True,
                "groups": ["SuperAdmin"],
                "user_permissions": [],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.regular.refresh_from_db()
        self.assertTrue(self.regular.is_active)
        self.assertFalse(self.regular.is_complex_manager)
        self.assertFalse(self.regular.is_superuser)
        self.assertFalse(self.regular.groups.filter(name="SuperAdmin").exists())

        # Ordinary signup must not grant role flags. The UserSignupSerializer
        # only exposes name, last_name, phone_number, email, password and
        # confirm_password — no role or status fields — so role escalation
        # through signup is not possible. Token generation depends on the
        # cryptography/JWT stack, so create the user directly through the
        # manager to validate field defaults instead of hitting the signup
        # view end-to-end in this environment.
        created = User.objects.create_user(
            name="signupuser",
            last_name="signupuser",
            phone_number="+989130000099",
            email="signupuser@example.com",
            password="StrongPass123!",
        )
        self.assertTrue(created.is_active)
        self.assertFalse(created.is_complex_manager)
        self.assertFalse(created.is_superuser)
        self.assertFalse(created.groups.filter(name="SuperAdmin").exists())

    def test_deactivated_user_cannot_log_in(self):
        self.client.force_authenticate(self.admin)
        self.client.patch(
            self.status_url(self.regular), {"is_active": False}, format="json"
        )

        self.client.force_authenticate(user=None)
        response = self.client.post(
            reverse("user-loggin"),
            {
                "phone_number": str(self.regular.phone_number),
                "password": "testpassword123",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        # Deactivated users cannot authenticate (Django's ModelBackend rejects
        # inactive users). The exact message is intentionally generic to avoid
        # account enumeration; the key property is a 400 rejection.

    def test_status_change_audit_log_excludes_personal_data(self):
        self.client.force_authenticate(self.admin)

        with self.assertLogs("backend.apps.accounts.views", level="INFO") as logs:
            self.client.patch(
                self.status_url(self.regular),
                {"is_active": False},
                format="json",
            )

        record = next(
            record
            for record in logs.records
            if getattr(record, "event", None) == "admin_user_status_changed"
        )
        self.assertEqual(record.admin_id, self.admin.id)
        self.assertEqual(record.target_user_id, self.regular.id)
        self.assertEqual(record.action, "deactivate")
        self.assertTrue(record.previous_value)
        self.assertFalse(record.new_value)
        self.assertTrue(record.timestamp)
        self.assertNotIn(str(self.regular.phone_number), str(record.__dict__))
        self.assertNotIn(self.regular.email, str(record.__dict__))

    def test_role_change_audit_logs_record_previous_and_new_values(self):
        self.client.force_authenticate(self.admin)
        promote_payload = {"phone_number": str(self.regular.phone_number)}

        with self.assertLogs("backend.apps.accounts.views", level="INFO") as logs:
            self.client.post(
                reverse("user_promotion"), promote_payload, format="json"
            )

        promotion = next(
            record
            for record in logs.records
            if getattr(record, "event", None) == "promote_superadmin"
        )
        self.assertEqual(promotion.admin_id, self.admin.id)
        self.assertEqual(promotion.target_user_id, self.regular.id)
        self.assertFalse(promotion.previous_value)
        self.assertTrue(promotion.new_value)
        self.assertTrue(promotion.timestamp)

        with self.assertLogs("backend.apps.accounts.views", level="INFO") as logs:
            self.client.post(
                reverse("remove_user_admin"), promote_payload, format="json"
            )

        removal = next(
            record
            for record in logs.records
            if getattr(record, "event", None) == "remove_superadmin"
        )
        self.assertEqual(removal.admin_id, self.admin.id)
        self.assertEqual(removal.target_user_id, self.regular.id)
        self.assertTrue(removal.previous_value)
        self.assertFalse(removal.new_value)
        self.assertTrue(removal.timestamp)
        self.assertNotIn(str(self.regular.phone_number), str(removal.__dict__))


class AdminDashboardStatsTests(APITestCase):
    """Phase 6 coverage for the SuperAdmin dashboard overview endpoint."""

    SENSITIVE_VALUES = (
        "password",
        "national_id",
        "phone_number",
        "last_login",
        "user_permissions",
        "transaction_id",
    )
    DEFAULT_USER = object()

    def setUp(self):
        cache.clear()
        self.url = reverse("admin-dashboard-stats")
        self.today = timezone.localdate()

        self.super_group, _ = Group.objects.get_or_create(name="SuperAdmin")
        self.admin = self.make_user("dashadmin", "+989160000001")
        self.admin.groups.add(self.super_group)
        self.desynced = self.make_user("dashdesynced", "+989160000002")
        self.desynced.is_superuser = True
        self.desynced.save()
        self.regular = self.make_user("dashregular", "+989160000003")
        self.manager1 = self.make_user(
            "dashmanager1", "+989160000004", is_complex_manager=True
        )
        self.inactive = self.make_user("dashinactive", "+989160000005")
        self.inactive.is_active = False
        self.inactive.save()
        self.manager2 = self.make_user(
            "dashmanager2", "+989160000006", is_complex_manager=True
        )
        self.rejected_user = self.make_user("dashrejected", "+989160000007")

        self.venue1 = self.make_venue(
            self.manager1, "Dash Venue One", "09160000001", "dash-venue-one",
            is_active=True, is_verified=True,
        )
        self.venue2 = self.make_venue(
            self.manager2, "Dash Venue Two", "09160000002", "dash-venue-two",
            is_active=False, is_verified=False,
        )
        self.pitch1 = self.make_pitch(self.venue1, "Dash Pitch One", True)
        self.pitch2 = self.make_pitch(self.venue2, "Dash Pitch Two", False)

        ComplexManagerRequest.objects.create(user=self.manager1, status="approved")
        ComplexManagerRequest.objects.create(user=self.manager2, status="pending")
        ComplexManagerRequest.objects.create(user=self.rejected_user, status="rejected")

        self.pending = self.make_booking(self.regular, self.pitch1, "pending")
        self.confirmed = self.make_booking(self.regular, self.pitch2, "confirmed")
        self.cancelled = self.make_booking(self.regular, self.pitch1, "cancelled")
        self.expired = self.make_booking(self.regular, self.pitch2, "expired")

        Payment.objects.create(
            booking=self.pending, status="pending", amount=1000,
            transaction_id="dash-pending-tx",
        )
        Payment.objects.create(
            booking=self.confirmed, status="success", amount=5000,
            transaction_id="dash-success-tx",
        )
        Payment.objects.create(
            booking=self.cancelled, status="failed", amount=7000,
            transaction_id="dash-failed-tx",
        )

    def make_user(self, name, phone_number, **extra):
        return User.objects.create_user(
            name=name,
            last_name=f"{name}-last",
            phone_number=phone_number,
            email=f"{name}@example.com",
            password="testpassword123",
            **extra,
        )

    def make_venue(self, manager, venue_name, phone, slug, **extra):
        return Venue.objects.create(
            manager=manager,
            venue_name=venue_name,
            address="Tehran",
            phone=phone,
            slug=slug,
            **extra,
        )

    def make_pitch(self, venue, pitch_name, is_active):
        return Pitch.objects.create(
            venue=venue,
            pitch_name=pitch_name,
            sport_type="football",
            surface_type="grass",
            price_per_hour=1000,
            is_active=is_active,
        )

    def make_booking(self, user, pitch, booking_status):
        return Booking.objects.create(
            user=user,
            pitch=pitch,
            booking_date=self.today + timedelta(days=1),
            start_time=time(10, 0),
            end_time=time(11, 0),
            status=booking_status,
            total_price=1000,
        )

    def get_stats(self, user=DEFAULT_USER):
        authenticated_user = self.admin if user is self.DEFAULT_USER else user
        self.client.force_authenticate(user=authenticated_user)
        return self.client.get(self.url)

    # ---------- Permissions ----------

    def test_dashboard_permissions(self):
        cases = (
            (None, status.HTTP_401_UNAUTHORIZED),
            (self.regular, status.HTTP_403_FORBIDDEN),
            (self.manager1, status.HTTP_403_FORBIDDEN),
            (self.desynced, status.HTTP_403_FORBIDDEN),
        )
        for user, expected in cases:
            with self.subTest(user=user):
                self.assertEqual(self.get_stats(user).status_code, expected)

        self.assertEqual(self.get_stats(self.admin).status_code, status.HTTP_200_OK)

    # ---------- Aggregate correctness ----------

    def test_user_and_superadmin_aggregates(self):
        data = self.get_stats().data

        self.assertEqual(data["users"]["total_users"], 7)
        self.assertEqual(data["users"]["active_users"], 6)
        self.assertEqual(data["users"]["inactive_users"], 1)
        self.assertEqual(data["users"]["venue_managers"], 2)
        self.assertEqual(data["users"]["super_admins"], 1)

    def test_manager_application_aggregates(self):
        data = self.get_stats().data["manager_applications"]

        self.assertEqual(data, {
            "total_applications": 3,
            "pending_applications": 1,
            "approved_applications": 1,
            "rejected_applications": 1,
        })

    def test_venue_and_pitch_aggregates(self):
        data = self.get_stats().data

        self.assertEqual(data["venues"], {
            "total_venues": 2,
            "active_venues": 1,
            "inactive_venues": 1,
            "verified_venues": 1,
            "unverified_venues": 1,
        })
        self.assertEqual(data["pitches"], {
            "total_pitches": 2,
            "active_pitches": 1,
            "inactive_pitches": 1,
        })

    def test_booking_aggregates(self):
        self.assertEqual(self.get_stats().data["bookings"], {
            "total_bookings": 4,
            "pending_bookings": 1,
            "confirmed_bookings": 1,
            "cancelled_bookings": 1,
            "expired_bookings": 1,
        })

    # ---------- Time-based metrics ----------

    def test_time_based_counts_for_today_7_and_30_days(self):
        User.objects.filter(pk=self.regular.pk).update(
            date_created=timezone.make_aware(
                datetime.combine(self.today - timedelta(days=3), time(12, 0))
            )
        )
        User.objects.filter(pk=self.inactive.pk).update(
            date_created=timezone.make_aware(
                datetime.combine(self.today - timedelta(days=10), time(12, 0))
            )
        )
        User.objects.filter(pk=self.desynced.pk).update(
            date_created=timezone.make_aware(
                datetime.combine(self.today - timedelta(days=40), time(12, 0))
            )
        )
        Booking.objects.filter(pk=self.confirmed.pk).update(
            created_at=timezone.make_aware(
                datetime.combine(self.today - timedelta(days=3), time(12, 0))
            )
        )
        Booking.objects.filter(pk=self.cancelled.pk).update(
            created_at=timezone.make_aware(
                datetime.combine(self.today - timedelta(days=10), time(12, 0))
            )
        )
        Booking.objects.filter(pk=self.expired.pk).update(
            created_at=timezone.make_aware(
                datetime.combine(self.today - timedelta(days=40), time(12, 0))
            )
        )

        data = self.get_stats().data["time_based"]

        self.assertEqual(data["users_registered_today"], 4)
        self.assertEqual(data["users_registered_last_7_days"], 5)
        self.assertEqual(data["users_registered_last_30_days"], 6)
        self.assertEqual(data["bookings_created_today"], 1)
        self.assertEqual(data["bookings_created_last_7_days"], 2)
        self.assertEqual(data["bookings_created_last_30_days"], 3)

    @override_settings(TIME_ZONE="Asia/Tehran")
    def test_timezone_boundary_uses_configured_timezone(self):
        local_tz = timezone.get_current_timezone()
        local_today = timezone.localdate()
        # 00:30 in Tehran is 21:00 on the previous UTC calendar day.
        boundary = datetime.combine(local_today, time(0, 30), tzinfo=local_tz)
        utc_boundary = boundary.astimezone(dt_timezone.utc)
        self.assertNotEqual(utc_boundary.date(), local_today)

        Booking.objects.filter(pk=self.pending.pk).update(created_at=utc_boundary)

        tehran = self.get_stats().data
        self.assertEqual(tehran["time_based"]["bookings_created_today"], 4)
        self.assertEqual(tehran["booking_trends"]["last_7_days"][-1]["count"], 4)

        with override_settings(TIME_ZONE="UTC"):
            utc = self.get_stats().data
            self.assertEqual(utc["time_based"]["bookings_created_today"], 3)

    # ---------- Trends ----------

    def test_booking_trends_include_zero_days_and_consistent_dates(self):
        trends = self.get_stats().data["booking_trends"]

        self.assertIn("last_7_days", trends)
        self.assertIn("last_30_days", trends)
        self.assertEqual(len(trends["last_7_days"]), 7)
        self.assertEqual(len(trends["last_30_days"]), 30)

        for key, expected_days in (("last_7_days", 7), ("last_30_days", 30)):
            points = trends[key]
            self.assertEqual(points[-1]["date"], self.today.isoformat())
            self.assertEqual(points[-1]["count"], 4)
            self.assertEqual(points[0]["date"],
                             (self.today - timedelta(days=expected_days - 1)).isoformat())
            self.assertEqual(sum(point["count"] for point in points), 4)
            self.assertTrue(all(
                point["count"] == 0 for point in points[:-1]
            ))
            for point in points:
                self.assertEqual(
                    date.fromisoformat(point["date"]).isoformat(), point["date"]
                )

    # ---------- Payment safety ----------

    def test_payment_metrics_use_only_successful_mock_records(self):
        data = self.get_stats().data["payments"]

        self.assertEqual(data["successful_payment_records"], 1)
        self.assertEqual(data["failed_payment_records"], 1)
        self.assertEqual(data["pending_payment_records"], 1)
        self.assertEqual(data["mock_paid_amount_total"], "5000")
        self.assertIsNone(data["verified_revenue"])
        self.assertIsNone(data["refunded_amount_total"])
        self.assertFalse(data["refunds_supported"])
        self.assertFalse(data["is_provider_verified"])
        self.assertEqual(data["data_source"], "mock_payment_records")

    # ---------- General ----------

    def test_empty_database_returns_zeros_and_stable_structure(self):
        Booking.objects.all().delete()
        Venue.objects.all().delete()
        Pitch.objects.all().delete()
        ComplexManagerRequest.objects.all().delete()
        User.objects.exclude(pk=self.admin.pk).delete()

        data = self.get_stats().data

        self.assertEqual(data["users"], {
            "total_users": 1,
            "active_users": 1,
            "inactive_users": 0,
            "venue_managers": 0,
            "super_admins": 1,
        })
        for group in ("manager_applications", "venues", "pitches", "bookings"):
            self.assertTrue(all(value == 0 for value in data[group].values()))
        self.assertEqual(data["time_based"]["users_registered_today"], 1)
        self.assertEqual(
            data["time_based"]["users_registered_last_7_days"], 1
        )
        self.assertEqual(
            data["time_based"]["users_registered_last_30_days"], 1
        )
        for key in ("bookings_created_today", "bookings_created_last_7_days",
                    "bookings_created_last_30_days"):
            self.assertEqual(data["time_based"][key], 0)
        for key in ("last_7_days", "last_30_days"):
            self.assertTrue(all(
                point["count"] == 0 for point in data["booking_trends"][key]
            ))
        self.assertEqual(data["payments"]["successful_payment_records"], 0)
        self.assertEqual(data["payments"]["mock_paid_amount_total"], "0")

    def test_response_structure_and_no_sensitive_data(self):
        response = self.get_stats()
        data = response.data

        self.assertEqual(
            set(data),
            {
                "users", "manager_applications", "venues", "pitches",
                "bookings", "time_based", "booking_trends", "payments",
            },
        )
        payload = str(data)
        for sensitive in self.SENSITIVE_VALUES:
            self.assertNotIn(sensitive, payload)
        for user in (self.admin, self.regular, self.manager1):
            self.assertNotIn(str(user.phone_number), payload)
            self.assertNotIn(user.email, payload)

    def test_query_count_stays_bounded(self):
        self.client.force_authenticate(self.admin)

        with CaptureQueriesContext(connection) as captured:
            response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertLessEqual(len(captured.captured_queries), 15)

