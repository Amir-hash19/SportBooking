"""Real PostgreSQL concurrency proof for booking creation (Phase D).

These tests use TransactionTestCase, separate database connections, and
threading barriers so competing transactions genuinely overlap under
PostgreSQL's READ COMMITTED isolation. They are skipped on SQLite; SQLite
cannot demonstrate PostgreSQL row-locking behavior.
"""

import threading
import time
from datetime import datetime, time as dt_time, timedelta, timezone as dt_timezone
from unittest import skipUnless
from unittest.mock import patch

from django.conf import settings
from django.core.cache import cache
from django.db import connections
from django.test import TransactionTestCase
from django.utils import timezone as django_timezone
from rest_framework import status
from rest_framework.test import APIClient

from backend.apps.accounts.models import UserAccount
from backend.apps.bookings.models import Booking, Payment
from backend.apps.notifications.models import Notification
from backend.apps.bookings.services import (
    BookingConflictError,
    _blocking_bookings,
    _validate_booking_request,
    create_booking,
    expire_pending_bookings,
)
from backend.apps.venues.models import Pitch, PitchSchedule, Venue

POSTGRES_ONLY = settings.DATABASES["default"]["ENGINE"] == (
    "django.db.backends.postgresql"
)


@skipUnless(
    POSTGRES_ONLY,
    "PostgreSQL is required for real concurrency locking proof.",
)
class BookingConcurrencyTests(TransactionTestCase):
    """Concurrent booking creation against PostgreSQL."""

    # Monday 2030-06-10 10:30 UTC; booking date is tomorrow (Tuesday).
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

    def make_venue(self, manager, name, slug, phone):
        return Venue.objects.create(
            manager=manager,
            venue_name=name,
            address=f"{name} Address",
            phone=phone,
            slug=slug,
            is_active=True,
            is_verified=True,
        )

    def make_pitch(self, venue, name):
        return Pitch.objects.create(
            venue=venue,
            pitch_name=name,
            sport_type="football",
            surface_type="artificial",
            price_per_hour=1000,
        )

    def add_schedule(self, pitch, day):
        PitchSchedule.objects.create(
            pitch=pitch,
            day_of_week=day,
            start_time=dt_time(8, 0),
            end_time=dt_time(14, 0),
        )

    def setUp(self):
        cache.clear()
        self.manager = self.make_user(
            "pgManager", "+989190000001", is_complex_manager=True
        )
        self.user1 = self.make_user("pgUser1", "+989190000002")
        self.user2 = self.make_user("pgUser2", "+989190000003")
        self.venue = self.make_venue(
            self.manager, "Concurrency Venue", "concurrency-venue", "09190000001"
        )
        self.pitch1 = self.make_pitch(self.venue, "Concurrency Pitch 1")
        self.pitch2 = self.make_pitch(self.venue, "Concurrency Pitch 2")
        for pitch in (self.pitch1, self.pitch2):
            self.add_schedule(pitch, "tuesday")
        self.booking_date = django_timezone.localdate(self.NOW) + timedelta(days=1)

    def tearDown(self):
        connections.close_all()
        super().tearDown()

    def api_post(self, user, pitch, start, end, booking_date=None):
        client = APIClient()
        client.force_authenticate(user=user)
        return client.post(
            self.CREATE_URL,
            {
                "pitch": pitch.id,
                "booking_date": (booking_date or self.booking_date).isoformat(),
                "start_time": start,
                "end_time": end,
            },
            format="json",
        )

    def run_concurrently(self, jobs, timeout=60):
        """Run callables on separate DB connections with a deterministic barrier."""
        barrier = threading.Barrier(len(jobs), timeout=15)
        results = [None] * len(jobs)
        failures = []

        def worker(index, job):
            try:
                barrier.wait()
                results[index] = job()
            except Exception as exc:  # noqa: BLE001 - collected and asserted by caller
                results[index] = exc
                failures.append(exc)
            finally:
                connections.close_all()

        threads = [
            threading.Thread(target=worker, args=(i, job), name=f"pg-worker-{i}")
            for i, job in enumerate(jobs)
        ]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=timeout)
        self.assertFalse(
            any(thread.is_alive() for thread in threads),
            "A concurrent worker did not finish before the timeout.",
        )
        self.assertEqual(failures, [], f"Unexpected worker exceptions: {failures}")
        return results

    def assert_no_overlapping_active_bookings(self):
        # "Active" means confirmed or non-expired pending, matching
        # _blocking_bookings(); stale expired pendings never block availability.
        active = Booking.objects.filter(_blocking_bookings(self.NOW))
        rows = list(
            active.order_by("id").values_list("pitch_id", "start_time", "end_time")
        )
        for i, (pitch_id, start, end) in enumerate(rows):
            for other_pitch, other_start, other_end in rows[i + 1:]:
                if pitch_id == other_pitch and start < other_end and end > other_start:
                    self.fail(
                        f"Overlapping active bookings: {(pitch_id, start, end)} "
                        f"and {(other_pitch, other_start, other_end)}"
                    )
        return rows

    def test_postgresql_engine_and_isolation_level(self):
        with connections["default"].cursor() as cursor:
            cursor.execute("SELECT version(), current_setting('transaction_isolation')")
            version, isolation = cursor.fetchone()
        self.assertIn("PostgreSQL", version)
        self.assertEqual(isolation, "read committed")
        print(f"\nPostgreSQL: {version} | isolation: {isolation}")

    def test_pitch_row_lock_serializes_competing_transactions(self):
        """Prove both transactions overlap and contend on the same Pitch row."""
        holder_in_lock = threading.Event()
        release_holder = threading.Event()

        def gated_validate(*args, **kwargs):
            if threading.current_thread().name == "pg-holder":
                holder_in_lock.set()
                if not release_holder.wait(timeout=20):
                    raise AssertionError("Holder was not released in time")
            return _validate_booking_request(*args, **kwargs)

        with patch("django.utils.timezone.now", return_value=self.NOW), patch(
            "backend.apps.bookings.services._validate_booking_request",
            side_effect=gated_validate,
        ):
            holder_result = {}

            def hold():
                try:
                    holder_result["booking"] = create_booking(
                        self.user1, self.pitch1, self.booking_date,
                        dt_time(10, 0), dt_time(11, 0),
                    )
                except Exception as exc:  # noqa: BLE001
                    holder_result["error"] = exc
                finally:
                    connections.close_all()

            def contend():
                try:
                    create_booking(
                        self.user2, self.pitch1, self.booking_date,
                        dt_time(10, 0), dt_time(11, 0),
                    )
                    holder_result["contender"] = "created"
                except Exception as exc:  # noqa: BLE001
                    holder_result["contender"] = exc
                finally:
                    connections.close_all()

            holder = threading.Thread(target=hold, name="pg-holder")
            contender = threading.Thread(target=contend, name="pg-contender")
            holder.start()
            self.assertTrue(
                holder_in_lock.wait(timeout=15),
                "Holder did not acquire the pitch lock in time.",
            )
            contender.start()

            # Observe the waiting transaction in pg_stat_activity rather than
            # assuming contention from a fixed sleep.
            deadline = time.monotonic() + 15
            waiting_seen = False
            with connections["default"].cursor() as cursor:
                while time.monotonic() < deadline:
                    cursor.execute(
                        "SELECT wait_event_type FROM pg_stat_activity "
                        "WHERE datname = current_database() "
                        "AND pid <> pg_backend_pid() AND wait_event_type = 'Lock'"
                    )
                    if cursor.fetchone():
                        waiting_seen = True
                        break
                    time.sleep(0.01)
            self.assertTrue(
                waiting_seen,
                "Contender was never blocked on a PostgreSQL lock; "
                "transactions did not genuinely overlap.",
            )

            release_holder.set()
            holder.join(timeout=30)
            contender.join(timeout=30)
            self.assertFalse(holder.is_alive())
            self.assertFalse(contender.is_alive())

        self.assertNotIn("error", holder_result)
        self.assertIsInstance(holder_result.get("contender"), BookingConflictError)
        self.assertEqual(self.assert_no_overlapping_active_bookings(), [
            (self.pitch1.id, dt_time(10, 0), dt_time(11, 0))
        ])

    def test_different_pitches_in_same_venue_do_not_serialize(self):
        """Holder keeps pitch1 locked while pitch2 booking completes."""
        holder_in_lock = threading.Event()
        release_holder = threading.Event()
        contender_done = threading.Event()
        outcomes = {}

        def gated_validate(*args, **kwargs):
            if threading.current_thread().name == "pg-holder":
                holder_in_lock.set()
                if not release_holder.wait(timeout=20):
                    raise AssertionError("Holder was not released in time")
            return _validate_booking_request(*args, **kwargs)

        with patch("django.utils.timezone.now", return_value=self.NOW), patch(
            "backend.apps.bookings.services._validate_booking_request",
            side_effect=gated_validate,
        ):
            def hold():
                try:
                    outcomes["holder"] = create_booking(
                        self.user1, self.pitch1, self.booking_date,
                        dt_time(10, 0), dt_time(11, 0),
                    )
                except Exception as exc:  # noqa: BLE001
                    outcomes["holder"] = exc
                finally:
                    connections.close_all()

            def contender():
                try:
                    outcomes["contender"] = create_booking(
                        self.user2, self.pitch2, self.booking_date,
                        dt_time(10, 0), dt_time(11, 0),
                    )
                except Exception as exc:  # noqa: BLE001
                    outcomes["contender"] = exc
                finally:
                    contender_done.set()
                    connections.close_all()

            holder = threading.Thread(target=hold, name="pg-holder")
            other = threading.Thread(target=contender, name="pg-other-pitch")
            holder.start()
            self.assertTrue(holder_in_lock.wait(timeout=15))
            other.start()
            other.join(timeout=15)
            # Must finish while the holder still holds its pitch lock.
            self.assertTrue(
                contender_done.is_set(),
                "Booking on an independent pitch was blocked by cross-pitch locking.",
            )
            release_holder.set()
            holder.join(timeout=30)
            self.assertFalse(holder.is_alive())

        for key in ("holder", "contender"):
            self.assertNotIsInstance(outcomes.get(key), Exception, outcomes)
        self.assertEqual(len(self.assert_no_overlapping_active_bookings()), 2)

    def test_scenario_a_same_pitch_same_time(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            results = self.run_concurrently([
                lambda: self.api_post(self.user1, self.pitch1, "10:00", "11:00"),
                lambda: self.api_post(self.user2, self.pitch1, "10:00", "11:00"),
            ])

        codes = sorted(r.status_code for r in results)
        self.assertEqual(codes, [status.HTTP_201_CREATED, status.HTTP_409_CONFLICT])
        for response in results:
            if response.status_code == status.HTTP_409_CONFLICT:
                self.assertEqual(response.data, {"detail": "the slot is already booked."})
        self.assertEqual(len(self.assert_no_overlapping_active_bookings()), 1)

    def test_scenario_b_same_pitch_partially_overlapping_intervals(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            results = self.run_concurrently([
                lambda: self.api_post(self.user1, self.pitch1, "10:00", "11:00"),
                lambda: self.api_post(self.user2, self.pitch1, "10:30", "11:30"),
            ])

        self.assertEqual(
            sorted(r.status_code for r in results),
            [status.HTTP_201_CREATED, status.HTTP_409_CONFLICT],
        )
        self.assertEqual(len(self.assert_no_overlapping_active_bookings()), 1)

    def test_scenario_c_same_pitch_adjacent_intervals(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            results = self.run_concurrently([
                lambda: self.api_post(self.user1, self.pitch1, "10:00", "11:00"),
                lambda: self.api_post(self.user2, self.pitch1, "11:00", "12:00"),
            ])

        self.assertEqual(
            [r.status_code for r in results],
            [status.HTTP_201_CREATED, status.HTTP_201_CREATED],
        )
        self.assertEqual(len(self.assert_no_overlapping_active_bookings()), 2)

    def test_scenario_d_different_pitches_same_interval(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            results = self.run_concurrently([
                lambda: self.api_post(self.user1, self.pitch1, "10:00", "11:00"),
                lambda: self.api_post(self.user2, self.pitch2, "10:00", "11:00"),
            ])

        self.assertEqual(
            [r.status_code for r in results],
            [status.HTTP_201_CREATED, status.HTTP_201_CREATED],
        )
        self.assertEqual(len(self.assert_no_overlapping_active_bookings()), 2)

    def test_scenario_e_same_user_concurrent_pending_same_pitch(self):
        with patch("django.utils.timezone.now", return_value=self.NOW):
            results = self.run_concurrently([
                lambda: self.api_post(self.user1, self.pitch1, "10:00", "11:00"),
                lambda: self.api_post(self.user1, self.pitch1, "12:00", "13:00"),
            ])

        self.assertEqual(
            sorted(r.status_code for r in results),
            [status.HTTP_201_CREATED, status.HTTP_409_CONFLICT],
        )
        for response in results:
            if response.status_code == status.HTTP_409_CONFLICT:
                self.assertEqual(
                    response.data, {"detail": "You already have a pending booking."}
                )
        self.assertEqual(Booking.objects.filter(user=self.user1).count(), 1)

    def test_scenario_e_same_user_concurrent_pending_different_pitches(self):
        """Exercises the unique_pending_booking_per_user IntegrityError race."""
        with patch("django.utils.timezone.now", return_value=self.NOW):
            results = self.run_concurrently([
                lambda: self.api_post(self.user1, self.pitch1, "10:00", "11:00"),
                lambda: self.api_post(self.user1, self.pitch2, "12:00", "13:00"),
            ])

        self.assertEqual(
            sorted(r.status_code for r in results),
            [status.HTTP_201_CREATED, status.HTTP_409_CONFLICT],
        )
        for response in results:
            if response.status_code == status.HTTP_409_CONFLICT:
                self.assertEqual(
                    response.data, {"detail": "You already have a pending booking."}
                )
        self.assertEqual(Booking.objects.filter(user=self.user1).count(), 1)
        self.assertEqual(len(self.assert_no_overlapping_active_bookings()), 1)

    def test_scenario_f_expired_pending_does_not_block_new_booking(self):
        expired = Booking.objects.create(
            user=self.user1,
            pitch=self.pitch1,
            booking_date=self.booking_date,
            start_time=dt_time(10, 0),
            end_time=dt_time(11, 0),
            status="pending",
            expires_at=self.NOW - timedelta(minutes=1),
        )
        with patch("django.utils.timezone.now", return_value=self.NOW):
            results = self.run_concurrently([
                lambda: self.api_post(self.user1, self.pitch1, "10:00", "11:00"),
                lambda: self.api_post(self.user2, self.pitch1, "10:00", "11:00"),
            ])

        self.assertEqual(
            sorted(r.status_code for r in results),
            [status.HTTP_201_CREATED, status.HTTP_409_CONFLICT],
        )
        active = self.assert_no_overlapping_active_bookings()
        self.assertEqual(len(active), 1)
        self.assertEqual(active[0][1], dt_time(10, 0))
        expired.refresh_from_db()
        # Lazily expired by whichever contender owned it, or still pending with
        # a past expires_at when the other contender won; either way non-blocking.
        self.assertFalse(
            Booking.objects.filter(pk=expired.pk).filter(
                _blocking_bookings(self.NOW)
            ).exists()
        )


@skipUnless(
    POSTGRES_ONLY,
    "PostgreSQL is required for real concurrency locking proof.",
)
class PaymentConcurrencyTests(TransactionTestCase):
    """Concurrent mock payment processing against PostgreSQL."""

    NOW = datetime(2030, 6, 10, 10, 30, tzinfo=dt_timezone.utc)

    def make_user(self, name, phone):
        return UserAccount.objects.create_user(
            name=name,
            last_name="Tester",
            phone_number=phone,
            password="testpassword123",
        )

    def make_venue(self, manager, name, slug, phone):
        return Venue.objects.create(
            manager=manager,
            venue_name=name,
            address=f"{name} Address",
            phone=phone,
            slug=slug,
            is_active=True,
            is_verified=True,
        )

    def make_pitch(self, venue, name):
        return Pitch.objects.create(
            venue=venue,
            pitch_name=name,
            sport_type="football",
            surface_type="artificial",
            price_per_hour=1500,
        )

    def add_schedule(self, pitch, day):
        PitchSchedule.objects.create(
            pitch=pitch,
            day_of_week=day,
            start_time=dt_time(8, 0),
            end_time=dt_time(14, 0),
        )

    def setUp(self):
        cache.clear()
        self.manager = self.make_user("pgPayManager", "+989190000010")
        self.user = self.make_user("pgPayUser", "+989190000011")
        self.venue = self.make_venue(
            self.manager, "Payment Concurrency Venue",
            "payment-concurrency-venue", "09190000010",
        )
        self.pitch = self.make_pitch(self.venue, "Payment Concurrency Pitch")
        self.add_schedule(self.pitch, "tuesday")
        self.booking_date = django_timezone.localdate(self.NOW) + timedelta(days=1)

    def tearDown(self):
        connections.close_all()
        super().tearDown()

    def make_pending_booking(self, user=None):
        return Booking.objects.create(
            user=user or self.user,
            pitch=self.pitch,
            booking_date=self.booking_date,
            start_time=dt_time(10, 0),
            end_time=dt_time(11, 0),
            status="pending",
            total_price=1500,
            expires_at=self.NOW + timedelta(minutes=10),
        )

    def api_post(self, url, user=None):
        client = APIClient()
        client.force_authenticate(user=user or self.user)
        return client.post(url, {}, format="json")

    def run_concurrently(self, jobs, timeout=60):
        barrier = threading.Barrier(len(jobs), timeout=15)
        results = [None] * len(jobs)
        failures = []

        def worker(index, job):
            try:
                barrier.wait()
                results[index] = job()
            except Exception as exc:  # noqa: BLE001
                results[index] = exc
                failures.append(exc)
            finally:
                connections.close_all()

        threads = [
            threading.Thread(target=worker, args=(i, job), name=f"pg-pay-{i}")
            for i, job in enumerate(jobs)
        ]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=timeout)
        self.assertFalse(
            any(thread.is_alive() for thread in threads),
            "A concurrent worker did not finish before the timeout.",
        )
        self.assertEqual(failures, [], f"Unexpected worker exceptions: {failures}")
        return results

    def assert_postgres_lock_wait(self, timeout=15):
        deadline = time.monotonic() + timeout
        with connections["default"].cursor() as cursor:
            while time.monotonic() < deadline:
                cursor.execute(
                    "SELECT wait_event_type FROM pg_stat_activity "
                    "WHERE datname = current_database() "
                    "AND pid <> pg_backend_pid() AND wait_event_type = 'Lock'"
                )
                if cursor.fetchone():
                    return True
                time.sleep(0.01)
        return False

    def test_simultaneous_payment_requests_are_idempotent(self):
        booking = self.make_pending_booking()
        url = f"/api/v1/bookings/{booking.pk}/pay/"
        with patch("django.utils.timezone.now", return_value=self.NOW):
            results = self.run_concurrently([
                lambda: self.api_post(url),
                lambda: self.api_post(url),
            ])

        self.assertEqual([r.status_code for r in results], [200, 200])
        self.assertEqual(results[0].data, results[1].data)
        self.assertEqual(results[0].data["status"], "success")
        self.assertEqual(results[0].data["amount"], "1500")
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

    def test_booking_lock_serializes_competing_payment_transactions(self):
        booking = self.make_pending_booking()
        url = f"/api/v1/bookings/{booking.pk}/pay/"
        holder_in_lock = threading.Event()
        release_holder = threading.Event()
        gate_done = threading.Event()
        outcomes = {}

        def gated_now(*args, **kwargs):
            if (
                threading.current_thread().name == "pg-pay-holder"
                and not gate_done.is_set()
            ):
                gate_done.set()
                holder_in_lock.set()
                if not release_holder.wait(timeout=20):
                    raise AssertionError("Holder was not released in time")
            return self.NOW

        with patch("django.utils.timezone.now", side_effect=gated_now):
            def hold():
                try:
                    outcomes["holder"] = self.api_post(url)
                except Exception as exc:  # noqa: BLE001
                    outcomes["holder"] = exc
                finally:
                    connections.close_all()

            def contend():
                try:
                    outcomes["contender"] = self.api_post(url)
                except Exception as exc:  # noqa: BLE001
                    outcomes["contender"] = exc
                finally:
                    connections.close_all()

            holder = threading.Thread(target=hold, name="pg-pay-holder")
            contender = threading.Thread(target=contend, name="pg-pay-contender")
            holder.start()
            self.assertTrue(holder_in_lock.wait(timeout=15))
            contender.start()
            self.assertTrue(
                self.assert_postgres_lock_wait(),
                "Contender was never blocked on a PostgreSQL lock.",
            )
            release_holder.set()
            holder.join(timeout=30)
            contender.join(timeout=30)
            self.assertFalse(holder.is_alive())
            self.assertFalse(contender.is_alive())

        for key in ("holder", "contender"):
            self.assertNotIsInstance(outcomes.get(key), Exception, outcomes)
        self.assertEqual(outcomes["holder"].status_code, 200)
        self.assertEqual(outcomes["contender"].status_code, 200)
        self.assertEqual(outcomes["holder"].data, outcomes["contender"].data)
        self.assertEqual(Payment.objects.filter(booking=booking).count(), 1)
        booking.refresh_from_db()
        self.assertEqual(booking.status, "confirmed")

    def test_concurrent_payment_and_cancellation_leave_consistent_state(self):
        booking = self.make_pending_booking()
        pay_url = f"/api/v1/bookings/{booking.pk}/pay/"
        cancel_url = f"/api/v1/bookings/{booking.pk}/cancel/"

        with patch("django.utils.timezone.now", return_value=self.NOW):
            results = self.run_concurrently([
                lambda: self.api_post(pay_url),
                lambda: self.api_post(cancel_url),
            ])

        pay_response, cancel_response = results
        booking.refresh_from_db()
        payment = Payment.objects.filter(booking=booking).first()
        if pay_response.status_code == 200:
            self.assertEqual(cancel_response.status_code, 409)
            self.assertEqual(booking.status, "confirmed")
            self.assertIsNotNone(payment)
            self.assertEqual(payment.status, "success")
        else:
            self.assertEqual(pay_response.status_code, 400)
            self.assertEqual(cancel_response.status_code, 200)
            self.assertEqual(booking.status, "cancelled")
            self.assertIsNone(payment)


@skipUnless(
    POSTGRES_ONLY,
    "PostgreSQL is required for real concurrency locking proof.",
)
class BookingExpirationConcurrencyTests(TransactionTestCase):
    """Concurrent expired-booking cleanup vs payment/cancellation/cleanup."""

    NOW = datetime(2030, 6, 10, 10, 30, tzinfo=dt_timezone.utc)

    def make_user(self, name, phone):
        return UserAccount.objects.create_user(
            name=name,
            last_name="Tester",
            phone_number=phone,
            password="testpassword123",
        )

    def make_venue(self, manager, name, slug, phone):
        return Venue.objects.create(
            manager=manager,
            venue_name=name,
            address=f"{name} Address",
            phone=phone,
            slug=slug,
            is_active=True,
            is_verified=True,
        )

    def make_pitch(self, venue, name):
        return Pitch.objects.create(
            venue=venue,
            pitch_name=name,
            sport_type="football",
            surface_type="artificial",
            price_per_hour=1500,
        )

    def add_schedule(self, pitch, day):
        PitchSchedule.objects.create(
            pitch=pitch,
            day_of_week=day,
            start_time=dt_time(8, 0),
            end_time=dt_time(14, 0),
        )

    def setUp(self):
        cache.clear()
        self.manager = self.make_user("pgExpManager", "+989190000030")
        self.user = self.make_user("pgExpUser", "+989190000031")
        self.venue = self.make_venue(
            self.manager, "Expiration Venue", "expiration-venue", "09190000030"
        )
        self.pitch = self.make_pitch(self.venue, "Expiration Pitch")
        self.add_schedule(self.pitch, "tuesday")
        self.booking_date = django_timezone.localdate(self.NOW) + timedelta(days=1)

    def tearDown(self):
        connections.close_all()
        super().tearDown()

    def make_pending_booking(self, user=None, expires_at=None, start="10:00", end="11:00"):
        return Booking.objects.create(
            user=user or self.user,
            pitch=self.pitch,
            booking_date=self.booking_date,
            start_time=dt_time.fromisoformat(start),
            end_time=dt_time.fromisoformat(end),
            status="pending",
            total_price=1500,
            expires_at=self.NOW - timedelta(minutes=1) if expires_at is None else expires_at,
        )

    def api_post(self, url, user=None):
        client = APIClient()
        client.force_authenticate(user=user or self.user)
        return client.post(url, {}, format="json")

    def run_concurrently(self, jobs, label="pg-exp", timeout=60):
        barrier = threading.Barrier(len(jobs), timeout=15)
        results = [None] * len(jobs)
        failures = []

        def worker(index, job):
            try:
                barrier.wait()
                results[index] = job()
            except Exception as exc:  # noqa: BLE001
                results[index] = exc
                failures.append(exc)
            finally:
                connections.close_all()

        threads = [
            threading.Thread(target=worker, args=(i, job), name=f"{label}-{i}")
            for i, job in enumerate(jobs)
        ]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=timeout)
        self.assertFalse(
            any(thread.is_alive() for thread in threads),
            "A concurrent worker did not finish before the timeout.",
        )
        self.assertEqual(failures, [], f"Unexpected worker exceptions: {failures}")
        return results

    def assert_postgres_lock_wait(self, timeout=15):
        deadline = time.monotonic() + timeout
        with connections["default"].cursor() as cursor:
            while time.monotonic() < deadline:
                cursor.execute(
                    "SELECT wait_event_type FROM pg_stat_activity "
                    "WHERE datname = current_database() "
                    "AND pid <> pg_backend_pid() AND wait_event_type = 'Lock'"
                )
                if cursor.fetchone():
                    return True
                time.sleep(0.01)
        return False

    def test_cleanup_holding_booking_lock_blocks_and_prevents_payment(self):
        booking = self.make_pending_booking()
        pay_url = f"/api/v1/bookings/{booking.pk}/pay/"
        holder_in_lock = threading.Event()
        release_holder = threading.Event()
        outcomes = {}

        real_save = Booking.save

        def gated_save(self, *args, **kwargs):
            if self.pk == booking.pk and self.status == "expired":
                holder_in_lock.set()
                if not release_holder.wait(timeout=20):
                    raise AssertionError("Cleanup holder was not released in time")
            return real_save(self, *args, **kwargs)

        with patch.object(Booking, "save", autospec=True, side_effect=gated_save), patch(
            "django.utils.timezone.now", return_value=self.NOW
        ):
            def hold_cleanup():
                try:
                    outcomes["cleanup"] = expire_pending_bookings(now=self.NOW)
                except Exception as exc:  # noqa: BLE001
                    outcomes["cleanup"] = exc
                finally:
                    connections.close_all()

            def contend_payment():
                try:
                    outcomes["payment"] = self.api_post(pay_url)
                except Exception as exc:  # noqa: BLE001
                    outcomes["payment"] = exc
                finally:
                    connections.close_all()

            holder = threading.Thread(target=hold_cleanup, name="pg-exp-holder")
            contender = threading.Thread(target=contend_payment, name="pg-exp-pay")
            holder.start()
            self.assertTrue(holder_in_lock.wait(timeout=15))
            contender.start()
            self.assertTrue(
                self.assert_postgres_lock_wait(),
                "Payment was never blocked on the cleanup booking lock.",
            )
            release_holder.set()
            holder.join(timeout=30)
            contender.join(timeout=30)
            self.assertFalse(holder.is_alive())
            self.assertFalse(contender.is_alive())

        self.assertNotIsInstance(outcomes.get("cleanup"), Exception, outcomes)
        self.assertNotIsInstance(outcomes.get("payment"), Exception, outcomes)
        self.assertEqual(
            outcomes["cleanup"],
            {"found": 1, "expired": 1, "skipped": 0, "failed": 0},
        )
        self.assertEqual(outcomes["payment"].status_code, 400)
        booking.refresh_from_db()
        self.assertEqual(booking.status, "expired")
        self.assertFalse(Payment.objects.filter(booking=booking).exists())
        self.assertFalse(Notification.objects.exists())

    def test_confirmed_payment_is_not_expired_by_concurrent_cleanup(self):
        # expires_at == NOW: cleanup at NOW considers it eligible, while a
        # payment evaluated just before NOW still sees a valid pending booking.
        booking = self.make_pending_booking(expires_at=self.NOW)
        pay_url = f"/api/v1/bookings/{booking.pk}/pay/"
        holder_in_lock = threading.Event()
        release_holder = threading.Event()
        outcomes = {}
        real_save = Booking.save

        def gated_save(self, *args, **kwargs):
            if self.pk == booking.pk and self.status == "confirmed":
                holder_in_lock.set()
                if not release_holder.wait(timeout=20):
                    raise AssertionError("Payment holder was not released in time")
            return real_save(self, *args, **kwargs)

        with patch.object(Booking, "save", autospec=True, side_effect=gated_save), patch(
            "django.utils.timezone.now", return_value=self.NOW - timedelta(seconds=1)
        ):
            def hold_payment():
                try:
                    outcomes["payment"] = self.api_post(pay_url)
                except Exception as exc:  # noqa: BLE001
                    outcomes["payment"] = exc
                finally:
                    connections.close_all()

            contender_done = threading.Event()

            def contend_cleanup():
                try:
                    outcomes["cleanup"] = expire_pending_bookings(now=self.NOW)
                except Exception as exc:  # noqa: BLE001
                    outcomes["cleanup"] = exc
                finally:
                    contender_done.set()
                    connections.close_all()

            holder = threading.Thread(target=hold_payment, name="pg-exp-pay-holder")
            contender = threading.Thread(
                target=contend_cleanup, name="pg-exp-cleanup"
            )
            holder.start()
            self.assertTrue(holder_in_lock.wait(timeout=15))
            contender.start()
            self.assertTrue(contender_done.wait(timeout=20))
            release_holder.set()
            holder.join(timeout=30)
            contender.join(timeout=30)
            self.assertFalse(holder.is_alive())
            self.assertFalse(contender.is_alive())

        self.assertNotIsInstance(outcomes.get("payment"), Exception, outcomes)
        self.assertNotIsInstance(outcomes.get("cleanup"), Exception, outcomes)
        self.assertEqual(outcomes["payment"].status_code, 200)
        # skip_locked lets cleanup skip the in-flight payment without blocking.
        self.assertEqual(
            outcomes["cleanup"],
            {"found": 1, "expired": 0, "skipped": 1, "failed": 0},
        )
        booking.refresh_from_db()
        self.assertEqual(booking.status, "confirmed")
        self.assertEqual(Payment.objects.filter(booking=booking).count(), 1)
        self.assertEqual(
            Notification.objects.filter(
                notification_type=Notification.NotificationType.BOOKING_CONFIRMED
            ).count(),
            1,
        )

    def test_cancelled_booking_is_not_overwritten_by_concurrent_cleanup(self):
        booking = self.make_pending_booking(expires_at=self.NOW)
        cancel_url = f"/api/v1/bookings/{booking.pk}/cancel/"
        holder_in_lock = threading.Event()
        release_holder = threading.Event()
        outcomes = {}
        real_save = Booking.save

        def gated_save(self, *args, **kwargs):
            if self.pk == booking.pk and self.status == "cancelled":
                holder_in_lock.set()
                if not release_holder.wait(timeout=20):
                    raise AssertionError("Cancel holder was not released in time")
            return real_save(self, *args, **kwargs)

        with patch.object(Booking, "save", autospec=True, side_effect=gated_save), patch(
            "django.utils.timezone.now", return_value=self.NOW
        ):
            def hold_cancel():
                try:
                    outcomes["cancel"] = self.api_post(cancel_url)
                except Exception as exc:  # noqa: BLE001
                    outcomes["cancel"] = exc
                finally:
                    connections.close_all()

            contender_done = threading.Event()

            def contend_cleanup():
                try:
                    outcomes["cleanup"] = expire_pending_bookings(now=self.NOW)
                except Exception as exc:  # noqa: BLE001
                    outcomes["cleanup"] = exc
                finally:
                    contender_done.set()
                    connections.close_all()

            holder = threading.Thread(target=hold_cancel, name="pg-exp-cancel")
            contender = threading.Thread(target=contend_cleanup, name="pg-exp-clean")
            holder.start()
            self.assertTrue(holder_in_lock.wait(timeout=15))
            contender.start()
            self.assertTrue(contender_done.wait(timeout=20))
            release_holder.set()
            holder.join(timeout=30)
            contender.join(timeout=30)
            self.assertFalse(holder.is_alive())
            self.assertFalse(contender.is_alive())

        self.assertNotIsInstance(outcomes.get("cancel"), Exception, outcomes)
        self.assertNotIsInstance(outcomes.get("cleanup"), Exception, outcomes)
        self.assertEqual(outcomes["cancel"].status_code, 200)
        self.assertEqual(
            outcomes["cleanup"],
            {"found": 1, "expired": 0, "skipped": 1, "failed": 0},
        )
        booking.refresh_from_db()
        self.assertEqual(booking.status, "cancelled")
        self.assertFalse(Payment.objects.exists())

    def test_multiple_cleanup_workers_do_not_double_process(self):
        expired = [
            self.make_pending_booking(
                user=self.make_user(f"pgExpMulti{i}", f"+9891900001{i:02d}")
            )
            for i in range(6)
        ]
        active = self.make_pending_booking(
            user=self.make_user("pgExpActive", "+989190000199"),
            expires_at=self.NOW + timedelta(minutes=10),
            start="11:00",
            end="12:00",
        )

        def cleanup():
            return expire_pending_bookings(now=self.NOW, batch_size=2)

        results = self.run_concurrently([cleanup, cleanup], label="pg-exp-worker")
        self.assertEqual(
            sum(r["expired"] for r in results),
            len(expired),
            f"Unexpected cleanup stats: {results}",
        )
        self.assertEqual(sum(r["failed"] for r in results), 0)
        self.assertEqual(
            Booking.objects.filter(pk__in=[b.pk for b in expired], status="expired").count(),
            len(expired),
        )
        active.refresh_from_db()
        self.assertEqual(active.status, "pending")
        self.assertEqual(Booking.objects.filter(status="expired").count(), len(expired))
        self.assertFalse(Notification.objects.exists())
