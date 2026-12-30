"""Model adapter for the delegated agent. The agent only needs `choose_tool`, so tests run offline.

OfflineModel is deterministic (keyword rules). It proposes a tool name from the message and
never supplies an identity, a role or a permission: those come from the verified token.
No Bedrock adapter is included because this chapter's PRD names no model service.
"""

from __future__ import annotations

from typing import Protocol


class ToolChooser(Protocol):
    name: str

    def choose_tool(self, message: str) -> str | None: ...


class OfflineModel:
    name = "offline-rules-v1"
    _keywords: dict[str, tuple[str, ...]] = {
        "keys.rotate": ("rotate", "new signing key", "rotate key"),
        "users.list": ("users", "accounts", "who has"),
        "documents.search": ("document", "policy", "release", "runbook", "pricing"),
    }

    def choose_tool(self, message: str) -> str | None:
        text = message.lower()
        for tool, words in self._keywords.items():
            if any(word in text for word in words):
                return tool
        return None
