"""Runtime settings, read from environment variables (12-factor)."""

from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="IDENTITY_", extra="ignore")

    database_url: str | None = None            # None: in-memory store (tests, local demo)
    jwt_secret: SecretStr | None = None        # None: a random key is generated per process (local only)
    jwt_issuer: str = "agentic-identity"
    jwt_audience: str = "agentic-platform-api"
    token_ttl_seconds: int = 900               # short-lived access tokens (15 minutes)
    pbkdf2_iterations: int = 210_000           # stored with each hash, so it can be raised later
    demo_password: SecretStr | None = None     # local demo users only; random when unset

    login_limit_per_user: int = 5              # failed or successful attempts per window
    login_limit_per_source: int = 20           # attempts per client address per window
    rate_window_seconds: int = 60

    rate_limit_backend: str = "memory"         # "memory" or "dynamodb"
    dynamodb_table: str = "identity-rate-limits"
    aws_region: str = "us-east-1"


@lru_cache
def get_settings() -> Settings:
    return Settings()
