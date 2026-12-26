from datetime import datetime, time, timedelta, timezone as dt_timezone
from io import BytesIO
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth.models import Group
from django.core.cache import cache
from django.db import IntegrityError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import NoReverseMatch, reverse
from django.utils import timezone
from PIL import Image as PILImage
from rest_framework import status
from rest_framework.test import APITestCase

from backend.apps.accounts.models import UserAccount
from backend.apps.bookings.models import Booking, Payment
from backend.apps.bookings.services import (
    BookingValidationError,
    create_booking,
    get_available_slots,
)
from backend.apps.notifications.models import Notification
from backend.apps.venues.models import Image, Pitch, PitchSchedule, Venue


class BookingHistoryTests(APITestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls._media_dir = TemporaryDirectory()
        cls._media_override = override_settings(MEDIA_ROOT=cls._media_dir.name)
        cls._media_override.enable()

    @classmethod
    def tearDownClass(cls):
        cls._media_override.disable()
        cls._media_dir.cleanup()
        super().tearDownClass()

    def make_image(self, name):
        buffer = BytesIO()
        PILImage.new("RGB", (2, 2), "blue").save(buffer, format="JPEG")
        return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/jpeg")

    def setUp(self):
        self.today = timezone.localdate()
        self.list_url = "/api/v1/bookings/"

        self.user = UserAccount.objects.create_user(
            name="booking",
            last_name="user",
            phone_number="+989121000020",
            password="testpassword123",
        )
        self.other_user = UserAccount.objects.create_user(
            name="other",
            last_name="user",
            phone_number="+989121000021",
            password="testpassword123",
        )
        self.manager = UserAccount.objects.create_user(
            name="venue",
            last_name="manager",
            phone_number="+989121000022",
            password="testpassword123",
        )
        self.venue = Venue.objects.create(
            manager=self.manager,
            venue_name="History Venue",
            address="Tehran, Iran",
            phone="09120000001",
            slug="history-venue",
        )
        self.pitch = Pitch.objects.create(
            venue=self.venue,
            pitch_name="Main Pitch",
            sport_type="football",
            surface_type="artificial",
            price_per_hour=1000,
        )
        self.pitch_without_image = Pitch.objects.create(
            venue=self.venue,
            pitch_name="No Image Pitch",
            sport_type="futsal",
            surface_type="parquet",
            price_per_hour=800,
        )

        Image.objects.create(
            pitch=self.pitch, image=self.make_image("first.jpg")
        )
        second_image = Image.objects.create(
            pitch=self.pitch, image=self.make_image("second.jpg")
        )
        Image.objects.filter(pk=second_image.pk).update(
            uploaded_at=timezone.now() + timedelta(seconds=1)
        )

        self.booking = Booking.objects.create(
            user=self.user,
            pitch=self.pitch,
            booking_date=self.today + timedelta(days=1),
            start_time=time(10, 0),
            end_time=time(11, 0),
            status="confirmed",
            total_price=1000,
        )
        Payment.objects.create(
            booking=self.booking,
            status="success",
            amount=1000,
            transaction_id="history-success",
        )
        self.booking_without_payment = Booking.objects.create(
            user=self.user,
            pitch=self.pitch_without_image,
            booking_date=self.today + timedelta(days=2),
            start_time=time(12, 0),
            end_time=time(13, 0),
            status="pending",
            total_price=800,
        )
        self.other_booking = Booking.objects.create(
            user=self.other_user,
            pitch=self.pitch,
            booking_date=self.today + timedelta(days=3),
            start_time=time(14, 0),
            end_time=time(15, 0),
            status="confirmed",
            total_price=1000,
        )

    def test_booking_response_contains_new_fields(self):
        self.client.force_authenticate(self.user)

        response = self.client.get(f"/api/v1/bookings/{self.booking.pk}/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["venue_address"], "Tehran, Iran")
        self.assertEqual(response.data["sport_type"], "football")
        self.assertEqual(response.data["duration_minutes"], 60)
        self.assertEqual(response.data["total_price"], "1000")
        self.assertEqual(response.data["payment_status"], "success")
        self.assertEqual(response.data["payment_amount"], "1000")
        self.assertTrue(
            response.data["venue_image_url"].startswith("http://testserver")
        )
        self.assertIn(settings.MEDIA_URL, response.data["venue_image_url"])
        self.assertIn("first.jpg", response.data["venue_image_url"])

    def test_missing_payment_and_image_return_null(self):
        self.client.force_authenticate(self.user)

        response = self.client.get(
            f"/api/v1/bookings/{self.booking_without_payment.pk}/"
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.data["venue_image_url"])
        self.assertIsNone(response.data["payment_status"])
        self.assertIsNone(response.data["payment_amount"])

    def test_booking_ownership_isolation(self):
        self.client.force_authenticate(self.user)
        own_response = self.client.get(self.list_url)

        self.client.force_authenticate(self.other_user)
        other_response = self.client.get(self.list_url)

        own_ids = [item["id"] for item in own_response.data["results"]]
        other_ids = [item["id"] for item in other_response.data["results"]]

        self.assertIn(self.booking.pk, own_ids)
        self.assertIn(self.booking_without_payment.pk, own_ids)
        self.assertNotIn(self.other_booking.pk, own_ids)
        self.assertEqual(other_ids, [self.other_booking.pk])

    def test_query_optimization(self):
        self.client.force_authenticate(self.user)

        with self.assertNumQueries(3):
            response = self.client.get(self.list_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)


class AdminBookingManagementTests(APITestCase):
    """Phase 5 coverage for SuperAdmin booking management APIs."""

    SENSITIVE_FIELDS = (
        "password",
        "national_id",
        "last_login",
        "user_permissions",
        "is_superuser",
        "is_complex_manager",
        "transaction_id",
        "callback_data",
    )

    def setUp(self):
        cache.clear()
        self.group, _ = Group.objects.get_or_create(name="SuperAdmin")

        self.admin = self.make_user("phase5admin", "+989150000001")
        self.admin.groups.add(self.group)
        self.admin.refresh_from_db()

        self.desynced = self.make_user("phase5desynced", "+989150000002")
        self.desynced.is_superuser = True
        self.desynced.save()

        self.user1 = self.make_user("customer1", "+989150000003")
        self.user2 = self.make_user("customer2", "+989150000004")
        self.manager1 = self.make_user(
            "phase5manager1", "+989150000005", is_complex_manager=True
        )
        self.manager2 = self.make_user(
            "phase5manager2", "+989150000006", is_complex_manager=True
        )

        self.venue1 = self.make_venue(
            self.manager1, "Alpha Venue", "09150000001", "alpha-venue", "Tehran"
        )
        self.venue2 = self.make_venue(
            self.manager2, "Beta Venue", "09150000002", "beta-venue", "Mashhad"
        )
        self.pitch1 = self.make_pitch(
            self.venue1, "Alpha Pitch", "football", "grass", 1000
        )
        self.pitch2 = self.make_pitch(
            self.venue2, "Beta Pitch", "tennis", "hard", 2000
        )

        self.tomorrow = timezone.localdate() + timedelta(days=1)
        self.later = timezone.localdate() + timedelta(days=5)

        self.pending_booking = self.make_booking(
            self.user1, self.pitch1, self.tomorrow, time(10, 0), time(11, 0),
            status="pending", total_price=1000,
        )
        self.confirmed_booking = self.make_booking(
            self.user1, self.pitch2, self.later, time(12, 0), time(13, 0),
            status="confirmed", total_price=2000,
        )
        self.cancelled_booking = self.make_booking(
            self.user2, self.pitch1, self.later, time(14, 0), time(15, 0),
            status="cancelled", total_price=1000,
        )
        self.expired_booking = self.make_booking(
            self.user2, self.pitch2, self.tomorrow, time(9, 0), time(10, 0),
            status="expired", total_price=2000,
        )

        Payment.objects.create(
            booking=self.confirmed_booking,
            status="success",
            amount=2000,
            transaction_id="phase5-success-tx",
        )
        Payment.objects.create(
            booking=self.cancelled_booking,
            status="failed",
            amount=1000,
            transaction_id="phase5-failed-tx",
        )

        self.list_url = reverse("admin-booking-list")
        self.payment_count = Payment.objects.count()

    def make_user(self, name, phone_number, **extra_fields):
        return UserAccount.objects.create_user(
            name=name,
            last_name=f"{name}-last",
            phone_number=phone_number,
            email=f"{name}@example.com",
            password="testpassword123",
            **extra_fields,
        )

    def make_venue(self, manager, venue_name, phone, slug, address):
        return Venue.objects.create(
            manager=manager,
            venue_name=venue_name,
            address=address,
            phone=phone,
            slug=slug,
        )

    def make_pitch(self, venue, pitch_name, sport_type, surface_type, price):
        return Pitch.objects.create(
            venue=venue,
            pitch_name=pitch_name,
            sport_type=sport_type,
            surface_type=surface_type,
            price_per_hour=price,
        )

    def make_booking(self, user, pitch, booking_date, start, end, **extra):
        return Booking.objects.create(
            user=user,
            pitch=pitch,
            booking_date=booking_date,
            start_time=start,
            end_time=end,
            **extra,
        )

    def detail_url(self, booking):
        return reverse("admin-booking-detail", kwargs={"pk": booking.pk})

    def status_url(self, booking):
        return reverse("admin-booking-status", kwargs={"pk": booking.pk})

    def assert_no_sensitive_fields(self, payload):
        for field_name in self.SENSITIVE_FIELDS:
            self.assertNotIn(field_name, payload)

    # ---------- List permissions ----------

    def test_admin_booking_list_permissions(self):
        cases = (
            (None, status.HTTP_401_UNAUTHORIZED),
            (self.user1, status.HTTP_403_FORBIDDEN),
            (self.manager1, status.HTTP_403_FORBIDDEN),
            (self.desynced, status.HTTP_403_FORBIDDEN),
        )
        for user, expected in cases:
            self.client.force_authenticate(user=user)
            with self.subTest(user=user):
                self.assertEqual(
                    self.client.get(self.list_url).status_code, expected
                )

        self.client.force_authenticate(self.admin)
        self.assertEqual(
            self.client.get(self.list_url).status_code, status.HTTP_200_OK
        )

    def test_manager_cannot_use_filters_to_reach_other_bookings(self):
        self.client.force_authenticate(self.manager1)

        response = self.client.get(
            self.list_url,
            {"user": self.user1.id, "venue": self.venue2.id},
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertNotIn("results", response.data)

    # ---------- List content ----------

    def test_admin_booking_list_is_global_and_exposes_safe_fields(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.list_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 4)
        by_id = {item["id"]: item for item in response.data["results"]}
        self.assertEqual(
            set(by_id),
            {
                self.pending_booking.id,
                self.confirmed_booking.id,
                self.cancelled_booking.id,
                self.expired_booking.id,
            },
        )
        for item in by_id.values():
            for field_name in (
                "user_id", "user_name", "venue_id", "venue_name", "pitch_id",
                "pitch_name", "booking_date", "status", "total_price",
                "payment_status", "created_at", "updated_at",
            ):
                self.assertIn(field_name, item)
            self.assert_no_sensitive_fields(item)

        self.assertIsNone(by_id[self.pending_booking.id]["payment_status"])
        self.assertEqual(
            by_id[self.confirmed_booking.id]["payment_status"], "success"
        )
        self.assertEqual(by_id[self.confirmed_booking.id]["venue_name"], "Beta Venue")
        self.assertEqual(by_id[self.pending_booking.id]["user_name"], "customer1")

    def test_admin_booking_list_pagination(self):
        self.client.force_authenticate(self.admin)

        first = self.client.get(self.list_url, {"page_size": 1})

        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(first.data["count"], 4)
        self.assertEqual(len(first.data["results"]), 1)
        self.assertIsNotNone(first.data["next"])
        second = self.client.get(self.list_url, {"page_size": 1, "page": 2})
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertEqual(len(second.data["results"]), 1)
        self.assertNotEqual(
            first.data["results"][0]["id"], second.data["results"][0]["id"]
        )

    def test_admin_booking_list_filters(self):
        self.client.force_authenticate(self.admin)

        cases = (
            ({"status": "confirmed"}, {self.confirmed_booking.id}),
            ({"payment_status": "success"}, {self.confirmed_booking.id}),
            ({"payment_status": "failed"}, {self.cancelled_booking.id}),
            (
                {"user": self.user1.id},
                {self.pending_booking.id, self.confirmed_booking.id},
            ),
            (
                {"venue": self.venue1.id},
                {self.pending_booking.id, self.cancelled_booking.id},
            ),
            (
                {"pitch": self.pitch2.id},
                {self.confirmed_booking.id, self.expired_booking.id},
            ),
            (
                {"booking_date": self.tomorrow.isoformat()},
                {self.pending_booking.id, self.expired_booking.id},
            ),
            (
                {"booking_date_from": self.later.isoformat()},
                {self.confirmed_booking.id, self.cancelled_booking.id},
            ),
            (
                {"booking_date_to": self.tomorrow.isoformat()},
                {self.pending_booking.id, self.expired_booking.id},
            ),
        )
        for params, expected in cases:
            with self.subTest(params=params):
                response = self.client.get(self.list_url, params)
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                ids = {item["id"] for item in response.data["results"]}
                self.assertEqual(ids, expected)

    def test_admin_booking_list_search(self):
        self.client.force_authenticate(self.admin)

        cases = (
            ("customer1", {self.pending_booking.id, self.confirmed_booking.id}),
            ("Beta Venue", {self.confirmed_booking.id, self.expired_booking.id}),
            ("Alpha Pitch", {self.pending_booking.id, self.cancelled_booking.id}),
            (
                self.pending_booking.tracking_code,
                {self.pending_booking.id},
            ),
        )
        for search, expected in cases:
            with self.subTest(search=search):
                response = self.client.get(self.list_url, {"search": search})
                ids = {item["id"] for item in response.data["results"]}
                self.assertEqual(ids, expected)

    # ---------- Detail ----------

    def test_admin_booking_detail_returns_correct_related_information(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.detail_url(self.pending_booking))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data
        self.assertEqual(data["id"], self.pending_booking.id)
        self.assertEqual(data["user_id"], self.user1.id)
        self.assertEqual(data["user_name"], "customer1")
        self.assertEqual(data["user_last_name"], self.user1.last_name)
        self.assertEqual(data["pitch_id"], self.pitch1.id)
        self.assertEqual(data["pitch_name"], "Alpha Pitch")
        self.assertEqual(data["venue_id"], self.venue1.id)
        self.assertEqual(data["venue_name"], "Alpha Venue")
        self.assertEqual(data["venue_manager_id"], self.manager1.id)
        self.assertEqual(data["sport_type"], "football")
        self.assertEqual(data["booking_date"], self.tomorrow.isoformat())
        self.assertEqual(data["start_time"], "10:00:00")
        self.assertEqual(data["end_time"], "11:00:00")
        self.assertEqual(data["duration_minutes"], 60)
        self.assertEqual(data["status"], "pending")
        self.assertEqual(data["total_price"], "1000")
        self.assertIsNone(data["payment_status"])
        self.assertIsNotNone(data["expires_at"])
        self.assertIsNotNone(data["created_at"])
        self.assertIsNotNone(data["updated_at"])
        self.assert_no_sensitive_fields(data)

    def test_admin_booking_detail_permissions_and_missing_id(self):
        for user, expected in (
            (None, status.HTTP_401_UNAUTHORIZED),
            (self.user1, status.HTTP_403_FORBIDDEN),
            (self.manager1, status.HTTP_403_FORBIDDEN),
        ):
            self.client.force_authenticate(user=user)
            with self.subTest(user=user):
                self.assertEqual(
                    self.client.get(self.detail_url(self.pending_booking)).status_code,
                    expected,
                )

        self.client.force_authenticate(self.admin)
        self.assertEqual(
            self.client.get(
                reverse("admin-booking-detail", kwargs={"pk": 999999})
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    # ---------- Status transitions ----------

    def test_admin_can_cancel_pending_booking_reusing_existing_service(self):
        self.client.force_authenticate(self.admin)

        with self.assertLogs("backend.apps.bookings.views", level="INFO") as logs:
            response = self.client.patch(
                self.status_url(self.pending_booking),
                {"status": "cancelled"},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["previous_status"], "pending")
        self.assertEqual(response.data["status"], "cancelled")
        self.pending_booking.refresh_from_db()
        self.assertEqual(self.pending_booking.status, "cancelled")

        self.assertTrue(
            Notification.objects.filter(
                user=self.user1,
                notification_type=Notification.NotificationType.BOOKING_CANCELLED,
            ).exists()
        )
        self.assertEqual(Payment.objects.count(), self.payment_count)

        record = next(
            record
            for record in logs.records
            if getattr(record, "event", None) == "admin_booking_status_changed"
        )
        self.assertEqual(record.admin_id, self.admin.id)
        self.assertEqual(record.booking_id, self.pending_booking.id)
        self.assertEqual(record.action, "set_status_cancelled")
        self.assertEqual(record.previous_status, "pending")
        self.assertEqual(record.new_status, "cancelled")
        self.assertTrue(record.timestamp)

    def test_admin_can_expire_pending_booking_only_after_expiry(self):
        expired_pending = self.make_booking(
            self.user2, self.pitch1, self.tomorrow, time(16, 0), time(17, 0),
            status="pending", total_price=1000,
            expires_at=timezone.now() - timedelta(minutes=1),
        )
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            self.status_url(expired_pending), {"status": "expired"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        expired_pending.refresh_from_db()
        self.assertEqual(expired_pending.status, "expired")

        too_early = self.client.patch(
            self.status_url(self.pending_booking), {"status": "expired"}, format="json"
        )
        self.assertEqual(too_early.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("not expired", too_early.data["detail"])
        self.pending_booking.refresh_from_db()
        self.assertEqual(self.pending_booking.status, "pending")

    def test_admin_status_transition_validation(self):
        self.client.force_authenticate(self.admin)

        for value in ("refunded", "paid", "PENDING", "active", ""):
            with self.subTest(value=value):
                response = self.client.patch(
                    self.status_url(self.pending_booking),
                    {"status": value},
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        invalid_transitions = (
            (self.confirmed_booking, "cancelled"),
            (self.confirmed_booking, "pending"),
            (self.cancelled_booking, "pending"),
            (self.cancelled_booking, "confirmed"),
            (self.expired_booking, "pending"),
            (self.pending_booking, "confirmed"),
        )
        for booking, target in invalid_transitions:
            with self.subTest(booking=booking.id, target=target):
                response = self.client.patch(
                    self.status_url(booking), {"status": target}, format="json"
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn("Invalid booking status transition", response.data["detail"])
                booking.refresh_from_db()
                self.assertNotEqual(booking.status, target)

        duplicate = self.client.patch(
            self.status_url(self.pending_booking),
            {"status": "pending"},
            format="json",
        )
        self.assertEqual(duplicate.status_code, status.HTTP_400_BAD_REQUEST)

        extra_fields = self.client.patch(
            self.status_url(self.pending_booking),
            {
                "status": "cancelled",
                "user": self.user2.id,
                "pitch": self.pitch2.id,
                "total_price": 1,
                "payment_status": "success",
            },
            format="json",
        )
        self.assertEqual(extra_fields.status_code, status.HTTP_400_BAD_REQUEST)
        self.pending_booking.refresh_from_db()
        self.assertEqual(self.pending_booking.status, "pending")
        self.assertEqual(self.pending_booking.user_id, self.user1.id)
        self.assertEqual(self.pending_booking.pitch_id, self.pitch1.id)

        post = self.client.post(
            self.status_url(self.pending_booking),
            {"status": "cancelled"},
            format="json",
        )
        self.assertEqual(post.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_unauthorized_cannot_change_booking_status(self):
        for user, expected in (
            (None, status.HTTP_401_UNAUTHORIZED),
            (self.user1, status.HTTP_403_FORBIDDEN),
            (self.manager1, status.HTTP_403_FORBIDDEN),
            (self.desynced, status.HTTP_403_FORBIDDEN),
        ):
            self.client.force_authenticate(user=user)
            with self.subTest(user=user):
                response = self.client.patch(
                    self.status_url(self.pending_booking),
                    {"status": "cancelled"},
                    format="json",
                )
                self.assertEqual(response.status_code, expected)

        self.pending_booking.refresh_from_db()
        self.assertEqual(self.pending_booking.status, "pending")
        self.assertEqual(Payment.objects.count(), self.payment_count)

    def test_admin_status_actions_do_not_change_payment_state(self):
        self.client.force_authenticate(self.admin)

        rejected = self.client.patch(
            self.status_url(self.confirmed_booking),
            {"status": "cancelled"},
            format="json",
        )
        self.assertEqual(rejected.status_code, status.HTTP_400_BAD_REQUEST)

        self.confirmed_booking.refresh_from_db()
        self.assertEqual(self.confirmed_booking.status, "confirmed")
        payment = Payment.objects.get(booking=self.confirmed_booking)
        self.assertEqual(payment.status, "success")
        self.assertEqual(payment.amount, 2000)
        self.assertEqual(payment.transaction_id, "phase5-success-tx")
        self.assertEqual(Payment.objects.count(), self.payment_count)

        detail = self.client.get(self.detail_url(self.confirmed_booking))
        self.assertEqual(detail.data["payment_status"], "success")
        self.assertEqual(detail.data["payment_amount"], "2000")

    def test_no_admin_payment_mutation_or_fake_refund(self):
        with self.assertRaises(NoReverseMatch):
            reverse("admin-booking-payment-status")
        with self.assertRaises(NoReverseMatch):
            reverse("admin-booking-refund")

        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            self.status_url(self.pending_booking),
            {"status": "refunded"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(hasattr(self.pending_booking, "payment"))
        self.assertEqual(Payment.objects.count(), self.payment_count)

        pay_url = f"/api/v1/bookings/{self.pending_booking.pk}/pay/"
        for user in (self.manager1, self.user2):
            self.client.force_authenticate(user=user)
            with self.subTest(user=user):
                pay_response = self.client.post(pay_url)
                self.assertEqual(pay_response.status_code, status.HTTP_404_NOT_FOUND)

        self.assertEqual(Payment.objects.count(), self.payment_count)

    # ---------- Regression: existing user workflows ----------

    def test_existing_user_booking_workflows_remain_functional(self):
        self.client.force_authenticate(self.user1)

        own_list = self.client.get("/api/v1/bookings/")
        self.assertEqual(own_list.status_code, status.HTTP_200_OK)
        own_ids = {item["id"] for item in own_list.data["results"]}
        self.assertEqual(
            own_ids, {self.pending_booking.id, self.confirmed_booking.id}
        )

        own_detail = self.client.get(
            f"/api/v1/bookings/{self.pending_booking.id}/"
        )
        self.assertEqual(own_detail.status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.client.get(
                f"/api/v1/bookings/{self.cancelled_booking.id}/"
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        cancel = self.client.post(
            f"/api/v1/bookings/{self.pending_booking.id}/cancel/"
        )
        self.assertEqual(cancel.status_code, status.HTTP_200_OK)
        self.pending_booking.refresh_from_db()
        self.assertEqual(self.pending_booking.status, "cancelled")

        pay_booking = self.make_booking(
            self.user2, self.pitch2, self.later, time(11, 0), time(12, 0),
            status="pending", total_price=2000,
        )
        self.client.force_authenticate(self.user2)
        pay = self.client.post(f"/api/v1/bookings/{pay_booking.pk}/pay/")
        self.assertEqual(pay.status_code, status.HTTP_200_OK)
        self.assertEqual(pay.data["status"], "success")
        pay_booking.refresh_from_db()
        self.assertEqual(pay_booking.status, "confirmed")
        self.assertTrue(Payment.objects.filter(booking=pay_booking).exists())


class AvailabilitySlotsTests(APITestCase):
    """Phase B: availability lookup, past-slot filtering, visibility and conflicts."""

    # Monday 2030-06-10 10:30 UTC (no DST in the project timezone, UTC).
    NOW = datetime(2030, 6, 10, 10, 30, tzinfo=dt_timezone.utc)

    def make_user(self, name, phone, **extra):
        return UserAccount.objects.create_user(
            name=name,
            last_name="Tester",
            phone_number=phone,
            password="testpassword123",
            **extra,
        )

    def make_venue(self, manager, name, slug, phone, **extra):
        return Venue.objects.create(
            manager=manager,
            venue_name=name,
            address=f"{name} Address",
            phone=phone,
            slug=slug,
            **extra,
        )

    def make_pitch(self, venue, name, **extra):
        return Pitch.objects.create(
            venue=venue,
            pitch_name=name,
            sport_type="football",
            surface_type="artificial",
            price_per_hour=1000,
            **extra,
        )

    def add_schedule(self, pitch, day, start="08:00", end="14:00"):
        return PitchSchedule.objects.create(
            pitch=pitch,
            day_of_week=day,
            start_time=time.fromisoformat(start),
            end_time=time.fromisoformat(end),
        )

    def make_booking(self, user, pitch, booking_date, start, end, **extra):
        defaults = {
            "status": "confirmed",
            "total_price": 1000,
            "expires_at": self.NOW + timedelta(minutes=10),
        }
        defaults.update(extra)
        return Booking.objects.create(
            user=user,
            pitch=pitch,
            booking_date=booking_date,
            start_time=time.fromisoformat(start),
            end_time=time.fromisoformat(end),
            **defaults,
        )

    def slots_url(self, pitch, date, slot=None):
        params = {"date": date.isoformat()}
        if slot is not None:
            params["slot"] = slot
        return f"/api/v1/pitches/{pitch.id}/slots/", params

    def setUp(self):
        cache.clear()
        self.group, _ = Group.objects.get_or_create(name="SuperAdmin")
        self.customer = self.make_user("availCustomer", "+989170000001")
        self.admin = self.make_user("availAdmin", "+989170000002")
        self.admin.groups.add(self.group)
        self.manager = self.make_user(
            "availManager", "+989170000003", is_complex_manager=True
        )
        other_manager = self.make_user(
            "availManager2", "+989170000004", is_complex_manager=True
        )
        third_manager = self.make_user(
            "availManager3", "+989170000005", is_complex_manager=True
        )

        self.visible_venue = self.make_venue(
            self.manager, "Availability Venue", "availability-venue",
            "09170000001", is_active=True, is_verified=True,
        )
        self.inactive_venue = self.make_venue(
            other_manager, "Inactive Availability Venue", "inactive-avail-venue",
            "09170000002", is_active=False, is_verified=True,
        )
        self.unverified_venue = self.make_venue(
            third_manager, "Unverified Availability Venue", "unverified-avail-venue",
            "09170000003", is_active=True, is_verified=False,
        )

        self.visible_pitch = self.make_pitch(self.visible_venue, "Visible Pitch")
        self.inactive_pitch = self.make_pitch(
            self.visible_venue, "Inactive Pitch", is_active=False
        )
        self.inactive_venue_pitch = self.make_pitch(
            self.inactive_venue, "Inactive Venue Pitch"
        )
        self.unverified_venue_pitch = self.make_pitch(
            self.unverified_venue, "Unverified Venue Pitch"
        )

        for pitch in (
            self.visible_pitch, self.inactive_pitch,
            self.inactive_venue_pitch, self.unverified_venue_pitch,
        ):
            self.add_schedule(pitch, "monday")
            self.add_schedule(pitch, "tuesday")

        self.today = timezone.localdate(self.NOW)
        self.tomorrow = self.today + timedelta(days=1)
        self.yesterday = self.today - timedelta(days=1)
        self.client.force_authenticate(self.customer)

    def test_past_date_returns_empty_slots_and_invalid_params_return_400(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            url, params = self.slots_url(self.visible_pitch, self.yesterday)
            response = self.client.get(url, params)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            set(response.data), {"pitch_id", "date", "slot_minutes", "slots"}
        )
        self.assertEqual(response.data["slots"], [])

        # Direct service call is protected too.
        self.assertEqual(
            get_available_slots(self.visible_pitch, self.yesterday, now=self.NOW),
            [],
        )

        url, _ = self.slots_url(self.visible_pitch, self.today)
        self.assertEqual(
            self.client.get(url, {"date": "not-a-date"}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get(url, {"date": self.today.isoformat(), "slot": 0}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get(url).status_code, status.HTTP_400_BAD_REQUEST
        )

    def test_current_date_excludes_past_slots_and_keeps_future_slots(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            url, params = self.slots_url(self.visible_pitch, self.today)
            response = self.client.get(url, params)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [(s["start"], s["end"], s["is_available"]) for s in response.data["slots"]],
            [
                ("11:00", "12:00", True),
                ("12:00", "13:00", True),
                ("13:00", "14:00", True),
            ],
        )

        # Exact-start boundary: a slot starting exactly at now is not available.
        exact_now = datetime(2030, 6, 10, 11, 0, tzinfo=dt_timezone.utc)
        with patch("django.utils.timezone.now", return_value=exact_now):
            response = self.client.get(url, params)

        self.assertEqual(
            [s["start"] for s in response.data["slots"]],
            ["12:00", "13:00"],
        )

    def test_past_slots_are_not_returned_even_without_booking_records(self):
        self.assertEqual(
            Booking.objects.filter(
                pitch=self.visible_pitch, booking_date=self.today
            ).count(),
            0,
        )
        with patch("django.utils.timezone.now", return_value=self.NOW):
            url, params = self.slots_url(self.visible_pitch, self.today, slot=30)
            response = self.client.get(url, params)

        starts = [s["start"] for s in response.data["slots"]]
        self.assertNotIn("08:00", starts)
        self.assertNotIn("10:00", starts)
        self.assertNotIn("10:30", starts)
        self.assertIn("11:00", starts)

    def test_ineligible_pitches_and_venues_return_404(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            for pitch in (
                self.inactive_pitch,
                self.inactive_venue_pitch,
                self.unverified_venue_pitch,
            ):
                with self.subTest(pitch=pitch.pitch_name):
                    url, params = self.slots_url(pitch, self.tomorrow)
                    self.assertEqual(
                        self.client.get(url, params).status_code,
                        status.HTTP_404_NOT_FOUND,
                    )

            url, params = self.slots_url(self.visible_pitch, self.tomorrow)
            self.assertEqual(self.client.get(url, params).status_code, status.HTTP_200_OK)

            self.client.force_authenticate(user=None)
            self.assertEqual(
                self.client.get(url, params).status_code,
                status.HTTP_401_UNAUTHORIZED,
            )

    def test_confirmed_booking_blocks_overlapping_slots_only(self):
        self.make_booking(
            self.customer, self.visible_pitch, self.tomorrow, "10:30", "11:30",
            status="confirmed",
        )
        with patch("django.utils.timezone.now", return_value=self.NOW):
            url, params = self.slots_url(self.visible_pitch, self.tomorrow)
            response = self.client.get(url, params)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [(s["start"], s["is_available"]) for s in response.data["slots"]],
            [
                ("08:00", True),
                ("09:00", True),
                ("10:00", False),
                ("11:00", False),
                ("12:00", True),
                ("13:00", True),
            ],
        )

    def test_valid_pending_booking_blocks_its_slots(self):
        self.make_booking(
            self.customer, self.visible_pitch, self.tomorrow, "10:00", "12:00",
            status="pending", expires_at=self.NOW + timedelta(minutes=10),
        )
        with patch("django.utils.timezone.now", return_value=self.NOW):
            url, params = self.slots_url(self.visible_pitch, self.tomorrow)
            response = self.client.get(url, params)

        self.assertEqual(
            [(s["start"], s["is_available"]) for s in response.data["slots"]],
            [
                ("08:00", True),
                ("09:00", True),
                ("10:00", False),
                ("11:00", False),
                ("12:00", True),
                ("13:00", True),
            ],
        )

    def test_expired_cancelled_and_expired_status_bookings_do_not_block(self):
        other_user = self.make_user("availOther", "+989170000010")
        third_user = self.make_user("availThird", "+989170000011")

        self.make_booking(
            self.customer, self.visible_pitch, self.tomorrow, "10:00", "11:00",
            status="pending", expires_at=self.NOW - timedelta(minutes=1),
        )
        self.make_booking(
            other_user, self.visible_pitch, self.tomorrow, "11:00", "12:00",
            status="cancelled",
        )
        self.make_booking(
            third_user, self.visible_pitch, self.tomorrow, "12:00", "13:00",
            status="expired",
        )

        with patch("django.utils.timezone.now", return_value=self.NOW):
            url, params = self.slots_url(self.visible_pitch, self.tomorrow)
            response = self.client.get(url, params)

        self.assertTrue(
            all(s["is_available"] for s in response.data["slots"]),
            response.data["slots"],
        )

    def test_slot_boundaries_adjacent_intervals_and_custom_slot_minutes(self):
        self.make_booking(
            self.customer, self.visible_pitch, self.tomorrow, "11:00", "12:00",
            status="confirmed",
        )
        with patch("django.utils.timezone.now", return_value=self.NOW):
            url, params = self.slots_url(self.visible_pitch, self.tomorrow, slot=60)
            response = self.client.get(url, params)

        self.assertEqual(
            [(s["start"], s["end"], s["is_available"]) for s in response.data["slots"]],
            [
                ("08:00", "09:00", True),
                ("09:00", "10:00", True),
                ("10:00", "11:00", True),
                ("11:00", "12:00", False),
                ("12:00", "13:00", True),
                ("13:00", "14:00", True),
            ],
        )

        with patch("django.utils.timezone.now", return_value=self.NOW):
            url, params = self.slots_url(self.visible_pitch, self.tomorrow, slot=90)
            response = self.client.get(url, params)

        self.assertEqual(
            [(s["start"], s["end"], s["is_available"]) for s in response.data["slots"]],
            [
                ("08:00", "09:30", True),
                ("09:30", "11:00", True),
                ("11:00", "12:30", False),
                ("12:30", "14:00", True),
            ],
        )

    def test_timezone_aware_contract_under_non_utc_project_timezone(self):
        # 10:15 UTC == 13:45 Asia/Tehran (UTC+03:30, no DST).
        tehran_now = datetime(2030, 6, 10, 10, 15, tzinfo=dt_timezone.utc)
        self.add_schedule(self.visible_pitch, "monday", "08:00", "20:00")
        with override_settings(TIME_ZONE="Asia/Tehran"), patch(
            "django.utils.timezone.now", return_value=tehran_now
        ):
            url, params = self.slots_url(self.visible_pitch, self.today)
            response = self.client.get(url, params)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [s["start"] for s in response.data["slots"]],
            ["14:00", "15:00", "16:00", "17:00", "18:00", "19:00"],
        )

    def test_superadmin_and_manager_workflows_remain_functional(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            url, params = self.slots_url(self.visible_pitch, self.tomorrow)
            for user in (self.customer, self.admin, self.manager):
                with self.subTest(user=user.name):
                    self.client.force_authenticate(user)
                    response = self.client.get(url, params)
                    self.assertEqual(response.status_code, status.HTTP_200_OK)
                    self.assertEqual(response.data["pitch_id"], self.visible_pitch.id)
                    self.assertEqual(response.data["date"], self.tomorrow.isoformat())
                    self.assertEqual(response.data["slot_minutes"], 60)
                    self.assertTrue(
                        all(
                            set(slot) == {"start", "end", "is_available"}
                            for slot in response.data["slots"]
                        )
                    )

            self.client.force_authenticate(self.admin)
            self.assertEqual(
                self.client.get("/api/v1/admin/bookings/").status_code,
                status.HTTP_200_OK,
            )


class BookingCreationHardeningTests(APITestCase):
    """Phase C: authoritative booking creation validation and conflict handling."""

    # Monday 2030-06-10 10:30 UTC; tomorrow is Tuesday 2030-06-11.
    NOW = datetime(2030, 6, 10, 10, 30, tzinfo=dt_timezone.utc)
    CREATE_URL = "/api/v1/bookings/"

    def make_user(self, name, phone, **extra):
        return UserAccount.objects.create_user(
            name=name,
            last_name="Tester",
            phone_number=phone,
            password="testpassword123",
            **extra,
        )

    def make_venue(self, manager, name, slug, phone, **extra):
        return Venue.objects.create(
            manager=manager,
            venue_name=name,
            address=f"{name} Address",
            phone=phone,
            slug=slug,
            **extra,
        )

    def make_pitch(self, venue, name, **extra):
        return Pitch.objects.create(
            venue=venue,
            pitch_name=name,
            sport_type="football",
            surface_type="artificial",
            price_per_hour=1000,
            weekend_price=1500,
            **extra,
        )

    def add_schedule(self, pitch, day, start="08:00", end="14:00"):
        return PitchSchedule.objects.create(
            pitch=pitch,
            day_of_week=day,
            start_time=time.fromisoformat(start),
            end_time=time.fromisoformat(end),
        )

    def make_booking(self, user, pitch, booking_date, start, end, **extra):
        defaults = {
            "status": "confirmed",
            "total_price": 1000,
            "expires_at": self.NOW + timedelta(minutes=10),
        }
        defaults.update(extra)
        return Booking.objects.create(
            user=user,
            pitch=pitch,
            booking_date=booking_date,
            start_time=time.fromisoformat(start),
            end_time=time.fromisoformat(end),
            **defaults,
        )

    def post_booking(self, pitch, booking_date, start, end, user="__current__"):
        if user != "__current__":
            self.client.force_authenticate(user=user)
        return self.client.post(
            self.CREATE_URL,
            {
                "pitch": pitch.id,
                "booking_date": booking_date.isoformat(),
                "start_time": start,
                "end_time": end,
            },
            format="json",
        )

    def setUp(self):
        cache.clear()
        self.group, _ = Group.objects.get_or_create(name="SuperAdmin")
        self.customer = self.make_user("createCustomer", "+989180000001")
        self.other_user = self.make_user("createOther", "+989180000002")
        self.admin = self.make_user("createAdmin", "+989180000003")
        self.admin.groups.add(self.group)
        self.manager = self.make_user(
            "createManager", "+989180000004", is_complex_manager=True
        )
        other_manager = self.make_user(
            "createManager2", "+989180000005", is_complex_manager=True
        )
        third_manager = self.make_user(
            "createManager3", "+989180000006", is_complex_manager=True
        )

        self.visible_venue = self.make_venue(
            self.manager, "Creation Venue", "creation-venue",
            "09180000001", is_active=True, is_verified=True,
        )
        self.inactive_venue = self.make_venue(
            other_manager, "Inactive Creation Venue", "inactive-creation-venue",
            "09180000002", is_active=False, is_verified=True,
        )
        self.unverified_venue = self.make_venue(
            third_manager, "Unverified Creation Venue", "unverified-creation-venue",
            "09180000003", is_active=True, is_verified=False,
        )

        self.visible_pitch = self.make_pitch(self.visible_venue, "Main Pitch")
        self.inactive_pitch = self.make_pitch(
            self.visible_venue, "Inactive Pitch", is_active=False
        )
        self.inactive_venue_pitch = self.make_pitch(
            self.inactive_venue, "Inactive Venue Pitch"
        )
        self.unverified_venue_pitch = self.make_pitch(
            self.unverified_venue, "Unverified Venue Pitch"
        )

        for pitch in (
            self.visible_pitch, self.inactive_pitch,
            self.inactive_venue_pitch, self.unverified_venue_pitch,
        ):
            self.add_schedule(pitch, "monday")
            self.add_schedule(pitch, "tuesday")
        self.add_schedule(self.visible_pitch, "wednesday")

        self.today = timezone.localdate(self.NOW)
        self.tomorrow = self.today + timedelta(days=1)
        self.yesterday = self.today - timedelta(days=1)
        self.client.force_authenticate(self.customer)

    def test_ineligible_pitches_and_venues_rejected(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            for pitch in (
                self.inactive_pitch,
                self.inactive_venue_pitch,
                self.unverified_venue_pitch,
            ):
                with self.subTest(pitch=pitch.pitch_name):
                    response = self.post_booking(
                        pitch, self.tomorrow, "10:00", "11:00"
                    )
                    self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                    self.assertEqual(
                        response.data,
                        {"pitch": ["This pitch is not available for booking."]},
                    )
                    self.assertNotIn(pitch.venue.venue_name, str(response.data))
                    self.assertNotIn(pitch.pitch_name, str(response.data))

            with self.assertRaises(BookingValidationError):
                create_booking(
                    self.customer, self.unverified_venue_pitch,
                    self.tomorrow, time(10, 0), time(11, 0),
                )
            self.assertEqual(Booking.objects.count(), 0)

    def test_past_booking_date_rejected(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            response = self.post_booking(
                self.visible_pitch, self.yesterday, "10:00", "11:00"
            )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data,
            {"booking_date": ["Booking date cannot be in the past."]},
        )

    def test_past_start_and_already_ended_intervals_rejected(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            ended = self.post_booking(
                self.visible_pitch, self.today, "08:00", "09:00"
            )
            self.assertEqual(ended.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertEqual(
                ended.data, {"detail": "Booking interval has already ended."}
            )

            started = self.post_booking(
                self.visible_pitch, self.today, "10:00", "11:00"
            )
            self.assertEqual(started.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertEqual(
                started.data, {"detail": "Booking start time cannot be in the past."}
            )

            with self.assertRaises(BookingValidationError):
                create_booking(
                    self.customer, self.visible_pitch,
                    self.tomorrow, time(10, 0), time(9, 0),
                )
        self.assertEqual(Booking.objects.count(), 0)

    def test_current_time_boundary_uses_inclusive_past_cutoff(self):
        exact_now = datetime(2030, 6, 10, 11, 0, tzinfo=dt_timezone.utc)
        with patch("django.utils.timezone.now", return_value=exact_now):
            boundary = self.post_booking(
                self.visible_pitch, self.today, "11:00", "12:00"
            )
            self.assertEqual(boundary.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertEqual(
                boundary.data, {"detail": "Booking start time cannot be in the past."}
            )

            future = self.post_booking(
                self.visible_pitch, self.today, "12:00", "13:00"
            )
            self.assertEqual(future.status_code, status.HTTP_201_CREATED)

    def test_invalid_intervals_and_malformed_times_rejected(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            for start, end in (("10:00", "10:00"), ("11:00", "10:00")):
                with self.subTest(start=start, end=end):
                    response = self.post_booking(
                        self.visible_pitch, self.tomorrow, start, end
                    )
                    self.assertEqual(
                        response.status_code, status.HTTP_400_BAD_REQUEST
                    )

            self.client.force_authenticate(self.customer)
            malformed = self.client.post(
                self.CREATE_URL,
                {
                    "pitch": self.visible_pitch.id,
                    "booking_date": self.tomorrow.isoformat(),
                    "start_time": "not-a-time",
                    "end_time": "11:00",
                },
                format="json",
            )
            self.assertEqual(malformed.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Booking.objects.count(), 0)

    def test_custom_slot_durations_and_operating_hours(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            custom = self.post_booking(
                self.visible_pitch, self.tomorrow, "09:00", "10:30"
            )
            self.assertEqual(custom.status_code, status.HTTP_201_CREATED)
            self.assertEqual(custom.data["duration_minutes"], 90)

            full_range = self.post_booking(
                self.visible_pitch, self.today + timedelta(days=2),
                "08:00", "14:00", user=self.other_user,
            )
            self.assertEqual(full_range.status_code, status.HTTP_201_CREATED)
            self.assertEqual(full_range.data["duration_minutes"], 360)

            for start, end in (
                ("07:00", "08:00"),
                ("13:00", "15:00"),
                ("08:00", "14:01"),
            ):
                with self.subTest(start=start, end=end):
                    outside = self.post_booking(
                        self.visible_pitch, self.tomorrow, start, end
                    )
                    self.assertEqual(
                        outside.status_code, status.HTTP_400_BAD_REQUEST
                    )
                    self.assertEqual(
                        outside.data, {"detail": "This slot did not find."}
                    )

            sunday = self.today + timedelta(days=(6 - self.today.weekday()) % 7 or 7)
            unscheduled = self.post_booking(
                self.visible_pitch, sunday, "10:00", "11:00"
            )
            self.assertEqual(unscheduled.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertEqual(
                unscheduled.data, {"detail": "This slot did not find."}
            )

    def test_confirmed_and_valid_pending_conflicts_rejected(self):
        self.make_booking(
            self.customer, self.visible_pitch, self.tomorrow, "10:00", "11:00",
            status="confirmed",
        )
        valid_pending = self.make_booking(
            self.other_user, self.visible_pitch, self.tomorrow, "12:00", "13:00",
            status="pending", expires_at=self.NOW + timedelta(minutes=10),
        )

        with patch("django.utils.timezone.now", return_value=self.NOW):
            for start, end in (
                ("10:00", "11:00"), ("10:30", "11:30"), ("09:00", "12:00"),
                ("12:00", "13:00"),
            ):
                with self.subTest(start=start, end=end):
                    response = self.post_booking(
                        self.visible_pitch, self.tomorrow, start, end
                    )
                    self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)

            # Adjacent, non-overlapping intervals are accepted.
            adjacent = self.post_booking(
                self.visible_pitch, self.tomorrow, "11:00", "12:00",
                user=self.make_user("createAdjacent", "+989180000020"),
            )
            self.assertEqual(adjacent.status_code, status.HTTP_201_CREATED)
            valid_pending.refresh_from_db()
            self.assertEqual(valid_pending.status, "pending")

    def test_expired_pending_cancelled_and_expired_bookings_do_not_block(self):
        self.make_booking(
            self.customer, self.visible_pitch, self.tomorrow, "08:00", "09:00",
            status="pending", expires_at=self.NOW - timedelta(minutes=1),
        )
        self.make_booking(
            self.other_user, self.visible_pitch, self.tomorrow, "09:00", "10:00",
            status="cancelled",
        )
        expired_user = self.make_user("createExpired", "+989180000021")
        self.make_booking(
            expired_user, self.visible_pitch, self.tomorrow, "10:00", "11:00",
            status="expired",
        )

        with patch("django.utils.timezone.now", return_value=self.NOW):
            response = self.post_booking(
                self.visible_pitch, self.tomorrow, "08:00", "11:00"
            )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["duration_minutes"], 180)

    def test_duplicate_pending_booking_and_integrity_conflict_handling(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            first = self.post_booking(
                self.visible_pitch, self.tomorrow, "09:00", "10:00"
            )
            self.assertEqual(first.status_code, status.HTTP_201_CREATED)

            duplicate = self.post_booking(
                self.visible_pitch, self.tomorrow, "12:00", "13:00"
            )
            self.assertEqual(duplicate.status_code, status.HTTP_409_CONFLICT)
            self.assertEqual(
                duplicate.data, {"detail": "You already have a pending booking."}
            )
            self.assertEqual(
                Booking.objects.filter(user=self.customer).count(), 1
            )

            # Simulate the unique_pending_booking_per_user database conflict
            # racing with the explicit check above.
            with patch(
                "backend.apps.bookings.services.Booking.objects.create",
                side_effect=IntegrityError("UNIQUE constraint failed: bookings.user_id"),
            ):
                raced = self.post_booking(
                    self.visible_pitch, self.tomorrow, "12:00", "13:00"
                )
            self.assertEqual(raced.status_code, status.HTTP_409_CONFLICT)
            self.assertEqual(
                raced.data, {"detail": "You already have a pending booking."}
            )

    def test_unexpected_integrity_errors_are_not_swallowed(self):
        with patch("django.utils.timezone.now", return_value=self.NOW), patch(
            "backend.apps.bookings.services.Booking.objects.create",
            side_effect=IntegrityError("unexpected database failure"),
        ):
            with self.assertRaises(IntegrityError):
                self.post_booking(
                    self.visible_pitch, self.tomorrow, "09:00", "10:00"
                )

    def test_successful_response_permissions_and_admin_workflows(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(
            self.post_booking(
                self.visible_pitch, self.tomorrow, "10:00", "11:00", user=None
            ).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        self.client.force_authenticate(self.customer)
        with patch("django.utils.timezone.now", return_value=self.NOW):
            response = self.post_booking(
                self.visible_pitch, self.tomorrow, "10:00", "11:00"
            )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        for field in (
            "id", "pitch", "pitch_name", "venue_name", "venue_address",
            "venue_image_url", "sport_type", "booking_date", "start_time",
            "end_time", "duration_minutes", "total_price", "status",
            "payment_status", "payment_amount", "tracking_code", "expires_at",
            "created_at",
        ):
            self.assertIn(field, response.data)
        self.assertEqual(response.data["status"], "pending")
        self.assertEqual(response.data["duration_minutes"], 60)
        self.assertEqual(response.data["total_price"], "1000")
        self.assertEqual(response.data["start_time"], "10:00:00")
        self.assertEqual(response.data["end_time"], "11:00:00")
        self.assertTrue(
            Notification.objects.filter(
                user=self.customer,
                notification_type=Notification.NotificationType.BOOKING_CREATED,
            ).exists()
        )

        self.client.force_authenticate(self.admin)
        self.assertEqual(
            self.client.get("/api/v1/admin/bookings/").status_code,
            status.HTTP_200_OK,
        )
        self.client.force_authenticate(self.manager)
        self.assertEqual(
            self.client.get(f"/api/v1/pitchs/{self.visible_pitch.id}/").status_code,
            status.HTTP_200_OK,
        )


class PaymentIdempotencyTests(APITestCase):
    """Phase E: mock payment semantics, idempotency and state consistency."""

    NOW = datetime(2030, 6, 10, 10, 30, tzinfo=dt_timezone.utc)

    def make_user(self, name, phone, **extra):
        return UserAccount.objects.create_user(
            name=name,
            last_name="Tester",
            phone_number=phone,
            password="testpassword123",
            **extra,
        )

    def make_payment_booking(self, user, start="10:00", end="11:00", **extra):
        defaults = {
            "booking_date": timezone.localdate(self.NOW) + timedelta(days=1),
            "start_time": time.fromisoformat(start),
            "end_time": time.fromisoformat(end),
            "status": "pending",
            "total_price": 1500,
            "expires_at": self.NOW + timedelta(minutes=10),
        }
        defaults.update(extra)
        return Booking.objects.create(user=user, pitch=self.pitch, **defaults)

    def pay(self, booking, user, data=None):
        self.client.force_authenticate(user)
        return self.client.post(
            f"/api/v1/bookings/{booking.pk}/pay/", data or {}, format="json"
        )

    def setUp(self):
        cache.clear()
        self.group, _ = Group.objects.get_or_create(name="SuperAdmin")
        self.manager = self.make_user(
            "payManager", "+989170000101", is_complex_manager=True
        )
        self.user = self.make_user("payCustomer", "+989170000102")
        self.other_user = self.make_user("payOther", "+989170000103")
        self.admin = self.make_user("payAdmin", "+989170000104")
        self.admin.groups.add(self.group)

        self.venue = Venue.objects.create(
            manager=self.manager,
            venue_name="Payment Venue",
            address="Tehran, Iran",
            phone="09170000101",
            slug="payment-venue",
            is_active=True,
            is_verified=True,
        )
        self.pitch = Pitch.objects.create(
            venue=self.venue,
            pitch_name="Payment Pitch",
            sport_type="football",
            surface_type="artificial",
            price_per_hour=1500,
        )

    def test_successful_mock_payment_response_and_state_transitions(self):
        booking = self.make_payment_booking(self.user)
        with patch("django.utils.timezone.now", return_value=self.NOW):
            response = self.pay(booking, self.user)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            set(response.data),
            {"id", "amount", "status", "transaction_id", "created_at"},
        )
        self.assertEqual(response.data["amount"], "1500")
        self.assertEqual(response.data["status"], "success")
        self.assertTrue(response.data["transaction_id"])
        payment = Payment.objects.get(booking=booking)
        self.assertEqual(payment.amount, 1500)
        self.assertEqual(payment.status, "success")
        self.assertEqual(response.data["transaction_id"], payment.transaction_id)

        booking.refresh_from_db()
        self.assertEqual(booking.status, "confirmed")
        self.assertTrue(
            Notification.objects.filter(
                user=self.user,
                notification_type=Notification.NotificationType.BOOKING_CONFIRMED,
            ).exists()
        )

    def test_server_controlled_amount_ignores_client_input(self):
        booking = self.make_payment_booking(self.user)
        with patch("django.utils.timezone.now", return_value=self.NOW):
            response = self.pay(
                booking,
                self.user,
                {"amount": 1, "status": "failed", "transaction_id": "client-tx"},
            )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["amount"], "1500")
        self.assertEqual(response.data["status"], "success")
        self.assertNotEqual(response.data["transaction_id"], "client-tx")
        self.assertEqual(Payment.objects.get(booking=booking).amount, 1500)

    def test_repeated_successful_payment_is_idempotent(self):
        booking = self.make_payment_booking(self.user)
        with patch("django.utils.timezone.now", return_value=self.NOW):
            first = self.pay(booking, self.user)
            second = self.pay(booking, self.user)

        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertEqual(first.data, second.data)
        self.assertEqual(Payment.objects.filter(booking=booking).count(), 1)
        booking.refresh_from_db()
        self.assertEqual(booking.status, "confirmed")
        self.assertEqual(
            Notification.objects.filter(
                user=self.user,
                notification_type=Notification.NotificationType.BOOKING_CONFIRMED,
            ).count(),
            1,
        )

    def test_pending_and_failed_payment_records_are_retried_in_place(self):
        user2 = self.make_user("payRetryUser", "+989170000105")
        pending_booking = self.make_payment_booking(self.user)
        pending_payment = Payment.objects.create(
            booking=pending_booking,
            amount=1,
            status="pending",
            transaction_id="old-pending-tx",
        )
        failed_booking = self.make_payment_booking(user2)
        failed_payment = Payment.objects.create(
            booking=failed_booking,
            amount=1,
            status="failed",
            transaction_id="old-failed-tx",
        )

        with patch("django.utils.timezone.now", return_value=self.NOW):
            for booking, payment, old_tx in (
                (pending_booking, pending_payment, "old-pending-tx"),
                (failed_booking, failed_payment, "old-failed-tx"),
            ):
                with self.subTest(status=payment.status):
                    response = self.pay(booking, booking.user)
                    self.assertEqual(response.status_code, status.HTTP_200_OK)
                    self.assertEqual(response.data["id"], payment.pk)
                    self.assertEqual(response.data["amount"], "1500")
                    self.assertEqual(response.data["status"], "success")
                    self.assertNotEqual(response.data["transaction_id"], old_tx)
                    booking.refresh_from_db()
                    self.assertEqual(booking.status, "confirmed")

        self.assertEqual(Payment.objects.count(), 2)

    def test_expired_booking_cannot_be_paid(self):
        booking = self.make_payment_booking(
            self.user, expires_at=self.NOW - timedelta(minutes=1)
        )
        with patch("django.utils.timezone.now", return_value=self.NOW):
            response = self.pay(booking, self.user)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data, {"detail": "booking time is over."})
        booking.refresh_from_db()
        # ValueError rolls back the transaction.atomic() block, so the status
        # update is not persisted; the booking is never confirmed or paid.
        self.assertNotEqual(booking.status, "confirmed")
        self.assertFalse(Payment.objects.filter(booking=booking).exists())

    def test_cancelled_booking_cannot_be_paid(self):
        booking = self.make_payment_booking(self.user, status="cancelled")
        with patch("django.utils.timezone.now", return_value=self.NOW):
            response = self.pay(booking, self.user)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data, {"detail": "Only pending reservations is availabe to pay."}
        )
        self.assertFalse(Payment.objects.filter(booking=booking).exists())

    def test_ownership_authentication_and_admin_permissions(self):
        booking = self.make_payment_booking(self.user)
        with patch("django.utils.timezone.now", return_value=self.NOW):
            for user in (self.other_user, self.admin, self.manager):
                with self.subTest(user=user.name):
                    response = self.pay(booking, user)
                    self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
                    self.assertEqual(
                        response.data, {"detail": "booked reservation did not find."}
                    )

            self.client.force_authenticate(user=None)
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{booking.pk}/pay/").status_code,
                status.HTTP_401_UNAUTHORIZED,
            )

            self.client.force_authenticate(self.admin)
            self.assertEqual(
                self.client.get("/api/v1/admin/bookings/").status_code,
                status.HTTP_200_OK,
            )
            self.client.force_authenticate(self.manager)
            self.assertEqual(
                self.client.get(f"/api/v1/pitchs/{self.pitch.pk}/").status_code,
                status.HTTP_200_OK,
            )
        self.assertFalse(Payment.objects.exists())
        booking.refresh_from_db()
        self.assertEqual(booking.status, "pending")

    def test_inconsistent_success_payment_reconciles_pending_booking(self):
        booking = self.make_payment_booking(self.user)
        payment = Payment.objects.create(
            booking=booking,
            amount=1500,
            status="success",
            transaction_id="completed-tx",
        )
        with patch("django.utils.timezone.now", return_value=self.NOW):
            response = self.pay(booking, self.user)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["transaction_id"], "completed-tx")
        self.assertEqual(Payment.objects.count(), 1)
        booking.refresh_from_db()
        self.assertEqual(booking.status, "confirmed")
        self.assertEqual(
            Notification.objects.filter(
                user=self.user,
                notification_type=Notification.NotificationType.BOOKING_CONFIRMED,
            ).count(),
            0,
        )

    def test_expected_integrity_conflict_on_payment_create_is_handled(self):
        booking = self.make_payment_booking(self.user)
        completed = Payment.objects.create(
            booking=booking,
            amount=1500,
            status="success",
            transaction_id="completed-tx",
        )
        real_filter = Payment.objects.filter
        calls = []

        def stale_first_lookup(*args, **kwargs):
            # Simulate a stale read that misses the committed Payment; the real
            # OneToOne DB constraint then raises IntegrityError on create.
            calls.append((args, kwargs))
            return Payment.objects.none() if len(calls) == 1 else real_filter(*args, **kwargs)

        with patch("django.utils.timezone.now", return_value=self.NOW), patch(
            "backend.apps.bookings.services.Payment.objects.filter",
            side_effect=stale_first_lookup,
        ):
            response = self.pay(booking, self.user)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["transaction_id"], completed.transaction_id)
        self.assertEqual(Payment.objects.filter(booking=booking).count(), 1)
        booking.refresh_from_db()
        self.assertEqual(booking.status, "confirmed")

    def test_unexpected_integrity_errors_are_not_swallowed(self):
        booking = self.make_payment_booking(self.user)
        with patch("django.utils.timezone.now", return_value=self.NOW), patch(
            "backend.apps.bookings.services.Payment.objects.create",
            side_effect=IntegrityError("unexpected database failure"),
        ):
            with self.assertRaises(IntegrityError):
                self.pay(booking, self.user)
        self.assertFalse(Payment.objects.filter(booking=booking).exists())
