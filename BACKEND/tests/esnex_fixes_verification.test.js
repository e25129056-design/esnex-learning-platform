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
  "contactinquiries.json",
];

const snapshots = {};
for (const file of SNAPSHOT_FILES) {
  const fullPath = path.join(COLLECTIONS_DIR, file);
  snapshots[file] = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, "utf8") : null;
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
const { Assessment } = require("../models/Assessment");
const AssessmentAttempt = require("../models/AssessmentAttempt");
const QuestionSchemaModel = require("../models/Question");
const examLoader = require("../utils/examLoader");
const assessmentEngine = require("../utils/assessmentEngine");
const aiMarkingService = require("../services/aiMarkingService");
const aiProvider = require("../services/aiProvider");
const emailService = require("../services/emailService");
const { submitContactInquiry } = require("../controllers/messageController");
const {
  createAssessment,
  createQuestion,
  getQuestions,
  updateQuestion,
  deleteQuestion,
  startAssessment,
  startAssessmentPart,
  submitAssessment,
  getAttempt,
} = require("../controllers/assessmentController");
const { getHomepage, updateHomepage } = require("../controllers/homepageController");

function createMockReqRes(options = {}) {
  const req = {
    method: options.method || "GET",
    url: options.url || "/",
    ip: options.ip || "127.0.0.1",
    connection: { remoteAddress: "127.0.0.1" },
    params: options.params || {},
    query: options.query || {},
    body: options.body || {},
    files: options.files || [],
    file: options.file || undefined,
    user: options.user || {
      id: "507f1f77bcf86cd799439011",
      _id: "507f1f77bcf86cd799439011",
      role: "admin",
      name: "Test User",
      email: "test@esnex.com",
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
  const studentId = String(new mongoose.Types.ObjectId());
  const adminId = String(new mongoose.Types.ObjectId());

  await User.create({
    _id: studentId,
    name: "Verify Student",
    email: `verify_student_${Date.now()}@example.com`,
    password: "hashedpassword",
    role: "student",
  });
  await User.create({
    _id: adminId,
    name: "Verify Admin",
    email: `verify_admin_${Date.now()}@example.com`,
    password: "hashedpassword",
    role: "admin",
  });

  // 1. Mongoose Schema validations (Practical partType + questionType)
  await record("Schemas allow Practical partType and physics/practical question types", async () => {
    const a = new Assessment({
      name: "Schema Test Physics",
      type: "global",
      subject: "physics",
      duration: 90,
      totalMarks: 100,
      parts: [
        { partName: "Part A", partType: "Objective", duration: 30, totalQuestions: 6, totalMarks: 50 },
        { partName: "Part B", partType: "Theory", duration: 30, totalQuestions: 2, totalMarks: 25 },
        { partName: "Part D", partType: "Practical", duration: 30, totalQuestions: 1, totalMarks: 25, instructions: "Record all readings" },
      ],
    });
    await a.validate();

    const q = new QuestionSchemaModel({
      text: "Determine acceleration due to gravity g using a simple pendulum.",
      type: "practical",
      marks: 25,
      totalMarks: 25,
      apparatus: "Pendulum bob, stopwatch, metre rule",
      procedure: ["Measure 50 cm length", "Time 20 oscillations"],
      answerPlaceholder: "Enter readings, slope, and calculated g",
      sampleAnswer: "g = 9.8 m/s^2",
      markingCriteria: "Table 10 marks, Slope 10 marks, Value of g 5 marks",
    });
    await q.validate();

    const att = new AssessmentAttempt({
      assessmentId: new mongoose.Types.ObjectId(),
      studentId: new mongoose.Types.ObjectId(),
      assessmentType: "standard",
      assessmentTypeRef: "Assessment",
      duration: 60,
      totalMarks: 50,
      obtainedMarks: 0,
      answers: [
        {
          questionId: "q1",
          questionIndex: 0,
          questionType: "practical",
          questionText: "Determine acceleration due to gravity g using a simple pendulum.",
          studentAnswer: "",
          marks: 0,
          totalMarks: 25,
        },
      ],
    });
    await att.validate();
  });

  // 2. ExamLoader Physics Theory & Practical JSON flattening
  await record("ExamLoader flattens physics theory & practical JSON cleanly without empty prompts or mislabeling", async () => {
    const theoryPath = path.join(__dirname, "..", "questions", "physics", "theory", "questions.json");
    const practicalPath = path.join(__dirname, "..", "questions", "physics", "practical", "questions.json");
    const theoryRaw = JSON.parse(fs.readFileSync(theoryPath, "utf8"));
    const practicalRaw = JSON.parse(fs.readFileSync(practicalPath, "utf8"));

    const flatTheory = examLoader.flattenQuestionCollection(theoryRaw, "theory");
    assert(flatTheory.length > 0, "Expected physics theory questions > 0");
    for (const q of flatTheory) {
      assert(String(q.text || q.prompt || "").trim().length > 10, `Empty/short theory prompt: ${JSON.stringify(q)}`);
      assert.strictEqual(q.type, "theory", `Expected type=theory, got ${q.type}`);
    }

    const flatPractical = examLoader.flattenQuestionCollection(practicalRaw, "practical");
    assert(flatPractical.length > 0, "Expected physics practical questions > 0");
    for (const q of flatPractical) {
      assert(String(q.text || q.prompt || "").trim().length > 10, `Empty/short practical prompt: ${JSON.stringify(q)}`);
      assert.strictEqual(q.type, "practical", `Expected type=practical, got ${q.type}`);
    }
  });

  // 3. AI Marking Service local grader strict zero-award on blank/off-topic vs partial/full credit
  await record("aiMarkingService strict zero for blank/incorrect and proportional partial credit", async () => {
    const modelAns = "Newton's second law states that force equals mass times acceleration (F = m * a) measured in Newtons (N).";
    const blankRes = await aiMarkingService.simpleLocalGrader({
      questionText: "State Newton's second law of motion.",
      modelAnswer: modelAns,
      studentAnswer: "",
      totalMarks: 10,
    });
    assert.strictEqual(blankRes.report.score, 0, "Blank answer must score 0");

    const wrongRes = await aiMarkingService.simpleLocalGrader({
      questionText: "State Newton's second law of motion.",
      modelAnswer: modelAns,
      studentAnswer: "Bananas grow on tall tropical palm trees near rivers every summer.",
      totalMarks: 10,
    });
    assert.strictEqual(wrongRes.report.score, 0, "Completely incorrect/off-topic answer must score 0");

    const partialRes = await aiMarkingService.simpleLocalGrader({
      questionText: "State Newton's second law of motion.",
      modelAnswer: modelAns,
      studentAnswer: "Force depends on mass and acceleration.",
      totalMarks: 10,
    });
    assert(partialRes.report.score > 0 && partialRes.report.score < 10, `Expected partial credit (0 < score < 10), got ${partialRes.report.score}`);

    const exactRes = await aiMarkingService.simpleLocalGrader({
      questionText: "State Newton's second law of motion.",
      modelAnswer: modelAns,
      studentAnswer: modelAns,
      totalMarks: 10,
    });
    assert.strictEqual(exactRes.report.score, 10, "Exact model answer match must score full marks");
  });

  // Helper to create an assessment and custom questions via controllers
  async function createCustomAssessment({ name, subject = "physics", parts, questionsPerPart }) {
    const { req: cReq, res: cRes } = createMockReqRes({
      user: { id: adminId, _id: adminId, role: "admin" },
      body: {
        name,
        description: "Verification test assessment",
        type: "global",
        subject,
        isFree: true,
        price: 0,
        duration: 60,
        totalMarks: parts.reduce((s, p) => s + Number(p.totalMarks || 0), 0),
        passingScore: 50,
        status: "published",
        visibility: true,
        parts,
      },
    });
    await createAssessment(cReq, cRes);
    assert.strictEqual(cRes.statusCode, 201, `Create assessment failed: ${JSON.stringify(cRes.data)}`);
    const assessment = cRes.data.assessment;

    for (const qItem of questionsPerPart) {
      const { req: qReq, res: qRes } = createMockReqRes({
        user: { id: adminId, _id: adminId, role: "admin" },
        body: { assessmentId: String(assessment._id), ...qItem },
      });
      await createQuestion(qReq, qRes);
      assert.strictEqual(qRes.statusCode, 201, `Create question failed: ${JSON.stringify(qRes.data)}`);
    }
    return assessment;
  }

  async function runAttemptAndSubmit(assessmentId, partName, answersBuilder) {
    const sReqRes = createMockReqRes({
      user: { id: studentId, _id: studentId, role: "student" },
      params: { assessmentId: String(assessmentId) },
      body: { partName },
    });
    await startAssessment(sReqRes.req, sReqRes.res);
    assert.strictEqual(sReqRes.res.statusCode, 200, `Start assessment failed: ${JSON.stringify(sReqRes.res.data)}`);
    const attempt = sReqRes.res.data.attempt;
    const questions = attempt.questions || sReqRes.res.data.questions || [];
    const answersPayload = answersBuilder(questions);

    const subReqRes = createMockReqRes({
      user: { id: studentId, _id: studentId, role: "student" },
      params: { attemptId: String(attempt._id) },
      body: { answers: answersPayload, timeLeft: 1800 },
    });
    await submitAssessment(subReqRes.req, subReqRes.res);
    assert.strictEqual(subReqRes.res.statusCode, 200, `Submit failed: ${JSON.stringify(subReqRes.res.data)}`);
    return subReqRes.res.data;
  }

  // 4. Marking Scenarios 1-4 & 6 (Total Marks = 50, 6 Objective Questions)
  const mcq6Questions = [1, 2, 3, 4, 5, 6].map((n) => ({
    partName: "Objective",
    sectionName: "Section A",
    type: "mcq",
    text: `Physics MCQ ${n}: Choose option A`,
    options: ["Correct Option", "Wrong B", "Wrong C", "Wrong D"],
    correctAnswer: "A",
    marks: 1,
    totalMarks: 1,
  }));
  const obj50Assessment = await createCustomAssessment({
    name: "Marking Regression 50 Marks 6 Qs",
    parts: [
      {
        partName: "Objective",
        partType: "Objective",
        duration: 30,
        totalQuestions: 6,
        totalMarks: 50,
        sections: [{ name: "Section A", questionCount: 6 }],
      },
    ],
    questionsPerPart: mcq6Questions,
  });

  await record("Scenario 1a: Total marks = 50, 6 MCQ answered ALL INCORRECT -> 0% (not 12%)", async () => {
    const out = await runAttemptAndSubmit(obj50Assessment._id, "Objective", (qs) =>
      qs.map((q) => ({ questionId: q.questionId, studentAnswer: "B" }))
    );
    assert.strictEqual(out.obtainedMarks, 0, `Expected obtainedMarks 0, got ${out.obtainedMarks}`);
    assert.strictEqual(out.totalMarks, 50, `Expected totalMarks 50, got ${out.totalMarks}`);
    assert.strictEqual(out.percentage, 0, `Expected 0%, got ${out.percentage}%`);
  });

  await record("Scenario 2: All 6 MCQ answers CORRECT (50 total marks) -> 100%", async () => {
    const out = await runAttemptAndSubmit(obj50Assessment._id, "Objective", (qs) =>
      qs.map((q) => ({ questionId: q.questionId, studentAnswer: "A" }))
    );
    assert.strictEqual(out.obtainedMarks, 50, `Expected obtainedMarks 50, got ${out.obtainedMarks}`);
    assert.strictEqual(out.percentage, 100, `Expected 100%, got ${out.percentage}%`);
  });

  await record("Scenario 3: Mixed 3 correct / 3 incorrect (50 total marks) -> 50%", async () => {
    const out = await runAttemptAndSubmit(obj50Assessment._id, "Objective", (qs) =>
      qs.map((q, idx) => ({ questionId: q.questionId, studentAnswer: idx < 3 ? "A" : "C" }))
    );
    assert.strictEqual(out.obtainedMarks, 25, `Expected obtainedMarks 25, got ${out.obtainedMarks}`);
    assert.strictEqual(out.percentage, 50, `Expected 50%, got ${out.percentage}%`);
  });

  await record("Scenario 4: Unanswered questions -> 0 marks each (all blank = 0%, half blank/half correct = 50%)", async () => {
    const blankOut = await runAttemptAndSubmit(obj50Assessment._id, "Objective", (qs) =>
      qs.map((q) => ({ questionId: q.questionId, studentAnswer: "" }))
    );
    assert.strictEqual(blankOut.obtainedMarks, 0);
    assert.strictEqual(blankOut.percentage, 0);

    const halfOut = await runAttemptAndSubmit(obj50Assessment._id, "Objective", (qs) =>
      qs.map((q, idx) => ({ questionId: q.questionId, studentAnswer: idx < 3 ? "A" : "" }))
    );
    assert.strictEqual(halfOut.obtainedMarks, 25);
    assert.strictEqual(halfOut.percentage, 50);
  });

  // 5. Scenario 1b + 5 + 6 + 7 + Physics Theory & Practical E2E (CRUD, Placeholders, Weighted Totals, Multi-Part)
  await record("Admin CRUD + Physics Theory Placeholders + Practical Part + Weighted 80 Marks + Multi-Part Submission", async () => {
    const multiAssessment = await createCustomAssessment({
      name: "Physics Multi-Part WASSCE Mock",
      subject: "physics",
      parts: [
        {
          partName: "Paper 1: Objective",
          partType: "Objective",
          duration: 30,
          totalQuestions: 2,
          totalMarks: 20,
          sections: [{ name: "Section A", questionCount: 2 }],
        },
        {
          partName: "Paper 2: Theory",
          partType: "Theory",
          duration: 45,
          totalQuestions: 2,
          totalMarks: 35,
          sections: [{ name: "Section B", questionCount: 2 }],
        },
        {
          partName: "Paper 3: Practical",
          partType: "Practical",
          duration: 45,
          totalQuestions: 1,
          totalMarks: 25,
          instructions: "Use the pendulum apparatus and tabulate T and L.",
          sections: [{ name: "Section D", questionCount: 1 }],
        },
      ],
      questionsPerPart: [
        {
          partName: "Paper 1: Objective",
          sectionName: "Section A",
          type: "mcq",
          text: "SI unit of force is?",
          options: ["Newton", "Joule", "Watt", "Pascal"],
          correctAnswer: "A",
          marks: 10,
          totalMarks: 10,
        },
        {
          partName: "Paper 1: Objective",
          sectionName: "Section A",
          type: "mcq",
          text: "Formula for kinetic energy is?",
          options: ["mv", "0.5mv^2", "mgh", "ma"],
          correctAnswer: "B",
          marks: 10,
          totalMarks: 10,
        },
        {
          partName: "Paper 2: Theory",
          sectionName: "Section B",
          type: "theory",
          text: "(a) State Ohm's law.\n(b) Calculate current when V = 12 V and R = 4 ohms.",
          answerPlaceholder: "Write law, show V = I * R substitution, and final unit in Amperes.",
          sampleAnswer: "Ohm's law states that current through a metallic conductor is directly proportional to potential difference at constant temperature. I = V / R = 12 / 4 = 3 A.",
          markingCriteria: "Statement 10 marks; Formula & answer I = 3 A: 10 marks",
          marks: 20,
          totalMarks: 20,
        },
        {
          partName: "Paper 2: Theory",
          sectionName: "Section B",
          type: "theory",
          text: "Define acceleration due to gravity and state its approximate SI value.",
          answerPlaceholder: "Provide definition and unit (m/s^2).",
          sampleAnswer: "Acceleration due to gravity is the rate of change of velocity of a freely falling body under gravity, approximately 9.8 m/s^2.",
          markingCriteria: "Definition 10 marks; value 9.8 m/s^2 5 marks",
          marks: 15,
          totalMarks: 15,
        },
        {
          partName: "Paper 3: Practical",
          sectionName: "Section D",
          type: "practical",
          text: "Determine acceleration due to gravity using a simple pendulum experiment.",
          apparatus: "Pendulum bob, thread, split cork, retort stand, stopwatch, metre rule",
          procedure: ["Measure L = 50 cm", "Time 20 oscillations and compute T^2"],
          answerPlaceholder: "Enter readings table, gradient T^2 / L, calculated g, and 2 precautions.",
          sampleAnswer: "Slope S = T^2 / L = 4 * pi^2 / g. From readings, g = 9.8 m/s^2. Precautions: avoid draught, measure from center of bob.",
          markingCriteria: "Table 10 marks; Slope & calculation of g = 9.8 m/s^2: 10 marks; Precautions: 5 marks",
          marks: 25,
          totalMarks: 25,
        },
      ],
    });

    // Verify Admin GET/PUT/DELETE question endpoints
    const listReqRes = createMockReqRes({
      query: { assessmentId: String(multiAssessment._id), partName: "Paper 2: Theory" },
    });
    await getQuestions(listReqRes.req, listReqRes.res);
    assert.strictEqual(listReqRes.res.data.questions.length, 2);
    const firstTheoryQ = listReqRes.res.data.questions[0];
    assert.strictEqual(
      firstTheoryQ.answerPlaceholder,
      "Write law, show V = I * R substitution, and final unit in Amperes."
    );

    const updReqRes = createMockReqRes({
      params: { id: String(firstTheoryQ._id) },
      body: { answerPlaceholder: "Updated Physics placeholder: state law, formula V = IR, unit A." },
    });
    await updateQuestion(updReqRes.req, updReqRes.res);
    assert.strictEqual(
      updReqRes.res.data.question.answerPlaceholder,
      "Updated Physics placeholder: state law, formula V = IR, unit A."
    );

    // Start & verify student sees updated Physics placeholder + submit WRONG written answers -> 0%
    const startTheory = createMockReqRes({
      user: { id: studentId, _id: studentId, role: "student" },
      params: { assessmentId: String(multiAssessment._id) },
      body: { partName: "Paper 2: Theory" },
    });
    await startAssessment(startTheory.req, startTheory.res);
    assert.strictEqual(startTheory.res.statusCode, 200, `Start Theory failed: ${JSON.stringify(startTheory.res.data)}`);
    const theoryAttempt = startTheory.res.data.attempt;
    assert(
      theoryAttempt.questions.some((q) =>
        String(q.answerPlaceholder || "").includes("Updated Physics placeholder")
      ),
      "Student must receive configured Physics Theory answerPlaceholder"
    );

    const savedPost = axios.post;
    const savedEnv = {
      AI_PROVIDER: process.env.AI_PROVIDER,
      GROQ_API_KEY: process.env.GROQ_API_KEY,
      GROQ_MODEL: process.env.GROQ_MODEL,
    };
    const capturedPrompts = [];
    try {
      process.env.AI_PROVIDER = "groq";
      process.env.GROQ_API_KEY = "gsk_test_verify_physics_123456";
      process.env.GROQ_MODEL = "openai/gpt-oss-120b";

      axios.post = async (_url, payload) => {
        const fullPrompt = (payload.messages || []).map((m) => m.content).join("\n");
        capturedPrompts.push(fullPrompt);
        const studentPart = fullPrompt.split("STUDENT_ANSWER:")[1] || "";

        if (studentPart.includes("cooking rice")) {
          return {
            data: {
              model: payload.model,
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      categoryScores: { ConceptAccuracy: 0, StepsAndCompleteness: 0, ClarityAndTerminology: 0 },
                      totalScore: 0,
                      strengths: [],
                      weaknesses: ["Completely off-topic"],
                      examinerComment: "Answer is unrelated to the physics question.",
                    }),
                  },
                },
              ],
            },
          };
        }

        if (studentPart.includes("metal conductor")) {
          return {
            data: {
              model: payload.model,
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      categoryScores: { ConceptAccuracy: 11, StepsAndCompleteness: 4.5, ClarityAndTerminology: 2.5 },
                      totalScore: 18,
                      strengths: ["Core physical law idea and calculation match expected answer despite different wording"],
                      weaknesses: [],
                      examinerComment: "Conceptually accurate explanation matching expected Ohm's law answer.",
                    }),
                  },
                },
              ],
            },
          };
        }

        if (studentPart.includes("freely under Earth's gravity")) {
          return {
            data: {
              model: payload.model,
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      categoryScores: { ConceptAccuracy: 8, StepsAndCompleteness: 3.5, ClarityAndTerminology: 1.5 },
                      totalScore: 13,
                      strengths: ["Captures free-fall velocity rate idea and 9.8 m/s^2 accurately"],
                      weaknesses: [],
                      examinerComment: "Paraphrased explanation closely matches expected answer.",
                    }),
                  },
                },
              ],
            },
          };
        }

        // Practical response
        return {
          data: {
            model: payload.model,
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    categoryScores: { ConceptAccuracy: 11, StepsAndCompleteness: 4.5, ClarityAndTerminology: 2.5 },
                    totalScore: 18,
                    strengths: ["Correct formula g = 9.8 m/s^2 and valid precaution"],
                    weaknesses: ["Missing full readings table"],
                    examinerComment: "Proportional credit for core practical result and precaution.",
                  }),
                },
              },
            ],
          },
        };
      };

      const wrongTheoryRR = createMockReqRes({
        user: { id: studentId, _id: studentId, role: "student" },
        params: { attemptId: String(theoryAttempt._id) },
        body: {
          answers: theoryAttempt.questions.map((q) => ({
            questionId: q.questionId,
            studentAnswer: "Completely unrelated story about cooking rice in a pot.",
          })),
        },
      });
      await submitAssessment(wrongTheoryRR.req, wrongTheoryRR.res);
      assert.strictEqual(wrongTheoryRR.res.statusCode, 200);
      assert.strictEqual(wrongTheoryRR.res.data.obtainedMarks, 0, "Wrong Physics Theory answers must score 0");
      assert.strictEqual(wrongTheoryRR.res.data.totalMarks, 35);
      assert.strictEqual(wrongTheoryRR.res.data.percentage, 0);

      // Conceptual paraphrased Theory submission: different words conveying same Physics ideas -> proportional AI marks
      const startParaphraseTheory = createMockReqRes({
        user: { id: studentId, _id: studentId, role: "student" },
        params: { assessmentId: String(multiAssessment._id) },
        body: { partName: "Paper 2: Theory" },
      });
      await startAssessment(startParaphraseTheory.req, startParaphraseTheory.res);
      assert.strictEqual(startParaphraseTheory.res.statusCode, 200);
      const paraAttempt = startParaphraseTheory.res.data.attempt;

      const paraTheoryRR = createMockReqRes({
        user: { id: studentId, _id: studentId, role: "student" },
        params: { attemptId: String(paraAttempt._id) },
        body: {
          answers: paraAttempt.questions.map((q) => ({
            questionId: q.questionId,
            studentAnswer: String(q.text || "").toLowerCase().includes("ohm")
              ? "The electric current in a metal conductor varies directly with voltage across its ends when temperature is steady; I = V/R = 12/4 = 3 A."
              : "It is the rate of velocity gain per second of a body falling freely under Earth's gravity, about 9.8 m/s^2.",
          })),
        },
      });
      await submitAssessment(paraTheoryRR.req, paraTheoryRR.res);
      assert.strictEqual(paraTheoryRR.res.statusCode, 200);
      assert.strictEqual(paraTheoryRR.res.data.markingStatus, "marked");
      assert.strictEqual(paraTheoryRR.res.data.obtainedMarks, 31);
      assert(
        capturedPrompts.some(
          (p) => p.includes("CONCEPTUAL & IDEA-SIMILARITY MARKING RULES") && p.includes("EXPECTED / MODEL ANSWER"),
        ),
        "AI marking prompt must compare student ideas conceptually against provided model answer",
      );

      // Start Practical part & submit partial answer -> AI partial credit (0 < obtainedMarks <= 25)
      const startPract = createMockReqRes({
        user: { id: studentId, _id: studentId, role: "student" },
        params: { assessmentId: String(multiAssessment._id) },
        body: { partName: "Paper 3: Practical" },
      });
      await startAssessment(startPract.req, startPract.res);
      assert.strictEqual(startPract.res.statusCode, 200, `Start Practical failed: ${JSON.stringify(startPract.res.data)}`);
      const pracAttempt = startPract.res.data.attempt;
      assert.strictEqual(pracAttempt.questions.length, 1);
      assert(pracAttempt.questions[0].apparatus.includes("Pendulum bob"));
      assert(pracAttempt.questions[0].answerPlaceholder.includes("precautions"));

      const pracSubRR = createMockReqRes({
        user: { id: studentId, _id: studentId, role: "student" },
        params: { attemptId: String(pracAttempt._id) },
        body: {
          answers: [
            {
              questionId: pracAttempt.questions[0].questionId,
              studentAnswer: "Slope T^2 / L gives acceleration g = 9.8 m/s^2 and precaution avoid draught.",
            },
          ],
        },
      });
      await submitAssessment(pracSubRR.req, pracSubRR.res);
      assert.strictEqual(pracSubRR.res.statusCode, 200);
      assert.strictEqual(pracSubRR.res.data.totalMarks, 25);
      assert.strictEqual(pracSubRR.res.data.obtainedMarks, 18);
      assert.strictEqual(pracSubRR.res.data.percentage, 72);

      // Verify GET attempt preserves student answers & partType
      const getAttRR = createMockReqRes({
        user: { id: studentId, _id: studentId, role: "student" },
        params: { attemptId: String(pracAttempt._id) },
      });
      await getAttempt(getAttRR.req, getAttRR.res);
      assert.strictEqual(getAttRR.res.statusCode, 200);
      assert(
        getAttRR.res.data.attempt.answers[0].studentAnswer.includes("9.8 m/s^2"),
        "Submitted Practical answer must persist in DB"
      );

      // Verify honest pending-review when AI fails on non-blank Theory/Practical (no silent local spoof)
      axios.post = async () => {
        const err = new Error("Rate limit");
        err.response = { status: 429, data: { error: { code: "rate_limit_exceeded" } } };
        throw err;
      };
      const outageStart = createMockReqRes({
        user: { id: studentId, _id: studentId, role: "student" },
        params: { assessmentId: String(multiAssessment._id) },
        body: { partName: "Paper 3: Practical" },
      });
      await startAssessment(outageStart.req, outageStart.res);
      const outageSubmit = createMockReqRes({
        user: { id: studentId, _id: studentId, role: "student" },
        params: { attemptId: String(outageStart.res.data.attempt._id) },
        body: {
          answers: [
            {
              questionId: outageStart.res.data.attempt.questions[0].questionId,
              studentAnswer: "Calculated g = 9.8 m/s^2 from slope of T^2 against L.",
            },
          ],
        },
      });
      await submitAssessment(outageSubmit.req, outageSubmit.res);
      assert.strictEqual(outageSubmit.res.statusCode, 200);
      assert.strictEqual(outageSubmit.res.data.markingPending, true);
      assert.strictEqual(outageSubmit.res.data.markingStatus, "unavailable");
      assert.strictEqual(outageSubmit.res.data.attempt.status, "pending-review");
    } finally {
      axios.post = savedPost;
      Object.entries(savedEnv).forEach(([k, v]) => {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      });
    }

    // Verify DELETE question works cleanly
    const delRR = createMockReqRes({ params: { id: String(firstTheoryQ._id) } });
    await deleteQuestion(delRR.req, delRR.res);
    assert.strictEqual(delRR.res.statusCode, 200);
  });

  // 6. Homepage Hero Image Persistence (URL & Upload precedence without reverting to stale hero.imageUrl)
  await record("Homepage Hero Image updates via URL and multipart file without reverting to stale imageUrl", async () => {
    const oldUrl = "https://example.com/old-hero.jpg";
    const newUrl = "https://example.com/updated-hero-banner.jpg";

    const initRR = createMockReqRes({
      method: "PUT",
      body: {
        homepage: JSON.stringify({
          hero: { title: "Hero Test", imageUrl: oldUrl },
          heroSlides: [{ title: "Slide 1", imageUrl: oldUrl }],
        }),
      },
    });
    await updateHomepage(initRR.req, initRR.res);
    assert.strictEqual(initRR.res.statusCode, 200);

    // Simulate admin editing Slide 1 URL while stale hero.imageUrl might still be sent or synced
    const updUrlRR = createMockReqRes({
      method: "PUT",
      body: {
        homepage: JSON.stringify({
          hero: { title: "Hero Test", imageUrl: oldUrl },
          heroSlides: [{ title: "Slide 1", imageUrl: newUrl }],
        }),
      },
    });
    await updateHomepage(updUrlRR.req, updUrlRR.res);
    assert.strictEqual(updUrlRR.res.statusCode, 200);
    assert.strictEqual(updUrlRR.res.data.homepage.heroSlides[0].imageUrl, newUrl);
    assert.strictEqual(updUrlRR.res.data.homepage.hero.imageUrl, newUrl);

    const getRR1 = createMockReqRes({ method: "GET" });
    await getHomepage(getRR1.req, getRR1.res);
    assert.strictEqual(getRR1.res.data.homepage.hero.imageUrl, newUrl);
    assert.strictEqual(getRR1.res.data.homepage.heroSlides[0].imageUrl, newUrl);

    // Simulate admin uploading a file on Slide 1 (heroSlideImage-0)
    const uploadRR = createMockReqRes({
      method: "PUT",
      body: {
        homepage: JSON.stringify({
          hero: { title: "Hero Test", imageUrl: newUrl },
          heroSlides: [{ title: "Slide 1", imageUrl: newUrl }],
        }),
      },
      files: [{ fieldname: "heroSlideImage-0", filename: "test-hero-upload-123.png" }],
    });
    await updateHomepage(uploadRR.req, uploadRR.res);
    assert.strictEqual(uploadRR.res.statusCode, 200);
    assert.strictEqual(
      uploadRR.res.data.homepage.heroSlides[0].imageUrl,
      "/uploads/homepage/test-hero-upload-123.png"
    );
    assert.strictEqual(
      uploadRR.res.data.homepage.hero.imageUrl,
      "/uploads/homepage/test-hero-upload-123.png"
    );
  });

  // 6b. English Objective Section 6 Cloze Passages (gaps 71-80)
  await record("English Objective loader loads Section 6 cloze passages (gaps 71-80) cleanly", async () => {
    const englishObj = await assessmentEngine.loadEnglishObjectiveQuestions();
    assert.strictEqual(englishObj.sectionCounts["Section 6"], 10, "Section 6 must supply 10 gap questions (71-80)");
    const sec6Questions = englishObj.questions.filter((q) => q.sectionName === "Section 6");
    assert.strictEqual(sec6Questions.length, 10);
    for (const q of sec6Questions) {
      assert(String(q.passage || "").trim().length > 40, "Section 6 question must retain full cloze passage");
      assert(Array.isArray(q.options) && q.options.length === 4, "Section 6 question must have 4 options");
      assert(q.gap_number >= 71 && q.gap_number <= 80, `Invalid gap_number ${q.gap_number}`);
    }
  });

  // 6c. Multi-slide Hero Slideshow + Founder Image URL + System Email (esnexhelpdesk@gmail.com)
  await record("Multi-slide heroSlides, Founder Cloudinary URL, and esnexhelpdesk@gmail.com defaults persist", async () => {
    const FOUNDER_URL = "https://res.cloudinary.com/dl2uffxyl/image/upload/v1778113664/eboy_bkjhmd.png";
    const emailCfg = emailService.getEmailConfigStatus();
    assert.strictEqual(emailCfg.supportEmail, "esnexhelpdesk@gmail.com");

    const multiSlideRR = createMockReqRes({
      method: "PUT",
      body: {
        homepage: JSON.stringify({
          hero: { title: "Hero Multi", imageUrl: "https://example.com/slide1.jpg" },
          heroSlides: [
            { title: "Slide 1", imageUrl: "https://example.com/slide1.jpg", durationSeconds: 5 },
            { title: "Slide 2", imageUrl: "https://example.com/slide2.jpg", durationSeconds: 8 },
          ],
          about: {
            founderName: "Mr. Alagie E. Suso",
            founderImageUrl: FOUNDER_URL,
          },
          footer: {
            contactEmail: "esnexhelpdesk@gmail.com",
          },
        }),
      },
    });
    await updateHomepage(multiSlideRR.req, multiSlideRR.res);
    assert.strictEqual(multiSlideRR.res.statusCode, 200);
    assert.strictEqual(multiSlideRR.res.data.homepage.heroSlides.length, 2);
    assert.strictEqual(multiSlideRR.res.data.homepage.heroSlides[1].durationSeconds, 8);
    assert.strictEqual(multiSlideRR.res.data.homepage.about.founderImageUrl, FOUNDER_URL);
    assert.strictEqual(multiSlideRR.res.data.homepage.footer.contactEmail, "esnexhelpdesk@gmail.com");
  });

  // 6d. Contact Inquiry Route Saves & Targets esnexhelpdesk@gmail.com
  await record("Contact inquiry saves message and targets esnexhelpdesk@gmail.com", async () => {
    const contactRR = createMockReqRes({
      method: "POST",
      body: {
        name: "Mariama Bah",
        email: "mariama@example.com",
        phone: "+220 7000000",
        subject: "Physics Course Help",
        message: "Hello helpdesk, I would like information about the WASSCE Physics mock.",
      },
    });
    await submitContactInquiry(contactRR.req, contactRR.res);
    assert.strictEqual(contactRR.res.statusCode, 201);
    assert.strictEqual(contactRR.res.data.success, true);
    assert.strictEqual(contactRR.res.data.supportEmail, "esnexhelpdesk@gmail.com");
  });

  // 7. Live Server Check (port 3000)
  await record("Live HTTP server endpoints (/api/homepage and /api/ai-assistant/diag)", async () => {
    const hpResp = await axios.get("http://localhost:3000/api/homepage");
    assert.strictEqual(hpResp.status, 200);
    assert(hpResp.data?.homepage, "Live /api/homepage must return homepage payload");

    const diagResp = await axios.get("http://localhost:3000/api/ai-assistant/diag");
    assert.strictEqual(diagResp.status, 200);
    assert.ok(["groq", "gemini"].includes(diagResp.data.activeProvider), "Live provider must be free Groq or free Gemini");
    if (diagResp.data.activeProvider === "groq") {
      assert.strictEqual(diagResp.data.resolvedModel, process.env.GROQ_MODEL || "openai/gpt-oss-120b");
    } else {
      assert.strictEqual(diagResp.data.resolvedModel, "gemini-4-hydrogen");
    }
    if (diagResp.data.apiTest?.status === "error") {
      assert.ok(
        !String(diagResp.data.apiTest.message || "").includes("https://aistudio.google.com/billing"),
        "Live diag must surface clean actionable error without raw Google billing URLs"
      );
    }
    assert.strictEqual(aiProvider.getEffectiveGeminiModel("gemini-3.8-flash"), "gemini-4-hydrogen");
    console.log("  Live AI diag activeProvider:", diagResp.data.activeProvider, "model:", diagResp.data.resolvedModel);
  });

  const failed = results.filter((r) => !r.ok);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

run()
  .catch((err) => {
    console.error("Fatal test error:", err);
    process.exitCode = 1;
  })
  .finally(() => {
    restoreCollections();
    console.log("Collections restored to pre-test snapshot.");
  });
