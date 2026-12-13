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
    if (isDev) {
      console.error("[API ERROR]", {
        method: error.config?.method,
        url: error.config?.url,
        status: error.response?.status,
        data: error.response?.data,
      });
    }
    const url = error.config?.url || "";
    if (error?.response?.status === 401 && !url.includes("/auth/login")) {
      logout();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
      }
    }
    return Promise.reject(error);
  }
);

export default API;