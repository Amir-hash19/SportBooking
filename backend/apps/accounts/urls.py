from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView, TokenVerifyView

from . import views

urlpatterns = [
    path("token/", TokenRefreshView.as_view(), name="token_refresh"),
    path("token/verify/", TokenVerifyView.as_view(), name="token_verify"),
    path("user/signup/", views.CreateUserAccountView.as_view(), name="user-signup"),
    path("user/login/", views.LoginView.as_view(), name="user-loggin"),
    path(
        "users/super-admin/promotions/",
        views.CreateAdminUserView.as_view(),
        name="user_promotion",
    ),
    path(
        "manager-request/",
        views.SubmitComplexManagerRequestView.as_view(),
        name="submit_manager_request",
    ),
    path("user/list/", views.UserListView.as_view(), name="list_user"),
    path("user/me/", views.DetailUserAccount.as_view(), name="get_user"),
    path(
        "user/dashboard/stats/",
        views.DashboardStatsView.as_view(),
        name="user-dashboard-stats",
    ),
    path("user/update/", views.EditUserProfileView.as_view(), name="update_user"),
    path("user/logout/", views.LogOutView.as_view(), name="logout_user"),
    path(
        "user/password/change/",
        views.ChangePasswordView.as_view(),
        name="user-change-password",
    ),
    path(
        "admin/remove-user/",
        views.RemoveAdminUserView.as_view(),
        name="remove_user_admin",
    ),
    path(
        "admin/users/<int:pk>/",
        views.AdminUserDetailView.as_view(),
        name="admin-user-detail",
    ),
    path(
        "admin/users/<int:pk>/status/",
        views.AdminUserStatusView.as_view(),
        name="admin-user-status",
    ),

    path(
        "admin/requests/<int:pk>/review/",
        views.ReviewUserManagerRequestView.as_view(),
        name="review-user-manager-request"
    ),

    path(
        "admin/requests/<int:pk>/",
        views.ManagerRequestDetailView.as_view(),
        name="admin-request-detail"
    ),

    path(
        "admin/list/requests/",
        views.ListUserRequestManagerView.as_view(),
        name="admin-list-request"
    ),
    path(
        "admin/dashboard/stats/",
        views.AdminDashboardStatsView.as_view(),
        name="admin-dashboard-stats"
    ),
]
