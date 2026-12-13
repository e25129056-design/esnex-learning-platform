export const DEFAULT_PRODUCTION_API_BASE =
  "https://esnex-learning-platform.onrender.com/api";

export function resolveApiBase(configuredApiUrl, isProduction) {
  const configured = String(configuredApiUrl || "").trim();
  if (!configured) {
    return isProduction ? DEFAULT_PRODUCTION_API_BASE : "/api";
  }

  if (isProduction && !/^https:\/\//i.test(configured)) {
    return DEFAULT_PRODUCTION_API_BASE;
  }

  const normalized = configured.replace(/\/+$/, "");
  const apiBase = normalized.replace(/(?:\/api)+$/i, "/api");
  return /\/api$/i.test(apiBase) ? apiBase : `${apiBase}/api`;
}
