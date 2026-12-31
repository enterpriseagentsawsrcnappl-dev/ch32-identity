import { TOOL_GROUPS } from '../../content/tools';

export function ToolsFrameworksPage() {
  const count = TOOL_GROUPS.reduce((n, g) => n + g.items.length, 0);
  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Knowledge Base</p>
          <h1>Tools &amp; Frameworks</h1>
          <p className="subtitle">{count} tools, libraries and services used in this project, with the version pinned in the project files and what each one does here.</p>
        </div>
      </header>
      {TOOL_GROUPS.map((group) => (
        <section className="card enter" key={group.title} aria-labelledby={`tg-${group.title}`}>
          <div className="card-head"><h2 id={`tg-${group.title}`}>{group.title}</h2></div>
          <div className="grid grid-3">
            {group.items.map((item) => (
              <article className="tool" key={item.name}>
                <p className="tool-name">{item.name} <span className="pill pill-muted">{item.version}</span></p>
                <p className="small">{item.role}</p>
                <p className="small muted">Where: <code>{item.where}</code></p>
              </article>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
