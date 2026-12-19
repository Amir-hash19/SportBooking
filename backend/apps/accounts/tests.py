from datetime import date, time, timedelta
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

