import { createContext, useContext, useEffect, useMemo, useState } from "react";
import api from "../lib/api";

const AuthContext = createContext(null);

const ROLE_ACCESS = {
  Admin: [
    "overview",
    "jobs",
    "machines",
    "admin",
    "calculator",
    "print-calculator",
    "costing",
    "stock",
  ],
  Designer: ["overview", "jobs", "machines"],
  Operator: ["jobs", "print-calculator", "stock"],
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem("pf_user");
    return raw ? JSON.parse(raw) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem("pf_token"));
  const [loading, setLoading] = useState(!!localStorage.getItem("pf_token"));

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await api.get("/auth/me");
        if (!active) return;
        setUser(data.user);
        localStorage.setItem("pf_user", JSON.stringify(data.user));
      } catch (error) {
        if (!active) return;
        if (error.response?.status === 401) {
          const storedToken = localStorage.getItem("pf_token");
          if (storedToken && storedToken !== token) return;
          setUser(null);
          setToken(null);
          localStorage.removeItem("pf_token");
          localStorage.removeItem("pf_user");
        } else {
          console.error("Failed to verify saved session", error);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    bootstrap();

    return () => {
      active = false;
    };
  }, [token]);

  const login = async (username, password) => {
    const { data } = await api.post("/auth/login", { username, password });
    localStorage.setItem("pf_token", data.token);
    localStorage.setItem("pf_user", JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem("pf_token");
    localStorage.removeItem("pf_user");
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
      isAdmin: user?.role === "Admin",
      isDesigner: user?.role === "Designer",
      isOperator: user?.role === "Operator",
    }),
    [user, token, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
