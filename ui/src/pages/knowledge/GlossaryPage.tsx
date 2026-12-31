import { useMemo, useState } from 'react';
import { GLOSSARY } from '../../content/glossary';

export function GlossaryPage() {
  const [filter, setFilter] = useState('');
  const terms = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return GLOSSARY;
    return GLOSSARY.filter((t) => `${t.term} ${t.definition} ${t.location}`.toLowerCase().includes(q));
  }, [filter]);

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Knowledge Base</p>
          <h1>Term glossary</h1>
          <p className="subtitle">{GLOSSARY.length} terms from this project. Each one points to the file and symbol that implements it.</p>
        </div>
        <div className="field">
          <label htmlFor="glossary-filter">Filter terms</label>
          <input id="glossary-filter" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="e.g. token, role, limit" />
        </div>
      </header>
      {terms.length === 0 && <p className="empty-state">No term matches “{filter}”.</p>}
      <div className="grid grid-3">
        {terms.map((t) => (
          <article className="card term enter" key={t.term}>
            <h2>{t.term}</h2>
            <p>{t.definition}</p>
            <p className="small muted">Where: <code>{t.location}</code></p>
          </article>
        ))}
      </div>
    </>
  );
}
