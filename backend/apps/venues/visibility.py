"""Customer-facing visibility rules shared by venue, pitch and availability APIs."""

from .models import Pitch

CUSTOMER_VENUE_VISIBILITY = {"is_active": True, "is_verified": True}
CUSTOMER_PITCH_VISIBILITY = {
    "is_active": True,
    "venue__is_active": True,
    "venue__is_verified": True,
}


def visible_pitches():
    """Base queryset for publicly discoverable pitches."""
    return Pitch.objects.filter(**CUSTOMER_PITCH_VISIBILITY)
