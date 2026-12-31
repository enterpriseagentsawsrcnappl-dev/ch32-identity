import { NavLink, Outlet } from 'react-router-dom';
import { useState } from 'react';
import { Icon, type IconName } from './icons';
import { useSession } from '../auth/SessionContext';
import { decodeToken } from '../lib/jwt';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

/** Left menu, in the order people see it. Check My Understanding sits at the bottom, outside the groups. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Start here',
    items: [{ to: '/', label: 'Overview', icon: 'dashboard', end: true }],
  },
  {
    id: 'developer',
    label: 'Developer',
    items: [{ to: '/api', label: 'API reference', icon: 'api' }],
  },
  {
    id: 'knowledge',
    label: 'Knowledge Base',
    items: [
      { to: '/knowledge/glossary', label: 'Term glossary', icon: 'glossary' },
      { to: '/knowledge/about', label: 'About this Project', icon: 'about' },
      { to: '/knowledge/tools', label: 'Tools & Frameworks', icon: 'tools' },
      { to: '/knowledge/code', label: 'Code explainer', icon: 'code' },
    ],
  },
];

export const LEARN_ITEM: NavItem = { to: '/learn', label: 'Check My Understanding', icon: 'learn' };

export function AppShell() {
  const { token, signOut } = useSession();
  const [navOpen, setNavOpen] = useState(false);
  const claims = token ? decodeToken(token)?.payload : null;
  const who = typeof claims?.sub === 'string' ? claims.sub : null;
  const roles = Array.isArray(claims?.roles) ? (claims.roles as string[]).join(', ') : 'signed out';

  const linkClass = ({ isActive }: { isActive: boolean }) => `nav-link ${isActive ? 'nav-link-active' : ''}`;

  return (
    <div className={`shell ${navOpen ? 'nav-open' : ''}`}>
      <aside className="sidebar" id="primary-nav" aria-label="Primary">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><Icon name="shield" size={20} /></span>
          <div>
            <strong>Agent Identity</strong>
            <span className="brand-sub">ch32 · sign-in and token inspector</span>
          </div>
        </div>
        <nav aria-label="Main navigation" className="nav">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.id}>
              <p className="nav-label" id={`nav-${group.id}`}>{group.label}</p>
              <ul aria-labelledby={`nav-${group.id}`}>
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink to={item.to} end={item.end} className={linkClass} onClick={() => setNavOpen(false)}>
                      <Icon name={item.icon} />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="nav-footer">
          <hr className="nav-divider" />
          <NavLink to={LEARN_ITEM.to} className={linkClass} onClick={() => setNavOpen(false)}>
            <Icon name={LEARN_ITEM.icon} />
            <span>{LEARN_ITEM.label}</span>
          </NavLink>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button
            type="button"
            className="btn btn-ghost btn-icon nav-toggle"
            aria-expanded={navOpen}
            aria-controls="primary-nav"
            onClick={() => setNavOpen((v) => !v)}
            aria-label="Toggle navigation"
          >
            <Icon name="menu" />
          </button>
          <div className="topbar-meta">
            <span className="chip"><span className="chip-label">Token</span> {token ? 'present (this tab)' : 'none'}</span>
            <span className="chip chip-muted" title="Roles in the token">roles: {roles}</span>
          </div>
          <div className="topbar-user">
            <span className="avatar" aria-hidden="true">{(who ?? '?').slice(0, 1).toUpperCase()}</span>
            <div className="who">
              <strong>{who ?? 'Not signed in'}</strong>
              <span className="role">{token ? 'signed in' : 'sign in on Overview'}</span>
            </div>
            {token && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>
                <Icon name="logout" size={16} /> Sign out
              </button>
            )}
          </div>
        </header>
        <main id="main" className="content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
