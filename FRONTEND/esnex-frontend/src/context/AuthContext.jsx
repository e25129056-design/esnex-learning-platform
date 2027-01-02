import { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import API from "../api/axios";
import {
  AUTH_UNAUTHORIZED_EVENT,
  getToken,
  getTokenRemainingMs,
  logout as clearStoredAuth,
  updateStoredToken,
} from "../utils/auth";

export const AuthContext = createContext();

const LAST_ACTIVITY_KEY = "esnex:lastActivityAt";
const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes idle timeout on regular pages
const EXAM_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes idle buffer during active assessments/quizzes
const REFRESH_THRESHOLD_MS = 20 * 60 * 1000; // Refresh JWT when under 20 minutes remain
const ACTIVITY_THROTTLE_MS = 5 * 1000;
const CHECK_INTERVAL_MS = 60 * 1000;

function isExamRoute() {
  if (typeof window === "undefined") return false;
  const p = String(window.location.pathname || "").toLowerCase();
  return p.startsWith("/assessment") || p.startsWith("/quiz");
}

function readStoredActivity(fallback) {
  try {
    const val = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
    return Number.isFinite(val) && val > 0 ? val : fallback;
  } catch {
    return fallback;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const lastActivityRef = useRef(Date.now());
  const refreshingRef = useRef(false);

  const recordActivity = useCallback((force = false) => {
    const now = Date.now();
    if (!force && now - lastActivityRef.current < ACTIVITY_THROTTLE_MS) return;
    lastActivityRef.current = now;
    try {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    } catch {
      // ignore storage exceptions
    }
  }, []);

  const loadAuthFromStorage = () => {
    try {
      const token = getToken();
      const role = sessionStorage.getItem("role") || localStorage.getItem("role");
      const name = sessionStorage.getItem("name") || localStorage.getItem("name");
      const email = sessionStorage.getItem("email") || localStorage.getItem("email");
      const userId = sessionStorage.getItem("userId") || localStorage.getItem("userId");
      const profileImage = sessionStorage.getItem("profileImage") || localStorage.getItem("profileImage");
      const authProvidersStr = sessionStorage.getItem("authProviders") || localStorage.getItem("authProviders");
      const authProviders = authProvidersStr ? JSON.parse(authProvidersStr) : [];

      if (token && role) {
        lastActivityRef.current = readStoredActivity(Date.now());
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

  const logout = useCallback(() => {
    setUser(null);
    clearStoredAuth();
    try {
      localStorage.removeItem(LAST_ACTIVITY_KEY);
    } catch {
      // ignore storage exceptions
    }
  }, []);

  // Track user activity and keep JWT renewed seamlessly while active
  useEffect(() => {
    if (!user?.token) return;

    const activityEvents = ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"];
    const onActivity = () => recordActivity(false);
    const onStorage = (e) => {
      if (e.key === LAST_ACTIVITY_KEY && e.newValue) {
        const ts = Number(e.newValue);
        if (Number.isFinite(ts) && ts > lastActivityRef.current) {
          lastActivityRef.current = ts;
        }
      }
    };

    const evaluateSession = async () => {
      const currentToken = getToken();
      if (!currentToken) {
        logout();
        return;
      }

      const now = Date.now();
      const latestActivity = Math.max(
        lastActivityRef.current,
        readStoredActivity(lastActivityRef.current),
      );
      lastActivityRef.current = latestActivity;

      const idleLimit = isExamRoute() ? EXAM_IDLE_TIMEOUT_MS : IDLE_TIMEOUT_MS;
      const idleMs = now - latestActivity;

      if (idleMs >= idleLimit) {
        logout();
        return;
      }

      const remainingMs = getTokenRemainingMs(currentToken);
      if (remainingMs <= 0) {
        logout();
        return;
      }

      if (remainingMs < REFRESH_THRESHOLD_MS && !refreshingRef.current) {
        refreshingRef.current = true;
        try {
          const res = await API.post(
            "/auth/refresh",
            {},
            { suppressNetworkLog: true },
          );
          const nextToken = res.data?.token;
          if (nextToken) {
            updateStoredToken(nextToken);
            setUser((prev) =>
              prev
                ? {
                    ...prev,
                    token: nextToken,
                    role: res.data?.role || prev.role,
                  }
                : prev,
            );
          }
        } catch {
          // If the token is still valid and this was only a transient network glitch,
          // keep the session alive; real 401 responses are handled by axios interceptor.
        } finally {
          refreshingRef.current = false;
        }
      }
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "hidden") return;
      evaluateSession();
    };

    activityEvents.forEach((evt) =>
      window.addEventListener(evt, onActivity, { passive: true }),
    );
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onVisibilityOrFocus);
    document.addEventListener("visibilitychange", onVisibilityOrFocus);

    const intervalId = window.setInterval(evaluateSession, CHECK_INTERVAL_MS);
    evaluateSession();

    return () => {
      activityEvents.forEach((evt) => window.removeEventListener(evt, onActivity));
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onVisibilityOrFocus);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [user?.token, recordActivity, logout]);

  const login = (data) => {
    recordActivity(true);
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
    setUser((prev) => ({ ...prev, ...data }));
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

  return (
    <AuthContext.Provider value={{ user, login, logout, updateUser, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);