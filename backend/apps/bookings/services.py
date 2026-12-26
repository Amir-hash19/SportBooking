import random
import uuid
from datetime import datetime, timedelta, date as date_type
from time import time as time_type

from django.db import DatabaseError, IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from backend.apps.bookings.models import Booking, Payment
from backend.apps.notifications.models import Notification
from backend.apps.venues.models import Pitch, PitchSchedule
from backend.apps.venues.visibility import visible_pitches


DAY_MAP = {
    0: "monday",
    1: "tuesday",
    2: "wednesday",
    3: "thursday",
    4: "friday",
    5: "saturday",
    6: "sunday",
}


def _blocking_bookings(now=None):
    now = now or timezone.now()
    return Q(status="confirmed") | Q(status="pending", expires_at__gt=now)


def merge_time_ranges(schedules):

    ranges = sorted(
        [(s.start_time, s.end_time) for s in schedules],
        key=lambda x: x[0],
    )

    merged = []
    for start, end in ranges:
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))

    return merged


def get_available_slots(pitch, booking_date, slot_minutes=60, now=None):
    """Generate non-overlapping slots for a pitch on a date in the project timezone.

    Dates and times are interpreted in the active Django timezone
    (``TIME_ZONE``, UTC by default); ``now`` is timezone-aware and slot start
    times are made aware before any comparison. Past dates return an empty list
    and slots starting at or before ``now`` on the current date are omitted.
    """
    now = now or timezone.now()
    today = timezone.localdate(now)
    if booking_date < today:
        return []

    day_name = DAY_MAP[booking_date.weekday()]

    schedules = PitchSchedule.objects.filter(
        pitch=pitch,
        day_of_week=day_name,
    )

    if not schedules.exists():
        return []

    merged_schedules = merge_time_ranges(schedules)

    booked_ranges = list(
        Booking.objects.filter(
            pitch=pitch,
            booking_date=booking_date,
        )
        .filter(_blocking_bookings(now))
        .values_list("start_time", "end_time")
    )

    delta = timedelta(minutes=slot_minutes)
    slots = []
    for s_start, s_end in merged_schedules:
        current = datetime.combine(booking_date, s_start)
        end = datetime.combine(booking_date, s_end)

        while current + delta <= end:
            slot_start = current.time()
            slot_end = (current + delta).time()

            if booking_date == today and timezone.make_aware(current) <= now:
                current += delta
                continue

            is_available = not any(
                slot_start < b_end and slot_end > b_start
                for b_start, b_end in booked_ranges
            )

            slots.append({
                "start": slot_start.strftime("%H:%M"),
                "end": slot_end.strftime("%H:%M"),
                "is_available": is_available,
            })

            current += delta

    return slots


class BookingValidationError(ValueError):
    """Invalid booking input; mapped to HTTP 400 by the API."""


class BookingConflictError(ValueError):
    """Booking conflicts with an existing booking or pending limit; HTTP 409."""


def _validate_slot_in_schedule(pitch, booking_date, start_time, end_time):
    day_name = DAY_MAP[booking_date.weekday()]
    schedules = PitchSchedule.objects.filter(pitch=pitch, day_of_week=day_name)
    merged = merge_time_ranges(schedules)

    valid = any(
        s_start <= start_time and end_time <= s_end
        for s_start, s_end in merged
    )
    if not valid:
        raise BookingValidationError("This slot did not find.")


def _validate_booking_request(pitch, booking_date, start_time, end_time, now):
    """Authoritative request checks using the project timezone and pitch schedules."""
    if start_time >= end_time:
        raise BookingValidationError("stat time must be less than end time.")

    today = timezone.localdate(now)
    if booking_date < today:
        raise BookingValidationError("Booking date cannot be in the past.")

    start_at = timezone.make_aware(datetime.combine(booking_date, start_time))
    end_at = timezone.make_aware(datetime.combine(booking_date, end_time))
    if end_at <= now:
        raise BookingValidationError("Booking interval has already ended.")
    if start_at <= now:
        raise BookingValidationError("Booking start time cannot be in the past.")

    _validate_slot_in_schedule(pitch, booking_date, start_time, end_time)


def create_booking(user, pitch, booking_date, start_time, end_time):
    with transaction.atomic():
        # Serialize bookings per pitch; there is no DB-level range constraint.
        # Re-check Phase A/B visibility on the locked row so eligibility and
        # time validation happen in the authoritative creation path.
        try:
            locked_pitch = (
                visible_pitches()
                # Lock only the pitch row; bare FOR UPDATE with select_related
                # would also lock the venue row and serialize independent
                # pitches belonging to the same venue.
                .select_for_update(of=("self",))
                .select_related("venue")
                .get(pk=pitch.pk)
            )
        except Pitch.DoesNotExist as exc:
            raise BookingValidationError(
                "This pitch is not available for booking."
            ) from exc

        now = timezone.now()
        _validate_booking_request(
            locked_pitch, booking_date, start_time, end_time, now
        )

        Booking.objects.filter(
            user=user,
            status="pending",
            expires_at__lt=now,
        ).update(status="expired")

        if Booking.objects.filter(
            user=user,
            status="pending",
            expires_at__gt=now,
        ).exists():
            raise BookingConflictError("You already have a pending booking.")

        conflicting = (
            Booking.objects.select_for_update()
            .filter(
                pitch=locked_pitch,
                booking_date=booking_date,
                start_time__lt=end_time,
                end_time__gt=start_time,
            )
            .filter(_blocking_bookings(now))
        )

        if conflicting.exists():
            raise BookingConflictError("the slot is already booked.")

        try:
            with transaction.atomic():
                booking = Booking.objects.create(
                    user=user,
                    pitch=locked_pitch,
                    booking_date=booking_date,
                    start_time=start_time,
                    end_time=end_time,
                )
        except IntegrityError as exc:
            # Handle only the expected unique_pending_booking_per_user conflict;
            # any other integrity error must propagate for proper reporting.
            if Booking.objects.filter(
                user=user,
                status="pending",
                expires_at__gt=timezone.now(),
            ).exists():
                raise BookingConflictError(
                    "You already have a pending booking."
                ) from exc
            raise

        Notification.objects.create(
            user=user,
            title="Booking created",
            message=(
                f"Your booking for {locked_pitch.pitch_name} on {booking_date} "
                f"from {start_time:%H:%M} to {end_time:%H:%M} is pending payment."
            ),
            notification_type=Notification.NotificationType.BOOKING_CREATED,
            link=f"/bookings/{booking.id}",
        )

        return booking


def cancel_booking(booking):
    with transaction.atomic():
        booking = Booking.objects.select_for_update().select_related(
            "pitch__venue"
        ).get(pk=booking.pk)

        if booking.status == "pending" and booking.expires_at < timezone.now():
            booking.status = "expired"
            booking.save(update_fields=["status"])
            raise ValueError("booking time is over.")

        if booking.status != "pending":
            raise ValueError("Only pending bookings can be cancelled.")

        booking.status = "cancelled"
        booking.save(update_fields=["status"])

        Notification.objects.create(
            user=booking.user,
            title="Booking cancelled",
            message=(
                f"Your booking for {booking.pitch.pitch_name} on "
                f"{booking.booking_date} was cancelled."
            ),
            notification_type=Notification.NotificationType.BOOKING_CANCELLED,
            link=f"/bookings/{booking.id}",
        )

        return booking


def process_mock_payment(booking):
    """Process a deterministic mock payment (always succeeds).

    Payment amounts are always derived from ``booking.total_price``; the request
    body is never authoritative. A completed payment is idempotent: repeating
    the call returns the existing Payment record without creating a duplicate
    or generating a new transaction ID. Failed/pending Payment records (only
    possible via direct ORM/fixtures) are retried in place on the same row.
    """
    with transaction.atomic():
        # Lock only the booking row; bare FOR UPDATE with select_related would
        # also lock the pitch and venue rows and serialize unrelated bookings.
        booking = Booking.objects.select_for_update(of=("self",)).select_related(
            "pitch__venue"
        ).get(pk=booking.pk)
        existing_payment = Payment.objects.filter(booking=booking).first()

        if existing_payment and existing_payment.status == "success":
            if booking.status == "confirmed":
                return existing_payment
            if booking.status != "pending":
                raise ValueError("Only pending reservations is availabe to pay.")
            # Repair a partial transition where the payment succeeded but the
            # booking status was not committed as confirmed.
            booking.status = "confirmed"
            booking.save(update_fields=["status"])
            return existing_payment

        now = timezone.now()
        if booking.status == "pending" and now > booking.expires_at:
            booking.status = "expired"
            booking.save(update_fields=["status"])
            raise ValueError("booking time is over.")

        if booking.status != "pending":
            raise ValueError("Only pending reservations is availabe to pay.")

        success = True  # Mock gateway: deterministic success, no real charge.

        if existing_payment:
            # Retry a failed/pending payment on the existing OneToOne row.
            existing_payment.amount = booking.total_price
            existing_payment.status = "success" if success else "failed"
            existing_payment.transaction_id = uuid.uuid4().hex
            existing_payment.save(
                update_fields=["amount", "status", "transaction_id"]
            )
            payment = existing_payment
        else:
            try:
                with transaction.atomic():
                    payment = Payment.objects.create(
                        booking=booking,
                        amount=booking.total_price,
                        status="success" if success else "failed",
                        transaction_id=uuid.uuid4().hex,
                    )
            except IntegrityError as exc:
                # Handle only an expected duplicate Payment for this booking.
                completed = Payment.objects.filter(
                    booking=booking, status="success"
                ).first()
                if completed is None:
                    raise
                booking.status = "confirmed"
                booking.save(update_fields=["status"])
                return completed

        booking.status = "confirmed" if success else "cancelled"
        booking.save(update_fields=["status"])

        if success:
            Notification.objects.create(
                user=booking.user,
                title="Booking confirmed",
                message=(
                    f"Your booking for {booking.pitch.pitch_name} is confirmed. "
                    f"Tracking code: {booking.tracking_code}."
                ),
                notification_type=Notification.NotificationType.BOOKING_CONFIRMED,
                link=f"/bookings/{booking.id}",
            )

        return payment

DEFAULT_EXPIRATION_BATCH_SIZE = 100


def expire_pending_bookings(now=None, batch_size=DEFAULT_EXPIRATION_BATCH_SIZE):
    """Expire pending bookings whose ``expires_at <= now``.

    Uses a single timezone-aware reference time and keyset-batched candidate
    IDs to avoid loading all rows into memory. Eligible rows are locked with
    ``select_for_update(skip_locked=True)`` and re-checked inside a small
    transaction so competing cleanup workers, payments, and cancellations
    cannot produce inconsistent statuses. ``Booking.expires_at`` is non-null,
    so records without a timestamp cannot exist under the current schema and
    are ignored by the ``expires_at__lte`` filter.

    Returns stats: ``found``, ``expired``, ``skipped``, ``failed``.
    """
    if batch_size < 1:
        raise ValueError("batch_size must be positive.")

    now = now or timezone.now()
    if not timezone.is_aware(now):
        raise ValueError("now must be a timezone-aware datetime.")
    stats = {"found": 0, "expired": 0, "skipped": 0, "failed": 0}
    last_id = 0

    while True:
        batch_ids = list(
            Booking.objects.filter(
                status="pending",
                expires_at__lte=now,
                id__gt=last_id,
            )
            .order_by("id")
            .values_list("id", flat=True)[:batch_size]
        )
        if not batch_ids:
            break

        last_id = batch_ids[-1]
        stats["found"] += len(batch_ids)

        for booking_id in batch_ids:
            try:
                with transaction.atomic():
                    booking = (
                        Booking.objects.select_for_update(skip_locked=True)
                        .filter(pk=booking_id)
                        .first()
                    )
                    if (
                        booking is None
                        or booking.status != "pending"
                        or booking.expires_at > now
                    ):
                        stats["skipped"] += 1
                        continue

                    booking.status = "expired"
                    # Mirrors existing expiration writes; Booking.save() runs
                    # model logic and only the status column is updated.
                    booking.save(update_fields=["status"])
                    stats["expired"] += 1
            except DatabaseError:
                stats["failed"] += 1

    return stats
