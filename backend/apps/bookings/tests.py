from datetime import time, timedelta
from io import BytesIO
from tempfile import TemporaryDirectory

from django.conf import settings
from django.contrib.auth.models import Group
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import NoReverseMatch, reverse
from django.utils import timezone
from PIL import Image as PILImage
from rest_framework import status
from rest_framework.test import APITestCase

from backend.apps.accounts.models import UserAccount
from backend.apps.bookings.models import Booking, Payment
from backend.apps.notifications.models import Notification
from backend.apps.venues.models import Image, Pitch, Venue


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
