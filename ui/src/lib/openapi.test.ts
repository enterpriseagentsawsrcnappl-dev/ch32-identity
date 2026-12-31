import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import spec from '../test/fixtures/openapi.json';
import { schemaName, summarizeOpenApi, type OpenApiDoc } from './openapi';

// The fixture is the real /openapi.json produced by create_app() in app/main.py.
// The route decorators in main.py must match it one for one.
const mainPy = readFileSync(path.resolve(process.cwd(), '..', 'app/main.py'), 'utf8');

describe('API reference', () => {
  const rows = summarizeOpenApi(spec as OpenApiDoc);

  it('renders every operation in the spec', () => {
    const fromSpec = Object.entries(spec.paths).flatMap(([p, ops]) =>
      Object.keys(ops).map((m) => `${m.toUpperCase()} ${p}`),
    );
    expect(rows.map((r) => `${r.method} ${r.path}`).sort()).toEqual(fromSpec.sort());
  });

  it('shows every route declared with a FastAPI decorator in app/main.py', () => {
    const declared = [...mainPy.matchAll(/@app\.(get|post|put|patch|delete)\("([^"]+)"/g)].map(
      (m) => `${m[1].toUpperCase()} ${m[2]}`,
    );
    expect(declared.length).toBe(11);
    expect(rows.map((r) => `${r.method} ${r.path}`).sort()).toEqual(declared.sort());
  });

  it('gives each operation a summary, tags, request model and response model', () => {
    const login = rows.find((r) => r.path === '/v1/auth/login');
    expect(login).toMatchObject({ method: 'POST', summary: 'Log in and receive a short-lived token', requestModel: 'LoginIn', responseModel: 'TokenOut', status: '200' });
    expect(login?.tags).toEqual(['auth']);
    expect(rows.find((r) => r.path === '/v1/roles')?.responseModel).toBe('list[RoleOut]');
    expect(rows.find((r) => r.path === '/health/live')?.requestModel).toBe('none');
    expect(rows.find((r) => r.path === '/v1/users' && r.method === 'POST')?.status).toBe('201');
  });

  it('names schemas from $ref, arrays, anyOf and plain types', () => {
    expect(schemaName(undefined)).toBe('none');
    expect(schemaName({ $ref: '#/components/schemas/UserOut' })).toBe('UserOut');
    expect(schemaName({ type: 'array', items: { $ref: '#/components/schemas/DocumentOut' } })).toBe('list[DocumentOut]');
    expect(schemaName({ anyOf: [{ $ref: '#/components/schemas/X' }, { type: 'null' }] })).toBe('X');
    expect(schemaName({ anyOf: [{ type: 'null' }] })).toBe('none');
    expect(schemaName({ type: 'string' })).toBe('string');
    expect(schemaName({})).toBe('object');
  });

  it('handles a document with no paths', () => {
    expect(summarizeOpenApi({})).toEqual([]);
  });

  it('defaults missing summaries, tags and responses', () => {
    const rows2 = summarizeOpenApi({ paths: { '/x': { get: {}, parameters: [] as never } } } as OpenApiDoc);
    expect(rows2).toEqual([{ method: 'GET', path: '/x', summary: '', tags: [], requestModel: 'none', responseModel: 'none', status: '200' }]);
  });
});
