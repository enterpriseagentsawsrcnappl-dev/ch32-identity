/** Code explainer content. Every excerpt must appear verbatim in its file (checked by tests). */

export interface FileEntry {
  file: string;
  role: string;
}

export const LAYOUT: FileEntry[] = [
  { file: 'app/main.py', role: 'FastAPI app. One function per route, with tags, summary, response models and the permission each route requires.' },
  { file: 'app/tools.py', role: 'All identity decisions: password hashing, tokens, RBAC tables, rate limiting, users and documents.' },
  { file: 'app/agent.py', role: 'The delegated agent: a plain loop that checks the caller\'s permission before any tool runs.' },
  { file: 'app/llm.py', role: 'OfflineModel: deterministic keyword rules that propose a tool name. It never supplies identity or roles.' },
  { file: 'app/store.py', role: 'Store protocol with MemoryStore (tests) and PostgresStore (compose). Records are JSONB.' },
  { file: 'app/config.py', role: 'Settings from IDENTITY_ environment variables: token lifetime, limits, issuer, audience.' },
  { file: 'app/seed.py', role: 'Synthetic demo users and documents. Demo passwords come from IDENTITY_DEMO_PASSWORD.' },
  { file: 'app/mcp_server.py', role: 'FastMCP server with auth.verify_token, documents.search and roles.list over stdio.' },
  { file: 'tests/unit/', role: 'Offline pytest suite: tokens, RBAC, rate limits, passwords, API, agent and MCP.' },
  { file: 'ui/src/', role: 'This React UI: sign-in and token inspector, API reference, knowledge pages and the quiz.' },
];

export interface FlowStep {
  title: string;
  detail: string;
}

export const REQUEST_FLOW: FlowStep[] = [
  { title: 'Login rate limit', detail: 'POST /v1/auth/login counts attempts per user and per client address before any password check.' },
  { title: 'Password check', detail: 'authenticate() runs PBKDF2 against the stored hash. An unknown user still runs one check.' },
  { title: 'Token issue', detail: 'issue_token() signs claims with the current key and puts its kid in the header.' },
  { title: 'Token verify', detail: 'current_principal() calls verify_token(): algorithm, key id, signature, expiry, issuer and audience.' },
  { title: 'Permission check', detail: 'require(permission) calls authorize(). A missing permission returns 403 forbidden.' },
  { title: 'Clearance filter', detail: 'Document reads compare the document classification with the principal clearance.' },
  { title: 'Agent gate', detail: 'DelegatedAgent.run() refuses write tools from model output and checks the tool permission.' },
];

export interface Excerpt {
  title: string;
  file: string;
  code: string;
  note: string;
}

export const EXCERPTS: Excerpt[] = [
  {
    title: 'Refuse anything that is not HS256',
    file: 'app/tools.py',
    code: '    if header.get("alg") != "HS256":\n        raise TokenError("unsupported token algorithm")',
    note: 'The header is read before any claim is trusted. A token that names another algorithm stops here.',
  },
  {
    title: 'Password hashing with a per-user salt',
    file: 'app/tools.py',
    code: '    salt = salt or os.urandom(_SALT_BYTES)\n    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, iterations)',
    note: 'Each user gets fresh random salt bytes, and the iteration count is stored with the hash.',
  },
  {
    title: 'Login is rate limited per user',
    file: 'app/main.py',
    code: '        user_ok, user_retry = state.limiter.hit(f"login:user:{body.username.strip().lower()}", state.settings.login_limit_per_user)',
    note: 'The per-user counter is checked before the password. A source counter runs next to it.',
  },
  {
    title: 'The permission dependency',
    file: 'app/main.py',
    code: '    def dependency(principal: Annotated[Principal, Depends(current_principal)]) -> Principal:\n        authorize(principal, permission)\n        return principal',
    note: 'Each protected route declares one permission. The dependency runs before the route body.',
  },
  {
    title: 'The agent refuses model-proposed writes',
    file: 'app/agent.py',
    code: '        if spec.write:\n            trace.append("write tool proposed by model; refused")',
    note: 'Writes are refused before the permission check, so model text cannot start a key rotation.',
  },
];

export const TESTS_NOTE =
  'Tests live in tests/unit/. They run with pytest and need no network, Docker or AWS credentials.';
