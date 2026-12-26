from io import BytesIO
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image as PILImage
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from backend.apps.accounts.models import ComplexManagerRequest
from .models import Venue, Pitch, Image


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
            phone = "+989955555",
            is_active = True,
            is_verified = True,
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
        self.assertNotIn("phone", response.data["results"][0])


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
            is_active=True,
            is_verified=True,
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
        pitch_ids = {pitch["id"] for pitch in response.data["results"]}
        self.assertIn(self.active_pitch.id, pitch_ids)
        self.assertNotIn(self.inactive_pitch.id, pitch_ids)
        self.assertNotIn("is_active", response.data["results"][0])

        self.client.force_authenticate(self.admin)
        response = self.client.get(reverse("pitch-list-by-permission"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        pitch_ids = {pitch["id"] for pitch in response.data["results"]}
        self.assertIn(self.active_pitch.id, pitch_ids)
        self.assertIn(self.inactive_pitch.id, pitch_ids)
        self.assertIn("is_active", response.data["results"][0])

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


class AdminVenuePitchManagementTests(APITestCase):
    """Phase 4 coverage for SuperAdmin venue and pitch management APIs."""

    FORBIDDEN_FIELDS = (
        "password",
        "national_id",
        "last_login",
        "user_permissions",
        "is_superuser",
        "is_complex_manager",
    )

    def setUp(self):
        cache.clear()
        self.group, _ = Group.objects.get_or_create(name="SuperAdmin")

        self.admin = self.make_user("phase4admin", "+989140000001")
        self.admin.groups.add(self.group)
        self.admin.refresh_from_db()

        self.second_admin = self.make_user("phase4admin2", "+989140000002")
        self.second_admin.groups.add(self.group)
        self.second_admin.refresh_from_db()

        self.desynced = self.make_user("phase4desynced", "+989140000003")
        self.desynced.is_superuser = True
        self.desynced.save()

        self.regular = self.make_user("phase4regular", "+989140000004")
        self.manager1 = self.make_user(
            "phase4manager1", "+989140000005", is_complex_manager=True
        )
        self.manager2 = self.make_user(
            "phase4manager2", "+989140000006", is_complex_manager=True
        )

        self.venue1 = self.make_venue(
            self.manager1, "North Venue", "09140000001", "north-venue",
            is_active=False, is_verified=False,
        )
        self.venue2 = self.make_venue(
            self.manager2, "South Venue", "09140000002", "south-venue",
            is_active=True, is_verified=True,
        )

        self.pitch1 = self.make_pitch(
            self.venue1, "Football Pitch", "football", 1000, is_active=True
        )
        self.pitch2 = self.make_pitch(
            self.venue2, "Tennis Court", "tennis", 2000, is_active=False
        )

        self.venue_list_url = reverse("admin-venue-list")
        self.pitch_list_url = reverse("admin-pitch-list")

    def make_user(self, name, phone_number, **extra_fields):
        return User.objects.create_user(
            name=name,
            last_name=name,
            phone_number=phone_number,
            email=f"{name.lower()}@example.com",
            password="testpassword123",
            **extra_fields,
        )

    def make_venue(self, manager, venue_name, phone, slug, **extra_fields):
        return Venue.objects.create(
            manager=manager,
            venue_name=venue_name,
            address="Tehran",
            phone=phone,
            slug=slug,
            **extra_fields,
        )

    def make_pitch(self, venue, pitch_name, sport_type, price, **extra_fields):
        return Pitch.objects.create(
            venue=venue,
            pitch_name=pitch_name,
            sport_type=sport_type,
            surface_type="artificial",
            price_per_hour=price,
            **extra_fields,
        )

    def venue_detail_url(self, venue):
        return reverse("admin-venue-detail", kwargs={"pk": venue.pk})

    def venue_status_url(self, venue):
        return reverse("admin-venue-status", kwargs={"pk": venue.pk})

    def pitch_detail_url(self, pitch):
        return reverse("admin-pitch-detail", kwargs={"pk": pitch.pk})

    def pitch_status_url(self, pitch):
        return reverse("admin-pitch-status", kwargs={"pk": pitch.pk})

    def assert_no_sensitive_fields(self, payload):
        for field_name in self.FORBIDDEN_FIELDS:
            self.assertNotIn(field_name, payload)

    # ---------- Venue list ----------

    def test_venue_list_requires_superadmin(self):
        for user, expected in (
            (None, status.HTTP_401_UNAUTHORIZED),
            (self.regular, status.HTTP_403_FORBIDDEN),
            (self.manager1, status.HTTP_403_FORBIDDEN),
            (self.desynced, status.HTTP_403_FORBIDDEN),
        ):
            self.client.force_authenticate(user=user)
            with self.subTest(user=user):
                self.assertEqual(
                    self.client.get(self.venue_list_url).status_code, expected
                )

        self.client.force_authenticate(self.admin)
        self.assertEqual(
            self.client.get(self.venue_list_url).status_code, status.HTTP_200_OK
        )

    def test_venue_list_returns_venues_across_all_managers(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.venue_list_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = {item["id"] for item in response.data["results"]}
        self.assertIn(self.venue1.id, ids)
        self.assertIn(self.venue2.id, ids)
        for item in response.data["results"]:
            self.assertIn("manager_id", item)
            self.assertIn("is_active", item)
            self.assertIn("is_verified", item)
            self.assert_no_sensitive_fields(item)

    def test_venue_list_pagination_and_filtering(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.venue_list_url, {"page_size": 1})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)
        self.assertEqual(len(response.data["results"]), 1)
        self.assertIsNotNone(response.data["next"])

        response = self.client.get(
            self.venue_list_url, {"is_active": "true", "is_verified": "true"}
        )
        ids = {item["id"] for item in response.data["results"]}
        self.assertEqual(ids, {self.venue2.id})

        response = self.client.get(self.venue_list_url, {"search": "North"})
        ids = {item["id"] for item in response.data["results"]}
        self.assertEqual(ids, {self.venue1.id})

    # ---------- Venue detail ----------

    def test_admin_can_retrieve_venue_detail_with_manager_and_pitches(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.venue_detail_url(self.venue1))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["id"], self.venue1.id)
        self.assertEqual(response.data["manager_id"], self.manager1.id)
        self.assertEqual(response.data["manager_name"], self.manager1.name)
        self.assertFalse(response.data["is_active"])
        self.assertFalse(response.data["is_verified"])
        pitch_ids = {p["id"] for p in response.data["pitches"]}
        self.assertIn(self.pitch1.id, pitch_ids)
        self.assert_no_sensitive_fields(response.data)

    def test_venue_detail_requires_superadmin_and_handles_missing_id(self):
        self.client.force_authenticate(self.manager1)
        self.assertEqual(
            self.client.get(self.venue_detail_url(self.venue1)).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(self.admin)
        self.assertEqual(
            self.client.get(
                reverse("admin-venue-detail", kwargs={"pk": 999999})
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    # ---------- Venue status actions ----------

    def test_admin_can_activate_verify_and_repeat_safely(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            self.venue_status_url(self.venue1),
            {"is_active": True, "is_verified": True},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["is_active"])
        self.assertTrue(response.data["is_verified"])
        self.venue1.refresh_from_db()
        self.assertTrue(self.venue1.is_active)
        self.assertTrue(self.venue1.is_verified)

        repeat = self.client.patch(
            self.venue_status_url(self.venue1),
            {"is_active": True, "is_verified": True},
            format="json",
        )
        self.assertEqual(repeat.status_code, status.HTTP_200_OK)
        self.assertIn("unchanged", repeat.data["message"])

        deactivate = self.client.patch(
            self.venue_status_url(self.venue2),
            {"is_active": False, "is_verified": False},
            format="json",
        )
        self.assertEqual(deactivate.status_code, status.HTTP_200_OK)
        self.venue2.refresh_from_db()
        self.assertFalse(self.venue2.is_active)
        self.assertFalse(self.venue2.is_verified)

    def test_unauthorized_cannot_change_venue_status(self):
        for user, expected in (
            (None, status.HTTP_401_UNAUTHORIZED),
            (self.regular, status.HTTP_403_FORBIDDEN),
            (self.manager1, status.HTTP_403_FORBIDDEN),
        ):
            self.client.force_authenticate(user=user)
            response = self.client.patch(
                self.venue_status_url(self.venue1),
                {"is_active": True, "is_verified": True},
                format="json",
            )
            self.assertEqual(response.status_code, expected)

        self.venue1.refresh_from_db()
        self.assertFalse(self.venue1.is_active)
        self.assertFalse(self.venue1.is_verified)

    def test_venue_status_validation_and_unknown_id(self):
        self.client.force_authenticate(self.admin)

        empty = self.client.patch(
            self.venue_status_url(self.venue1), {}, format="json"
        )
        self.assertEqual(empty.status_code, status.HTTP_400_BAD_REQUEST)

        invalid = self.client.patch(
            self.venue_status_url(self.venue1), {"is_active": "maybe"}, format="json"
        )
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)

        missing = self.client.patch(
            reverse("admin-venue-status", kwargs={"pk": 999999}),
            {"is_active": True},
            format="json",
        )
        self.assertEqual(missing.status_code, status.HTTP_404_NOT_FOUND)

        post = self.client.post(
            self.venue_status_url(self.venue1), {"is_active": True}, format="json"
        )
        self.assertEqual(post.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_manager_cannot_self_activate_venue_on_creation(self):
        fresh_manager = self.make_user(
            "phase4freshmanager", "+989140000007", is_complex_manager=True
        )
        profile = fresh_manager.profile
        profile.birth_date = "1990-01-01"
        profile.gender = "1"
        profile.second_number = "+989149999991"
        profile.address = "Tehran"
        profile.save()

        self.client.force_authenticate(fresh_manager)
        response = self.client.post(
            reverse("create_venue"),
            {
                "venue_name": "Self Activated Venue",
                "address": "Tehran",
                "phone": "09140000099",
                "is_active": True,
                "is_verified": True,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        created = Venue.objects.get(venue_name="Self Activated Venue")
        self.assertFalse(created.is_active)
        self.assertFalse(created.is_verified)

    def test_venue_status_audit_log_excludes_personal_data(self):
        self.client.force_authenticate(self.admin)

        with self.assertLogs("backend.apps.venues.views", level="INFO") as logs:
            self.client.patch(
                self.venue_status_url(self.venue1),
                {"is_active": True},
                format="json",
            )

        record = next(
            record
            for record in logs.records
            if getattr(record, "event", None) == "admin_venue_status_changed"
        )
        self.assertEqual(record.admin_id, self.admin.id)
        self.assertEqual(record.target_id, self.venue1.id)
        self.assertEqual(record.action, "set_is_active")
        self.assertFalse(record.previous_value)
        self.assertTrue(record.new_value)
        self.assertTrue(record.timestamp)
        self.assertNotIn(self.venue1.phone, str(record.__dict__))
        self.assertNotIn(self.manager1.email, str(record.__dict__))

    # ---------- Pitch list / detail ----------

    def test_pitch_list_requires_superadmin_and_is_global(self):
        for user, expected in (
            (None, status.HTTP_401_UNAUTHORIZED),
            (self.regular, status.HTTP_403_FORBIDDEN),
            (self.manager1, status.HTTP_403_FORBIDDEN),
            (self.desynced, status.HTTP_403_FORBIDDEN),
        ):
            self.client.force_authenticate(user=user)
            with self.subTest(user=user):
                self.assertEqual(
                    self.client.get(self.pitch_list_url).status_code, expected
                )

        self.client.force_authenticate(self.admin)
        response = self.client.get(self.pitch_list_url, {"page_size": 1})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)
        self.assertEqual(len(response.data["results"]), 1)
        self.assertIsNotNone(response.data["next"])
        page2 = self.client.get(
            self.pitch_list_url, {"page_size": 1, "page": 2}
        )
        ids = {item["id"] for item in response.data["results"]}
        ids |= {item["id"] for item in page2.data["results"]}
        self.assertEqual(ids, {self.pitch1.id, self.pitch2.id})
        self.assert_no_sensitive_fields(response.data["results"][0])

    def test_pitch_list_filters_and_search(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.pitch_list_url, {"is_active": "false"})
        ids = {item["id"] for item in response.data["results"]}
        self.assertEqual(ids, {self.pitch2.id})

        response = self.client.get(self.pitch_list_url, {"sport_type": "football"})
        ids = {item["id"] for item in response.data["results"]}
        self.assertEqual(ids, {self.pitch1.id})

        response = self.client.get(self.pitch_list_url, {"search": "North"})
        ids = {item["id"] for item in response.data["results"]}
        self.assertEqual(ids, {self.pitch1.id})

    def test_admin_can_retrieve_pitch_detail_with_owner_and_schedules(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.pitch_detail_url(self.pitch1))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["id"], self.pitch1.id)
        self.assertEqual(response.data["venue_id"], self.venue1.id)
        self.assertEqual(response.data["owner_id"], self.manager1.id)
        self.assertEqual(response.data["owner_name"], self.manager1.name)
        self.assertIn("schedules", response.data)
        self.assert_no_sensitive_fields(response.data)

    def test_pitch_detail_requires_superadmin_and_handles_missing_id(self):
        self.client.force_authenticate(self.manager1)
        self.assertEqual(
            self.client.get(self.pitch_detail_url(self.pitch1)).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(self.admin)
        self.assertEqual(
            self.client.get(
                reverse("admin-pitch-detail", kwargs={"pk": 999999})
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    # ---------- Pitch status actions ----------

    def test_admin_can_activate_deactivate_and_repeat_safely(self):
        self.client.force_authenticate(self.admin)
        url = self.pitch_status_url(self.pitch2)

        response = self.client.patch(url, {"is_active": True}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["is_active"])
        self.assertIn("activated", response.data["message"])
        self.pitch2.refresh_from_db()
        self.assertTrue(self.pitch2.is_active)

        repeat = self.client.patch(url, {"is_active": True}, format="json")
        self.assertEqual(repeat.status_code, status.HTTP_200_OK)
        self.assertIn("already active", repeat.data["message"])

        deactivate = self.client.patch(url, {"is_active": False}, format="json")
        self.assertEqual(deactivate.status_code, status.HTTP_200_OK)
        self.assertIn("deactivated", deactivate.data["message"])
        self.pitch2.refresh_from_db()
        self.assertFalse(self.pitch2.is_active)

    def test_unauthorized_cannot_change_pitch_status(self):
        for user, expected in (
            (None, status.HTTP_401_UNAUTHORIZED),
            (self.regular, status.HTTP_403_FORBIDDEN),
            (self.manager1, status.HTTP_403_FORBIDDEN),
        ):
            self.client.force_authenticate(user=user)
            response = self.client.patch(
                self.pitch_status_url(self.pitch2),
                {"is_active": True},
                format="json",
            )
            self.assertEqual(response.status_code, expected)

        self.pitch2.refresh_from_db()
        self.assertFalse(self.pitch2.is_active)

    def test_pitch_status_audit_log_excludes_personal_data(self):
        self.client.force_authenticate(self.admin)

        with self.assertLogs("backend.apps.venues.views", level="INFO") as logs:
            self.client.patch(
                self.pitch_status_url(self.pitch2),
                {"is_active": True},
                format="json",
            )

        record = next(
            record
            for record in logs.records
            if getattr(record, "event", None) == "admin_pitch_status_changed"
        )
        self.assertEqual(record.admin_id, self.admin.id)
        self.assertEqual(record.target_id, self.pitch2.id)
        self.assertEqual(record.action, "activate")
        self.assertFalse(record.previous_value)
        self.assertTrue(record.new_value)
        self.assertTrue(record.timestamp)

    # ---------- Ownership isolation on existing manager endpoints ----------

    def test_manager_cannot_modify_another_managers_pitch(self):
        url = reverse("pitch-detail-delete", kwargs={"pk": self.pitch2.pk})
        self.client.force_authenticate(self.manager1)

        patch_response = self.client.patch(
            url, {"pitch_name": "Hacked"}, format="json"
        )
        self.assertEqual(patch_response.status_code, status.HTTP_404_NOT_FOUND)

        delete_response = self.client.delete(url)
        self.assertEqual(delete_response.status_code, status.HTTP_404_NOT_FOUND)

        self.pitch2.refresh_from_db()
        self.assertEqual(self.pitch2.pitch_name, "Tennis Court")

    def test_manager_can_modify_own_pitch_but_not_protected_fields(self):
        url = reverse("pitch-detail-delete", kwargs={"pk": self.pitch1.pk})
        self.client.force_authenticate(self.manager1)

        response = self.client.patch(
            url,
            {
                "pitch_name": "Renamed Pitch",
                "venue": self.venue2.id,
                "venue_id": self.venue2.id,
                "is_active": False,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.pitch1.refresh_from_db()
        self.assertEqual(self.pitch1.pitch_name, "Renamed Pitch")
        self.assertEqual(self.pitch1.venue_id, self.venue1.id)
        self.assertTrue(self.pitch1.is_active)

    def test_superadmin_cannot_update_or_delete_pitch_via_owner_endpoint(self):
        url = reverse("pitch-detail-delete", kwargs={"pk": self.pitch1.pk})
        self.client.force_authenticate(self.admin)

        self.assertEqual(
            self.client.patch(url, {"pitch_name": "Admin Change"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(self.client.delete(url).status_code, status.HTTP_403_FORBIDDEN)

        self.pitch1.refresh_from_db()
        self.assertEqual(self.pitch1.pitch_name, "Football Pitch")


class CustomerDiscoveryHardeningTests(APITestCase):
    """Phase A: customer-facing venue/pitch visibility, pagination and fields."""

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
        PILImage.new("RGB", (2, 2), "green").save(buffer, format="JPEG")
        return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/jpeg")

    def make_user(self, name, phone, **extra):
        return User.objects.create_user(
            name=name,
            last_name="Tester",
            phone_number=phone,
            email=f"{name}@example.com",
            password="testpassword123",
            **extra,
        )

    def make_venue(self, manager, name, slug, phone, **extra):
        return Venue.objects.create(
            manager=manager,
            venue_name=name,
            address=f"{name} Address",
            description=f"{name} description",
            facilities="Parking",
            rules="No smoking",
            cancellation_policy="24 hours notice",
            phone=phone,
            slug=slug,
            **extra,
        )

    def make_pitch(self, venue, name, **extra):
        defaults = {
            "sport_type": "football",
            "surface_type": "artificial",
            "capacity": 22,
            "price_per_hour": 1000,
            "weekend_price": 1500,
        }
        defaults.update(extra)
        return Pitch.objects.create(venue=venue, pitch_name=name, **defaults)

    def setUp(self):
        cache.clear()
        self.group, _ = Group.objects.get_or_create(name="SuperAdmin")
        self.admin = self.make_user("phaseAadmin", "+989160000001")
        self.admin.groups.add(self.group)
        self.customer = self.make_user("phaseAcustomer", "+989160000002")
        self.manager = self.make_user(
            "phaseAmanager", "+989160000003", is_complex_manager=True
        )
        other_manager = self.make_user(
            "phaseAmanager2", "+989160000004", is_complex_manager=True
        )
        third_manager = self.make_user(
            "phaseAmanager3", "+989160000005", is_complex_manager=True
        )
        fourth_manager = self.make_user(
            "phaseAmanager4", "+989160000006", is_complex_manager=True
        )

        self.visible_venue = self.make_venue(
            self.manager, "Visible Venue", "visible-venue", "09160000001",
            is_active=True, is_verified=True,
        )
        self.inactive_venue = self.make_venue(
            other_manager, "Inactive Venue", "inactive-venue", "09160000002",
            is_active=False, is_verified=True,
        )
        self.unverified_venue = self.make_venue(
            third_manager, "Unverified Venue", "unverified-venue", "09160000003",
            is_active=True, is_verified=False,
        )
        self.hidden_venue = self.make_venue(
            fourth_manager, "Hidden Venue", "hidden-venue", "09160000004",
            is_active=False, is_verified=False,
        )

        self.visible_pitch = self.make_pitch(self.visible_venue, "Visible Pitch")
        Image.objects.create(
            pitch=self.visible_pitch, image=self.make_image("visible.jpg")
        )
        self.inactive_pitch = self.make_pitch(
            self.visible_venue, "Inactive Pitch", is_active=False
        )
        self.inactive_venue_pitch = self.make_pitch(
            self.inactive_venue, "Inactive Venue Pitch"
        )
        self.unverified_venue_pitch = self.make_pitch(
            self.unverified_venue, "Unverified Venue Pitch"
        )
        self.hidden_venue_pitch = self.make_pitch(
            self.hidden_venue, "Hidden Venue Pitch"
        )

        self.venue_list_url = reverse("list-venue")
        self.pitch_list_url = reverse("pitch-list-by-permission")

    def venue_detail_url(self, venue):
        return reverse("venue-detail", kwargs={"pk": venue.pk})

    def pitch_detail_url(self, pitch):
        return reverse("pitch-detail", kwargs={"pk": pitch.pk})

    def test_customer_venue_list_only_returns_eligible_venues(self):
        self.assertEqual(
            self.client.get(self.venue_list_url).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        self.client.force_authenticate(self.customer)
        response = self.client.get(self.venue_list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        item = response.data["results"][0]
        self.assertEqual(item["id"], self.visible_venue.id)
        for field in (
            "id", "slug", "venue_name", "description", "address",
            "facilities", "rules", "cancellation_policy", "created_at",
            "cover_image_url",
        ):
            self.assertIn(field, item)
        self.assertTrue(item["cover_image_url"].startswith("http://testserver/media/"))
        self.assertIn("visible", item["cover_image_url"])
        for private_field in (
            "phone", "manager", "manager_id", "is_active", "is_verified",
            "updated_at",
        ):
            self.assertNotIn(private_field, item)

    def test_customer_venue_detail_hides_ineligible_venues(self):
        self.client.force_authenticate(self.customer)

        response = self.client.get(self.venue_detail_url(self.visible_venue))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["id"], self.visible_venue.id)
        self.assertNotIn("phone", response.data)
        self.assertTrue(response.data["cover_image_url"].startswith("http://testserver/media/"))
        self.assertIn("visible", response.data["cover_image_url"])

        for venue in (
            self.inactive_venue, self.unverified_venue, self.hidden_venue
        ):
            with self.subTest(venue=venue.slug):
                self.assertEqual(
                    self.client.get(self.venue_detail_url(venue)).status_code,
                    status.HTTP_404_NOT_FOUND,
                )

        self.client.force_authenticate(user=None)
        self.assertEqual(
            self.client.get(self.venue_detail_url(self.visible_venue)).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_customer_pitch_list_excludes_inactive_pitches_and_hidden_venues(self):
        for auth_user in (None, self.customer):
            with self.subTest(auth_user=auth_user):
                if auth_user:
                    self.client.force_authenticate(auth_user)
                else:
                    self.client.force_authenticate(user=None)

                response = self.client.get(self.pitch_list_url)
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response.data["count"], 1)
                item = response.data["results"][0]
                self.assertEqual(item["id"], self.visible_pitch.id)
                for field in (
                    "id", "venue_id", "pitch_name", "sport_type", "surface_type",
                    "capacity", "price_per_hour", "weekend_price",
                    "has_lighting", "has_changing_room", "has_parking",
                    "has_cafeteria", "venue_name", "venue_address", "image_url",
                ):
                    self.assertIn(field, item)
                self.assertTrue(item["image_url"].startswith("http://testserver/media/"))
                self.assertIn("visible", item["image_url"])
                self.assertEqual(item["venue_address"], "Visible Venue Address")
                for private_field in ("is_active", "venue_phone", "manager"):
                    self.assertNotIn(private_field, item)

    def test_customer_pitch_detail_follows_visibility_rules(self):
        hidden = (
            self.inactive_pitch,
            self.inactive_venue_pitch,
            self.unverified_venue_pitch,
            self.hidden_venue_pitch,
        )
        for auth_user in (None, self.customer):
            with self.subTest(auth_user=auth_user):
                if auth_user:
                    self.client.force_authenticate(auth_user)
                else:
                    self.client.force_authenticate(user=None)

                response = self.client.get(self.pitch_detail_url(self.visible_pitch))
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response.data["id"], self.visible_pitch.id)
                self.assertTrue(response.data["image_url"].startswith("http://testserver/media/"))
                self.assertIn("visible", response.data["image_url"])
                self.assertEqual(response.data["venue_address"], "Visible Venue Address")
                self.assertNotIn("phone", response.data)
                self.assertNotIn("is_active", response.data)

                for pitch in hidden:
                    with self.subTest(pitch=pitch.pitch_name):
                        self.assertEqual(
                            self.client.get(self.pitch_detail_url(pitch)).status_code,
                            status.HTTP_404_NOT_FOUND,
                        )

    def test_pitch_list_pagination_filters_and_search(self):
        tennis = self.make_pitch(
            self.visible_venue, "Tennis Court",
            sport_type="tennis", price_per_hour=2000, weekend_price=None,
        )
        futsal = self.make_pitch(
            self.visible_venue, "Futsal Court",
            sport_type="futsal", price_per_hour=800,
        )

        response = self.client.get(self.pitch_list_url, {"page_size": 2})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 3)
        self.assertEqual(len(response.data["results"]), 2)
        self.assertIsNotNone(response.data["next"])
        self.assertIsNone(response.data["previous"])

        page2 = self.client.get(self.pitch_list_url, {"page_size": 2, "page": 2})
        self.assertEqual(len(page2.data["results"]), 1)
        self.assertIsNone(page2.data["next"])
        self.assertIsNotNone(page2.data["previous"])
        ids = {item["id"] for item in response.data["results"]}
        ids |= {item["id"] for item in page2.data["results"]}
        self.assertEqual(
            ids, {self.visible_pitch.id, tennis.id, futsal.id}
        )

        filtered = self.client.get(
            self.pitch_list_url,
            {"sport_type": "tennis", "min_price": 1500, "max_price": 2500},
        )
        self.assertEqual(
            {item["id"] for item in filtered.data["results"]}, {tennis.id}
        )

        searched = self.client.get(self.pitch_list_url, {"search": "Visible Venue"})
        self.assertEqual(searched.data["count"], 3)

        ordered = self.client.get(self.pitch_list_url, {"ordering": "-price_per_hour"})
        prices = [int(item["price_per_hour"]) for item in ordered.data["results"]]
        self.assertEqual(prices, sorted(prices, reverse=True))

        oversized = self.client.get(self.pitch_list_url, {"page_size": 100})
        self.assertLessEqual(len(oversized.data["results"]), 40)

    def test_customer_filters_cannot_reveal_hidden_venues(self):
        self.client.force_authenticate(self.customer)

        for hidden_venue in (
            self.inactive_venue, self.unverified_venue, self.hidden_venue
        ):
            with self.subTest(venue=hidden_venue.slug):
                response = self.client.get(
                    self.pitch_list_url, {"venue": hidden_venue.id}
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response.data["count"], 0)

        response = self.client.get(self.pitch_list_url, {"search": "Inactive"})
        self.assertEqual(response.data["count"], 0)

    def test_admin_and_manager_access_remains_functional(self):
        self.client.force_authenticate(self.admin)
        admin_venues = self.client.get(reverse("admin-venue-list"))
        self.assertEqual(admin_venues.status_code, status.HTTP_200_OK)
        self.assertEqual(admin_venues.data["count"], 4)
        admin_by_id = {item["id"]: item for item in admin_venues.data["results"]}
        self.assertEqual(
            admin_by_id[self.visible_venue.id]["phone"], self.visible_venue.phone
        )

        admin_pitches = self.client.get(reverse("admin-pitch-list"))
        self.assertEqual(admin_pitches.status_code, status.HTTP_200_OK)
        self.assertEqual(admin_pitches.data["count"], 5)

        all_roles_pitches = self.client.get(self.pitch_list_url)
        self.assertEqual(all_roles_pitches.data["count"], 5)
        self.assertIn("is_active", all_roles_pitches.data["results"][0])

        self.client.force_authenticate(self.manager)
        owner_url = reverse("pitch-detail-delete", kwargs={"pk": self.visible_pitch.id})
        self.assertEqual(self.client.get(owner_url).status_code, status.HTTP_200_OK)
        updated = self.client.patch(
            owner_url, {"pitch_name": "Renamed By Manager"}, format="json"
        )
        self.assertEqual(updated.status_code, status.HTTP_200_OK)
        self.visible_pitch.refresh_from_db()
        self.assertEqual(self.visible_pitch.pitch_name, "Renamed By Manager")

