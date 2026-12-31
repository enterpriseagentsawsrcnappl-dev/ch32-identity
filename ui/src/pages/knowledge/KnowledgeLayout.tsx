import { NavLink, Outlet } from 'react-router-dom';

const TABS = [
  { to: '/knowledge/glossary', label: 'Term glossary' },
  { to: '/knowledge/about', label: 'About this Project' },
  { to: '/knowledge/tools', label: 'Tools & Frameworks' },
  { to: '/knowledge/code', label: 'Code explainer' },
];

/** Shared frame for the Knowledge Base pages. The tab strip mirrors the left menu. */
export function KnowledgeLayout() {
  return (
    <>
      <nav className="tabbar" aria-label="Knowledge Base sections">
        {TABS.map((tab) => (
          <NavLink key={tab.to} to={tab.to} className={({ isActive }) => `tab ${isActive ? 'tab-active' : ''}`}>
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  );
}
