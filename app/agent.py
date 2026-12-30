"""Delegated agent: acts with the permissions of the verified principal, never more.

Plain function-calling loop (no workflow or approval gate in this PRD, so no LangGraph).
Decision paths:
  no_action  the model proposed no tool
  deny       the tool is a write (only an explicit API call may write), or the principal
             lacks the tool's permission
  allow      the tool ran, with results filtered by the principal's clearance

The principal comes from the bearer token verified by the caller. Nothing the model writes
can change the identity, roles or clearance used for the call.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from app.llm import ToolChooser
from app.store import Store
from app.tools import Principal, list_users, search_documents


@dataclass(frozen=True)
class ToolSpec:
    permission: str
    write: bool


TOOLS: dict[str, ToolSpec] = {
    "documents.search": ToolSpec(permission="documents:read", write=False),
    "users.list": ToolSpec(permission="users:read", write=False),
    "keys.rotate": ToolSpec(permission="keys:rotate", write=True),
}


@dataclass
class AgentReply:
    decision: str
    tool: str | None
    reason: str
    result: list[dict[str, Any]] = field(default_factory=list)
    trace: list[str] = field(default_factory=list)


class DelegatedAgent:
    def __init__(self, store: Store, model: ToolChooser) -> None:
        self._store = store
        self._model = model

    def run(self, principal: Principal, message: str) -> AgentReply:
        trace = ["request received", f"model {self._model.name} proposed a tool"]
        tool = self._model.choose_tool(message)
        if tool is None:
            trace.append("no tool matched")
            return AgentReply("no_action", None, "no permitted tool matched the request", trace=trace)

        spec = TOOLS.get(tool)
        if spec is None:  # deny by default: a tool outside the registry never runs
            trace.append("tool not in registry")
            return AgentReply("deny", tool, "unknown tool", trace=trace)
        if spec.write:
            trace.append("write tool proposed by model; refused")
            return AgentReply("deny", tool, "write actions need an explicit API call, not model output", trace=trace)
        if not principal.has(spec.permission):
            trace.append(f"principal lacks {spec.permission}")
            return AgentReply("deny", tool, f"missing permission {spec.permission}", trace=trace)

        trace.append("permission checked; tool executed with clearance filter")
        result = self._execute(tool, principal, message)
        return AgentReply("allow", tool, "permission and clearance checked", result=result, trace=trace)

    def _execute(self, tool: str, principal: Principal, message: str) -> list[dict[str, Any]]:
        if tool == "documents.search":
            return search_documents(self._store, principal, message)
        if tool == "users.list":
            return list_users(self._store)
        return []
