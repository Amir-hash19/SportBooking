from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from rest_framework import permissions

SUPER_ADMIN_GROUP = "SuperAdmin"


def is_super_admin(user):
    """Return True only for authenticated users in the SuperAdmin group."""
    return bool(
        user
        and getattr(user, "is_authenticated", False)
        and user.groups.filter(name=SUPER_ADMIN_GROUP).exists()
    )


def get_super_admin_group():
    """Return the SuperAdmin group, or None when it has not been configured."""
    return Group.objects.filter(name=SUPER_ADMIN_GROUP).first()


def super_admin_count():
    """Count distinct users that currently belong to the SuperAdmin group."""
    return (
        get_user_model()
        .objects.filter(groups__name=SUPER_ADMIN_GROUP)
        .distinct()
        .count()
    )


class IsSuperAdmin(permissions.BasePermission):
    """
    Allow access only to authenticated users in the SuperAdmin group.

    Group membership is the single source of truth. The ``is_superuser`` flag
    is synchronized from that group by the accounts signal and is not checked
    here directly.
    """

    def has_permission(self, request, view):
        return is_super_admin(request.user)

    def has_object_permission(self, request, view, obj):
        return is_super_admin(request.user)


class IsComplexManager(permissions.BasePermission):
    """
        check users is the member of the manager complex or not
        user must be authenticated
        user must not be a superuser

    """

    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.is_complex_manager
        )


class IsPitchOwner(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        return (
            request.user.is_authenticated
            and obj.venue.manager == request.user
        )


class IsProfileComplete(permissions.BasePermission):
    """

    Docstring for IsProfileComplete
    This Class check that
    the user has a completed
    profile or not

    using a property method in models

    """

    def has_permission(self, request, view):
        try:
            return request.user.profile.is_complete
        except Exception:
            return False
