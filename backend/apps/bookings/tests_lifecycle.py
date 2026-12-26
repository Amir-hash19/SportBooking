"""Phase F: expired pending booking lifecycle and cleanup command tests."""

from datetime import datetime, time as dt_time, timedelta, timezone as dt_timezone
from io import StringIO
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.core.management import call_command
from django.db import DatabaseError
from django.test import TestCase, override_settings
from django.utils import timezone

from backend.apps.accounts.models import UserAccount
from backend.apps.bookings.models import Booking, Payment
from backend.apps.bookings.services import (
    DEFAULT_EXPIRATION_BATCH_SIZE,
    expire_pending_bookings,
    get_available_slots,
)
from backend.apps.notifications.models import Notification
from backend.apps.venues.models import Pitch, PitchSchedule, Venue

NOW = datetime(2030, 6, 10, 10, 30, tzinfo=dt_timezone.utc)  # Monday
BOOKING_DATE = NOW.date() + timedelta(days=1)  # Tuesday


class PendingBookingExpirationTests(TestCase):
    """Deterministic, timezone-aware tests for expire_pending_bookings()."""

    def setUp(self):
        self.manager = UserAccount.objects.create_user(
            name="lifeManager",
            last_name="Tester",
            phone_number="+989160000001",
            password="testpassword123",
            is_complex_manager=True,
        )
        self.user = UserAccount.objects.create_user(
            name="lifeUser",
            last_name="Tester",
            phone_number="+989160000002",
            password="testpassword123",
        )
        self.venue = Venue.objects.create(
            manager=self.manager,
            venue_name="Lifecycle Venue",
            address="Tehran, Iran",
            phone="09160000001",
            slug="lifecycle-venue",
            is_active=True,
            is_verified=True,
        )
        self.pitch = Pitch.objects.create(
            venue=self.venue,
            pitch_name="Lifecycle Pitch",
            sport_type="football",
            surface_type="artificial",
            price_per_hour=1000,
        )
        PitchSchedule.objects.create(
            pitch=self.pitch,
            day_of_week="tuesday",
            start_time=dt_time(8, 0),
            end_time=dt_time(14, 0),
        )

    def make_booking(self, user=None, status="pending", expires_at=None, start="10:00", end="11:00", **extra):
        if user is None:
            # unique_pending_booking_per_user allows only one pending booking
            # per user; give each fixture its own account.
            self.user_seq = getattr(self, "user_seq", 0) + 1
            user = UserAccount.objects.create_user(
                name=f"lifeUser{self.user_seq}",
                last_name="Tester",
                phone_number=f"+9891600000{self.user_seq:03d}",
                password="testpassword123",
            )
        return Booking.objects.create(
            user=user,
            pitch=self.pitch,
            booking_date=BOOKING_DATE,
            start_time=dt_time.fromisoformat(start),
            end_time=dt_time.fromisoformat(end),
            status=status,
            total_price=1000,
            expires_at=NOW + timedelta(minutes=10) if expires_at is None else expires_at,
            **extra,
        )

    def test_expired_pending_becomes_expired_and_other_statuses_unchanged(self):
        expired_pending = self.make_booking(expires_at=NOW - timedelta(minutes=1))
        future_pending = self.make_booking(
            expires_at=NOW + timedelta(minutes=1), start="11:00", end="12:00"
        )
        confirmed = self.make_booking(
            status="confirmed", expires_at=NOW - timedelta(minutes=5),
            start="12:00", end="13:00",
        )
        cancelled = self.make_booking(
            status="cancelled", expires_at=NOW - timedelta(minutes=5),
            start="13:00", end="14:00",
        )
        already_expired = self.make_booking(
            status="expired", expires_at=NOW - timedelta(minutes=5),
            start="08:00", end="09:00",
        )
        Booking.objects.filter(pk=already_expired.pk).update(
            updated_at=NOW - timedelta(hours=1)
        )
        old_updated_at = Booking.objects.get(pk=already_expired.pk).updated_at

        stats = expire_pending_bookings(now=NOW)

        self.assertEqual(stats, {"found": 1, "expired": 1, "skipped": 0, "failed": 0})
        for booking, expected in (
            (expired_pending, "expired"),
            (future_pending, "pending"),
            (confirmed, "confirmed"),
            (cancelled, "cancelled"),
            (already_expired, "expired"),
        ):
            with self.subTest(booking=booking.pk):
                booking.refresh_from_db()
                self.assertEqual(booking.status, expected)
        already_expired.refresh_from_db()
        self.assertEqual(already_expired.updated_at, old_updated_at)
        # No BOOKING_EXPIRED notification convention exists; cleanup has no side effects.
        self.assertFalse(Notification.objects.exists())

    def test_exact_expiry_boundary_is_inclusive(self):
        boundary = self.make_booking(expires_at=NOW)
        just_future = self.make_booking(
            expires_at=NOW + timedelta(microseconds=1), start="11:00", end="12:00"
        )

        stats = expire_pending_bookings(now=NOW)

        self.assertEqual(stats["expired"], 1)
        boundary.refresh_from_db()
        just_future.refresh_from_db()
        self.assertEqual(boundary.status, "expired")
        self.assertEqual(just_future.status, "pending")

    @override_settings(TIME_ZONE="Asia/Tehran")
    def test_timezone_aware_expiration_comparisons(self):
        # 14:00 Asia/Tehran (UTC+03:30) == 10:30 UTC.
        tehran_now = datetime(2030, 6, 10, 14, 0, tzinfo=ZoneInfo("Asia/Tehran"))
        self.assertEqual(tehran_now, NOW)
        expired = self.make_booking(expires_at=NOW - timedelta(minutes=1))
        pending = self.make_booking(
            expires_at=NOW + timedelta(minutes=1), start="11:00", end="12:00"
        )

        stats = expire_pending_bookings(now=tehran_now)

        self.assertEqual(stats["expired"], 1)
        expired.refresh_from_db()
        pending.refresh_from_db()
        self.assertEqual(expired.status, "expired")
        self.assertEqual(pending.status, "pending")

        with self.assertRaises(ValueError):
            expire_pending_bookings(now=tehran_now.replace(tzinfo=None))

        with patch("django.utils.timezone.now", return_value=NOW):
            self.assertEqual(expire_pending_bookings()["found"], 0)

    def test_repeated_cleanup_is_idempotent(self):
        self.make_booking(expires_at=NOW - timedelta(minutes=2))
        first = expire_pending_bookings(now=NOW)
        second = expire_pending_bookings(now=NOW)

        self.assertEqual(first, {"found": 1, "expired": 1, "skipped": 0, "failed": 0})
        self.assertEqual(second, {"found": 0, "expired": 0, "skipped": 0, "failed": 0})
        self.assertEqual(Booking.objects.filter(status="expired").count(), 1)
        self.assertFalse(Notification.objects.exists())

    def test_batch_processing_and_statistics(self):
        for i in range(5):
            self.make_booking(expires_at=NOW - timedelta(minutes=i + 1))
        self.make_booking(
            expires_at=NOW + timedelta(minutes=10), start="12:00", end="13:00"
        )

        stats = expire_pending_bookings(now=NOW, batch_size=2)

        self.assertEqual(stats, {"found": 5, "expired": 5, "skipped": 0, "failed": 0})
        self.assertEqual(Booking.objects.filter(status="expired").count(), 5)
        self.assertEqual(Booking.objects.filter(status="pending").count(), 1)

    def test_skipped_and_failed_statistics(self):
        changed = self.make_booking(expires_at=NOW - timedelta(minutes=1))
        failing = self.make_booking(
            expires_at=NOW - timedelta(minutes=1), start="11:00", end="12:00"
        )
        real_save = Booking.save

        def save_with_one_failure(self, *args, **kwargs):
            if self.pk == failing.pk:
                raise DatabaseError("simulated record failure")
            return real_save(self, *args, **kwargs)

        original_filter = Booking.objects.select_for_update

        def lock_then_confirm(*args, **kwargs):
            # Simulate a concurrent payment confirming the row after the
            # candidate IDs were selected but before the lock is acquired.
            if not getattr(lock_then_confirm, "done", False):
                lock_then_confirm.done = True
                Booking.objects.filter(pk=changed.pk).update(status="confirmed")
            return original_filter(*args, **kwargs)

        with patch.object(Booking, "save", autospec=True, side_effect=save_with_one_failure), patch.object(
            Booking.objects, "select_for_update", side_effect=lock_then_confirm
        ):
            stats = expire_pending_bookings(now=NOW, batch_size=10)

        self.assertEqual(stats, {"found": 2, "expired": 0, "skipped": 1, "failed": 1})
        changed.refresh_from_db()
        failing.refresh_from_db()
        self.assertEqual(changed.status, "confirmed")
        self.assertEqual(failing.status, "pending")

    def test_missing_expiration_timestamps_policy(self):
        # expires_at is non-null and auto-populated by Booking.save() using the
        # existing 10-minute pending window, so a booking created without an
        # explicit timestamp starts with a fresh expiration and is not eligible.
        self.assertFalse(Booking._meta.get_field("expires_at").null)
        with patch("django.utils.timezone.now", return_value=NOW):
            auto_stamped = self.make_booking(expires_at=None)
        self.assertEqual(auto_stamped.expires_at, NOW + timedelta(minutes=10))
        self.assertEqual(expire_pending_bookings(now=NOW + timedelta(minutes=10))["expired"], 1)
        auto_stamped.refresh_from_db()
        self.assertEqual(auto_stamped.status, "expired")

    def test_expired_booking_releases_availability_and_cannot_be_paid(self):
        booking = self.make_booking(user=self.user, expires_at=NOW - timedelta(minutes=1))

        # Stale pending already does not block availability (Phase B/C);
        # cleanup persists the status and keeps it non-blocking.
        self.assertTrue(
            all(
                slot["is_available"]
                for slot in get_available_slots(self.pitch, BOOKING_DATE, now=NOW)
            )
        )
        stats = expire_pending_bookings(now=NOW)
        self.assertEqual(stats["expired"], 1)
        booking.refresh_from_db()
        self.assertEqual(booking.status, "expired")
        self.assertTrue(
            all(
                slot["is_available"]
                for slot in get_available_slots(self.pitch, BOOKING_DATE, now=NOW)
            )
        )

        with patch("django.utils.timezone.now", return_value=NOW):
            from rest_framework.test import APIClient

            client = APIClient()
            client.force_authenticate(self.user)
            response = client.post(f"/api/v1/bookings/{booking.pk}/pay/")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.data, {"detail": "Only pending reservations is availabe to pay."}
        )
        self.assertFalse(Payment.objects.filter(booking=booking).exists())

    def test_management_command_invokes_service(self):
        self.make_booking(expires_at=NOW - timedelta(minutes=1))
        self.make_booking(
            expires_at=NOW + timedelta(minutes=10), start="11:00", end="12:00"
        )
        output = StringIO()

        with patch("django.utils.timezone.now", return_value=NOW):
            call_command(
                "expire_pending_bookings",
                "--batch-size",
                "2",
                stdout=output,
            )

        self.assertIn("found=1 expired=1 skipped=0 failed=0", output.getvalue())
        self.assertEqual(Booking.objects.filter(status="expired").count(), 1)

        second = self.make_booking(expires_at=NOW - timedelta(minutes=2))
        output2 = StringIO()
        call_command(
            "expire_pending_bookings",
            "--now",
            NOW.isoformat(),
            stdout=output2,
        )
        self.assertIn("found=1 expired=1", output2.getvalue())
        second.refresh_from_db()
        self.assertEqual(second.status, "expired")

        with self.assertRaises(ValueError):
            call_command(
                "expire_pending_bookings",
                "--now",
                NOW.replace(tzinfo=None).isoformat(),
                stdout=StringIO(),
            )

    def test_default_batch_size_constant(self):
        self.assertEqual(DEFAULT_EXPIRATION_BATCH_SIZE, 100)
