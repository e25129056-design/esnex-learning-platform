"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const adapter = require("../config/adapter");
const {
  removeQuestionAnswers,
} = require("../services/questionGenerator.service");
const { checkAssessmentAccess } = require("../middleware/accessMiddleware");

const ASSESSMENT_ID = "507f1f77bcf86cd799439021";
const STUDENT_A = "507f1f77bcf86cd799439011";
const STUDENT_B = "507f1f77bcf86cd799439012";
const ATTEMPT_ID = "507f1f77bcf86cd799439099";

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[String(k).toLowerCase()] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

const SENSITIVE_KEYS = [
  "correctAnswer",
  "correct_answer",
  "correctOption",
  "expectedAnswer",
  "answer",
  "answerKey",
  "answer_key",
  "sampleAnswer",
  "modelAnswer",
  "model_answer",
  "referenceAnswer",
  "reference_answer",
  "explanation",
  "solution",
  "rationale",
  "markingScheme",
  "marking_scheme",
  "markingGuide",
  "marking_guide",
  "rubric",
  "gradingCriteria",
  "grading_criteria",
  "gradingRubric",
  "grading_rubric",
];

function assertNoSensitiveKeys(obj, label = "payload") {
  if (!obj || typeof obj !== "object") return;
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => assertNoSensitiveKeys(item, `${label}[${i}]`));
    return;
  }
  for (const key of Object.keys(obj)) {
    assert.equal(
      SENSITIVE_KEYS.includes(key),
      false,
      `Sensitive key "${key}" leaked in ${label}`,
    );
    assertNoSensitiveKeys(obj[key], `${label}.${key}`);
  }
}

test("1. Static public question JSON files removed while audio and backend bank stay intact", () => {
  const root = path.resolve(__dirname, "..", "..");
  assert.equal(
    fs.existsSync(
      path.join(root, "FRONTEND/esnex-frontend/public/questions/english/objective/questions.json"),
    ),
    false,
    "Answer-bearing objective JSON must not exist in frontend public/",
  );
  assert.equal(
    fs.existsSync(
      path.join(root, "FRONTEND/esnex-frontend/public/questions/english/oral/wassce/questions.json"),
    ),
    false,
    "Unused oral placeholder JSON must not exist in frontend public/",
  );
  assert.equal(
    fs.existsSync(
      path.join(root, "FRONTEND/esnex-frontend/public/questions/english/theory/essay/letter/questions.json"),
    ),
    false,
    "Unused theory placeholder JSON must not exist in frontend public/",
  );
  assert.equal(
    fs.existsSync(
      path.join(root, "FRONTEND/esnex-frontend/public/audio/english/oral/wassce/audio.mp3"),
    ),
    true,
    "Oral preview audio file must remain intact",
  );
  assert.equal(
    fs.existsSync(path.join(root, "BACKEND/questions/english")),
    true,
    "Server-side exam bank must remain intact",
  );
});

test("2. removeQuestionAnswers strips all answer, key, solution, and rubric fields recursively", () => {
  const input = [
    {
      toObject() {
        return {
          questionId: "q1",
          text: "Choose the vowel sound.",
          options: ["A", "B", "C", "D"],
          correctAnswer: "B",
          correct_answer: "B",
          correctOption: "B",
          expectedAnswer: "B",
          answer: "B",
          answerKey: "B",
          answer_key: "B",
          sampleAnswer: "Sample",
          modelAnswer: "Model",
          referenceAnswer: "Ref",
          explanation: "Because...",
          solution: "Step 1",
          rationale: "Phonetics",
          markingScheme: { total: 1 },
          markingGuide: "Guide",
          rubric: { accuracy: 1 },
          gradingCriteria: "Exact",
          gradingRubric: { total: 1 },
          questions: [{ id: "sub1", text: "Sub", answer: "C", rubric: { x: 1 } }],
          summary: {
            questions: [{ id: "sum1", text: "Sum", solution: "S", markingGuide: "G" }],
          },
        };
      },
    },
  ];
  const sanitized = removeQuestionAnswers(input);
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].questionId, "q1");
  assert.deepEqual(sanitized[0].options, ["A", "B", "C", "D"]);
  assertNoSensitiveKeys(sanitized, "sanitized");
});

test("3. startOralAssessment keeps answers server-side, returns sanitized questions, and getAttemptResume blocks other users", async () => {
  let savedAttemptDoc = null;
  const fakeModels = {
    Assessment: {
      findById: async (id) =>
        id === ASSESSMENT_ID
          ? { _id: ASSESSMENT_ID, subject: "english", name: "ENGLISH FOR WASSCE", status: "published" }
          : null,
    },
    AssessmentAttempt: {
      findOne: async () => null,
      create: async (payload) => {
        savedAttemptDoc = {
          ...payload,
          _id: ATTEMPT_ID,
          toObject() {
            return { ...this };
          },
          async save() {
            return this;
          },
        };
        return savedAttemptDoc;
      },
      findById: async (id) => (id === ATTEMPT_ID ? savedAttemptDoc : null),
    },
  };

  const origGetModel = adapter.getModel;
  adapter.getModel = (name) => fakeModels[name] || origGetModel(name);

  try {
    // Require after patching adapter so controller uses mocked models cleanly
    delete require.cache[require.resolve("../controllers/assessmentController")];
    const controller = require("../controllers/assessmentController");

    // 3a. Non-existent assessment returns 404
    const res404 = mockRes();
    await controller.startOralAssessment(
      {
        params: { assessmentId: "507f1f77bcf86cd799439088" },
        body: { oralType: "wassce" },
        user: { id: STUDENT_A, roleString: "student" },
      },
      res404,
    );
    assert.equal(res404.statusCode, 404);

    // 3b. Oral School refuses to start (400) with no fake placeholder prompts when real audio is missing
    const resSchoolBlocked = mockRes();
    await controller.startOralAssessment(
      {
        params: { assessmentId: ASSESSMENT_ID },
        body: { oralType: "wassce" },
        user: { id: STUDENT_A, roleString: "student" },
      },
      resSchoolBlocked,
    );
    assert.equal(resSchoolBlocked.statusCode, 400);
    assert.equal(savedAttemptDoc, null, "No placeholder attempt should be created for missing audio");

    // 3c. Valid student start for Oral Private loads real questions from oralprivate.json (no answers/rubrics leaked)
    const resStart = mockRes();
    await controller.startOralAssessment(
      {
        params: { assessmentId: ASSESSMENT_ID },
        body: { oralType: "private" },
        user: { id: STUDENT_A, roleString: "student" },
      },
      resStart,
    );
    assert.equal(resStart.statusCode, 200);
    assert.equal(String(resStart.body.attemptId), ATTEMPT_ID);
    assert.ok(Array.isArray(resStart.body.questions) && resStart.body.questions.length > 0);
    assert.equal(resStart.body.questionCount, resStart.body.questions.length);
    assert.ok(
      !String(resStart.body.questions[0].text || "").startsWith("Oral question "),
      "Must deliver real oral bank questions, not placeholders",
    );
    assertNoSensitiveKeys(resStart.body.questions, "startOralAssessment.questions");

    // 3d. Cross-user resume is denied (403)
    const resForbidden = mockRes();
    await controller.getAttemptResume(
      {
        params: { attemptId: ATTEMPT_ID },
        user: { id: STUDENT_B, roleString: "student" },
      },
      resForbidden,
    );
    assert.equal(resForbidden.statusCode, 403);

    // 3e. Owning student resume returns sanitized questions while in-progress
    const resResume = mockRes();
    await controller.getAttemptResume(
      {
        params: { attemptId: ATTEMPT_ID },
        user: { id: STUDENT_A, roleString: "student" },
      },
      resResume,
    );
    assert.equal(resResume.statusCode, 200);
    assertNoSensitiveKeys(resResume.body.attempt.questions, "getAttemptResume.questions");

    // 3f. Resume via startOralAssessment also returns sanitized questions
    fakeModels.AssessmentAttempt.findOne = async () => savedAttemptDoc;
    const resReenter = mockRes();
    await controller.startOralAssessment(
      {
        params: { assessmentId: ASSESSMENT_ID },
        body: { oralType: "private" },
        user: { id: STUDENT_A, roleString: "student" },
      },
      resReenter,
    );
    assert.equal(resReenter.statusCode, 200);
    assert.equal(resReenter.body.message, "Existing oral attempt resumed");
    assert.ok(Array.isArray(resReenter.body.questions) && resReenter.body.questions.length > 0);
    assertNoSensitiveKeys(resReenter.body.questions, "reentered.questions");

    // 3f. Server-side grading uses server answer keys and ignores spoofed client totalMarks
    savedAttemptDoc.questions = [
      {
        questionId: "oral-q1",
        questionIndex: 0,
        text: "Identify the sound",
        type: "oral",
        questionType: "oral",
        options: ["A", "B", "C", "D"],
        correctAnswer: "B",
        totalMarks: 2,
      },
    ];
    savedAttemptDoc.totalMarks = 2;
    const resSubmit = mockRes();
    await controller.submitAssessment(
      {
        params: { attemptId: ATTEMPT_ID },
        body: {
          answers: [{ questionIndex: 0, questionId: "oral-q1", answer: "B", totalMarks: 999 }],
        },
        user: { id: STUDENT_A, roleString: "student" },
      },
      resSubmit,
    );
    assert.equal(resSubmit.statusCode, 200);
    assert.equal(savedAttemptDoc.answers[0].isCorrect, true);
    assert.equal(savedAttemptDoc.answers[0].marks, 2, "Client spoofed totalMarks must be ignored");
    assert.equal(savedAttemptDoc.answers[0].totalMarks, 2);
  } finally {
    adapter.getModel = origGetModel;
  }
});

test("4. Enrollment authorization blocks unpaid student (402) on paid assessment", async () => {
  const fakeModels = {
    Assessment: {
      findById: async (id) =>
        id === ASSESSMENT_ID
          ? { _id: ASSESSMENT_ID, subject: "english", price: 500, isFree: false, type: "global", status: "published" }
          : null,
      findOne: async () => null,
    },
    AssessmentEnrollment: {
      findOne: async () => null,
    },
  };
  const origGetModel = adapter.getModel;
  adapter.getModel = (name) => fakeModels[name] || origGetModel(name);
  try {
    delete require.cache[require.resolve("../middleware/accessMiddleware")];
    const { checkAssessmentAccess: freshCheck } = require("../middleware/accessMiddleware");
    const req = {
      method: "POST",
      originalUrl: `/api/assessments/${ASSESSMENT_ID}/oral/start`,
      params: { assessmentId: ASSESSMENT_ID },
      query: {},
      body: { oralType: "wassce" },
      user: { id: STUDENT_B, roleString: "student" },
    };
    const res = mockRes();
    let nextCalled = false;
    await freshCheck(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 402);
  } finally {
    adapter.getModel = origGetModel;
  }
});
