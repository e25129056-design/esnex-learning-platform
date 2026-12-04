export const AUTH_UNAUTHORIZED_EVENT = "esnex:unauthorized";

export const getToken = () => {
  try {
    return sessionStorage.getItem("token") || localStorage.getItem("token");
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
