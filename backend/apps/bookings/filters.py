import django_filters

from .models import Booking


class AdminBookingFilter(django_filters.FilterSet):
    """Filters for the SuperAdmin global booking list.

    All filters operate on existing Booking/Payment fields; no schema changes
    are required. Payment status is read-only and derived from the Payment row.
    """

    status = django_filters.ChoiceFilter(choices=Booking.STATUS_CHOICES)
    payment_status = django_filters.ChoiceFilter(
        field_name="payment__status",
        choices=[
            ("pending", "Pending"),
            ("success", "Success"),
            ("failed", "Failed"),
        ],
    )
    user = django_filters.NumberFilter(field_name="user_id")
    venue = django_filters.NumberFilter(field_name="pitch__venue_id")
    pitch = django_filters.NumberFilter(field_name="pitch_id")
    booking_date = django_filters.DateFilter(field_name="booking_date")
    booking_date_from = django_filters.DateFilter(
        field_name="booking_date", lookup_expr="gte"
    )
    booking_date_to = django_filters.DateFilter(
        field_name="booking_date", lookup_expr="lte"
    )

    class Meta:
        model = Booking
        fields = [
            "status",
            "payment_status",
            "user",
            "venue",
            "pitch",
            "booking_date",
            "booking_date_from",
            "booking_date_to",
        ]
