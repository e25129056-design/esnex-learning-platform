"use strict";

const cors = require("cors");

const PRODUCTION_FRONTEND_ORIGIN = "https://esnexlearning.netlify.app";

const CORS_ALLOWED_METHODS = [
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
];

const CORS_ALLOWED_HEADERS = [
  "Content-Type",
  "Authorization",
  "Cache-Control",
  "Pragma",
  "X-Requested-With",
];

const CORS_DENIED_MESSAGE = "Origin is not allowed by the ESNEX CORS policy";

function normalizeOrigin(origin) {
  return String(origin || "")
    .trim()
    .replace(/\/+$/, "");
}

function buildAllowedOrigins(env = process.env) {
  const configuredOrigins = [
    env.FRONTEND_URL,
    PRODUCTION_FRONTEND_ORIGIN,
    ...String(env.CORS_ORIGINS || "").split(","),
  ]
    .map(normalizeOrigin)
    .filter(Boolean);

  return new Set(configuredOrigins);
}

function createCorsMiddleware(env = process.env) {
  const allowedOrigins = buildAllowedOrigins(env);
  const isProduction =
    String(env.NODE_ENV || "").trim().toLowerCase() === "production";

  return cors((req, callback) => {
    const origin = req.headers.origin;
    const normalizedOrigin = normalizeOrigin(origin);
    const hostHeader = String(
      req.headers["x-forwarded-host"] || req.headers.host || "",
    )
      .split(",")[0]
      .trim();

    const isSameOrigin = Boolean(
      normalizedOrigin &&
        hostHeader &&
        (normalizedOrigin === `https://${hostHeader}` ||
          normalizedOrigin === `http://${hostHeader}`),
    );
    const isLocalDevOrigin =
      !isProduction &&
      Boolean(
        normalizedOrigin &&
          /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalizedOrigin),
      );
    const isAllowed =
      !origin ||
      isSameOrigin ||
      isLocalDevOrigin ||
      allowedOrigins.has(normalizedOrigin);

    callback(
      isAllowed ? null : new Error(CORS_DENIED_MESSAGE),
      {
        origin: isAllowed ? normalizedOrigin || false : false,
        credentials: false,
        methods: CORS_ALLOWED_METHODS,
        allowedHeaders: CORS_ALLOWED_HEADERS,
        optionsSuccessStatus: 204,
        preflightContinue: false,
      },
    );
  });
}

module.exports = {
  PRODUCTION_FRONTEND_ORIGIN,
  CORS_ALLOWED_METHODS,
  CORS_ALLOWED_HEADERS,
  CORS_DENIED_MESSAGE,
  buildAllowedOrigins,
  createCorsMiddleware,
};
