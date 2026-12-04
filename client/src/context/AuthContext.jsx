import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api/axios";

const AuthContext = createContext(null);
const VALID_ROLES = ["librarian", "purchaser", "editor"];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // App khulte hi: cookie valid hai to user mil jata hai
  useEffect(() => {
    api
      .get("/auth/me")
      .then((res) => setUser(res.data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    setUser(data.user);
    return data.user;
  };

  // role nahi bhejte: backend hamesha purchaser banata hai
  const register = async (name, email, password, role = "purchaser") => {
    const { data } = await api.post("/auth/register", { name, email, password, role });
    return data;
  };

  // Profile page naam/photo/credits badalne ke baad topbar update karne ke liye
  const updateUser = useCallback((changes) => {
    setUser((u) => (u ? { ...u, ...changes } : u));
  }, []);

  // Server se latest user (plan ya credits badalne ke baad logout kiye bina)
  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get("/auth/me");
      setUser(data.user);
      return data.user;
    } catch {
      return null;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // server na mile tab bhi local state saaf
    }
    setUser(null);
  }, []);

  useEffect(() => {
    const onForcedLogout = () => setUser(null);
    window.addEventListener("auth:logout", onForcedLogout);
    return () => window.removeEventListener("auth:logout", onForcedLogout);
  }, []);

  const isAuthenticated = !!user && VALID_ROLES.includes(user.role);

  useEffect(() => {
    const onQuotaUpdated = () => {
      if (isAuthenticated) refreshUser();
    };
    window.addEventListener("quota-updated", onQuotaUpdated);
    return () => window.removeEventListener("quota-updated", onQuotaUpdated);
  }, [isAuthenticated, refreshUser]);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        updateUser,
        refreshUser,
        loading,
        isAuthenticated,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);