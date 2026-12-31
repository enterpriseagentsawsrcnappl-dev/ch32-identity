/** Turns the API's /openapi.json into one row per operation for the API reference page. */

export interface OperationRow {
  method: string;
  path: string;
  summary: string;
  tags: string[];
  requestModel: string;
  responseModel: string;
  status: string;
}

export interface OpenApiDoc {
  paths?: Record<string, Record<string, OperationShape>>;
  components?: { schemas?: Record<string, unknown> };
}

interface SchemaShape {
  $ref?: string;
  type?: string;
  items?: SchemaShape;
  anyOf?: SchemaShape[];
}

interface OperationShape {
  summary?: string;
  tags?: string[];
  requestBody?: { content?: Record<string, { schema?: SchemaShape }> };
  responses?: Record<string, { content?: Record<string, { schema?: SchemaShape }> }>;
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
const HTTP_METHODS = new Set<string>(METHODS);

/** Name of a schema: a component name, `list[Name]` for arrays, or the JSON type. */
export function schemaName(schema: SchemaShape | undefined): string {
  if (!schema) return 'none';
  if (schema.$ref) return schema.$ref.split('/').pop() ?? schema.$ref;
  if (schema.type === 'array' && schema.items) return `list[${schemaName(schema.items)}]`;
  if (schema.anyOf) {
    const named = schema.anyOf.filter((s) => s.type !== 'null').map(schemaName);
    return named.length > 0 ? named.join(' | ') : 'none';
  }
  return schema.type ?? 'object';
}

export function summarizeOpenApi(doc: OpenApiDoc): OperationRow[] {
  const rows: OperationRow[] = [];
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    for (const [method, op] of Object.entries(item)) {
      if (!HTTP_METHODS.has(method)) continue;
      const operation = op as OperationShape;
      const json = (content?: Record<string, { schema?: SchemaShape }>) => content?.['application/json']?.schema;
      const successCode = Object.keys(operation.responses ?? {}).find((c) => c.startsWith('2')) ?? '200';
      rows.push({
        method: method.toUpperCase(),
        path,
        summary: operation.summary ?? '',
        tags: operation.tags ?? [],
        requestModel: operation.requestBody ? schemaName(json(operation.requestBody.content)) : 'none',
        responseModel: schemaName(json(operation.responses?.[successCode]?.content)),
        status: successCode,
      });
    }
  }
  return rows;
}
