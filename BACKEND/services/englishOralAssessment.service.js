const fs = require("fs").promises;
const path = require("path");
const { normalizeQuestionItems } = require("./questionGenerator.service");
const { shuffleArray } = require("../utils/random");

const englishQuestionsDir = path.join(__dirname, "../questions/english");
const publicAudioDir = path.resolve(__dirname, "../public/audio");

const createQuestionError = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
};

const normalizeOralMode = (mode) => {
  const normalized = String(mode || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");
  if (["school", "oral school", "wassce", "oral wassce"].includes(normalized)) {
    return "school";
  }
  if (["private", "oral private", "wassce private"].includes(normalized)) {
    return "private";
  }
  return "";
};

const getRemoteAudioUrl = (audioUrl) => {
  try {
    const url = new URL(String(audioUrl || "").trim());
    if (
      url.protocol !== "https:" ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
};

const getAudioFile = (audioUrl) => {
  const rawUrl = String(audioUrl || "").trim();
  if (!rawUrl || getRemoteAudioUrl(rawUrl)) return null;
  const relativePath = rawUrl.startsWith("/audio/")
    ? rawUrl.slice("/audio/".length)
    : rawUrl.replace(/^\/+/, "");
  const audioPath = path.resolve(publicAudioDir, relativePath);
  if (!audioPath.startsWith(`${publicAudioDir}${path.sep}`)) return null;
  return audioPath;
};

const getQuestionsFromPaper = (paper, mode) => {
  const sections =
    mode === "school" ? paper.test_sections || [] : paper.sections || [];
  const rawQuestions = sections.flatMap((section, sectionIndex) => {
    const sectionInstruction =
      section.instruction || section.instructions || section.description || "";
    const sectionDescription = section.description || "";
    const sectionExample = section.example || null;

    return (section.questions || []).map((question, questionIndex) => {
      const questionId = `${paper.paper_id || mode}-${sectionIndex + 1}-${question.question_number || questionIndex + 1}`;
      const normalized = normalizeQuestionItems(
        [
          {
            ...question,
            questionId,
            question:
              question.prompt || question.question || question.context || "",
            text:
              question.prompt ||
              question.question ||
              question.context ||
              sectionInstruction ||
              section.section_name ||
              "Oral question",
            answer: question.correct_answer ?? question.answer,
            type: "oral",
            questionType: "oral",
          },
        ],
        `english/oral/${mode}/${paper.paper_id || "paper"}`,
      )[0];

      return {
        ...normalized,
        questionId,
        type: "oral",
        questionType: "oral",
        oralMode: mode,
        sectionName:
          section.section_name ||
          section.section_title ||
          `Section ${sectionIndex + 1}`,
        sectionDescription,
        sectionInstructions: sectionInstruction,
        sectionExample,
        instruction:
          question.instruction ||
          (questionIndex === 0 ? sectionInstruction : ""),
        questionNumber: question.question_number || questionIndex + 1,
      };
    });
  });

  return rawQuestions;
};

const loadEnglishOralQuestions = async (mode, configuredDurationMinutes) => {
  const normalizedMode = normalizeOralMode(mode);
  if (!normalizedMode) {
    throw createQuestionError(
      "Select Oral School or Oral Private before starting.",
    );
  }

  const fileName =
    normalizedMode === "school" ? "oralschool.json" : "oralprivate.json";
  const bankPath = path.join(
    englishQuestionsDir,
    "oral",
    `oral ${normalizedMode}`,
    fileName,
  );
  let papers;
  try {
    papers = JSON.parse(await fs.readFile(bankPath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      throw createQuestionError(
        `English Oral ${normalizedMode} question bank is missing.`,
      );
    }
    throw error;
  }

  if (!Array.isArray(papers) || !papers.length) {
    throw createQuestionError(
      `English Oral ${normalizedMode} question bank is empty.`,
    );
  }

  const eligiblePapers =
    normalizedMode === "school"
      ? papers.filter(
          (paper) =>
            getRemoteAudioUrl(paper.audio_url) || getAudioFile(paper.audio_url),
        )
      : papers;
  if (!eligiblePapers.length) {
    throw createQuestionError(
      "Oral School cannot start because its papers do not reference an audio file.",
    );
  }

  const paper = shuffleArray(eligiblePapers)[0];
  const questions = getQuestionsFromPaper(paper, normalizedMode);
  if (!questions.length) {
    throw createQuestionError(
      `English Oral ${normalizedMode} paper has no questions.`,
    );
  }

  if (normalizedMode === "private") {
    const durationMinutes = Number(configuredDurationMinutes);
    if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
      throw createQuestionError(
        "Configure a positive Oral Private duration before starting.",
      );
    }
    return {
      mode: normalizedMode,
      paperId: paper.paper_id || null,
      questions,
      audioUrl: null,
      audioDurationSeconds: null,
      durationSeconds: Math.ceil(durationMinutes * 60),
    };
  }

  const remoteAudioUrl = getRemoteAudioUrl(paper.audio_url);
  if (remoteAudioUrl) {
    const durationSeconds = Number(
      paper.audio_duration_seconds ?? paper.duration_seconds,
    );
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      throw createQuestionError(
        `Add audio_duration_seconds from the recording metadata for Oral School paper "${paper.paper_title || paper.paper_id}".`,
      );
    }
    return {
      mode: normalizedMode,
      paperId: paper.paper_id || null,
      questions,
      audioUrl: remoteAudioUrl,
      audioDurationSeconds: durationSeconds,
      durationSeconds: Math.ceil(durationSeconds),
    };
  }

  const audioPath = getAudioFile(paper.audio_url);
  let audioStats;
  try {
    audioStats = await fs.stat(audioPath);
  } catch {
    throw createQuestionError(
      `The audio file for Oral School paper "${paper.paper_title || paper.paper_id}" is missing.`,
    );
  }
  if (!audioStats.isFile() || audioStats.size < 1024) {
    throw createQuestionError(
      `The audio file for Oral School paper "${paper.paper_title || paper.paper_id}" is not a valid recording.`,
    );
  }

  const { parseFile } = await import("music-metadata");
  let audioMetadata;
  try {
    audioMetadata = await parseFile(audioPath);
  } catch {
    throw createQuestionError(
      `The audio file for Oral School paper "${paper.paper_title || paper.paper_id}" could not be decoded.`,
    );
  }
  const durationSeconds = Number(audioMetadata.format.duration);
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw createQuestionError(
      `The audio file for Oral School paper "${paper.paper_title || paper.paper_id}" has no valid duration.`,
    );
  }

  const relativeAudioPath = path
    .relative(publicAudioDir, audioPath)
    .split(path.sep)
    .join("/");
  return {
    mode: normalizedMode,
    paperId: paper.paper_id || null,
    questions,
    audioUrl: `/audio/${relativeAudioPath}`,
    audioDurationSeconds: durationSeconds,
    durationSeconds: Math.ceil(durationSeconds),
  };
};

module.exports = {
  loadEnglishOralQuestions,
  normalizeOralMode,
  getRemoteAudioUrl,
};
