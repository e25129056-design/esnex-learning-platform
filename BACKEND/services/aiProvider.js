const { GoogleGenAI } = require("@google/genai");
const axios = require('axios');

const AI_PROVIDER = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o';

const isPlaceholder = (val) => !val || val.length < 20 || /your|placeholder|my_gemini/i.test(val);

const resolveGeminiApiKey = () => {
  // Credentials must be supplied through environment variables; never read bundled key files.
  if (process.env.GEMINI_API_KEY && !isPlaceholder(process.env.GEMINI_API_KEY)) {
    return process.env.GEMINI_API_KEY;
  }
  if (process.env.GOOGLE_API_KEY && !isPlaceholder(process.env.GOOGLE_API_KEY)) {
    return process.env.GOOGLE_API_KEY;
  }
  return null;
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
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });
      console.log("[AI] Gemini client initialized.");
    } catch (err) {
      console.error(`[AI] Gemini client instantiation failed: ${err.message}`);
      return null;
    }
  }

  return cachedAi;
};

const DEPRECATED_MODELS = [
  'gemini-2.5-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking'
];

const getEffectiveModel = (m) => {
  const requested = m || process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  if (DEPRECATED_MODELS.includes(requested)) {
    return 'gemini-3.8-flash';
  }
  return requested;
};

async function callProvider({ prompt, model, maxTokens = 1000 }) {
  const ai = getGeminiClient();
  if (AI_PROVIDER === 'gemini' && ai) {
    const modelName = getEffectiveModel(model);
    try {
      console.log(`[AI] Calling Gemini generateContent with model: ${modelName}`);
      const result = await ai.models.generateContent({
        model: modelName,
        contents: String(prompt || ""),
        config: {
          maxOutputTokens: maxTokens,
          temperature: 0.1,
        }
      });
      return { content: result.text || "", provider: 'gemini' };
    } catch (err) {
      console.error(`[AI] Gemini call failed (${modelName}): ${err.message}`);
      // Retry with flash-lite fallback if model was not found
      if (err.message && (err.message.includes('404') || err.message.includes('model') || err.message.includes('not found'))) {
        try {
          console.log(`[AI] Retrying with fallback model gemini-3.1-flash-lite...`);
          const retryRes = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: String(prompt || ""),
            config: { maxOutputTokens: maxTokens, temperature: 0.1 }
          });
          return { content: retryRes.text || "", provider: 'gemini-fallback' };
        } catch (retryErr) {
          console.error(`[AI] Flash-lite retry failed: ${retryErr.message}`);
        }
      }
      if (OPENAI_API_KEY && !isPlaceholder(OPENAI_API_KEY)) {
        console.warn(`[AI] Falling back to OpenAI.`);
      } else {
        throw err;
      }
    }
  }

  // OpenAI path
  if (OPENAI_API_KEY && !isPlaceholder(OPENAI_API_KEY)) {
    console.log(`[AI] Calling OpenAI with model: ${model || OPENAI_MODEL}`);
    const url = 'https://api.openai.com/v1/chat/completions';
    const payload = {
      model: model || OPENAI_MODEL,
      messages: [
        { role: 'system', content: 'You are a precise and conservative tutor. Output only requested format.' },
        { role: 'user', content: String(prompt || "") },
      ],
      temperature: 0,
      max_tokens: maxTokens,
    };
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_API_KEY}` };
    try {
      const resp = await axios.post(url, payload, { headers, timeout: 30000 });
      const content = resp.data.choices?.[0]?.message?.content || '';
      return { content, provider: 'openai' };
    } catch (oaErr) {
      console.error(`[AI] OpenAI call failed: ${oaErr.message}`);
      throw oaErr;
    }
  }

  throw new Error('No AI provider configured or API key missing');
}

async function generateModelAnswer({ questionText, rubric, model }) {
  const rubricText = rubric && typeof rubric === 'string' ? rubric : (rubric ? JSON.stringify(rubric) : 'No rubric provided');
  const prompt = `You are an expert exam answer writer. Generate a clear, exam-style model answer for the following theory question.\n\nQUESTION:\n${questionText}\n\nRUBRIC:\n${rubricText}\n\nIf no rubric is available, answer the question in a concise, well-structured paragraph. Output only the answer text with no additional explanation.`;
  const { content } = await callProvider({ prompt, model });
  return content.trim();
}

async function getEmbedding({ text, model }) {
  if (OPENAI_API_KEY && !isPlaceholder(OPENAI_API_KEY)) {
    const url = 'https://api.openai.com/v1/embeddings';
    const payload = { model: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-large', input: String(text).slice(0, 20000) };
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_API_KEY}` };
    const resp = await axios.post(url, payload, { headers, timeout: 20000 });
    return resp.data?.data?.[0]?.embedding;
  }
  throw new Error('Embedding provider not configured');
}

async function chat({ messages, systemInstruction, model, maxTokens = 1000 }) {
  const ai = getGeminiClient();
  let lastErr;

  if (ai) {
    const modelName = getEffectiveModel(model);
    try {
      const contents = (messages || []).map(m => ({
        role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(m.content || "") }]
      }));

      // Merge sequential turns with the same role
      const filteredContents = [];
      for (const msg of contents) {
        if (!msg.parts[0].text.trim()) continue;
        if (filteredContents.length > 0 && filteredContents[filteredContents.length - 1].role === msg.role) {
          filteredContents[filteredContents.length - 1].parts[0].text += "\n" + msg.parts[0].text;
        } else {
          filteredContents.push(msg);
        }
      }

      // First message must be user
      if (filteredContents.length > 0 && filteredContents[0].role === 'model') {
        filteredContents.shift();
      }

      if (filteredContents.length === 0) {
        filteredContents.push({ role: 'user', parts: [{ text: 'Hello' }] });
      }

      console.log(`[AI-CHAT] Calling Gemini (${modelName}) with ${filteredContents.length} turns`);
      const response = await ai.models.generateContent({
        model: modelName,
        contents: filteredContents,
        config: {
          systemInstruction: systemInstruction || undefined,
          temperature: 0.7,
          maxOutputTokens: maxTokens,
        },
      });

      const text = response.text || (response.candidates?.[0]?.content?.parts?.find(p => p.text)?.text) || "";
      if (text) {
        return { content: text, provider: 'gemini' };
      }
      throw new Error("Empty response from generateContent");
    } catch (err) {
      console.error(`[AI-CHAT] Gemini failure with ${modelName}:`, err.message);
      lastErr = err;

      // Fallback model retry (e.g., if 3.8-flash had an issue, fallback to 3.1-flash-lite)
      if (modelName !== 'gemini-3.1-flash-lite') {
        try {
          console.log(`[AI-CHAT] Retrying with fallback model gemini-3.1-flash-lite...`);
          const fbResponse = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: filteredContents,
            config: {
              systemInstruction: systemInstruction || undefined,
              temperature: 0.7,
              maxOutputTokens: maxTokens,
            },
          });
          const text = fbResponse.text || (fbResponse.candidates?.[0]?.content?.parts?.find(p => p.text)?.text) || "";
          if (text) {
            return { content: text, provider: 'gemini-flash-lite' };
          }
        } catch (fbErr) {
          console.error(`[AI-CHAT] Fallback model also failed:`, fbErr.message);
        }
      }
    }
  }

  // OpenAI path as ultimate fallback
  if (OPENAI_API_KEY && !isPlaceholder(OPENAI_API_KEY)) {
    console.log(`[AI-CHAT] Calling OpenAI ultimate fallback...`);
    try {
      const url = 'https://api.openai.com/v1/chat/completions';
      const payload = {
        model: OPENAI_MODEL,
        messages: [
          ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
          ...messages
        ],
        temperature: 0.7,
        max_tokens: maxTokens,
      };
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_API_KEY}` };
      const resp = await axios.post(url, payload, { headers, timeout: 30000 });
      return { content: resp.data.choices?.[0]?.message?.content || '', provider: 'openai' };
    } catch (oaErr) {
      console.error(`[AI-CHAT] OpenAI fallback failed:`, oaErr.message);
      throw oaErr;
    }
  }

  throw lastErr || new Error('No AI provider available or credentials missing');
}

module.exports = { callProvider, generateModelAnswer, getEmbedding, chat };
