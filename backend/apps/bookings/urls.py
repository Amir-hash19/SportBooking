from django.urls import path

from . import views



urlpatterns = [
    path("pitches/<int:pitch_id>/slots/", views.PitchAvailableSlotsAPIView.as_view()),
    path("bookings/", views.BookingListCreateView.as_view()),
    path("bookings/<int:pk>/", views.BookingDetailView.as_view()),
    path("bookings/<int:pk>/cancel/", views.BookingCancelView.as_view()),
    path("bookings/<int:pk>/pay/", views.BookingPayView.as_view()),
]