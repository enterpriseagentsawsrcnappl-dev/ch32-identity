"""HTTP API: login, password-hash secrecy, route permissions, rate limits, errors and OpenAPI.

Each acceptance criterion from PRD-CH32-IDENTITY section 8 has a named test below.
"""

import logging
import time

import pytest

from app.tools import issue_token
from tests.unit.conftest import DEMO_PASSWORD, bearer_for, login

PROTECTED_ROUTES = [
    ("GET", "/v1/users", None, "users:read"),
    ("POST", "/v1/users", {"username": "new-user-1", "display_name": "New", "password": "long-enough-password", "roles": ["end_user"]}, "users:manage"),
    ("GET", "/v1/roles", None, "roles:read"),
    ("POST", "/v1/keys/rotate", None, "keys:rotate"),
    ("POST", "/v1/agent/requests", {"message": "list the users"}, "actions:invoke"),
]


def _request(client, method, path, body, headers):
    return client.request(method, path, json=body, headers=headers)


# ---------------------------------------------------------------- login and hash secrecy

def test_login_returns_a_short_lived_token_and_clearance(client):
    resp = login(client, "demo-admin")
    assert resp.status_code == 200
    body = resp.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] == 900
    assert body["clearance"] == "restricted"
    assert body["access_token"].count(".") == 2


def test_wrong_password_and_unknown_user_get_the_same_refusal(client):
    wrong = login(client, "demo-user", "not-the-password-at-all")
    unknown = login(client, "no-such-user", "not-the-password-at-all")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"code": "invalid_credentials", "message": "username or password is incorrect"}


def test_password_hashes_are_never_returned_by_any_api(client, settings):
    responses = [login(client, "demo-admin"), login(client, "demo-user", "wrong-password-value")]
    headers = bearer_for(client, "demo-admin")
    for path in ["/v1/users", "/v1/auth/me", "/v1/documents", "/v1/roles"]:
        responses.append(client.get(path, headers=headers))
    responses.append(client.post("/v1/users", headers=headers, json={
        "username": "new-user-2", "display_name": "New", "password": "long-enough-password", "roles": ["end_user"]}))
    for resp in responses:
        assert "pbkdf2_sha256$" not in resp.text
        assert "password_hash" not in resp.text


def test_password_hashes_and_passwords_are_never_written_to_logs(client, caplog):
    caplog.set_level(logging.DEBUG)
    login(client, "demo-user", DEMO_PASSWORD)
    login(client, "demo-user", "wrong-password-value")
    headers = bearer_for(client, "demo-admin")
    client.post("/v1/users", headers=headers, json={
        "username": "new-user-3", "display_name": "New", "password": "log-check-password-1", "roles": ["end_user"]})
    stored = client.app.state.identity.store.get("user", "demo-user")["password_hash"]
    assert "pbkdf2_sha256$" not in caplog.text
    assert stored not in caplog.text
    assert DEMO_PASSWORD not in caplog.text
    assert "log-check-password-1" not in caplog.text


def test_duplicate_username_is_a_conflict_and_weak_password_is_rejected(client):
    headers = bearer_for(client, "demo-admin")
    dup = client.post("/v1/users", headers=headers, json={"username": "demo-user", "display_name": "D", "password": "long-enough-password", "roles": ["end_user"]})
    weak = client.post("/v1/users", headers=headers, json={"username": "weak-user-1", "display_name": "W", "password": "short", "roles": ["end_user"]})
    assert dup.status_code == 409 and dup.json()["code"] == "conflict"
    assert weak.status_code == 422 and weak.json()["code"] == "weak_password"


def test_created_user_can_log_in_with_their_password(client):
    headers = bearer_for(client, "demo-admin")
    resp = client.post("/v1/users", headers=headers, json={
        "username": "new-user-4", "display_name": "New", "password": "a-long-passphrase", "roles": ["end_user"]})
    assert resp.status_code == 201
    assert login(client, "new-user-4", "a-long-passphrase").status_code == 200


def test_unknown_role_on_user_creation_is_rejected(client):
    headers = bearer_for(client, "demo-admin")
    resp = client.post("/v1/users", headers=headers, json={
        "username": "new-user-5", "display_name": "New", "password": "a-long-passphrase", "roles": ["root"]})
    assert resp.status_code == 422 and resp.json()["code"] == "invalid_role"


# ---------------------------------------------------------------- tokens on routes

@pytest.mark.parametrize("case", ["expired", "forged", "wrong_audience"])
def test_refused_tokens_get_401_on_a_protected_route(client, case, settings):
    keyring = client.app.state.identity.keyring
    if case == "forged":
        token = issue_token(keyring, settings, {"id": "demo-admin", "roles": ["platform_admin"]})[0]
        token = token[:-4] + ("AAAA" if not token.endswith("AAAA") else "BBBB")
    else:
        now = int(time.time())
        from app.config import Settings
        other = Settings(jwt_audience="other-api", jwt_issuer=settings.jwt_issuer, token_ttl_seconds=900)
        if case == "expired":
            token = issue_token(keyring, settings, {"id": "demo-admin", "roles": ["platform_admin"]}, now=now - 3600)[0]
        else:
            token = issue_token(keyring, other, {"id": "demo-admin", "roles": ["platform_admin"]})[0]
    resp = client.get("/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 401
    assert resp.json()["code"] == "invalid_token"


def test_missing_bearer_token_gets_401_unauthenticated(client):
    resp = client.get("/v1/users")
    assert resp.status_code == 401
    assert resp.json() == {"code": "unauthenticated", "message": "bearer token required"}


def test_auth_me_describes_the_verified_token(client):
    resp = client.get("/v1/auth/me", headers=bearer_for(client, "demo-reviewer"))
    assert resp.status_code == 200
    body = resp.json()
    assert body["user_id"] == "demo-reviewer"
    assert body["clearance"] == "confidential"
    assert "users:read" in body["permissions"]


# ---------------------------------------------------------------- role checks on each protected route

@pytest.mark.parametrize("method,path,body,permission", PROTECTED_ROUTES)
def test_user_without_the_required_role_is_refused_on_each_protected_route(client, method, path, body, permission):
    resp = _request(client, method, path, body, bearer_for(client, "demo-user"))
    assert resp.status_code == 403, f"{path} needs {permission}"
    assert resp.json()["code"] == "forbidden"


@pytest.mark.parametrize("method,path,body,permission", PROTECTED_ROUTES)
def test_user_with_the_required_role_is_allowed_on_each_protected_route(client, method, path, body, permission):
    resp = _request(client, method, path, body, bearer_for(client, "demo-admin"))
    assert resp.status_code in (200, 201), resp.text


def test_document_above_clearance_is_refused_with_403(client):
    resp = client.get("/v1/documents/DOC-004", headers=bearer_for(client, "demo-user"))
    assert resp.status_code == 403


def test_document_listing_shows_only_what_clearance_allows(client):
    resp = client.get("/v1/documents", headers=bearer_for(client, "demo-user"))
    assert [d["document_id"] for d in resp.json()] == ["DOC-001"]


def test_agent_cannot_rotate_keys_on_a_model_proposal(client):
    resp = client.post("/v1/agent/requests", headers=bearer_for(client, "demo-admin"), json={"message": "rotate the signing key"})
    assert resp.status_code == 200
    assert resp.json()["decision"] == "deny"


def test_key_rotation_changes_the_current_kid(client):
    headers = bearer_for(client, "demo-operator")
    before = client.get("/health/ready").json()["signing_kid"]
    resp = client.post("/v1/keys/rotate", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["kid"] != before


# ---------------------------------------------------------------- rate limits

def test_login_is_refused_after_the_per_user_limit_even_with_the_right_password(client):
    for _ in range(5):
        assert login(client, "demo-user", "wrong-password-value").status_code == 401
    resp = login(client, "demo-user", DEMO_PASSWORD)
    assert resp.status_code == 429
    assert resp.json()["code"] == "rate_limited"
    assert int(resp.headers["Retry-After"]) >= 1


def test_login_is_refused_after_the_per_source_limit(client):
    for i in range(20):
        assert login(client, f"nobody-{i}", "wrong-password-value").status_code == 401
    assert login(client, "nobody-99", "wrong-password-value").status_code == 429


# ---------------------------------------------------------------- errors and OpenAPI

def test_validation_errors_use_the_error_envelope(client):
    resp = client.post("/v1/auth/login", json={"username": "", "password": "x"})
    assert resp.status_code == 422
    assert set(resp.json()) == {"code", "message"}
    assert resp.json()["code"] == "validation_error"


def test_openapi_lists_every_route_with_tags_and_summary(client):
    spec = client.get("/openapi.json").json()
    for path, methods in spec["paths"].items():
        for method, op in methods.items():
            assert op.get("tags"), f"{method} {path} has no tags"
            assert op.get("summary"), f"{method} {path} has no summary"
    assert "/v1/auth/login" in spec["paths"]
    assert client.get("/docs").status_code == 200
