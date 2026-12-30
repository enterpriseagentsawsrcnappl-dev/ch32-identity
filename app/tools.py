"""Identity tools: password hashing, signed tokens, RBAC, rate limiting, users and documents.

Every security decision lives here, and the REST routes and the MCP tools both call these
functions. Deny by default: an unknown role grants nothing, an unknown key id is refused,
and a token that fails any check raises TokenError.

Local stand-ins for AWS services:
- KeyRing holds HS256 signing keys in process memory. In AWS the keys come from AWS KMS
  and AWS Secrets Manager (not exercised here).
- CounterBackend has an in-memory implementation (tests, compose) and a DynamoDB one
  (not exercised here).
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import os
import secrets
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Protocol

import jwt

from app.config import Settings
from app.store import Store

log = logging.getLogger("identity.tools")

# ---------------------------------------------------------------- RBAC tables

ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    "platform_admin": frozenset({
        "users:read", "users:manage", "roles:read", "keys:rotate",
        "documents:read", "actions:invoke",
    }),
    "security_reviewer": frozenset({
        "users:read", "roles:read", "documents:read", "actions:invoke",
    }),
    "platform_operator": frozenset({"users:read", "keys:rotate", "documents:read"}),
    "agent_runner": frozenset({"documents:read", "actions:invoke"}),
    "end_user": frozenset({"documents:read"}),
}

# Highest data classification each role may read (clearance).
ROLE_CLEARANCE: dict[str, str] = {
    "platform_admin": "restricted",
    "security_reviewer": "confidential",
    "platform_operator": "internal",
    "agent_runner": "internal",
    "end_user": "public",
}

CLEARANCE_RANK = {"public": 0, "internal": 1, "confidential": 2, "restricted": 3}

MIN_PASSWORD_LENGTH = 12
MAX_PASSWORD_LENGTH = 128
_HASH_SCHEME = "pbkdf2_sha256"
_SALT_BYTES = 16
_DUMMY_HASH_PASSWORD = "not-a-real-user-password"


class IdentityError(Exception):
    """Domain error with a stable code. Routes map codes to HTTP status."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


class PermissionDenied(IdentityError):
    def __init__(self, permission: str) -> None:
        super().__init__("forbidden", f"missing permission {permission}")


class AccessDenied(IdentityError):
    def __init__(self) -> None:
        super().__init__("forbidden", "clearance is too low for this document")


class TokenError(IdentityError):
    def __init__(self, message: str = "token is invalid or expired") -> None:
        super().__init__("invalid_token", message)


def permissions_for(roles: tuple[str, ...] | list[str]) -> frozenset[str]:
    out: set[str] = set()
    for role in roles:
        out |= ROLE_PERMISSIONS.get(role, frozenset())
    return frozenset(out)


def clearance_for(roles: tuple[str, ...] | list[str]) -> str:
    """Clearance is the highest level granted by any role. Unknown roles grant public only."""
    best = max((CLEARANCE_RANK[ROLE_CLEARANCE[r]] for r in roles if r in ROLE_CLEARANCE), default=0)
    return next(name for name, rank in CLEARANCE_RANK.items() if rank == best)


# ---------------------------------------------------------------- passwords

def hash_password(password: str, iterations: int, salt: bytes | None = None) -> str:
    """PBKDF2-HMAC-SHA256 with a unique random salt. Format: scheme$iterations$salt$digest."""
    salt = salt or os.urandom(_SALT_BYTES)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, iterations)
    return f"{_HASH_SCHEME}${iterations}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, iterations, salt_hex, digest_hex = stored.split("$")
        if scheme != _HASH_SCHEME:
            return False
        candidate = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), int(iterations))
    except ValueError:
        return False
    return hmac.compare_digest(candidate.hex(), digest_hex)


def check_password_policy(password: str) -> None:
    if not MIN_PASSWORD_LENGTH <= len(password) <= MAX_PASSWORD_LENGTH:
        raise IdentityError(
            "weak_password",
            f"password must be {MIN_PASSWORD_LENGTH} to {MAX_PASSWORD_LENGTH} characters",
        )


# ---------------------------------------------------------------- tokens

class KeyRing:
    """HS256 signing keys by key id. Rotation adds a key; older keys verify until their tokens expire."""

    def __init__(self, initial_secret: str | None = None) -> None:
        self._keys: dict[str, bytes] = {}
        self._current = ""
        if initial_secret is None:
            log.warning("no IDENTITY_JWT_SECRET set; generated a process-local signing key")
        self.rotate(initial_secret)

    @property
    def current_kid(self) -> str:
        return self._current

    def rotate(self, secret: str | None = None) -> str:
        kid = f"key-{len(self._keys) + 1}-{secrets.token_hex(3)}"
        self._keys[kid] = (secret or secrets.token_urlsafe(48)).encode()
        self._current = kid
        return kid

    def key(self, kid: str) -> bytes | None:
        return self._keys.get(kid)


@dataclass(frozen=True)
class Principal:
    user_id: str
    roles: tuple[str, ...]
    clearance: str
    permissions: frozenset[str]

    def has(self, permission: str) -> bool:
        return permission in self.permissions


def issue_token(keyring: KeyRing, settings: Settings, user: dict[str, Any], now: int | None = None) -> tuple[str, int]:
    issued = int(time.time()) if now is None else now
    roles = list(user["roles"])
    claims: dict[str, Any] = {
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "sub": user["id"],
        "roles": roles,
        "clr": clearance_for(roles),
        "iat": issued,
        "exp": issued + settings.token_ttl_seconds,
    }
    token = jwt.encode(claims, _current_key(keyring), algorithm="HS256", headers={"kid": keyring.current_kid})
    return token, settings.token_ttl_seconds


def _current_key(keyring: KeyRing) -> bytes:
    key = keyring.key(keyring.current_kid)
    assert key is not None  # a KeyRing always holds its current key
    return key


def verify_token(keyring: KeyRing, settings: Settings, token: str) -> Principal:
    """Refuse the token unless signature, algorithm, key id, expiry, issuer and audience all pass."""
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise TokenError("token is malformed") from exc
    if header.get("alg") != "HS256":
        raise TokenError("unsupported token algorithm")
    key = keyring.key(str(header.get("kid", "")))
    if key is None:
        raise TokenError("unknown signing key")
    try:
        claims = jwt.decode(
            token,
            key,
            algorithms=["HS256"],
            audience=settings.jwt_audience,
            issuer=settings.jwt_issuer,
            options={"require": ["exp", "iat", "sub", "iss", "aud"]},
        )
    except jwt.PyJWTError as exc:
        raise TokenError() from exc
    roles = tuple(str(r) for r in claims.get("roles", []))
    # Permissions and clearance are re-derived from roles on every request, so a role
    # change takes effect at the next call rather than at token expiry.
    return Principal(
        user_id=str(claims["sub"]),
        roles=roles,
        clearance=clearance_for(roles),
        permissions=permissions_for(roles),
    )


def authorize(principal: Principal, permission: str) -> None:
    if not principal.has(permission):
        raise PermissionDenied(permission)


# ---------------------------------------------------------------- rate limiting

class CounterBackend(Protocol):
    def incr(self, key: str, window: int, ttl_seconds: int) -> int: ...


class MemoryCounter:
    def __init__(self) -> None:
        self._counts: dict[tuple[str, int], int] = {}

    def incr(self, key: str, window: int, ttl_seconds: int) -> int:
        self._counts = {k: v for k, v in self._counts.items() if k[1] >= window}
        self._counts[(key, window)] = self._counts.get((key, window), 0) + 1
        return self._counts[(key, window)]


class DynamoCounter:
    """Atomic counters in DynamoDB with a TTL attribute. Needs AWS credentials; not exercised offline."""

    def __init__(self, table_name: str, region: str) -> None:
        import boto3

        self._client = boto3.client("dynamodb", region_name=region)
        self._table = table_name

    def incr(self, key: str, window: int, ttl_seconds: int) -> int:
        resp = self._client.update_item(
            TableName=self._table,
            Key={"pk": {"S": f"{key}#{window}"}},
            UpdateExpression="ADD #c :one SET #ttl = :exp",
            ExpressionAttributeNames={"#c": "count", "#ttl": "expires_at"},
            ExpressionAttributeValues={":one": {"N": "1"}, ":exp": {"N": str(int(time.time()) + ttl_seconds)}},
            ReturnValues="UPDATED_NEW",
        )
        return int(resp["Attributes"]["count"]["N"])


class RateLimiter:
    """Fixed window per scope key. Returns (allowed, retry_after_seconds)."""

    def __init__(self, counter: CounterBackend, window_seconds: int, clock: Callable[[], float] = time.time) -> None:
        self._counter = counter
        self._window = window_seconds
        self._clock = clock

    def hit(self, scope: str, limit: int) -> tuple[bool, int]:
        now = self._clock()
        window = int(now // self._window)
        count = self._counter.incr(scope, window, self._window * 2)
        if count <= limit:
            return True, 0
        return False, max(1, int((window + 1) * self._window - now))


# ---------------------------------------------------------------- users

def public_user(record: dict[str, Any]) -> dict[str, Any]:
    """The only shape a user leaves the service in. The password hash is never included."""
    return {
        "user_id": record["id"],
        "username": record["username"],
        "display_name": record["display_name"],
        "roles": list(record["roles"]),
        "clearance": clearance_for(record["roles"]),
    }


def create_user(store: Store, settings: Settings, *, username: str, display_name: str,
                password: str, roles: list[str]) -> dict[str, Any]:
    username = username.strip().lower()
    unknown = [r for r in roles if r not in ROLE_PERMISSIONS]
    if unknown:
        raise IdentityError("invalid_role", f"unknown role: {unknown[0]}")
    check_password_policy(password)
    if store.get("user", username) is not None:
        raise IdentityError("conflict", "username already exists")
    record = store.put("user", {
        "id": username,
        "username": username,
        "display_name": display_name,
        "roles": sorted(set(roles)),
        "password_hash": hash_password(password, settings.pbkdf2_iterations),
    })
    return public_user(record)


def authenticate(store: Store, settings: Settings, username: str, password: str) -> dict[str, Any] | None:
    """Return the stored user record when the password matches, else None.

    An unknown user still runs one PBKDF2 verification, so response time does not reveal
    which usernames exist.
    """
    record = store.get("user", username.strip().lower())
    stored = record["password_hash"] if record else hash_password(_DUMMY_HASH_PASSWORD, settings.pbkdf2_iterations)
    matched = verify_password(password, stored)
    return record if (record is not None and matched) else None


def list_users(store: Store) -> list[dict[str, Any]]:
    return [public_user(r) for r in store.list("user")]


# ---------------------------------------------------------------- documents

def _document_view(doc: dict[str, Any]) -> dict[str, Any]:
    return {"document_id": doc["id"], "title": doc["title"], "classification": doc["classification"],
            "summary": doc["summary"]}


def list_documents(store: Store, principal: Principal) -> list[dict[str, Any]]:
    """Only documents at or below the principal's clearance. Filtered in the tool, never in the prompt."""
    ceiling = CLEARANCE_RANK[principal.clearance]
    return [_document_view(d) for d in store.list("document")
            if CLEARANCE_RANK[d["classification"]] <= ceiling]


def search_documents(store: Store, principal: Principal, query: str, limit: int = 5) -> list[dict[str, Any]]:
    words = {w for w in query.lower().split() if len(w) > 2}
    scored = []
    for doc in list_documents(store, principal):
        haystack = f"{doc['title']} {doc['summary']}".lower()
        score = sum(word in haystack for word in words)
        if score:
            scored.append((score, doc))
    scored.sort(key=lambda s: (-s[0], s[1]["document_id"]))
    return [doc for _, doc in scored[:limit]]


def get_document(store: Store, principal: Principal, document_id: str) -> dict[str, Any] | None:
    doc = store.get("document", document_id)
    if doc is None:
        return None
    if CLEARANCE_RANK[doc["classification"]] > CLEARANCE_RANK[principal.clearance]:
        raise AccessDenied()
    return _document_view(doc)


def list_roles() -> list[dict[str, Any]]:
    return [{"role": role, "clearance": ROLE_CLEARANCE[role], "permissions": sorted(perms)}
            for role, perms in sorted(ROLE_PERMISSIONS.items())]
