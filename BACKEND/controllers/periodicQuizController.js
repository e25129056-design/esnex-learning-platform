const crypto = require("crypto");
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const { getModel } = require("../config/adapter");
const { verifyPaidCourseEnrollmentForUser } = require("../middleware/accessMiddleware");

const getPeriodicQuizModel = () => getModel("PeriodicQuiz");
const getAssessmentAttemptModel = () => getModel("AssessmentAttempt");
const getCourseModel = () => getModel("Course");

const getNormalizedUserId = (reqUser) => String(reqUser?.id || reqUser?._id || "");
const isAdminUser = (reqUser) => ["admin", "super-admin"].includes(String(reqUser?.roleString || reqUser?.role || "").toLowerCase());
const isValidAttemptId = (id) => {
  if (!id) return false;
  const isMongo = connectDB.isMongoConnected?.() || (mongoose.connection && mongoose.connection.readyState > 0);
  if (!isMongo) return true;
  return mongoose.Types.ObjectId.isValid(id);
};
const getAttemptDeadline = (attempt) => {
  if (!attempt) return null;
  if (attempt.deadlineAt) {
    const d = new Date(attempt.deadlineAt);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const startedAt = new Date(attempt.startedAt || attempt.createdAt || 0);
  const durationMs = Number(attempt.duration || 0) * 60 * 1000;
  if (Number.isNaN(startedAt.getTime()) || durationMs <= 0) return null;
  return new Date(startedAt.getTime() + durationMs);
};
const isAttemptExpired = (attempt, now = new Date()) => {
  const deadline = getAttemptDeadline(attempt);
  return Boolean(deadline && now.getTime() > deadline.getTime());
};
const safeServerError = (err) => (process.env.NODE_ENV === "production" ? "Internal server error" : err?.message || "Internal server error");

const checkCourseEnrollmentOrAdmin = async ({ reqUser, courseId }) => {
  if (isAdminUser(reqUser)) return { allowed: true };
  const userId = getNormalizedUserId(reqUser);
  if (!userId || !courseId) return { allowed: false, status: 401, error: "Unauthorized" };
  const course = await getCourseModel().findById(courseId);
  if (!course) return { allowed: false, status: 404, error: "Course not found" };
  if (
    String(reqUser?.roleString || reqUser?.role || "").toLowerCase() === "lecturer" &&
    course.instructor?.userId &&
    String(course.instructor.userId) === userId
  ) {
    return { allowed: true };
  }
  const access = await verifyPaidCourseEnrollmentForUser({ userId, courseId, course });
  if (!access.allowed) {
    return { allowed: false, status: access.status || 403, error: access.message || "You are not enrolled in this course" };
  }
  return { allowed: true };
};

// ===== ADMIN ENDPOINTS =====

/**
 * Create a periodic quiz
 */
exports.createPeriodicQuiz = async (req, res) => {
  try {
    const { title, quizType, courseId, questions, schedule, totalMarks, ...rest } =
      req.body;

    if (!title || !quizType || !courseId || !questions || !schedule) {
      return res.status(400).json({
        error:
          "title, quizType, courseId, questions, and schedule are required",
      });
    }

    const PeriodicQuiz = getPeriodicQuizModel();
    const quiz = new PeriodicQuiz({
      title,
      quizType,
      courseId,
      questions,
      schedule,
      totalMarks,
      createdBy: getNormalizedUserId(req.user),
      ...rest,
    });

    await quiz.save();

    res.status(201).json({
      success: true,
      message: "Periodic quiz created successfully",
      quiz,
    });
  } catch (error) {
    console.error("Error creating periodic quiz:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Get all periodic quizzes (admin)
 */
exports.getAllPeriodicQuizzes = async (req, res) => {
  try {
    const PeriodicQuiz = getPeriodicQuizModel();
    const { courseId, quizType, page = 1, limit = 10 } = req.query;
    const filter = {};

    if (courseId) filter.courseId = courseId;
    if (quizType) filter.quizType = quizType;

    const skip = (page - 1) * limit;

    const quizzes = await PeriodicQuiz.find(filter)
      .skip(skip)
      .limit(limit)
      .populate("courseId", "name code")
      .populate("createdBy", "name email")
      .sort({ "schedule.startDate": -1 });

    const total = await PeriodicQuiz.countDocuments(filter);

    res.json({
      success: true,
      quizzes,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching periodic quizzes:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Get quiz by ID (admin)
 */
exports.getPeriodicQuizById = async (req, res) => {
  try {
    const PeriodicQuiz = getPeriodicQuizModel();
    const quiz = await PeriodicQuiz.findById(req.params.id)
      .populate("courseId", "name code")
      .populate("createdBy", "name email");

    if (!quiz) {
      return res.status(404).json({ error: "Quiz not found" });
    }

    res.json({
      success: true,
      quiz,
    });
  } catch (error) {
    console.error("Error fetching quiz:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Update periodic quiz
 */
exports.updatePeriodicQuiz = async (req, res) => {
  try {
    const PeriodicQuiz = getPeriodicQuizModel();
    const quiz = await PeriodicQuiz.findByIdAndUpdate(
      req.params.id,
      {
        ...req.body,
        updatedBy: getNormalizedUserId(req.user),
      },
      { new: true, runValidators: true }
    );

    if (!quiz) {
      return res.status(404).json({ error: "Quiz not found" });
    }

    res.json({
      success: true,
      message: "Quiz updated successfully",
      quiz,
    });
  } catch (error) {
    console.error("Error updating quiz:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Delete periodic quiz
 */
exports.deletePeriodicQuiz = async (req, res) => {
  try {
    const PeriodicQuiz = getPeriodicQuizModel();
    const AssessmentAttempt = getAssessmentAttemptModel();
    const quiz = await PeriodicQuiz.findByIdAndDelete(req.params.id);

    if (!quiz) {
      return res.status(404).json({ error: "Quiz not found" });
    }

    await AssessmentAttempt.deleteMany({
      assessmentId: req.params.id,
      assessmentType: "periodic",
    });

    res.json({
      success: true,
      message: "Quiz deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting quiz:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Get periodic quizzes for a course (admin)
 */
exports.getCoursePeriodicQuizzes = async (req, res) => {
  try {
    const PeriodicQuiz = getPeriodicQuizModel();
    const { courseId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    const skip = (page - 1) * limit;

    const quizzes = await PeriodicQuiz.find({ courseId })
      .skip(skip)
      .limit(limit)
      .sort({ "schedule.startDate": -1 });

    const total = await PeriodicQuiz.countDocuments({ courseId });

    res.json({
      success: true,
      quizzes,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching course quizzes:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

// ===== STUDENT ENDPOINTS =====

/**
 * Get periodic quizzes for a course (student)
 */
exports.getStudentCourseQuizzes = async (req, res) => {
  try {
    const PeriodicQuiz = getPeriodicQuizModel();
    const AssessmentAttempt = getAssessmentAttemptModel();
    const { courseId } = req.params;
    const userId = getNormalizedUserId(req.user);

    const access = await checkCourseEnrollmentOrAdmin({ reqUser: req.user, courseId });
    if (!access.allowed) {
      return res.status(access.status || 403).json({ error: access.error });
    }

    const now = new Date();

    const quizzes = await PeriodicQuiz.find({
      courseId,
      isActive: true,
      onlyEnrolledStudents: true,
    })
      .select(
        "title description quizType schedule totalMarks passingMarks duration settings"
      )
      .sort({ "schedule.startDate": -1 });

    const quizzesWithStatus = await Promise.all(
      quizzes.map(async (quiz) => {
        const { startDate, endDate } = quiz.schedule || {};

        let status = "upcoming";
        if (startDate && endDate && now >= new Date(startDate) && now <= new Date(endDate)) status = "active";
        else if (endDate && now > new Date(endDate)) status = "closed";

        const attempts = await AssessmentAttempt.find({
          assessmentId: quiz._id,
          studentId: userId,
          assessmentType: "periodic",
        }).select("obtainedMarks totalMarks percentage passed submittedAt");

        return {
          id: quiz._id,
          title: quiz.title,
          description: quiz.description,
          quizType: quiz.quizType,
          totalMarks: quiz.totalMarks,
          passingMarks: quiz.passingMarks,
          duration: quiz.duration,
          status,
          startDate,
          endDate,
          attempts,
          canAttempt:
            status === "active" &&
            (quiz.settings?.allowMultipleAttempts ||
              attempts.length < (quiz.settings?.maxAttempts || 1)),
        };
      })
    );

    res.json({
      success: true,
      quizzes: quizzesWithStatus,
    });
  } catch (error) {
    console.error("Error fetching student quizzes:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Get quiz details (student)
 */
exports.getPeriodicQuizDetails = async (req, res) => {
  try {
    const PeriodicQuiz = getPeriodicQuizModel();
    const AssessmentAttempt = getAssessmentAttemptModel();
    const { courseId, quizId } = req.params;
    const userId = getNormalizedUserId(req.user);

    const access = await checkCourseEnrollmentOrAdmin({ reqUser: req.user, courseId });
    if (!access.allowed) {
      return res.status(access.status || 403).json({ error: access.error });
    }

    const quiz = await PeriodicQuiz.findById(quizId);

    if (!quiz || String(quiz.courseId) !== String(courseId)) {
      return res.status(404).json({ error: "Quiz not found" });
    }

    const now = new Date();
    const { startDate, endDate } = quiz.schedule || {};

    let status = "upcoming";
    if (startDate && endDate && now >= new Date(startDate) && now <= new Date(endDate)) status = "active";
    else if (endDate && now > new Date(endDate)) status = "closed";

    const attempts = await AssessmentAttempt.find({
      assessmentId: quizId,
      studentId: userId,
      assessmentType: "periodic",
    }).select("obtainedMarks totalMarks percentage passed submittedAt attemptNumber");

    const quizDetails = {
      id: quiz._id,
      title: quiz.title,
      description: quiz.description,
      quizType: quiz.quizType,
      totalMarks: quiz.totalMarks,
      passingMarks: quiz.passingMarks,
      duration: quiz.duration,
      status,
      startDate,
      endDate,
      settings: quiz.settings,
      questionCount: quiz.questions?.length || 0,
      attempts,
      canAttempt:
        status === "active" &&
        (quiz.settings?.allowMultipleAttempts ||
          attempts.length < (quiz.settings?.maxAttempts || 1)),
    };

    res.json({
      success: true,
      quiz: quizDetails,
    });
  } catch (error) {
    console.error("Error fetching quiz details:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Start periodic quiz attempt
 */
exports.startPeriodicQuizAttempt = async (req, res) => {
  try {
    const PeriodicQuiz = getPeriodicQuizModel();
    const AssessmentAttempt = getAssessmentAttemptModel();
    const { courseId, quizId } = req.body;
    const userId = getNormalizedUserId(req.user);

    const quiz = await PeriodicQuiz.findById(quizId);
    if (!quiz || (courseId && String(quiz.courseId) !== String(courseId))) {
      return res.status(404).json({ error: "Quiz not found" });
    }

    const targetCourseId = courseId || quiz.courseId;
    const access = await checkCourseEnrollmentOrAdmin({ reqUser: req.user, courseId: targetCourseId });
    if (!access.allowed) {
      return res.status(access.status || 403).json({ error: access.error });
    }

    if (quiz.isActive === false) {
      return res.status(403).json({ error: "Quiz is not active" });
    }

    const now = new Date();
    const { startDate, endDate } = quiz.schedule || {};

    if ((startDate && now < new Date(startDate)) || (endDate && now > new Date(endDate))) {
      return res.status(403).json({
        error: "Quiz is not available at this time",
      });
    }

    const previousAttempts = await AssessmentAttempt.countDocuments({
      assessmentId: quizId,
      studentId: userId,
      assessmentType: "periodic",
      status: { $ne: "in-progress" },
    });

    if (
      !quiz.settings?.allowMultipleAttempts &&
      previousAttempts >= (quiz.settings?.maxAttempts || 1)
    ) {
      return res.status(403).json({
        error: `Maximum attempts (${quiz.settings?.maxAttempts || 1}) reached`,
      });
    }

    let questions = [...(quiz.questions || [])].map((q) =>
      q && typeof q.toObject === "function" ? q.toObject() : { ...q },
    );

    const { shuffleArray } = require("../utils/random");
    if (quiz.settings?.randomizeQuestions) {
      questions = shuffleArray(questions);
    }

    if (quiz.settings?.randomizeOptions) {
      questions.forEach((q) => {
        if (q.options && q.options.length > 0) {
          q.options = shuffleArray(q.options);
        }
      });
    }

    const startedAt = new Date();
    const durationMinutes = Number(quiz.duration) || 0;
    const deadlineAt = durationMinutes > 0
      ? new Date(startedAt.getTime() + durationMinutes * 60 * 1000)
      : null;

    const attemptPayload = {
      assessmentType: "periodic",
      assessmentId: quizId,
      assessmentTypeRef: "PeriodicQuiz",
      studentId: userId,
      courseId: targetCourseId,
      totalMarks: quiz.totalMarks,
      duration: quiz.duration,
      startedAt,
      deadlineAt,
      status: "in-progress",
      sessionToken: generateSessionToken(),
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
      attemptNumber: previousAttempts + 1,
      questions,
    };

    const attempt = typeof AssessmentAttempt.create === "function"
      ? await AssessmentAttempt.create(attemptPayload)
      : await new AssessmentAttempt(attemptPayload).save();

    const questionsForStudent = (attempt.questions || questions).map((q) => {
      const plain = q && typeof q.toObject === "function" ? q.toObject() : { ...q };
      delete plain.correctAnswer;
      delete plain.explanation;
      return plain;
    });

    res.json({
      success: true,
      message: "Quiz attempt started",
      attempt: {
        id: attempt._id,
        sessionToken: attempt.sessionToken,
        duration: quiz.duration,
        deadlineAt: attempt.deadlineAt || deadlineAt,
        totalMarks: quiz.totalMarks,
        questions: questionsForStudent,
      },
    });
  } catch (error) {
    console.error("Error starting quiz:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Submit answer to periodic quiz
 */
exports.submitPeriodicQuizAnswer = async (req, res) => {
  try {
    const AssessmentAttempt = getAssessmentAttemptModel();
    const userId = getNormalizedUserId(req.user);
    const attemptId = req.body.attemptId || req.params.attemptId;
    const { questionId, studentAnswer } = req.body;

    if (!isValidAttemptId(attemptId)) return res.status(400).json({ error: "Invalid attemptId" });
    const attempt = await AssessmentAttempt.findById(attemptId);
    if (!attempt) {
      return res.status(404).json({ error: "Attempt not found" });
    }

    if (String(attempt.studentId) !== userId) {
      return res.status(403).json({ error: "Forbidden: this attempt does not belong to you" });
    }

    if (attempt.status !== "in-progress") {
      return res.status(409).json({ error: "This quiz attempt is no longer in progress" });
    }

    if (isAttemptExpired(attempt)) {
      attempt.timeLeft = 0;
      await attempt.save();
      return res.status(410).json({ error: "Quiz time has expired" });
    }

    const question = (attempt.questions || []).find(
      (q) => String(q._id || q.questionId || q.id) === String(questionId)
    );
    if (!question) {
      return res.status(400).json({ error: "Question not found" });
    }

    const isCorrect =
      Array.isArray(question.correctAnswer)
        ? question.correctAnswer.map((x) => String(x).trim().toLowerCase()).includes(String(studentAnswer ?? "").trim().toLowerCase())
        : String(question.correctAnswer ?? "").trim().toLowerCase() === String(studentAnswer ?? "").trim().toLowerCase();

    const marks = isCorrect ? Number(question.marks) || 0 : 0;

    attempt.answers = attempt.answers || [];
    const existingAnswer = attempt.answers.find(
      (a) => String(a.questionId) === String(questionId)
    );

    if (existingAnswer) {
      existingAnswer.studentAnswer = studentAnswer;
      existingAnswer.isCorrect = isCorrect;
      existingAnswer.marks = marks;
      existingAnswer.answeredAt = new Date();
    } else {
      attempt.answers.push({
        questionId,
        questionText: question.text,
        questionType: question.type,
        studentAnswer,
        correctAnswer: question.correctAnswer,
        totalMarks: question.marks,
        isCorrect,
        marks,
        answeredAt: new Date(),
      });
    }

    attempt.lastAutoSave = new Date();
    await attempt.save();

    res.json({
      success: true,
      message: "Answer recorded",
    });
  } catch (error) {
    console.error("Error submitting answer:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Submit periodic quiz
 */
exports.submitPeriodicQuiz = async (req, res) => {
  try {
    const PeriodicQuiz = getPeriodicQuizModel();
    const AssessmentAttempt = getAssessmentAttemptModel();
    const userId = getNormalizedUserId(req.user);
    const attemptId = req.body.attemptId || req.params.attemptId;

    if (!isValidAttemptId(attemptId)) return res.status(400).json({ error: "Invalid attemptId" });
    const attempt = await AssessmentAttempt.findById(attemptId);
    if (!attempt) {
      return res.status(404).json({ error: "Attempt not found" });
    }

    if (String(attempt.studentId) !== userId && !isAdminUser(req.user)) {
      return res.status(403).json({ error: "Forbidden: this attempt does not belong to you" });
    }

    if (attempt.status !== "in-progress") {
      return res.status(409).json({ error: "This quiz attempt has already been submitted" });
    }

    const quiz = await PeriodicQuiz.findById(attempt.assessmentId);

    // Finalize using server-held latest saved answers (supports timeout auto-submit cleanly)
    attempt.submittedAt = new Date();
    attempt.timeLeft = 0;

    attempt.obtainedMarks = (attempt.answers || []).reduce(
      (sum, a) => sum + (Number(a.marks) || 0),
      0
    );
    attempt.percentage = attempt.totalMarks > 0
      ? Number(((attempt.obtainedMarks / attempt.totalMarks) * 100).toFixed(2))
      : 0;
    const passingMarks = quiz?.passingMarks ?? Math.ceil((attempt.totalMarks || 0) * 0.5);
    attempt.passed = attempt.obtainedMarks >= passingMarks;

    attempt.status = "marked";
    attempt.markedAt = new Date();

    await attempt.save();

    res.json({
      success: true,
      message: "Quiz submitted successfully",
      results: {
        obtainedMarks: attempt.obtainedMarks,
        totalMarks: attempt.totalMarks,
        percentage: Number(attempt.percentage || 0).toFixed(2),
        passingMarks,
        passed: attempt.passed,
      },
    });
  } catch (error) {
    console.error("Error submitting quiz:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Get periodic quiz results
 */
exports.getPeriodicQuizResults = async (req, res) => {
  try {
    const PeriodicQuiz = getPeriodicQuizModel();
    const AssessmentAttempt = getAssessmentAttemptModel();
    const userId = getNormalizedUserId(req.user);
    const { attemptId } = req.params;

    if (!isValidAttemptId(attemptId)) return res.status(400).json({ error: "Invalid attemptId" });
    const attempt = await AssessmentAttempt.findById(attemptId);
    if (!attempt) {
      return res.status(404).json({ error: "Attempt not found" });
    }

    if (String(attempt.studentId) !== userId && !isAdminUser(req.user)) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    if (attempt.status === "in-progress") {
      return res.status(409).json({ error: "Results are not available until the quiz is submitted" });
    }

    const quiz = await PeriodicQuiz.findById(attempt.assessmentId);

    const answers = (attempt.answers || []).map((a) => ({
      questionText: a.questionText,
      studentAnswer: a.studentAnswer,
      correctAnswer: a.correctAnswer,
      marks: a.marks,
      isCorrect: a.isCorrect,
    }));

    res.json({
      success: true,
      results: {
        quizTitle: quiz?.title || "Periodic Quiz",
        quizType: quiz?.quizType || null,
        obtainedMarks: attempt.obtainedMarks,
        totalMarks: attempt.totalMarks,
        percentage: Number(attempt.percentage || 0).toFixed(2),
        passingMarks: quiz?.passingMarks ?? 0,
        passed: attempt.passed,
        attemptNumber: attempt.attemptNumber,
        submittedAt: attempt.submittedAt,
        answers: quiz?.settings?.showAnswers ? answers : [],
      },
    });
  } catch (error) {
    console.error("Error fetching results:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Get student's periodic quiz attempts
 */
exports.getStudentPeriodicQuizAttempts = async (req, res) => {
  try {
    const AssessmentAttempt = getAssessmentAttemptModel();
    const { courseId, quizId } = req.params;
    const userId = getNormalizedUserId(req.user);

    const attempts = await AssessmentAttempt.find({
      assessmentId: quizId,
      studentId: userId,
      assessmentType: "periodic",
      courseId,
    })
      .sort({ createdAt: -1 })
      .select(
        "obtainedMarks totalMarks percentage passed submittedAt attemptNumber createdAt"
      );

    res.json({
      success: true,
      attempts,
    });
  } catch (error) {
    console.error("Error fetching attempts:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

// ===== HELPER FUNCTIONS =====

function generateSessionToken() {
  return crypto.randomBytes(24).toString("hex");
}

module.exports = exports;
