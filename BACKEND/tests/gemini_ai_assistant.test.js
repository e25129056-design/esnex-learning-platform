process.env.NODE_ENV = "test";
process.env.USE_MOCK_DB = "true";
process.env.FORCE_MOCK_DB = "true";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const { getModel } = require("../config/adapter");
const { sanitizeEnvValue } = require("../utils/envSanitizer");
const aiProvider = require("../services/aiProvider");
const aiAssistantController = require("../controllers/aiAssistantController");
const aiAssistantRoutes = require("../routes/aiAssistantRoutes");
const { protect, adminOnly } = require("../middleware/authMiddleware");

const COLLECTIONS_DIR = path.join(__dirname, "..", "collections");
const SNAPSHOT_FILES = ["users.json"];
const snapshots = {};
for (const file of SNAPSHOT_FILES) {
  const fullPath = path.join(COLLECTIONS_DIR, file);
  snapshots[file] = fs.existsSync(fullPath)
    ? fs.readFileSync(fullPath, "utf8")
    : null;
}

function restoreCollections() {
  for (const file of SNAPSHOT_FILES) {
    const fullPath = path.join(COLLECTIONS_DIR, file);
    if (snapshots[file] === null) {
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    } else {
      fs.writeFileSync(fullPath, snapshots[file], "utf8");
    }
  }
}

const FORBIDDEN_STUDENT_PATTERNS = [
  /GEMINI_API_KEY/i,
  /GROQ_API_KEY/i,
  /OPENAI_API_KEY/i,
  /GOOGLE_API_KEY/i,
  /GEMINI_MODEL/i,
  /GROQ_MODEL/i,
  /Settings\s*>\s*Secrets/i,
  /environment variable/i,
  /AIza[0-9A-Za-z_-]{6,}/,
  /gsk_[0-9A-Za-z_-]{6,}/,
  /sk-[0-9A-Za-z_-]{6,}/,
  /Bearer\s+[A-Za-z0-9._~+/=-]+/i,
];

function assertStudentSafeMessage(message, contextLabel) {
  const text = String(message || "");
  assert.ok(text.length > 0, `${contextLabel}: expected non-empty error message`);
  for (const pattern of FORBIDDEN_STUDENT_PATTERNS) {
    assert.ok(
      !pattern.test(text),
      `${contextLabel}: student-facing message leaked internal pattern ${pattern}: "${text}"`,
    );
  }
}

function createMockReqRes(options = {}) {
  const req = {
    method: options.method || "GET",
    url: options.url || "/",
    ip: options.ip || "127.0.0.1",
    connection: { remoteAddress: "127.0.0.1" },
    params: options.params || {},
    query: options.query || {},
    body: options.body || {},
    user: options.user,
    headers: options.headers || {},
  };

  const res = {
    statusCode: 200,
    headers: {},
    data: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    set(key, val) {
      this.headers[key] = val;
      return this;
    },
    json(payload) {
      this.data = payload;
      return this;
    },
  };

  return { req, res };
}

async function run() {
  await connectDB();

  const savedEnv = {
    AI_PROVIDER: process.env.AI_PROVIDER,
    FORCE_AI_PROVIDER: process.env.FORCE_AI_PROVIDER,
    ALLOW_GROQ_FALLBACK: process.env.ALLOW_GROQ_FALLBACK,
    ALLOW_LEGACY_AI_PROVIDER: process.env.ALLOW_LEGACY_AI_PROVIDER,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GROQ_MODEL: process.env.GROQ_MODEL,
  };

  const clearAiEnv = () => {
    for (const k of Object.keys(savedEnv)) {
      delete process.env[k];
    }
  };

  const restoreEnv = () => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };

  const results = [];
  const record = async (name, fn) => {
    clearAiEnv();
    try {
      await fn();
      console.log(`PASS: ${name}`);
      results.push({ name, ok: true });
    } catch (err) {
      console.error(`FAIL: ${name} -> ${err.stack || err.message}`);
      results.push({ name, ok: false, error: err.message });
    } finally {
      clearAiEnv();
    }
  };

  const origConsoleError = console.error;
  const origConsoleLog = console.log;

  try {
    await record("AI_PROVIDER=gemini selects Gemini even when GROQ_API_KEY is configured", async () => {
      process.env.AI_PROVIDER = "gemini";
      process.env.GEMINI_API_KEY = "test-gemini-sample-key-value-001";
      process.env.GROQ_API_KEY = "test-groq-sample-key-value-001";
      assert.strictEqual(aiProvider.getActiveProvider(), "gemini");
      assert.strictEqual(aiProvider.getEffectiveModel(), aiProvider.PRIMARY_GEMINI_MODEL);

      // Without Gemini key and without ALLOW_GROQ_FALLBACK=true, still must not silently switch to Groq
      delete process.env.GEMINI_API_KEY;
      assert.strictEqual(aiProvider.getActiveProvider(), "gemini");

      // Only explicit ALLOW_GROQ_FALLBACK=true allows fallback when Gemini key is absent
      process.env.ALLOW_GROQ_FALLBACK = "true";
      assert.strictEqual(aiProvider.getActiveProvider(), "groq");

      // Even with ALLOW_GROQ_FALLBACK=true, if Gemini key exists, Gemini remains selected
      process.env.GEMINI_API_KEY = "test-gemini-sample-key-value-002";
      assert.strictEqual(aiProvider.getActiveProvider(), "gemini");
    });

    await record("Explicit AI_PROVIDER=groq selects Groq and OpenAI requires opt-in", async () => {
      process.env.AI_PROVIDER = "groq";
      process.env.GROQ_API_KEY = "test-groq-sample-key-value-003";
      process.env.GEMINI_API_KEY = "test-gemini-sample-key-value-003";
      assert.strictEqual(aiProvider.getActiveProvider(), "groq");
      assert.strictEqual(aiProvider.getEffectiveModel(), aiProvider.PRIMARY_GROQ_MODEL);

      process.env.AI_PROVIDER = "openai";
      assert.strictEqual(aiProvider.getActiveProvider(), "gemini");

      process.env.ALLOW_LEGACY_AI_PROVIDER = "true";
      assert.strictEqual(aiProvider.getActiveProvider(), "openai");
    });

    await record("API key normalization strips Bearer prefix, whitespace, quotes, and variable prefix without arbitrary length rejection", async () => {
      assert.strictEqual(
        sanitizeEnvValue('  "Bearer sample-key-123"  ', "GEMINI_API_KEY"),
        "sample-key-123",
      );
      assert.strictEqual(
        sanitizeEnvValue("GEMINI_API_KEY='bearer   short-ok'", "GEMINI_API_KEY"),
        "short-ok",
      );

      process.env.GEMINI_API_KEY = "  Bearer sample-gemini-key-abc  ";
      assert.strictEqual(aiProvider.resolveGeminiApiKey(), "sample-gemini-key-abc");

      // Short non-placeholder key must not be rejected solely by length
      process.env.GEMINI_API_KEY = "valid12key";
      assert.strictEqual(aiProvider.resolveGeminiApiKey(), "valid12key");

      // Opaque key containing words like "your" or "example" in the middle must not be rejected
      process.env.GEMINI_API_KEY = "AIzaSyAbc_your_example_999999";
      assert.strictEqual(aiProvider.resolveGeminiApiKey(), "AIzaSyAbc_your_example_999999");

      // Clear placeholders are rejected
      process.env.GEMINI_API_KEY = "your_gemini_api_key_here";
      assert.strictEqual(aiProvider.resolveGeminiApiKey(), null);
      process.env.GEMINI_API_KEY = "<paste-key>";
      assert.strictEqual(aiProvider.resolveGeminiApiKey(), null);
    });

    await record("Gemini error classification distinguishes 401, 403 permission, billing/quota, rate limit, model access/unavailable, network, and other errors", async () => {
      const invalid401 = aiProvider.classifyGeminiError({
        status: 401,
        message: "Request had invalid authentication credentials.",
      });
      assert.strictEqual(invalid401.code, "INVALID_API_KEY");
      assert.strictEqual(invalid401.upstreamStatus, 401);
      assert.strictEqual(invalid401.fallbackEligible, false);
      assertStudentSafeMessage(invalid401.message, "invalid401");

      const invalid400 = aiProvider.classifyGeminiError({
        status: 400,
        message: "API key not valid. Please pass a valid API key. (API_KEY_INVALID)",
      });
      assert.strictEqual(invalid400.code, "INVALID_API_KEY");
      assert.strictEqual(invalid400.fallbackEligible, false);

      const perm403 = aiProvider.classifyGeminiError({
        status: 403,
        error: { status: "PERMISSION_DENIED", message: "Requests from this IP address are blocked." },
      });
      assert.strictEqual(perm403.code, "PERMISSION_DENIED");
      assert.strictEqual(perm403.upstreamStatus, 403);
      assert.strictEqual(perm403.fallbackEligible, false);
      assert.notStrictEqual(perm403.code, "BILLING_OR_QUOTA_ERROR");
      assertStudentSafeMessage(perm403.message, "perm403");

      const apiDisabled403 = aiProvider.classifyGeminiError({
        status: 403,
        message: "Generative Language API has not been used in project 123456 before or it is disabled.",
      });
      assert.strictEqual(apiDisabled403.code, "PERMISSION_DENIED");
      assert.strictEqual(apiDisabled403.fallbackEligible, false);

      const billing403 = aiProvider.classifyGeminiError({
        status: 403,
        message: "The free tier is not available in your region. Please enable billing at https://aistudio.google.com/billing.",
      });
      assert.strictEqual(billing403.code, "BILLING_OR_QUOTA_ERROR");
      assert.strictEqual(billing403.fallbackEligible, false);
      assertStudentSafeMessage(billing403.message, "billing403");

      const quota429 = aiProvider.classifyGeminiError({
        status: 429,
        error: { status: "RESOURCE_EXHAUSTED", message: "Quota exceeded for metric." },
      });
      assert.strictEqual(quota429.code, "RATE_LIMIT");
      assert.strictEqual(quota429.status, 429);
      assert.strictEqual(quota429.fallbackEligible, true);
      assertStudentSafeMessage(quota429.message, "quota429");

      const modelAccess403 = aiProvider.classifyGeminiError({
        status: 403,
        message: "Caller does not have access to model gemini-4-hydrogen.",
      });
      assert.strictEqual(modelAccess403.code, "MODEL_ACCESS_ERROR");
      assert.strictEqual(modelAccess403.fallbackEligible, true);
      assertStudentSafeMessage(modelAccess403.message, "modelAccess403");

      const model404 = aiProvider.classifyGeminiError({
        status: 404,
        message: "Model gemini-4-hydrogen not found.",
      });
      assert.strictEqual(model404.code, "MODEL_UNAVAILABLE");
      assert.strictEqual(model404.fallbackEligible, true);
      assertStudentSafeMessage(model404.message, "model404");

      const networkErr = aiProvider.classifyGeminiError({
        code: "ETIMEDOUT",
        message: "request timed out",
      });
      assert.strictEqual(networkErr.code, "NETWORK_ERROR");
      assert.strictEqual(networkErr.fallbackEligible, false);
      assertStudentSafeMessage(networkErr.message, "networkErr");

      const otherErr = aiProvider.classifyGeminiError({
        status: 500,
        message: "Internal error involving GEMINI_API_KEY and Settings > Secrets",
      });
      assert.strictEqual(otherErr.code, "PROVIDER_ERROR");
      assert.strictEqual(otherErr.fallbackEligible, false);
      assertStudentSafeMessage(otherErr.message, "otherErr");
    });

    await record("Invalid Gemini credentials, permission errors, and billing errors do not trigger fallback", async () => {
      for (const scenario of [
        { err: { status: 401, message: "Invalid API key" }, expectedCode: "INVALID_API_KEY" },
        { err: { status: 403, message: "Requests from referer are blocked (PERMISSION_DENIED)" }, expectedCode: "PERMISSION_DENIED" },
        { err: { status: 403, message: "Billing is not enabled for this project" }, expectedCode: "BILLING_OR_QUOTA_ERROR" },
        { err: { code: "ECONNREFUSED", message: "connect ECONNREFUSED" }, expectedCode: "NETWORK_ERROR" },
      ]) {
        const calls = [];
        const fakeAi = {
          interactions: {
            create: async (params) => {
              calls.push(params.model);
              throw scenario.err;
            },
          },
        };
        await assert.rejects(
          () =>
            aiProvider.runGeminiInteraction(fakeAi, {
              modelName: aiProvider.PRIMARY_GEMINI_MODEL,
              input: "Hello",
            }),
          (e) => e.code === scenario.expectedCode,
        );
        assert.strictEqual(
          calls.length,
          1,
          `${scenario.expectedCode} must not retry or fall back (got calls: ${JSON.stringify(calls)})`,
        );
      }
    });

    await record("Eligible model errors fall back cleanly to FALLBACK_GEMINI_MODEL and omit sampling params on gemini-4/helium", async () => {
      const seenParams = [];
      const fakeAi = {
        interactions: {
          create: async (params) => {
            seenParams.push(params);
            if (params.model === aiProvider.PRIMARY_GEMINI_MODEL) {
              const err = new Error("Model not found");
              err.status = 404;
              throw err;
            }
            return { output_text: "Fallback model response" };
          },
        },
      };

      const res = await aiProvider.runGeminiInteraction(fakeAi, {
        modelName: aiProvider.PRIMARY_GEMINI_MODEL,
        input: "Explain WASSCE essay structure",
        temperature: 0.7,
        maxTokens: 1000,
      });

      assert.strictEqual(res.content, "Fallback model response");
      assert.strictEqual(res.provider, "gemini-fallback");
      assert.strictEqual(res.model, aiProvider.FALLBACK_GEMINI_MODEL);
      assert.deepStrictEqual(
        seenParams.map((p) => p.model),
        [aiProvider.PRIMARY_GEMINI_MODEL, aiProvider.FALLBACK_GEMINI_MODEL],
      );
      assert.strictEqual(seenParams[0].generation_config.temperature, undefined);
      assert.strictEqual(seenParams[0].generation_config.thinking_level, "low");

      // gemini-helium also omits sampling params
      const heliumParams = [];
      await aiProvider.runGeminiInteraction(
        {
          interactions: {
            create: async (params) => {
              heliumParams.push(params);
              return { output_text: "Helium OK" };
            },
          },
        },
        { modelName: "gemini-helium", input: "Hi", temperature: 0.5 },
      );
      assert.strictEqual(heliumParams[0].generation_config.temperature, undefined);
    });

    await record("Student-facing error formatter and controller never expose secret names or internal config details", async () => {
      const User = getModel("User");
      const studentId = String(new mongoose.Types.ObjectId());
      await User.create({
        _id: studentId,
        name: "Test Student",
        email: "safe-errors@esnex.test",
        password: "hashed_password_placeholder",
        role: "student",
      });

      const unsafeInputs = [
        { code: "AI_PROVIDER_NOT_CONFIGURED", message: "Set GEMINI_API_KEY in Settings > Secrets" },
        { code: "INVALID_API_KEY", message: "Invalid GEMINI_API_KEY: AIzaSySecretValue123456" },
        { code: "PERMISSION_DENIED", message: "PERMISSION_DENIED on project 999 for GROQ_API_KEY" },
        { code: "BILLING_OR_QUOTA_ERROR", message: "Check aistudio.google.com/billing for GEMINI_API_KEY" },
        { code: "MODEL_UNAVAILABLE", message: "Check GEMINI_MODEL in backend environment variables" },
        { code: "PROVIDER_ERROR", message: "Upstream Bearer AIzaSySecretValue123456 failed" },
        "Raw internal failure referencing OPENAI_API_KEY and Settings > Secrets",
      ];
      for (const sample of unsafeInputs) {
        assertStudentSafeMessage(
          aiProvider.formatUserFriendlyAiError(sample),
          `formatUserFriendlyAiError(${typeof sample === "string" ? "string" : sample.code})`,
        );
      }

      // Trigger missing-key path through controller and verify safe JSON response
      process.env.AI_PROVIDER = "gemini";
      console.error = () => {};
      console.log = () => {};
      try {
        const { req, res } = createMockReqRes({
          user: { id: studentId, _id: studentId, role: "student", name: "Test Student" },
          body: { messages: [{ role: "user", content: "Hello tutor" }] },
        });
        await aiAssistantController.chat(req, res);
        assert.strictEqual(res.statusCode, 503);
        assert.strictEqual(res.data.code, "AI_PROVIDER_NOT_CONFIGURED");
        assertStudentSafeMessage(res.data.message, "controller.chat missing key");
        assert.strictEqual(res.data.upstreamMessage, undefined);
        assert.strictEqual(res.data.stack, undefined);
      } finally {
        console.error = origConsoleError;
        console.log = origConsoleLog;
      }
    });

    await record("GET /api/ai-assistant/test stays admin-protected and returns safe diagnostics without secrets", async () => {
      const testLayer = aiAssistantRoutes.stack.find(
        (layer) => layer.route && layer.route.path === "/test" && layer.route.methods.get,
      );
      assert.ok(testLayer, "GET /test route must exist");
      const handlers = testLayer.route.stack.map((s) => s.handle);
      assert.ok(handlers.includes(protect), "GET /test must enforce protect middleware");
      assert.ok(handlers.includes(adminOnly), "GET /test must enforce adminOnly middleware");

      process.env.AI_PROVIDER = "gemini";
      process.env.GEMINI_API_KEY = "  Bearer AIzaTestSecretMustNeverAppear98765  ";
      process.env.GROQ_API_KEY = "gsk_AnotherSecretMustNeverAppear98765";

      const { req, res } = createMockReqRes({
        user: { id: "admin-1", _id: "admin-1", role: "admin", roleString: "admin" },
      });
      await aiAssistantController.test(req, res);

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.data.configured, true);
      assert.strictEqual(res.data.geminiConfigured, true);
      assert.strictEqual(res.data.activeProvider, "gemini");
      assert.strictEqual(res.data.resolvedModel, aiProvider.PRIMARY_GEMINI_MODEL);
      assert.strictEqual(res.data.fallbackConfigured, true);
      assert.strictEqual(res.data.fallbackModel, aiProvider.FALLBACK_GEMINI_MODEL);

      const serialized = JSON.stringify(res.data);
      assert.ok(!serialized.includes("AIzaTestSecretMustNeverAppear98765"));
      assert.ok(!serialized.includes("gsk_AnotherSecretMustNeverAppear98765"));
      assert.ok(!serialized.includes("AIza"));
      assert.ok(!serialized.includes("gsk_"));
      assert.strictEqual(res.data.env, undefined);

      // When Gemini key is absent, configured & geminiConfigured are false
      delete process.env.GEMINI_API_KEY;
      const missingCall = createMockReqRes({
        user: { id: "admin-1", _id: "admin-1", role: "admin", roleString: "admin" },
      });
      await aiAssistantController.test(missingCall.req, missingCall.res);
      assert.strictEqual(missingCall.res.data.configured, false);
      assert.strictEqual(missingCall.res.data.geminiConfigured, false);
      assert.strictEqual(missingCall.res.data.activeProvider, "gemini");
    });

    const failures = results.filter((r) => !r.ok);
    console.log(`\nSummary: ${results.length - failures.length}/${results.length} tests passed.`);
    if (failures.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    console.error = origConsoleError;
    console.log = origConsoleLog;
    restoreEnv();
    restoreCollections();
  }
}

run().catch((err) => {
  console.error("Fatal test error:", err);
  restoreCollections();
  process.exit(1);
});
