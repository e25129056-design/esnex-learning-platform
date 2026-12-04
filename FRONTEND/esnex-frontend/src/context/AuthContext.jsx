import { createContext, useContext, useState, useEffect } from "react";
import { AUTH_UNAUTHORIZED_EVENT } from "../utils/auth";

export const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadAuthFromStorage = () => {
    try {
      const token = sessionStorage.getItem("token") || localStorage.getItem("token");
      const role = sessionStorage.getItem("role") || localStorage.getItem("role");
      const name = sessionStorage.getItem("name") || localStorage.getItem("name");
      const email = sessionStorage.getItem("email") || localStorage.getItem("email");
      const userId = sessionStorage.getItem("userId") || localStorage.getItem("userId");
      const profileImage = sessionStorage.getItem("profileImage") || localStorage.getItem("profileImage");
      const authProvidersStr = sessionStorage.getItem("authProviders") || localStorage.getItem("authProviders");
      const authProviders = authProvidersStr ? JSON.parse(authProvidersStr) : [];

      if (token && role) {
        setUser({
          token,
          role,
          name: name || "User",
          email: email || "",
          userId: userId || "",
          profileImage: profileImage || "",
          authProviders,
        });
      } else {
        setUser(null);
      }
    } catch (e) {
      console.warn("Error loading auth from storage:", e);
      setUser(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAuthFromStorage();
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => setUser(null);
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
  }, []);

  const login = (data) => {
    setUser(data);
    const save = (storage) => {
      try {
        storage.setItem("token", data.token);
        storage.setItem("role", data.role);
        storage.setItem("name", data.name || "User");
        storage.setItem("email", data.email || "");
        storage.setItem("userId", data.userId || "");
        storage.setItem("profileImage", data.profileImage || "");
        storage.setItem("authProviders", JSON.stringify(data.authProviders || []));
      } catch (err) {
        console.warn("Failed to persist user to storage:", err);
      }
    };
    save(sessionStorage);
    save(localStorage);
  };

  const updateUser = (data) => {
    setUser(prev => ({ ...prev, ...data }));
    const update = (storage) => {
      try {
        if (data.name) storage.setItem("name", data.name);
        if (data.email) storage.setItem("email", data.email);
        if (data.role) storage.setItem("role", data.role);
        if (data.profileImage !== undefined) storage.setItem("profileImage", data.profileImage);
      } catch (err) {
        console.warn("Failed to update user in storage:", err);
      }
    };
    update(sessionStorage);
    update(localStorage);
  };

  const logout = () => {
    setUser(null);
    const clear = (storage) => {
      try {
        ['token', 'role', 'name', 'email', 'userId', 'profileImage', 'authProviders', 'user'].forEach(k => {
          storage.removeItem(k);
        });
      } catch (err) {
        console.warn("Failed to clear storage:", err);
      }
    };
    clear(sessionStorage);
    clear(localStorage);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, updateUser, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);