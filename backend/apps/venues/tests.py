from rest_framework.test import APIClient, APITestCase
from django.urls import reverse
from rest_framework import status
from django.contrib.auth import get_user_model
from unittest.mock import patch
from backend.apps.accounts.models import ComplexManagerRequest
from django.contrib.auth.models import Group
from django.core.cache import cache
from .models import Venue, Pitch


User = get_user_model()






class ListVenuetests(APITestCase):
    def setUp(self):
        cache.clear()

        self.user = User.objects.create_user(
            name = "testuser2",
            last_name = "testuser_tes2t",
            phone_number = "+9891244444",
            password="oldpassword123"
        )
        self.url = reverse("list-venue")

        self.manager = User.objects.create_user(
            name = "managertest1",
            last_name = "managertest1",
            phone_number = "+9891255555",
            password="oldpassword123",
            is_complex_manager = True
        )
        Venue.objects.create(
            manager = self.manager,
            venue_name = "test_venue",
            address = "tehran, tajrish, yekta, num1",
            phone = "+989955555"
        )

    def test_list_venues(self):
        self.client.force_authenticate(self.user)
        response = self.client.get(self.url)

        self.assertEqual(
        response.status_code,
        status.HTTP_200_OK
        )

        self.assertEqual(
        response.data["count"],
        1
        )


class AdminVenuePermissionConsistencyTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.group, _ = Group.objects.get_or_create(name="SuperAdmin")

        self.admin = User.objects.create_user(
            name="venueadmin",
            last_name="venueadmin",
            phone_number="+989130000001",
            password="testpassword123",
        )
        self.admin.groups.add(self.group)

        self.desynced = User.objects.create_user(
            name="desyncedadmin",
            last_name="desyncedadmin",
            phone_number="+989130000002",
            password="testpassword123",
        )
        self.desynced.is_superuser = True
        self.desynced.save()

        self.manager = User.objects.create_user(
            name="venuemanager",
            last_name="venuemanager",
            phone_number="+989130000003",
            password="testpassword123",
            is_complex_manager=True,
        )

        self.venue = Venue.objects.create(
            manager=self.manager,
            venue_name="Consistency Venue",
            address="Tehran",
            phone="09130000004",
            slug="consistency-venue",
        )
        self.active_pitch = Pitch.objects.create(
            venue=self.venue,
            pitch_name="Active Pitch",
            sport_type="football",
            surface_type="artificial",
            price_per_hour=1000,
            is_active=True,
        )
        self.inactive_pitch = Pitch.objects.create(
            venue=self.venue,
            pitch_name="Inactive Pitch",
            sport_type="futsal",
            surface_type="parquet",
            price_per_hour=800,
            is_active=False,
        )

    def test_venue_admin_fields_require_superadmin_group(self):
        self.client.force_authenticate(self.desynced)
        response = self.client.get(reverse("list-venue"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        venue_data = response.data["results"][0]
        self.assertNotIn("is_active", venue_data)
        self.assertNotIn("is_verified", venue_data)

        self.client.force_authenticate(self.admin)
        response = self.client.get(reverse("list-venue"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        venue_data = response.data["results"][0]
        self.assertIn("is_active", venue_data)
        self.assertIn("is_verified", venue_data)

    def test_pitch_admin_fields_require_superadmin_group(self):
        self.client.force_authenticate(self.desynced)
        response = self.client.get(reverse("pitch-list-by-permission"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        pitch_ids = {pitch["id"] for pitch in response.data}
        self.assertIn(self.active_pitch.id, pitch_ids)
        self.assertNotIn(self.inactive_pitch.id, pitch_ids)
        self.assertNotIn("is_active", response.data[0])

        self.client.force_authenticate(self.admin)
        response = self.client.get(reverse("pitch-list-by-permission"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        pitch_ids = {pitch["id"] for pitch in response.data}
        self.assertIn(self.active_pitch.id, pitch_ids)
        self.assertIn(self.inactive_pitch.id, pitch_ids)
        self.assertIn("is_active", response.data[0])

    def test_superadmin_without_ownership_cannot_update_pitch(self):
        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            reverse("pitch-detail-delete", kwargs={"pk": self.active_pitch.pk}),
            {"pitch_name": "Changed By Admin"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.active_pitch.refresh_from_db()
        self.assertEqual(self.active_pitch.pitch_name, "Active Pitch")


