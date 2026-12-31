/** Tools and frameworks the project uses. Versions are copied from pyproject.toml and ui/package.json (checked by tests). */

export interface ToolEntry {
  name: string;
  version: string;
  role: string;
  /** Where it is declared or used. */
  where: string;
}

export interface ToolGroup {
  title: string;
  items: ToolEntry[];
}

export const TOOL_GROUPS: ToolGroup[] = [
  {
    title: 'Backend (Python)',
    items: [
      { name: 'Python', version: '3.12', role: 'Runtime. The Dockerfile base image is python:3.12-slim.', where: 'Dockerfile, pyproject.toml' },
      { name: 'FastAPI', version: '0.169.0', role: 'HTTP routes, request and response models, Swagger UI and /openapi.json.', where: 'app/main.py' },
      { name: 'Uvicorn', version: '0.38.0', role: 'ASGI server that runs the app in the container.', where: 'Dockerfile' },
      { name: 'Pydantic', version: '2.14.4', role: 'Validates request bodies and defines the response models.', where: 'app/main.py' },
      { name: 'pydantic-settings', version: '2.10.1', role: 'Reads settings from IDENTITY_ environment variables.', where: 'app/config.py' },
      { name: 'PyJWT', version: '2.15.1', role: 'Signs tokens (HS256) and verifies signature, expiry, issuer and audience.', where: 'app/tools.py' },
      { name: 'psycopg', version: '3.3.11', role: 'PostgreSQL driver for PostgresStore.', where: 'app/store.py' },
      { name: 'boto3', version: '1.40.0', role: 'DynamoDB rate-limit counter. Not exercised by tests.', where: 'app/tools.py (DynamoCounter)' },
      { name: 'mcp (FastMCP)', version: '1.30.0', role: 'Model Context Protocol server over stdio with three tools.', where: 'app/mcp_server.py' },
    ],
  },
  {
    title: 'Data',
    items: [
      { name: 'PostgreSQL 16', version: '16 (pgvector/pgvector:pg16 image)', role: 'Stores users and documents as JSONB records in one table.', where: 'docker-compose.yml, app/store.py' },
      { name: 'pgvector', version: 'image extension', role: 'Included in the image. This project does not store or search vectors.', where: 'docker-compose.yml' },
    ],
  },
  {
    title: 'Frontend (this UI)',
    items: [
      { name: 'React', version: '18.3', role: 'Component UI for the sign-in, token inspector and knowledge pages.', where: 'ui/src' },
      { name: 'react-router-dom', version: '7.18', role: 'Routes for each left-menu item.', where: 'ui/src/App.tsx' },
      { name: 'TypeScript', version: '5.6', role: 'Type checking in the build (npm run typecheck).', where: 'ui/tsconfig.json' },
      { name: 'Vite', version: '7.3', role: 'Dev server, production build, and the /v1 and /openapi.json proxy.', where: 'ui/vite.config.ts' },
    ],
  },
  {
    title: 'Tests and delivery',
    items: [
      { name: 'pytest', version: '8.4.1', role: 'Backend unit tests with coverage.', where: 'tests/unit' },
      { name: 'httpx', version: '0.29.0', role: 'Test client for the FastAPI app.', where: 'pyproject.toml (test extra)' },
      { name: 'pytest-cov', version: '6.2.1', role: 'Line coverage of app/.', where: 'pyproject.toml (test extra)' },
      { name: 'Vitest', version: '3.2.7', role: 'UI unit tests, offline, with fetch stubbed.', where: 'ui/vite.config.ts' },
      { name: 'Testing Library', version: '16.1', role: 'Renders and queries React components in the UI tests.', where: 'ui/src/**/*.test.tsx' },
      { name: 'Docker Compose', version: 'v2', role: 'Runs the API, PostgreSQL and the UI together.', where: 'docker-compose.yml' },
    ],
  },
];
