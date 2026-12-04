const fs = require("fs").promises;
const path = require("path");
const { normalizeQuestionItems } = require("./questionGenerator.service");
const { shuffleArray } = require("../utils/random");

const englishQuestionsDir = path.join(__dirname, "../questions/english");

const essayTypeConfig = {
  letter: {
    label: "Letter Writing",
    files: [
      "theory/essay/letter/questions.json",
      "theory/essay/letter writing/letter.json",
      "theory/essay/letter-writing.json",
    ],
  },
  article: {
    label: "Article Writing",
    files: [
      "theory/essay/article/article.json",
      "theory/essay/article/questions.json",
      "theory/essay/article-writing.json",
    ],
  },
  story: {
    label: "Story Writing",
    files: [
      "theory/essay/story/story.json",
      "theory/essay/story/questions.json",
      "theory/essay/story-writing.json",
    ],
  },
  debate: {
    label: "Debate",
    files: [
      "theory/essay/debate/debate.json",
      "theory/essay/debate/questions.json",
      "theory/essay/debate.json",
    ],
  },
};

const normalizeEssayType = (value) => {
  const key = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (key === "letter writing") return "letter";
  if (key === "article writing") return "article";
  if (key === "story writing") return "story";
  return key;
};

const readQuestionFile = async (relativeFile) => {
  const fullPath = path.resolve(englishQuestionsDir, relativeFile);
  if (!fullPath.startsWith(`${path.resolve(englishQuestionsDir)}${path.sep}`)) {
    throw new Error("Invalid English question-bank path.");
  }

  try {
    return JSON.parse(await fs.readFile(fullPath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
};

const asQuestionList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.questions)) return data.questions;
  if (
    data &&
    typeof data === "object" &&
    (data.question || data.prompt || data.text)
  ) {
    return [data];
  }
  return [];
};

const getPassageRecords = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.sessions)) return data.sessions;
  if (Array.isArray(data?.passages)) return data.passages;
  return data && typeof data === "object" ? [data] : [];
};

const formatPassage = (passage) =>
  Array.isArray(passage) ? passage.join("\n\n") : String(passage || "");

const createQuestionError = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
};

const loadSelectedEssayQuestion = async (
  essayType,
  sectionInstruction = "",
) => {
  const normalizedType = normalizeEssayType(essayType);
  const config = essayTypeConfig[normalizedType];
  if (!config) {
    throw createQuestionError(
      "Select one of the available English essay categories.",
    );
  }

  let rawQuestions = [];
  for (const candidate of config.files) {
    const data = await readQuestionFile(candidate);
    if (data) {
      rawQuestions = asQuestionList(data);
      if (rawQuestions.length) break;
    }
  }

  const questions = normalizeQuestionItems(
    rawQuestions,
    `english/theory/essay/${normalizedType}`,
  );
  if (!questions.length) {
    throw createQuestionError(
      `No ${config.label.toLowerCase()} questions are available yet. Add its question file before starting English Theory.`,
    );
  }

  const question = shuffleArray(questions)[0];
  return {
    ...question,
    questionId: `english-theory-essay-${normalizedType}-${question.questionId}`,
    type: "essay",
    questionType: "essay",
    essayType: normalizedType,
    partName: "Theory",
    sectionName: "Essay Writing",
    instruction: sectionInstruction || question.instruction || "",
    text: question.text || question.prompt || question.question || config.label,
  };
};

const loadPassageQuestions = async (
  fileName,
  componentType,
  sectionInstruction = "",
) => {
  const data = await readQuestionFile(`theory/${fileName}/${fileName}.json`);
  const sessions = getPassageRecords(data).filter(
    (session) =>
      formatPassage(session.passage || session.text) &&
      asQuestionList(session).length,
  );
  if (!sessions.length) {
    throw createQuestionError(
      `No English ${componentType} passage and questions are available.`,
    );
  }

  const session = shuffleArray(sessions)[0];
  const passage = formatPassage(session.passage || session.text);
  const questions = asQuestionList(session);
  const answers = session.answers || {};

  return questions.map((question, index) => {
    const label = question.label ?? String(index + 1);
    const sampleAnswer = answers[label] ?? answers[String(label).toLowerCase()];
    return {
      ...question,
      questionId: `english-theory-${componentType}-${session.id || "passage"}-${index + 1}`,
      partName: "Theory",
      sectionName:
        componentType === "comprehension" ? "Comprehension" : "Summary Writing",
      passage,
      sectionInstructions:
        sectionInstruction ||
        session.instruction ||
        session.section_label ||
        "",
      instruction:
        question.instruction ||
        (index === 0
          ? sectionInstruction ||
            session.instruction ||
            session.section_label ||
            ""
          : ""),
      text: question.question || question.text || question.prompt || "",
      type: componentType,
      questionType: componentType,
      responseFormat:
        componentType === "summary" ? "paragraph" : "short-answer",
      pointsCount: 1,
      sampleAnswer: Array.isArray(sampleAnswer)
        ? sampleAnswer.join("\n")
        : sampleAnswer || "",
      totalMarks:
        Number(question.marks) ||
        Math.max(1, Number(session.marks) / Math.max(questions.length, 1) || 1),
    };
  });
};

const loadEnglishTheoryQuestions = async (essayType, sectionConfigs = []) => {
  const getInstruction = (sectionName) => {
    const section = sectionConfigs.find((candidate) =>
      String(candidate.name || candidate.key || "")
        .trim()
        .toLowerCase()
        .includes(sectionName),
    );
    return String(section?.instructions || "").trim();
  };

  const [essayQuestion, comprehensionQuestions, summaryQuestions] =
    await Promise.all([
      loadSelectedEssayQuestion(essayType, getInstruction("essay")),
      loadPassageQuestions(
        "comprehension",
        "comprehension",
        getInstruction("comprehension"),
      ),
      loadPassageQuestions("summary", "summary", getInstruction("summary")),
    ]);

  return [essayQuestion, ...comprehensionQuestions, ...summaryQuestions].map(
    (question, index) => ({
      ...question,
      questionIndex: index,
    }),
  );
};

module.exports = {
  loadEnglishTheoryQuestions,
  normalizeEssayType,
};
