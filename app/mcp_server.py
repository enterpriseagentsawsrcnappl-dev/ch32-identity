"""MCP server exposing the identity tools (Model Context Protocol, official Python SDK / FastMCP).

Run over stdio for an MCP client:  python -m app.mcp_server
Each tool takes the caller's bearer token as an argument and verifies it with the same
functions the REST routes use. Tokens are never logged or echoed in results.
"""

from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP

from app import tools
from app.config import Settings, get_settings
from app.store import Store, build_store
from app.tools import IdentityError, KeyRing

mcp = FastMCP("identity")
_ctx: dict[str, Any] = {}


def bind_context(store: Store, keyring: KeyRing, settings: Settings) -> None:
    _ctx.update(store=store, keyring=keyring, settings=settings)


def _bound() -> dict[str, Any]:
    if not _ctx:
        settings = get_settings()
        bind_context(build_store(settings.database_url), KeyRing(settings.jwt_secret.get_secret_value() if settings.jwt_secret else None), settings)
    return _ctx


def _principal(token: str) -> tools.Principal:
    ctx = _bound()
    return tools.verify_token(ctx["keyring"], ctx["settings"], token)


@mcp.tool(name="auth.verify_token")
def verify_token(token: str) -> dict[str, Any]:
    """Verify a bearer token and return the principal's user id, roles, clearance and permissions."""
    try:
        principal = _principal(token)
    except IdentityError as exc:
        return {"valid": False, "code": exc.code, "message": exc.message}
    return {"valid": True, "user_id": principal.user_id, "roles": list(principal.roles),
            "clearance": principal.clearance, "permissions": sorted(principal.permissions)}


@mcp.tool(name="documents.search")
def documents_search(token: str, query: str) -> list[dict[str, Any]]:
    """Search documents the token's clearance allows. Returns an empty list when the token is refused."""
    try:
        principal = _principal(token)
        tools.authorize(principal, "documents:read")
    except IdentityError:
        return []
    return tools.search_documents(_bound()["store"], principal, query)


@mcp.tool(name="roles.list")
def roles_list(token: str) -> list[dict[str, Any]]:
    """Role, clearance and permissions table. Requires the roles:read permission."""
    principal = _principal(token)
    tools.authorize(principal, "roles:read")
    return tools.list_roles()


if __name__ == "__main__":
    mcp.run()
