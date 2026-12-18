const fs = require("fs").promises;
const path = require("path");
const {
  normalizeSubjectKey,
  loadQuestionsFromFiles,
  resolveSectionFiles,
  loadQuestionsFromJsonBank,
  findQuestionDirectory,
} = require("./examLoader");
const {
  normalizeQuestionItems,
  pickRandom,
} = require("../services/questionGenerator.service");

const debugLog = (...args) => {
  if (process.env.NODE_ENV !== "production") {
    console.error("[assessmentEngine]", ...args);
  }
};

const getQuestionKey = (question) => {
  if (!question || typeof question !== "object") return "";
  return String(
    question.questionId ||
      question.id ||
      question._id ||
      question.text ||
      question.question ||
      "",
  ).trim();
};

const { shuffleArray } = require("./random");

const loadOneQuestionPerFile = async (
  subject,
  partType,
  fileList = [],
  excludeIds = new Set(),
) => {
  const results = [];
  if (!Array.isArray(fileList) || !fileList.length) return results;

  for (const fileName of fileList) {
    const rawQuestions = await loadQuestionsFromFiles(subject, partType, [
      fileName,
    ]);
    let questions = normalizeQuestionItems(
      rawQuestions,
      `${subject}/${partType}`,
    );

    if (excludeIds && excludeIds instanceof Set) {
      questions = questions.filter((question) => {
        const key = getQuestionKey(question);
        return key && !excludeIds.has(key);
      });
    }

    if (!questions.length) continue;
    const chosen = questions[Math.floor(Math.random() * questions.length)];
    if (!chosen) continue;
    const key = getQuestionKey(chosen);
    if (key && excludeIds instanceof Set) excludeIds.add(key);
    results.push(chosen);
  }

  return results;
};

const loadSectionQuestions = async (
  subject,
  partType,
  section,
  excludeIds = new Set(),
  options = {},
) => {
  const normalizedSubject = normalizeSubjectKey(subject);
  const requestedType = String(partType || "objective")
    .trim()
    .toLowerCase();
  const normalizedType =
    requestedType === "objectives"
      ? "objective"
      : requestedType === "theories"
        ? "theory"
        : requestedType;
  const fileList = resolveSectionFiles(section, "questions.json");
  const questionCount = Number(section.questionCount) || 0;
  const hasExplicitFiles =
    Array.isArray(section.files) && section.files.length > 0;
  const isMathematics = normalizedSubject === "maths";
  const defaultWassceBankPath =
    isMathematics &&
    !hasExplicitFiles &&
    !section.bankPath &&
    (normalizedType === "objective" || normalizedType === "theory")
      ? `mathematics/${normalizedType === "objective" ? "objectives" : "theories"}`
      : "";
  const isWassceBank =
    Boolean(defaultWassceBankPath) ||
    (isMathematics &&
      String(section.bankPath || "")
        .replace(/\\/g, "/")
        .startsWith("mathematics/")) ||
    (isMathematics &&
      fileList.some((file) =>
        /^wassce_\d{4}\.json$/i.test(path.basename(file)),
      ));

  debugLog("Loading section questions", {
    normalizedSubject,
    normalizedType,
    section: section.name || section.key,
    fileList,
    questionCount,
  });

  let questions = [];
  const essaySection =
    normalizedType === "theory" &&
    String(section.key || section.name || "")
      .trim()
      .toLowerCase()
      .includes("essay");

  if (essaySection) {
    debugLog("Loading essay section questions", {
      normalizedSubject,
      fileList,
    });

    const questionsFromSubdirs = [];
    const basePath = await findQuestionDirectory(
      normalizedSubject,
      normalizedType,
      fileList,
    );
    const essayDir = path.join(basePath, "essay");
    const dirEntries = await fs
      .readdir(essayDir, { withFileTypes: true })
      .catch(() => []);
    const essaySubdirs = dirEntries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    if (essaySubdirs.length) {
      debugLog("Found essay subdirectories", { essaySubdirs });
      const selectedDirs = pickRandom(
        essaySubdirs,
        Number(section.questionCount) || 1,
      );
      for (const subdir of selectedDirs) {
        const candidates = [
          `essay/${subdir}/questions.json`,
          `${subdir}/questions.json`,
          `${subdir}.json`,
        ];
        let rawQuestions = [];
        for (const candidate of candidates) {
          rawQuestions = await loadQuestionsFromFiles(
            normalizedSubject,
            normalizedType,
            [candidate],
          );
          if (rawQuestions && rawQuestions.length) break;
        }
        const normalizedQuestions = normalizeQuestionItems(
          rawQuestions,
          `${normalizedSubject}/${normalizedType}`,
        );
        if (normalizedQuestions.length) {
          questionsFromSubdirs.push(...normalizedQuestions);
        }
      }
    }

    if (!questionsFromSubdirs.length) {
      debugLog("Falling back to loadOneQuestionPerFile for essay section", {
        fileList,
      });
      questions = await loadOneQuestionPerFile(
        normalizedSubject,
        normalizedType,
        fileList,
        excludeIds,
      );
    } else {
      questions = questionsFromSubdirs;
    }

    if (excludeIds && excludeIds instanceof Set) {
      questions = questions.filter((question) => {
        const key = getQuestionKey(question);
        return key && !excludeIds.has(key);
      });
    }
  } else {
    const rawQuestions = await loadQuestionsFromFiles(
      normalizedSubject,
      normalizedType,
      fileList,
    );
    questions = normalizeQuestionItems(
      rawQuestions,
      `${normalizedSubject}/${normalizedType}`,
    );

    const sectionKey = String(section.key || section.name || "").toLowerCase();
    if (sectionKey.includes("summary")) {
      questions = questions.filter((question) =>
        String(question.questionType || question.type || "")
          .toLowerCase()
          .includes("summary"),
      );
    } else if (
      sectionKey.includes("comprehension") ||
      sectionKey.includes("passage")
    ) {
      questions = questions.filter((question) =>
        String(question.questionType || question.type || "")
          .toLowerCase()
          .includes("comprehension"),
      );
    }

    if (excludeIds && excludeIds instanceof Set) {
      questions = questions.filter((question) => {
        const key = getQuestionKey(question);
        return key && !excludeIds.has(key);
      });
    }
  }

  if (!questions.length && (section.bankPath || defaultWassceBankPath)) {
    const bankPath = section.bankPath || defaultWassceBankPath;
    debugLog("Falling back to section bankPath", bankPath);
    const rawBankQuestions = await loadQuestionsFromJsonBank(bankPath, 0);
    questions = normalizeQuestionItems(
      rawBankQuestions,
      `${normalizedSubject}/${normalizedType}`,
    );
  }

  if (isWassceBank) {
    questions = questions.filter((question) => question.needs_review !== true);
  }

  if (!questions.length) {
    debugLog("No questions found for section", section.name || section.key);
    return [];
  }

  if (questionCount > 0) {
    // If the question bank size is less than or equal to requested count, shuffle and return
    const N = questions.length;
    const k = questionCount;
    const prevAttempts = Number(options.previousAttemptsCount) || 0;
    if (N <= k) {
      // Shuffle full bank and rotate by previousAttempts so repeated attempts show different ordering
      const shuffledFull = shuffleArray(questions);
      try {
        console.error(
          `[DIAG] loadSectionQuestions (N<=k) before rotate ids=${shuffledFull.map((q) => getQuestionKey(q)).join(",")}`,
        );
      } catch (e) {}
      const offsetFull = prevAttempts % N;
      const rotated = shuffledFull
        .slice(offsetFull)
        .concat(shuffledFull.slice(0, offsetFull));
      try {
        console.error(
          `[DIAG] loadSectionQuestions (N<=k) after rotate offset=${offsetFull} ids=${rotated.map((q) => getQuestionKey(q)).join(",")}`,
        );
      } catch (e) {}
      questions = rotated.slice(0, k);
    } else {
      // Rotate a shuffled list based on previousAttemptsCount so items don't repeat until the pool is exhausted
      const shuffled = shuffleArray(questions);
      try {
        console.error(
          `[DIAG] loadSectionQuestions (N>k) shuffled ids=${shuffled.map((q) => getQuestionKey(q)).join(",")}`,
        );
      } catch (e) {}
      const offset = (prevAttempts * k) % N;
      const selected = [];
      for (let i = 0; i < k; i++) {
        selected.push(shuffled[(offset + i) % N]);
      }
      questions = selected;
    }
  }

  if (excludeIds && excludeIds instanceof Set) {
    questions.forEach((question) => {
      const key = getQuestionKey(question);
      if (key) excludeIds.add(key);
    });
  }

  return questions;
};

const loadPartQuestions = async (subject, part) => {
  const excludeIds = new Set();
  const results = [];

  for (const section of Array.isArray(part.sections) ? part.sections : []) {
    const questions = await loadSectionQuestions(
      subject,
      part.partType || part.type,
      section,
      excludeIds,
    );
    results.push({ section, questions });
  }

  return results;
};

const countAvailableQuestionsForSection = async (
  subject,
  partType,
  section,
) => {
  const normalizedSubject = normalizeSubjectKey(subject);
  const normalizedType = String(partType || "objective")
    .trim()
    .toLowerCase();

  const questions = await loadSectionQuestions(
    normalizedSubject,
    normalizedType,
    { ...section, questionCount: 0 },
    new Set(),
  );
  if (questions.length) {
    return questions.length;
  }

  if (section.bankPath) {
    const fallbackQuestions = await loadQuestionsFromJsonBank(
      section.bankPath,
      0,
    );
    return fallbackQuestions.length;
  }

  return 0;
};

const ENGLISH_OBJECTIVE_DISTRIBUTION = [
  {
    sectionName: "Section 1",
    file: "section1.json",
    count: 10,
    instructions:
      "From options A-D, choose the word most nearly opposite in meaning to the bolded word in each sentence.",
  },
  {
    sectionName: "Section 2",
    file: "section2.json",
    count: 10,
    instructions:
      "From the words lettered A-D, choose the one that best completes each sentence.",
  },
  {
    sectionName: "Section 3",
    file: "section3.json",
    count: 10,
    instructions:
      "After each sentence, choose the interpretation that is most appropriate.",
  },
  {
    sectionName: "Section 4",
    file: "section4.json",
    count: 10,
    instructions:
      "Choose the word or words nearest in meaning to the bolded word as used in each sentence.",
  },
  {
    sectionName: "Section 5",
    file: "section5.json",
    count: 30,
    instructions:
      "From options A-D, choose the one that best completes each sentence.",
  },
  {
    sectionName: "Section 6",
    file: "section6.json",
    count: 10,
    instructions:
      "In the passage, numbered gaps indicate missing words. Choose the most appropriate word from options A-D for each gap.",
  },
];

const getQuestionFingerprint = (question) =>
  JSON.stringify([
    String(question.text || question.question || question.prompt || "")
      .trim()
      .toLowerCase(),
    String(question.passage || "")
      .trim()
      .toLowerCase(),
    Array.isArray(question.options)
      ? question.options
          .map((option) => String(option).trim().toLowerCase())
          .sort()
      : [],
  ]);

const loadEnglishObjectiveQuestions = async () => {
  const selectedQuestions = [];
  const selectedFingerprints = new Set();
  const sectionCounts = {};

  for (const section of ENGLISH_OBJECTIVE_DISTRIBUTION) {
    const rawQuestions = await loadQuestionsFromFiles("english", "objective", [
      section.file,
    ]);

    if (section.file === "section6.json") {
      const passageGroups = new Map();
      for (const question of Array.isArray(rawQuestions)
        ? rawQuestions
        : []) {
        if (!question || typeof question !== "object") continue;

        if (typeof question.text === "string" && Array.isArray(question.questions)) {
          const passageText = question.text.trim();
          if (!passageText) continue;
          const group = passageGroups.get(passageText) || [];
          group.push(
            ...question.questions.map((subQ) => ({
              ...subQ,
              passage: passageText,
            })),
          );
          passageGroups.set(passageText, group);
          continue;
        }

        const passageText =
          typeof question.passage === "string" && question.passage.trim()
            ? question.passage
            : typeof question.context === "string" && question.context.trim()
              ? question.context
              : null;

        if (!passageText) {
          continue;
        }
        const group = passageGroups.get(passageText) || [];
        group.push(question);
        passageGroups.set(passageText, group);
      }

      const completePassages = Array.from(passageGroups.entries()).filter(
        ([, questions]) => {
          const gapNumbers = questions
            .map((question) => Number(question.gap_number))
            .filter((number) => Number.isInteger(number));
          return gapNumbers.includes(71) && gapNumbers.includes(80);
        },
      );

      if (completePassages.length === 0) {
        throw new Error(
          "Section 6 requires at least one passage containing gaps 71-80.",
        );
      }

      const [passageText, passageQuestions] =
        shuffleArray(completePassages)[0];
      const questionsByGap = new Map();
      for (const question of passageQuestions) {
        const gapNumber = Number(question.gap_number);
        if (gapNumber >= 71 && gapNumber <= 80) {
          if (!questionsByGap.has(gapNumber)) {
            questionsByGap.set(gapNumber, question);
          }
        }
      }

      const gapQuestions = Array.from(questionsByGap.entries())
        .sort(([gapA], [gapB]) => gapA - gapB)
        .map(([, question]) => question);

      if (gapQuestions.length !== 10) {
        throw new Error(
          "Section 6 requires exactly ten questions for gaps 71-80.",
        );
      }

      selectedQuestions.push(
        ...gapQuestions.map((question, index) => {
          const gapNumber = Number(question.gap_number);
          const optionMap =
            question.options &&
            typeof question.options === "object" &&
            !Array.isArray(question.options)
              ? question.options
              : {};
          const options = Array.isArray(question.options)
            ? question.options
            : Object.values(optionMap);
          const answerKey =
            typeof question.answer === "string"
              ? question.answer.trim().toUpperCase()
              : "";
          const correctAnswer =
            optionMap[answerKey] ??
            optionMap[answerKey.toLowerCase()] ??
            options[
              /^[A-D]$/.test(answerKey)
                ? answerKey.charCodeAt(0) - 65
                : -1
            ] ??
            question.correctAnswer ??
            question.answer;

          return {
            ...question,
            questionId:
              question.questionId ||
              `english/objective/section6.json_${gapNumber}`,
            text: `Choose the option that completes gap ${gapNumber}.`,
            passage: passageText,
            gap_number: gapNumber,
            options: shuffleArray(options),
            correctAnswer,
            answer: correctAnswer,
            partName: "Objective",
            sectionName: section.sectionName,
            sectionInstructions: section.instructions,
            instruction: section.instructions,
            objectiveSourceFile: section.file,
            questionIndex: selectedQuestions.length + index,
            questionNumber: selectedQuestions.length + index + 1,
            question_number: selectedQuestions.length + index + 1,
            number: selectedQuestions.length + index + 1,
          };
        }),
      );
      sectionCounts[section.sectionName] = gapQuestions.length;
      continue;
    }

    const normalizedQuestions = normalizeQuestionItems(
      rawQuestions,
      `english/objective/${section.file}`,
    );
    const sectionFingerprints = new Set();
    const candidates = normalizedQuestions.filter((question) => {
      const fingerprint = getQuestionFingerprint(question);
      if (
        selectedFingerprints.has(fingerprint) ||
        sectionFingerprints.has(fingerprint)
      ) {
        return false;
      }
      sectionFingerprints.add(fingerprint);
      return true;
    });

    if (candidates.length < section.count) {
      const error = new Error(
        `${section.sectionName} requires exactly ${section.count} distinct questions, but only ${candidates.length} are available.`,
      );
      error.statusCode = 400;
      error.section = section.sectionName;
      error.required = section.count;
      error.available = candidates.length;
      throw error;
    }

    const chosen = shuffleArray(candidates).slice(0, section.count);
    chosen.forEach((question) => {
      selectedFingerprints.add(getQuestionFingerprint(question));
    });
    sectionCounts[section.sectionName] = chosen.length;
    selectedQuestions.push(
      ...chosen.map((question, index) => ({
        ...question,
        text:
          question.text ||
          question.prompt ||
          question.question ||
          (section.file === "section6.json"
            ? `Choose the option that completes gap ${question.gap_number || question.question_number || index + 1}.`
            : ""),
        partName: "Objective",
        sectionName: section.sectionName,
        sectionInstructions: section.instructions,
        instruction:
          index === 0 ? section.instructions : question.instruction || "",
        objectiveSourceFile: section.file,
        options: Array.isArray(question.options)
          ? shuffleArray(question.options)
          : question.options,
      })),
    );
  }

  return {
    questions: selectedQuestions.map((question, index) => ({
      ...question,
      questionIndex: index,
      questionNumber: index + 1,
      question_number: index + 1,
      number: index + 1,
    })),
    sectionCounts,
  };
};

module.exports = {
  loadSectionQuestions,
  loadPartQuestions,
  countAvailableQuestionsForSection,
  loadQuestionsFromJsonBank,
  loadEnglishObjectiveQuestions,
};
