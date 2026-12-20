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
let studentToken;
let blockedToken;

before(async () => {
  temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), "esnex-wassce-api-"));
  process.env.WASSCE_QUESTIONS_ROOT = temporaryRoot;

  const users = new Map([
    [
      "test-admin",
      {
        _id: "test-admin",
        role: "admin",
        roleString: "admin",
        isBlocked: false,
        tokenVersion: 0,
        name: "Admin User",
        email: "admin@test.local",
      },
    ],
    [
      "test-student",
      {
        _id: "test-student",
        role: "student",
        roleString: "student",
        isBlocked: false,
        tokenVersion: 0,
        name: "Student User",
        email: "student@test.local",
      },
    ],
    [
      "test-blocked",
      {
        _id: "test-blocked",
        role: "admin",
        roleString: "admin",
        isBlocked: true,
        tokenVersion: 0,
        name: "Blocked Admin",
        email: "blocked@test.local",
      },
    ],
  ]);

  const adapter = require("../config/adapter");
  adapter.getModel = (name) => {
    if (name === "User") {
      return {
        findById: (id) => {
          const doc = users.get(String(id)) || null;
          return {
            select: async () => doc,
            then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
          };
        },
      };
    }
    throw new Error(`Unexpected model lookup in wassce_api.test.js: ${name}`);
  };

  adminToken = jwt.sign(
    { id: "test-admin", role: "admin", tokenVersion: 0 },
    process.env.JWT_SECRET,
  );
  studentToken = jwt.sign(
    { id: "test-student", role: "student", tokenVersion: 0 },
    process.env.JWT_SECRET,
  );
  blockedToken = jwt.sign(
    { id: "test-blocked", role: "admin", tokenVersion: 0 },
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

test("blocks unauthenticated (401), student (403), and blocked-admin (403) access on all /api/questions/mathematics endpoints", async () => {
  const endpoints = [
    { path: "/questions/mathematics/years", method: "GET" },
    { path: "/questions/mathematics/objectives?year=2095&limit=1", method: "GET" },
    { path: "/questions/mathematics/objectives/2095/1", method: "GET" },
    {
      path: "/questions/mathematics/objectives/2095/1/check-answer",
      method: "POST",
      body: JSON.stringify({ answer: "A" }),
    },
    { path: "/questions/mathematics/theories?year=2095&limit=1", method: "GET" },
    { path: "/questions/mathematics/theories/2095/1", method: "GET" },
    { path: "/questions/mathematics/theories/2095/1/solution", method: "GET" },
  ];

  for (const endpoint of endpoints) {
    const baseHeaders = endpoint.body
      ? { "content-type": "application/json" }
      : {};

    const unauth = await fetch(`${baseUrl}${endpoint.path}`, {
      method: endpoint.method,
      headers: baseHeaders,
      body: endpoint.body,
    });
    assert.equal(
      unauth.status,
      401,
      `Expected 401 unauthenticated for ${endpoint.method} ${endpoint.path}`,
    );

    const asStudent = await fetch(`${baseUrl}${endpoint.path}`, {
      method: endpoint.method,
      headers: {
        ...baseHeaders,
        authorization: `Bearer ${studentToken}`,
      },
      body: endpoint.body,
    });
    assert.equal(
      asStudent.status,
      403,
      `Expected 403 for student on ${endpoint.method} ${endpoint.path}`,
    );

    const asBlocked = await fetch(`${baseUrl}${endpoint.path}`, {
      method: endpoint.method,
      headers: {
        ...baseHeaders,
        authorization: `Bearer ${blockedToken}`,
      },
      body: endpoint.body,
    });
    assert.equal(
      asBlocked.status,
      403,
      `Expected 403 for blocked user on ${endpoint.method} ${endpoint.path}`,
    );
  }
});

test("allows authorized admins to list indexed years while hiding answers and review metadata from listing endpoints", async () => {
  const adminHeaders = { authorization: `Bearer ${adminToken}` };

  const yearResponse = await fetch(`${baseUrl}/questions/mathematics/years`, {
    headers: adminHeaders,
  });
  assert.equal(yearResponse.status, 200);
  const years = await yearResponse.json();
  assert.equal(years.years[0].objectiveCount, 2);
  assert.equal(years.years[0].theoryNeedsReview, 1);

  const response = await fetch(
    `${baseUrl}/questions/mathematics/objectives?year=2095&limit=1`,
    { headers: adminHeaders },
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
    { headers: adminHeaders },
  );
  assert.equal(flagged.status, 404);
});

test("reveals objective answers and theory solutions only to authorized admins on explicit check/solution endpoints", async () => {
  const adminHeaders = { authorization: `Bearer ${adminToken}` };

  const invalid = await fetch(
    `${baseUrl}/questions/mathematics/objectives/2095/1/check-answer`,
    {
      method: "POST",
      headers: { "content-type": "application/json", ...adminHeaders },
      body: JSON.stringify({ answer: "Z" }),
    },
  );
  assert.equal(invalid.status, 400);

  const checked = await fetch(
    `${baseUrl}/questions/mathematics/objectives/2095/1/check-answer`,
    {
      method: "POST",
      headers: { "content-type": "application/json", ...adminHeaders },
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
    { headers: adminHeaders },
  );
  assert.equal(theoryQuestion.status, 200);
  assert.equal(
    Object.hasOwn((await theoryQuestion.json()).question, "answer"),
    false,
  );

  const solution = await fetch(
    `${baseUrl}/questions/mathematics/theories/2095/1/solution`,
    { headers: adminHeaders },
  );
  assert.equal(solution.status, 200);
  assert.deepEqual((await solution.json()).answer.final, { a: "2" });

  const flaggedSolution = await fetch(
    `${baseUrl}/questions/mathematics/theories/2095/2/solution`,
    { headers: adminHeaders },
  );
  assert.equal(flaggedSolution.status, 404);
});

test("protects review routes and lets an admin clear a review flag", async () => {
  const denied = await fetch(`${baseUrl}/admin/questions/mathematics/review`);
  assert.equal(denied.status, 401);

  const studentDenied = await fetch(
    `${baseUrl}/admin/questions/mathematics/review`,
    { headers: { authorization: `Bearer ${studentToken}` } },
  );
  assert.equal(studentDenied.status, 403);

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
    { headers: { authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(nowVisible.status, 200);
  assert.equal(
    Object.hasOwn((await nowVisible.json()).question, "answer"),
    false,
  );
});
