"""Synthetic demo data only. Every name, address and document here is invented.

Demo passwords come from IDENTITY_DEMO_PASSWORD. When it is unset, each demo user gets a
random password that nobody can read back, so demo logins need the variable set.
"""

from __future__ import annotations

import secrets

from app.config import Settings
from app.store import Store
from app.tools import create_user

DEMO_USERS: list[tuple[str, str, list[str]]] = [
    ("demo-admin", "Demo Administrator", ["platform_admin"]),
    ("demo-reviewer", "Demo Security Reviewer", ["security_reviewer"]),
    ("demo-operator", "Demo Platform Operator", ["platform_operator"]),
    ("demo-agent", "Demo Agent Runner", ["agent_runner"]),
    ("demo-user", "Demo End User", ["end_user"]),
]

DEMO_DOCUMENTS: list[dict[str, str]] = [
    {"id": "DOC-001", "title": "Public release notes", "classification": "public",
     "summary": "Invented release notes for the demo catalogue."},
    {"id": "DOC-002", "title": "Internal onboarding runbook", "classification": "internal",
     "summary": "Invented steps for onboarding a demo team member."},
    {"id": "DOC-003", "title": "Confidential pricing model", "classification": "confidential",
     "summary": "Invented pricing tiers for a fictional product."},
    {"id": "DOC-004", "title": "Restricted key ceremony record", "classification": "restricted",
     "summary": "Invented record of a fictional signing key ceremony."},
]


def seed(store: Store, settings: Settings) -> None:
    """Create demo users and documents that do not exist yet. Idempotent."""
    demo_password = settings.demo_password.get_secret_value() if settings.demo_password else None
    for username, display_name, roles in DEMO_USERS:
        if store.get("user", username) is not None:
            continue
        create_user(
            store,
            settings,
            username=username,
            display_name=display_name,
            password=demo_password or secrets.token_urlsafe(24),
            roles=roles,
        )
    for doc in DEMO_DOCUMENTS:
        if store.get("document", doc["id"]) is None:
            store.put("document", doc)
