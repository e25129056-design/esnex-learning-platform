"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const importerPath = path.resolve(
  __dirname,
  "..",
  "scripts",
  "import_wassce_questions.js",
);

function writePaper(root, year, { malformed = false } = {}) {
  const folderName = `esnex_wassce${year}_maths`;
  const yearRoot = path.join(root, folderName);
  fs.mkdirSync(path.join(yearRoot, "images"), { recursive: true });
  fs.writeFileSync(
    path.join(yearRoot, "images", "objective.png"),
    "objective-image",
  );
  fs.writeFileSync(path.join(yearRoot, "images", "theory.png"), "theory-image");

  const objective = {
    exam: `WASSCE ${year} Mathematics Objective`,
    subject: "General Mathematics",
    year,
    type: "objective",
    total_questions: 2,
    questions: [
      {
        number: 1,
        question: "Choose the correct option.",
        options: { A: "one", B: "two", C: "three", D: "four" },
        image: "images/objective.png",
        answer: "B",
        answer_text: "two",
        book_key: "C",
        note: "Retain both keys.",
      },
      {
        number: 2,
        question: malformed ? "" : "A flagged question.",
        options: null,
        image: null,
        answer: "A",
        answer_text: "not shown",
        needs_review: true,
      },
    ],
  };
  const theory = {
    exam: `WASSCE ${year} Mathematics Theory`,
    subject: "General Mathematics",
    year,
    type: "theory",
    instructions: "Answer the questions.",
    total_questions: 1,
    questions: [
      {
        number: 1,
        question: "Show the working.",
        parts: [{ label: "a", text: "Find x." }],
        image: ["images/theory.png"],
        solution_image: null,
        answer: { final: { a: "2" }, working: { a: ["x = 2"] } },
      },
    ],
  };

  fs.writeFileSync(
    path.join(yearRoot, "objective.json"),
    JSON.stringify(objective, null, 2),
  );
  fs.writeFileSync(
    path.join(yearRoot, "theory.json"),
    JSON.stringify(theory, null, 2),
  );
  return { folderName, objective, theory };
}

function writeIndex(root, records) {
  fs.writeFileSync(
    path.join(root, "esnex_wassce_index.json"),
    JSON.stringify(records, null, 2),
  );
}

function runImporter(sourceRoot, targetRoot, ...args) {
  return spawnSync(process.execPath, [importerPath, sourceRoot, ...args], {
    encoding: "utf8",
    env: { ...process.env, WASSCE_IMPORT_TARGET_ROOT: targetRoot },
  });
}

test("imports papers, rewrites images, and preserves existing files unless forced", (t) => {
  const temporaryRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "esnex-wassce-import-"),
  );
  const sourceRoot = path.join(temporaryRoot, "source");
  const targetRoot = path.join(temporaryRoot, "target");
  fs.mkdirSync(sourceRoot, { recursive: true });
  t.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));

  const year = 2098;
  const source = writePaper(sourceRoot, year);
  writeIndex(sourceRoot, [
    {
      year,
      folder: source.folderName,
      objective: { questions: 2 },
      theory: { questions: 1 },
    },
  ]);

  const firstRun = runImporter(sourceRoot, targetRoot);
  assert.equal(firstRun.status, 0, firstRun.stderr);

  const objectivePath = path.join(
    targetRoot,
    "objectives",
    `wassce_${year}.json`,
  );
  const theoryPath = path.join(targetRoot, "theories", `wassce_${year}.json`);
  const objective = JSON.parse(fs.readFileSync(objectivePath, "utf8"));
  const theory = JSON.parse(fs.readFileSync(theoryPath, "utf8"));
  assert.equal(
    objective.questions[0].answer,
    source.objective.questions[0].answer,
  );
  assert.equal(
    objective.questions[0].book_key,
    source.objective.questions[0].book_key,
  );
  assert.equal(
    objective.questions[0].image,
    `/questions/mathematics/images/${year}/objective.png`,
  );
  assert.equal(
    theory.questions[0].image[0],
    `/questions/mathematics/images/${year}/theory.png`,
  );
  assert.equal(
    fs.readFileSync(
      path.join(targetRoot, "images", String(year), "objective.png"),
      "utf8",
    ),
    "objective-image",
  );
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(targetRoot, "index.json"), "utf8")),
    JSON.parse(
      fs.readFileSync(path.join(sourceRoot, "esnex_wassce_index.json"), "utf8"),
    ),
  );

  objective.questions[0].note = "Admin edit";
  fs.writeFileSync(objectivePath, JSON.stringify(objective, null, 2));
  const secondRun = runImporter(sourceRoot, targetRoot);
  assert.equal(secondRun.status, 0, secondRun.stderr);
  assert.equal(
    JSON.parse(fs.readFileSync(objectivePath, "utf8")).questions[0].note,
    "Admin edit",
  );

  const forcedRun = runImporter(sourceRoot, targetRoot, "--force");
  assert.equal(forcedRun.status, 0, forcedRun.stderr);
  assert.equal(
    JSON.parse(fs.readFileSync(objectivePath, "utf8")).questions[0].note,
    source.objective.questions[0].note,
  );
});

test("reports a malformed question but continues importing later years", (t) => {
  const temporaryRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "esnex-wassce-invalid-"),
  );
  const sourceRoot = path.join(temporaryRoot, "source");
  const targetRoot = path.join(temporaryRoot, "target");
  fs.mkdirSync(sourceRoot, { recursive: true });
  t.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));

  const badYear = 2096;
  const goodYear = 2097;
  const badSource = writePaper(sourceRoot, badYear, { malformed: true });
  const goodSource = writePaper(sourceRoot, goodYear);
  writeIndex(
    sourceRoot,
    [badYear, goodYear].map((year, index) => ({
      year,
      folder: index === 0 ? badSource.folderName : goodSource.folderName,
      objective: { questions: 2 },
      theory: { questions: 1 },
    })),
  );

  const result = runImporter(sourceRoot, targetRoot);
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    new RegExp(
      `WASSCE ${badYear} objective\\.json Q2: question must be a non-empty string`,
    ),
  );
  assert.ok(
    fs.existsSync(
      path.join(targetRoot, "objectives", `wassce_${badYear}.json`),
    ),
  );
  assert.ok(
    fs.existsSync(
      path.join(targetRoot, "objectives", `wassce_${goodYear}.json`),
    ),
  );
});
