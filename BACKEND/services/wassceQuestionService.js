"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");

const DEFAULT_ROOT = path.resolve(__dirname, "..", "questions", "mathematics");
const TYPES = {
  objective: "objectives",
  theory: "theories",
};

function getRoot() {
  return path.resolve(process.env.WASSCE_QUESTIONS_ROOT || DEFAULT_ROOT);
}

function normalizeType(type) {
  if (type === "objectives") return "objective";
  if (type === "theories") return "theory";
  return TYPES[type] ? type : null;
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

async function readIndex() {
  const index = await readJson(path.join(getRoot(), "index.json"));
  if (!Array.isArray(index))
    throw new Error("Mathematics question index must be an array");
  return index;
}

async function loadPaper(type, year) {
  const normalizedType = normalizeType(type);
  const numericYear = Number(year);
  if (
    !normalizedType ||
    !Number.isInteger(numericYear) ||
    numericYear < 1900 ||
    numericYear > 2100
  )
    return null;
  const filePath = path.join(
    getRoot(),
    TYPES[normalizedType],
    `wassce_${numericYear}.json`,
  );
  try {
    const paper = await readJson(filePath);
    return paper && Array.isArray(paper.questions) ? paper : null;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function isFlagged(question) {
  return question.needs_review === true;
}

function getImages(value) {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function hideStudentOnlyFields(question) {
  const privateFields = new Set([
    "answer",
    "answer_text",
    "book_key",
    "note",
    "needs_review",
    "answer_source",
    "solution_image",
  ]);
  return Object.fromEntries(
    Object.entries(question).filter(([key]) => !privateFields.has(key)),
  );
}

function parsePage(query) {
  const parsedPage = Number.parseInt(query.page, 10);
  const parsedLimit = Number.parseInt(query.limit, 10);
  return {
    page: Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1,
    limit:
      Number.isInteger(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 100)
        : 20,
  };
}

function sampleRandom(items, count) {
  const values = [...items];
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
  }
  return values.slice(0, count);
}

async function listYears() {
  const index = await readIndex();
  const results = [];
  for (const entry of index) {
    const year = Number(entry.year);
    const [objective, theory] = await Promise.all([
      loadPaper("objective", year),
      loadPaper("theory", year),
    ]);
    results.push({
      year,
      objectiveCount: objective?.questions.length || 0,
      theoryCount: theory?.questions.length || 0,
      objectiveNeedsReview: objective?.questions.filter(isFlagged).length || 0,
      theoryNeedsReview: theory?.questions.filter(isFlagged).length || 0,
      expected: {
        objective: entry.objective?.questions ?? null,
        theory: entry.theory?.questions ?? null,
      },
    });
  }
  return results;
}

async function listQuestions(type, year, query = {}) {
  const paper = await loadPaper(type, year);
  if (!paper) return null;
  const visible = paper.questions
    .filter((question) => !isFlagged(question))
    .sort((left, right) => Number(left.number) - Number(right.number));
  const { page, limit } = parsePage(query);
  const random = String(query.random || "").toLowerCase() === "true";
  const selected = random
    ? sampleRandom(visible, limit)
    : visible.slice((page - 1) * limit, page * limit);
  return {
    year: Number(year),
    type: normalizeType(type),
    total: visible.length,
    page,
    limit,
    random,
    questions: selected.map(hideStudentOnlyFields),
  };
}

async function getStudentQuestion(type, year, number) {
  const paper = await loadPaper(type, year);
  if (!paper) return null;
  const question = paper.questions.find(
    (item) => Number(item.number) === Number(number),
  );
  if (!question || isFlagged(question)) return null;
  return hideStudentOnlyFields(question);
}

async function getObjectiveAnswer(year, number, submittedAnswer) {
  const paper = await loadPaper("objective", year);
  if (!paper) return null;
  const question = paper.questions.find(
    (item) => Number(item.number) === Number(number),
  );
  if (!question || isFlagged(question)) return null;
  return {
    correct:
      String(submittedAnswer || "")
        .trim()
        .toUpperCase() ===
      String(question.answer || "")
        .trim()
        .toUpperCase(),
    answer: question.answer,
    answer_text: question.answer_text,
    ...(question.note !== undefined ? { note: question.note } : {}),
    ...(question.book_key !== undefined ? { book_key: question.book_key } : {}),
  };
}

async function getTheorySolution(year, number) {
  const paper = await loadPaper("theory", year);
  if (!paper) return null;
  const question = paper.questions.find(
    (item) => Number(item.number) === Number(number),
  );
  if (!question || isFlagged(question)) return null;
  return {
    answer: question.answer,
    ...(question.note !== undefined ? { note: question.note } : {}),
    ...(question.solution_image !== undefined
      ? { solution_image: question.solution_image }
      : {}),
  };
}

async function listReviewQuestions() {
  const index = await readIndex();
  const results = [];
  for (const entry of index) {
    for (const type of Object.keys(TYPES)) {
      const paper = await loadPaper(type, entry.year);
      if (!paper) continue;
      for (const question of paper.questions.filter(isFlagged)) {
        results.push({
          exam: paper.exam,
          subject: paper.subject,
          year: entry.year,
          type,
          ...question,
        });
      }
    }
  }
  return results;
}

async function clearReviewFlag(type, year, number) {
  const normalizedType = normalizeType(type);
  const numericYear = Number(year);
  const paper = await loadPaper(normalizedType, numericYear);
  if (!paper) return null;
  const question = paper.questions.find(
    (item) => Number(item.number) === Number(number),
  );
  if (!question) return null;
  question.needs_review = false;
  const filePath = path.join(
    getRoot(),
    TYPES[normalizedType],
    `wassce_${numericYear}.json`,
  );
  const tempPath = `${filePath}.${process.pid}.tmp`;
  await fs.writeFile(tempPath, `${JSON.stringify(paper, null, 2)}\n`, "utf8");
  await fs.rename(tempPath, filePath);
  return question;
}

module.exports = {
  clearReviewFlag,
  getImages,
  getObjectiveAnswer,
  getStudentQuestion,
  getTheorySolution,
  listQuestions,
  listReviewQuestions,
  listYears,
};
