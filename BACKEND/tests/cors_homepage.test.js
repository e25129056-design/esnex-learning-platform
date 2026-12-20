"use strict";

const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const {
  PRODUCTION_FRONTEND_ORIGIN,
  CORS_DENIED_MESSAGE,
  createCorsMiddleware,
} = require("../config/cors");

process.env.JWT_SECRET = "cors-homepage-test-secret-32-characters";

let server;
let baseUrl;
let adminToken;
let studentToken;

before(async () => {
  const users = new Map([
    [
      "admin-1",
      {
        _id: "admin-1",
        role: "admin",
        roleString: "admin",
        isBlocked: false,
        tokenVersion: 0,
        name: "Admin User",
        email: "admin@test.local",
      },
    ],
    [
      "student-1",
      {
        _id: "student-1",
        role: "student",
        roleString: "student",
        isBlocked: false,
        tokenVersion: 0,
        name: "Student User",
        email: "student@test.local",
      },
    ],
  ]);

  const adapter = require("../config/adapter");
  adapter.getModel = (name) => {
    if (name === "User") {
      return {
        findById: (id) => {
          const doc = users.get(String(id)) || null;
          return {
            select: async () => doc,
            then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
          };
        },
      };
    }
    if (name === "HomepageSettings") {
      return {
        findOne: () => ({
          sort: async () => ({
            heroTitle: "Prepare for WASSCE",
            updatedAt: new Date().toISOString(),
          }),
        }),
      };
    }
    throw new Error(`Unexpected model lookup in cors_homepage.test.js: ${name}`);
  };

  adminToken = jwt.sign(
    { id: "admin-1", role: "admin", tokenVersion: 0 },
    process.env.JWT_SECRET,
  );
  studentToken = jwt.sign(
    { id: "student-1", role: "student", tokenVersion: 0 },
    process.env.JWT_SECRET,
  );

  const homepageRoutes = require("../routes/homepageRoutes");
  const { protect, adminOnly } = require("../middleware/authMiddleware");

  const app = express();
  const corsMiddleware = createCorsMiddleware({
    NODE_ENV: "production",
    FRONTEND_URL: PRODUCTION_FRONTEND_ORIGIN,
    CORS_ORIGINS: PRODUCTION_FRONTEND_ORIGIN,
  });

  app.use(corsMiddleware);
  app.options(/.*/, corsMiddleware);
  app.use(express.json());
  app.use("/api/homepage", homepageRoutes);
  app.get("/api/protected-admin-check", protect, adminOnly, (req, res) => {
    res.json({ ok: true });
  });

  app.use((err, req, res, _next) => {
    const status = err && err.message === CORS_DENIED_MESSAGE ? 403 : 500;
    res.status(status).json({
      message: status === 403 ? "Request origin is not allowed" : "Internal Server Error",
    });
  });

  server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});

test("OPTIONS /api/homepage allows production origin and required request headers", async () => {
  const res = await fetch(`${baseUrl}/api/homepage`, {
    method: "OPTIONS",
    headers: {
      Origin: PRODUCTION_FRONTEND_ORIGIN,
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers":
        "authorization, cache-control, content-type, pragma, x-requested-with",
    },
  });

  assert.equal(res.status, 204);
  assert.equal(
    res.headers.get("access-control-allow-origin"),
    PRODUCTION_FRONTEND_ORIGIN,
  );
  assert.notEqual(res.headers.get("access-control-allow-origin"), "*");
  assert.equal(res.headers.get("access-control-allow-credentials"), null);

  const allowHeaders = String(res.headers.get("access-control-allow-headers") || "")
    .toLowerCase()
    .split(",")
    .map((h) => h.trim());
  for (const requiredHeader of [
    "content-type",
    "authorization",
    "cache-control",
    "pragma",
    "x-requested-with",
  ]) {
    assert.ok(
      allowHeaders.includes(requiredHeader),
      `Expected ${requiredHeader} in Access-Control-Allow-Headers, got: ${allowHeaders.join(", ")}`,
    );
  }
});

test("OPTIONS preflight runs before auth middleware on protected admin routes", async () => {
  const res = await fetch(`${baseUrl}/api/protected-admin-check`, {
    method: "OPTIONS",
    headers: {
      Origin: PRODUCTION_FRONTEND_ORIGIN,
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "authorization, cache-control",
    },
  });

  assert.equal(res.status, 204);
  assert.equal(
    res.headers.get("access-control-allow-origin"),
    PRODUCTION_FRONTEND_ORIGIN,
  );
});

test("rejects unauthorized origins on both OPTIONS preflight and GET /api/homepage", async () => {
  const evilOrigin = "https://unauthorized.example";

  const preflightRes = await fetch(`${baseUrl}/api/homepage`, {
    method: "OPTIONS",
    headers: {
      Origin: evilOrigin,
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "cache-control, authorization",
    },
  });
  assert.equal(preflightRes.status, 403);
  assert.equal(preflightRes.headers.get("access-control-allow-origin"), null);

  const getRes = await fetch(`${baseUrl}/api/homepage`, {
    method: "GET",
    headers: {
      Origin: evilOrigin,
      "Cache-Control": "no-cache",
    },
  });
  assert.equal(getRes.status, 403);
  assert.equal(getRes.headers.get("access-control-allow-origin"), null);
});

test("rejects localhost origins in production mode", async () => {
  const res = await fetch(`${baseUrl}/api/homepage`, {
    method: "OPTIONS",
    headers: {
      Origin: "http://localhost:3000",
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "cache-control",
    },
  });
  assert.equal(res.status, 403);
  assert.equal(res.headers.get("access-control-allow-origin"), null);
});

test("allows authenticated GET /api/homepage with Cache-Control from production origin", async () => {
  const res = await fetch(`${baseUrl}/api/homepage`, {
    method: "GET",
    headers: {
      Origin: PRODUCTION_FRONTEND_ORIGIN,
      Authorization: `Bearer ${adminToken}`,
      "Cache-Control": "no-cache",
    },
  });

  assert.equal(res.status, 200);
  assert.equal(
    res.headers.get("access-control-allow-origin"),
    PRODUCTION_FRONTEND_ORIGIN,
  );
  assert.notEqual(res.headers.get("access-control-allow-origin"), "*");
  const body = await res.json();
  assert.equal(body.homepage.heroTitle, "Prepare for WASSCE");
});

test("keeps PUT /api/homepage protected for admin users only", async () => {
  const unauthRes = await fetch(`${baseUrl}/api/homepage`, {
    method: "PUT",
    headers: {
      Origin: PRODUCTION_FRONTEND_ORIGIN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ heroTitle: "Blocked" }),
  });
  assert.equal(unauthRes.status, 401);

  const studentRes = await fetch(`${baseUrl}/api/homepage`, {
    method: "PUT",
    headers: {
      Origin: PRODUCTION_FRONTEND_ORIGIN,
      Authorization: `Bearer ${studentToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ heroTitle: "Blocked" }),
  });
  assert.equal(studentRes.status, 403);
});
