# Architecture

Agent identity for the platform: password login, short-lived signed tokens that carry roles
and clearance, role and clearance checks on every route, and login rate limits.

```mermaid
flowchart LR
  Client["Client, agent or MCP host"] --> Api["FastAPI routes app/main.py"]
  Api --> Deps["Dependencies: current_principal, require"]
  Deps --> Tools["Identity tools app/tools.py"]
  Api --> Agent["Delegated agent app/agent.py"]
  Agent --> Tools
  Agent --> Llm["OfflineModel app/llm.py"]
  Mcp["MCP server app/mcp_server.py"] --> Tools
  Tools --> Keys["KeyRing: HS256 keys by kid (KMS in AWS)"]
  Tools --> Limiter["RateLimiter with CounterBackend (DynamoDB in AWS)"]
  Tools --> Store["Store: MemoryStore or PostgresStore"]
  Store --> Pg[("PostgreSQL 16 with pgvector")]
```

Source of truth for the rules: `ROLE_PERMISSIONS` and `ROLE_CLEARANCE` in `app/tools.py`.
