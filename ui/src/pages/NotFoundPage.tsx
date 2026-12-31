import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <section className="card empty-state enter">
      <div className="empty-orb" aria-hidden="true" />
      <h1>Page not found</h1>
      <p>Use the left menu to reach Overview, the API reference, the Knowledge Base or the quiz.</p>
      <Link className="btn btn-primary" to="/">Back to Overview</Link>
    </section>
  );
}
