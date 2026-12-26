const { loadQuestionsFromFiles, getSubjectConfig, inferSubjectConfig, normalizeSubjectKey, resolveSectionFiles, loadQuestionsFromJsonBank } = require("../utils/examLoader");

const escapeRegExp = (value) => String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const { shuffleArray } = require("../utils/random");
const pickRandom = (items, count) => {
  if (!Array.isArray(items)) return [];
  if (!count || count >= items.length) return [...items];
  return shuffleArray(items).slice(0, count);
};

const normalizeQuestionImage = (image, bankPath) => {
  if (Array.isArray(image)) {
    return image.map((source) => normalizeQuestionImage(source, bankPath));
  }
  if (typeof image !== "string") return image;

  const source = image.trim().replace(/\\/g, "/");
  if (!source || source.startsWith("/") || /^[a-z][a-z\d+.-]*:/i.test(source)) {
    return image;
  }

  const relativePath = source.replace(/^(?:\.\/)+/, "");
  const pathParts = relativePath.split("/");
  if (!pathParts[0] || pathParts[0].toLowerCase() !== "images" || pathParts.includes("..")) {
    return image;
  }

  const subject = String(bankPath || "")
    .replace(/\\/g, "/")
    .split("/")[0]
    .trim()
    .toLowerCase();
  if (!subject) return image;

  return `/questions/${encodeURIComponent(subject)}/${pathParts
    .map(encodeURIComponent)
    .join("/")}`;
};

const formatWorkingText = (working) => {
  if (working === undefined || working === null) return "";
  if (typeof working === "string") return working.trim();
  if (Array.isArray(working)) {
    return working.map((step) => formatAnswerText(step)).filter(Boolean).join("\n");
  }
  if (typeof working === "object") {
    return Object.entries(working)
      .map(([label, steps]) => {
        const body = Array.isArray(steps)
          ? steps.map((s) => formatAnswerText(s)).filter(Boolean).join("\n")
          : formatAnswerText(steps);
        if (!body) return "";
        const cleanLabel = String(label || "").trim();
        return cleanLabel ? `(${cleanLabel})\n${body}` : body;
      })
      .filter(Boolean)
      .join("\n\n");
  }
  return String(working).trim();
};

const formatFinalText = (finalValue) => {
  if (finalValue === undefined || finalValue === null) return "";
  if (typeof finalValue === "string") return finalValue.trim();
  if (Array.isArray(finalValue)) {
    return finalValue.map((item) => formatAnswerText(item)).filter(Boolean).join("\n");
  }
  if (typeof finalValue === "object") {
    return Object.entries(finalValue)
      .map(([label, val]) => {
        const formatted = formatAnswerText(val);
        if (!formatted) return "";
        const cleanLabel = String(label || "").trim();
        return cleanLabel ? `${cleanLabel}: ${formatted}` : formatted;
      })
      .filter(Boolean)
      .join("\n");
  }
  return String(finalValue).trim();
};

const formatAnswerText = (value) => {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value).trim();
  if (Array.isArray(value)) {
    return value.map((item) => formatAnswerText(item)).filter(Boolean).join("\n");
  }
  if (typeof value === "object") {
    if (Array.isArray(value.columns) && Array.isArray(value.rows)) {
      const title =
        typeof value.title === "string" && value.title.trim() ? value.title.trim() : "";
      const header = value.columns.join(" | ");
      const rows = value.rows
        .map((row) =>
          Array.isArray(row) ? row.join(" | ") : Object.values(row || {}).join(" | "),
        )
        .join("\n");
      return [title, header, rows].filter(Boolean).join("\n");
    }
    if (Array.isArray(value.points)) {
      const partLabel =
        typeof value.part === "string" && value.part.trim()
          ? `(${value.part.trim()})`
          : "";
      const bulletLines = value.points
        .map((pt) => formatAnswerText(pt))
        .filter(Boolean)
        .map((pt) => `- ${pt}`);
      return [partLabel, ...bulletLines].filter(Boolean).join("\n");
    }
    const hasWorking = value.working !== undefined && value.working !== null;
    const hasFinal = value.final !== undefined && value.final !== null;
    if (hasWorking || hasFinal) {
      const sections = [];
      if (hasWorking) {
        const workingText = formatWorkingText(value.working);
        if (workingText) sections.push(`Working / Steps:\n${workingText}`);
      }
      if (hasFinal) {
        const finalText = formatFinalText(value.final);
        if (finalText) sections.push(`Final Answer:\n${finalText}`);
      }
      const extras = Object.entries(value)
        .filter(([key]) => key !== "working" && key !== "final")
        .map(([key, val]) => {
          const formatted = formatAnswerText(val);
          if (!formatted) return "";
          return key.trim() ? `${key}: ${formatted}` : formatted;
        })
        .filter(Boolean);
      if (extras.length > 0) sections.push(extras.join("\n"));
      return sections.join("\n\n");
    }
    return Object.entries(value)
      .map(([key, val]) => {
        const formatted = formatAnswerText(val);
        if (!formatted) return "";
        return key.trim() ? `${key}: ${formatted}` : formatted;
      })
      .filter(Boolean)
      .join("\n");
  }
  return String(value).trim();
};

const normalizeImageList = (raw, bankPath) => {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  return items
    .map((entry) => normalizeQuestionImage(entry, bankPath))
    .filter((entry) => typeof entry === "string" && entry.trim() !== "");
};

const normalizeQuestionItems = (questions = [], bankPath = "") => {
  const seen = new Set();

  const WRITTEN_TYPE_SET = new Set([
    "theory",
    "practical",
    "essay",
    "comprehension",
    "summary",
    "short-answer",
    "text",
  ]);

  const getDefaultQuestionType = (question) => {
    if (question.type || question.questionType) {
      return question.type || question.questionType;
    }
    if (question.options) {
      return "mcq";
    }
    if (question.apparatus || question.procedure) {
      return "practical";
    }
    if (Array.isArray(question.parts) && question.parts.length > 0) {
      return "theory";
    }
    if (question.answer || question.correctAnswer || question.sampleAnswer || question.solution) {
      return "text";
    }
    return "text";
  };

  const normalizeOptionsAndAnswer = (question) => {
    let options = question.options;
    const defaultType = getDefaultQuestionType(question);
    const explicitType = question.type || question.questionType;
    const hasOptionsArray = Array.isArray(options) && options.length > 0;
    const hasOptionsObject =
      options && !Array.isArray(options) && typeof options === "object" && Object.keys(options).length > 0;
    const hasOptions = hasOptionsArray || hasOptionsObject;

    const normalizedType = hasOptions
      ? explicitType &&
        !["comprehension", "summary", "standard"].includes(
          String(explicitType).trim().toLowerCase(),
        )
        ? explicitType
        : "mcq"
      : explicitType || defaultType;

    const typeLower = String(normalizedType || "").trim().toLowerCase();
    const isWrittenQuestion = !hasOptions && WRITTEN_TYPE_SET.has(typeLower);

    const rawAnswerObj =
      question.answer && typeof question.answer === "object" && !Array.isArray(question.answer)
        ? question.answer
        : null;
    const extractedWorking =
      formatWorkingText(question.working || question.steps || rawAnswerObj?.working);
    const extractedFinal =
      formatFinalText(question.finalAnswer || question.final_answer || rawAnswerObj?.final);

    const rawSampleCandidate =
      question.sampleAnswer ||
      question.sample_answer ||
      question.sample_answer_summary ||
      question.modelAnswer ||
      question.model_answer ||
      (Array.isArray(question.answer_points) && question.answer_points.length > 0
        ? question.answer_points
        : "") ||
      (isWrittenQuestion ? question.answer || question.solution : "") ||
      "";
    const sampleAnswer = formatAnswerText(rawSampleCandidate);
    const modelAnswer = formatAnswerText(question.modelAnswer || question.model_answer) || sampleAnswer;

    let correctAnswer = isWrittenQuestion
      ? undefined
      : (question.correctAnswer ?? question.correct_answer ?? question.answer);

    if (options && !Array.isArray(options) && typeof options === "object") {
      const optionList = Object.values(options);
      if (typeof correctAnswer === "string") {
        const answerKey = correctAnswer.trim().toUpperCase();
        if (options[answerKey] !== undefined) {
          correctAnswer = options[answerKey];
        }
      }
      options = optionList;
    }

    if (
      Array.isArray(options) &&
      typeof correctAnswer === "string" &&
      /^[A-Z]$/.test(correctAnswer.trim().toUpperCase())
    ) {
      const index = correctAnswer.trim().toUpperCase().charCodeAt(0) - 65;
      if (options[index] !== undefined) {
        correctAnswer = options[index];
      }
    }

    const resolvedText =
      question.text ||
      question.prompt ||
      question.question ||
      question.title ||
      question.topic ||
      "";

    return {
      ...question,
      type: normalizedType,
      questionType: normalizedType,
      options,
      ...(isWrittenQuestion
        ? {
            correctAnswer: undefined,
            answer: undefined,
            modelAnswer,
          }
        : {
            correctAnswer,
            answer: correctAnswer,
          }),
      sampleAnswer,
      ...(extractedWorking ? { working: extractedWorking } : {}),
      ...(extractedFinal ? { finalAnswer: extractedFinal } : {}),
      text: resolvedText,
      prompt: question.prompt || resolvedText,
    };
  };

  const normalizePartImages = (parts) => {
    if (!Array.isArray(parts)) return parts;
    return parts.map((part) => {
      if (!part || typeof part !== "object") return part;
      const partOut = { ...part };
      if (partOut.image) partOut.image = normalizeQuestionImage(partOut.image, bankPath);
      if (partOut.figure) {
        partOut.figure = normalizeQuestionImage(partOut.figure, bankPath);
        if (!partOut.image) partOut.image = partOut.figure;
      }
      if (partOut.question_images) {
        partOut.question_images = normalizeImageList(partOut.question_images, bankPath);
      }
      if (partOut.specimen_images) {
        partOut.specimen_images = normalizeImageList(partOut.specimen_images, bankPath);
      }
      if (partOut.answer_images) {
        partOut.answer_images = normalizeImageList(partOut.answer_images, bankPath);
      }
      if (partOut.answerImages) {
        partOut.answerImages = normalizeImageList(partOut.answerImages, bankPath);
      }
      if (partOut.solution_images) {
        partOut.solution_images = normalizeImageList(partOut.solution_images, bankPath);
      }
      if (partOut.answerText === undefined && partOut.answer !== undefined) {
        partOut.answerText = formatAnswerText(partOut.answer);
      }
      if (Array.isArray(partOut.sub)) {
        partOut.sub = normalizePartImages(partOut.sub);
      }
      if (Array.isArray(partOut.sub_questions)) {
        partOut.sub_questions = normalizePartImages(partOut.sub_questions);
      }
      return partOut;
    });
  };

  const normalizeQuestion = (question, index) => {
    const id = String(
      question.questionId || question.id || question._id || `${bankPath || "bank"}_${index}`,
    ).trim();
    const rawImage =
      question.image || question.figure || question.question_images || question.specimen_images;
    const rawAnswerImages = [
      ...normalizeImageList(question.answerImages, bankPath),
      ...normalizeImageList(question.answer_images, bankPath),
      ...normalizeImageList(question.solutionImages, bankPath),
      ...normalizeImageList(question.solution_images, bankPath),
    ];
    const uniqueAnswerImages = [...new Set(rawAnswerImages)];
    const formattedSample = formatAnswerText(
      question.sampleAnswer ||
        question.sample_answer ||
        question.sample_answer_summary ||
        question.modelAnswer ||
        question.model_answer ||
        (Array.isArray(question.answer_points) && question.answer_points.length > 0
          ? question.answer_points
          : "") ||
        question.answer ||
        question.solution ||
        "",
    );
    let normalizedPassage = question.passage;
    let passageTitle = question.passageTitle || "";
    if (
      normalizedPassage &&
      typeof normalizedPassage === "object" &&
      !Array.isArray(normalizedPassage)
    ) {
      if (!passageTitle && typeof normalizedPassage.title === "string") {
        passageTitle = normalizedPassage.title.trim();
      }
      if (Array.isArray(normalizedPassage.paragraphs)) {
        normalizedPassage = normalizedPassage.paragraphs
          .map((p) => (typeof p === "string" ? p : p?.text || ""))
          .filter((p) => p !== "")
          .join("\n");
      } else if (typeof normalizedPassage.paragraphs === "string") {
        normalizedPassage = normalizedPassage.paragraphs;
      } else if (typeof normalizedPassage.text === "string") {
        normalizedPassage = normalizedPassage.text;
      } else {
        normalizedPassage = "";
      }
    }
    if (
      (normalizedPassage === undefined ||
        normalizedPassage === null ||
        (typeof normalizedPassage === "string" && !normalizedPassage.trim())) &&
      typeof question.context === "string" &&
      question.context.trim()
    ) {
      normalizedPassage = question.context.trim();
    }

    const normalized = {
      ...question,
      questionId: id,
      ...(normalizedPassage !== undefined ? { passage: normalizedPassage } : {}),
      ...(passageTitle ? { passageTitle } : {}),
      ...(rawImage
        ? { image: normalizeQuestionImage(rawImage, bankPath) }
        : {}),
      ...(uniqueAnswerImages.length > 0
        ? { answerImages: uniqueAnswerImages }
        : {}),
      ...(Array.isArray(question.parts)
        ? { parts: normalizePartImages(question.parts) }
        : {}),
      text:
        question.text ||
        question.prompt ||
        question.question ||
        question.title ||
        question.topic ||
        "",
      sampleAnswer: formattedSample,
    };
    return normalizeOptionsAndAnswer(normalized);
  };

  const normalizeGroup = (group, index) => {
    const groupId = String(group.questionId || group.id || group._id || `${bankPath || "bank_group"}_${index}`).trim();
    const questionType = group.questionType || group.type || "comprehension";
    const normalized = {
      ...group,
      questionId: groupId,
      type: questionType,
      questionType,
      text: group.text || group.title || group.section_title || "",
    };

    if (Array.isArray(group.questions)) {
      normalized.questions = group.questions.map((child, childIndex) => normalizeQuestion(child, `${index}.${childIndex}`));
    }

    if (group.summary && Array.isArray(group.summary.questions)) {
      normalized.questions = group.summary.questions.map((child, childIndex) => normalizeQuestion(child, `${index}.${childIndex}`));
      normalized.questionType = group.summary.questionType || "summary";
      normalized.type = group.summary.type || normalized.type;
      normalized.instruction = group.summary.instruction || normalized.instruction;
      normalized.section_title = group.summary.section_title || normalized.section_title;
    }

    return normalized;
  };

  return questions
    .map((question, index) => {
      if (
        question && typeof question === "object" &&
        (Array.isArray(question.passage) || typeof question.passage === "string") &&
        (Array.isArray(question.questions) || (question.summary && Array.isArray(question.summary.questions)))
      ) {
        return normalizeGroup(question, index);
      }
      return normalizeQuestion(question, index);
    })
    .filter((question) => {
      const key = String(question.questionId || question.id || question.text || question.question || "").trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

const filterQuestions = (questions = [], filters = {}) => {
  if (!Array.isArray(questions)) return [];
  return questions.filter((question) => {
    if (filters.year && Number(question.year) !== Number(filters.year)) return false;
    if (filters.topic && question.topic && !String(question.topic).toLowerCase().includes(String(filters.topic).toLowerCase())) return false;
    if (filters.difficulty && question.difficulty && String(question.difficulty).toLowerCase() !== String(filters.difficulty).toLowerCase()) return false;
    return true;
  });
};

const removeQuestionAnswers = (questions = []) => {
  const sanitizePart = (part) => {
    if (!part || typeof part !== "object") return part;
    const plainPart = typeof part.toObject === "function" ? part.toObject() : part;
    const {
      answer: _answer,
      answerText: _answerText,
      answer_text: _answer_text,
      answerImages: _answerImages,
      answer_images: _answer_images,
      solution: _solution,
      solutionImages: _solutionImages,
      solution_images: _solution_images,
      working: _working,
      steps: _steps,
      finalAnswer: _finalAnswer,
      final_answer: _final_answer,
      explanation: _explanation,
      note: _note,
      markingScheme: _markingScheme,
      marking_scheme: _marking_scheme,
      rubric: _rubric,
      ...safePart
    } = plainPart;

    if (Array.isArray(plainPart.sub)) {
      safePart.sub = plainPart.sub.map((subItem) => sanitizePart(subItem));
    }
    if (Array.isArray(plainPart.sub_questions)) {
      safePart.sub_questions = plainPart.sub_questions.map((subItem) =>
        sanitizePart(subItem),
      );
    }

    return safePart;
  };

  const sanitize = (question) => {
    if (!question || typeof question !== "object") return question;
    const plain =
      typeof question.toObject === "function" ? question.toObject() : question;
    const {
      correctAnswer: _correctAnswer,
      correct_answer: _correct_answer,
      correctOption: _correctOption,
      expectedAnswer: _expectedAnswer,
      answer: _answer,
      answerKey: _answerKey,
      answer_key: _answer_key,
      answer_points: _answer_points,
      answerPoints: _answerPoints,
      book_answer: _book_answer,
      bookAnswer: _bookAnswer,
      source_answer: _source_answer,
      sourceAnswer: _sourceAnswer,
      note: _note,
      answerImages: _answerImages,
      answer_images: _answer_images,
      sampleAnswer: _sampleAnswer,
      sample_answer: _sample_answer,
      sample_answer_summary: _sample_answer_summary,
      modelAnswer: _modelAnswer,
      model_answer: _model_answer,
      referenceAnswer: _referenceAnswer,
      reference_answer: _reference_answer,
      explanation: _explanation,
      solution: _solution,
      solutionImages: _solutionImages,
      solution_images: _solution_images,
      working: _working,
      steps: _steps,
      finalAnswer: _finalAnswer,
      final_answer: _final_answer,
      rationale: _rationale,
      markingScheme: _markingScheme,
      marking_scheme: _marking_scheme,
      markingGuide: _markingGuide,
      marking_guide: _marking_guide,
      rubric: _rubric,
      gradingCriteria: _gradingCriteria,
      grading_criteria: _grading_criteria,
      gradingRubric: _gradingRubric,
      grading_rubric: _grading_rubric,
      ...safeFields
    } = plain;

    if (Array.isArray(plain.parts)) {
      safeFields.parts = plain.parts.map((part) => sanitizePart(part));
    }

    if (Array.isArray(plain.questions)) {
      safeFields.questions = plain.questions.map((subQuestion) =>
        sanitize(subQuestion),
      );
    }

    if (plain.summary && Array.isArray(plain.summary.questions)) {
      safeFields.summary = {
        ...plain.summary,
        questions: plain.summary.questions.map((subQuestion) =>
          sanitize(subQuestion),
        ),
      };
    }

    return safeFields;
  };

  return Array.isArray(questions) ? questions.map((question) => sanitize(question)) : [];
};

const loadQuestionsForSection = async (subject, partType, section = {}, questionCount, filters = {}, excludeIds = new Set()) => {
  const normalizedSubject = normalizeSubjectKey(subject) || String(subject || "").trim().toLowerCase();
  const examType = String(partType || "objective").trim().toLowerCase();
  const fileList = resolveSectionFiles(section, "questions.json");
  let rawQuestions = await loadQuestionsFromFiles(normalizedSubject, examType, fileList);
  let normalized = normalizeQuestionItems(rawQuestions, `${normalizedSubject}/${examType}`);

  if (!normalized.length && section.bankPath) {
    const bankQuestions = await loadQuestionsFromJsonBank(section.bankPath);
    normalized = normalizeQuestionItems(bankQuestions, section.bankPath);
  }

  const filtered = filterQuestions(normalized, filters).filter((question) => {
    if (!excludeIds || !(excludeIds instanceof Set)) return true;
    const questionId = String(question.questionId || question.id || question._id || question.text || question.question || "").trim();
    return questionId && !excludeIds.has(questionId);
  });

  if (!questionCount || Number(questionCount) <= 0) {
    console.warn(`Invalid or missing questionCount for subject=${normalizedSubject}, partType=${partType}, files=${JSON.stringify(fileList)}`);
    return [];
  }

  const selectCount = Math.min(Number(questionCount), filtered.length);
  const selected = pickRandom(filtered, selectCount);
  console.error(`[DEBUG] loadQuestionsForSection: subject=${normalizedSubject}, examType=${examType}, files=${JSON.stringify(fileList)}, raw=${rawQuestions.length}, filtered=${filtered.length}, requested=${questionCount}, selected=${selected.length}`);
  if (filtered.length > Number(questionCount)) {
    console.error(`[DEBUG] loadQuestionsForSection: ${filtered.length - Number(questionCount)} extra questions were available and the requested count was used.`);
  }
  if (excludeIds && excludeIds instanceof Set) {
    selected.forEach((question) => {
      const questionId = String(question.questionId || question.id || question._id || question.text || question.question || "").trim();
      if (questionId) excludeIds.add(questionId);
    });
  }

  return selected;
};

const generateExamFromSubject = async (subject) => {
  const normalized = String(subject || "").trim().toLowerCase();
  if (!normalized) return null;

  let subjectConfig = await getSubjectConfig(normalized);
  if (!subjectConfig) {
    subjectConfig = await inferSubjectConfig(normalized);
  }

  if (!subjectConfig) return null;

  return subjectConfig;
};

module.exports = {
  escapeRegExp,
  pickRandom,
  normalizeQuestionItems,
  filterQuestions,
  removeQuestionAnswers,
  loadQuestionsForSection,
  generateExamFromSubject,
};
