from django.urls import path
from . import views


urlpatterns = [
    path("venue/", views.CreateVenueView.as_view(), name="create_venue"),



    path(
        "venues/",
        views.ListVenueView.as_view(),
        name="list-venue"
    ),

    path(
        "venues/<int:pk>/",
        views.VenueDetailView.as_view(),
        name="venue-detail"
    ),

    path(
        "pitch/",
        views.PitchCreateView.as_view(),
        name="create-pitch-with-time"
    ),

    path(
        "pitch/<int:pk>/",
        views.RetrievePitchView.as_view(),
        name="pitch-detail"
    ),

    path(
        "pitchs/list/",
        views.PitchListView.as_view(),
        name="pitch-list-by-permission"
    ),

    path(
        "pitchs/<int:pk>/",
        views.PitchUpdateDeleteView.as_view(),
        name="pitch-detail-delete"
    ),

    # SuperAdmin-only administration endpoints (Phase 4)
    path(
        "admin/venues/",
        views.AdminVenueListView.as_view(),
        name="admin-venue-list",
    ),
    path(
        "admin/venues/<int:pk>/",
        views.AdminVenueDetailView.as_view(),
        name="admin-venue-detail",
    ),
    path(
        "admin/venues/<int:pk>/status/",
        views.AdminVenueStatusView.as_view(),
        name="admin-venue-status",
    ),
    path(
        "admin/pitches/",
        views.AdminPitchListView.as_view(),
        name="admin-pitch-list",
    ),
    path(
        "admin/pitches/<int:pk>/",
        views.AdminPitchDetailView.as_view(),
        name="admin-pitch-detail",
    ),
    path(
        "admin/pitches/<int:pk>/status/",
        views.AdminPitchStatusView.as_view(),
        name="admin-pitch-status",
    ),
]
