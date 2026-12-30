# MCP and agent invocations

The MCP server (`app/mcp_server.py`, FastMCP) exposes three tools. Each takes the caller's
bearer token as an argument and verifies it with the same functions as the REST routes.

```mermaid
sequenceDiagram
  participant Host as MCP host or agent
  participant MCP as FastMCP identity server
  participant T as tools.py
  Host->>MCP: tools/call documents.search token query
  MCP->>T: verify_token
  alt token refused
    MCP-->>Host: empty list
  else token valid
    MCP->>T: authorize documents:read
    MCP->>T: search_documents filtered by clearance
    MCP-->>Host: matching document views
  end
```

Tools: `auth.verify_token`, `documents.search`, `roles.list` (needs `roles:read`).
