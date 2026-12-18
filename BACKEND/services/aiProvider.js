const { GoogleGenAI } = require("@google/genai");
const axios = require("axios");

const PRIMARY_GROQ_MODEL = "openai/gpt-oss-120b";
const FALLBACK_GROQ_MODEL = "openai/gpt-oss-20b";
const GROQ_CHAT_COMPLETIONS_URL =
  "https://api.groq.com/openai/v1/chat/completions";

const PRIMARY_GEMINI_MODEL = "gemini-4-hydrogen";
const FALLBACK_GEMINI_MODEL = "gemini-3.5-flash-lite";

const isPlaceholder = (val) => {
  const s = String(val || "").trim();
  return !s || s.length < 16 || /your|placeholder|my_gemini|example|replace_me/i.test(s);
};

const resolveGroqApiKey = () => {
  const key = process.env.GROQ_API_KEY;
  return key && !isPlaceholder(key) ? String(key).trim() : null;
};

const resolveGeminiApiKey = () => {
  if (process.env.GEMINI_API_KEY && !isPlaceholder(process.env.GEMINI_API_KEY)) {
    return String(process.env.GEMINI_API_KEY).trim();
  }
  if (process.env.GOOGLE_API_KEY && !isPlaceholder(process.env.GOOGLE_API_KEY)) {
    return String(process.env.GOOGLE_API_KEY).trim();
  }
  return null;
};

const resolveOpenAiApiKey = () => {
  const key = process.env.OPENAI_API_KEY;
  return key && !isPlaceholder(key) ? String(key).trim() : null;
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
  const forceGemini =
    String(process.env.FORCE_AI_PROVIDER || "")
      .trim()
      .toLowerCase() === "gemini";

  if (forceGemini && hasGemini) {
    return "gemini";
  }

  if (configured === "groq") {
    return "groq";
  }

  // Prefer Groq whenever GROQ_API_KEY is configured, even if platform runtime defaults AI_PROVIDER=gemini
  if (hasGroq && (!configured || configured === "auto" || configured === "gemini")) {
    return "groq";
  }

  if (configured === "gemini") {
    if (hasGemini) return "gemini";
    return "gemini";
  }

  if (configured === "openai" && allowPaidOpenAi) {
    return "openai";
  }

  // Unset or auto without GROQ_API_KEY: use free-tier Gemini when configured
  if (hasGemini) return "gemini";
  return "groq";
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
    code === "GEMINI_FREE_TIER_UNAVAILABLE" ||
    lower.includes("free tier is not available") ||
    lower.includes("aistudio.google.com/billing") ||
    lower.includes("project-unavailable") ||
    (lower.includes("403") && lower.includes("gemini"))
  ) {
    return "Gemini free tier is not available for the current Google project/key. Please set a free-tier GEMINI_API_KEY (or GROQ_API_KEY) in Settings > Secrets.";
  }

  if (
    code === "AI_PROVIDER_NOT_CONFIGURED" ||
    lower.includes("groq_api_key") ||
    lower.includes("not configured on the server") ||
    lower.includes("not configured") ||
    lower.includes("no ai provider")
  ) {
    return "No free AI provider API key is configured. Set GEMINI_API_KEY or GROQ_API_KEY in Settings > Secrets (or backend environment variables).";
  }

  if (
    status === 429 ||
    code === "RATE_LIMIT" ||
    lower.includes("rate limit") ||
    lower.includes("usage limit") ||
    lower.includes("quota") ||
    lower.includes("resource_exhausted")
  ) {
    return "The free AI service has reached its temporary usage limit. Please wait a moment and try again later.";
  }

  if (
    code === "INVALID_API_KEY" ||
    status === 401 ||
    lower.includes("invalid api key") ||
    lower.includes("api_key_invalid")
  ) {
    return "AI provider authentication failed on the backend server. Please verify GEMINI_API_KEY or GROQ_API_KEY in Settings > Secrets.";
  }

  if (code === "MODEL_UNAVAILABLE" || lower.includes("model is unavailable")) {
    return "The configured AI model is temporarily unavailable. Please try again later.";
  }

  if (code === "NETWORK_ERROR" || lower.includes("unable to connect") || lower.includes("unable to reach")) {
    return "Unable to connect to the free AI service right now. Please try again later.";
  }

  return raw.trim() || "AI service is temporarily unavailable. Please try again later.";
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

const getGeminiClient = () => {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) return null;

  if (!cachedAi || lastResolvedKey !== apiKey) {
    lastResolvedKey = apiKey;
    try {
      cachedAi = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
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
    const formatted = new Error(
      "The free AI service has reached its temporary usage limit. Please try again in a few moments.",
    );
    formatted.status = 429;
    formatted.code = "RATE_LIMIT";
    formatted.provider = "groq";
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
    const formatted = new Error(
      "Groq API authentication failed. Please verify GROQ_API_KEY in backend environment variables.",
    );
    formatted.status = 401;
    formatted.code = "INVALID_API_KEY";
    formatted.provider = "groq";
    formatted.upstreamMessage = rawMsg;
    return formatted;
  }

  if (isModelNotFoundError(err)) {
    const formatted = new Error(
      "The configured Groq AI model is unavailable. Check GROQ_MODEL in backend environment variables.",
    );
    formatted.status = 502;
    formatted.code = "MODEL_UNAVAILABLE";
    formatted.provider = "groq";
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
    const formatted = new Error(
      "Unable to connect to the free AI service right now. Please try again later.",
    );
    formatted.status = 503;
    formatted.code = "NETWORK_ERROR";
    formatted.provider = "groq";
    formatted.upstreamMessage = rawMsg;
    return formatted;
  }

  const formatted = new Error(
    `AI provider request failed (${status || "error"}): ${rawMsg}`,
  );
  formatted.status = status >= 400 && status < 600 ? status : 502;
  formatted.code = apiCode || "PROVIDER_ERROR";
  formatted.provider = "groq";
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
    const err = new Error(
      "Groq AI is not configured on the server. Set GROQ_API_KEY in backend environment variables.",
    );
    err.status = 503;
    err.code = "AI_PROVIDER_NOT_CONFIGURED";
    err.provider = "groq";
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

const isGemini4Model = (name = "") =>
  String(name || "").toLowerCase().startsWith("gemini-4");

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

const classifyGeminiError = (err) => {
  const status = Number(err?.status || err?.response?.status || err?.code || 0);
  const rawMsg = String(
    err?.message || err?.response?.data?.error?.message || "Gemini request failed",
  );
  const lower = rawMsg.toLowerCase();

  if (
    status === 429 ||
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("rate limit") ||
    lower.includes("quota")
  ) {
    const formatted = new Error(
      "The free Gemini AI service has reached its temporary usage limit. Please wait a moment and try again later.",
    );
    formatted.status = 429;
    formatted.code = "RATE_LIMIT";
    formatted.provider = "gemini";
    formatted.upstreamMessage = rawMsg;
    return formatted;
  }

  if (
    status === 403 ||
    lower.includes("403") ||
    lower.includes("free tier is not available") ||
    lower.includes("permission_denied") ||
    lower.includes("billing") ||
    lower.includes("project-unavailable")
  ) {
    const formatted = new Error(
      "Gemini free tier is not available for the current Google project/key. Please set a free-tier GEMINI_API_KEY (or GROQ_API_KEY) in Settings > Secrets.",
    );
    formatted.status = 503;
    formatted.code = "GEMINI_FREE_TIER_UNAVAILABLE";
    formatted.provider = "gemini";
    formatted.upstreamMessage = rawMsg;
    return formatted;
  }

  if (
    status === 401 ||
    lower.includes("api_key_invalid") ||
    lower.includes("invalid api key")
  ) {
    const formatted = new Error(
      "The configured Gemini API key is invalid. Please check GEMINI_API_KEY in Settings > Secrets.",
    );
    formatted.status = 503;
    formatted.code = "INVALID_API_KEY";
    formatted.provider = "gemini";
    formatted.upstreamMessage = rawMsg;
    return formatted;
  }

  if (isModelNotFoundError(err)) {
    const formatted = new Error(
      "The configured Gemini model is temporarily unavailable. Please try again later.",
    );
    formatted.status = 502;
    formatted.code = "MODEL_UNAVAILABLE";
    formatted.provider = "gemini";
    formatted.upstreamMessage = rawMsg;
    return formatted;
  }

  if (
    lower.includes("network") ||
    lower.includes("timeout") ||
    lower.includes("econn") ||
    lower.includes("enotfound")
  ) {
    const formatted = new Error(
      "Unable to connect to the free Gemini AI service right now. Please try again later.",
    );
    formatted.status = 503;
    formatted.code = "NETWORK_ERROR";
    formatted.provider = "gemini";
    formatted.upstreamMessage = rawMsg;
    return formatted;
  }

  const formatted = new Error(rawMsg);
  formatted.status = status >= 400 && status < 600 ? status : 502;
  formatted.code = "PROVIDER_ERROR";
  formatted.provider = "gemini";
  formatted.upstreamMessage = rawMsg;
  return formatted;
};

const runGeminiInteraction = async (
  ai,
  { modelName, input, systemInstruction, temperature = 0.1, maxTokens = 1000 },
) => {
  const candidateModels =
    modelName === FALLBACK_GEMINI_MODEL
      ? [FALLBACK_GEMINI_MODEL]
      : [modelName, FALLBACK_GEMINI_MODEL];

  let lastError = null;
  for (const targetModel of candidateModels) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const generationConfig = isGemini4Model(targetModel)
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

        const interaction = await ai.interactions.create(params);
        const text = extractInteractionText(interaction);
        if (!text) {
          throw new Error(`Empty response from Gemini (${targetModel})`);
        }
        return {
          content: text,
          provider: targetModel === modelName ? "gemini" : "gemini-fallback",
          model: targetModel,
        };
      } catch (err) {
        const classified = classifyGeminiError(err);
        lastError = classified;
        if (classified.code === "GEMINI_FREE_TIER_UNAVAILABLE" || classified.code === "INVALID_API_KEY") {
          throw classified;
        }
        const rateLimited = classified.code === "RATE_LIMIT";
        const missingModel = classified.code === "MODEL_UNAVAILABLE";

        if (rateLimited && attempt === 0 && targetModel === modelName) {
          await sleep(1200);
          continue;
        }
        if (rateLimited || missingModel) {
          break;
        }
        break;
      }
    }
  }

  throw lastError || classifyGeminiError(new Error("Gemini interaction failed"));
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
      const err = new Error("Gemini API key is not configured.");
      err.status = 503;
      err.code = "AI_PROVIDER_NOT_CONFIGURED";
      throw err;
    }
    const modelName = getEffectiveGeminiModel(model);
    return runGeminiInteraction(ai, {
      modelName,
      input: String(prompt || ""),
      systemInstruction,
      temperature,
      maxTokens,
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

  const err = new Error(`Unsupported AI provider: ${activeProvider}`);
  err.status = 500;
  err.code = "UNSUPPORTED_PROVIDER";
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
      const err = new Error("Gemini API key is not configured.");
      err.status = 503;
      err.code = "AI_PROVIDER_NOT_CONFIGURED";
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

  const err = new Error(`Unsupported AI provider: ${activeProvider}`);
  err.status = 500;
  err.code = "UNSUPPORTED_PROVIDER";
  throw err;
}

module.exports = {
  callProvider,
  generateModelAnswer,
  getEmbedding,
  chat,
  getActiveProvider,
  getEffectiveModel,
  getEffectiveGroqModel,
  getEffectiveGeminiModel,
  resolveGroqApiKey,
  formatUserFriendlyAiError,
  PRIMARY_GROQ_MODEL,
  FALLBACK_GROQ_MODEL,
  PRIMARY_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
};
