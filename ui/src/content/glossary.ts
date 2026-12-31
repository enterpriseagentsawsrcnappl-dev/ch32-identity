/** Domain terms for this project. Each location names a real file and symbol (checked by tests). */

export interface GlossaryTerm {
  term: string;
  definition: string;
  /** `path: symbol`, relative to the project root. */
  location: string;
}

export const GLOSSARY: GlossaryTerm[] = [
  {
    term: 'Principal',
    definition: 'The verified identity behind a request: user id, roles, clearance and permissions. Built only from a checked token.',
    location: 'app/tools.py: Principal',
  },
  {
    term: 'Bearer token',
    definition: 'The JWT sent in the Authorization header as "Bearer <token>". Every route except health and login needs one.',
    location: 'app/main.py: current_principal',
  },
  {
    term: 'PBKDF2',
    definition: 'A password-hashing function that repeats HMAC-SHA256 many times (210,000 by default), which makes guessing slow.',
    location: 'app/tools.py: hash_password',
  },
  {
    term: 'Salt',
    definition: 'Random bytes unique to each user, mixed into the hash so equal passwords give different stored values.',
    location: 'app/tools.py: hash_password (_SALT_BYTES)',
  },
  {
    term: 'JWT',
    definition: 'JSON Web Token. This service issues one as header.payload.signature, with claims such as sub, roles, clr, iss, aud, iat and exp.',
    location: 'app/tools.py: issue_token',
  },
  {
    term: 'HS256',
    definition: 'HMAC with SHA-256, a shared-secret signature. The verifier accepts only HS256 and refuses any other algorithm.',
    location: 'app/tools.py: verify_token',
  },
  {
    term: 'Key id (kid)',
    definition: 'A header value that names which signing key in the key ring must verify the token.',
    location: 'app/tools.py: KeyRing',
  },
  {
    term: 'Issuer (iss) and audience (aud)',
    definition: 'Who issued the token and which service it is for. The verifier checks both, so a token for another service is refused.',
    location: 'app/config.py: jwt_issuer, jwt_audience',
  },
  {
    term: 'Expiry (exp)',
    definition: 'The time after which a token is refused. The default lifetime is 900 seconds (15 minutes).',
    location: 'app/config.py: token_ttl_seconds',
  },
  {
    term: 'Role',
    definition: 'A named bundle of permissions and a clearance level, such as platform_admin or end_user.',
    location: 'app/tools.py: ROLE_PERMISSIONS',
  },
  {
    term: 'Permission',
    definition: 'An action string such as documents:read or users:manage. A route names the permission it needs.',
    location: 'app/tools.py: authorize',
  },
  {
    term: 'Clearance',
    definition: 'The highest data classification a principal may read: public, internal, confidential or restricted.',
    location: 'app/tools.py: ROLE_CLEARANCE, clearance_for',
  },
  {
    term: 'Deny by default',
    definition: 'Nothing is granted unless a rule allows it. An unknown role grants no permissions and only public clearance.',
    location: 'app/tools.py: permissions_for, clearance_for',
  },
  {
    term: 'Delegated authorization',
    definition: 'An agent acts with the permissions of the token it was called with, and never more.',
    location: 'app/agent.py: DelegatedAgent.run',
  },
  {
    term: 'Fixed-window rate limit',
    definition: 'A counter per key for one time window. Attempts over the limit get HTTP 429 and a Retry-After header.',
    location: 'app/tools.py: RateLimiter.hit',
  },
  {
    term: 'Key rotation',
    definition: 'Adding a new signing key as current. Tokens signed with older keys keep verifying until they expire.',
    location: 'app/tools.py: KeyRing.rotate',
  },
];
