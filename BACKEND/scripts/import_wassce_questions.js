"use strict";

const fs = require("node:fs");
const path = require("node:path");

const TYPE_CONFIG = {
  objective: { sourceFile: "objective.json", targetDir: "objectives" },
  theory: { sourceFile: "theory.json", targetDir: "theories" },
};
const IMAGE_URL_ROOT = "/questions/mathematics/images";
const dryRun = process.argv.includes("--dry-run");
const force = process.argv.includes("--force");
const sourceArg = process.argv.slice(2).find((arg) => !arg.startsWith("--"));

if (!sourceArg) {
  console.error(
    "Usage: node BACKEND/scripts/import_wassce_questions.js <extracted-source-folder> [--dry-run]",
  );
  process.exit(2);
}

const sourceRoot = path.resolve(sourceArg);
const questionsRoot = path.resolve(__dirname, "..", "questions");
const targetRoot = path.resolve(
  process.env.WASSCE_IMPORT_TARGET_ROOT ||
    path.join(questionsRoot, "mathematics"),
);
const sourceIndexPath = path.join(sourceRoot, "esnex_wassce_index.json");

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function addError(row, file, questionNumber, reason) {
  row.errors.push({ file, questionNumber, reason });
}

function listImageReferences(value) {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function validateImageField(row, yearFolder, file, question, field, required) {
  if (required && !Object.hasOwn(question, field)) {
    addError(row, file, question.number, `${field} field is missing`);
    return;
  }

  const value = question[field];
  if (value === null || value === undefined) return;
  const values = Array.isArray(value) ? value : [value];
  if (!Array.isArray(value) && typeof value !== "string") {
    addError(
      row,
      file,
      question.number,
      `${field} must be null, a string, or a list of strings`,
    );
    return;
  }

  for (const reference of values) {
    if (typeof reference !== "string" || !reference.trim()) {
      addError(
        row,
        file,
        question.number,
        `${field} contains a non-string or empty path`,
      );
      continue;
    }

    const normalized = reference.replace(/\\/g, "/").replace(/^images\//, "");
    const imageRoot = path.resolve(yearFolder, "images");
    const resolved = path.resolve(imageRoot, normalized);
    if (!resolved.startsWith(`${imageRoot}${path.sep}`)) {
      addError(
        row,
        file,
        question.number,
        `${field} path escapes the year's images folder: ${reference}`,
      );
    } else if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      addError(
        row,
        file,
        question.number,
        `${field} file does not exist: ${reference}`,
      );
    }
  }
}

function validateQuestion(row, yearFolder, file, type, question, index) {
  if (!isRecord(question)) {
    addError(row, file, index + 1, "question entry must be an object");
    return;
  }

  const number = Number.isInteger(question.number)
    ? question.number
    : index + 1;
  if (!Number.isInteger(question.number) || question.number < 1) {
    addError(row, file, number, "number must be a positive integer");
  }
  if (typeof question.question !== "string" || !question.question.trim()) {
    addError(row, file, number, "question must be a non-empty string");
  }
  if (
    question.needs_review !== undefined &&
    typeof question.needs_review !== "boolean"
  ) {
    addError(row, file, number, "needs_review must be a boolean when present");
  }

  validateImageField(row, yearFolder, file, question, "image", true);

  if (type === "objective") {
    if (
      !Object.hasOwn(question, "options") ||
      (question.options !== null && !isRecord(question.options))
    ) {
      addError(row, file, number, "options must be an object or null");
    }
    if (
      typeof question.answer !== "string" ||
      !/^[A-D]$/.test(question.answer)
    ) {
      addError(row, file, number, "answer must be one of A, B, C, or D");
    } else if (
      isRecord(question.options) &&
      !Object.hasOwn(question.options, question.answer)
    ) {
      addError(
        row,
        file,
        number,
        `answer ${question.answer} is not present in options`,
      );
    }
    if (typeof question.answer_text !== "string") {
      addError(row, file, number, "answer_text must be a string");
    }
  } else {
    if (!Array.isArray(question.parts)) {
      addError(row, file, number, "parts must be an array");
    } else {
      question.parts.forEach((part, partIndex) => {
        if (
          !isRecord(part) ||
          typeof part.label !== "string" ||
          typeof part.text !== "string"
        ) {
          addError(
            row,
            file,
            number,
            `parts[${partIndex}] must contain string label and text fields`,
          );
        }
      });
    }
    if (
      !isRecord(question.answer) ||
      !isRecord(question.answer.final) ||
      !isRecord(question.answer.working)
    ) {
      addError(
        row,
        file,
        number,
        "answer must contain final and working objects",
      );
    }
    validateImageField(
      row,
      yearFolder,
      file,
      question,
      "solution_image",
      false,
    );
  }
}

function validatePaper(row, year, yearFolder, type, expectedCount) {
  const config = TYPE_CONFIG[type];
  const sourcePath = path.join(yearFolder, config.sourceFile);
  let paper;
  try {
    paper = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
  } catch (error) {
    addError(
      row,
      config.sourceFile,
      null,
      `unable to read valid JSON: ${error.message}`,
    );
    return null;
  }

  if (!isRecord(paper)) {
    addError(row, config.sourceFile, null, "paper must be a JSON object");
    return null;
  }
  if (paper.exam !== undefined && typeof paper.exam !== "string") {
    addError(row, config.sourceFile, null, "exam must be a string");
  }
  if (paper.subject !== undefined && typeof paper.subject !== "string") {
    addError(row, config.sourceFile, null, "subject must be a string");
  }
  if (paper.year !== year) {
    addError(
      row,
      config.sourceFile,
      null,
      `year metadata is ${paper.year}; expected ${year}`,
    );
  }
  if (paper.type !== type) {
    addError(
      row,
      config.sourceFile,
      null,
      `type metadata is ${paper.type}; expected ${type}`,
    );
  }
  if (!Array.isArray(paper.questions)) {
    addError(row, config.sourceFile, null, "questions must be an array");
    return null;
  }
  if (paper.questions.length !== expectedCount) {
    addError(
      row,
      config.sourceFile,
      null,
      `index lists ${expectedCount} questions; file contains ${paper.questions.length}`,
    );
  }

  row[type] = paper.questions.length;
  for (let index = 0; index < paper.questions.length; index += 1) {
    const question = paper.questions[index];
    if (isRecord(question) && question.needs_review === true) row.review += 1;
    const hasImages =
      isRecord(question) &&
      [question.image, question.solution_image].some(
        (value) => listImageReferences(value).length > 0,
      );
    if (hasImages) row[`${type}Images`] += 1;
    validateQuestion(row, yearFolder, config.sourceFile, type, question, index);
  }
  return paper;
}

function publicImageReference(reference, year) {
  if (typeof reference !== "string") return reference;
  const normalized = reference.replace(/\\/g, "/");
  const alreadyPublic = `${IMAGE_URL_ROOT}/${year}/`;
  if (normalized.startsWith(alreadyPublic)) return normalized;
  const relative = normalized.replace(/^images\//, "").replace(/^\/+/, "");
  return `${alreadyPublic}${relative}`;
}

function rewriteImageFields(paper, type, year) {
  if (!isRecord(paper) || !Array.isArray(paper.questions)) return paper;
  const fields = type === "theory" ? ["image", "solution_image"] : ["image"];
  for (const question of paper.questions) {
    if (!isRecord(question)) continue;
    for (const field of fields) {
      if (Array.isArray(question[field])) {
        question[field] = question[field].map((item) =>
          publicImageReference(item, year),
        );
      } else if (typeof question[field] === "string") {
        question[field] = publicImageReference(question[field], year);
      }
    }
  }
  return paper;
}

function copyDirectory(source, destination, overwrite) {
  if (!fs.existsSync(source)) return;
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(sourcePath, destinationPath, overwrite);
    } else if (
      entry.isFile() &&
      (overwrite || !fs.existsSync(destinationPath))
    ) {
      fs.copyFileSync(sourcePath, destinationPath);
    }
  }
}

function importYear(record, index) {
  const year = record.year;
  const row = {
    year,
    objective: 0,
    theory: 0,
    objectiveImages: 0,
    theoryImages: 0,
    review: 0,
    errors: [],
  };
  const folderName =
    typeof record.folder === "string"
      ? record.folder
      : `esnex_wassce${year}_maths`;
  const yearFolder = path.resolve(sourceRoot, folderName);
  if (
    !yearFolder.startsWith(`${sourceRoot}${path.sep}`) ||
    !fs.existsSync(yearFolder)
  ) {
    addError(
      row,
      "",
      null,
      `source year folder is missing or invalid: ${folderName}`,
    );
    return row;
  }

  const papers = {};
  for (const type of Object.keys(TYPE_CONFIG)) {
    const expectedCount = Number(record[type]?.questions);
    papers[type] = validatePaper(
      row,
      year,
      yearFolder,
      type,
      Number.isInteger(expectedCount) ? expectedCount : 0,
    );
  }

  if (!fs.existsSync(path.join(yearFolder, "images"))) {
    addError(row, "images", null, "year images folder is missing");
  }

  if (!dryRun) {
    fs.mkdirSync(path.join(targetRoot, "objectives"), { recursive: true });
    fs.mkdirSync(path.join(targetRoot, "theories"), { recursive: true });
    fs.mkdirSync(path.join(targetRoot, "images", String(year)), {
      recursive: true,
    });
    const sourceImages = path.join(yearFolder, "images");
    if (fs.existsSync(sourceImages)) {
      copyDirectory(
        sourceImages,
        path.join(targetRoot, "images", String(year)),
        force,
      );
    }

    for (const [type, config] of Object.entries(TYPE_CONFIG)) {
      if (!papers[type]) continue;
      const output = rewriteImageFields(papers[type], type, year);
      const target = path.join(
        targetRoot,
        config.targetDir,
        `wassce_${year}.json`,
      );
      if (fs.existsSync(target) && !force) {
        console.log(
          `Preserved existing ${path.relative(questionsRoot, target)} (use --force to replace)`,
        );
        continue;
      }
      fs.writeFileSync(target, `${JSON.stringify(output, null, 2)}\n`, "utf8");
    }
  }
  return row;
}

function printReport(rows) {
  const columns = [
    "Year",
    "Objective",
    "Theory",
    "Obj images",
    "Theory images",
    "Review",
    "Errors",
  ];
  const values = rows.map((row) => [
    row.year,
    row.objective,
    row.theory,
    row.objectiveImages,
    row.theoryImages,
    row.review,
    row.errors.length,
  ]);
  const widths = columns.map((column, index) =>
    Math.max(column.length, ...values.map((row) => String(row[index]).length)),
  );
  const printLine = (row) =>
    console.log(
      row
        .map((value, index) => String(value).padEnd(widths[index]))
        .join(" | "),
    );
  printLine(columns);
  printLine(widths.map((width) => "-".repeat(width)));
  values.forEach(printLine);
  console.log(
    `Totals: ${rows.reduce((sum, row) => sum + row.objective, 0)} objective, ${rows.reduce((sum, row) => sum + row.theory, 0)} theory, ${rows.reduce((sum, row) => sum + row.errors.length, 0)} validation errors`,
  );

  for (const row of rows) {
    for (const error of row.errors) {
      const question =
        error.questionNumber === null ? "" : ` Q${error.questionNumber}`;
      const file = error.file ? `${error.file}` : "source";
      console.error(`WASSCE ${row.year} ${file}${question}: ${error.reason}`);
    }
  }
}

try {
  const index = JSON.parse(fs.readFileSync(sourceIndexPath, "utf8"));
  if (!Array.isArray(index))
    throw new Error("esnex_wassce_index.json must contain an array");
  const rows = index.map((record) => importYear(record, index));
  if (!dryRun) {
    fs.mkdirSync(targetRoot, { recursive: true });
    const targetIndex = path.join(targetRoot, "index.json");
    if (force || !fs.existsSync(targetIndex))
      fs.copyFileSync(sourceIndexPath, targetIndex);
    else
      console.log(
        "Preserved existing mathematics/index.json (use --force to replace)",
      );
  }
  printReport(rows);
  console.log(
    dryRun
      ? "Dry run complete; no files were written."
      : `Import complete: ${targetRoot}`,
  );
  if (rows.some((row) => row.errors.length)) process.exitCode = 1;
} catch (error) {
  console.error(`WASSCE import failed: ${error.message}`);
  process.exitCode = 2;
}
