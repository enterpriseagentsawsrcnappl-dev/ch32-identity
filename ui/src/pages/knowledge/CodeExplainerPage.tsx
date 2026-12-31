import { EXCERPTS, LAYOUT, REQUEST_FLOW, TESTS_NOTE } from '../../content/codeExplainer';

export function CodeExplainerPage() {
  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Knowledge Base</p>
          <h1>Code explainer</h1>
          <p className="subtitle">The layout file by file, the request flow, and short excerpts copied from the real code.</p>
        </div>
      </header>

      <section className="card enter" aria-labelledby="layout-title">
        <div className="card-head"><h2 id="layout-title">Layout, file by file</h2></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">File</th><th scope="col">Role</th></tr></thead>
            <tbody>
              {LAYOUT.map((f) => (
                <tr key={f.file}><td><code>{f.file}</code></td><td>{f.role}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card enter" aria-labelledby="flow-title">
        <div className="card-head"><h2 id="flow-title">Request flow</h2></div>
        <ol className="flow-steps">
          {REQUEST_FLOW.map((step, i) => (
            <li key={step.title} style={{ animationDelay: `${i * 0.08}s` }}>
              <span className="flow-index" aria-hidden="true">{i + 1}</span>
              <div>
                <strong>{step.title}</strong>
                <p className="small">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="card enter" aria-labelledby="excerpt-title">
        <div className="card-head"><h2 id="excerpt-title">Excerpts from the code</h2></div>
        <p className="small muted">{TESTS_NOTE}</p>
        {EXCERPTS.map((ex) => (
          <article className="excerpt" key={ex.title}>
            <h3>{ex.title} <code className="small">{ex.file}</code></h3>
            <pre className="code-block"><code>{ex.code}</code></pre>
            <p className="small">{ex.note}</p>
          </article>
        ))}
      </section>
    </>
  );
}
