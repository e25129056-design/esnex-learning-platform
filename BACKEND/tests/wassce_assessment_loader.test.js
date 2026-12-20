"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
process.env.NODE_ENV = "production";
const { buildGlobalAssessmentTemplate } = require("../utils/assessmentBuilder");
const {
  loadQuestionsFromFiles,
  normalizeSubjectKey,
} = require("../utils/examLoader");
const {
  countAvailableQuestionsForSection,
  loadSectionQuestions,
  loadEnglishObjectiveQuestions,
} = require("../utils/assessmentEngine");
const {
  loadEnglishTheoryQuestions,
} = require("../services/englishAssessment.service");
const {
  loadEnglishOralQuestions,
  getRemoteAudioUrl,
} = require("../services/englishOralAssessment.service");
const {
  normalizeQuestionItems,
} = require("../services/questionGenerator.service");
const {
  evaluateObjectiveAnswer,
  calculateAttemptGrade,
} = require("../controllers/assessmentController");

test("objective grading accepts the selected option letter when the question stores the correct option text", () => {
  const question = {
    options: ["12", "18", "20", "24"],
    correctAnswer: "20",
  };

  assert.equal(evaluateObjectiveAnswer(question, "C"), true);
  assert.equal(evaluateObjectiveAnswer(question, "20"), true);
  assert.equal(evaluateObjectiveAnswer(question, "B"), false);
});

test("calculates attempt grades for plain mock-database records", () => {
  const attempt = { percentage: 72 };

  assert.equal(calculateAttemptGrade(attempt), "B+");
  assert.equal(attempt.grade, "B+");
});

test("loads 50 reviewed-safe objective questions for a mathematics section without explicit files", async () => {
  const section = { name: "obj", questionCount: 50 };
  const available = await countAvailableQuestionsForSection(
    "mathematics",
    "Objective",
    section,
  );

  assert.ok(
    available >= 50,
    `expected at least 50 available questions, found ${available}`,
  );

  const selected = await loadSectionQuestions(
    "mathematics",
    "Objective",
    section,
  );
  assert.equal(selected.length, 50);
  assert.equal(
    selected.some((question) => question.needs_review === true),
    false,
  );

  const yearBank = await loadQuestionsFromFiles("maths", "objective", [
    "wassce_2007.json",
  ]);
  assert.equal(yearBank.length, 50);

  const { assessmentPayload, warnings } = await buildGlobalAssessmentTemplate({
    subject: "mathematics",
  });
  const objectivePart = assessmentPayload.parts.find(
    (part) => part.type === "objective",
  );
  assert.ok(objectivePart?.sections.length > 0);
  assert.ok(
    objectivePart.sections.some((item) =>
      item.files.includes("wassce_2007.json"),
    ),
  );
  assert.equal(
    warnings.some((warning) =>
      warning.includes("Objective part has no valid sections"),
    ),
    false,
  );
});

test("loads 50 complete objective questions for a biology section without explicit files", async () => {
  const section = { name: "obj", questionCount: 50 };
  const available = await countAvailableQuestionsForSection(
    "biology",
    "Objective",
    section,
  );

  assert.ok(
    available >= 50,
    `expected at least 50 available biology questions, found ${available}`,
  );

  const selected = await loadSectionQuestions(
    "biology",
    "Objective",
    section,
  );
  assert.equal(selected.length, 50);
  assert.ok(
    selected.every(
      (question) =>
        question.text &&
        Array.isArray(question.options) &&
        question.options.length === 4 &&
        question.options.includes(question.correctAnswer),
    ),
  );

  const yearQuestions = await loadQuestionsFromFiles(
    "biology",
    "Objective",
    ["biology_objective_2024.json"],
  );
  const questionWithImage = normalizeQuestionItems(
    yearQuestions,
    "biology/objective",
  ).find((question) => question.image);
  assert.ok(questionWithImage);
  assert.ok(
    questionWithImage.image.startsWith("/questions/biology/images/"),
  );
  const imagePath = questionWithImage.image.replace(
    "/questions/biology/",
    "",
  );
  assert.ok(
    fs.existsSync(
      path.join(__dirname, "..", "questions", "biology", imagePath),
    ),
  );
});

test("loads the Islamic Studies objective bank using its declared subject name", async () => {
  const selected = await loadSectionQuestions("Islamic Studies", "Objective", {
    name: "obj",
    questionCount: 0,
  });

  assert.equal(selected.length, 263);
  assert.equal(selected[0].correctAnswer, "Hajarah");
});

test("normalizes English Language labels and slugs to the English bank key", () => {
  assert.equal(normalizeSubjectKey("English Language"), "english");
  assert.equal(normalizeSubjectKey("english-language"), "english");
});

test("selects exactly 80 unique English objective questions with the required distribution", async () => {
  const { questions, sectionCounts } = await loadEnglishObjectiveQuestions();

  assert.equal(questions.length, 80);
  assert.deepEqual(sectionCounts, {
    "Section 1": 10,
    "Section 2": 10,
    "Section 3": 10,
    "Section 4": 10,
    "Section 5": 30,
    "Section 6": 10,
  });
  assert.deepEqual(
    questions.map((question) => question.questionNumber),
    Array.from({ length: 80 }, (_, index) => index + 1),
  );

  const fingerprints = questions.map((question) =>
    JSON.stringify([
      question.text,
      question.passage,
      [...(question.options || [])].sort(),
      question.correctAnswer,
    ]),
  );
  assert.equal(new Set(fingerprints).size, 80);
  assert.equal(
    questions.every((question) =>
      question.options.includes(question.correctAnswer),
    ),
    true,
  );

  const sections = new Map();
  questions.forEach((question) => {
    const section = sections.get(question.sectionName) || [];
    section.push(question);
    sections.set(question.sectionName, section);
  });
  assert.equal(sections.size, 6);
  for (const sectionQuestions of sections.values()) {
    assert.ok(sectionQuestions[0].instruction);
    assert.equal(
      sectionQuestions[0].instruction,
      sectionQuestions[0].sectionInstructions,
    );
  }

  const sectionSixQuestions = questions.filter(
    (question) => question.sectionName === "Section 6",
  );
  assert.equal(sectionSixQuestions.length, 10);
  assert.ok(sectionSixQuestions.every((question) => question.passage));
  assert.ok(sectionSixQuestions.every((question) => question.text));
  assert.equal(
    new Set(sectionSixQuestions.map((question) => question.passage)).size,
    1,
  );
  assert.deepEqual(
    sectionSixQuestions
      .map((question) => question.gap_number)
      .sort((a, b) => a - b),
    Array.from({ length: 10 }, (_, index) => index + 71),
  );
});

test("builds one English Theory payload with an essay, comprehension, and summary", async () => {
  const sectionConfigs = [
    { name: "essay", instructions: "Follow the selected essay format." },
    {
      name: "comprehension",
      instructions: "Read carefully and answer each question.",
    },
    { name: "summary", instructions: "Summarize only the requested points." },
  ];
  const questions = await loadEnglishTheoryQuestions("letter", sectionConfigs);

  assert.equal(
    questions.filter((question) => question.type === "essay").length,
    1,
  );
  assert.ok(questions.some((question) => question.type === "comprehension"));
  assert.ok(questions.some((question) => question.type === "summary"));
  assert.ok(
    questions
      .filter((question) => question.type !== "essay")
      .every((question) => Boolean(question.passage)),
  );
  assert.equal(questions[0].instruction, sectionConfigs[0].instructions);
  for (const sectionName of ["Comprehension", "Summary Writing"]) {
    const sectionQuestions = questions.filter(
      (question) => question.sectionName === sectionName,
    );
    const config = sectionConfigs.find(
      (item) => item.name === sectionName.toLowerCase().split(" ")[0],
    );
    assert.ok(sectionQuestions[0].instruction);
    assert.equal(sectionQuestions[0].instruction, config.instructions);
    assert.ok(config);
  }
  assert.deepEqual(
    questions.map((question) => question.questionIndex),
    Array.from({ length: questions.length }, (_, index) => index),
  );
});

test("loads existing article essays and does not substitute placeholders for a missing category", async () => {
  const articleQuestions = await loadEnglishTheoryQuestions("article");
  assert.ok(Array.isArray(articleQuestions) && articleQuestions.length > 0);
  assert.equal(articleQuestions[0].sectionName, "Essay Writing");

  await assert.rejects(loadEnglishTheoryQuestions("report"), {
    statusCode: 400,
  });
});

test("loads Oral Private without audio and uses the configured duration", async () => {
  const oral = await loadEnglishOralQuestions("private", 25);

  assert.ok(oral.questions.length > 0);
  assert.equal(oral.audioUrl, null);
  assert.equal(oral.durationSeconds, 1500);
  assert.equal(
    oral.questions.every((question) => !question.audio && !question.fullAudio),
    true,
  );

  const sections = new Map();
  oral.questions.forEach((question) => {
    const section = sections.get(question.sectionName) || [];
    section.push(question);
    sections.set(question.sectionName, section);
  });
  assert.equal(sections.size, 6);
  for (const sectionQuestions of sections.values()) {
    assert.ok(sectionQuestions[0].instruction);
  }
});

test("refuses Oral School when only placeholder or missing recordings are available", async () => {
  await assert.rejects(loadEnglishOralQuestions("school", 10), {
    statusCode: 400,
  });
});

test("accepts direct HTTPS audio URLs without accepting insecure or credentialed URLs", () => {
  assert.equal(
    getRemoteAudioUrl("https://cdn.example.com/audio/oral-school.mp3"),
    "https://cdn.example.com/audio/oral-school.mp3",
  );
  assert.equal(getRemoteAudioUrl("http://cdn.example.com/audio.mp3"), null);
  assert.equal(
    getRemoteAudioUrl("https://user:pass@cdn.example.com/audio.mp3"),
    null,
  );
});
