"""Shared fixtures. Tests use a low PBKDF2 iteration count (stored with each hash) and never touch AWS or Docker."""

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.config import Settings
from app.main import create_app
from app.seed import seed
from app.store import MemoryStore
from app.tools import KeyRing

TEST_SECRET = "unit-test-signing-key-0123456789abcdef"
DEMO_PASSWORD = "demo-password-for-tests"


class FakeClock:
    def __init__(self, start: float = 1_800_000_000.0) -> None:
        self.now = start

    def __call__(self) -> float:
        return self.now


@pytest.fixture
def settings() -> Settings:
    return Settings(
        jwt_secret=SecretStr(TEST_SECRET),
        pbkdf2_iterations=1_000,
        demo_password=SecretStr(DEMO_PASSWORD),
        login_limit_per_user=5,
        login_limit_per_source=20,
        rate_window_seconds=60,
        token_ttl_seconds=900,
    )


@pytest.fixture
def store(settings) -> MemoryStore:
    s = MemoryStore()
    seed(s, settings)
    return s


@pytest.fixture
def keyring() -> KeyRing:
    return KeyRing(TEST_SECRET)


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture
def client(settings) -> TestClient:
    return TestClient(create_app(settings))


def login(client: TestClient, username: str, password: str = DEMO_PASSWORD):
    return client.post("/v1/auth/login", json={"username": username, "password": password})


def bearer_for(client: TestClient, username: str) -> dict[str, str]:
    resp = login(client, username)
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}
