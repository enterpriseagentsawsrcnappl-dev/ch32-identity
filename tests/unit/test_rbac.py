"""Roles and clearance, checked at the tool level (the routes call the same functions)."""

import pytest

from app.tools import (
    AccessDenied,
    IdentityError,
    PermissionDenied,
    Principal,
    authorize,
    clearance_for,
    get_document,
    list_documents,
    permissions_for,
    search_documents,
)


def _principal(*roles):
    return Principal(user_id="u", roles=tuple(roles), clearance=clearance_for(list(roles)),
                     permissions=permissions_for(list(roles)))


def test_principal_without_the_permission_is_refused():
    with pytest.raises(PermissionDenied) as exc:
        authorize(_principal("end_user"), "keys:rotate")
    assert exc.value.code == "forbidden"


def test_unknown_role_grants_no_permissions_and_public_clearance_only():
    principal = _principal("nobody")
    assert principal.permissions == frozenset()
    assert principal.clearance == "public"


def test_clearance_is_the_highest_level_of_any_role():
    assert clearance_for(["end_user", "security_reviewer"]) == "confidential"
    assert clearance_for(["end_user"]) == "public"
    assert clearance_for([]) == "public"


def test_end_user_cannot_read_a_restricted_document(store):
    with pytest.raises(AccessDenied):
        get_document(store, _principal("end_user"), "DOC-004")


def test_admin_can_read_a_restricted_document(store):
    doc = get_document(store, _principal("platform_admin"), "DOC-004")
    assert doc["classification"] == "restricted"


def test_listing_documents_is_filtered_by_clearance(store):
    visible = {d["document_id"] for d in list_documents(store, _principal("end_user"))}
    assert visible == {"DOC-001"}


def test_search_never_returns_documents_above_clearance(store):
    hits = search_documents(store, _principal("platform_operator"), "pricing key ceremony release notes")
    assert all(h["classification"] in {"public", "internal"} for h in hits)


def test_missing_document_is_none_not_an_error(store):
    assert get_document(store, _principal("platform_admin"), "DOC-999") is None


def test_access_denied_is_an_identity_error_with_forbidden_code():
    assert issubclass(AccessDenied, IdentityError)
    assert AccessDenied().code == "forbidden"
