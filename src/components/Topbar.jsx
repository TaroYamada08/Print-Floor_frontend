import { Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { todayLabel } from '../lib/format';

export default function Topbar({ crumb = 'Overview', navOpen = false, onMenuClick }) {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const initial = user?.name?.charAt(0)?.toUpperCase() || 'U';

  return (
    <header className="topbar">
      <div className="topbar-leading">
        {onMenuClick ? (
          <button
            type="button"
            className="mobile-nav-toggle"
            aria-label={navOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={navOpen}
            aria-controls="app-sidebar"
            onClick={onMenuClick}
          >
            {navOpen ? (
              <X size={20} strokeWidth={2.2} aria-hidden />
            ) : (
              <Menu size={20} strokeWidth={2.2} aria-hidden />
            )}
          </button>
        ) : null}
        <p className="crumb">
          Print Floor / <strong>{crumb}</strong>
        </p>
      </div>
      <div className="top-actions">
        <span className="today">{todayLabel()}</span>
        <button
          type="button"
          className="theme-toggle"
          onClick={toggleTheme}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {isDark ? <Sun size={18} strokeWidth={2.2} aria-hidden /> : <Moon size={18} strokeWidth={2.2} aria-hidden />}
        </button>
        <div className="avatar" aria-hidden>
          {initial}
        </div>
      </div>
    </header>
  );
}
