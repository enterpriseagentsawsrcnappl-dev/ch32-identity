import { ACCEPTANCE, IMPLEMENTED, NOT_EXERCISED, PRD_PATH, PURPOSE, STATUS_LABEL } from '../../content/about';

/** Strips the README's bold and code markers for display. The words themselves are quoted verbatim. */
const plain = (s: string) => s.replace(/\*\*/g, '').replace(/`/g, '');

export function AboutPage() {
  const met = ACCEPTANCE.filter((a) => a.status === 'met-offline').length;
  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Knowledge Base</p>
          <h1>About this Project</h1>
          <p className="subtitle">{PURPOSE}</p>
        </div>
      </header>

      <div className="grid grid-3">
        <article className="card stat enter">
          <p className="eyebrow">PRD</p>
          <p className="stat-value small-value"><code>{PRD_PATH}</code></p>
          <p className="small muted">In the book's PRDs folder, next to this project folder.</p>
        </article>
        <article className="card stat enter">
          <p className="eyebrow">Acceptance criteria</p>
          <p className="stat-value count-up">{met} of {ACCEPTANCE.length}</p>
          <p className="small muted">met by offline unit tests</p>
        </article>
        <article className="card stat enter">
          <p className="eyebrow">Live AWS</p>
          <p className="stat-value">Not run</p>
          <p className="small muted">The AWS adapters are not exercised here.</p>
        </article>
      </div>

      <div className="grid grid-2">
        <section className="card enter" aria-labelledby="implemented-title">
          <div className="card-head"><h2 id="implemented-title">What is implemented</h2></div>
          <ul className="check-list">
            {IMPLEMENTED.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
        <section className="card enter" aria-labelledby="not-title">
          <div className="card-head"><h2 id="not-title">What is not exercised</h2></div>
          <p className="small muted">Quoted from the README's “Not exercised” list.</p>
          <ul className="check-list warn-list">
            {NOT_EXERCISED.map((item) => <li key={item}>{plain(item)}</li>)}
          </ul>
        </section>
      </div>

      <section className="card enter" aria-labelledby="ac-title">
        <div className="card-head"><h2 id="ac-title">Acceptance criteria (PRD section 8)</h2></div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th scope="col">Criterion</th><th scope="col">Status</th><th scope="col">Evidence</th></tr>
            </thead>
            <tbody>
              {ACCEPTANCE.map((row) => (
                <tr key={row.criterion}>
                  <td>{row.criterion}</td>
                  <td><span className={`pill ${row.status === 'met-offline' ? 'pill-good' : 'pill-warn'}`}><span className="pill-dot" />{STATUS_LABEL[row.status]}</span></td>
                  <td className="small"><code>{row.evidence}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
