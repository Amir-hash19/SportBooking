from datetime import time, timedelta
from io import BytesIO
from tempfile import TemporaryDirectory

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from PIL import Image as PILImage
from rest_framework import status
from rest_framework.test import APITestCase

from backend.apps.accounts.models import UserAccount
from backend.apps.bookings.models import Booking, Payment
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
