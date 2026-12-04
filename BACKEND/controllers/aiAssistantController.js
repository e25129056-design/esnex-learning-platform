const { chat } = require("../services/aiProvider");
const { getModel } = require("../config/adapter");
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

exports.test = async (req, res) => {
  const allEnv = {};
  Object.keys(process.env).forEach((key) => {
    if (
      key.includes("GEMINI") ||
      key.includes("GOOGLE") ||
      key.includes("AI_")
    ) {
      const val = process.env[key];
      allEnv[key] = {
        exists: !!val,
        prefix: val ? val.slice(0, 7) : null,
        length: val ? val.length : 0,
        isPlaceholder: val
          ? val.toLowerCase().includes("your") ||
            val.toLowerCase().includes("my_") ||
            val.toLowerCase().includes("placeholder")
          : false,
      };
    }
  });

  let apiTest = { status: "pending" };
  try {
    const result = await chat({
      messages: [{ role: "user", content: "hi" }],
      systemInstruction: "Respond with 'Test Success'",
      maxTokens: 200,
    });
    apiTest = {
      status: "success",
      provider: result.provider,
      content: result.content,
    };
  } catch (err) {
    apiTest = { status: "error", message: err.message };
  }

  res.json({
    status: "ok",
    message: "AI Assistant operational status",
    env: allEnv,
    apiTest,
  });
};

exports.chat = async (req, res) => {
  try {
    const { messages: rawMessages, context = {} } = req.body;
    const studentId = req.user?.id || req.user?._id || "unknown";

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
          .select("text type options correctAnswer topic");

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

    // 1.5 Fetch recent performance summary for personalized learning
    try {
      const AssessmentAttempt = getAssessmentAttemptModel();
      const recentAttempts = await AssessmentAttempt.find({ studentId })
        .sort({ createdAt: -1 })
        .limit(5)
        .select(
          "assessmentType obtainedMarks totalMarks percentage passed assessmentId",
        );

      if (recentAttempts.length > 0) {
        platformContext += `\nRECENT PERFORMANCE SUMMARY (Last 5 attempts):
`;
        recentAttempts.forEach((att, i) => {
          platformContext += `- ${att.assessmentType}: ${att.obtainedMarks}/${att.totalMarks} (${att.percentage}%) - ${att.passed ? "PASSED" : "FAILED"}\n`;
        });
      }
    } catch (err) {
      console.error("Context fetch error (Performance Summary):", err.message);
    }

    // 2. Fetch specific context if provided
    if (context.courseId) {
      try {
        const Course = getCourseModel();
        const course = await Course.findById(context.courseId);
        if (course) {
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
            platformContext += `Current Section: ${section.title}
Section Objectives: ${section.objectives?.join(", ") || "N/A"}
`;
            if (
              context.lessonIndex !== undefined &&
              section.lessons &&
              section.lessons[context.lessonIndex]
            ) {
              const lesson = section.lessons[context.lessonIndex];
              platformContext += `Current Slide: ${lesson.title}
Slide Description: ${lesson.description || "N/A"}
Slide Notes: ${lesson.notes || "N/A"}
`;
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
        const Quiz = getQuizModel();

        // Try AssessmentAttempt first (New system)
        let attempt = await AssessmentAttempt.findOne({
          _id: context.attemptId,
          studentId: studentId,
        });

        if (attempt) {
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
              // Include details for a few incorrect questions to allow explanation
              platformContext += `\nSPECIFIC INCORRECT QUESTIONS:
`;
              incorrectAnswers.slice(0, 5).forEach((ans, i) => {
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
        } else {
          // Try Attempt (Topic Quizzes)
          const quizAttempt = await Attempt.findOne({
            _id: context.attemptId,
            student: studentId,
          }).populate("quiz");

          if (quizAttempt) {
            platformContext += `\nQUIZ RESULT CONTEXT:
Quiz Title: ${quizAttempt.quiz?.title || "Topic Quiz"}
Score: ${quizAttempt.score} / ${quizAttempt.total}
Percentage: ${Math.round((quizAttempt.score / quizAttempt.total) * 100)}%
Status: ${quizAttempt.status}
Selected Part: ${quizAttempt.selectedPart}
`;

            if (quizAttempt.quiz && quizAttempt.quiz.questions) {
              platformContext += `\nQUIZ DETAILS:
Total Questions in Bank: ${quizAttempt.quiz.questions.length}
`;
              // Add some basic info about mistakes if possible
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
    log(`FATAL ERROR: ${error.message}\n${error.stack}`);

    // Provide more descriptive error for debugging in the console
    console.error("[AI-CONTROLLER-FATAL]", error);

    const errorStr = String(error.message || "").toLowerCase();
    if (
      errorStr.includes("no ai provider available") ||
      errorStr.includes("no ai provider configured")
    ) {
      return res.status(503).json({
        message:
          "AI Assistant is not configured. Add GEMINI_API_KEY or OPENAI_API_KEY to BACKEND/.env, then restart the backend.",
        code: "AI_PROVIDER_NOT_CONFIGURED",
      });
    }

    let errorMessage =
      "The AI Assistant is currently unavailable. Please try again later.";
    let errorCode = error.status || error.code || 500;

    if (
      errorStr.includes("key") ||
      errorStr.includes("auth") ||
      errorStr.includes("invalid_argument") ||
      errorStr.includes("400") ||
      errorStr.includes("403")
    ) {
      errorMessage = `AI configuration error (Key Issue). ${errorStr.includes("403") ? "Access Forbidden." : "Check API provider credentials."}`;
    } else if (
      errorStr.includes("503") ||
      errorStr.includes("overloaded") ||
      errorStr.includes("demand")
    ) {
      errorMessage =
        "The AI model is currently overloaded. Please wait a moment and try again.";
    }

    res.status(errorCode >= 400 && errorCode < 600 ? errorCode : 500).json({
      message: errorMessage,
      details: error.message,
      code: errorCode,
    });
  }
};
