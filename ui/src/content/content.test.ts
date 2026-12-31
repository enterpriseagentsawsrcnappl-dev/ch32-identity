import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GLOSSARY } from './glossary';
import { ACCEPTANCE, IMPLEMENTED, NOT_EXERCISED, PURPOSE } from './about';
import { TOOL_GROUPS } from './tools';
import { EXCERPTS, LAYOUT, REQUEST_FLOW } from './codeExplainer';

// The UI runs from ui/, so the project root is one level up. These tests check the
// content against the real files, so a claim that drifts from the code fails here.
const ROOT = path.resolve(process.cwd(), '..');
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8');

describe('glossary', () => {
  it('has at least 12 terms, each with a definition and a location', () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(12);
    for (const t of GLOSSARY) {
      expect(t.term.length).toBeGreaterThan(0);
      expect(t.definition.length).toBeGreaterThan(20);
      expect(t.location).toMatch(/^app\/[a-z_]+\.py: /);
    }
  });

  it('points each location at a real file that contains the named symbol', () => {
    for (const t of GLOSSARY) {
      const [file, rest] = t.location.split(': ');
      expect(existsSync(path.join(ROOT, file)), `${t.term}: ${file}`).toBe(true);
      const symbol = /[A-Za-z_][A-Za-z0-9_]*/.exec(rest)?.[0] ?? '';
      expect(read(file).includes(symbol), `${t.term}: ${symbol} in ${file}`).toBe(true);
    }
  });
});

describe('about this project', () => {
  it('quotes the README "Not exercised" bullets verbatim (the README wraps lines, so whitespace is collapsed)', () => {
    const readme = read('README.md').replace(/\s+/g, ' ');
    expect(NOT_EXERCISED.length).toBe(5);
    for (const bullet of NOT_EXERCISED) expect(readme.includes(bullet.replace(/\s+/g, ' ')), bullet.slice(0, 40)).toBe(true);
  });

  it('states the purpose from the PRD and lists implemented features', () => {
    // The PRD sits three levels above the project folder: PRDs/ in the book's Volume-7 folder.
    expect(readFileSync(path.resolve(ROOT, '../../../PRDs/PRD-CH32-IDENTITY.md'), 'utf8').includes(PURPOSE)).toBe(true);
    expect(IMPLEMENTED.length).toBeGreaterThanOrEqual(5);
  });

  it('gives every acceptance criterion a status and evidence that names a real test file', () => {
    expect(ACCEPTANCE.length).toBe(4);
    for (const row of ACCEPTANCE) {
      expect(['met-offline', 'not-exercised']).toContain(row.status);
      const file = /tests\/unit\/[a-z_]+\.py/.exec(row.evidence)?.[0];
      expect(file, row.criterion).toBeDefined();
      expect(existsSync(path.join(ROOT, file!))).toBe(true);
    }
  });
});

describe('tools and frameworks', () => {
  const pyproject = () => read('pyproject.toml');
  const pyPins: Record<string, string> = {
    fastapi: '0.169.0', uvicorn: '0.38.0', pydantic: '2.14.4', 'pydantic-settings': '2.10.1',
    pyjwt: '2.15.1', psycopg: '3.3.11', boto3: '1.40.0', mcp: '1.30.0',
    pytest: '8.4.1', httpx: '0.29.0', 'pytest-cov': '6.2.1',
  };

  it('pins the Python packages it names to the versions in pyproject.toml', () => {
    for (const [pkg, ver] of Object.entries(pyPins)) {
      const escaped = pkg.replace(/[-]/g, '\\-');
      expect(new RegExp(`"${escaped}(\\[\\w+\\])?==${ver.replace(/\./g, '\\.')}"`).test(pyproject()), pkg).toBe(true);
    }
  });

  it('lists the frontend packages at the ranges in ui/package.json', () => {
    const pkg = read('ui/package.json');
    const ranges: Record<string, string> = {
      react: '^18.3', 'react-router-dom': '^7.18', typescript: '^5.6', vite: '^7.3', vitest: '^3.2', '@testing-library/react': '^16.1',
    };
    for (const [name, range] of Object.entries(ranges)) expect(pkg.includes(`"${name}": "${range}`), name).toBe(true);
  });

  it('names the base images that the Dockerfiles and compose file use', () => {
    expect(read('Dockerfile')).toContain('python:3.12-slim');
    expect(read('docker-compose.yml')).toContain('pgvector/pgvector:pg16');
  });

  it('lists every group with at least one tool, and no Azure entries', () => {
    expect(TOOL_GROUPS.length).toBeGreaterThanOrEqual(4);
    for (const group of TOOL_GROUPS) expect(group.items.length).toBeGreaterThan(0);
    const all = JSON.stringify(TOOL_GROUPS) + JSON.stringify(GLOSSARY) + JSON.stringify(ACCEPTANCE);
    expect(all).not.toMatch(/azure/i);
  });
});

describe('code explainer', () => {
  it('covers every app module in the layout table', () => {
    const files = LAYOUT.map((f) => f.file);
    for (const mod of ['app/main.py', 'app/tools.py', 'app/agent.py', 'app/llm.py', 'app/store.py', 'app/config.py', 'app/seed.py', 'app/mcp_server.py']) {
      expect(files).toContain(mod);
      expect(existsSync(path.join(ROOT, mod))).toBe(true);
    }
  });

  it('has a request flow of at least five steps', () => {
    expect(REQUEST_FLOW.length).toBeGreaterThanOrEqual(5);
  });

  it('copies each excerpt verbatim from its real file', () => {
    expect(EXCERPTS.length).toBeGreaterThanOrEqual(4);
    for (const ex of EXCERPTS) {
      expect(read(ex.file).includes(ex.code), `${ex.title} in ${ex.file}`).toBe(true);
    }
  });
});
