process.env.NODE_ENV = "test";
process.env.USE_MOCK_DB = "true";
process.env.FORCE_MOCK_DB = "true";

const fs = require("fs");
const path = require("path");
const assert = require("assert/strict");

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

const savedEnv = {
  AI_PROVIDER: process.env.AI_PROVIDER,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  GEMINI_TIMEOUT_MS: process.env.GEMINI_TIMEOUT_MS,
  ALLOW_GROQ_FALLBACK: process.env.ALLOW_GROQ_FALLBACK,
  FORCE_AI_PROVIDER: process.env.FORCE_AI_PROVIDER,
};

function restoreEnv() {
  for (const [key, val] of Object.entries(savedEnv)) {
    if (val === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = val;
    }
  }
}

const { getModel } = require("../config/adapter");
const aiProvider = require("../services/aiProvider");
const aiMarkingService = require("../services/aiMarkingService");
const { aiMarkAttempt } = require("../controllers/assessmentController");
const assessmentRoutes = require("../routes/assessmentRoutes");

function createMockReqRes({ params = {}, body = {}, user = null } = {}) {
  const req = {
    method: "POST",
    url: "/",
    ip: "127.0.0.1",
    connection: { remoteAddress: "127.0.0.1" },
    params,
    query: {},
    body,
    user,
    headers: {},
  };

  let statusCode = 200;
  let jsonBody = null;
  const res = {
    status(code) {
      statusCode = code;
      return res;
    },
    json(payload) {
      jsonBody = payload;
      return res;
    },
    getStatusCode: () => statusCode,
    getJson: () => jsonBody,
  };
  return { req, res };
}

async function seedSubmittedAttempt({
  studentId,
  status = "pending-review",
  markingStatus = "unavailable",
  answers = null,
  questions = null,
}) {
  const Assessment = getModel("Assessment");
  const AssessmentAttempt = getModel("AssessmentAttempt");

  const defaultQuestions = questions || [
    {
      _id: "q_rel_0",
      questionId: "q_rel_0",
      questionType: "theory",
      markingType: "answer_key",
      prompt: "SECRET_PROMPT_MARKER_ALPHA Define osmosis.",
      modelAnswer: "Movement of water across a semi-permeable membrane.",
      totalMarks: 10,
    },
    {
      _id: "q_rel_1",
      questionId: "q_rel_1",
      questionType: "theory",
      markingType: "answer_key",
      prompt: "SECRET_PROMPT_MARKER_BETA Explain diffusion.",
      modelAnswer: "Net movement of particles from high to low concentration.",
      totalMarks: 10,
    },
  ];

  const assessment = await Assessment.create({
    title: "AI Marking Reliability Test",
    type: "global",
    subject: "Biology",
    passingScore: 50,
    totalMarks: 20,
    isPublished: true,
    questions: defaultQuestions,
  });

  const defaultAnswers = answers || [
    {
      questionIndex: 0,
      questionId: "q_rel_0",
      questionType: "theory",
      questionText: defaultQuestions[0].prompt,
      studentAnswer: "SECRET_STUDENT_ANSWER_OSMOSIS water moves through membrane",
      totalMarks: 10,
      marks: 0,
      aiMarked: false,
      markingStatus: "unavailable",
    },
    {
      questionIndex: 1,
      questionId: "q_rel_1",
      questionType: "theory",
      questionText: defaultQuestions[1].prompt,
      studentAnswer: "SECRET_STUDENT_ANSWER_DIFFUSION particles spread out",
      totalMarks: 10,
      marks: 0,
      aiMarked: false,
      markingStatus: "unavailable",
    },
  ];

  const attempt = await AssessmentAttempt.create({
    assessmentId: assessment._id,
    studentId,
    status,
    markingStatus,
    questions: defaultQuestions,
    answers: defaultAnswers,
    totalMarks: 20,
    obtainedMarks: 0,
    percentage: 0,
    passed: false,
    grade: null,
  });

  return { assessment, attempt };
}

async function runTests() {
  const originalEvaluateAnswer = aiMarkingService.evaluateAnswer;
  const originalEvaluateComprehension = aiMarkingService.evaluateComprehensionOrSummary;
  const originalCallProvider = aiProvider.callProvider;
  const originalConsoleError = console.error;
  const originalConsoleLog = console.log;

  const passed = [];
  const runCase = async (name, fn) => {
    try {
      await fn();
      passed.push(name);
      originalConsoleLog(`PASS: ${name}`);
    } catch (err) {
      originalConsoleError(`FAIL: ${name}`);
      throw err;
    } finally {
      aiMarkingService.evaluateAnswer = originalEvaluateAnswer;
      aiMarkingService.evaluateComprehensionOrSummary = originalEvaluateComprehension;
      aiProvider.callProvider = originalCallProvider;
      console.error = originalConsoleError;
      console.log = originalConsoleLog;
      restoreEnv();
    }
  };

  try {
    // 1. Safe diagnostic logging
    await runCase("safe diagnostic logging omits secrets, prompts, answers, and PII", async () => {
      const fakeSecretKey = "AIzaSyFAKE_SECRET_KEY_VALUE_DO_NOT_LOG_987654";
      const fakeEmail = "student.private.pii@example.test";
      const { attempt } = await seedSubmittedAttempt({
        studentId: "stu_diag_owner",
      });

      const capturedErrors = [];
      console.error = (...args) => {
        capturedErrors.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
      };
      console.log = () => {};

      aiMarkingService.evaluateAnswer = async () => {
        const err = new Error(`Upstream failed for ${fakeSecretKey} and ${fakeEmail}`);
        err.provider = "gemini";
        err.model = "gemini-4-hydrogen";
        err.code = "PROVIDER_UNAVAILABLE";
        err.status = 503;
        err.upstreamStatus = 503;
        err.apiStatus = "UNAVAILABLE";
        err.retryable = true;
        err.upstreamMessage = `KEY=${fakeSecretKey} EMAIL=${fakeEmail} SECRET_STUDENT_ANSWER_OSMOSIS SECRET_PROMPT_MARKER_ALPHA`;
        throw err;
      };

      const { req, res } = createMockReqRes({
        params: { attemptId: String(attempt._id) },
        user: { _id: "stu_diag_owner", id: "stu_diag_owner", role: "student", email: fakeEmail },
      });

      await aiMarkAttempt(req, res);
      assert.equal(res.getStatusCode(), 503);

      const diagLines = capturedErrors.filter((line) => line.includes("[AI_MARK_DIAG]"));
      assert.ok(diagLines.length >= 1, "Expected at least one [AI_MARK_DIAG] log line");

      const jsonPart = diagLines[0].slice(diagLines[0].indexOf("{"));
      const parsed = JSON.parse(jsonPart);

      assert.equal(parsed.stage, "question_mark");
      assert.equal(parsed.attemptId, String(attempt._id));
      assert.equal(parsed.questionIndex, 0);
      assert.equal(parsed.provider, "gemini");
      assert.equal(parsed.model, "gemini-4-hydrogen");
      assert.equal(parsed.code, "PROVIDER_UNAVAILABLE");
      assert.equal(parsed.status, 503);
      assert.equal(parsed.upstreamStatus, 503);
      assert.equal(parsed.apiStatus, "UNAVAILABLE");
      assert.equal(parsed.retryable, true);

      const allowedKeys = new Set([
        "stage",
        "attemptId",
        "questionIndex",
        "provider",
        "model",
        "code",
        "status",
        "upstreamStatus",
        "apiStatus",
        "retryable",
      ]);
      for (const key of Object.keys(parsed)) {
        assert.ok(allowedKeys.has(key), `Unexpected diagnostic field: ${key}`);
      }

      const combinedLogs = capturedErrors.join("\n");
      assert.ok(!combinedLogs.includes(fakeSecretKey), "Diagnostic log leaked API key");
      assert.ok(!combinedLogs.includes(fakeEmail), "Diagnostic log leaked student email");
      assert.ok(!combinedLogs.includes("SECRET_STUDENT_ANSWER_OSMOSIS"), "Diagnostic log leaked student answer");
      assert.ok(!combinedLogs.includes("SECRET_PROMPT_MARKER_ALPHA"), "Diagnostic log leaked question prompt");
      assert.ok(!combinedLogs.includes("upstreamMessage"), "Diagnostic log leaked upstreamMessage");
    });

    // 2. Gemini JSON response handling + fallback retry without response_format on 400
    await runCase("runGeminiInteraction passes JSON response_format and retries once without it on 400 INVALID_ARGUMENT", async () => {
      const seenParams = [];
      const mockAi = {
        interactions: {
          async create(params) {
            seenParams.push(JSON.parse(JSON.stringify(params)));
            return { output_text: '{"categoryScores":{"Accuracy":4}}' };
          },
        },
      };

      const res1 = await aiProvider.runGeminiInteraction(mockAi, {
        modelName: aiProvider.PRIMARY_GEMINI_MODEL,
        input: "Return JSON",
        jsonMode: true,
        timeoutMs: 2000,
      });
      assert.equal(res1.content, '{"categoryScores":{"Accuracy":4}}');
      assert.deepEqual(seenParams[0].response_format, {
        type: "text",
        mime_type: "application/json",
      });

      const retryParams = [];
      let callCount = 0;
      const mockAiRejectFormat = {
        interactions: {
          async create(params) {
            callCount += 1;
            retryParams.push(JSON.parse(JSON.stringify(params)));
            if (callCount === 1) {
              const err = new Error("INVALID_ARGUMENT: response_format mime_type is not supported");
              err.status = 400;
              throw err;
            }
            return { output_text: '{"categoryScores":{"Accuracy":5}}' };
          },
        },
      };

      const res2 = await aiProvider.runGeminiInteraction(mockAiRejectFormat, {
        modelName: aiProvider.PRIMARY_GEMINI_MODEL,
        input: "Return JSON",
        jsonMode: true,
        timeoutMs: 2000,
      });
      assert.equal(callCount, 2);
      assert.deepEqual(retryParams[0].response_format, {
        type: "text",
        mime_type: "application/json",
      });
      assert.equal("response_format" in retryParams[1], false);
      assert.equal(res2.content, '{"categoryScores":{"Accuracy":5}}');
    });

    // 2b. Empty provider response preserves EMPTY_PROVIDER_RESPONSE
    await runCase("runGeminiInteraction throws EMPTY_PROVIDER_RESPONSE on blank response text", async () => {
      const mockAiEmpty = {
        interactions: {
          async create() {
            return { output_text: "   " };
          },
        },
      };

      await assert.rejects(
        () =>
          aiProvider.runGeminiInteraction(mockAiEmpty, {
            modelName: aiProvider.PRIMARY_GEMINI_MODEL,
            input: "Mark this",
            jsonMode: true,
            timeoutMs: 2000,
          }),
        (err) => {
          assert.equal(err.code, "EMPTY_PROVIDER_RESPONSE");
          assert.equal(err.status, 502);
          assert.equal(err.provider, "gemini");
          assert.equal(err.retryable, false);
          return true;
        },
      );
    });

    // 3. Invalid JSON & rubric score validation
    await runCase("safeParseJson validates JSON payloads and accepts fenced objects", async () => {
      for (const bad of ["", "   ", "not json at all", "[1,2,3]", "null", "42", '"text"']) {
        assert.throws(
          () => aiMarkingService.safeParseJson(bad),
          (err) => {
            assert.equal(err.code, "INVALID_AI_RESPONSE");
            assert.equal(err.status, 502);
            return true;
          },
          `Expected INVALID_AI_RESPONSE for input: ${JSON.stringify(bad)}`,
        );
      }

      const fenced = aiMarkingService.safeParseJson('```json\n{"categoryScores":{"Accuracy":0}}\n```');
      assert.deepEqual(fenced, { categoryScores: { Accuracy: 0 } });

      const plainFenced = aiMarkingService.safeParseJson('```\n{"score":3}\n```');
      assert.deepEqual(plainFenced, { score: 3 });
    });

    await runCase("evaluateAnswer and evaluateComprehensionOrSummary reject missing or non-numeric categoryScores and accept legitimate 0", async () => {
      const markingServicePath = require.resolve("../services/aiMarkingService");
      const originalMarkingCacheEntry = require.cache[markingServicePath];
      const withMockedProvider = (mockFn) => {
        aiProvider.callProvider = mockFn;
        delete require.cache[markingServicePath];
        return require("../services/aiMarkingService");
      };

      try {
        // Missing categoryScores in evaluateAnswer
        const svc1 = withMockedProvider(async () => ({
          content: JSON.stringify({ examinerComment: "Looks fine" }),
          provider: "gemini",
          model: "gemini-4-hydrogen",
        }));
        await assert.rejects(
          () =>
            svc1.evaluateAnswer({
              questionText: "Explain osmosis.",
              rubric: { Accuracy: 5, Completeness: 5 },
              studentAnswer: "Water moves across membrane.",
              totalMarks: 10,
            }),
          (err) => {
            assert.equal(err.code, "INVALID_AI_SCORES");
            assert.equal(err.status, 502);
            return true;
          },
        );

        // Non-numeric categoryScores in evaluateComprehensionOrSummary
        const svc2 = withMockedProvider(async () => ({
          content: JSON.stringify({
            categoryScores: { Relevance: "high", Accuracy: null },
          }),
          provider: "gemini",
          model: "gemini-4-hydrogen",
        }));
        await assert.rejects(
          () =>
            svc2.evaluateComprehensionOrSummary({
              passageText: "Poor harvests caused famine.",
              questionText: "State two effects.",
              studentAnswer: "People went hungry.",
              questionType: "comprehension",
              totalMarks: 5,
            }),
          (err) => {
            assert.equal(err.code, "INVALID_AI_SCORES");
            assert.equal(err.status, 502);
            return true;
          },
        );

        // Legitimate 0 score is accepted in evaluateAnswer
        const svc3 = withMockedProvider(async () => ({
          content: JSON.stringify({
            categoryScores: { Accuracy: 0, Completeness: 0 },
            totalScore: 0,
            examinerComment: "Answer does not address the question.",
          }),
          provider: "gemini",
          model: "gemini-4-hydrogen",
        }));
        const zeroRes = await svc3.evaluateAnswer({
          questionText: "Explain osmosis.",
          rubric: { Accuracy: 5, Completeness: 5 },
          studentAnswer: "I like football.",
          totalMarks: 10,
        });
        assert.equal(zeroRes.report.score, 0);
      } finally {
        require.cache[markingServicePath] = originalMarkingCacheEntry;
      }
    });

    // 4. Timeout handling & clamping
    await runCase("withTimeout, getGeminiTimeoutMs, and runGeminiInteraction enforce timeout cleanly without fallback hang", async () => {
      delete process.env.GEMINI_TIMEOUT_MS;
      assert.equal(aiProvider.getGeminiTimeoutMs(), aiProvider.DEFAULT_GEMINI_TIMEOUT_MS);

      process.env.GEMINI_TIMEOUT_MS = "100";
      assert.equal(aiProvider.getGeminiTimeoutMs(), 1000);

      process.env.GEMINI_TIMEOUT_MS = "999999";
      assert.equal(aiProvider.getGeminiTimeoutMs(), 60000);

      process.env.GEMINI_TIMEOUT_MS = "15000";
      assert.equal(aiProvider.getGeminiTimeoutMs(), 15000);

      await assert.rejects(
        () => aiProvider.withTimeout(new Promise(() => {}), 30, "gemini-4-hydrogen"),
        (err) => {
          assert.equal(err.name, "TimeoutError");
          assert.equal(err.code, "ETIMEDOUT");
          assert.equal(err.apiStatus, "DEADLINE_EXCEEDED");
          assert.equal(err.model, "gemini-4-hydrogen");
          return true;
        },
      );

      let calls = 0;
      const hangingAi = {
        interactions: {
          create() {
            calls += 1;
            return new Promise(() => {});
          },
        },
      };
      await assert.rejects(
        () =>
          aiProvider.runGeminiInteraction(hangingAi, {
            modelName: aiProvider.PRIMARY_GEMINI_MODEL,
            input: "Hang forever",
            jsonMode: true,
            timeoutMs: 40,
          }),
        (err) => {
          assert.equal(err.code, "NETWORK_ERROR");
          assert.equal(err.status, 503);
          assert.equal(err.apiStatus, "DEADLINE_EXCEEDED");
          assert.equal(err.fallbackEligible, false);
          return true;
        },
      );
      assert.equal(calls, 1, "Timeout must not retry or fall back to secondary model");
    });

    // 5. Partial assessment marking failure & preservation of successfully marked answers
    await runCase("aiMarkAttempt preserves completed marks on partial failure and resumes only unmarked answers on retry", async () => {
      console.error = () => {};
      console.log = () => {};

      const ownerId = "stu_partial_owner";
      const { attempt } = await seedSubmittedAttempt({ studentId: ownerId });

      const firstRunCalls = [];
      aiMarkingService.evaluateAnswer = async ({ questionText }) => {
        firstRunCalls.push(questionText);
        if (questionText.includes("ALPHA")) {
          return {
            report: {
              score: 8,
              totalScore: 8,
              categoryScores: { Accuracy: 4, Completeness: 4 },
              examinerComment: "Strong osmosis explanation.",
            },
          };
        }
        const err = new Error("Gemini temporarily unavailable");
        err.code = "NETWORK_ERROR";
        err.status = 503;
        err.provider = "gemini";
        err.model = "gemini-4-hydrogen";
        err.apiStatus = "DEADLINE_EXCEEDED";
        err.retryable = false;
        throw err;
      };

      const { req: req1, res: res1 } = createMockReqRes({
        params: { attemptId: String(attempt._id) },
        user: { _id: ownerId, id: ownerId, role: "student" },
      });
      await aiMarkAttempt(req1, res1);

      assert.equal(firstRunCalls.length, 2);
      assert.equal(res1.getStatusCode(), 503);
      const body1 = res1.getJson();
      assert.equal(body1.success, false);
      assert.equal(body1.partial, true);
      assert.equal(body1.markedCount, 1);
      assert.equal(body1.pendingCount, 1);
      assert.equal(body1.retryAvailable, true);
      assert.equal(body1.attempt.status, "pending-review");
      assert.equal(body1.attempt.markingStatus, "unavailable");
      assert.equal(body1.attempt.passed, false);
      assert.equal(body1.attempt.grade, null);

      const q0After = body1.attempt.answers.find((a) => a.questionIndex === 0);
      const q1After = body1.attempt.answers.find((a) => a.questionIndex === 1);
      assert.equal(q0After.aiMarked, true);
      assert.equal(q0After.marks, 8);
      assert.equal(q0After.markingStatus, "marked");
      assert.equal(q1After.aiMarked, false);
      assert.equal(q1After.marks, 0);

      // Verify persisted to mock DB too
      const reloaded = await getModel("AssessmentAttempt").findById(attempt._id);
      assert.equal(reloaded.answers.find((a) => a.questionIndex === 0).aiMarked, true);
      assert.equal(reloaded.answers.find((a) => a.questionIndex === 0).marks, 8);
      assert.equal(reloaded.status, "pending-review");

      // Retry: Q0 must NOT be re-called; only Q1 gets evaluated
      const secondRunCalls = [];
      aiMarkingService.evaluateAnswer = async ({ questionText }) => {
        secondRunCalls.push(questionText);
        return {
          report: {
            score: 7,
            totalScore: 7,
            categoryScores: { Accuracy: 4, Completeness: 3 },
            examinerComment: "Good diffusion answer.",
          },
        };
      };

      const { req: req2, res: res2 } = createMockReqRes({
        params: { attemptId: String(attempt._id) },
        user: { _id: ownerId, id: ownerId, role: "student" },
      });
      await aiMarkAttempt(req2, res2);

      assert.equal(secondRunCalls.length, 1);
      assert.ok(secondRunCalls[0].includes("BETA"), "Retry should only mark remaining pending question");
      assert.equal(res2.getStatusCode(), 200);
      const body2 = res2.getJson();
      assert.equal(body2.markedCount, 2);
      assert.equal(body2.pendingCount, 0);
      assert.equal(body2.failedCount, 0);
      assert.equal(body2.attempt.status, "marked");
      assert.equal(body2.attempt.markingStatus, "marked");
      assert.equal(body2.attempt.obtainedMarks, 15);
      assert.equal(body2.attempt.passed, true);
    });

    // 6. Security & ownership protections
    await runCase("ai-mark route protects with middleware and enforces ownership, submission state, and missing-attempt checks", async () => {
      const layer = assessmentRoutes.stack.find(
        (l) => l.route && l.route.path === "/:attemptId/ai-mark" && l.route.methods.post,
      );
      assert.ok(layer, "Expected POST /:attemptId/ai-mark route to exist");
      assert.ok(
        layer.route.stack.length >= 3,
        "Expected protect + aiMarkLimiter + aiMarkAttempt middleware stack",
      );

      const { attempt: submittedAttempt } = await seedSubmittedAttempt({
        studentId: "stu_owner_1",
        status: "pending-review",
      });

      // Wrong student -> 403
      const { req: reqForbidden, res: resForbidden } = createMockReqRes({
        params: { attemptId: String(submittedAttempt._id) },
        user: { _id: "stu_other_2", id: "stu_other_2", role: "student" },
      });
      await aiMarkAttempt(reqForbidden, resForbidden);
      assert.equal(resForbidden.getStatusCode(), 403);

      // In-progress attempt -> 409
      const { attempt: inProgressAttempt } = await seedSubmittedAttempt({
        studentId: "stu_owner_1",
        status: "in-progress",
      });
      const { req: reqConflict, res: resConflict } = createMockReqRes({
        params: { attemptId: String(inProgressAttempt._id) },
        user: { _id: "stu_owner_1", id: "stu_owner_1", role: "student" },
      });
      await aiMarkAttempt(reqConflict, resConflict);
      assert.equal(resConflict.getStatusCode(), 409);

      // Missing attempt -> 404
      const { req: reqMissing, res: resMissing } = createMockReqRes({
        params: { attemptId: "nonexistent_attempt_id_999" },
        user: { _id: "stu_owner_1", id: "stu_owner_1", role: "student" },
      });
      await aiMarkAttempt(reqMissing, resMissing);
      assert.equal(resMissing.getStatusCode(), 404);
    });

    originalConsoleLog(`\nALL ${passed.length} AI MARKING RELIABILITY TESTS PASSED`);
  } finally {
    aiMarkingService.evaluateAnswer = originalEvaluateAnswer;
    aiMarkingService.evaluateComprehensionOrSummary = originalEvaluateComprehension;
    aiProvider.callProvider = originalCallProvider;
    console.error = originalConsoleError;
    console.log = originalConsoleLog;
    restoreEnv();
    restoreCollections();
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
