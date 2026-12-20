from django.urls import path

from . import views



urlpatterns = [
    path("pitches/<int:pitch_id>/slots/", views.PitchAvailableSlotsAPIView.as_view()),
    path("bookings/", views.BookingListCreateView.as_view()),
    path("bookings/<int:pk>/", views.BookingDetailView.as_view()),
    path("bookings/<int:pk>/cancel/", views.BookingCancelView.as_view()),
    path("bookings/<int:pk>/pay/", views.BookingPayView.as_view()),
    # SuperAdmin-only administration endpoints (Phase 5)
    path(
        "admin/bookings/",
        views.AdminBookingListView.as_view(),
        name="admin-booking-list",
    ),
    path(
        "admin/bookings/<int:pk>/",
        views.AdminBookingDetailView.as_view(),
        name="admin-booking-detail",
    ),
    path(
        "admin/bookings/<int:pk>/status/",
        views.AdminBookingStatusView.as_view(),
        name="admin-booking-status",
    ),
]