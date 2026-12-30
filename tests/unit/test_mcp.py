"""MCP server: the tool list and one call per tool, through the same functions the REST routes use."""

import asyncio

from app.mcp_server import bind_context, mcp
from tests.unit.conftest import DEMO_PASSWORD, login


def _bind(client):
    state = client.app.state.identity
    bind_context(state.store, state.keyring, state.settings)
    return state


def _token(client, username):
    return login(client, username, DEMO_PASSWORD).json()["access_token"]


def test_mcp_exposes_the_identity_tools(client):
    _bind(client)
    names = {t.name for t in asyncio.run(mcp.list_tools())}
    assert names == {"auth.verify_token", "documents.search", "roles.list"}


def test_verify_token_tool_returns_the_principal_without_hashes(client):
    _bind(client)
    from app.mcp_server import verify_token
    result = verify_token(_token(client, "demo-reviewer"))
    assert result["valid"] is True
    assert result["clearance"] == "confidential"
    assert "pbkdf2" not in str(result)


def test_documents_search_tool_refuses_a_bad_token_with_an_empty_list(client):
    _bind(client)
    from app.mcp_server import documents_search
    assert documents_search("not-a-token", "release") == []


def test_roles_list_tool_refuses_a_user_without_roles_read(client):
    import pytest
    from app.mcp_server import roles_list
    from app.tools import PermissionDenied
    _bind(client)
    with pytest.raises(PermissionDenied):
        roles_list(_token(client, "demo-user"))
