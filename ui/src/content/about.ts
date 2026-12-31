/** About this project. Quoted text is copied from the project README and PRD (checked by tests). */

export const PRD_PATH = 'PRDs/PRD-CH32-IDENTITY.md';

export const PURPOSE =
  'Authenticate people and agents, issue short-lived signed tokens with roles and clearance, and protect passwords and login endpoints.';

export const IMPLEMENTED: string[] = [
  'Password login with PBKDF2 and a unique salt per user (POST /v1/auth/login).',
  'Short-lived HS256 tokens that carry roles, clearance, issuer and audience.',
  'Signature, algorithm, key id, expiry, issuer and audience checks on each protected request.',
  'Permission and clearance checks per route, with documents filtered by clearance.',
  'Per-user and per-source login rate limits with HTTP 429 and Retry-After.',
  'A delegated agent that acts only with the caller\'s permissions and refuses model-proposed writes.',
  'Signing key rotation that keeps older tokens valid until they expire.',
  'An MCP server (app/mcp_server.py) that exposes the same token and document checks.',
];

/** The README's "Not exercised" bullets, verbatim (bold markers included, as in the README). */
export const NOT_EXERCISED: string[] = [
  '**AWS adapters.** DynamoCounter (rate-limit counters), the KMS and Secrets Manager key source (the current keys are generated or read from an environment variable), and Amazon Cognito or IAM Identity Center for human sign-in. These are written but no test calls AWS.',
  '**Live compose stack.** Docker was not running for this build, so the stack was not started and no endpoint was curled from a container. `docker compose config` validated the file.',
  '**PostgresStore.** Written against the same protocol as MemoryStore. The tests use MemoryStore.',
  '**Production readiness.** Local tests do not prove production readiness. The PRD\'s week-3 AWS deployment and runbook are not part of this repository.',
  '**Bedrock model adapter.** Not included. The PRD names no model service, and the agent needs only `choose_tool`.',
];

export interface AcceptanceRow {
  criterion: string;
  status: 'met-offline' | 'not-exercised';
  evidence: string;
}

/** PRD section 8, with the offline test that covers each one (names from the README table). */
export const ACCEPTANCE: AcceptanceRow[] = [
  {
    criterion: 'Expired, forged or wrong-audience tokens are refused in 100% of tests',
    status: 'met-offline',
    evidence: 'tests/unit/test_tokens.py (test_bad_tokens_are_refused), tests/unit/test_api.py',
  },
  {
    criterion: 'Password hashes are never returned by an API or written to logs',
    status: 'met-offline',
    evidence: 'tests/unit/test_api.py (password hashes never returned; never written to logs)',
  },
  {
    criterion: 'A user without a required role receives a refusal on each protected route',
    status: 'met-offline',
    evidence: 'tests/unit/test_api.py (user without the required role is refused)',
  },
  {
    criterion: 'Login attempts above the limit are refused for the window',
    status: 'met-offline',
    evidence: 'tests/unit/test_api.py (per-user and per-source limits), tests/unit/test_ratelimit.py',
  },
];

export const STATUS_LABEL: Record<AcceptanceRow['status'], string> = {
  'met-offline': 'Met offline (unit test)',
  'not-exercised': 'Not exercised here',
};
