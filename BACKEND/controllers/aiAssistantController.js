const { chat, formatUserFriendlyAiError } = require("../services/aiProvider");
const { getModel } = require("../config/adapter");
const { verifyPaidCourseEnrollmentForUser } = require("../middleware/accessMiddleware");
const mongoose = require("mongoose");

const getCourseModel = () => getModel("Course");
const getAssessmentAttemptModel = () => getModel("AssessmentAttempt");
const getAttemptModel = () => getModel("Attempt");
const getQuizModel = () => getModel("Quiz");
const getEnrollmentModel = () => getModel("Enrollment");
const getQuestionModel = () => getModel("Question");

/**
 * AI Assistant Chat Controller
 * Handles requests from the AI Learning Assistant, injecting context from the ESNex Learning platform.
 */
const log = (msg) => {
  const line = `${new Date().toISOString()} [AI-CHAT-DEBUG] ${msg}\n`;
  try {
    const fs = require("fs");
    const path = require("path");
    const logFile = path.join(__dirname, "..", "ai-chat-debug.log");
    const reqLogFile = path.join(__dirname, "..", "request-debug.log");
    fs.appendFileSync(logFile, line);
    fs.appendFileSync(reqLogFile, line);
  } catch (e) {
    console.error("Logging failed:", e.message);
  }
  console.log(line.trim());
};

const redactSecrets = (text) =>
  String(text || "")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED_KEY]")
    .replace(/gsk_[0-9A-Za-z_-]{10,}/g, "[REDACTED_KEY]")
    .replace(/sk-[0-9A-Za-z_-]{10,}/g, "[REDACTED_KEY]");

exports.test = async (req, res) => {
  const aiProvider = require("../services/aiProvider");
  const activeProvider = aiProvider.getActiveProvider();
  const geminiConfigured = Boolean(aiProvider.resolveGeminiApiKey());
  const groqConfigured = Boolean(aiProvider.resolveGroqApiKey());
  const configured =
    activeProvider === "gemini"
      ? geminiConfigured
      : activeProvider === "groq"
        ? groqConfigured
        : Boolean(activeProvider);
  const resolvedModel = aiProvider.getEffectiveModel();
  const fallbackModel =
    activeProvider === "gemini"
      ? aiProvider.FALLBACK_GEMINI_MODEL
      : activeProvider === "groq"
        ? aiProvider.FALLBACK_GROQ_MODEL
        : null;
  const fallbackConfigured = Boolean(
    fallbackModel && fallbackModel !== resolvedModel,
  );

  const payload = {
    status: "ok",
    message: "AI Assistant operational status",
    configured,
    geminiConfigured,
    activeProvider: activeProvider || null,
    resolvedModel,
    fallbackConfigured,
    fallbackModel: fallbackConfigured ? fallbackModel : null,
    timeoutsMs: {
      chat: aiProvider.getGeminiTimeoutMs("chat"),
      marking: aiProvider.getGeminiTimeoutMs("marking"),
      probe: aiProvider.getGeminiTimeoutMs("probe"),
    },
  };

  if (
    activeProvider === "gemini" &&
    (String(req.query?.probe || "") === "1" ||
      String(req.query?.probe || "").toLowerCase() === "true")
  ) {
    payload.probe = await aiProvider.probeGeminiConnectivity({
      timeoutMs: aiProvider.getGeminiTimeoutMs("probe"),
      model: resolvedModel,
    });
  }

  res.json(payload);
};

exports.chat = async (req, res) => {
  try {
    const { messages: rawMessages, context = {} } = req.body;
    const studentId = String(req.user?.id || req.user?._id || "");
    const userRole = String(req.user?.roleString || req.user?.role || "").toLowerCase();

    // Fetch full user for name and details
    const User = getModel("User");
    const userDoc = await User.findById(studentId);
    const userName = userDoc?.name || req.user?.name || "Student";

    // Limit messages to avoid context window / payload issues
    const messages = (rawMessages || []).slice(-15);

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      log(`ERROR: Missing messages`);
      return res.status(400).json({ message: "Messages array is required" });
    }

    // 1. Build platform context string
    let platformContext = `You are the ESNex Learning AI Learning Assistant, an intelligent, professional, and encouraging tutor. 
Your goal is to help students with their studies, WASSCE/WAEC preparation, and understanding their performance on the ESNex Learning platform.

GENERAL PLATFORM INFO:
ESNex Learning is a professional learning platform focused on ICT, Science, Commerce, Arts, and Language. 
It provides CBT (Computer Based Testing) assessments and comprehensive courses.

STUDENT INFO:
Name: ${userName}
Role: Student
`;

    // 1.6 Fetch certificates for context
    try {
      const Certificate = getModel("Certificate");
      const myCertificates = await Certificate.find({
        student: studentId,
      }).select("certificateId courseName issuedDate status");

      if (myCertificates.length > 0) {
        platformContext += `\nSTUDENT CERTIFICATES (Verified Credentials):
`;
        myCertificates.forEach((cert) => {
          platformContext += `- ${cert.courseName}: ID ${cert.certificateId} (Issued: ${cert.issuedDate.toLocaleDateString()}, Status: ${cert.status})\n`;
        });
      }
    } catch (err) {
      console.error("Context fetch error (Certificates):", err.message);
    }

    // 1.7 Subject context if mentioned for practice questions
    const lastMessage =
      messages[messages.length - 1]?.content?.toLowerCase() || "";
    const subjects = [
      "physics",
      "chemistry",
      "biology",
      "ict",
      "mathematics",
      "english",
      "commerce",
      "government",
      "economics",
      "history",
      "geography",
    ];
    const detectedSubject = subjects.find((s) => lastMessage.includes(s));

    if (
      detectedSubject &&
      (lastMessage.includes("question") ||
        lastMessage.includes("test me") ||
        lastMessage.includes("practice"))
    ) {
      try {
        const Question = getQuestionModel();
        const samples = await Question.find({
          subject: { $regex: new RegExp(detectedSubject, "i") },
          visibility: true,
        })
          .limit(5)
          .select("text type options topic");

        if (samples.length > 0) {
          platformContext += `\nAPPROVED QUESTION BANK SAMPLES FOR ${detectedSubject.toUpperCase()}:
${samples.map((q, i) => `${i + 1}. ${q.text} [Type: ${q.type}, Topic: ${q.topic}]`).join("\n")}
(Use these as a base if the student asks for practice questions. Don't reveal answers immediately.)
`;
        }
      } catch (err) {
        console.error("Context fetch error (Questions):", err.message);
      }
    }

    // 1.5 Fetch recent performance summary for personalized learning (submitted/marked only)
    try {
      const AssessmentAttempt = getAssessmentAttemptModel();
      const recentAttempts = await AssessmentAttempt.find({
        studentId,
        status: { $in: ["submitted", "marked", "completed"] },
      })
        .sort({ createdAt: -1 })
        .limit(5)
        .select(
          "assessmentType obtainedMarks totalMarks percentage passed assessmentId",
        );

      if (recentAttempts.length > 0) {
        platformContext += `\nRECENT PERFORMANCE SUMMARY (Last 5 completed attempts):
`;
        recentAttempts.forEach((att) => {
          platformContext += `- ${att.assessmentType}: ${att.obtainedMarks}/${att.totalMarks} (${att.percentage}%) - ${att.passed ? "PASSED" : "FAILED"}\n`;
        });
      }
    } catch (err) {
      console.error("Context fetch error (Performance Summary):", err.message);
    }

    // 2. Fetch specific context if provided (authorized & paywall-enforced)
    if (context.courseId) {
      try {
        const Course = getCourseModel();
        const course = await Course.findById(context.courseId);
        if (course) {
          const isAdminOrOwner =
            ["admin", "super-admin"].includes(userRole) ||
            (userRole === "lecturer" &&
              String(course.instructor?.userId || "") === studentId);
          const enrollmentCheck = isAdminOrOwner
            ? { allowed: true }
            : await verifyPaidCourseEnrollmentForUser({
                userId: studentId,
                courseId: context.courseId,
                course,
              });

          platformContext += `\nCURRENT COURSE CONTEXT:
Title: ${course.title}
Category: ${course.category}
Description: ${course.description}
`;
          if (
            context.sectionIndex !== undefined &&
            course.sections &&
            course.sections[context.sectionIndex]
          ) {
            const section = course.sections[context.sectionIndex];
            const lesson =
              context.lessonIndex !== undefined &&
              section.lessons &&
              section.lessons[context.lessonIndex]
                ? section.lessons[context.lessonIndex]
                : null;
            const isFreePreview = Boolean(section.isFree || lesson?.isFreePreview);

            if (enrollmentCheck.allowed || isFreePreview) {
              platformContext += `Current Section: ${section.title}
Section Objectives: ${section.objectives?.join(", ") || "N/A"}
`;
              if (lesson) {
                platformContext += `Current Slide: ${lesson.title}
Slide Description: ${lesson.description || "N/A"}
Slide Notes: ${lesson.notes || "N/A"}
`;
              }
            } else {
              platformContext += `Current Section Access: Locked (Student has not completed paid enrollment for this course; do not disclose full paid lesson notes.)\n`;
            }
          }
        }
      } catch (err) {
        console.error("Context fetch error (Course):", err.message);
      }
    }

    if (context.attemptId) {
      try {
        const AssessmentAttempt = getAssessmentAttemptModel();
        const Attempt = getAttemptModel();

        // Enforce strict attempt ownership
        const attempt = await AssessmentAttempt.findOne({
          _id: context.attemptId,
          studentId: studentId,
        });

        if (attempt) {
          const isCompletedAttempt = ["submitted", "marked", "completed"].includes(
            String(attempt.status || "").toLowerCase(),
          );

          if (!isCompletedAttempt) {
            platformContext += `\nASSESSMENT CONTEXT:
Assessment Type: ${attempt.assessmentType}
Status: ${attempt.status || "in-progress"}
SECURITY INSTRUCTION: This assessment is still IN PROGRESS. Do NOT reveal answers, solutions, correctness, or scores for this attempt. Only provide general study concepts or exam-taking tips.
`;
          } else {
            platformContext += `\nASSESSMENT RESULT CONTEXT:
Assessment Type: ${attempt.assessmentType}
Score: ${attempt.obtainedMarks} / ${attempt.totalMarks}
Percentage: ${attempt.percentage}%
Status: ${attempt.status}
Passed: ${attempt.passed ? "Yes" : "No"}
Grade: ${attempt.grade || "N/A"}
`;

            if (attempt.questions && attempt.questions.length > 0) {
              platformContext += `\nATTEMPT DETAILS (Summary):
Total Questions: ${attempt.questions.length}
Answered: ${attempt.answers?.length || 0}
`;
              const incorrectAnswers =
                attempt.answers?.filter((a) => !a.isCorrect) || [];
              if (incorrectAnswers.length > 0) {
                platformContext += `Weak areas (Incorrect questions): ${incorrectAnswers.length}\n`;
                platformContext += `\nSPECIFIC INCORRECT QUESTIONS:
`;
                incorrectAnswers.slice(0, 5).forEach((ans) => {
                  const q =
                    attempt.questions.find(
                      (q) => q.questionId === ans.questionId,
                    ) || {};
                  platformContext += `Question ${ans.questionIndex + 1}: ${ans.questionText || q.text || q.question}
Student Answer: ${ans.studentAnswer}
Correct Answer: ${ans.correctAnswer || q.correctAnswer || q.answer}
Feedback: ${ans.explanation || q.explanation || "N/A"}
`;
                });
              }
              if (attempt.aiReport) {
                platformContext += `\nNEURAL GRADING REPORT (AI FEEDBACK):
Feedback: ${attempt.aiReport.feedback || "N/A"}
Strengths: ${attempt.aiReport.strengths?.join(", ") || "N/A"}
Weaknesses: ${attempt.aiReport.weaknesses?.join(", ") || "N/A"}
Suggestions: ${attempt.aiReport.suggestions || "N/A"}
Category Scores: ${JSON.stringify(attempt.aiReport.categoryScores || {})}
`;
              }
            }
          }
        } else {
          // Topic Quiz Attempt: enforce student ownership and completion check
          const quizAttempt = await Attempt.findOne({
            _id: context.attemptId,
            student: studentId,
          }).populate("quiz");

          if (quizAttempt) {
            const isQuizCompleted = ["submitted", "marked", "completed"].includes(
              String(quizAttempt.status || "").toLowerCase(),
            );
            if (!isQuizCompleted) {
              platformContext += `\nQUIZ CONTEXT:
Quiz Title: ${quizAttempt.quiz?.title || "Topic Quiz"}
Status: ${quizAttempt.status || "in-progress"}
SECURITY INSTRUCTION: This quiz attempt is IN PROGRESS. Do NOT reveal answers or scores.
`;
            } else {
              platformContext += `\nQUIZ RESULT CONTEXT:
Quiz Title: ${quizAttempt.quiz?.title || "Topic Quiz"}
Score: ${quizAttempt.score} / ${quizAttempt.total}
Percentage: ${quizAttempt.total ? Math.round((quizAttempt.score / quizAttempt.total) * 100) : 0}%
Status: ${quizAttempt.status}
Selected Part: ${quizAttempt.selectedPart}
`;
              if (quizAttempt.quiz && quizAttempt.quiz.questions) {
                platformContext += `\nQUIZ DETAILS:
Total Questions in Bank: ${quizAttempt.quiz.questions.length}
`;
              }
            }
          }
        }
      } catch (err) {
        console.error("Context fetch error (Attempt):", err.message);
      }
    }

    // 3. Add system instructions for tutoring style
    const systemInstruction = `${platformContext}

INSTRUCTIONS FOR YOUR RESPONSE:
1. Be helpful, concise, and academically rigorous.
2. If a student asks "Why did I get this score?", explain based on the provided ASSESSMENT RESULT CONTEXT.
3. If they ask about a specific lesson, use the COURSE CONTEXT.
4. For WASSCE preparation, provide study tips, explain complex concepts simply, and use examples relevant to the West African context.
5. If they ask for practice questions and you have the context, generate 3-5 high-quality questions based on the topic.
6. Don't reveal answers immediately if they are being tested; give hints first.
7. Be encouraging but honest about areas of improvement.
8. NEVER invent data (scores, names, etc.) that is not in the context.
9. Support Markdown for formatting (bold, lists, etc.).
`;

    const result = await chat({
      messages,
      systemInstruction,
      maxTokens: 1000,
    });

    res.json({
      content: result.content,
      provider: result.provider,
    });
  } catch (error) {
    const errCode = String(error?.code || "").toUpperCase();
    const rawStatus = Number(error?.status || error?.response?.status || 0);
    const upstreamStatus = Number(error?.upstreamStatus || 0);
    const safeDiagMessage = redactSecrets(error?.message || "Unknown AI error");
    const safeUpstreamMessage = redactSecrets(
      error?.upstreamMessage || error?.message || "",
    );
    const safeStack = redactSecrets(error?.stack || "");

    log(
      `FATAL ERROR [provider=${error?.provider || "unknown"} code=${errCode || "UNKNOWN"} status=${rawStatus || 0} upstreamStatus=${upstreamStatus || 0}]: ${safeUpstreamMessage || safeDiagMessage}\n${safeStack}`,
    );

    // Keep detailed diagnostics strictly in protected server logs (redacted of secrets).
    console.error("[AI-CONTROLLER-FATAL]", {
      provider: error?.provider || "unknown",
      code: errCode || "UNKNOWN",
      status: rawStatus || 0,
      upstreamStatus: upstreamStatus || 0,
      apiStatus: error?.apiStatus || null,
      model: error?.model || null,
      message: safeUpstreamMessage || safeDiagMessage,
    });

    const errorMessage = formatUserFriendlyAiError(error);

    if (
      errCode === "AI_PROVIDER_NOT_CONFIGURED" ||
      errCode === "GEMINI_FREE_TIER_UNAVAILABLE" ||
      errCode === "BILLING_OR_QUOTA_ERROR" ||
      errCode === "PERMISSION_DENIED" ||
      errCode === "INVALID_API_KEY" ||
      errCode === "NETWORK_ERROR"
    ) {
      return res.status(503).json({
        message: errorMessage,
        code: errCode,
      });
    }

    if (rawStatus === 429 || errCode === "RATE_LIMIT") {
      return res.status(429).json({
        message: errorMessage,
        code: "RATE_LIMIT",
        retryAfter: error?.retryAfter || null,
      });
    }

    const httpStatus = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 503;

    res.status(httpStatus).json({
      message: errorMessage,
      code: errCode || httpStatus,
    });
  }
};
