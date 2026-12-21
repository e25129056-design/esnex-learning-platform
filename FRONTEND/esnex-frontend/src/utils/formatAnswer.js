const NON_ENGLISH_SUBJECT_PATTERN =
  /\b(math|mathematics|general math|further math|physics|chemistry|biology|science|integrated science|economics|government|commerce|accounting|financial accounting|agriculture|agricultural|geography|history|literature|civic|computer|ict|technical)\b/i;

const ENGLISH_ESSAY_TYPE_PATTERN =
  /\b(essay|letter|formal[\s_-]*letter|informal[\s_-]*letter|semi[\s_-]*formal|report|article|speech|narrative|descriptive|argumentative|expository|composition|debate|creative[\s_-]*writing)\b/i;

const formatWorkingBlock = (working) => {
  if (working === undefined || working === null) return "";
  if (typeof working === "string") return working.trim();
  if (typeof working === "number" || typeof working === "boolean") {
    return String(working).trim();
  }
  if (Array.isArray(working)) {
    return working.map((step) => formatDisplayText(step)).filter(Boolean).join("\n");
  }
  if (typeof working === "object") {
    return Object.entries(working)
      .map(([label, steps]) => {
        const body = Array.isArray(steps)
          ? steps.map((s) => formatDisplayText(s)).filter(Boolean).join("\n")
          : formatDisplayText(steps);
        if (!body) return "";
        const cleanLabel = String(label || "").trim();
        return cleanLabel ? `(${cleanLabel})\n${body}` : body;
      })
      .filter(Boolean)
      .join("\n\n");
  }
  return String(working).trim();
};

const formatFinalBlock = (finalValue) => {
  if (finalValue === undefined || finalValue === null) return "";
  if (typeof finalValue === "string") return finalValue.trim();
  if (typeof finalValue === "number" || typeof finalValue === "boolean") {
    return String(finalValue).trim();
  }
  if (Array.isArray(finalValue)) {
    return finalValue.map((item) => formatDisplayText(item)).filter(Boolean).join("\n");
  }
  if (typeof finalValue === "object") {
    return Object.entries(finalValue)
      .map(([label, val]) => {
        const formatted = formatDisplayText(val);
        if (!formatted) return "";
        const cleanLabel = String(label || "").trim();
        return cleanLabel ? `${cleanLabel}: ${formatted}` : formatted;
      })
      .filter(Boolean)
      .join("\n");
  }
  return String(finalValue).trim();
};

/**
 * Safely converts any value (including structured { working, final } objects
 * and { columns, rows } tables) into a displayable string so React never
 * crashes with "Objects are not valid as a React child".
 */
export const formatDisplayText = (value) => {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (item && typeof item === "object" && typeof item.text === "string" && Object.keys(item).length <= 3) {
          return item.text.trim();
        }
        return formatDisplayText(item);
      })
      .filter(Boolean)
      .join("\n");
  }
  if (typeof value === "object") {
    if (Array.isArray(value.columns) && Array.isArray(value.rows)) {
      const header = value.columns.map((c) => formatDisplayText(c)).join(" | ");
      const rows = value.rows
        .map((row) =>
          Array.isArray(row)
            ? row.map((cell) => formatDisplayText(cell)).join(" | ")
            : Object.values(row || {}).map((cell) => formatDisplayText(cell)).join(" | ")
        )
        .filter(Boolean)
        .join("\n");
      return [header, rows].filter(Boolean).join("\n");
    }

    const hasWorking = value.working !== undefined && value.working !== null;
    const hasFinal = value.final !== undefined && value.final !== null;
    if (hasWorking || hasFinal) {
      const sections = [];
      if (hasWorking) {
        const w = formatWorkingBlock(value.working);
        if (w) sections.push(`Working / Steps:\n${w}`);
      }
      if (hasFinal) {
        const f = formatFinalBlock(value.final);
        if (f) sections.push(`Final Answer:\n${f}`);
      }
      const extras = Object.entries(value)
        .filter(([key]) => key !== "working" && key !== "final")
        .map(([key, val]) => {
          const formatted = formatDisplayText(val);
          if (!formatted) return "";
          const cleanKey = String(key || "").trim();
          return cleanKey ? `${cleanKey}: ${formatted}` : formatted;
        })
        .filter(Boolean);
      if (extras.length > 0) sections.push(extras.join("\n"));
      return sections.join("\n\n");
    }

    if (typeof value.text === "string" && value.text.trim() && Object.keys(value).length <= 3) {
      return value.text.trim();
    }

    return Object.entries(value)
      .map(([key, val]) => {
        const formatted = formatDisplayText(val);
        if (!formatted) return "";
        const cleanKey = String(key || "").trim();
        return cleanKey ? `${cleanKey}: ${formatted}` : formatted;
      })
      .filter(Boolean)
      .join("\n");
  }
  return String(value).trim();
};

const METADATA_KEYS = new Set([
  "_id",
  "__v",
  "questionId",
  "questionText",
  "questionType",
  "questionIndex",
  "markingStatus",
  "aiMarked",
  "answeredAt",
  "studentAnswer",
  "isCorrect",
  "totalMarks",
  "marks",
  "aiReport",
  "rubric",
]);

/**
 * Detects student-answer database records or Mongoose metadata objects so they
 * can never be accidentally rendered to students as an "Expected Answer".
 */
const isAnswerRecordMetadata = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  if (keys.length === 0) return false;
  const hasExplicitRecordMarker =
    "markingStatus" in value ||
    "answeredAt" in value ||
    "aiMarked" in value ||
    "studentAnswer" in value ||
    ("questionId" in value && ("_id" in value || "questionIndex" in value));
  if (hasExplicitRecordMarker) return true;
  return keys.every((key) => METADATA_KEYS.has(key));
};

const formatPartsAnswersFallback = (parts) => {
  if (!Array.isArray(parts) || parts.length === 0) return "";
  return parts
    .map((part) => {
      if (!part || typeof part !== "object") return "";
      const label = String(part.label || "").trim();
      const ans = formatDisplayText(part.answerText || part.answer);
      const subLines = Array.isArray(part.sub || part.sub_questions)
        ? (part.sub || part.sub_questions)
            .map((sub) => {
              const sLabel = String(sub?.label || "").trim();
              const sAns = formatDisplayText(sub?.answerText || sub?.answer);
              if (!sAns) return "";
              return sLabel ? `${sLabel}: ${sAns}` : sAns;
            })
            .filter(Boolean)
            .join("\n")
        : "";
      const body = [ans, subLines].filter(Boolean).join("\n");
      if (!body) return "";
      return label ? `${label} ${body}` : body;
    })
    .filter(Boolean)
    .join("\n\n");
};

const collectNestedImages = (question, keys) => {
  const result = [];
  const pushFrom = (obj) => {
    if (!obj || typeof obj !== "object") return;
    keys.forEach((key) => {
      const value = obj[key];
      if (!value) return;
      if (Array.isArray(value)) {
        value.forEach((item) => {
          if (typeof item === "string" && item.trim()) result.push(item.trim());
        });
      } else if (typeof value === "string" && value.trim()) {
        result.push(value.trim());
      }
    });
  };

  pushFrom(question);
  if (Array.isArray(question?.parts)) {
    question.parts.forEach((part) => {
      pushFrom(part);
      if (Array.isArray(part?.sub)) part.sub.forEach(pushFrom);
      if (Array.isArray(part?.sub_questions)) part.sub_questions.forEach(pushFrom);
    });
  }
  return [...new Set(result)];
};

export const getQuestionImagesList = (question) =>
  collectNestedImages(question, ["image", "question_images", "specimen_images"]);

export const getAnswerImagesList = (question) =>
  collectNestedImages(question, [
    "answerImages",
    "answer_images",
    "solutionImages",
    "solution_images",
  ]);

/**
 * Extracts readable working steps and final expected answer strings
 * from both newly normalized and legacy stored attempt questions.
 */
export const extractWorkingAndFinal = (question = {}, answer = null) => {
  const safeQuestionAnswer = isAnswerRecordMetadata(question?.answer)
    ? undefined
    : question?.answer;
  const safeCorrectAnswer = isAnswerRecordMetadata(question?.correctAnswer)
    ? undefined
    : question?.correctAnswer;

  const rawAnswerObj =
    safeQuestionAnswer &&
    typeof safeQuestionAnswer === "object" &&
    !Array.isArray(safeQuestionAnswer)
      ? safeQuestionAnswer
      : safeCorrectAnswer &&
          typeof safeCorrectAnswer === "object" &&
          !Array.isArray(safeCorrectAnswer)
        ? safeCorrectAnswer
        : null;

  let working = formatWorkingBlock(
    question?.working ||
      question?.steps ||
      rawAnswerObj?.working ||
      answer?.aiReport?.working ||
      ""
  );
  let finalAnswer = formatFinalBlock(
    question?.finalAnswer ||
      question?.final_answer ||
      rawAnswerObj?.final ||
      ""
  );

  const aiPoints = Array.isArray(answer?.aiReport?.expectedPoints) && answer.aiReport.expectedPoints.length > 0
    ? answer.aiReport.expectedPoints.map((pt) => `• ${formatDisplayText(pt)}`).filter((pt) => pt !== "• ").join("\n")
    : Array.isArray(answer?.aiReport?.keyPoints) && answer.aiReport.keyPoints.length > 0
      ? answer.aiReport.keyPoints.map((pt) => `• ${formatDisplayText(pt)}`).filter((pt) => pt !== "• ").join("\n")
      : "";

  const candidates = [
    question?.sampleAnswer,
    question?.modelAnswer,
    question?.sample_answer,
    question?.model_answer,
    question?.solution,
    safeCorrectAnswer,
    safeQuestionAnswer,
    answer?.correctAnswer,
    answer?.aiReport?.modelAnswer,
    answer?.aiReport?.expectedAnswer,
    answer?.aiReport?.referenceAnswer,
    answer?.aiReport?.sampleAnswer,
    aiPoints,
    formatPartsAnswersFallback(question?.parts),
  ];

  let fullAnswer = "";
  for (const candidate of candidates) {
    if (isAnswerRecordMetadata(candidate)) continue;
    const formatted = formatDisplayText(candidate);
    if (formatted) {
      fullAnswer = formatted;
      break;
    }
  }

  // If fullAnswer already contains "Working / Steps:" and "Final Answer:" labels
  // (e.g., from legacy stringified structured solutions), split them cleanly.
  if (!working && fullAnswer.includes("Working / Steps:") && fullAnswer.includes("Final Answer:")) {
    const match = fullAnswer.match(/Working \/ Steps:\s*([\s\S]*?)\n\s*Final Answer:\s*([\s\S]*)/i);
    if (match) {
      working = match[1].trim();
      if (!finalAnswer) finalAnswer = match[2].trim();
    }
  }

  // Avoid showing identical text twice in both working and final blocks.
  if (working && finalAnswer && working === finalAnswer) {
    working = "";
  }

  return {
    working,
    finalAnswer: finalAnswer || (!working ? fullAnswer : ""),
    fullAnswer,
  };
};

/**
 * Returns true ONLY for English essay/letter/report/article/speech questions.
 * Mathematics, Physics, Chemistry, Biology theory/practical questions and
 * English Comprehension / Summary / Objective questions always return false.
 */
export const isEnglishEssayQuestion = (question = {}, attempt = null) => {
  const hasOptions =
    (Array.isArray(question?.options) && question.options.length > 0) ||
    (question?.options &&
      typeof question.options === "object" &&
      !Array.isArray(question.options) &&
      Object.keys(question.options).length > 0);
  if (hasOptions) return false;

  const qType = String(question?.questionType || question?.type || "").trim().toLowerCase();
  if (
    ["mcq", "objective", "practical", "comprehension", "summary", "oral"].includes(qType)
  ) {
    return false;
  }

  const subjectContext = [
    attempt?.subject,
    attempt?.assessmentName,
    question?.subject,
    question?.sectionName,
    question?.section_title,
  ]
    .filter(Boolean)
    .join(" ");

  if (NON_ENGLISH_SUBJECT_PATTERN.test(subjectContext)) {
    return false;
  }

  const isEnglishContext =
    /english/i.test(subjectContext) ||
    /english/i.test(String(question?.questionId || ""));
  const typeOrSection = [
    qType,
    question?.sectionName,
    question?.section_title,
    question?.section,
    question?.category,
    question?.questionId,
  ]
    .filter(Boolean)
    .join(" ");

  if (isEnglishContext && ENGLISH_ESSAY_TYPE_PATTERN.test(typeOrSection)) {
    return true;
  }

  // Explicit English essay formats even when attempt.subject is omitted
  if (
    /\b(formal[\s_-]*letter|informal[\s_-]*letter|semi[\s_-]*formal|article|speech|report|narrative|descriptive|argumentative|expository)\b/i.test(
      typeOrSection
    )
  ) {
    return true;
  }

  return false;
};
