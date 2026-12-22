const { GoogleGenAI } = require("@google/genai");
const axios = require("axios");
const { sanitizeEnvValue } = require("../utils/envSanitizer");

const PRIMARY_GROQ_MODEL = "openai/gpt-oss-120b";
const FALLBACK_GROQ_MODEL = "openai/gpt-oss-20b";
const GROQ_CHAT_COMPLETIONS_URL =
  "https://api.groq.com/openai/v1/chat/completions";

const PRIMARY_GEMINI_MODEL = "gemini-4-hydrogen";
const FALLBACK_GEMINI_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_GEMINI_TIMEOUT_MS = 25000;
const DEFAULT_GEMINI_CHAT_TIMEOUT_MS = 20000;
const DEFAULT_GEMINI_MARKING_TIMEOUT_MS = 35000;
const DEFAULT_GEMINI_PROBE_TIMEOUT_MS = 8000;

const getGeminiTimeoutMs = (purpose = "default") => {
  const raw = Number(process.env.GEMINI_TIMEOUT_MS);
  if (Number.isFinite(raw) && raw > 0) {
    return Math.max(1000, Math.min(60000, Math.floor(raw)));
  }
  if (purpose === "chat") return DEFAULT_GEMINI_CHAT_TIMEOUT_MS;
  if (purpose === "marking") return DEFAULT_GEMINI_MARKING_TIMEOUT_MS;
  if (purpose === "probe") return DEFAULT_GEMINI_PROBE_TIMEOUT_MS;
  return DEFAULT_GEMINI_TIMEOUT_MS;
};

const createTimeoutError = (timeoutMs, modelName = null) => {
  const timeoutErr = new Error(
    `Gemini request timed out after ${timeoutMs}ms`,
  );
  timeoutErr.name = "TimeoutError";
  timeoutErr.code = "ETIMEDOUT";
  timeoutErr.apiStatus = "DEADLINE_EXCEEDED";
  timeoutErr.timedOut = true;
  if (modelName) timeoutErr.model = modelName;
  return timeoutErr;
};

const withTimeout = (promise, timeoutMs, modelName = null, controller = null) => {
  const effectiveTimeout = Math.max(1, Number(timeoutMs) || DEFAULT_GEMINI_TIMEOUT_MS);
  let timeoutHandle = null;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutHandle = setTimeout(() => {
      const timeoutErr = createTimeoutError(effectiveTimeout, modelName);
      if (controller && !controller.signal.aborted) {
        try {
          controller.abort(timeoutErr);
        } catch {
          // Ignore abort errors and still reject with timeoutErr
        }
      }
      reject(timeoutErr);
    }, effectiveTimeout);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timeoutHandle !== null) clearTimeout(timeoutHandle);
  });
};

const SAFE_AI_UNAVAILABLE_MESSAGE =
  "The AI assistant is temporarily unavailable. Please try again later.";
const SAFE_AI_NOT_CONFIGURED_MESSAGE =
  "The AI assistant is currently unavailable. Please try again later or contact support.";
const SAFE_AI_RATE_LIMIT_MESSAGE =
  "The AI assistant has reached its temporary usage limit. Please wait a moment and try again later.";
const SAFE_AI_AUTH_MESSAGE =
  "The AI assistant is temporarily unavailable due to a service issue. Please try again later.";
const SAFE_AI_PERMISSION_MESSAGE =
  "The AI assistant is temporarily unavailable due to a service access issue. Please try again later.";
const SAFE_AI_BILLING_QUOTA_MESSAGE =
  "The AI assistant is temporarily unavailable due to a service capacity or billing limit. Please try again later.";
const SAFE_AI_NETWORK_MESSAGE =
  "Unable to connect to the AI assistant right now. Please try again later.";

const normalizeApiKey = (val, keyName = "") => {
  if (val === undefined || val === null) return "";
  return sanitizeEnvValue(val, keyName);
};

const isPlaceholder = (val) => {
  const s = String(val || "").trim();
  if (!s) return true;
  return (
    /^(your[_-]?|placeholder|my[_-]?gemini|my[_-]?groq|my[_-]?openai|example|replace[_-]?me|change[_-]?me|insert[_-]?)/i.test(
      s,
    ) ||
    /^<.+>$/.test(s) ||
    /^\[.+\]$/.test(s)
  );
};

const resolveGroqApiKey = () => {
  const key = normalizeApiKey(process.env.GROQ_API_KEY, "GROQ_API_KEY");
  return key && !isPlaceholder(key) ? key : null;
};

const resolveGeminiApiKey = () => {
  const geminiKey = normalizeApiKey(process.env.GEMINI_API_KEY, "GEMINI_API_KEY");
  if (geminiKey && !isPlaceholder(geminiKey)) {
    return geminiKey;
  }
  const googleKey = normalizeApiKey(process.env.GOOGLE_API_KEY, "GOOGLE_API_KEY");
  if (googleKey && !isPlaceholder(googleKey)) {
    return googleKey;
  }
  return null;
};

const resolveOpenAiApiKey = () => {
  const key = normalizeApiKey(process.env.OPENAI_API_KEY, "OPENAI_API_KEY");
  return key && !isPlaceholder(key) ? key : null;
};

const getActiveProvider = (explicitProvider = null) => {
  if (explicitProvider) {
    return String(explicitProvider).trim().toLowerCase();
  }

  const configured = String(process.env.AI_PROVIDER || "")
    .trim()
    .toLowerCase();
  const hasGroq = Boolean(resolveGroqApiKey());
  const hasGemini = Boolean(resolveGeminiApiKey());
  const allowPaidOpenAi =
    String(process.env.ALLOW_LEGACY_AI_PROVIDER || "")
      .trim()
      .toLowerCase() === "true";
  const allowGroqFallback =
    String(process.env.ALLOW_GROQ_FALLBACK || "")
      .trim()
      .toLowerCase() === "true";
  const forceProvider = String(process.env.FORCE_AI_PROVIDER || "")
    .trim()
    .toLowerCase();

  if (forceProvider === "gemini") {
    return "gemini";
  }

  if (forceProvider === "groq") {
    return "groq";
  }

  if (configured === "groq") {
    return "groq";
  }

  // Respect AI_PROVIDER=gemini even when GROQ_API_KEY is also configured.
  // Only fall back to Groq when ALLOW_GROQ_FALLBACK=true is explicitly enabled and Gemini is absent.
  if (configured === "gemini") {
    if (!hasGemini && hasGroq && allowGroqFallback) {
      return "groq";
    }
    return "gemini";
  }

  if (configured === "openai" && allowPaidOpenAi) {
    return "openai";
  }

  // Unset or auto: prefer Gemini when configured, otherwise Groq only when configured.
  if (hasGemini) return "gemini";
  if (hasGroq) return "groq";
  return "gemini";
};

const formatUserFriendlyAiError = (errOrMessage) => {
  const raw =
    typeof errOrMessage === "string"
      ? errOrMessage
      : String(errOrMessage?.message || errOrMessage || "");
  const code =
    typeof errOrMessage === "object" && errOrMessage
      ? String(errOrMessage.code || "").toUpperCase()
      : "";
  const status =
    typeof errOrMessage === "object" && errOrMessage
      ? Number(errOrMessage.status || errOrMessage.response?.status || 0)
      : 0;
  const lower = raw.toLowerCase();

  if (
    code === "BILLING_OR_QUOTA_ERROR" ||
    code === "GEMINI_FREE_TIER_UNAVAILABLE" ||
    lower.includes("free tier is not available") ||
    lower.includes("aistudio.google.com/billing") ||
    lower.includes("project-unavailable") ||
    lower.includes("billing")
  ) {
    return SAFE_AI_BILLING_QUOTA_MESSAGE;
  }

  if (code === "PERMISSION_DENIED" || lower.includes("permission_denied")) {
    return SAFE_AI_PERMISSION_MESSAGE;
  }

  if (
    code === "AI_PROVIDER_NOT_CONFIGURED" ||
    lower.includes("groq_api_key") ||
    lower.includes("gemini_api_key") ||
    lower.includes("openai_api_key") ||
    lower.includes("not configured on the server") ||
    lower.includes("not configured") ||
    lower.includes("no ai provider")
  ) {
    return SAFE_AI_NOT_CONFIGURED_MESSAGE;
  }

  if (
    status === 429 ||
    code === "RATE_LIMIT" ||
    lower.includes("rate limit") ||
    lower.includes("usage limit") ||
    lower.includes("quota") ||
    lower.includes("resource_exhausted")
  ) {
    return SAFE_AI_RATE_LIMIT_MESSAGE;
  }

  if (
    code === "INVALID_API_KEY" ||
    status === 401 ||
    lower.includes("invalid api key") ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid")
  ) {
    return SAFE_AI_AUTH_MESSAGE;
  }

  if (
    code === "MODEL_UNAVAILABLE" ||
    code === "MODEL_ACCESS_ERROR" ||
    lower.includes("model is unavailable")
  ) {
    return SAFE_AI_UNAVAILABLE_MESSAGE;
  }

  if (
    code === "NETWORK_ERROR" ||
    lower.includes("unable to connect") ||
    lower.includes("unable to reach") ||
    lower.includes("timeout") ||
    lower.includes("econn") ||
    lower.includes("enotfound")
  ) {
    return SAFE_AI_NETWORK_MESSAGE;
  }

  return SAFE_AI_UNAVAILABLE_MESSAGE;
};

const getEffectiveGroqModel = (requestedModel) => {
  const candidate = String(
    requestedModel || process.env.GROQ_MODEL || PRIMARY_GROQ_MODEL,
  ).trim();
  return candidate || PRIMARY_GROQ_MODEL;
};

const LEGACY_OR_DEPRECATED_GEMINI_MODELS = new Set([
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-1.5-flash",
  "gemini-1.5-pro",
  "gemini-pro",
  "gemini-2.0-flash",
  "gemini-2.0-pro",
  "gemini-2.0-flash-thinking",
  "gemini-3.8-flash",
  "gemini-3.1-flash-lite",
]);

const getEffectiveGeminiModel = (requestedModel) => {
  const requested = String(
    requestedModel || process.env.GEMINI_MODEL || PRIMARY_GEMINI_MODEL,
  )
    .trim()
    .toLowerCase();
  if (!requested || LEGACY_OR_DEPRECATED_GEMINI_MODELS.has(requested)) {
    return PRIMARY_GEMINI_MODEL;
  }
  return requested;
};

const getEffectiveModel = (requestedModel, explicitProvider = null) => {
  const provider = getActiveProvider(explicitProvider);
  if (provider === "groq") {
    return getEffectiveGroqModel(requestedModel);
  }
  if (provider === "openai") {
    return String(requestedModel || process.env.OPENAI_MODEL || "gpt-4o").trim();
  }
  return getEffectiveGeminiModel(requestedModel);
};

let cachedAi = null;
let lastResolvedKey = null;
let lastResolvedTimeout = null;

const getGeminiClient = () => {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) return null;
  const timeout = getGeminiTimeoutMs();

  if (!cachedAi || lastResolvedKey !== apiKey || lastResolvedTimeout !== timeout) {
    lastResolvedKey = apiKey;
    lastResolvedTimeout = timeout;
    try {
      cachedAi = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout,
        },
      });
      console.log("[AI] Gemini client initialized.");
    } catch (err) {
      console.error(`[AI] Gemini client instantiation failed: ${err.message}`);
      return null;
    }
  }

  return cachedAi;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isRateLimitOrTransientError = (err) => {
  const msg = String(err?.message || err || "");
  const status = Number(err?.response?.status || err?.status || err?.code || 0);
  return (
    status === 429 ||
    status === 503 ||
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("UNAVAILABLE") ||
    msg.toLowerCase().includes("rate limit") ||
    msg.toLowerCase().includes("rate_limit") ||
    msg.toLowerCase().includes("quota")
  );
};

const isModelNotFoundError = (err) => {
  const status = Number(err?.response?.status || err?.status || 0);
  const code = String(err?.response?.data?.error?.code || "").toLowerCase();
  const msg = String(
    err?.response?.data?.error?.message || err?.message || err || "",
  ).toLowerCase();
  return (
    status === 404 ||
    code.includes("model_not_found") ||
    code.includes("model_decommissioned") ||
    msg.includes("model_not_found") ||
    msg.includes("decommissioned") ||
    (msg.includes("model") && msg.includes("does not exist")) ||
    msg.includes("not found")
  );
};

const classifyGroqError = (err) => {
  const status = Number(err?.response?.status || err?.status || 0);
  const apiCode = String(err?.response?.data?.error?.code || "").toLowerCase();
  const rawMsg = String(
    err?.response?.data?.error?.message || err?.message || "Groq request failed",
  );
  const lower = rawMsg.toLowerCase();

  if (status === 429 || apiCode.includes("rate_limit") || lower.includes("rate limit")) {
    const retryAfter = err?.response?.headers?.["retry-after"] || null;
    const formatted = new Error(SAFE_AI_RATE_LIMIT_MESSAGE);
    formatted.status = 429;
    formatted.code = "RATE_LIMIT";
    formatted.provider = "groq";
    formatted.upstreamStatus = status || 429;
    formatted.retryAfter = retryAfter;
    formatted.upstreamMessage = rawMsg;
    return formatted;
  }

  if (
    status === 401 ||
    status === 403 ||
    apiCode.includes("invalid_api_key") ||
    lower.includes("invalid api key")
  ) {
    const formatted = new Error(SAFE_AI_AUTH_MESSAGE);
    formatted.status = status === 403 ? 503 : 401;
    formatted.code = status === 403 ? "PERMISSION_DENIED" : "INVALID_API_KEY";
    formatted.provider = "groq";
    formatted.upstreamStatus = status || 401;
    formatted.upstreamMessage = rawMsg;
    return formatted;
  }

  if (isModelNotFoundError(err)) {
    const formatted = new Error(SAFE_AI_UNAVAILABLE_MESSAGE);
    formatted.status = 502;
    formatted.code = "MODEL_UNAVAILABLE";
    formatted.provider = "groq";
    formatted.upstreamStatus = status || 404;
    formatted.upstreamMessage = rawMsg;
    return formatted;
  }

  if (
    !err?.response &&
    (err?.code === "ECONNABORTED" ||
      err?.code === "ETIMEDOUT" ||
      err?.code === "ECONNREFUSED" ||
      err?.code === "ENOTFOUND" ||
      err?.code === "ECONNRESET" ||
      lower.includes("network") ||
      lower.includes("timeout"))
  ) {
    const formatted = new Error(SAFE_AI_NETWORK_MESSAGE);
    formatted.status = 503;
    formatted.code = "NETWORK_ERROR";
    formatted.provider = "groq";
    formatted.upstreamStatus = 0;
    formatted.upstreamMessage = rawMsg;
    return formatted;
  }

  const formatted = new Error(SAFE_AI_UNAVAILABLE_MESSAGE);
  formatted.status = status >= 400 && status < 600 ? status : 502;
  formatted.code = apiCode || "PROVIDER_ERROR";
  formatted.provider = "groq";
  formatted.upstreamStatus = status || 0;
  formatted.upstreamMessage = rawMsg;
  return formatted;
};

async function runGroqCompletion({
  messages,
  systemInstruction,
  model,
  temperature = 0.2,
  maxTokens = 2000,
  jsonMode = false,
}) {
  const apiKey = resolveGroqApiKey();
  if (!apiKey) {
    const err = new Error(SAFE_AI_NOT_CONFIGURED_MESSAGE);
    err.status = 503;
    err.code = "AI_PROVIDER_NOT_CONFIGURED";
    err.provider = "groq";
    err.upstreamMessage = "Groq credentials are not configured.";
    throw err;
  }

  const primaryModel = getEffectiveGroqModel(model);
  const candidateModels =
    primaryModel === FALLBACK_GROQ_MODEL
      ? [FALLBACK_GROQ_MODEL]
      : [primaryModel, FALLBACK_GROQ_MODEL];

  const finalMessages = [
    ...(systemInstruction
      ? [{ role: "system", content: String(systemInstruction) }]
      : []),
    ...(messages || []).map((m) => ({
      role: m.role === "assistant" || m.role === "model" ? "assistant" : "user",
      content: String(m.content || ""),
    })),
  ];

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };

  let lastError = null;

  for (const targetModel of candidateModels) {
    let useJsonMode = Boolean(jsonMode);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const payload = {
        model: targetModel,
        messages: finalMessages,
        temperature,
        max_completion_tokens: Math.max(512, Number(maxTokens) || 2000),
      };
      if (useJsonMode) {
        payload.response_format = { type: "json_object" };
      }

      try {
        const resp = await axios.post(GROQ_CHAT_COMPLETIONS_URL, payload, {
          headers,
          timeout: 25000,
        });
        const content = resp.data?.choices?.[0]?.message?.content;
        if (!content || !String(content).trim()) {
          const emptyErr = new Error(
            `Empty response returned from Groq model (${targetModel})`,
          );
          emptyErr.status = 502;
          emptyErr.code = "EMPTY_PROVIDER_RESPONSE";
          emptyErr.provider = "groq";
          throw emptyErr;
        }
        return {
          content: String(content).trim(),
          provider: "groq",
          model: resp.data?.model || targetModel,
          usage: resp.data?.usage || null,
        };
      } catch (err) {
        // Retry once without response_format if the chosen model rejects json_object
        const msgLower = String(
          err?.response?.data?.error?.message || err?.message || "",
        ).toLowerCase();
        if (
          useJsonMode &&
          Number(err?.response?.status) === 400 &&
          msgLower.includes("response_format")
        ) {
          useJsonMode = false;
          continue;
        }

        const classified = err?.provider === "groq" ? err : classifyGroqError(err);
        lastError = classified;

        // If rate-limited or invalid key or network failure, fail honestly without pretending success
        if (
          classified.code === "RATE_LIMIT" ||
          classified.code === "INVALID_API_KEY" ||
          classified.code === "NETWORK_ERROR"
        ) {
          throw classified;
        }

        // Only try FALLBACK_GROQ_MODEL (still free Groq) when the requested model is unavailable/404
        if (classified.code === "MODEL_UNAVAILABLE") {
          break;
        }

        throw classified;
      }
    }
  }

  throw lastError || new Error("Groq request failed");
}

const omitsSamplingParams = (name = "") => {
  const lower = String(name || "").toLowerCase();
  return lower.startsWith("gemini-4") || lower === "gemini-helium";
};

const extractInteractionText = (interaction) => {
  if (!interaction) return "";
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction.steps)) {
    const stepText = interaction.steps
      .filter((s) => s && (s.type === "model_output" || s.type === "text"))
      .map((s) => {
        if (typeof s.text === "string") return s.text;
        if (Array.isArray(s.content)) {
          return s.content
            .filter((c) => c && c.type === "text" && typeof c.text === "string")
            .map((c) => c.text)
            .join("");
        }
        return "";
      })
      .filter(Boolean)
      .join("\n")
      .trim();
    if (stepText) return stepText;
  }
  if (Array.isArray(interaction.outputs)) {
    const outputText = interaction.outputs
      .filter((o) => o && o.type === "text" && typeof o.text === "string")
      .map((o) => o.text)
      .join("\n")
      .trim();
    if (outputText) return outputText;
  }
  return "";
};

const buildGeminiError = ({
  message,
  status,
  code,
  upstreamStatus,
  apiStatus,
  upstreamMessage,
  retryable = false,
  fallbackEligible = false,
  model = null,
}) => {
  const formatted = new Error(message);
  formatted.status = status;
  formatted.code = code;
  formatted.provider = "gemini";
  formatted.upstreamStatus = upstreamStatus || 0;
  formatted.apiStatus = apiStatus || null;
  formatted.upstreamMessage = upstreamMessage;
  formatted.retryable = retryable;
  formatted.fallbackEligible = fallbackEligible;
  if (model) formatted.model = model;
  return formatted;
};

const classifyGeminiError = (err, model = null) => {
  const status = Number(
    err?.status ||
      err?.response?.status ||
      err?.error?.code ||
      (typeof err?.code === "number" ? err.code : 0) ||
      0,
  );
  const apiStatus = String(
    err?.error?.status ||
      err?.response?.data?.error?.status ||
      err?.apiStatus ||
      (typeof err?.code === "string" ? err.code : "") ||
      "",
  ).toUpperCase();
  const rawMsg = String(
    err?.error?.message ||
      err?.response?.data?.error?.message ||
      err?.message ||
      "Gemini request failed",
  );
  const lower = rawMsg.toLowerCase();

  // 1. Invalid API key / authentication failures (401 or API_KEY_INVALID, even when Google returns 400)
  if (
    status === 401 ||
    apiStatus === "UNAUTHENTICATED" ||
    apiStatus === "API_KEY_INVALID" ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid api key") ||
    lower.includes("invalid authentication credentials")
  ) {
    return buildGeminiError({
      message: SAFE_AI_AUTH_MESSAGE,
      status: 503,
      code: "INVALID_API_KEY",
      upstreamStatus: status || 401,
      apiStatus: apiStatus || "UNAUTHENTICATED",
      upstreamMessage: rawMsg,
      retryable: false,
      fallbackEligible: false,
      model,
    });
  }

  // 2. Model-specific access or paid-tier model restriction (eligible for fallback model)
  const isModelAccessDenied =
    (status === 403 || apiStatus === "PERMISSION_DENIED" || lower.includes("permission_denied")) &&
    (lower.includes("does not have access to model") ||
      lower.includes("model access") ||
      lower.includes("requires a paid") ||
      lower.includes("paid-only model") ||
      (lower.includes("model") && lower.includes("access denied")));
  if (isModelAccessDenied) {
    return buildGeminiError({
      message: SAFE_AI_UNAVAILABLE_MESSAGE,
      status: 502,
      code: "MODEL_ACCESS_ERROR",
      upstreamStatus: status || 403,
      apiStatus: apiStatus || "PERMISSION_DENIED",
      upstreamMessage: rawMsg,
      retryable: false,
      fallbackEligible: true,
      model,
    });
  }

  // 3. Project-level billing or free-tier unavailability (do not mask unrelated 403s)
  const isBillingOrFreeTierError =
    lower.includes("free tier is not available") ||
    lower.includes("aistudio.google.com/billing") ||
    lower.includes("project-unavailable") ||
    lower.includes("billing is not enabled") ||
    lower.includes("billing must be enabled") ||
    lower.includes("billing account") ||
    lower.includes("quota exceeded for billing") ||
    (lower.includes("billing") && !lower.includes("model"));
  if (isBillingOrFreeTierError) {
    return buildGeminiError({
      message: SAFE_AI_BILLING_QUOTA_MESSAGE,
      status: 503,
      code: "BILLING_OR_QUOTA_ERROR",
      upstreamStatus: status || 403,
      apiStatus: apiStatus || null,
      upstreamMessage: rawMsg,
      retryable: false,
      fallbackEligible: false,
      model,
    });
  }

  // 4. Rate limit / temporary quota errors (429 / RESOURCE_EXHAUSTED)
  if (
    status === 429 ||
    apiStatus === "RESOURCE_EXHAUSTED" ||
    lower.includes("resource_exhausted") ||
    lower.includes("rate limit") ||
    lower.includes("rate_limit") ||
    lower.includes("quota")
  ) {
    return buildGeminiError({
      message: SAFE_AI_RATE_LIMIT_MESSAGE,
      status: 429,
      code: "RATE_LIMIT",
      upstreamStatus: status || 429,
      apiStatus: apiStatus || "RESOURCE_EXHAUSTED",
      upstreamMessage: rawMsg,
      retryable: true,
      fallbackEligible: true,
      model,
    });
  }

  // 5. Permission / API restriction errors (HTTP 403 / PERMISSION_DENIED) — never retry or fall back
  if (
    status === 403 ||
    apiStatus === "PERMISSION_DENIED" ||
    lower.includes("permission_denied") ||
    lower.includes("api has not been used in project") ||
    lower.includes("requests from referer") ||
    lower.includes("requests from this ip") ||
    lower.includes("caller does not have permission") ||
    lower.includes("api key expired") ||
    lower.includes("service disabled")
  ) {
    return buildGeminiError({
      message: SAFE_AI_PERMISSION_MESSAGE,
      status: 503,
      code: "PERMISSION_DENIED",
      upstreamStatus: status || 403,
      apiStatus: apiStatus || "PERMISSION_DENIED",
      upstreamMessage: rawMsg,
      retryable: false,
      fallbackEligible: false,
      model,
    });
  }

  // 6. Model availability / not found errors (404 / deprecated / unsupported model)
  if (
    isModelNotFoundError(err) ||
    apiStatus === "NOT_FOUND" ||
    (lower.includes("model") &&
      (lower.includes("not available") ||
        lower.includes("not supported") ||
        lower.includes("no longer available") ||
        lower.includes("deprecated") ||
        lower.includes("unavailable")))
  ) {
    return buildGeminiError({
      message: SAFE_AI_UNAVAILABLE_MESSAGE,
      status: 502,
      code: "MODEL_UNAVAILABLE",
      upstreamStatus: status || 404,
      apiStatus: apiStatus || "NOT_FOUND",
      upstreamMessage: rawMsg,
      retryable: false,
      fallbackEligible: true,
      model,
    });
  }

  // 7. Network and timeout errors (including SDK AbortController timeout, DNS, and TLS)
  const isTimeoutError =
    Boolean(err?.timedOut) ||
    err?.name === "AbortError" ||
    err?.name === "TimeoutError" ||
    err?.name === "RequestTimeoutError" ||
    err?.name === "RequestAbortedError" ||
    err?.code === "ECONNABORTED" ||
    err?.code === "ETIMEDOUT" ||
    apiStatus === "DEADLINE_EXCEEDED" ||
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    lower.includes("aborted");
  const isConnectivityError =
    err?.name === "ConnectionError" ||
    err?.code === "ECONNREFUSED" ||
    err?.code === "ENOTFOUND" ||
    err?.code === "EAI_AGAIN" ||
    err?.code === "ECONNRESET" ||
    err?.code === "EHOSTUNREACH" ||
    err?.code === "ENETUNREACH" ||
    err?.code === "CERT_HAS_EXPIRED" ||
    err?.code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
    err?.code === "DEPTH_ZERO_SELF_SIGNED_CERT" ||
    lower.includes("network") ||
    lower.includes("econn") ||
    lower.includes("enotfound") ||
    lower.includes("eai_again") ||
    lower.includes("tls") ||
    lower.includes("ssl") ||
    lower.includes("certificate") ||
    lower.includes("fetch failed");
  if (isTimeoutError || isConnectivityError) {
    const netErr = buildGeminiError({
      message: SAFE_AI_NETWORK_MESSAGE,
      status: 503,
      code: "NETWORK_ERROR",
      upstreamStatus: 0,
      apiStatus: isTimeoutError ? (apiStatus || "DEADLINE_EXCEEDED") : (apiStatus || null),
      upstreamMessage: rawMsg,
      retryable: false,
      fallbackEligible: false,
      model,
    });
    netErr.timedOut = isTimeoutError;
    return netErr;
  }

  // 8. Transient upstream service unavailability (503/504/UNAVAILABLE)
  if (
    status === 503 ||
    status === 504 ||
    apiStatus === "UNAVAILABLE" ||
    apiStatus === "DEADLINE_EXCEEDED"
  ) {
    return buildGeminiError({
      message: SAFE_AI_UNAVAILABLE_MESSAGE,
      status: 503,
      code: "PROVIDER_UNAVAILABLE",
      upstreamStatus: status || 503,
      apiStatus: apiStatus || "UNAVAILABLE",
      upstreamMessage: rawMsg,
      retryable: true,
      fallbackEligible: true,
      model,
    });
  }

  // 9. All other upstream errors
  return buildGeminiError({
    message: SAFE_AI_UNAVAILABLE_MESSAGE,
    status: status >= 400 && status < 600 ? status : 502,
    code: "PROVIDER_ERROR",
    upstreamStatus: status || 0,
    apiStatus: apiStatus || null,
    upstreamMessage: rawMsg,
    retryable: false,
    fallbackEligible: false,
    model,
  });
};

const runGeminiInteraction = async (
  ai,
  {
    modelName,
    input,
    systemInstruction,
    temperature = 0.1,
    maxTokens = 1000,
    jsonMode = false,
    timeoutMs = getGeminiTimeoutMs(),
    maxSdkRetries = 0,
    allowFallback = true,
    allowRateLimitRetry = true,
  },
) => {
  const candidateModels =
    !allowFallback || modelName === FALLBACK_GEMINI_MODEL
      ? [modelName]
      : [modelName, FALLBACK_GEMINI_MODEL];

  let lastError = null;
  for (let modelIdx = 0; modelIdx < candidateModels.length; modelIdx += 1) {
    const targetModel = candidateModels[modelIdx];
    const isPrimaryModel = modelIdx === 0;
    let useJsonMode = Boolean(jsonMode);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const controller = new AbortController();
      try {
        const generationConfig = omitsSamplingParams(targetModel)
          ? { thinking_level: "low" }
          : {
              temperature,
              ...(maxTokens
                ? { max_output_tokens: Math.max(512, Number(maxTokens) || 1000) }
                : {}),
            };

        const params = {
          model: targetModel,
          input: String(input || ""),
          store: false,
          generation_config: generationConfig,
        };
        if (systemInstruction) {
          params.system_instruction = String(systemInstruction);
        }
        if (useJsonMode) {
          params.response_format = {
            type: "text",
            mime_type: "application/json",
          };
        }

        // Bound retries to prevent SDK's default 5x retry loop from masking upstream
        // HTTP errors or duplicating paid assessment marking requests.
        // Pass AbortController signal so timeout cancels the real HTTP fetch.
        const requestOptions = {
          timeout_ms: timeoutMs,
          maxRetries: Math.max(0, Math.min(1, Number(maxSdkRetries) || 0)),
          fetchOptions: { signal: controller.signal },
        };

        const interaction = await withTimeout(
          ai.interactions.create(params, requestOptions),
          timeoutMs,
          targetModel,
          controller,
        );
        const text = extractInteractionText(interaction);
        if (!text) {
          const emptyErr = new Error(`Empty response from Gemini (${targetModel})`);
          emptyErr.status = 502;
          emptyErr.code = "EMPTY_PROVIDER_RESPONSE";
          emptyErr.provider = "gemini";
          emptyErr.model = targetModel;
          throw emptyErr;
        }
        return {
          content: text,
          provider: isPrimaryModel ? "gemini" : "gemini-fallback",
          model: targetModel,
        };
      } catch (err) {
        const errStatus = Number(err?.status || err?.response?.status || err?.error?.code || 0);
        const errMsgLower = String(
          err?.error?.message || err?.response?.data?.error?.message || err?.message || "",
        ).toLowerCase();
        if (
          useJsonMode &&
          attempt === 0 &&
          (errStatus === 400 || errMsgLower.includes("invalid_argument")) &&
          (errMsgLower.includes("response_format") || errMsgLower.includes("mime_type"))
        ) {
          useJsonMode = false;
          continue;
        }

        if (err?.code === "EMPTY_PROVIDER_RESPONSE") {
          err.retryable = false;
          err.fallbackEligible = false;
          throw err;
        }

        const classified = classifyGeminiError(err, targetModel);
        lastError = classified;

        // Never retry or fall back on invalid credentials, permissions, billing, network/timeout, or non-eligible errors
        if (!classified.fallbackEligible) {
          throw classified;
        }

        if (
          allowRateLimitRetry &&
          classified.code === "RATE_LIMIT" &&
          attempt === 0 &&
          isPrimaryModel
        ) {
          await sleep(1200);
          continue;
        }

        // Eligible for fallback model: move to the next candidate model
        break;
      }
    }
  }

  throw lastError || classifyGeminiError(new Error("Gemini interaction failed"), modelName);
};

async function runOpenAiChat({
  messages,
  systemInstruction,
  model,
  temperature = 0.2,
  maxTokens = 1500,
}) {
  const apiKey = resolveOpenAiApiKey();
  if (!apiKey) {
    const err = new Error("OpenAI API key is not configured.");
    err.status = 503;
    err.code = "AI_PROVIDER_NOT_CONFIGURED";
    throw err;
  }
  const url = "https://api.openai.com/v1/chat/completions";
  const targetModel = String(model || process.env.OPENAI_MODEL || "gpt-4o").trim();
  const payload = {
    model: targetModel,
    messages: [
      ...(systemInstruction
        ? [{ role: "system", content: String(systemInstruction) }]
        : []),
      ...(messages || []),
    ],
    temperature,
    max_tokens: maxTokens,
  };
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
  const resp = await axios.post(url, payload, { headers, timeout: 30000 });
  const content = resp.data.choices?.[0]?.message?.content || "";
  return { content, provider: "openai", model: targetModel };
}

async function callProvider({
  prompt,
  model,
  maxTokens = 2000,
  systemInstruction = "You are a precise and fair examiner and tutor. Follow instructions carefully and output only the requested format.",
  temperature = 0.1,
  jsonMode = false,
  provider: explicitProvider = null,
}) {
  const activeProvider = getActiveProvider(explicitProvider);

  if (activeProvider === "groq") {
    return runGroqCompletion({
      messages: [{ role: "user", content: String(prompt || "") }],
      systemInstruction,
      model,
      temperature,
      maxTokens,
      jsonMode,
    });
  }

  if (activeProvider === "gemini") {
    const ai = getGeminiClient();
    if (!ai) {
      const err = new Error(SAFE_AI_NOT_CONFIGURED_MESSAGE);
      err.status = 503;
      err.code = "AI_PROVIDER_NOT_CONFIGURED";
      err.provider = "gemini";
      err.upstreamMessage = "Gemini credentials are not configured.";
      throw err;
    }
    const modelName = getEffectiveGeminiModel(model);
    const timeoutPurpose = jsonMode ? "marking" : "default";
    return runGeminiInteraction(ai, {
      modelName,
      input: String(prompt || ""),
      systemInstruction,
      temperature,
      maxTokens,
      jsonMode,
      timeoutMs: getGeminiTimeoutMs(timeoutPurpose),
      maxSdkRetries: 0,
      allowRateLimitRetry: !jsonMode,
    });
  }

  if (activeProvider === "openai") {
    return runOpenAiChat({
      messages: [{ role: "user", content: String(prompt || "") }],
      systemInstruction,
      model,
      temperature,
      maxTokens,
    });
  }

  const err = new Error(SAFE_AI_NOT_CONFIGURED_MESSAGE);
  err.status = 500;
  err.code = "UNSUPPORTED_PROVIDER";
  err.upstreamMessage = `Unsupported AI provider: ${activeProvider}`;
  throw err;
}

async function generateModelAnswer({ questionText, rubric, model }) {
  const rubricText =
    rubric && typeof rubric === "string"
      ? rubric
      : rubric
        ? JSON.stringify(rubric)
        : "No rubric provided";
  const prompt = `You are an expert exam answer writer. Generate a clear, exam-style model answer for the following theory question.\n\nQUESTION:\n${questionText}\n\nRUBRIC:\n${rubricText}\n\nIf no rubric is available, answer the question in a concise, well-structured paragraph. Output only the answer text with no additional explanation.`;
  const { content } = await callProvider({ prompt, model });
  return content.trim();
}

async function getEmbedding({ text }) {
  const openAiKey = resolveOpenAiApiKey();
  if (openAiKey) {
    const url = "https://api.openai.com/v1/embeddings";
    const payload = {
      model: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-large",
      input: String(text).slice(0, 20000),
    };
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openAiKey}`,
    };
    const resp = await axios.post(url, payload, { headers, timeout: 20000 });
    return resp.data?.data?.[0]?.embedding;
  }
  throw new Error("Embedding provider not configured");
}

async function chat({
  messages,
  systemInstruction,
  model,
  maxTokens = 1200,
  provider: explicitProvider = null,
}) {
  const activeProvider = getActiveProvider(explicitProvider);

  if (activeProvider === "groq") {
    return runGroqCompletion({
      messages,
      systemInstruction,
      model,
      temperature: 0.6,
      maxTokens,
      jsonMode: false,
    });
  }

  if (activeProvider === "gemini") {
    const ai = getGeminiClient();
    if (!ai) {
      const err = new Error(SAFE_AI_NOT_CONFIGURED_MESSAGE);
      err.status = 503;
      err.code = "AI_PROVIDER_NOT_CONFIGURED";
      err.provider = "gemini";
      err.upstreamMessage = "Gemini credentials are not configured.";
      throw err;
    }
    const modelName = getEffectiveGeminiModel(model);
    const normalizedTurns = (messages || [])
      .map((m) => ({
        role: m.role === "assistant" || m.role === "model" ? "model" : "user",
        text: String(m.content || "").trim(),
      }))
      .filter((m) => Boolean(m.text));

    const inputText =
      normalizedTurns.length <= 1
        ? normalizedTurns[0]?.text || "Hello"
        : normalizedTurns
            .map(
              (turn) =>
                `${turn.role === "model" ? "Assistant" : "Student"}: ${turn.text}`,
            )
            .join("\n\n") + "\n\nAssistant:";

    return runGeminiInteraction(ai, {
      modelName,
      input: inputText,
      systemInstruction,
      temperature: 0.7,
      maxTokens,
      timeoutMs: getGeminiTimeoutMs("chat"),
      maxSdkRetries: 0,
      allowRateLimitRetry: true,
    });
  }

  if (activeProvider === "openai") {
    return runOpenAiChat({
      messages,
      systemInstruction,
      model,
      temperature: 0.7,
      maxTokens,
    });
  }

  const err = new Error(SAFE_AI_NOT_CONFIGURED_MESSAGE);
  err.status = 500;
  err.code = "UNSUPPORTED_PROVIDER";
  err.upstreamMessage = `Unsupported AI provider: ${activeProvider}`;
  throw err;
}

const probeGeminiConnectivity = async ({
  timeoutMs = getGeminiTimeoutMs("probe"),
  model = null,
  aiClient = null,
} = {}) => {
  const ai = aiClient || getGeminiClient();
  const targetModel = getEffectiveGeminiModel(model);
  if (!ai) {
    return {
      ok: false,
      errorKind: "not_configured",
      provider: "gemini",
      model: targetModel,
      code: "AI_PROVIDER_NOT_CONFIGURED",
      status: 503,
      upstreamStatus: 0,
      apiStatus: null,
      timedOut: false,
      latencyMs: 0,
    };
  }
  const startedAt = Date.now();
  try {
    const result = await runGeminiInteraction(ai, {
      modelName: targetModel,
      input: "Reply with OK.",
      maxTokens: 16,
      temperature: 0,
      timeoutMs,
      maxSdkRetries: 0,
      allowFallback: false,
      allowRateLimitRetry: false,
    });
    return {
      ok: true,
      errorKind: "ok",
      provider: result.provider,
      model: result.model,
      code: null,
      status: 200,
      upstreamStatus: 200,
      apiStatus: null,
      timedOut: false,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    const code = String(err?.code || "PROVIDER_ERROR");
    const timedOut = Boolean(err?.timedOut || err?.apiStatus === "DEADLINE_EXCEEDED");
    const errorKind = timedOut
      ? "timeout"
      : code === "NETWORK_ERROR"
        ? "connectivity"
        : code === "INVALID_API_KEY"
          ? "auth"
          : code === "PERMISSION_DENIED"
            ? "permission"
            : code === "BILLING_OR_QUOTA_ERROR" || code === "GEMINI_FREE_TIER_UNAVAILABLE"
              ? "billing"
              : code === "RATE_LIMIT"
                ? "rate_limit"
                : code === "MODEL_UNAVAILABLE" || code === "MODEL_ACCESS_ERROR"
                  ? "model"
                  : "upstream";
    return {
      ok: false,
      errorKind,
      provider: err?.provider || "gemini",
      model: err?.model || targetModel,
      code,
      status: Number(err?.status || 503),
      upstreamStatus: Number(err?.upstreamStatus || 0),
      apiStatus: err?.apiStatus || null,
      timedOut,
      latencyMs: Date.now() - startedAt,
    };
  }
};

module.exports = {
  callProvider,
  generateModelAnswer,
  getEmbedding,
  chat,
  probeGeminiConnectivity,
  getActiveProvider,
  getEffectiveModel,
  getEffectiveGroqModel,
  getEffectiveGeminiModel,
  resolveGroqApiKey,
  resolveGeminiApiKey,
  normalizeApiKey,
  classifyGeminiError,
  runGeminiInteraction,
  formatUserFriendlyAiError,
  PRIMARY_GROQ_MODEL,
  FALLBACK_GROQ_MODEL,
  PRIMARY_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  DEFAULT_GEMINI_TIMEOUT_MS,
  DEFAULT_GEMINI_CHAT_TIMEOUT_MS,
  DEFAULT_GEMINI_MARKING_TIMEOUT_MS,
  DEFAULT_GEMINI_PROBE_TIMEOUT_MS,
  getGeminiTimeoutMs,
  withTimeout,
};
