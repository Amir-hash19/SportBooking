"""Manually expire stale pending bookings (or schedule externally)."""

from datetime import datetime

from django.core.management.base import BaseCommand
from django.utils import timezone

from backend.apps.bookings.services import (
    DEFAULT_EXPIRATION_BATCH_SIZE,
    expire_pending_bookings,
)


class Command(BaseCommand):
    help = "Expire pending bookings whose expires_at is at or before now."

    def add_arguments(self, parser):
        parser.add_argument(
            "--batch-size",
            type=int,
            default=DEFAULT_EXPIRATION_BATCH_SIZE,
            help="Number of candidate booking IDs processed per batch.",
        )
        parser.add_argument(
            "--now",
            type=str,
            default=None,
            help="Optional ISO-8601 aware datetime to use as the reference time.",
        )

    def handle(self, *args, **options):
        now = timezone.now()
        if options["now"]:
            now = datetime.fromisoformat(options["now"])
            if timezone.is_naive(now):
                raise ValueError("--now must be a timezone-aware ISO-8601 datetime.")

        stats = expire_pending_bookings(now=now, batch_size=options["batch_size"])
        self.stdout.write(
            self.style.SUCCESS(
                "Expired pending bookings: "
                f"found={stats['found']} expired={stats['expired']} "
                f"skipped={stats['skipped']} failed={stats['failed']}"
            )
        )