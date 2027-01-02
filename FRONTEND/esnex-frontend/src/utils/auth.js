export const AUTH_UNAUTHORIZED_EVENT = "esnex:unauthorized";

export const getTokenRemainingMs = (token) => {
  if (!token || typeof token !== "string") return 0;
  const parts = token.split(".");
  if (parts.length !== 3) return Number.POSITIVE_INFINITY;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded));
    if (typeof payload?.exp === "number") {
      return Math.max(0, payload.exp * 1000 - Date.now());
    }
    return Number.POSITIVE_INFINITY;
  } catch {
    return 0;
  }
};

export const isTokenExpired = (token) => getTokenRemainingMs(token) <= 0;

export const updateStoredToken = (newToken) => {
  if (!newToken || typeof newToken !== "string") return;
  try {
    sessionStorage.setItem("token", newToken);
    localStorage.setItem("token", newToken);
  } catch {
    // ignore storage exceptions
  }
};

export const getToken = () => {
  try {
    const token = sessionStorage.getItem("token") || localStorage.getItem("token");
    if (!token) return null;
    if (isTokenExpired(token)) {
      logout();
      return null;
    }
    return token;
  } catch {
    return null;
  }
};

export const getRole = () => {
  try {
    return sessionStorage.getItem("role") || localStorage.getItem("role");
  } catch {
    return null;
  }
};

export const getName = () => {
  try {
    return sessionStorage.getItem("name") || localStorage.getItem("name") || "User";
  } catch {
    return "User";
  }
};

export const getProfileImage = () => {
  try {
    return sessionStorage.getItem("profileImage") || localStorage.getItem("profileImage");
  } catch {
    return null;
  }
};

export const isLoggedIn = () => Boolean(getToken());

export const getStoredUser = () => {
  try {
    const rawUser = sessionStorage.getItem("user") || localStorage.getItem("user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed && typeof parsed === "object") return parsed;
    }
    const name = sessionStorage.getItem("name") || localStorage.getItem("name") || "";
    const email = sessionStorage.getItem("email") || localStorage.getItem("email") || "";
    const role = getRole() || "";
    if (!name && !email) return null;
    return { name, email, role };
  } catch {
    return null;
  }
};

export const logout = () => {
  try {
    const keys = ['token', 'role', 'name', 'email', 'userId', 'profileImage', 'authProviders', 'user'];
    keys.forEach(k => {
      sessionStorage.removeItem(k);
      localStorage.removeItem(k);
    });
  } catch {
    // ignore storage exceptions
  }
};
