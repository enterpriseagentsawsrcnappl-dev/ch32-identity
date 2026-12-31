import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { summarizeOpenApi, type OpenApiDoc, type OperationRow } from '../../lib/openapi';

/** Every operation in the identity API, read live from /openapi.json (proxied to the API). */
export function ApiReferencePage() {
  const [state, setState] = useState<{ rows?: OperationRow[]; error?: string }>({});

  useEffect(() => {
    let alive = true;
    api<OpenApiDoc>('/openapi.json')
      .then((doc) => alive && setState({ rows: summarizeOpenApi(doc) }))
      .catch((err: unknown) => alive && setState({ error: err instanceof Error ? err.message : 'Could not load the spec.' }));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Developer</p>
          <h1>API reference</h1>
          <p className="subtitle">
            Every operation in the identity API, read from its OpenAPI document. Request and response
            models are the names FastAPI uses in the spec. Swagger UI shows the same routes with a try-it panel.
          </p>
        </div>
        <div className="page-actions">
          <a className="btn btn-primary" href="/docs">Open Swagger UI</a>
          <a className="btn" href="/openapi.json">openapi.json</a>
        </div>
      </header>

      {state.error && <p className="banner banner-bad" role="alert">{state.error}</p>}
      {!state.rows && !state.error && <div className="skeleton" aria-busy="true"><div className="skeleton-line" /><div className="skeleton-line" /></div>}

      {state.rows && (
        <>
          <div className="grid grid-4" aria-label="Summary">
            <article className="card stat enter">
              <p className="eyebrow">Operations</p>
              <p className="stat-value count-up">{state.rows.length}</p>
            </article>
            <article className="card stat enter">
              <p className="eyebrow">GET</p>
              <p className="stat-value count-up">{state.rows.filter((r) => r.method === 'GET').length}</p>
            </article>
            <article className="card stat enter">
              <p className="eyebrow">POST</p>
              <p className="stat-value count-up">{state.rows.filter((r) => r.method === 'POST').length}</p>
            </article>
            <article className="card stat enter">
              <p className="eyebrow">Tags</p>
              <p className="stat-value count-up">{new Set(state.rows.flatMap((r) => r.tags)).size}</p>
            </article>
          </div>

          <section className="card enter" aria-label="Operations">
            <ul className="op-list">
              {state.rows.map((row) => (
                <li className="op" key={`${row.method} ${row.path}`}>
                  <span className={`method method-${row.method.toLowerCase()}`}>{row.method}</span>
                  <div className="op-body">
                    <code className="op-path">{row.path}</code>
                    <p className="op-summary">{row.summary}</p>
                    <div className="meta">
                      {row.tags.map((t) => <span key={t}>tag: {t}</span>)}
                      <span>request: {row.requestModel}</span>
                      <span>response {row.status}: {row.responseModel}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
