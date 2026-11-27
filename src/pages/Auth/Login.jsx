import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';

export default function Login() {
  const { login, user, loading } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [username, setUsername] = useState('Admin_Ibra');
  const [password, setPassword] = useState('Ibra12345678');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to={user.role === 'Operator' ? '/jobs' : '/'} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedIn = await login(username, password);
      showToast(`Signed in as ${loggedIn.name}.`);
      navigate(loggedIn.role === 'Operator' ? '/jobs' : '/');
    } catch (err) {
      const message = err.response?.data?.message || 'Unable to sign in';
      setError(message);
      showToast(message, true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <button
        type="button"
        className="theme-toggle theme-toggle-auth"
        onClick={toggleTheme}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {isDark ? <Sun size={18} strokeWidth={2.2} aria-hidden /> : <Moon size={18} strokeWidth={2.2} aria-hidden />}
      </button>
      <section className="auth-art">
        <p className="auth-tag">Print Floor · Production Control</p>
        <div className="auth-quote">
          <h1>From artwork to finished run.</h1>
          <p>
            Keep every job, machine and production update in one clear place. Built for the people
            who make the work happen.
          </p>
        </div>
        <p className="auth-foot">A shared workspace for your print team</p>
      </section>

      <section className="auth-form-side">
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="brand">
            <span className="mark">P</span>
            <div>
              Print Floor
              <small>Production workspace</small>
            </div>
          </div>

          <h2>Welcome back</h2>
          <p>Sign in to view your production floor.</p>

          <div className="form-row">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              className="field"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Your username"
              autoComplete="username"
            />
          </div>
          <div className="form-row">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              className="field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              autoComplete="current-password"
            />
          </div>

          {error ? <p className="form-error">{error}</p> : null}

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in →'}
          </button>

          <p className="secure-note">
            Your production data and artwork are stored securely with your website hosting.
          </p>
        </form>
      </section>
    </div>
  );
}
