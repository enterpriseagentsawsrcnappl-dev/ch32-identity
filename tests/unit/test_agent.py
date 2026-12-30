"""Delegated agent decision paths: allow, deny (permission), deny (write from model text), no_action."""

from app.agent import DelegatedAgent
from app.llm import OfflineModel
from app.tools import Principal, clearance_for, permissions_for


def _principal(*roles):
    return Principal(user_id="u", roles=tuple(roles), clearance=clearance_for(list(roles)),
                     permissions=permissions_for(list(roles)))


def _agent(store):
    return DelegatedAgent(store, OfflineModel())


def test_allowed_read_runs_with_the_clearance_filter(store):
    reply = _agent(store).run(_principal("end_user"), "find the public release notes")
    assert reply.decision == "allow"
    assert reply.tool == "documents.search"
    assert {d["classification"] for d in reply.result} <= {"public"}


def test_principal_without_the_tool_permission_is_denied(store):
    reply = _agent(store).run(_principal("end_user"), "list the users in the directory")
    assert reply.decision == "deny"
    assert reply.tool == "users.list"
    assert reply.result == []


def test_write_tool_proposed_by_the_model_is_refused_even_for_admins(store):
    reply = _agent(store).run(_principal("platform_admin"), "rotate the signing key now")
    assert reply.decision == "deny"
    assert "explicit API call" in reply.reason


def test_message_that_matches_no_tool_is_no_action(store):
    reply = _agent(store).run(_principal("platform_admin"), "good morning")
    assert reply.decision == "no_action"
    assert reply.tool is None


def test_unknown_tool_from_the_model_is_denied_by_default(store):
    class Rogue:
        name = "rogue"

        def choose_tool(self, message):
            return "payroll.export"

    reply = DelegatedAgent(store, Rogue()).run(_principal("platform_admin"), "anything")
    assert reply.decision == "deny"
    assert reply.reason == "unknown tool"


def test_trace_lists_steps_without_tokens_or_hashes(store):
    reply = _agent(store).run(_principal("end_user"), "find the public release notes")
    assert reply.trace and all("pbkdf2" not in step and "Bearer" not in step for step in reply.trace)
