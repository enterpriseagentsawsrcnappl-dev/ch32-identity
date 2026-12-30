# ch32-identity: Agent Identity, Authentication and Delegated Authorization

Chapter 32 of the book. A small identity service for people and agents: password login with
PBKDF2, short-lived signed tokens that carry roles and clearance, a permission and clearance
check on every protected route, and login rate limits per user and per source. A delegated
agent acts only with the permissions of the token it was called with.

PRD: [PRD-CH32-IDENTITY](../../../PRDs/PRD-CH32-IDENTITY.md)

All data is synthetic. The demo users and documents are invented, and the demo passwords are
local-only values.

## Run

### Unit tests (no Docker, no network, no AWS credentials)

```bash
pip install -e ".[test]"
pytest -q tests/unit --cov=app --cov-report=term
```

Measured in this repository: **77 tests, all passing, 94% line coverage of `app/`**.
The uncovered lines are mostly the PostgresStore and the DynamoDB counter, which the compose
stack and AWS checks exercise.

### Compose stack (API plus PostgreSQL 16 with pgvector)

```bash
docker compose up --build
```

- Swagger UI: http://localhost:19032/docs
- OpenAPI: http://localhost:19032/openapi.json
- PostgreSQL: localhost:25032

Demo logins use the password in `IDENTITY_DEMO_PASSWORD` (set in `docker-compose.yml`, local only):
`demo-admin`, `demo-reviewer`, `demo-operator`, `demo-agent`, `demo-user`.

Without that variable, each demo user gets a random password that nobody can read back.

The compose check in this repository validated the file with `docker compose config`. The stack
itself was not started (see "Not exercised").

### Configuration (environment variables, prefix `IDENTITY_`)

| Variable | Default | Purpose |
|---|---|---|
| `IDENTITY_DATABASE_URL` | unset (in-memory) | PostgreSQL URL for the PostgresStore |
| `IDENTITY_JWT_SECRET` | random per process | HS256 signing key. Set it outside local runs. |
| `IDENTITY_TOKEN_TTL_SECONDS` | 900 | Access token lifetime |
| `IDENTITY_PBKDF2_ITERATIONS` | 210000 | Stored with each hash |
| `IDENTITY_LOGIN_LIMIT_PER_USER` | 5 | Login attempts per user per window |
| `IDENTITY_LOGIN_LIMIT_PER_SOURCE` | 20 | Login attempts per client address per window |
| `IDENTITY_RATE_WINDOW_SECONDS` | 60 | Fixed window length |
| `IDENTITY_RATE_LIMIT_BACKEND` | memory | `memory` or `dynamodb` (not exercised) |

## Endpoints

All routes except the health probes and login need `Authorization: Bearer <token>`.

| Method | Path | Permission | Purpose |
|---|---|---|---|
| POST | `/v1/auth/login` | none (rate limited) | Exchange username and password for a token |
| GET | `/v1/auth/me` | any valid token | Describe the verified token |
| GET | `/v1/roles` | `roles:read` | Role, clearance and permission table |
| GET | `/v1/users` | `users:read` | List users (no password hashes) |
| POST | `/v1/users` | `users:manage` | Create a user with a PBKDF2 hash |
| GET | `/v1/documents` | `documents:read` | Documents at or below the caller's clearance |
| GET | `/v1/documents/{document_id}` | `documents:read` and clearance | Read one document |
| POST | `/v1/agent/requests` | `actions:invoke` | Ask the delegated agent |
| POST | `/v1/keys/rotate` | `keys:rotate` | Rotate the signing key |
| GET | `/health/live`, `/health/ready` | none | Probes |

Errors use `{"code", "message"}`. Codes include `unauthenticated`, `invalid_token`,
`invalid_credentials`, `forbidden`, `conflict`, `weak_password`, `invalid_role`, `rate_limited`
(429 with `Retry-After`) and `validation_error`.

### Roles

| Role | Clearance | Permissions |
|---|---|---|
| platform_admin | restricted | users:read, users:manage, roles:read, keys:rotate, documents:read, actions:invoke |
| security_reviewer | confidential | users:read, roles:read, documents:read, actions:invoke |
| platform_operator | internal | users:read, keys:rotate, documents:read |
| agent_runner | internal | documents:read, actions:invoke |
| end_user | public | documents:read |

An unknown role grants no permissions and public clearance only.

## MCP tools

`python -m app.mcp_server` runs the FastMCP server over stdio. Each tool takes the bearer token.

- `auth.verify_token(token)`: principal summary, or `valid: false` with a code
- `documents.search(token, query)`: clearance-filtered search, or an empty list if refused
- `roles.list(token)`: needs `roles:read`

## Design notes

- **Passwords.** `hashlib.pbkdf2_hmac` with SHA-256 and a 16-byte random salt per user. The stored
  format is `pbkdf2_sha256$iterations$salt$digest`, so iterations can be raised later. Unknown
  usernames run one verification too, so timing does not reveal which accounts exist.
- **Tokens.** HS256 only. The verifier requires `exp`, `iat`, `sub`, `iss` and `aud`, checks the
  key id against the key ring, and refuses `alg: none`. Permissions and clearance are re-derived
  from roles on every request.
- **Rotation.** `POST /v1/keys/rotate` adds a key. Tokens signed with older keys keep verifying
  until they expire.
- **Hashes.** `public_user` is the only shape a user leaves the service in. Hashes are not
  logged, and log lines carry an event name without the username.
- **Agent.** `OfflineModel` proposes a tool from keywords. The agent can run read tools only, and
  each one needs the principal's permission. A write proposed by the model is refused.

## Architecture and flows

- [docs/architecture.md](docs/architecture.md)
- [docs/request-flow.md](docs/request-flow.md)
- [docs/agentic-flow.md](docs/agentic-flow.md)
- [docs/mcp-agent-invocations.md](docs/mcp-agent-invocations.md)

## Acceptance criteria and where they are tested

| PRD criterion | Test |
|---|---|
| Expired, forged or wrong-audience tokens refused in 100% of tests | `tests/unit/test_tokens.py::test_bad_tokens_are_refused` (9 cases), `tests/unit/test_api.py::test_refused_tokens_get_401_on_a_protected_route` |
| Password hashes never returned by an API or written to logs | `test_api.py::test_password_hashes_are_never_returned_by_any_api`, `test_password_hashes_and_passwords_are_never_written_to_logs` |
| User without a required role refused on each protected route | `test_api.py::test_user_without_the_required_role_is_refused_on_each_protected_route` |
| Login attempts above the limit refused for the window | `test_api.py::test_login_is_refused_after_the_per_user_limit_even_with_the_right_password`, `test_login_is_refused_after_the_per_source_limit`, `test_ratelimit.py::test_limit_resets_in_the_next_window` |
| FR1 PBKDF2 with a unique salt per user | `tests/unit/test_security.py` |
| FR2 short-lived tokens with roles, clearance and audience | `test_tokens.py::test_issued_token_carries_roles_clearance_audience_and_short_lifetime` |
| FR3 signature, expiry and audience on every request | `test_tokens.py`, `test_api.py` |
| FR4 role and clearance checks per route | `test_api.py`, `test_rbac.py` |
| FR5 rate limit per user and per source | `test_api.py`, `test_ratelimit.py` |

## Not exercised

- **AWS adapters.** DynamoCounter (rate-limit counters), the KMS and Secrets Manager key source
  (the current keys are generated or read from an environment variable), and Amazon Cognito or
  IAM Identity Center for human sign-in. These are written but no test calls AWS.
- **Live compose stack.** Docker was not running for this build, so the stack was not started
  and no endpoint was curled from a container. `docker compose config` validated the file.
- **PostgresStore.** Written against the same protocol as MemoryStore. The tests use MemoryStore.
- **Production readiness.** Local tests do not prove production readiness. The PRD's week-3 AWS
  deployment and runbook are not part of this repository.
- **Bedrock model adapter.** Not included. The PRD names no model service, and the agent needs
  only `choose_tool`.

## Check My Understanding

1. **Why does login use PBKDF2 with a salt per user rather than a single SHA-256 of the password?**
   A fast hash can be brute-forced quickly, and one salt for all users lets an attacker reuse
   precomputed tables. PBKDF2 repeats the work many times (210,000 iterations by default), and
   a unique salt makes each user's hash distinct even when passwords match.

2. **What does the verifier check before it trusts a token, and why does the order matter?**
   It reads the header to find the key id, refuses any algorithm other than HS256, looks the key
   up in the key ring, and then verifies the signature, `exp`, `iat`, `iss` and `aud`. Only a
   signature check makes the claims trustworthy, so claims are not used until it passes.

3. **Why are permissions re-derived from roles on each request instead of read from the token?**
   A role change then takes effect at the next call instead of waiting for the token to expire.
   The token still carries `roles` and `clr` for downstream consumers, but the decision is made
   from the current role table.

4. **What is the difference between permission and clearance in this service?**
   A permission says which actions a role may take, such as `documents:read`. Clearance says how
   sensitive the data may be, such as `confidential`. A route can require both, as
   `GET /v1/documents/{id}` does.

5. **A user with a valid token gets 403 on `POST /v1/users`. Which check failed, and what should they do?**
   `require("users:manage")` failed. The token is valid, so authentication passed, but the roles
   do not include `users:manage`. An administrator must grant a role that carries it. The user
   should not retry with the same token.

6. **Why does an unknown username still run a PBKDF2 check on login?**
   Without it, an unknown user returns faster than a wrong password. The response time would then
   show which usernames exist. The dummy check keeps both paths close in time.

7. **Why can the agent not rotate keys even when the model proposes it?**
   Write tools are marked `write=True` in the agent's registry. Writes run only from an explicit
   API call, never from model text. The agent refuses the write before it checks permissions, so a
   model cannot turn a suggestion into an action.

8. **How does rotation avoid logging users out?**
   `POST /v1/keys/rotate` adds a new key and makes it current. Tokens signed with the previous
   key still verify because the key ring keeps old keys by key id until their tokens expire.
   Retiring a key is a separate step not included in this project.
