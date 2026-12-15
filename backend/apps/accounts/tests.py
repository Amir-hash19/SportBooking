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

