import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../lib/api';

const AuthContext = createContext(null);

const ROLE_ACCESS = {
  Admin: [
    'overview',
    'jobs',
    'machines',
    'admin',
    'calculator',
    'print-calculator',
    'costing',
    'stock',
  ],
  Designer: ['overview', 'jobs', 'machines'],
  Operator: ['jobs', 'print-calculator', 'stock'],
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('pf_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('pf_token'));
  const [loading, setLoading] = useState(!!localStorage.getItem('pf_token'));

  useEffect(() => {
    const bootstrap = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await api.get('/auth/me');
        setUser(data.user);
        localStorage.setItem('pf_user', JSON.stringify(data.user));
      } catch {
        setUser(null);
        setToken(null);
        localStorage.removeItem('pf_token');
        localStorage.removeItem('pf_user');
      } finally {
        setLoading(false);
      }
    };
    bootstrap();
  }, [token]);

  const login = async (username, password) => {
    const { data } = await api.post('/auth/login', { username, password });
    localStorage.setItem('pf_token', data.token);
    localStorage.setItem('pf_user', JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('pf_token');
    localStorage.removeItem('pf_user');
    setToken(null);
    setUser(null);
  };

  const canAccess = (pageKey) => {
    if (!user) return false;
    return (ROLE_ACCESS[user.role] || []).includes(pageKey);
  };

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      login,
      logout,
      canAccess,
      isAdmin: user?.role === 'Admin',
      isDesigner: user?.role === 'Designer',
      isOperator: user?.role === 'Operator',
    }),
    [user, token, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
