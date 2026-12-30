# Request flow

Login issues a token. Later calls verify it and check the route's permission.

```mermaid
sequenceDiagram
  participant C as Client
  participant API as FastAPI
  participant RL as RateLimiter
  participant T as tools.py
  C->>API: POST /v1/auth/login username password
  API->>RL: hit login user key and login source key
  alt over either limit
    RL-->>API: denied with retry_after
    API-->>C: 429 rate_limited and Retry-After
  else within limits
    API->>T: authenticate: PBKDF2 verify, dummy verify for unknown user
    alt password wrong
      T-->>API: None
      API-->>C: 401 invalid_credentials
    else password right
      T-->>API: user record
      API->>T: issue_token with kid, roles, clr, aud, iss, exp
      API-->>C: 200 access_token, expires_in, clearance
    end
  end
  C->>API: GET /v1/documents/DOC-004 with Bearer token
  API->>T: verify_token: kid lookup, HS256, exp, iss, aud, require claims
  alt token refused
    T-->>API: TokenError
    API-->>C: 401 invalid_token
  else token valid
    T-->>API: Principal with permissions and clearance from roles
    API->>T: authorize documents:read
    API->>T: get_document checks classification against clearance
    alt clearance too low
      API-->>C: 403 forbidden
    else allowed
      API-->>C: 200 document view
    end
  end
```
