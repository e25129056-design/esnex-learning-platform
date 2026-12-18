const { getModel } = require("../config/adapter");
const { verifyPaidCourseEnrollmentForUser, isCourseFree } = require("../middleware/accessMiddleware");

const getQuiz = () => getModel("Quiz");
const getAttempt = () => getModel("Attempt");
const getEnrollment = () => getModel("Enrollment");
const getCourse = () => getModel("Course");

const getNormalizedUserId = (reqUser) => String(reqUser?.id || reqUser?._id || "");
const getUserRole = (reqUser) => String(reqUser?.roleString || reqUser?.role || "").toLowerCase();
const isQuizAdmin = (reqUser) => ["admin", "super-admin"].includes(getUserRole(reqUser));

const sanitizeQuestionForStudent = (q) => {
  const plain = q && typeof q.toObject === "function" ? q.toObject() : { ...(q || {}) };
  delete plain.correctAnswer;
  delete plain.sampleAnswer;
  delete plain.correctFormat;
  delete plain.markingFormat;
  delete plain.modelAnswer;
  delete plain.expectedAnswer;
  delete plain.answer;
  delete plain.explanation;
  if (plain.question && typeof plain.question === "object") {
    const nested = { ...plain.question };
    delete nested.correctAnswer;
    delete nested.sampleAnswer;
    delete nested.correctFormat;
    delete nested.markingFormat;
    delete nested.modelAnswer;
    delete nested.expectedAnswer;
    delete nested.answer;
    delete nested.explanation;
    plain.question = nested;
  }
  return plain;
};

const sanitizeQuizForStudent = (quizDoc) => {
  if (!quizDoc) return quizDoc;
  const plain = quizDoc && typeof quizDoc.toObject === "function" ? quizDoc.toObject() : { ...quizDoc };
  if (Array.isArray(plain.questions)) {
    plain.questions = plain.questions.map(sanitizeQuestionForStudent);
  }
  return plain;
};

const verifyQuizAccess = async ({ reqUser, quiz }) => {
  if (isQuizAdmin(reqUser)) {
    return { allowed: true };
  }
  const userId = getNormalizedUserId(reqUser);
  if (!userId) {
    return { allowed: false, status: 401, message: "Unauthorized" };
  }
  if (quiz.status && quiz.status !== "published") {
    return { allowed: false, status: 404, message: "Quiz not found" };
  }
  if (quiz.visibility === false) {
    return { allowed: false, status: 404, message: "Quiz not found" };
  }

  const courseId = quiz.courseId?._id || quiz.courseId || quiz.course?._id || quiz.course;
  if (courseId) {
    const Course = getCourse();
    const course = await Course.findById(courseId);
    if (!course) {
      return { allowed: false, status: 404, message: "Associated course not found" };
    }
    if (
      getUserRole(reqUser) === "lecturer" &&
      course.instructor?.userId &&
      String(course.instructor.userId) === userId
    ) {
      return { allowed: true, course };
    }
    return verifyPaidCourseEnrollmentForUser({ userId, courseId, course });
  }

  return { allowed: false, status: 403, message: "Access denied for this quiz" };
};

/* =========================
   CREATE QUIZ (ADMIN)
========================= */
exports.createQuiz = async (req, res) => {
  try {
    const Quiz = getQuiz();
    const allowedParts = Array.isArray(req.body.allowedParts)
      ? req.body.allowedParts
          .map((part) => (part || "").toString().toUpperCase())
          .filter((part) => ["A", "B", "C", "D", "E", "F"].includes(part))
      : ["A", "B"];

    const quizData = {
      ...req.body,
      allowedParts: allowedParts.length ? allowedParts : ["A", "B"],
      subject: req.body.subject || req.body.title || "",
      description: req.body.description || "",
    };

    const quiz = await Quiz.create(quizData);

    res.status(201).json({
      message: "Quiz created successfully",
      quiz,
    });
  } catch (err) {
    console.error("Create quiz error:", err);
    res.status(500).json({ message: "Server error creating quiz" });
  }
};

/* =========================
   UPDATE QUIZ (ADMIN)
========================= */
exports.updateQuiz = async (req, res) => {
  try {
    const Quiz = getQuiz();
    const quiz = await Quiz.findById(req.params.quizId);

    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    const allowedParts = Array.isArray(req.body.allowedParts)
      ? req.body.allowedParts
          .map((part) => (part || "").toString().toUpperCase())
          .filter((part) => ["A", "B", "C", "D", "E", "F"].includes(part))
      : quiz.allowedParts || ["A", "B"];

    const updateData = {
      ...req.body,
      allowedParts: allowedParts.length ? allowedParts : ["A", "B"],
      subject: req.body.subject || req.body.title || quiz.subject || "",
      description: req.body.description || quiz.description || "",
    };

    const updatedQuiz = await Quiz.findByIdAndUpdate(req.params.quizId, updateData, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      message: "Quiz updated successfully",
      quiz: updatedQuiz,
    });
  } catch (err) {
    console.error("Update quiz error:", err);
    res.status(500).json({ message: "Server error updating quiz" });
  }
};

/* =========================
   GET ALL QUIZZES (FILTERED BY ENROLLMENT)
========================= */
exports.getAllQuizzes = async (req, res) => {
  try {
    const Quiz = getQuiz();
    const Enrollment = getEnrollment();
    const Course = getCourse();
    const userId = getNormalizedUserId(req.user);

    const quizzesQuery = {
      status: "published",
      visibility: true,
    };

    const allQuizzes = await Quiz.find(quizzesQuery).populate("courseId", "title price isFree instructor");
    const visibleQuizzes = [];

    if (isQuizAdmin(req.user)) {
      visibleQuizzes.push(...allQuizzes);
    } else {
      const enrollments = await Enrollment.find({ student: userId });
      const activeCourseIds = new Set(
        enrollments
          .filter((e) => {
            if (e.accessStatus === "revoked" || e.paymentStatus === "refunded") return false;
            const exp = e.accessExpiresAt || e.validUntil;
            if (exp && new Date() > new Date(exp)) return false;
            return e.paymentStatus === "paid" || e.accessStatus === "active";
          })
          .map((e) => String(e.course || e.localCourseId || "")),
      );

      for (const quiz of allQuizzes) {
        const courseObj = quiz.courseId && typeof quiz.courseId === "object" ? quiz.courseId : null;
        const cId = String(courseObj?._id || quiz.courseId || quiz.course || "");
        if (!cId) continue;

        let course = courseObj && (courseObj.price !== undefined || courseObj.isFree !== undefined)
          ? courseObj
          : await Course.findById(cId);

        if (isCourseFree(course)) {
          visibleQuizzes.push(quiz);
          continue;
        }
        if (
          getUserRole(req.user) === "lecturer" &&
          course?.instructor?.userId &&
          String(course.instructor.userId) === userId
        ) {
          visibleQuizzes.push(quiz);
          continue;
        }
        if (activeCourseIds.has(cId)) {
          const access = await verifyPaidCourseEnrollmentForUser({ userId, courseId: cId, course });
          if (access.allowed) visibleQuizzes.push(quiz);
        }
      }
    }

    res.status(200).json({
      message: "Quizzes retrieved successfully",
      quizzes: visibleQuizzes.map((quiz) => ({
        _id: quiz._id,
        title: quiz.title,
        courseTitle: quiz.courseId?.title || "",
        duration: quiz.duration,
        totalMarks: quiz.totalMarks,
        description: quiz.description || "",
        instructions: quiz.instructions || "",
        questionsCount: quiz.questions?.length || 0,
      })),
    });
  } catch (err) {
    console.error("Get quizzes error:", err);
    res.status(500).json({ message: "Server error retrieving quizzes" });
  }
};

/* =========================
   GET SINGLE QUIZ
========================= */
exports.getQuizById = async (req, res) => {
  try {
    const Quiz = getQuiz();
    const quiz = await Quiz.findById(req.params.quizId);

    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    const access = await verifyQuizAccess({ reqUser: req.user, quiz });
    if (!access.allowed) {
      return res.status(access.status || 403).json({
        message: access.message || "Access denied",
        ...(access.requiresPayment ? { requiresPayment: true } : {}),
      });
    }

    const safeQuiz = isQuizAdmin(req.user) ? quiz : sanitizeQuizForStudent(quiz);

    res.status(200).json({
      message: "Quiz retrieved successfully",
      quiz: safeQuiz,
    });
  } catch (err) {
    console.error("Get quiz error:", err);
    res.status(500).json({ message: "Server error fetching quiz" });
  }
};

/* =========================
   START QUIZ
========================= */
exports.startQuiz = async (req, res) => {
  try {
    const Quiz = getQuiz();
    const Attempt = getAttempt();
    const userId = getNormalizedUserId(req.user);

    const quiz = await Quiz.findById(req.params.quizId);
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    const access = await verifyQuizAccess({ reqUser: req.user, quiz });
    if (!access.allowed) {
      return res.status(access.status || 403).json({
        message: access.message || "Access denied",
        ...(access.requiresPayment ? { requiresPayment: true } : {}),
      });
    }

    const selectedPart = (req.body.selectedPart || "A").toString().toUpperCase();
    const allowedParts = quiz.allowedParts?.map((part) => part.toString().toUpperCase()) || ["A", "B"];
    const validatedPart = allowedParts.includes(selectedPart) ? selectedPart : "A";

    const startedAt = new Date();
    const durationMinutes = Number(quiz.duration) || 0;
    const deadlineAt = durationMinutes > 0
      ? new Date(startedAt.getTime() + durationMinutes * 60 * 1000)
      : null;

    const attempt = await Attempt.create({
      student: userId,
      quiz: quiz._id,
      selectedPart: validatedPart,
      startedAt,
      deadlineAt,
      status: "in-progress",
    });

    res.json({
      message: "Quiz started",
      attemptId: attempt._id,
      deadlineAt,
      quiz: sanitizeQuizForStudent(quiz),
    });
  } catch (err) {
    console.error("Start quiz error:", err);
    res.status(500).json({ message: "Server error starting quiz" });
  }
};

/* =========================
   SUBMIT QUIZ
========================= */
exports.submitQuiz = async (req, res) => {
  try {
    const Attempt = getAttempt();
    const Quiz = getQuiz();
    const userId = getNormalizedUserId(req.user);
    const { answers = [] } = req.body;

    if (!Array.isArray(answers)) {
      return res.status(400).json({ message: "Answers must be an array" });
    }

    const attempt = await Attempt.findById(req.params.attemptId);

    if (!attempt) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    if (String(attempt.student) !== userId) {
      return res.status(403).json({ message: "Forbidden: this attempt does not belong to you" });
    }

    if (attempt.status !== "in-progress") {
      return res.status(400).json({ message: "Attempt already submitted or timed out" });
    }

    const quiz = typeof attempt.quiz === "object" && attempt.quiz?.questions
      ? attempt.quiz
      : await Quiz.findById(attempt.quiz);

    if (!quiz || !quiz.questions?.length) {
      return res.status(400).json({ message: "Invalid quiz data" });
    }

    // Server-side timer enforcement (5s network grace window)
    const durationMs = Number(quiz.duration || 0) * 60 * 1000;
    const deadline = attempt.deadlineAt
      ? new Date(attempt.deadlineAt)
      : attempt.startedAt && durationMs > 0
        ? new Date(new Date(attempt.startedAt).getTime() + durationMs)
        : null;
    if (deadline && Date.now() > deadline.getTime() + 5000) {
      await Attempt.findByIdAndUpdate(req.params.attemptId, { status: "timeout" });
      return res.status(410).json({ message: "Quiz time has expired" });
    }

    const selectedPart = attempt.selectedPart ? attempt.selectedPart.toString().toUpperCase() : null;
    const relevantQuestions = quiz.questions
      .map((q, i) => ({ q, index: i }))
      .filter((item) => {
        if (!selectedPart) return true;
        return (item.q.part || "A").toString().toUpperCase() === selectedPart;
      });

    let score = 0;
    const total = relevantQuestions.length;

    relevantQuestions.forEach(({ q, index }) => {
      const ans = answers[index];

      if (!q) return;

      if (q.type === "mcq" || q.type === "objective") {
        if (ans && String(ans).trim().toLowerCase() === String(q.correctAnswer || "").trim().toLowerCase()) {
          score++;
        }
      } else if (q.type === "theory" || q.type === "practical") {
        const userAns = (ans || "").toString().trim();

        if (!userAns) return;

        if (q.useAI) {
          const format = (q.markingFormat || "").toLowerCase();
          const answerText = userAns.toLowerCase();
          const requiredWords = format
            .split(/[,.;:\s]+/)
            .filter((word) => word.length > 3);

          const matches = requiredWords.filter((word) => answerText.includes(word));
          const scoreThreshold = Math.max(1, Math.ceil(requiredWords.length * 0.35));

          if (requiredWords.length > 0 && userAns.length >= 20 && matches.length >= scoreThreshold) {
            score++;
          }
        } else {
          const correct = (q.sampleAnswer || "").trim().toLowerCase();

          if (correct && userAns.toLowerCase().includes(correct)) {
            score++;
          }
        }
      } else if (q.type === "math") {
        if (
          ans &&
          q.correctFormat &&
          ans.toString().trim() === q.correctFormat.toString().trim()
        ) {
          score++;
        }
      }
    });

    const percentage = total > 0 ? (score / total) * 100 : 0;
    const submissionUpdate = {
      answers,
      score,
      total,
      percentage: Number(percentage.toFixed(2)),
      submittedAt: new Date(),
      status: "submitted",
    };

    if (selectedPart === "A") submissionUpdate.objectiveCompleted = true;
    if (selectedPart === "B") submissionUpdate.theoryCompleted = true;
    if (selectedPart === "C") submissionUpdate.oralCompleted = true;
    if (selectedPart === "D") submissionUpdate.practicalCompleted = true;

    await Attempt.findByIdAndUpdate(req.params.attemptId, submissionUpdate);

    res.json({
      message: "Quiz submitted successfully",
      score,
      total,
      percentage: Number(percentage.toFixed(2)),
      status: percentage >= 50 ? "PASS" : "FAIL",
    });
  } catch (err) {
    console.error("Submit quiz error:", err);
    res.status(500).json({ message: "Server error submitting quiz" });
  }
};

/* =========================
   GET MY RESULTS (STUDENT)
========================= */
exports.getMyResults = async (req, res) => {
  try {
    const Attempt = getAttempt();
    const Quiz = getQuiz();
    const userId = getNormalizedUserId(req.user);

    let results = await Attempt.find({ student: userId });
    if (!Array.isArray(results)) {
      results = [results];
    }

    results = await Promise.all(
      results.map(async (result) => {
        const item = result.toObject ? result.toObject() : { ...result };
        if (item.quiz && typeof item.quiz === "string") {
          item.quiz = await Quiz.findById(item.quiz);
        }
        if (item.quiz && item.status === "in-progress" && !isQuizAdmin(req.user)) {
          item.quiz = sanitizeQuizForStudent(item.quiz);
        }
        item.answeredCount = Array.isArray(item.answers)
          ? item.answers.filter((a) => a !== undefined && a !== null && a !== "").length
          : 0;
        return item;
      })
    );

    results.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json(results);
  } catch (err) {
    console.error("Results error:", err);
    res.status(500).json({ message: "Server error fetching results" });
  }
};

/* =========================
   GET SINGLE ATTEMPT (WAEC REVIEW PAGE)
========================= */
exports.getAttemptDetails = async (req, res) => {
  try {
    const Attempt = getAttempt();
    const Quiz = getQuiz();
    const userId = getNormalizedUserId(req.user);

    const attempt = await Attempt.findById(req.params.id);

    if (!attempt) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    const safeAttempt = attempt.toObject ? attempt.toObject() : { ...attempt };
    if (!isQuizAdmin(req.user) && String(safeAttempt.student) !== userId) {
      return res.status(403).json({ message: "Forbidden: you may only view your own attempt" });
    }

    if (safeAttempt.quiz && typeof safeAttempt.quiz === "string") {
      safeAttempt.quiz = await Quiz.findById(safeAttempt.quiz);
    }
    if (safeAttempt.quiz && safeAttempt.status === "in-progress" && !isQuizAdmin(req.user)) {
      safeAttempt.quiz = sanitizeQuizForStudent(safeAttempt.quiz);
    }

    res.json(safeAttempt);
  } catch (err) {
    console.error("Attempt error:", err);
    res.status(500).json({ message: "Server error fetching attempt" });
  }
};

/* =========================
   ANALYTICS (ADMIN DASHBOARD)
========================= */
exports.getAnalytics = async (req, res) => {
  try {
    const Attempt = getAttempt();

    const totalAttempts = await Attempt.countDocuments();
    const submitted = await Attempt.countDocuments({ status: "submitted" });

    const avgResult = await Attempt.aggregate([
      {
        $group: {
          _id: null,
          avgScore: { $avg: "$score" },
        },
      },
    ]);

    const passResult = await Attempt.aggregate([
      {
        $group: {
          _id: null,
          passRate: {
            $avg: {
              $cond: [{ $gte: ["$score", 50] }, 1, 0],
            },
          },
        },
      },
    ]);

    const avgScore = avgResult[0]?.avgScore || 0;
    const passRate = passResult[0]?.passRate || 0;

    res.json({
      totalAttempts,
      submitted,
      avgScore: Number(avgScore.toFixed(2)),
      passRate: Number((passRate * 100).toFixed(2)),
    });
  } catch (err) {
    console.error("Analytics error:", err);
    res.status(500).json({ message: "Server error analytics" });
  }
};

/* =========================
   CREATE COURSE SECTION QUIZ (ADMIN)
========================= */
exports.createCourseSectionQuiz = async (req, res) => {
  try {
    const Quiz = getQuiz();
    const { courseId, sectionId, ...quizData } = req.body;

    if (!courseId || !sectionId) {
      return res.status(400).json({ message: "Course ID and Section ID are required" });
    }

    const quiz = await Quiz.create({
      ...quizData,
      courseId,
      courseSectionId: sectionId,
      quizType: "section",
      createdBy: getNormalizedUserId(req.user),
    });

    res.status(201).json({
      message: "Section quiz created successfully",
      quiz,
    });
  } catch (err) {
    console.error("Create section quiz error:", err);
    res.status(500).json({ message: "Server error creating section quiz" });
  }
};

/* =========================
   GET COURSE SECTION QUIZZES
========================= */
exports.getCourseSectionQuizzes = async (req, res) => {
  try {
    const Quiz = getQuiz();
    const { courseId, sectionId } = req.params;

    const query = { courseId, quizType: "section" };
    if (sectionId) {
      query.courseSectionId = sectionId;
    }

    const quizzes = await Quiz.find(query).populate("courseId", "title instructor");
    const privileged = isQuizAdmin(req.user) || (
      getUserRole(req.user) === "lecturer" &&
      quizzes.some((q) => String(q.courseId?.instructor?.userId || "") === getNormalizedUserId(req.user))
    );

    const visibleQuizzes = privileged
      ? quizzes
      : quizzes
          .filter((q) => (!q.status || q.status === "published") && q.visibility !== false)
          .map(sanitizeQuizForStudent);

    res.status(200).json({
      message: "Section quizzes retrieved successfully",
      quizzes: visibleQuizzes,
    });
  } catch (err) {
    console.error("Get section quizzes error:", err);
    res.status(500).json({ message: "Server error retrieving section quizzes" });
  }
};

/* =========================
   START COURSE SECTION QUIZ
========================= */
exports.startCourseSectionQuiz = async (req, res) => {
  try {
    const Quiz = getQuiz();
    const Attempt = getAttempt();
    const userId = getNormalizedUserId(req.user);

    const quiz = await Quiz.findById(req.params.quizId);
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    const access = await verifyQuizAccess({ reqUser: req.user, quiz });
    if (!access.allowed) {
      return res.status(access.status || 403).json({
        message: access.message || "You must enroll in this course to take the quiz",
        ...(access.requiresPayment ? { requiresPayment: true } : {}),
      });
    }

    const selectedPart = (req.body.selectedPart || "A").toString().toUpperCase();
    const allowedParts = quiz.allowedParts?.map((part) => part.toString().toUpperCase()) || ["A", "B"];
    const validatedPart = allowedParts.includes(selectedPart) ? selectedPart : "A";

    const startedAt = new Date();
    const durationMinutes = Number(quiz.duration) || 0;
    const deadlineAt = durationMinutes > 0
      ? new Date(startedAt.getTime() + durationMinutes * 60 * 1000)
      : null;

    const attempt = await Attempt.create({
      student: userId,
      quiz: quiz._id,
      selectedPart: validatedPart,
      startedAt,
      deadlineAt,
      status: "in-progress",
    });

    res.json({
      message: "Section quiz started",
      attemptId: attempt._id,
      deadlineAt,
      quiz: sanitizeQuizForStudent(quiz),
    });
  } catch (err) {
    console.error("Start section quiz error:", err);
    res.status(500).json({ message: "Server error starting section quiz" });
  }
};

/* =========================
   IMPORT QUIZ QUESTIONS (ADMIN)
========================= */
exports.importQuizQuestions = async (req, res) => {
  try {
    const Quiz = getQuiz();
    const { quizId, questions } = req.body;

    if (!quizId || !Array.isArray(questions)) {
      return res.status(400).json({ message: "Quiz ID and questions array are required" });
    }

    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    quiz.questions = questions;
    await quiz.save();

    res.status(200).json({
      message: "Questions imported successfully",
      quiz,
    });
  } catch (err) {
    console.error("Import questions error:", err);
    res.status(500).json({ message: "Server error importing questions" });
  }
};
