import { Moon, Sun } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { NAV_ITEMS, isActivePath } from '../lib/nav';

export default function Sidebar({ onNavigate }) {
  const { user, logout, canAccess } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const initial = user?.name?.charAt(0)?.toUpperCase() || 'U';

  const handleSignOut = () => {
    logout();
    showToast('Signed out.');
    navigate('/login');
  };

  const go = (to) => {
    navigate(to);
    onNavigate?.();
  };

  return (
    <aside className="sidebar" id="app-sidebar" aria-label="Workspace navigation">
      <div className="brand">
        <span className="mark">P</span>
        <span>
          Print Floor
          <small>Production workspace</small>
        </span>
      </div>

      <div className="nav-label">Workspace</div>
      <nav className="nav">
        {NAV_ITEMS.filter((item) => canAccess(item.key)).map((item) => {
          const active = isActivePath(pathname, item.to);
          return (
            <button
              key={item.key}
              type="button"
              data-page={item.key}
              className={active ? 'active' : undefined}
              onClick={() => go(item.to)}
            >
              <span className="nav-icon" aria-hidden>
                {item.icon}
              </span>
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="side-bottom">
        <button
          type="button"
          className="theme-toggle theme-toggle-sidebar"
          onClick={toggleTheme}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {isDark ? <Sun size={16} strokeWidth={2.2} aria-hidden /> : <Moon size={16} strokeWidth={2.2} aria-hidden />}
          <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
        </button>
        <div className="user-chip">
          <div className="avatar">{initial}</div>
          <div className="user-meta">
            <b>{user?.name}</b>
            <span>{user?.role}</span>
          </div>
          <button type="button" className="signout" onClick={handleSignOut} title="Sign out">
            {'\u21AA'}
          </button>
        </div>
      </div>
    </aside>
  );
}
