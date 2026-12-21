process.env.NODE_ENV = "test";
process.env.USE_MOCK_DB = "true";
process.env.FORCE_MOCK_DB = "true";

const fs = require("fs");
const path = require("path");
const assert = require("assert");
const mongoose = require("mongoose");
const axios = require("axios");

const COLLECTIONS_DIR = path.join(__dirname, "..", "collections");
const SNAPSHOT_FILES = [
  "homepage.json",
  "assessments.json",
  "questions.json",
  "assessment-attempts.json",
  "assessment-enrollments.json",
  "users.json",
];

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

const connectDB = require("../config/db");
const { getModel } = require("../config/adapter");
const aiProvider = require("../services/aiProvider");
const aiMarkingService = require("../services/aiMarkingService");
const aiAssistantController = require("../controllers/aiAssistantController");
const {
  submitAssessment,
  aiMarkAttempt,
  getAttempt,
} = require("../controllers/assessmentController");

function createMockReqRes(options = {}) {
  const req = {
    method: options.method || "GET",
    url: options.url || "/",
    ip: options.ip || "127.0.0.1",
    connection: { remoteAddress: "127.0.0.1" },
    params: options.params || {},
    query: options.query || {},
    body: options.body || {},
    user: options.user || {
      id: "507f1f77bcf86cd799439011",
      _id: "507f1f77bcf86cd799439011",
      role: "student",
      name: "Test Student",
      email: "student@esnex.com",
    },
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

  const origPost = axios.post;
  const savedEnv = {
    AI_PROVIDER: process.env.AI_PROVIDER,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GROQ_MODEL: process.env.GROQ_MODEL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  };

  const restoreEnv = () => {
    Object.entries(savedEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
  };

  const results = [];
  const record = async (name, fn) => {
    try {
      await fn();
      console.log(`PASS: ${name}`);
      results.push({ name, ok: true });
    } catch (err) {
      console.error(`FAIL: ${name} -> ${err.stack || err.message}`);
      results.push({ name, ok: false, error: err.message });
    }
  };

  const User = getModel("User");
  const Assessment = getModel("Assessment");
  const AssessmentAttempt = getModel("AssessmentAttempt");
  const AssessmentEnrollment = getModel("AssessmentEnrollment");

  const studentId = String(new mongoose.Types.ObjectId());
  const otherStudentId = String(new mongoose.Types.ObjectId());
  const studentUser = {
    id: studentId,
    _id: studentId,
    role: "student",
    name: "Aminata Jallow",
    email: "aminata@esnex.test",
  };

  await User.create({
    _id: studentId,
    name: "Aminata Jallow",
    email: "aminata@esnex.test",
    password: "hashed_password_placeholder",
    role: "student",
  });

  await User.create({
    _id: otherStudentId,
    name: "Other Student",
    email: "other@esnex.test",
    password: "hashed_password_placeholder",
    role: "student",
  });

  const assessmentId = String(new mongoose.Types.ObjectId());
  const formalPrompt =
    "Write a letter to the Editor of a national newspaper discussing two causes of youth unemployment in your country and suggesting two practical solutions.";
  const informalPrompt =
    "Write a letter to your elder brother studying abroad telling him about two major changes that have happened in your school recently and asking for his advice on choosing your subjects.";

  await Assessment.create({
    _id: assessmentId,
    name: "WAEC English Letter Writing Mock",
    type: "global",
    subject: "English Language",
    totalMarks: 50,
    passingScore: 50,
    duration: 45,
    status: "published",
    visibility: true,
    markingScheme: {
      aiTheoryMarking: true,
    },
    questions: [
      {
        questionId: "eng-letter-formal-1",
        questionType: "essay",
        type: "letter writing",
        letter_type: "formal",
        prompt: formalPrompt,
        totalMarks: 50,
      },
    ],
  });

  await AssessmentEnrollment.create({
    _id: String(new mongoose.Types.ObjectId()),
    assessmentId,
    studentId,
    accessGranted: true,
    paymentStatus: "paid",
    attempts: 0,
    bestScore: 0,
    bestPercentage: 0,
  });

  async function createLetterAttempt({
    letterType = "formal",
    prompt = formalPrompt,
  } = {}) {
    const attemptDoc = await AssessmentAttempt.create({
      assessmentType: "standard",
      assessmentTypeRef: "StandardAssessment",
      assessmentId,
      studentId,
      status: "in-progress",
      duration: 45,
      totalMarks: 50,
      questions: [
        {
          questionId: `letter-${letterType}-q1`,
          questionType: "essay",
          type: "letter",
          essayType: "letter writing",
          letter_type: letterType,
          prompt,
          text: prompt,
          totalMarks: 50,
        },
      ],
    });
    return attemptDoc;
  }

  try {
    // ------------------------------------------------------------------
    // PART A & E: Groq Provider Integration, Env Config, & Honest Errors
    // ------------------------------------------------------------------
    await record("Groq provider defaults & GROQ_MODEL env override + free Gemini fallback", async () => {
      process.env.GROQ_API_KEY = "gsk_test_key_valid_sample_1234567890";
      process.env.GEMINI_API_KEY = "AIza_test_gemini_free_key_1234567890";
      delete process.env.AI_PROVIDER;
      delete process.env.ALLOW_LEGACY_AI_PROVIDER;
      delete process.env.FORCE_AI_PROVIDER;
      delete process.env.GROQ_MODEL;
      assert.strictEqual(aiProvider.getActiveProvider(), "gemini");
      assert.strictEqual(aiProvider.getEffectiveModel(), "gemini-4-hydrogen");

      process.env.AI_PROVIDER = "groq";
      assert.strictEqual(aiProvider.getActiveProvider(), "groq");
      assert.strictEqual(aiProvider.getEffectiveModel(), "openai/gpt-oss-120b");

      process.env.GROQ_MODEL = "openai/gpt-oss-20b";
      assert.strictEqual(aiProvider.getEffectiveModel(), "openai/gpt-oss-20b");

      // When AI_PROVIDER=gemini, Gemini must remain selected even if GROQ_API_KEY is configured
      process.env.AI_PROVIDER = "gemini";
      assert.strictEqual(aiProvider.getActiveProvider(), "gemini");

      // Removing GROQ_API_KEY falls back to free-tier Gemini
      delete process.env.GROQ_API_KEY;
      assert.strictEqual(aiProvider.getActiveProvider(), "gemini");
      assert.strictEqual(aiProvider.getEffectiveModel(), "gemini-4-hydrogen");

      delete process.env.AI_PROVIDER;
      assert.strictEqual(aiProvider.getActiveProvider(), "gemini");

      // Paid OpenAI is never silently selected without explicit ALLOW_LEGACY_AI_PROVIDER=true
      process.env.AI_PROVIDER = "openai";
      assert.strictEqual(aiProvider.getActiveProvider(), "gemini");
      process.env.ALLOW_LEGACY_AI_PROVIDER = "true";
      assert.strictEqual(aiProvider.getActiveProvider(), "openai");
      delete process.env.ALLOW_LEGACY_AI_PROVIDER;
      delete process.env.GEMINI_API_KEY;
    });

    await record("Groq provider uses Bearer token, official URL, & configured model", async () => {
      process.env.AI_PROVIDER = "groq";
      process.env.GROQ_API_KEY = "gsk_test_secret_token_987654321";
      process.env.GROQ_MODEL = "openai/gpt-oss-120b";

      let captured = null;
      axios.post = async (url, payload, config) => {
        captured = { url, payload, config };
        return {
          data: {
            model: payload.model,
            choices: [{ message: { content: "Groq hello response" } }],
          },
        };
      };

      const res = await aiProvider.chat({
        messages: [{ role: "user", content: "Explain photosynthesis briefly." }],
        systemInstruction: "Be concise.",
      });

      assert.strictEqual(res.provider, "groq");
      assert.strictEqual(res.model, "openai/gpt-oss-120b");
      assert.strictEqual(res.content, "Groq hello response");
      assert.strictEqual(
        captured.url,
        "https://api.groq.com/openai/v1/chat/completions",
      );
      assert.strictEqual(
        captured.config.headers.Authorization,
        "Bearer gsk_test_secret_token_987654321",
      );
      assert.strictEqual(captured.payload.model, "openai/gpt-oss-120b");
    });

    await record("Groq 429 rate limit never silently falls back to paid Gemini/OpenAI", async () => {
      process.env.AI_PROVIDER = "groq";
      process.env.GROQ_API_KEY = "gsk_test_secret_token_987654321";
      process.env.GROQ_MODEL = "openai/gpt-oss-120b";
      process.env.GEMINI_API_KEY = "AIza_fake_paid_gemini_key_123456";
      process.env.OPENAI_API_KEY = "sk-fake_paid_openai_key_123456";

      const calledUrls = [];
      axios.post = async (url) => {
        calledUrls.push(url);
        const err = new Error("Request failed with status code 429");
        err.response = {
          status: 429,
          headers: { "retry-after": "30" },
          data: { error: { code: "rate_limit_exceeded", message: "Rate limit reached" } },
        };
        throw err;
      };

      let caught = null;
      try {
        await aiProvider.chat({ messages: [{ role: "user", content: "Help me" }] });
      } catch (err) {
        caught = err;
      }

      assert.ok(caught, "Expected 429 error to throw");
      assert.strictEqual(caught.code, "RATE_LIMIT");
      assert.strictEqual(caught.status, 429);
      assert.strictEqual(calledUrls.length, 1);
      assert.ok(calledUrls.every((u) => u.includes("api.groq.com")));
    });

    await record("Groq 404 model unavailable tries free fallback openai/gpt-oss-20b, 401 & network handled cleanly", async () => {
      process.env.AI_PROVIDER = "groq";
      process.env.GROQ_API_KEY = "gsk_test_secret_token_987654321";
      process.env.GROQ_MODEL = "openai/gpt-oss-120b";

      const triedModels = [];
      axios.post = async (url, payload) => {
        triedModels.push(payload.model);
        if (payload.model === "openai/gpt-oss-120b") {
          const err = new Error("Model not found");
          err.response = { status: 404, data: { error: { code: "model_not_found" } } };
          throw err;
        }
        return {
          data: {
            model: payload.model,
            choices: [{ message: { content: "Fallback 20b OK" } }],
          },
        };
      };

      const res = await aiProvider.chat({ messages: [{ role: "user", content: "Hi" }] });
      assert.deepStrictEqual(triedModels, ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
      assert.strictEqual(res.content, "Fallback 20b OK");

      // 401 invalid API key
      axios.post = async () => {
        const err = new Error("Unauthorized");
        err.response = { status: 401, data: { error: { code: "invalid_api_key", message: "Invalid API Key" } } };
        throw err;
      };
      await assert.rejects(
        () => aiProvider.chat({ messages: [{ role: "user", content: "Hi" }] }),
        (e) => e.code === "INVALID_API_KEY" && e.status === 401,
      );

      // Network error
      axios.post = async () => {
        const err = new Error("connect ECONNREFUSED");
        err.code = "ECONNREFUSED";
        throw err;
      };
      await assert.rejects(
        () => aiProvider.chat({ messages: [{ role: "user", content: "Hi" }] }),
        (e) => e.code === "NETWORK_ERROR" && e.status === 503,
      );

      // Missing API key
      delete process.env.GROQ_API_KEY;
      await assert.rejects(
        () => aiProvider.chat({ messages: [{ role: "user", content: "Hi" }] }),
        (e) => e.code === "AI_PROVIDER_NOT_CONFIGURED" && e.status === 503,
      );
    });

    await record("AI Assistant controller chat & diag mask secrets and return honest 429/503 messages", async () => {
      process.env.AI_PROVIDER = "groq";
      process.env.GROQ_API_KEY = "gsk_super_secret_do_not_leak_9999";
      process.env.GROQ_MODEL = "openai/gpt-oss-120b";

      // Diag + Chat success
      axios.post = async () => ({
        data: {
          model: "openai/gpt-oss-120b",
          choices: [{ message: { content: "Here is your WASSCE tip!" } }],
        },
      });

      const diagCall = createMockReqRes({ user: studentUser });
      await aiAssistantController.test(diagCall.req, diagCall.res);
      assert.strictEqual(diagCall.res.data.activeProvider, "groq");
      assert.strictEqual(diagCall.res.data.resolvedModel, "openai/gpt-oss-120b");
      assert.strictEqual(diagCall.res.data.configured, true);
      assert.strictEqual(diagCall.res.data.fallbackConfigured, true);
      assert.strictEqual(diagCall.res.data.env, undefined);
      assert.ok(
        !JSON.stringify(diagCall.res.data).includes("gsk_super_secret_do_not_leak_9999"),
        "Diagnostic output must never leak full secret key",
      );

      const chatOk = createMockReqRes({
        user: studentUser,
        body: { messages: [{ role: "user", content: "Give me WASSCE tips" }] },
      });
      await aiAssistantController.chat(chatOk.req, chatOk.res);
      assert.strictEqual(chatOk.res.statusCode, 200);
      assert.strictEqual(chatOk.res.data.provider, "groq");

      // Rate limit 429
      axios.post = async () => {
        const err = new Error("Rate limit");
        err.response = { status: 429, data: { error: { code: "rate_limit_exceeded" } } };
        throw err;
      };
      const chat429 = createMockReqRes({
        user: studentUser,
        body: { messages: [{ role: "user", content: "Help me" }] },
      });
      await aiAssistantController.chat(chat429.req, chat429.res);
      assert.strictEqual(chat429.res.statusCode, 429);
      assert.ok(chat429.res.data.message.toLowerCase().includes("usage limit"));
      assert.ok(chat429.res.data.message.toLowerCase().includes("try again later"));
      assert.strictEqual(chat429.res.data.details, undefined);
    });

    await record("WAEC validator enforces Content<=15, Expression<=10, WordCount<=5 & deterministic WordCount scoring", async () => {
      assert.strictEqual(aiMarkingService.calculateWordCountScore(0, 450, 5), 0);
      assert.strictEqual(aiMarkingService.calculateWordCountScore(225, 450, 5), 2.5);
      assert.strictEqual(aiMarkingService.calculateWordCountScore(450, 450, 5), 5);
      assert.strictEqual(aiMarkingService.calculateWordCountScore(520, 450, 5), 5);

      // Content > 15 must reject
      assert.throws(
        () =>
          aiMarkingService.validateAndBuildWaecLetterReport({
            parsed: {
              categoryScores: {
                Content: 18, // max is 15!
                Organization: 8,
                Expression: 8,
                MechanicalAccuracy: 7,
                WordCount: 4,
              },
            },
            rubric: aiMarkingService.WAEC_LETTER_RUBRIC,
            studentAnswer: "Sample",
            letterType: "formal",
            minimumWordCount: 450,
            provider: "groq",
            model: "openai/gpt-oss-120b",
          }),
        (e) => e.code === "INVALID_AI_SCORES",
      );

      // Expression > 10 must reject
      assert.throws(
        () =>
          aiMarkingService.validateAndBuildWaecLetterReport({
            parsed: {
              categoryScores: {
                Content: 12,
                Organization: 8,
                Expression: 15, // max is 10!
                MechanicalAccuracy: 7,
              },
            },
            rubric: aiMarkingService.WAEC_LETTER_RUBRIC,
            studentAnswer: "Sample",
            letterType: "formal",
            minimumWordCount: 450,
            provider: "groq",
            model: "openai/gpt-oss-120b",
          }),
        (e) => e.code === "INVALID_AI_SCORES",
      );

      assert.throws(
        () =>
          aiMarkingService.validateAndBuildWaecLetterReport({
            parsed: {
              categoryScores: {
                Content: 8,
                Organization: -1,
                Expression: 8,
                MechanicalAccuracy: 7,
              },
            },
            rubric: aiMarkingService.WAEC_LETTER_RUBRIC,
            studentAnswer: "Sample",
            letterType: "formal",
            minimumWordCount: 450,
            provider: "groq",
            model: "openai/gpt-oss-120b",
          }),
        (e) => e.code === "INVALID_AI_SCORES",
      );

      assert.throws(
        () =>
          aiMarkingService.validateAndBuildWaecLetterReport({
            parsed: {
              categoryScores: {
                Content: 8,
                Organization: 7,
                Expression: "ten",
                MechanicalAccuracy: 7,
              },
            },
            rubric: aiMarkingService.WAEC_LETTER_RUBRIC,
            studentAnswer: "Sample",
            letterType: "formal",
            minimumWordCount: 450,
            provider: "groq",
            model: "openai/gpt-oss-120b",
          }),
        (e) => e.code === "INVALID_AI_SCORES",
      );
    });

    // ------------------------------------------------------------------
    // PART F: All 10 End-to-End WAEC Letter Marking Scenarios
    // ------------------------------------------------------------------
    process.env.AI_PROVIDER = "groq";
    process.env.GROQ_API_KEY = "gsk_test_secret_token_987654321";
    process.env.GROQ_MODEL = "openai/gpt-oss-120b";

    const stubGroqJson = (jsonObj, onPrompt) => {
      axios.post = async (url, payload) => {
        if (onPrompt) onPrompt(payload);
        return {
          data: {
            model: payload.model,
            choices: [{ message: { content: JSON.stringify(jsonObj) } }],
          },
        };
      };
    };

    // Helper to build a well-developed >=450-word body for full WordCount testing
    const makeWordCountFiller = (sentence, targetWords = 460) => {
      const words = [];
      const tokens = sentence.trim().split(/\s+/);
      while (words.length < targetWords) {
        words.push(...tokens);
      }
      return words.slice(0, targetWords).join(" ");
    };

    // Scenario 1: Excellent formal letter
    await record("Part F Scenario 1: Excellent formal letter (exact 50-mark math w/ Content 15, Expression 10, WordCount 5)", async () => {
      const attempt = await createLetterAttempt({ letterType: "formal", prompt: formalPrompt });
      let seenPrompt = "";
      stubGroqJson(
        {
          detectedLetterType: "formal",
          categoryScores: {
            Content: 13,
            Organization: 9,
            Expression: 9,
            MechanicalAccuracy: 8.5,
            WordCount: 5,
          },
          categoryFeedback: {
            Content: "Addresses both causes and practical solutions thoroughly.",
            Organization: "Follows official formal letter layout with heading and Yours faithfully.",
            Expression: "Sophisticated formal register with varied sentence structures.",
            MechanicalAccuracy: "Only three minor half-mark mechanical slips.",
            WordCount: "Meets and exceeds the 450-word WAEC target length.",
          },
          strengths: ["Clear structure", "Well-developed practical solutions"],
          weaknesses: ["Minor comma slip in paragraph three"],
          corrections: [
            {
              error: "however government must",
              correction: "however, government must",
              type: "punctuation",
              explanation: "Use a comma after introductory conjunctive adverb 'however'.",
            },
          ],
          suggestions: ["Double-check transitional punctuation."],
          examinerComment: "A very strong, well-focused formal letter meeting WAEC Distinction standards.",
        },
        (p) => {
          seenPrompt = p.messages.map((m) => m.content).join("\n");
        },
      );

      assert.ok(seenPrompt === "");
      const formalBody = makeWordCountFiller(
        "Youth unemployment stems largely from skills mismatch between secondary curricula and industry demands as well as limited access to startup capital for young entrepreneurs across urban and rural municipalities.",
        445,
      );
      const formalEssay =
        `P.O. Box 412,\nBanjul.\n14th October, 2026.\n\nThe Editor,\nThe Daily Observer,\nBanjul.\n\nDear Sir,\n\nYOUTH UNEMPLOYMENT: CAUSES AND PRACTICAL SOLUTIONS\n\n${formalBody}\n\nYours faithfully,\n[Signature]\nAminata Jallow`;

      const { req, res } = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
        body: {
          answers: [
            {
              questionId: `letter-formal-q1`,
              studentAnswer: formalEssay,
              // Security check: client attempts to inject higher scores & fake rubric!
              marks: 100,
              totalMarks: 200,
              rubric: { Content: 100 },
            },
          ],
        },
      });

      await submitAssessment(req, res);
      assert.strictEqual(res.statusCode, 200);
      assert.ok(seenPrompt.includes("FORMAL LETTER"));
      assert.ok(seenPrompt.includes("Yours faithfully"));
      assert.strictEqual(res.data.markingStatus, "marked");
      assert.strictEqual(res.data.totalMarks, 50);
      assert.strictEqual(res.data.obtainedMarks, 44.5);
      assert.strictEqual(res.data.percentage, 89);
      assert.strictEqual(res.data.grade, "A");
      assert.strictEqual(res.data.attempt.obtainedMarks, 44.5);
      assert.strictEqual(res.data.attempt.aiReport.totalMarks, 50);
      assert.strictEqual(res.data.attempt.aiReport.categoryScores.WordCount, 5);
      assert.deepStrictEqual(res.data.attempt.aiReport.categoryTotalMarks, {
        Content: 15,
        Organization: 10,
        Expression: 10,
        MechanicalAccuracy: 10,
        WordCount: 5,
      });
    });

    // Scenario 2: Weak formal letter
    await record("Part F Scenario 2: Weak formal letter", async () => {
      const attempt = await createLetterAttempt({ letterType: "formal", prompt: formalPrompt });
      stubGroqJson({
        detectedLetterType: "formal",
        categoryScores: { Content: 4, Organization: 3.5, Expression: 4, MechanicalAccuracy: 3, WordCount: 0 },
        categoryFeedback: {
          Content: "Only one cause was mentioned with thin detail.",
          Organization: "Missing recipient designation and formal heading.",
          Expression: "Colloquial phrasing unsuitable for a newspaper editor.",
          MechanicalAccuracy: "Frequent spelling and punctuation errors.",
        },
        strengths: ["Attempted to address unemployment"],
        weaknesses: ["Incomplete task coverage", "Informal tone"],
        corrections: [
          { error: "Hi Sir", correction: "Dear Sir,", type: "punctuation", explanation: "Use formal salutation." },
        ],
        suggestions: ["Include all required formal features and two clear solutions."],
        examinerComment: "Below pass standard due to incomplete content and poor formal register.",
      });

      const { req, res } = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
        body: {
          answers: [{ questionId: "letter-formal-q1", studentAnswer: "Hi Sir, jobs are hard because corruption..." }],
        },
      });
      await submitAssessment(req, res);
      assert.strictEqual(res.data.obtainedMarks, 14.5);
      assert.strictEqual(res.data.percentage, 29);
      assert.strictEqual(res.data.grade, "F");
      assert.strictEqual(res.data.status, "FAIL");
    });

    // Scenario 3: Excellent informal letter
    await record("Part F Scenario 3: Excellent informal letter (informal rules ONLY, no formal penalties)", async () => {
      const attempt = await createLetterAttempt({ letterType: "informal", prompt: informalPrompt });
      let seenPrompt = "";
      stubGroqJson(
        {
          detectedLetterType: "informal",
          categoryScores: { Content: 13, Organization: 9, Expression: 9, MechanicalAccuracy: 9, WordCount: 5 },
          categoryFeedback: {
            Content: "Describes two school changes vividly and seeks advice clearly.",
            Organization: "Natural informal layout with writer's address, friendly greeting, and affectionate close.",
            Expression: "Warm, engaging, personal tone appropriate for an elder brother.",
            MechanicalAccuracy: "Clean mechanics with only two minor slips.",
          },
          strengths: ["Warm authentic tone", "All instructions covered"],
          weaknesses: ["Slightly abrupt transition before closing"],
          corrections: [],
          suggestions: ["Keep refining paragraph transitions."],
          examinerComment: "An exemplary informal letter worthy of Distinction.",
        },
        (p) => {
          seenPrompt = p.messages.map((m) => m.content).join("\n");
        },
      );

      const informalBody = makeWordCountFiller(
        "Our school recently commissioned a modern science laboratory and introduced afternoon debate seminars that have energized every student on campus, and I really value your guidance on choosing science electives.",
        445,
      );
      const { req, res } = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
        body: {
          answers: [
            {
              questionId: "letter-informal-q1",
              studentAnswer:
                `Serekunda,\n14th October, 2026.\n\nDear Brother Lamin,\n\n${informalBody}\n\nYour loving sister,\nAminata.`,
            },
          ],
        },
      });

      await submitAssessment(req, res);
      assert.ok(seenPrompt.includes("INFORMAL LETTER"));
      assert.ok(seenPrompt.includes("Do NOT require a recipient's designation/address"));
      assert.strictEqual(res.data.obtainedMarks, 45);
      assert.strictEqual(res.data.percentage, 90);
      assert.strictEqual(res.data.grade, "A+");
      assert.strictEqual(res.data.attempt.aiReport.letterType, "informal");
    });

    // Scenario 4: Weak informal letter
    await record("Part F Scenario 4: Weak informal letter", async () => {
      const attempt = await createLetterAttempt({ letterType: "informal", prompt: informalPrompt });
      stubGroqJson({
        detectedLetterType: "informal",
        categoryScores: { Content: 5, Organization: 4, Expression: 4, MechanicalAccuracy: 4, WordCount: 0 },
        strengths: ["Friendly opening"],
        weaknesses: ["Only mentioned one change", "Did not ask for subject advice"],
        corrections: [{ error: "i dont know", correction: "I don't know", type: "capitalisation", explanation: "Capitalise 'I' and add apostrophe." }],
        suggestions: ["Respond to every bullet of the prompt."],
        examinerComment: "Inadequate development and missing request for advice.",
      });

      const { req, res } = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
        body: {
          answers: [{ questionId: "letter-informal-q1", studentAnswer: "Dear Bro, our school got a new gate. i dont know." }],
        },
      });
      await submitAssessment(req, res);
      assert.strictEqual(res.data.obtainedMarks, 17);
      assert.strictEqual(res.data.percentage, 34);
      assert.strictEqual(res.data.grade, "F");
    });

    // Scenario 5: Letter with spelling & punctuation mistakes & proportional WordCount
    await record("Part F Scenario 5: Letter with spelling & punctuation mistakes", async () => {
      const attempt = await createLetterAttempt({ letterType: "formal", prompt: formalPrompt });
      stubGroqJson({
        detectedLetterType: "formal",
        categoryScores: { Content: 10, Organization: 7, Expression: 6, MechanicalAccuracy: 2.5, WordCount: 2 },
        strengths: ["Relevant ideas"],
        weaknesses: ["Numerous spelling and punctuation mistakes reduced mechanical accuracy"],
        corrections: [
          { error: "goverment", correction: "government", type: "spelling", explanation: "Missing 'n' before 'm'." },
          { error: "unemployement", correction: "unemployment", type: "spelling", explanation: "No 'e' after 'employ'." },
          { error: "youths doesnt have", correction: "youths do not have", type: "grammar", explanation: "Subject-verb agreement with plural subject." },
        ],
        suggestions: ["Proofread carefully for spelling and agreement."],
        examinerComment: "Good ideas, but repeated mechanical errors cost 7.5 marks.",
      });

      const midLengthText = makeWordCountFiller(
        "Dear Sir, the goverment must solve unemployement because youths doesnt have jobs in country.",
        180,
      );
      const { req, res } = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
        body: {
          answers: [
            {
              questionId: "letter-formal-q1",
              studentAnswer: midLengthText,
            },
          ],
        },
      });
      await submitAssessment(req, res);
      assert.strictEqual(res.data.attempt.aiReport.categoryScores.WordCount, 2);
      assert.strictEqual(res.data.obtainedMarks, 27.5);
      assert.strictEqual(res.data.percentage, 55);
      assert.strictEqual(res.data.grade, "C");
      assert.strictEqual(res.data.attempt.aiReport.corrections.length, 3);
    });

    // Scenario 6: Off-topic letter (doesn't answer question)
    await record("Part F Scenario 6: Off-topic letter scores Content=0 despite word count", async () => {
      const attempt = await createLetterAttempt({ letterType: "formal", prompt: formalPrompt });
      let seenPrompt = "";
      stubGroqJson(
        {
          detectedLetterType: "formal",
          categoryScores: { Content: 0, Organization: 4, Expression: 4, MechanicalAccuracy: 5, WordCount: 5 },
          strengths: [],
          weaknesses: ["Completely off-topic; describes a football match instead of youth unemployment."],
          corrections: [],
          suggestions: ["Read the question carefully and plan relevant points before writing."],
          examinerComment: "Zero marks for Content as the response is entirely off-topic.",
        },
        (p) => {
          seenPrompt = p.messages.map((m) => m.content).join("\n");
        },
      );

      const offTopicLong = makeWordCountFiller(
        "Yesterday I went to the stadium to watch an exciting football match with my friends.",
        460,
      );
      const { req, res } = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
        body: {
          answers: [
            {
              questionId: "letter-formal-q1",
              studentAnswer: offTopicLong,
            },
          ],
        },
      });
      await submitAssessment(req, res);
      assert.ok(seenPrompt.includes("award 0 for Content if the letter does not answer the question at all"));
      assert.strictEqual(res.data.attempt.aiReport.categoryScores.Content, 0);
      assert.strictEqual(res.data.attempt.aiReport.categoryScores.WordCount, 5);
      assert.strictEqual(res.data.obtainedMarks, 18);
      assert.strictEqual(res.data.percentage, 36);
    });

    // Scenario 7: Very short letter
    await record("Part F Scenario 7: Very short letter evaluated against WAEC length expectation", async () => {
      const attempt = await createLetterAttempt({ letterType: "formal", prompt: formalPrompt });
      stubGroqJson({
        detectedLetterType: "formal",
        categoryScores: { Content: 3, Organization: 3, Expression: 3, MechanicalAccuracy: 3, WordCount: 0 },
        strengths: ["Mentions topic directly"],
        weaknesses: ["Grossly underdeveloped (~15 words vs ~450-word WAEC expectation)"],
        corrections: [],
        suggestions: ["Develop each cause and solution into full paragraphs."],
        examinerComment: "Far too brief to develop adequate ideas or sustain WAEC standards.",
      });

      const { req, res } = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
        body: {
          answers: [{ questionId: "letter-formal-q1", studentAnswer: "Dear Sir, unemployment happens from lack of skills. Government should build schools. Yours faithfully, Aminata." }],
        },
      });
      await submitAssessment(req, res);
      assert.strictEqual(res.data.obtainedMarks, 12);
      assert.strictEqual(res.data.percentage, 24);
      assert.strictEqual(res.data.attempt.answers[0].aiReport.wordCount, 15);
      assert.strictEqual(res.data.attempt.answers[0].aiReport.categoryScores.WordCount, 0);
    });

    // Scenario 8: Empty submission
    await record("Part F Scenario 8: Empty submission deterministically awards 0/50 without AI call", async () => {
      const attempt = await createLetterAttempt({ letterType: "formal", prompt: formalPrompt });
      let apiCalled = false;
      axios.post = async () => {
        apiCalled = true;
        throw new Error("Should not call Groq for blank submission");
      };

      const { req, res } = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
        body: {
          answers: [{ questionId: "letter-formal-q1", studentAnswer: "   " }],
        },
      });
      await submitAssessment(req, res);
      assert.strictEqual(apiCalled, false);
      assert.strictEqual(res.data.obtainedMarks, 0);
      assert.strictEqual(res.data.totalMarks, 50);
      assert.strictEqual(res.data.percentage, 0);
      assert.strictEqual(res.data.grade, "F");
      assert.strictEqual(res.data.markingStatus, "marked");
    });

    // Scenario 9: Valid submission when AI provider is available (+ getAttempt persistence + auth check)
    await record("Part F Scenario 9: Valid submission persists WAEC result & blocks unauthorized user on aiMarkAttempt", async () => {
      const attempt = await createLetterAttempt({ letterType: "formal", prompt: formalPrompt });
      stubGroqJson({
        detectedLetterType: "formal",
        categoryScores: { Content: 11, Organization: 8, Expression: 7, MechanicalAccuracy: 7, WordCount: 5 },
        strengths: ["Coherent argument"],
        weaknesses: ["Could add more concrete local examples"],
        corrections: [],
        suggestions: ["Expand solution 2 with statistics or examples."],
        examinerComment: "Good credit-to-very-good performance overall.",
      });

      const validBody = makeWordCountFiller(
        "Youth unemployment is caused by skills mismatch and limited startup credit and can be addressed through technical institutes and microfinance.",
        445,
      );
      const submitCall = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
        body: {
          answers: [
            {
              questionId: "letter-formal-q1",
              studentAnswer:
                `P.O. Box 10,\nBanjul.\n14th October, 2026.\n\nThe Editor,\nDaily News,\nBanjul.\n\nDear Sir,\n\nUNEMPLOYMENT\n\n${validBody}\n\nYours faithfully,\nAminata Jallow`,
            },
          ],
        },
      });
      await submitAssessment(submitCall.req, submitCall.res);
      assert.strictEqual(submitCall.res.data.obtainedMarks, 38);
      assert.strictEqual(submitCall.res.data.percentage, 76);
      assert.strictEqual(submitCall.res.data.grade, "B+");

      const getCall = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
      });
      await getAttempt(getCall.req, getCall.res);
      assert.strictEqual(getCall.res.statusCode, 200);
      assert.strictEqual(getCall.res.data.attempt.obtainedMarks, 38);
      assert.strictEqual(getCall.res.data.attempt.grade, "B+");

      // Authorization check on aiMarkAttempt for another student
      const unauthCall = createMockReqRes({
        user: { id: otherStudentId, _id: otherStudentId, role: "student" },
        params: { attemptId: String(attempt._id) },
      });
      await aiMarkAttempt(unauthCall.req, unauthCall.res);
      assert.strictEqual(unauthCall.res.statusCode, 403);
    });

    // Scenario 10: Submission when free API quota is exhausted -> pending-review -> retry -> complete without duplicate attempts
    await record("Part F Scenario 10: Quota exhaustion fails honestly, leaves attempt pending, & safe retry completes without duplicates", async () => {
      const enrollBefore = await AssessmentEnrollment.findOne({ assessmentId, studentId });
      const attemptsBeforeCount = await AssessmentAttempt.countDocuments({ assessmentId, studentId });
      const attempt = await createLetterAttempt({ letterType: "formal", prompt: formalPrompt });

      // Simulate Groq 429 quota exhausted on initial submission
      axios.post = async () => {
        const err = new Error("Rate limit exceeded");
        err.response = {
          status: 429,
          headers: { "retry-after": "20" },
          data: { error: { code: "rate_limit_exceeded", message: "Quota exhausted" } },
        };
        throw err;
      };

      const retryBody = makeWordCountFiller(
        "Youth unemployment requires urgent vocational training, apprenticeship hubs, and agricultural enterprise investment across districts.",
        445,
      );
      const submitCall = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
        body: {
          answers: [
            {
              questionId: "letter-formal-q1",
              studentAnswer:
                `P.O. Box 12, Banjul.\nThe Editor, Banjul.\nDear Sir,\n${retryBody}\nYours faithfully,\nAminata Jallow`,
            },
          ],
        },
      });
      await submitAssessment(submitCall.req, submitCall.res);

      assert.strictEqual(submitCall.res.statusCode, 200);
      assert.strictEqual(submitCall.res.data.markingPending, true);
      assert.strictEqual(submitCall.res.data.retryAvailable, true);
      assert.strictEqual(submitCall.res.data.markingStatus, "unavailable");
      assert.strictEqual(submitCall.res.data.obtainedMarks, null);
      assert.strictEqual(submitCall.res.data.percentage, null);
      assert.strictEqual(submitCall.res.data.status, "PENDING_REVIEW");
      assert.strictEqual(submitCall.res.data.attempt.status, "pending-review");
      assert.strictEqual(submitCall.res.data.attempt.answers[0].aiMarked, false);

      const enrollMid = await AssessmentEnrollment.findOne({ assessmentId, studentId });
      const attemptsAfterSubmit = await AssessmentAttempt.countDocuments({ assessmentId, studentId });
      assert.strictEqual(attemptsAfterSubmit, attemptsBeforeCount + 1);
      assert.strictEqual(enrollMid.attempts, enrollBefore.attempts + 1);
      assert.strictEqual(enrollMid.bestScore, enrollBefore.bestScore);

      // Retry while still 429: must still return HTTP 429 cleanly
      const retry429 = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
      });
      await aiMarkAttempt(retry429.req, retry429.res);
      assert.strictEqual(retry429.res.statusCode, 429);
      assert.strictEqual(retry429.res.data.success, false);
      assert.strictEqual(retry429.res.data.retryAvailable, true);
      assert.strictEqual(retry429.res.data.markingStatus, "unavailable");

      // Provider recovers -> safe retry succeeds on SAME attempt _id without duplicating attempts
      stubGroqJson({
        detectedLetterType: "formal",
        categoryScores: { Content: 12, Organization: 8, Expression: 8, MechanicalAccuracy: 8, WordCount: 5 },
        strengths: ["Clear solutions proposed"],
        weaknesses: ["Could expand body paragraphs"],
        corrections: [],
        suggestions: ["Elaborate further on vocational training."],
        examinerComment: "Well-argued letter with solid formal register.",
      });

      const retryOk = createMockReqRes({
        user: studentUser,
        params: { attemptId: String(attempt._id) },
      });
      await aiMarkAttempt(retryOk.req, retryOk.res);
      assert.strictEqual(retryOk.res.statusCode, 200);
      assert.strictEqual(retryOk.res.data.success, true);
      assert.strictEqual(retryOk.res.data.markingStatus, "marked");
      assert.strictEqual(String(retryOk.res.data.attempt._id), String(attempt._id));
      assert.strictEqual(retryOk.res.data.attempt.status, "marked");
      assert.strictEqual(retryOk.res.data.attempt.obtainedMarks, 41);
      assert.strictEqual(retryOk.res.data.attempt.percentage, 82);
      assert.strictEqual(retryOk.res.data.attempt.grade, "A");

      const attemptsAfterRetry = await AssessmentAttempt.countDocuments({ assessmentId, studentId });
      const enrollFinal = await AssessmentEnrollment.findOne({ assessmentId, studentId });
      assert.strictEqual(attemptsAfterRetry, attemptsAfterSubmit, "Retry must not duplicate attempts");
      assert.strictEqual(enrollFinal.attempts, enrollMid.attempts, "Retry must not inflate enrollment attempts");
      assert.ok(enrollFinal.bestScore >= 41, "Enrollment bestScore should update after successful retry");
    });

    const failures = results.filter((r) => !r.ok);
    console.log(`\nSummary: ${results.length - failures.length}/${results.length} tests passed.`);
    if (failures.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    axios.post = origPost;
    restoreEnv();
    restoreCollections();
  }
}

run().catch((err) => {
  console.error("Fatal test error:", err);
  restoreCollections();
  process.exit(1);
});
