"""HTTP API for agent identity. Swagger UI is served at /docs, OpenAPI at /openapi.json.

Every route except the health probes needs a bearer token. The route's permission is
checked after the token is verified, and deny is the default. Password hashes never
leave this module.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Annotated, Any, Callable

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.agent import DelegatedAgent
from app.config import Settings, get_settings
from app.llm import OfflineModel
from app.seed import seed
from app.store import Store, build_store
from app.tools import (
    CounterBackend,
    DynamoCounter,
    IdentityError,
    KeyRing,
    MemoryCounter,
    Principal,
    RateLimiter,
    TokenError,
    authenticate,
    authorize,
    clearance_for,
    create_user,
    get_document,
    issue_token,
    list_documents,
    list_roles,
    list_users,
    verify_token,
)

log = logging.getLogger("identity.api")

ERROR_STATUS = {
    "unauthenticated": 401,
    "invalid_token": 401,
    "invalid_credentials": 401,
    "forbidden": 403,
    "not_found": 404,
    "conflict": 409,
    "weak_password": 422,
    "invalid_role": 422,
    "rate_limited": 429,
}


class RateLimited(IdentityError):
    def __init__(self, retry_after: int) -> None:
        super().__init__("rate_limited", "too many login attempts; try again later")
        self.retry_after = retry_after


# ---------------------------------------------------------------- request and response models

class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=64, description="Account username.", examples=["demo-user"])
    password: str = Field(min_length=1, max_length=256, description="Account password. Never stored or logged.")


class TokenOut(BaseModel):
    access_token: str = Field(description="Short-lived HS256 JWT. Send as `Authorization: Bearer <token>`.")
    token_type: str = "bearer"
    expires_in: int = Field(description="Seconds until the token expires.")
    roles: list[str]
    clearance: str


class MeOut(BaseModel):
    user_id: str
    roles: list[str]
    clearance: str
    permissions: list[str]


class RoleOut(BaseModel):
    role: str
    clearance: str
    permissions: list[str]


class UserIn(BaseModel):
    username: str = Field(min_length=3, max_length=64, pattern=r"^[A-Za-z0-9._-]+$", examples=["demo-new-user"])
    display_name: str = Field(min_length=1, max_length=120, examples=["Demo New User"])
    password: str = Field(min_length=1, max_length=256, description="At least 12 characters.")
    roles: list[str] = Field(min_length=1, max_length=5, examples=[["end_user"]])


class UserOut(BaseModel):
    user_id: str
    username: str
    display_name: str
    roles: list[str]
    clearance: str


class DocumentOut(BaseModel):
    document_id: str
    title: str
    classification: str
    summary: str


class AgentRequestIn(BaseModel):
    message: str = Field(min_length=1, max_length=1000, examples=["Find the public release notes"])


class AgentReplyOut(BaseModel):
    decision: str = Field(description="allow, deny or no_action")
    tool: str | None
    reason: str
    result: list[DocumentOut | UserOut]
    trace: list[str] = Field(description="Ordered steps the agent took. No tokens and no secrets.")


class KeyRotateOut(BaseModel):
    kid: str = Field(description="Key id of the new current signing key.")


class ErrorOut(BaseModel):
    code: str
    message: str


# ---------------------------------------------------------------- application state and dependencies

@dataclass
class IdentityState:
    store: Store
    keyring: KeyRing
    settings: Settings
    limiter: RateLimiter
    agent: DelegatedAgent


def _counter(settings: Settings) -> CounterBackend:
    if settings.rate_limit_backend == "dynamodb":
        return DynamoCounter(settings.dynamodb_table, settings.aws_region)
    return MemoryCounter()


def build_state(settings: Settings) -> IdentityState:
    secret = settings.jwt_secret.get_secret_value() if settings.jwt_secret else None
    store = build_store(settings.database_url)
    seed(store, settings)
    return IdentityState(
        store=store,
        keyring=KeyRing(secret),
        settings=settings,
        limiter=RateLimiter(_counter(settings), settings.rate_window_seconds),
        agent=DelegatedAgent(store, OfflineModel()),
    )


def _state(request: Request) -> IdentityState:
    return request.app.state.identity


def current_principal(request: Request) -> Principal:
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer ") or not header[7:].strip():
        raise IdentityError("unauthenticated", "bearer token required")
    state = _state(request)
    return verify_token(state.keyring, state.settings, header[7:].strip())


def require(permission: str) -> Callable[..., Principal]:
    def dependency(principal: Annotated[Principal, Depends(current_principal)]) -> Principal:
        authorize(principal, permission)
        return principal

    return dependency


Authed = Annotated[Principal, Depends(current_principal)]


# ---------------------------------------------------------------- app factory

def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    app = FastAPI(
        title="Agent Identity and Delegated Authorization (ch32)",
        version="0.1.0",
        description="Password login with PBKDF2, short-lived signed tokens with roles and clearance, "
                    "role and clearance checks on every route, and per-user and per-source login rate limits.",
    )
    app.state.identity = build_state(settings)

    @app.exception_handler(IdentityError)
    async def identity_error(request: Request, exc: IdentityError) -> JSONResponse:
        headers = {"Retry-After": str(exc.retry_after)} if isinstance(exc, RateLimited) else None
        status = ERROR_STATUS.get(exc.code, 400)
        return JSONResponse(status_code=status, content={"code": exc.code, "message": exc.message}, headers=headers)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        first = exc.errors()[0]
        location = ".".join(str(p) for p in first.get("loc", []) if p != "body")
        return JSONResponse(status_code=422, content={"code": "validation_error", "message": f"{location or 'request'}: {first.get('msg')}"})

    @app.get("/health/live", tags=["health"], summary="Liveness probe")
    def live() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/health/ready", tags=["health"], summary="Readiness probe")
    def ready(request: Request) -> dict[str, Any]:
        state = _state(request)
        return {"status": "ok", "store": "postgres" if state.settings.database_url else "memory",
                "rate_limit_backend": state.settings.rate_limit_backend, "signing_kid": state.keyring.current_kid}

    @app.post("/v1/auth/login", response_model=TokenOut, tags=["auth"], summary="Log in and receive a short-lived token",
              responses={401: {"model": ErrorOut}, 429: {"model": ErrorOut, "description": "Rate limit exceeded; see Retry-After."}})
    def login(body: LoginIn, request: Request) -> TokenOut:
        state = _state(request)
        source = request.client.host if request.client else "unknown"
        user_ok, user_retry = state.limiter.hit(f"login:user:{body.username.strip().lower()}", state.settings.login_limit_per_user)
        source_ok, source_retry = state.limiter.hit(f"login:source:{source}", state.settings.login_limit_per_source)
        if not (user_ok and source_ok):
            log.warning("login rate limited")
            raise RateLimited(max(user_retry, source_retry))
        record = authenticate(state.store, state.settings, body.username, body.password)
        if record is None:
            log.info("login refused")
            raise IdentityError("invalid_credentials", "username or password is incorrect")
        token, ttl = issue_token(state.keyring, state.settings, record)
        roles = list(record["roles"])
        log.info("login succeeded")
        return TokenOut(access_token=token, expires_in=ttl, roles=roles, clearance=clearance_for(roles))

    @app.get("/v1/auth/me", response_model=MeOut, tags=["auth"], summary="Describe the verified token",
             responses={401: {"model": ErrorOut}})
    def me(principal: Authed) -> MeOut:
        return MeOut(user_id=principal.user_id, roles=list(principal.roles), clearance=principal.clearance,
                     permissions=sorted(principal.permissions))

    @app.get("/v1/roles", response_model=list[RoleOut], tags=["rbac"], summary="Role, clearance and permission table",
             responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}})
    def roles(_: Annotated[Principal, Depends(require("roles:read"))]) -> list[RoleOut]:
        return [RoleOut(**r) for r in list_roles()]

    @app.get("/v1/users", response_model=list[UserOut], tags=["users"], summary="List users without password hashes",
             responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}})
    def users(request: Request, _: Annotated[Principal, Depends(require("users:read"))]) -> list[UserOut]:
        return [UserOut(**u) for u in list_users(_state(request).store)]

    @app.post("/v1/users", response_model=UserOut, status_code=201, tags=["users"],
              summary="Create a user with a PBKDF2-hashed password",
              responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}, 409: {"model": ErrorOut}, 422: {"model": ErrorOut}})
    def create(body: UserIn, request: Request, _: Annotated[Principal, Depends(require("users:manage"))]) -> UserOut:
        state = _state(request)
        user = create_user(state.store, state.settings, username=body.username, display_name=body.display_name,
                           password=body.password, roles=body.roles)
        return UserOut(**user)

    @app.get("/v1/documents", response_model=list[DocumentOut], tags=["documents"],
             summary="List documents at or below the caller's clearance",
             responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}})
    def documents(request: Request, principal: Annotated[Principal, Depends(require("documents:read"))]) -> list[DocumentOut]:
        return [DocumentOut(**d) for d in list_documents(_state(request).store, principal)]

    @app.get("/v1/documents/{document_id}", response_model=DocumentOut, tags=["documents"],
             summary="Read one document if the caller's clearance allows it",
             responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}, 404: {"model": ErrorOut}})
    def document(document_id: str, request: Request,
                 principal: Annotated[Principal, Depends(require("documents:read"))]) -> DocumentOut:
        found = get_document(_state(request).store, principal, document_id)
        if found is None:
            raise IdentityError("not_found", "document not found")
        return DocumentOut(**found)

    @app.post("/v1/agent/requests", response_model=AgentReplyOut, tags=["agent"],
              summary="Ask the delegated agent to act within the caller's permissions",
              responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}})
    def agent_request(body: AgentRequestIn, request: Request,
                      principal: Annotated[Principal, Depends(require("actions:invoke"))]) -> AgentReplyOut:
        reply = _state(request).agent.run(principal, body.message)
        return AgentReplyOut(decision=reply.decision, tool=reply.tool, reason=reply.reason,
                             result=[_result_item(r) for r in reply.result], trace=reply.trace)

    @app.post("/v1/keys/rotate", response_model=KeyRotateOut, tags=["keys"],
              summary="Rotate the signing key; older tokens verify until they expire",
              responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}})
    def rotate_keys(request: Request, _: Annotated[Principal, Depends(require("keys:rotate"))]) -> KeyRotateOut:
        kid = _state(request).keyring.rotate()
        log.info("signing key rotated")
        return KeyRotateOut(kid=kid)

    return app


def _result_item(item: dict[str, Any]) -> DocumentOut | UserOut:
    return DocumentOut(**item) if "document_id" in item else UserOut(**item)


app = create_app()
