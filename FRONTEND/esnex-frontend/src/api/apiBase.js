export const DEFAULT_PRODUCTION_API_BASE = "/api";

export function resolveApiBase(configuredApiUrl, isProduction) {
  const configured = String(configuredApiUrl || "").trim();
  if (!configured || configured === "/api") {
    return "/api";
  }

  if (isProduction && !/^https:\/\//i.test(configured)) {
    return "/api";
  }

  const normalized = configured.replace(/\/+$/, "");
  const apiBase = normalized.replace(/(?:\/api)+$/i, "/api");
  return /\/api$/i.test(apiBase) ? apiBase : `${apiBase}/api`;
}
