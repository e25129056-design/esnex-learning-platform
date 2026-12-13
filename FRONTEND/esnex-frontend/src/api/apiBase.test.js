import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";
import {
  DEFAULT_PRODUCTION_API_BASE,
  resolveApiBase,
} from "./apiBase.js";

test("uses the relative API path in development", () => {
  assert.equal(resolveApiBase("", false), "/api");
});

test("uses the Render API as the production fallback", () => {
  assert.equal(resolveApiBase("", true), DEFAULT_PRODUCTION_API_BASE);
});

test("does not use a relative API URL in production", () => {
  assert.equal(resolveApiBase("/api", true), DEFAULT_PRODUCTION_API_BASE);
});

test("does not use an insecure HTTP API URL in production", () => {
  assert.equal(
    resolveApiBase("http://127.0.0.1:5001/api", true),
    DEFAULT_PRODUCTION_API_BASE,
  );
});

test("adds the API prefix to a backend origin", () => {
  assert.equal(
    resolveApiBase("https://esnex-learning-platform.onrender.com/", true),
    "https://esnex-learning-platform.onrender.com/api",
  );
});

test("preserves an existing API prefix without duplication", () => {
  assert.equal(
    resolveApiBase("https://backend.example/api/api/", true),
    "https://backend.example/api",
  );
});

test("resolves existing auth endpoint paths under the backend API prefix", () => {
  const baseURL = resolveApiBase(
    "https://esnex-learning-platform.onrender.com",
    true,
  );
  assert.equal(
    axios.getUri({ baseURL, url: "/auth/login" }),
    "https://esnex-learning-platform.onrender.com/api/auth/login",
  );
});
