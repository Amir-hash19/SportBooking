import django_filters
from .models import Pitch, Venue


class VenueFilter(django_filters.FilterSet):
    """Filters for the SuperAdmin venue list."""

    created_from = django_filters.DateFilter(field_name="created_at", lookup_expr="gte")
    created_to = django_filters.DateFilter(field_name="created_at", lookup_expr="lte")
    is_active = django_filters.BooleanFilter(field_name="is_active")
    is_verified = django_filters.BooleanFilter(field_name="is_verified")

    class Meta:
        model = Venue
        fields = [
            "is_active",
            "is_verified",
            "created_from",
            "created_to",
        ]


class Pitchfilter(django_filters.FilterSet):
    min_price = django_filters.NumberFilter(field_name="price_per_hour", lookup_expr="gte")
    max_price = django_filters.NumberFilter(field_name="price_per_hour", lookup_expr="lte")

    class Meta:
        model = Pitch
        fields = {
            "venue":["exact"],
            "sport_type":["exact"],
            "surface_type":["exact"],
            "has_lighting":["exact"],
            "has_changing_room":["exact"],
            "has_parking":["exact"],
            "has_cafeteria":["exact"],
        }


class AdminPitchFilter(Pitchfilter):
    """Extends the public pitch filter with activity status for admins."""

    is_active = django_filters.BooleanFilter(field_name="is_active")

    class Meta(Pitchfilter.Meta):
        fields = dict(Pitchfilter.Meta.fields, is_active=["exact"])
