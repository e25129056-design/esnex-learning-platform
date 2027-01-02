import axios from "axios";
import { AUTH_UNAUTHORIZED_EVENT, getToken, logout } from "../utils/auth";
import { resolveApiBase } from "./apiBase";

const isDev = import.meta.env.DEV;
const configuredApiBase = String(import.meta.env.VITE_API_URL || "").trim();
const apiBase = resolveApiBase(configuredApiBase, import.meta.env.PROD);
const API = axios.create({
  baseURL: apiBase,
  timeout: 30000,
});

if (import.meta.env.PROD && !configuredApiBase) {
  console.warn(
    `VITE_API_URL is not set; using the configured production API host: ${apiBase}`,
  );
}

API.interceptors.request.use((req) => {
  const token = getToken();
  req.headers = req.headers || {};

  if (token) {
    req.headers.Authorization = `Bearer ${token}`;
    req._authToken = token;
  }

  if (isDev) {
    console.debug("[API REQUEST]", {
      method: req.method,
      baseURL: req.baseURL,
      url: req.url,
      fullUrl: `${req.baseURL || ""}${req.url || ""}`,
      tokenPresent: Boolean(token),
      authHeader: req.headers.Authorization ? "Bearer ****" : null,
    });
  }

  return req;
});

API.interceptors.response.use(
  (response) => {
    if (isDev) {
      console.debug("[API RESPONSE]", {
        method: response.config?.method,
        url: response.config?.url,
        status: response.status,
      });
    }
    return response;
  },
  (error) => {
    const status = error.response?.status;
    if (isDev) {
      const isTransientNetworkError =
        !status &&
        (error.code === "ERR_NETWORK" ||
          error.code === "ERR_CANCELED" ||
          error.message === "Network Error" ||
          axios.isCancel(error));
      const logPayload = {
        method: error.config?.method,
        url: error.config?.url,
        status,
        data: error.response?.data,
      };
      if (error.config?.suppressNetworkLog && isTransientNetworkError) {
        console.debug("[API BACKGROUND POLL]", logPayload);
      } else if (!status || status >= 500) {
        console.error("[API ERROR]", logPayload);
      } else {
        console.debug("[API RESPONSE]", logPayload);
      }
    }
    const url = error.config?.url || "";
    const isAuthEntry = url.includes("/auth/login") || url.includes("/auth/register");
    if (error?.response?.status === 401 && !isAuthEntry) {
      const sentToken = error.config?._authToken;
      const currentToken = getToken();
      if (!sentToken || !currentToken || sentToken === currentToken) {
        logout();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
        }
      }
    }
    return Promise.reject(error);
  }
);

export default API;