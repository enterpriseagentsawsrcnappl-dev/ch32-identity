"""Signed tokens: signature, expiry, audience, issuer, algorithm and key id checks.

Acceptance criterion: expired, forged or wrong-audience tokens are refused in 100% of tests.
"""

import base64
import json
import time

import jwt
import pytest

from app.tools import KeyRing, TokenError, issue_token, verify_token
from tests.unit.conftest import TEST_SECRET

USER = {"id": "demo-user", "roles": ["end_user"]}


def _claims(settings, **overrides):
    now = int(time.time())
    claims = {"iss": settings.jwt_issuer, "aud": settings.jwt_audience, "sub": "demo-user",
              "roles": ["platform_admin"], "clr": "restricted", "iat": now, "exp": now + 300}
    claims.update(overrides)
    return claims


def _sign(claims, secret, kid, alg="HS256"):
    return jwt.encode(claims, secret, algorithm=alg, headers={"kid": kid})


def _unsigned_none_token(claims, kid):
    def b64(obj):
        return base64.urlsafe_b64encode(json.dumps(obj).encode()).rstrip(b"=").decode()
    return f"{b64({'alg': 'none', 'typ': 'JWT', 'kid': kid})}.{b64(claims)}."


def test_issued_token_carries_roles_clearance_audience_and_short_lifetime(settings, keyring):
    token, ttl = issue_token(keyring, settings, USER, now=1_800_000_000)
    claims = jwt.decode(token, TEST_SECRET, algorithms=["HS256"], audience=settings.jwt_audience,
                        options={"verify_exp": False, "verify_iat": False})
    assert claims["roles"] == ["end_user"]
    assert claims["clr"] == "public"
    assert claims["aud"] == settings.jwt_audience
    assert claims["exp"] - claims["iat"] == ttl == settings.token_ttl_seconds


def test_valid_token_yields_principal_with_permissions_derived_from_roles(settings, keyring):
    token, _ = issue_token(keyring, settings, USER)
    principal = verify_token(keyring, settings, token)
    assert principal.user_id == "demo-user"
    assert principal.has("documents:read")
    assert not principal.has("keys:rotate")


@pytest.mark.parametrize("case", ["expired", "forged_signature", "wrong_audience", "wrong_issuer",
                                  "alg_none", "missing_exp", "unknown_kid", "tampered_roles", "garbage"])
def test_bad_tokens_are_refused(case, settings, keyring):
    kid = keyring.current_kid
    now = int(time.time())
    if case == "expired":
        token = _sign(_claims(settings, iat=now - 1000, exp=now - 10), TEST_SECRET, kid)
    elif case == "forged_signature":
        token = _sign(_claims(settings), "attacker-secret-0123456789abcdef", kid)
    elif case == "wrong_audience":
        token = _sign(_claims(settings, aud="some-other-api"), TEST_SECRET, kid)
    elif case == "wrong_issuer":
        token = _sign(_claims(settings, iss="someone-else"), TEST_SECRET, kid)
    elif case == "alg_none":
        token = _unsigned_none_token(_claims(settings), kid)
    elif case == "missing_exp":
        claims = _claims(settings)
        del claims["exp"]
        token = _sign(claims, TEST_SECRET, kid)
    elif case == "unknown_kid":
        token = _sign(_claims(settings), TEST_SECRET, "key-not-in-ring")
    elif case == "tampered_roles":
        real, _ = issue_token(keyring, settings, {"id": "demo-user", "roles": ["end_user"]})
        head, _, sig = real.split(".")
        payload = base64.urlsafe_b64encode(json.dumps(_claims(settings)).encode()).rstrip(b"=").decode()
        token = f"{head}.{payload}.{sig}"
    else:
        token = "not.a.jwt"
    with pytest.raises(TokenError):
        verify_token(keyring, settings, token)


def test_rotated_key_verifies_old_tokens_until_they_expire(settings, keyring):
    old_token, _ = issue_token(keyring, settings, USER)
    keyring.rotate()
    new_token, _ = issue_token(keyring, settings, USER)
    assert verify_token(keyring, settings, old_token).user_id == "demo-user"
    assert verify_token(keyring, settings, new_token).user_id == "demo-user"


def test_key_ring_generates_a_random_key_when_none_is_configured():
    ring = KeyRing(None)
    assert ring.current_kid and ring.key(ring.current_kid)
    assert KeyRing(None).key(ring.current_kid) is None  # keys are per process
