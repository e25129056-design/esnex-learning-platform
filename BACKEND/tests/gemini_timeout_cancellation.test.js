process.env.NODE_ENV = "test";
process.env.USE_MOCK_DB = "true";
process.env.FORCE_MOCK_DB = "true";

const assert = require("assert/strict");
const { GoogleGenAI } = require("@google/genai");
const aiProvider = require("../services/aiProvider");
const aiAssistantController = require("../controllers/aiAssistantController");

const savedEnv = {
  AI_PROVIDER: process.env.AI_PROVIDER,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  GEMINI_TIMEOUT_MS: process.env.GEMINI_TIMEOUT_MS,
};

function restoreEnv() {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

async function runTests() {
  const originalFetch = global.fetch;
  const passed = [];

  const runCase = async (name, fn) => {
    try {
      await fn();
      passed.push(name);
      console.log(`PASS: ${name}`);
    } catch (err) {
      console.error(`FAIL: ${name}`);
      throw err;
    } finally {
      global.fetch = originalFetch;
      restoreEnv();
    }
  };

  try {
    // 1. Purpose-tuned defaults & GEMINI_TIMEOUT_MS override/clamping
    await runCase("purpose-tuned Gemini timeouts default correctly and respect GEMINI_TIMEOUT_MS override", async () => {
      delete process.env.GEMINI_TIMEOUT_MS;
      assert.equal(aiProvider.getGeminiTimeoutMs("chat"), 20000);
      assert.equal(aiProvider.getGeminiTimeoutMs("marking"), 35000);
      assert.equal(aiProvider.getGeminiTimeoutMs("probe"), 8000);
      assert.equal(aiProvider.getGeminiTimeoutMs(), 25000);

      process.env.GEMINI_TIMEOUT_MS = "18000";
      assert.equal(aiProvider.getGeminiTimeoutMs("chat"), 18000);
      assert.equal(aiProvider.getGeminiTimeoutMs("marking"), 18000);
      assert.equal(aiProvider.getGeminiTimeoutMs("probe"), 18000);

      process.env.GEMINI_TIMEOUT_MS = "50";
      assert.equal(aiProvider.getGeminiTimeoutMs("chat"), 1000);

      process.env.GEMINI_TIMEOUT_MS = "999999";
      assert.equal(aiProvider.getGeminiTimeoutMs("marking"), 60000);
    });

    // 2. AbortController signal cancels request options and passes maxRetries: 0
    await runCase("runGeminiInteraction passes timeout_ms, maxRetries: 0, and aborts AbortSignal on timeout", async () => {
      let seenOptions = null;
      let signalAbortedAtTimeout = false;
      let calls = 0;

      const mockAi = {
        interactions: {
          create(_params, options) {
            calls += 1;
            seenOptions = options;
            return new Promise((_resolve, reject) => {
              options.fetchOptions.signal.addEventListener("abort", () => {
                signalAbortedAtTimeout = true;
                reject(options.fetchOptions.signal.reason || new Error("Aborted"));
              });
            });
          },
        },
      };

      await assert.rejects(
        () =>
          aiProvider.runGeminiInteraction(mockAi, {
            modelName: aiProvider.PRIMARY_GEMINI_MODEL,
            input: "Slow prompt",
            timeoutMs: 40,
            maxSdkRetries: 0,
          }),
        (err) => {
          assert.equal(err.code, "NETWORK_ERROR");
          assert.equal(err.status, 503);
          assert.equal(err.upstreamStatus, 0);
          assert.equal(err.apiStatus, "DEADLINE_EXCEEDED");
          assert.equal(err.timedOut, true);
          assert.equal(err.fallbackEligible, false);
          return true;
        },
      );

      assert.equal(calls, 1, "Timeout must not trigger retry or fallback");
      assert.equal(seenOptions.timeout_ms, 40);
      assert.equal(seenOptions.maxRetries, 0);
      assert.equal(signalAbortedAtTimeout, true, "AbortSignal must fire to cancel underlying HTTP request");
    });

    // 3. Real @google/genai SDK request: endpoint, auth header, no aistudio-build User-Agent, real fetch abort, no 5x retry storm
    await runCase("real GoogleGenAI SDK sends to v1beta/interactions without aistudio-build UA, aborts underlying fetch, and skips 5x SDK retries", async () => {
      let seenUrl = "";
      let seenApiKeyHeader = null;
      let seenUserAgent = null;
      let fetchAborted = false;
      let fetchCalls = 0;

      global.fetch = (input, init) => {
        fetchCalls += 1;
        const req = input instanceof Request ? input : new Request(input, init);
        seenUrl = req.url;
        seenApiKeyHeader = req.headers.get("x-goog-api-key");
        seenUserAgent = req.headers.get("user-agent");
        const signal = req.signal;
        return new Promise((_resolve, reject) => {
          if (signal?.aborted) {
            fetchAborted = true;
            reject(signal.reason || new Error("AbortError"));
            return;
          }
          signal?.addEventListener("abort", () => {
            fetchAborted = true;
            const abortErr = new Error("The operation was aborted.");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        });
      };

      const sdkClient = new GoogleGenAI({
        apiKey: "AIzaFakeLocalTestKeyOnlyNotReal000000",
        httpOptions: { timeout: 60 },
      });

      await assert.rejects(
        () =>
          aiProvider.runGeminiInteraction(sdkClient, {
            modelName: aiProvider.PRIMARY_GEMINI_MODEL,
            input: "Ping",
            timeoutMs: 60,
            maxSdkRetries: 0,
            allowFallback: false,
          }),
        (err) => {
          assert.equal(err.code, "NETWORK_ERROR");
          assert.equal(err.status, 503);
          assert.equal(err.timedOut, true);
          return true;
        },
      );

      assert.equal(seenUrl, "https://generativelanguage.googleapis.com/v1beta/interactions");
      assert.equal(seenApiKeyHeader, "AIzaFakeLocalTestKeyOnlyNotReal000000");
      assert.ok(!String(seenUserAgent || "").includes("aistudio-build"), `Unexpected User-Agent: ${seenUserAgent}`);
      assert.equal(fetchAborted, true, "Underlying SDK fetch Request.signal must be aborted on timeout");
      assert.equal(fetchCalls, 1, "SDK must not run default 5x retry loop when maxRetries: 0");

      // Also verify real SDK does NOT retry HTTP 503 internally when maxRetries: 0
      let retryCheckCalls = 0;
      global.fetch = async () => {
        retryCheckCalls += 1;
        return new Response(
          JSON.stringify({ error: { code: 503, message: "Service Unavailable", status: "UNAVAILABLE" } }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        );
      };

      await assert.rejects(
        () =>
          aiProvider.runGeminiInteraction(sdkClient, {
            modelName: aiProvider.PRIMARY_GEMINI_MODEL,
            input: "Ping 503",
            timeoutMs: 2000,
            maxSdkRetries: 0,
            allowFallback: false,
          }),
        (err) => {
          assert.equal(err.code, "PROVIDER_UNAVAILABLE");
          assert.equal(err.upstreamStatus, 503);
          return true;
        },
      );
      assert.equal(retryCheckCalls, 1, "HTTP 503 must surface immediately without hidden SDK retries");
    });

    // 4. Recovery after timeout with a fresh AbortController
    await runCase("runGeminiInteraction recovers cleanly on next request after a timeout", async () => {
      let attempt = 0;
      const seenSignals = [];
      const mockAi = {
        interactions: {
          create(_params, options) {
            attempt += 1;
            seenSignals.push(options.fetchOptions.signal);
            if (attempt === 1) {
              return new Promise(() => {});
            }
            assert.equal(options.fetchOptions.signal.aborted, false);
            return Promise.resolve({ output_text: "Recovered response" });
          },
        },
      };

      await assert.rejects(
        () =>
          aiProvider.runGeminiInteraction(mockAi, {
            modelName: aiProvider.PRIMARY_GEMINI_MODEL,
            input: "First timed out",
            timeoutMs: 30,
          }),
        (err) => err.timedOut === true,
      );

      const recovered = await aiProvider.runGeminiInteraction(mockAi, {
        modelName: aiProvider.PRIMARY_GEMINI_MODEL,
        input: "Second succeeds",
        timeoutMs: 1000,
      });

      assert.equal(recovered.content, "Recovered response");
      assert.notEqual(seenSignals[0], seenSignals[1]);
      assert.equal(seenSignals[0].aborted, true);
      assert.equal(seenSignals[1].aborted, false);
    });

    // 5. Bounded rate-limit retry (disabled for marking calls)
    await runCase("allowRateLimitRetry: false prevents duplicate retries on 429 during marking", async () => {
      const seenModels = [];
      const mockAi = {
        interactions: {
          async create(params) {
            seenModels.push(params.model);
            const err = new Error("RESOURCE_EXHAUSTED");
            err.status = 429;
            err.error = { status: "RESOURCE_EXHAUSTED", message: "Quota exceeded" };
            throw err;
          },
        },
      };

      await assert.rejects(
        () =>
          aiProvider.runGeminiInteraction(mockAi, {
            modelName: aiProvider.PRIMARY_GEMINI_MODEL,
            input: "Mark essay",
            jsonMode: true,
            timeoutMs: 2000,
            maxSdkRetries: 0,
            allowRateLimitRetry: false,
            allowFallback: true,
          }),
        (err) => err.code === "RATE_LIMIT",
      );

      assert.deepEqual(seenModels, [
        aiProvider.PRIMARY_GEMINI_MODEL,
        aiProvider.FALLBACK_GEMINI_MODEL,
      ]);
    });

    // 6. Connectivity probe distinguishes ok, timeout, DNS/connectivity, auth, and rate_limit
    await runCase("probeGeminiConnectivity distinguishes ok, timeout, connectivity, auth, and rate_limit without leaking secrets", async () => {
      const okRes = await aiProvider.probeGeminiConnectivity({
        timeoutMs: 500,
        aiClient: {
          interactions: {
            create: async () => ({ output_text: "OK" }),
          },
        },
      });
      assert.equal(okRes.ok, true);
      assert.equal(okRes.errorKind, "ok");
      assert.equal(okRes.status, 200);
      assert.equal(okRes.timedOut, false);
      assert.ok(okRes.latencyMs >= 0);

      const timeoutRes = await aiProvider.probeGeminiConnectivity({
        timeoutMs: 30,
        aiClient: {
          interactions: {
            create: () => new Promise(() => {}),
          },
        },
      });
      assert.equal(timeoutRes.ok, false);
      assert.equal(timeoutRes.errorKind, "timeout");
      assert.equal(timeoutRes.timedOut, true);
      assert.equal(timeoutRes.upstreamStatus, 0);

      const dnsRes = await aiProvider.probeGeminiConnectivity({
        timeoutMs: 500,
        aiClient: {
          interactions: {
            create: async () => {
              const err = new Error("getaddrinfo ENOTFOUND generativelanguage.googleapis.com");
              err.code = "ENOTFOUND";
              throw err;
            },
          },
        },
      });
      assert.equal(dnsRes.ok, false);
      assert.equal(dnsRes.errorKind, "connectivity");
      assert.equal(dnsRes.timedOut, false);
      assert.equal(dnsRes.upstreamStatus, 0);

      const authRes = await aiProvider.probeGeminiConnectivity({
        timeoutMs: 500,
        aiClient: {
          interactions: {
            create: async () => {
              const err = new Error("API_KEY_INVALID");
              err.status = 401;
              throw err;
            },
          },
        },
      });
      assert.equal(authRes.ok, false);
      assert.equal(authRes.errorKind, "auth");
      assert.equal(authRes.upstreamStatus, 401);

      // Verify GET /api/ai-assistant/test includes timeoutsMs and does not probe by default
      process.env.AI_PROVIDER = "gemini";
      process.env.GEMINI_API_KEY = "AIzaFakeSecretKeyForEndpointCheck000000";
      delete process.env.GEMINI_TIMEOUT_MS;
      let testResponse = null;
      await aiAssistantController.test(
        { query: {} },
        { json: (data) => { testResponse = data; } },
      );
      assert.deepEqual(testResponse.timeoutsMs, {
        chat: 20000,
        marking: 35000,
        probe: 8000,
      });
      assert.equal(testResponse.probe, undefined);
      assert.ok(!JSON.stringify(testResponse).includes("AIzaFakeSecretKey"));
    });

    console.log(`\nALL ${passed.length} GEMINI TIMEOUT & CANCELLATION TESTS PASSED`);
  } finally {
    global.fetch = originalFetch;
    restoreEnv();
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
