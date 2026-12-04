"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const jwt = require("jsonwebtoken");
const express = require("express");

process.env.JWT_SECRET = "wassce-question-api-test-secret-32-characters";

let temporaryRoot;
let server;
let baseUrl;
let adminToken;

before(async () => {
  temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), "esnex-wassce-api-"));
  process.env.WASSCE_QUESTIONS_ROOT = temporaryRoot;
  adminToken = jwt.sign(
    { id: "test-admin", role: "admin" },
    process.env.JWT_SECRET,
  );

  const index = [
    {
      year: 2095,
      objective: { questions: 2 },
      theory: { questions: 2 },
    },
  ];
  const objective = {
    exam: "WASSCE 2095 Mathematics Objective",
    subject: "General Mathematics",
    year: 2095,
    type: "objective",
    questions: [
      {
        number: 1,
        question: "Which option is correct?",
        options: { A: "one", B: "two", C: "three", D: "four" },
        image: null,
        answer: "B",
        answer_text: "two",
        book_key: "C",
        note: "Admin-only note.",
      },
      {
        number: 2,
        question: "Needs review.",
        options: null,
        image: null,
        answer: "A",
        answer_text: "one",
        needs_review: true,
      },
    ],
  };
  const theory = {
    exam: "WASSCE 2095 Mathematics Theory",
    subject: "General Mathematics",
    year: 2095,
    type: "theory",
    questions: [
      {
        number: 1,
        question: "Find x.",
        parts: [{ label: "a", text: "Solve the equation." }],
        image: null,
        solution_image: null,
        answer: { final: { a: "2" }, working: { a: ["x = 2"] } },
      },
      {
        number: 2,
        question: "Needs review.",
        parts: [],
        image: null,
        answer: { final: {}, working: {} },
        needs_review: true,
      },
    ],
  };

  await fs.mkdir(path.join(temporaryRoot, "objectives"), { recursive: true });
  await fs.mkdir(path.join(temporaryRoot, "theories"), { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(temporaryRoot, "index.json"), JSON.stringify(index)),
    fs.writeFile(
      path.join(temporaryRoot, "objectives", "wassce_2095.json"),
      JSON.stringify(objective),
    ),
    fs.writeFile(
      path.join(temporaryRoot, "theories", "wassce_2095.json"),
      JSON.stringify(theory),
    ),
  ]);

  const app = express();
  app.use(express.json());
  app.use(
    "/api/questions/mathematics",
    require("../routes/wassceQuestionRoutes"),
  );
  app.use(
    "/api/admin/questions/mathematics",
    require("../routes/adminWassceQuestionRoutes"),
  );
  server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server)
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  if (temporaryRoot)
    await fs.rm(temporaryRoot, { recursive: true, force: true });
  delete process.env.WASSCE_QUESTIONS_ROOT;
});

test("lists indexed years and hides answers and review metadata from students", async () => {
  const yearResponse = await fetch(`${baseUrl}/questions/mathematics/years`);
  assert.equal(yearResponse.status, 200);
  const years = await yearResponse.json();
  assert.equal(years.years[0].objectiveCount, 2);
  assert.equal(years.years[0].theoryNeedsReview, 1);

  const response = await fetch(
    `${baseUrl}/questions/mathematics/objectives?year=2095&limit=1`,
  );
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.total, 1);
  assert.equal(result.questions.length, 1);
  for (const privateField of [
    "answer",
    "answer_text",
    "book_key",
    "note",
    "needs_review",
    "solution_image",
  ]) {
    assert.equal(
      Object.hasOwn(result.questions[0], privateField),
      false,
      `${privateField} leaked`,
    );
  }

  const flagged = await fetch(
    `${baseUrl}/questions/mathematics/objectives/2095/2`,
  );
  assert.equal(flagged.status, 404);
});

test("reveals objective answers only on check and theory answers only on solution request", async () => {
  const invalid = await fetch(
    `${baseUrl}/questions/mathematics/objectives/2095/1/check-answer`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answer: "Z" }),
    },
  );
  assert.equal(invalid.status, 400);

  const checked = await fetch(
    `${baseUrl}/questions/mathematics/objectives/2095/1/check-answer`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answer: "b" }),
    },
  );
  assert.equal(checked.status, 200);
  const result = await checked.json();
  assert.equal(result.correct, true);
  assert.equal(result.answer, "B");
  assert.equal(result.note, "Admin-only note.");
  assert.equal(result.book_key, "C");

  const theoryQuestion = await fetch(
    `${baseUrl}/questions/mathematics/theories/2095/1`,
  );
  assert.equal(theoryQuestion.status, 200);
  assert.equal(
    Object.hasOwn((await theoryQuestion.json()).question, "answer"),
    false,
  );

  const solution = await fetch(
    `${baseUrl}/questions/mathematics/theories/2095/1/solution`,
  );
  assert.equal(solution.status, 200);
  assert.deepEqual((await solution.json()).answer.final, { a: "2" });

  const flaggedSolution = await fetch(
    `${baseUrl}/questions/mathematics/theories/2095/2/solution`,
  );
  assert.equal(flaggedSolution.status, 404);
});

test("protects review routes and lets an admin clear a review flag", async () => {
  const denied = await fetch(`${baseUrl}/admin/questions/mathematics/review`);
  assert.equal(denied.status, 401);

  const review = await fetch(`${baseUrl}/admin/questions/mathematics/review`, {
    headers: { authorization: `Bearer ${adminToken}` },
  });
  assert.equal(review.status, 200);
  const result = await review.json();
  assert.equal(result.questions.length, 2);
  assert.ok(
    result.questions.every((question) => question.needs_review === true),
  );

  const cleared = await fetch(
    `${baseUrl}/admin/questions/mathematics/review/objective/2095/2`,
    {
      method: "PATCH",
      headers: { authorization: `Bearer ${adminToken}` },
    },
  );
  assert.equal(cleared.status, 200);

  const nowVisible = await fetch(
    `${baseUrl}/questions/mathematics/objectives/2095/2`,
  );
  assert.equal(nowVisible.status, 200);
  assert.equal(
    Object.hasOwn((await nowVisible.json()).question, "answer"),
    false,
  );
});
