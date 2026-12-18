const connectDB = require("../config/db");
const crypto = require("crypto");
const mongoose = require("mongoose");
const { getModel } = require("../config/adapter");
const {
  loadPartQuestions,
  questionFileExists,
} = require("../utils/questionFileLoader");
const { loadQuestionsFromFiles, getSectionFileCandidates } = require('../utils/examLoader');
const aiMarkingService = require('../services/aiMarkingService');
const { formatUserFriendlyAiError } = require('../services/aiProvider');
const { buildGlobalAssessmentTemplate } = require('../utils/assessmentBuilder');

const getAssessmentAttemptModel = () => getModel("AssessmentAttempt");
const getStandardAssessmentModel = () => getModel("StandardAssessment");
const getAssessmentEnrollmentModel = () => getModel("AssessmentEnrollment");


const isValidObjectId = (id) => {
  if (!id) return false;
  const isMongo = connectDB.isMongoConnected?.() || (mongoose.connection && mongoose.connection.readyState > 0);
  if (!isMongo) return true;
  return mongoose.Types.ObjectId.isValid(id);
};

const getNormalizedUserId = (reqUser) => String(reqUser?.id || reqUser?._id || "");
const isAdminUser = (reqUser) => ["admin", "super-admin"].includes(String(reqUser?.roleString || reqUser?.role || "").toLowerCase());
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

const normalizeRubric = (rubricSource) => {
  if (!rubricSource) return null;
  if (typeof rubricSource === 'object' && !Array.isArray(rubricSource) && Object.keys(rubricSource).length > 0) {
    return rubricSource;
  }
  if (typeof rubricSource === 'string') {
    try {
      const parsed = JSON.parse(rubricSource);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Object.keys(parsed).length > 0) {
        return parsed;
      }
    } catch (e) {
      return null;
    }
  }
  return null;
};

const deriveAnswerRubric = (ans, qMeta) => {
  return normalizeRubric(
    ans?.rubric ||
      ans?.markingRubric ||
      qMeta?.rubric ||
      qMeta?.markingRubric ||
      qMeta?.marking_scheme ||
      qMeta?.ai_marking_guide ||
      qMeta?.markingCriteria ||
      qMeta?.marking_criteria ||
      qMeta?.question?.marking_scheme ||
      qMeta?.question?.ai_marking_guide ||
      qMeta?.question?.markingCriteria ||
      qMeta?.question?.marking_criteria ||
      null
  );
};

const getQuestionTypeKey = (qMeta) => {
  return String(
    qMeta?.questionType ||
    qMeta?.type ||
    qMeta?.subType ||
    qMeta?.sectionName ||
    qMeta?.section_title ||
    qMeta?.question?.questionType ||
    qMeta?.question?.type ||
    ''
  )
    .trim()
    .toLowerCase();
};

const isEssayQuestion = (qMeta) => {
  const key = getQuestionTypeKey(qMeta);
  return key.includes('essay') || key.includes('article') || key.includes('letter') || key.includes('story') || key.includes('debate');
};

const isComprehensionQuestion = (qMeta) => {
  const key = getQuestionTypeKey(qMeta);
  return key.includes('comprehension');
};

const isSummaryQuestion = (qMeta) => {
  const key = getQuestionTypeKey(qMeta);
  return key.includes('summary');
};

const getExpectedTotalMarksForQuestion = (qMeta, questions = []) => {
  if (!qMeta || typeof qMeta !== 'object') return 1;
  const explicitMarks = Number(qMeta.totalMarks ?? qMeta.total_marks ?? qMeta.marks);

  if (isEssayQuestion(qMeta)) {
    return 50;
  }

  if (isSummaryQuestion(qMeta)) {
    const summaryQuestions = (questions || []).filter(isSummaryQuestion).length || 1;
    return Math.round((20 / summaryQuestions) * 100) / 100;
  }

  if (isComprehensionQuestion(qMeta)) {
    const comprehensionQuestions = (questions || []).filter(isComprehensionQuestion).length || 1;
    return Math.round((30 / comprehensionQuestions) * 100) / 100;
  }

  if (Number.isFinite(explicitMarks) && explicitMarks > 0) {
    return explicitMarks;
  }

  if (isEssayQuestion(qMeta)) {
    return 50;
  }

  if (isSummaryQuestion(qMeta)) {
    const summaryQuestions = (questions || []).filter(isSummaryQuestion).length || 1;
    return Math.round((20 / summaryQuestions) * 100) / 100;
  }

  if (isComprehensionQuestion(qMeta)) {
    const comprehensionQuestions = (questions || []).filter(isComprehensionQuestion).length || 1;
    return Math.round((30 / comprehensionQuestions) * 100) / 100;
  }

  const rubric = normalizeRubric(
    qMeta?.rubric || qMeta?.markingRubric || qMeta?.marking_scheme || qMeta?.ai_marking_guide || qMeta?.markingCriteria || qMeta?.marking_criteria || qMeta?.question?.marking_scheme || qMeta?.question?.markingCriteria || qMeta?.question?.marking_criteria
  );
  if (rubric) {
    const total = Object.values(rubric).reduce((sum, value) => sum + Number(value || 0), 0);
    if (total > 0) return total;
  }

  return 1;
};

const buildAttemptAiReport = (attempt) => {
  const answers = Array.isArray(attempt.answers) ? attempt.answers : [];
  const answerReports = answers.map((ans) => ({
    questionId: ans.questionId,
    questionType: ans.questionType,
    totalScore: Number(ans.aiReport?.totalScore ?? ans.aiReport?.score ?? ans.marks ?? 0),
    categoryScores: ans.aiReport?.categoryScores || null,
    categoryTotalMarks: ans.aiReport?.categoryTotalMarks || null,
    feedback: ans.aiReport?.feedback || '',
    examinerComment: ans.aiReport?.examinerComment || ans.aiReport?.feedback || '',
    strengths: ans.aiReport?.strengths || [],
    weaknesses: ans.aiReport?.weaknesses || [],
    corrections: ans.aiReport?.corrections || [],
    grammarCorrections: ans.aiReport?.grammarCorrections || '',
    suggestions: ans.aiReport?.suggestions || '',
    grade: ans.aiReport?.grade || null,
    gradeBand: ans.aiReport?.gradeBand || null,
    letterType: ans.aiReport?.letterType || null,
    markingStatus: ans.markingStatus || ans.aiReport?.markingStatus || null,
  }));
  const categoryScores = answerReports.reduce((acc, report) => {
    if (report.categoryScores && typeof report.categoryScores === 'object') {
      Object.entries(report.categoryScores).forEach(([key, value]) => {
        acc[key] = (acc[key] || 0) + Number(value || 0);
      });
    }
    return acc;
  }, {});
  const categoryTotalMarks = answerReports.reduce((acc, report) => {
    if (report.categoryTotalMarks && typeof report.categoryTotalMarks === 'object') {
      Object.entries(report.categoryTotalMarks).forEach(([key, value]) => {
        acc[key] = (acc[key] || 0) + Number(value || 0);
      });
    }
    return acc;
  }, {});

  const primaryReport = answers.find((a) => a.aiReport)?.aiReport || null;
  const allStrengths = answerReports.flatMap((r) => r.strengths || []).filter(Boolean);
  const allWeaknesses = answerReports.flatMap((r) => r.weaknesses || []).filter(Boolean);

  return {
    totalScore: Number(attempt.obtainedMarks || 0),
    totalMarks: Number(attempt.totalMarks || 0),
    percentage: Number(Number(attempt.percentage || 0).toFixed(2)),
    grade: attempt.grade || primaryReport?.grade || null,
    gradeBand: primaryReport?.gradeBand || null,
    letterType: primaryReport?.letterType || null,
    markingStatus: attempt.markingStatus || primaryReport?.markingStatus || null,
    feedback: answerReports.map((r) => r.examinerComment || r.feedback).filter(Boolean).join('\n\n') || null,
    examinerComment: answerReports.map((r) => r.examinerComment || r.feedback).filter(Boolean).join('\n\n') || null,
    strengths: allStrengths.length ? allStrengths : undefined,
    weaknesses: allWeaknesses.length ? allWeaknesses : undefined,
    corrections: primaryReport?.corrections || undefined,
    grammarCorrections: primaryReport?.grammarCorrections || undefined,
    suggestions: primaryReport?.suggestions || undefined,
    categoryScores: Object.keys(categoryScores).length ? categoryScores : undefined,
    categoryTotalMarks: Object.keys(categoryTotalMarks).length ? categoryTotalMarks : undefined,
    answers: answerReports,
  };
};

// ===== ADMIN ENDPOINTS =====

/**
 * Create a new standard assessment
 */
exports.createAssessment = async (req, res) => {
  try {
    const { name, subject, description, parts, totalMarks, passmark, ...rest } =
      req.body;

    // Validate required fields
    if (!name || !subject || !parts || parts.length === 0) {
      return res.status(400).json({
        error:
          "name, subject, and at least one part are required",
      });
    }

    // Validate that question files exist
    for (const part of parts) {
      for (const section of part.sections) {
        if (!questionFileExists(section.fileReference)) {
          return res.status(400).json({
            error: `Question file not found: ${section.fileReference}`,
          });
        }
      }
    }

    const assessment = new (getStandardAssessmentModel())({
      name,
      subject,
      description,
      parts,
      totalMarks,
      passmark,
      createdBy: getNormalizedUserId(req.user),
      ...rest,
    });

    await assessment.save();

    res.status(201).json({
      success: true,
      message: "Assessment created successfully",
      assessment,
    });
  } catch (error) {
    console.error("Error creating assessment:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Get all assessments
 */
exports.getAllAssessments = async (req, res) => {
  try {
    const { subject, status, page = 1, limit = 10 } = req.query;
    const filter = {};

    if (subject) filter.subject = subject;
    if (status) filter.status = status;

    const skip = (page - 1) * limit;

    const assessments = await getStandardAssessmentModel().find(filter)
      .skip(skip)
      .limit(limit)
      .populate("linkedCourses", "name code")
      .sort({ createdAt: -1 });

    const total = await getStandardAssessmentModel().countDocuments(filter);

    res.json({
      success: true,
      assessments,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching assessments:", error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get single assessment by ID
 */
exports.getAssessmentById = async (req, res) => {
  try {
    const assessment = await getStandardAssessmentModel().findById(req.params.id).populate(
      "linkedCourses",
      "name code"
    );

    if (!assessment) {
      return res.status(404).json({ error: "Assessment not found" });
    }

    res.json({
      success: true,
      assessment,
    });
  } catch (error) {
    console.error("Error fetching assessment:", error);
    res.status(500).json({ error: error.message });
  }
};

// Build an assessment template for a subject (admin-only)
exports.getAssessmentTemplate = async (req, res) => {
  try {
    const { subject, name, description, duration, totalMarks, passingScore } = req.body || {};
    if (!subject) return res.status(400).json({ message: 'Subject is required' });
    const { assessmentPayload, warnings } = await buildGlobalAssessmentTemplate({
      subject,
      name,
      description,
      duration,
      totalMarks,
      passingScore,
    });
    res.json({ template: assessmentPayload, warnings });
  } catch (error) {
    console.error('Get assessment template error:', error && error.stack ? error.stack : error);
    res.status(500).json({ message: error.message || 'Unable to build assessment template' });
  }
};

/**
 * Update assessment
 */
exports.updateAssessment = async (req, res) => {
  try {
    const { parts, ...rest } = req.body;

    // Validate question files if parts are being updated
    if (parts) {
      for (const part of parts) {
        for (const section of part.sections) {
          if (!questionFileExists(section.fileReference)) {
            return res.status(400).json({
              error: `Question file not found: ${section.fileReference}`,
            });
          }
        }
      }
    }

    const assessment = await getStandardAssessmentModel().findByIdAndUpdate(
      req.params.id,
      {
        ...rest,
        ...(parts && { parts }),
        updatedBy: getNormalizedUserId(req.user),
      },
      { new: true, runValidators: true }
    );

    if (!assessment) {
      return res.status(404).json({ error: "Assessment not found" });
    }

    res.json({
      success: true,
      message: "Assessment updated successfully",
      assessment,
    });
  } catch (error) {
    console.error("Error updating assessment:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Delete assessment
 */
exports.deleteAssessment = async (req, res) => {
  try {
    const assessment = await getStandardAssessmentModel().findByIdAndDelete(req.params.id);

    if (!assessment) {
      return res.status(404).json({ error: "Assessment not found" });
    }

    res.json({
      success: true,
      message: "Assessment deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting assessment:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Publish assessment (make it visible to students)
 */
exports.publishAssessment = async (req, res) => {
  try {
    const assessment = await getStandardAssessmentModel().findByIdAndUpdate(
      req.params.id,
      {
        status: "published",
        visibility: true,
        updatedBy: getNormalizedUserId(req.user),
      },
      { new: true }
    );

    if (!assessment) {
      return res.status(404).json({ error: "Assessment not found" });
    }

    res.json({
      success: true,
      message: "Assessment published successfully",
      assessment,
    });
  } catch (error) {
    console.error("Error publishing assessment:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Archive assessment (hide from students)
 */
exports.archiveAssessment = async (req, res) => {
  try {
    const assessment = await getStandardAssessmentModel().findByIdAndUpdate(
      req.params.id,
      {
        status: "archived",
        visibility: false,
        updatedBy: getNormalizedUserId(req.user),
      },
      { new: true }
    );

    if (!assessment) {
      return res.status(404).json({ error: "Assessment not found" });
    }

    res.json({
      success: true,
      message: "Assessment archived successfully",
      assessment,
    });
  } catch (error) {
    console.error("Error archiving assessment:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Get assessment statistics
 */
exports.getAssessmentStats = async (req, res) => {
  try {
    const assessment = await getStandardAssessmentModel().findById(req.params.id);

    if (!assessment) {
      return res.status(404).json({ error: "Assessment not found" });
    }

    const enrollments = await getAssessmentEnrollmentModel().find({
      assessmentId: req.params.id,
    });

    const attempts = await getAssessmentAttemptModel().find({
      assessmentId: req.params.id,
      assessmentType: "standard",
    });

    const completedAttempts = attempts.filter((a) => a.status === "marked");

    let avgScore = 0;
    let passCount = 0;

    if (completedAttempts.length > 0) {
      avgScore =
        completedAttempts.reduce((sum, a) => sum + a.obtainedMarks, 0) /
        completedAttempts.length;
      passCount = completedAttempts.filter((a) => a.passed).length;
    }

    res.json({
      success: true,
      stats: {
        totalEnrollments: enrollments.length,
        activeEnrollments: enrollments.filter((e) => e.status === "active").length,
        totalAttempts: attempts.length,
        completedAttempts: completedAttempts.length,
        averageScore: avgScore.toFixed(2),
        passRate:
          completedAttempts.length > 0
            ? ((passCount / completedAttempts.length) * 100).toFixed(2)
            : 0,
        enrollments: enrollments.length,
      },
    });
  } catch (error) {
    console.error("Error fetching assessment stats:", error);
    res.status(500).json({ error: error.message });
  }
};

// ===== STUDENT ENDPOINTS =====

/**
 * Get all published assessments
 */
exports.getPublishedAssessments = async (req, res) => {
  try {
    const { subject, page = 1, limit = 10 } = req.query;
    const filter = {
      status: "published",
      visibility: true,
    };

    if (subject) filter.subject = subject;

    const skip = (page - 1) * limit;

    const assessments = await getStandardAssessmentModel().find(filter)
      .skip(skip)
      .limit(limit)
      .select("-parts") // Don't return full part details
      .sort({ createdAt: -1 });

    const total = await getStandardAssessmentModel().countDocuments(filter);

    res.json({
      success: true,
      assessments,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching published assessments:", error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get assessment details for student
 */
exports.getAssessmentDetails = async (req, res) => {
  try {
    const assessment = await getStandardAssessmentModel().findById(req.params.id);

    if (!assessment || assessment.status !== "published") {
      return res.status(404).json({ error: "Assessment not found" });
    }

    // Get enrollment status if student
    let enrollment = null;
    if (req.user) {
      const userId = getNormalizedUserId(req.user);
      const AssessmentEnrollmentModel = getAssessmentEnrollmentModel();
      enrollment = userId
        ? await AssessmentEnrollmentModel.findOne({
            assessmentId: req.params.id,
            studentId: userId,
          })
        : null;
    }

    // Return assessment details without correct answers or complete questions
    const details = {
      id: assessment._id,
      name: assessment.name,
      description: assessment.description,
      subject: assessment.subject,
      examBoard: assessment.examBoard,
      price: assessment.price,
      currency: assessment.currency,
      totalMarks: assessment.totalMarks,
      passmark: assessment.passmark,
      certificateAvailable: assessment.certificateAvailable,
      parts: assessment.parts.map((p) => ({
        partName: p.partName,
        partType: p.partType,
        duration: p.duration,
        totalMarks: p.totalMarks,
        sections: p.sections.map((s) => ({
          name: s.name,
          questionCount: s.questionCount,
          marksPerQuestion: s.marksPerQuestion,
        })),
      })),
      enrollment: enrollment ? {
        status: enrollment.status,
        accessGranted: enrollment.accessGranted,
        canAttempt: enrollment.canAttempt(),
        attempts: enrollment.attempts,
        bestScore: enrollment.bestScore,
      } : null,
    };

    res.json({
      success: true,
      assessment: details,
    });
  } catch (error) {
    console.error("Error fetching assessment details:", error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get student's enrolled assessments
 */
exports.getEnrolledAssessments = async (req, res) => {
  try {
    const userId = getNormalizedUserId(req.user);
    const AssessmentEnrollmentModel = getAssessmentEnrollmentModel();
    const AssessmentModel = getModel("Assessment");
    const enrollments = await AssessmentEnrollmentModel.find({
      studentId: userId,
    });

    const assessments = [];
    for (const enrollment of enrollments) {
      const assessmentId = enrollment.assessmentId;
      let assessment = null;
      if (assessmentId) {
        assessment = await AssessmentModel.findById(assessmentId);
      }

      const assessmentData = assessment && typeof assessment.toObject === "function"
        ? assessment.toObject()
        : assessment;

      assessments.push({
        ...(assessmentData || {}),
        _id: assessmentData?._id || assessmentId,
        enrollment: {
          status: enrollment.status,
          accessGranted: enrollment.accessGranted,
          bestScore: enrollment.bestScore,
          attempts: enrollment.attempts,
        },
      });
    }

    res.json({
      success: true,
      assessments,
    });
  } catch (error) {
    console.error("Error fetching enrolled assessments:", error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Start an assessment attempt
 */
exports.startAssessment = async (req, res) => {
  try {
    const { assessmentId, selectedPart } = req.body;
    const userId = req.user?.id || req.user?._id;

    // Get assessment using adapter (falls back to mock DB)
    const assessment = await getStandardAssessmentModel().findById(assessmentId);
    if (!assessment) {
      return res.status(404).json({ error: "Assessment not found" });
    }

    // Check enrollment and access using the adapter so mock mode works with string IDs
    const EnrollmentModel = getModel("AssessmentEnrollment");
    let enrollment = await EnrollmentModel.findOne({
      assessmentId,
      studentId: String(userId),
    });

    let isMockEnrollment = false;
    let mockEnrollmentModel = null;
    let mockEnrollmentRecord = null;

    if (enrollment && typeof enrollment.canAttempt !== "function") {
      const rawRecord = enrollment;
      enrollment = {
        ...rawRecord,
        attempts: rawRecord.attempts || { total: 2, used: 0, remaining: 2 },
        canAttempt() {
          if (!rawRecord.accessGranted) {
            return { allowed: false, reason: "Access not granted" };
          }
          const remaining = rawRecord.attempts?.remaining ?? 0;
          if (remaining <= 0) {
            return { allowed: false, reason: "No attempts remaining" };
          }
          return { allowed: true };
        },
        recordAttempt(retakeDelay = 0) {
          const attempts = this.attempts || { total: 2, used: 0, remaining: 2 };
          attempts.used += 1;
          attempts.remaining = attempts.total - attempts.used;
          attempts.lastAttemptDate = new Date().toISOString();
          if (retakeDelay > 0) {
            attempts.nextRetakeEligibleDate = new Date(Date.now() + retakeDelay * 86400000).toISOString();
          }
          this.attempts = attempts;
          return this;
        },
      };
    }

    if (!enrollment) {
      try {
        mockEnrollmentModel = EnrollmentModel;
        mockEnrollmentRecord = await mockEnrollmentModel.findOne({ assessmentId, studentId: String(userId) });
        if (mockEnrollmentRecord) {
          isMockEnrollment = true;
          enrollment = {
            ...mockEnrollmentRecord,
            attempts: mockEnrollmentRecord.attempts || { total: 2, used: 0, remaining: 2 },
            canAttempt() {
              if (!mockEnrollmentRecord.accessGranted) {
                return { allowed: false, reason: "Access not granted" };
              }
              const remaining = mockEnrollmentRecord.attempts?.remaining ?? 0;
              if (remaining <= 0) {
                return { allowed: false, reason: "No attempts remaining" };
              }
              return { allowed: true };
            },
            recordAttempt(retakeDelay = 0) {
              const attempts = this.attempts || { total: 2, used: 0, remaining: 2 };
              attempts.used += 1;
              attempts.remaining = attempts.total - attempts.used;
              attempts.lastAttemptDate = new Date().toISOString();
              if (retakeDelay > 0) {
                attempts.nextRetakeEligibleDate = new Date(Date.now() + retakeDelay * 86400000).toISOString();
              }
              this.attempts = attempts;
              return this;
            },
          };
        }
      } catch (err) {
        console.warn("Mock enrollment lookup failed:", err.message || err);
      }
    }

    if (!enrollment) {
      return res.status(403).json({ error: "Not enrolled in this assessment" });
    }

    const canAttempt = enrollment.canAttempt();
    if (!canAttempt.allowed) {
      return res.status(403).json({ error: canAttempt.reason });
    }

    // Validate selected part
    const part = assessment.parts.find((p) => p.partName === selectedPart);
    if (!part) {
      return res.status(400).json({ error: "Invalid part selected" });
    }

    // Create attempt using the adapter so mock mode can persist via JSON files
    const startedAt = new Date();
    const durationMinutes = Number(part.duration) || 0;
    const deadlineAt = durationMinutes > 0
      ? new Date(startedAt.getTime() + durationMinutes * 60 * 1000)
      : null;

    const AttemptModel = getModel("AssessmentAttempt");
    const attemptPayload = {
      assessmentType: "standard",
      assessmentId,
      assessmentTypeRef: "StandardAssessment",
      studentId: String(userId),
      totalMarks: part.totalMarks,
      duration: part.duration,
      startedAt,
      deadlineAt,
      selectedPart,
      status: "in-progress",
      sessionToken: generateSessionToken(),
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    };

    let attempt;
    if (typeof AttemptModel.create === "function") {
      attempt = await AttemptModel.create(attemptPayload);
    } else {
      attempt = new AttemptModel(attemptPayload);
      await attempt.save();
    }

    // Load questions for the part
    const partQuestions = await loadPartQuestions(part);
    console.log('[startAssessment] partQuestions keys:', Object.keys(partQuestions), 'partQuestions lengths:', Object.entries(partQuestions).map(([k,v])=>[k, Array.isArray(v)?v.length:null]));

    // Create flattened question list without answers
    const questionsList = [];
    for (const [sectionName, questions] of Object.entries(partQuestions)) {
      questions.forEach((q, index) => {
        questionsList.push({
          sectionName,
          questionIndex: index,
          questionId: q.id,
          questionText: q.text,
          type: q.type,
          options: q.options,
          marks: q.marks,
          correctAnswer: q.correctAnswer, // We'll use this for validation, but won't expose to client initially
        });
      });
    }

    attempt.questions = questionsList;
    if (typeof attempt.save === "function") {
      await attempt.save();
    }

    // Update enrollment attempts
    enrollment.recordAttempt(assessment.retakeRules.retakeDelay);

    if (isMockEnrollment && mockEnrollmentModel && mockEnrollmentRecord) {
      try {
        const update = {
          attempts: enrollment.attempts,
          lastAttemptDate: enrollment.attempts.lastAttemptDate || new Date().toISOString(),
          nextRetakeEligibleDate: enrollment.nextRetakeEligibleDate || null,
        };
        if (typeof mockEnrollmentModel.findByIdAndUpdate === "function") {
          await mockEnrollmentModel.findByIdAndUpdate(mockEnrollmentRecord._id || mockEnrollmentRecord._id, update);
        } else if (typeof mockEnrollmentModel.findOneAndUpdate === "function") {
          await mockEnrollmentModel.findOneAndUpdate({ _id: mockEnrollmentRecord._id }, update, { new: true });
        }
      } catch (err) {
        console.warn("Failed to persist mock enrollment update:", err.message || err);
      }
    } else {
      await enrollment.save();
    }

    // Return attempt with questions (excluding correct answers)
    const questionsForStudent = questionsList.map((q) => {
      const { correctAnswer, sampleAnswer, modelAnswer, markingCriteria, ...rest } = q;
      return rest;
    });

    res.json({
      success: true,
      message: "Assessment started",
      attempt: {
        id: attempt._id,
        sessionToken: attempt.sessionToken,
        selectedPart,
        duration: part.duration,
        deadlineAt: attempt.deadlineAt || deadlineAt,
        totalMarks: part.totalMarks,
        questions: questionsForStudent,
      },
    });
  } catch (error) {
    console.error("Error starting assessment:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Submit an answer
 */
exports.submitAnswer = async (req, res) => {
  try {
    const userId = getNormalizedUserId(req.user);
    const { attemptId, questionId, studentAnswer } = req.body;

    if (!isValidObjectId(attemptId)) return res.status(400).json({ error: 'Invalid attemptId' });
    const attempt = await getAssessmentAttemptModel().findById(attemptId);
    if (!attempt) {
      return res.status(404).json({ error: "Attempt not found" });
    }

    if (String(attempt.studentId) !== userId) {
      return res.status(403).json({ error: "Forbidden: this attempt does not belong to you" });
    }

    if (attempt.status !== "in-progress") {
      return res.status(409).json({ error: "This assessment attempt is no longer active" });
    }

    if (isAttemptExpired(attempt)) {
      attempt.timeLeft = 0;
      await attempt.save();
      return res.status(410).json({ error: "Assessment time has expired" });
    }

    // Find the question in attempt
    const question = attempt.questions.find((q) => q.questionId === questionId);
    if (!question) {
      return res.status(400).json({ error: "Question not found" });
    }

    const qType = String(question.type || question.questionType || "").toLowerCase();
    const isWritten =
      ["theory", "practical", "essay", "comprehension", "summary", "short-answer", "text"].some((t) =>
        qType.includes(t),
      ) || !question.correctAnswer;

    const trimmedStudent = String(studentAnswer ?? "").trim();
    const trimmedCorrect = String(question.correctAnswer ?? "").trim();

    let isCorrect = false;
    let marks = 0;
    if (!isWritten && trimmedStudent !== "" && trimmedCorrect !== "") {
      if (trimmedStudent.toLowerCase() === trimmedCorrect.toLowerCase()) {
        isCorrect = true;
      } else if (Array.isArray(question.options)) {
        const matchedIdx = question.options.findIndex(
          (opt) => String(opt).trim().toLowerCase() === trimmedCorrect.toLowerCase(),
        );
        if (matchedIdx >= 0) {
          const letter = String.fromCharCode(65 + matchedIdx).toLowerCase();
          if (trimmedStudent.toLowerCase() === letter) isCorrect = true;
        }
      }
      marks = isCorrect ? Number(question.marks) || 0 : 0;
    }

    // Add/update answer in answers array
    const existingAnswer = attempt.answers.find(
      (a) => a.questionId === questionId
    );

    if (existingAnswer) {
      existingAnswer.studentAnswer = studentAnswer;
      existingAnswer.isCorrect = isCorrect;
      existingAnswer.marks = marks;
      existingAnswer.answeredAt = new Date();
    } else {
      attempt.answers.push({
        questionId,
        questionText: question.questionText,
        questionType: question.type,
        partName: attempt.selectedPart,
        sectionName: question.sectionName,
        studentAnswer,
        correctAnswer: isWritten ? question.sampleAnswer || "" : question.correctAnswer,
        totalMarks: question.marks,
        isCorrect,
        marks,
        answeredAt: new Date(),
      });
    }

    attempt.lastAutoSave = new Date();
    attempt.autoSaveCount++;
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
 * Submit part completion
 */
exports.submitPart = async (req, res) => {
  try {
    const userId = getNormalizedUserId(req.user);
    const { attemptId } = req.body;

    if (!isValidObjectId(attemptId)) return res.status(400).json({ error: 'Invalid attemptId' });
    const attempt = await getAssessmentAttemptModel().findById(attemptId);
    if (!attempt) {
      return res.status(404).json({ error: "Attempt not found" });
    }

    if (String(attempt.studentId) !== userId && !isAdminUser(req.user)) {
      return res.status(403).json({ error: "Forbidden: this attempt does not belong to you" });
    }

    if (attempt.status !== "in-progress") {
      return res.status(409).json({ error: "This assessment attempt has already been submitted" });
    }

    const assessment = await getStandardAssessmentModel().findById(attempt.assessmentId);

    let aiMarkingErrorMessage = null;
    try {
      const answersToMark = attempt.answers.filter(a => a.partName === attempt.selectedPart && !a.aiMarked && (!a.correctAnswer || ['essay', 'comprehension', 'summary', 'theory', 'practical', 'short-answer'].includes(String(a.questionType || '').toLowerCase())));
      console.log(`submitPart: found ${answersToMark.length} answersToMark for attempt ${attempt._id}`);
      if (answersToMark.length > 0) {
        for (const ans of answersToMark) {
          console.log(`Marking answer ${ans.questionId} - current marks=${ans.marks} aiMarked=${ans.aiMarked}`);
          const qMeta = attempt.questions && attempt.questions.find(q => q.questionId === ans.questionId);
          const questionText = ans.questionText || (qMeta && (qMeta.questionText || qMeta.prompt || qMeta.text || (typeof qMeta.question === 'string' ? qMeta.question : '') || qMeta.question?.prompt || qMeta.question?.text)) || '';
          const rubric = deriveAnswerRubric(ans, qMeta);
          const markingCriteria =
            qMeta &&
            (qMeta.markingCriteria ||
              qMeta.marking_criteria ||
              qMeta.markingScheme ||
              qMeta.markingGuide ||
              qMeta.marking_guide ||
              qMeta.question?.markingCriteria ||
              qMeta.question?.marking_criteria) ||
            null;
          const minimumWordCount = qMeta && (qMeta.minimumWords || qMeta.minimum_words || qMeta.question?.minimumWords || qMeta.question?.minimum_words) || null;
          const computedTotalMarks = Number(
            ans.totalMarks ??
              qMeta?.totalMarks ??
              qMeta?.total_marks ??
              qMeta?.marks ??
              (rubric ? Object.values(rubric).reduce((sum, value) => sum + Number(value || 0), 0) : 5)
          ) || 5;
          const expectedTotalMarks = getExpectedTotalMarksForQuestion(qMeta, attempt.questions);
          const totalMarks = expectedTotalMarks || computedTotalMarks;
          const expectedPoints = Number(
            qMeta?.totalMarks ?? qMeta?.total_marks ?? ans.totalMarks ?? totalMarks
          ) || totalMarks;
          const modelAnswer =
            (qMeta &&
              (qMeta.modelAnswer ||
                qMeta.model_answer ||
                qMeta.sampleAnswer ||
                qMeta.sample_answer ||
                qMeta.expectedAnswer ||
                qMeta.expected_answer ||
                qMeta.answer ||
                qMeta.solution ||
                qMeta.question?.modelAnswer ||
                qMeta.question?.model_answer ||
                qMeta.question?.sampleAnswer ||
                qMeta.question?.expectedAnswer)) ||
            ans.correctAnswer ||
            null;
          if (!ans.totalMarks || ans.totalMarks !== totalMarks) ans.totalMarks = totalMarks;

          try {
            let report = null;
            if (isEssayQuestion(qMeta) || String(ans.questionType || '').toLowerCase().includes('essay')) {
              const essayType = qMeta?.question?.essay_type || qMeta?.essayType || qMeta?.type || qMeta?.questionType || 'essay';
              const letterType = qMeta?.letter_type || qMeta?.form || qMeta?.letterType || qMeta?.question?.letter_type || qMeta?.question?.form || null;
              const category = qMeta?.category || qMeta?.question?.category || null;
              const isLetter = aiMarkingService.isLetterWritingTask({
                essayType,
                essayText: questionText,
                letterType,
                category,
              });
              const resolvedRubric = isLetter
                ? aiMarkingService.normalizeWaecLetterRubric(rubric)
                : rubric || { ...aiMarkingService.WAEC_LETTER_RUBRIC };
              const evaluation = await aiMarkingService.evaluateEnglishEssay({
                essayType,
                essayText: questionText,
                studentAnswer: ans.studentAnswer || '',
                modelAnswer,
                rubric: resolvedRubric,
                minimumWordCount: minimumWordCount || 450,
                letterType,
                category,
              });
              report = evaluation.report;
              if (evaluation.rawResponse) report.rawResponse = evaluation.rawResponse;
            } else if (isComprehensionQuestion(qMeta) || isSummaryQuestion(qMeta) || ['comprehension', 'summary'].includes(String(ans.questionType || '').toLowerCase())) {
              const evaluation = await aiMarkingService.evaluateComprehensionOrSummary({
                passageText: qMeta?.passage || qMeta?.passageText || qMeta?.question?.passage || qMeta?.question?.passageText || '',
                questionText,
                studentAnswer: ans.studentAnswer || '',
                modelAnswer,
                questionType: isSummaryQuestion(qMeta) || String(ans.questionType || '').toLowerCase() === 'summary' ? 'summary' : 'comprehension',
                acceptedAnswers: qMeta?.acceptedAnswers || qMeta?.accepted_answers || qMeta?.question?.acceptedAnswers || qMeta?.question?.accepted_answers || [],
              });
              report = evaluation.report;
              if (evaluation.rawResponse) report.rawResponse = evaluation.rawResponse;
            } else {
              const evaluation = await aiMarkingService.evaluateAnswer({
                questionText,
                rubric,
                markingCriteria,
                expectedPoints,
                minimumWordCount,
                modelAnswer,
                studentAnswer: ans.studentAnswer || '',
                totalMarks,
                questionType: String(ans.questionType || qMeta?.type || qMeta?.questionType || 'theory').toLowerCase(),
                apparatus: qMeta?.apparatus || qMeta?.question?.apparatus || null,
                procedure: qMeta?.procedure || qMeta?.question?.procedure || null,
              });
              report = evaluation.report;
              if (evaluation.rawResponse) report.rawResponse = evaluation.rawResponse;
            }

            ans.aiReport = report;
            ans.aiFeedback = report?.examinerComment || report?.feedback || '';
            ans.aiMarked = true;
            ans.markingStatus = 'marked';
            ans.markingError = null;
            let numericScore = typeof report?.score === 'number' ? report.score : Number(report?.score ?? report?.totalScore);
            if (!Number.isFinite(numericScore)) numericScore = 0;
            if (ans.totalMarks) numericScore = Math.max(0, Math.min(Number(ans.totalMarks), numericScore));
            ans.marks = numericScore;
            console.log(`AI marking provider for ${ans.questionId}: ${report?.provider || 'unknown'} score=${ans.marks}`);
          } catch (err) {
            console.error('AI marking failed for answer', ans.questionId, err.message || err);
            ans.aiMarked = false;
            ans.markingStatus = err.code === 'INVALID_AI_SCORES' || err.code === 'INVALID_AI_RESPONSE' ? 'failed' : 'unavailable';
            ans.markingError = formatUserFriendlyAiError(err);
            ans.aiReport = null;
            ans.marks = 0;
            ans.aiFeedback =
              err.code === 'RATE_LIMIT'
                ? 'The free AI marker has reached its usage limit. Please try again later.'
                : 'AI marking is temporarily unavailable. Your answer is saved safely for retry.';
            if (!aiMarkingErrorMessage) aiMarkingErrorMessage = ans.markingError;
          }
        }

        await attempt.save();
        console.log(`submitPart: saved attempt ${attempt._id} after AI marking. obtainedMarks=${attempt.obtainedMarks}`);
      }
    } catch (aiErr) {
      console.error('Error during AI marking:', aiErr);
      if (!aiMarkingErrorMessage) aiMarkingErrorMessage = aiErr.message || 'AI marking failed';
    }

    const hasPendingWritten = attempt.answers.some((a) => {
      const qTypeKey = String(a.questionType || '').toLowerCase();
      const isWritten = ['essay', 'comprehension', 'summary', 'theory', 'practical', 'short-answer'].includes(qTypeKey);
      return isWritten && !a.isCorrect && !a.aiMarked && String(a.studentAnswer || '').trim() !== '';
    });

    // Save part attempt
    const partAttempt = {
      partName: attempt.selectedPart,
      totalMarks: attempt.totalMarks,
      obtainedMarks: attempt.obtainedMarks,
      percentage: attempt.percentage,
      status: hasPendingWritten || aiMarkingErrorMessage ? 'submitted' : 'marked',
      submittedAt: new Date(),
    };

    if (!attempt.partAttempts) {
      attempt.partAttempts = [];
    }

    const existingPart = attempt.partAttempts.find(
      (p) => p.partName === attempt.selectedPart
    );
    if (existingPart) {
      Object.assign(existingPart, partAttempt);
    } else {
      attempt.partAttempts.push(partAttempt);
    }

    attempt.submittedAt = new Date();
    if (hasPendingWritten || aiMarkingErrorMessage) {
      attempt.status = 'pending-review';
      attempt.markingStatus = 'unavailable';
      attempt.markingError = aiMarkingErrorMessage || 'AI marking is temporarily unavailable. Please retry later.';
      attempt.passed = false;
      attempt.grade = null;
    } else {
      attempt.status = 'marked';
      attempt.markingStatus = 'marked';
      attempt.markingError = null;
      attempt.markedAt = new Date();
      if (typeof attempt.calculateGrade === 'function') attempt.calculateGrade();
      else attempt.grade = getAssessmentAttemptModel().calculateGradeFromPercentage?.(attempt.percentage) || null;
      if (typeof attempt.checkPassed === 'function') attempt.checkPassed(assessment.passmark);
      attempt.aiReport = buildAttemptAiReport(attempt);
    }
    await attempt.save();

    // Handle Eligibility logic only after confirmed marking
    if (!hasPendingWritten && !aiMarkingErrorMessage && attempt.passed && assessment?.isEligibilityExam) {
      const UserModel = getModel("User");
      const studentId = attempt.studentId || attempt.student;
      const user = await UserModel.findById(studentId);
      if (user) {
        if (!user.eligibleSubjects) user.eligibleSubjects = [];
        if (!user.eligibleSubjects.includes(assessment.subject)) {
          user.eligibleSubjects.push(assessment.subject);
          if (typeof user.save === "function") await user.save();
          else await UserModel.findByIdAndUpdate(studentId, { eligibleSubjects: user.eligibleSubjects });
          console.log(`User ${studentId} is now eligible for ${assessment.subject}`);
        }
      }
    }

    const isPending = attempt.status === 'pending-review' || attempt.markingStatus === 'unavailable';
    const safeAttemptObj = typeof attempt.toObject === 'function' ? attempt.toObject() : { ...attempt };
    if (Array.isArray(safeAttemptObj.questions)) {
      safeAttemptObj.questions = safeAttemptObj.questions.map((q) => {
        const { correctAnswer, sampleAnswer, modelAnswer, ...rest } = q || {};
        return rest;
      });
    }
    const responsePayload = {
      success: true,
      message: isPending
        ? 'Part submitted. AI marking is temporarily pending — you can retry marking shortly.'
        : 'Part submitted successfully',
      marks: isPending ? null : attempt.obtainedMarks,
      percentage: isPending ? null : Number(attempt.percentage || 0).toFixed(2),
      grade: isPending ? null : attempt.grade || null,
      markingStatus: attempt.markingStatus || (isPending ? 'unavailable' : 'marked'),
      markingPending: isPending,
      retryAvailable: isPending,
      markingError: attempt.markingError || null,
      attempt: safeAttemptObj,
    };

    if (process.env.NODE_ENV !== 'production') {
      responsePayload.debugAnswers = attempt.answers.map(a => ({
        questionId: a.questionId,
        marks: a.marks,
        totalMarks: a.totalMarks,
        aiMarked: a.aiMarked,
        markingStatus: a.markingStatus || null,
        aiProvider: a.aiReport && a.aiReport.provider ? a.aiReport.provider : null,
        aiScoreRaw: a.aiReport && (a.aiReport.score || a.aiReport.totalScore) ? (a.aiReport.score || a.aiReport.totalScore) : null,
      }));
    }

    res.json(responsePayload);
  } catch (error) {
    console.error("Error submitting part:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Get attempt results
 */
exports.getAttemptResults = async (req, res) => {
  try {
    const userId = getNormalizedUserId(req.user);
    const attempt = await getAssessmentAttemptModel().findById(req.params.attemptId);

    if (!attempt) {
      return res.status(404).json({ error: "Attempt not found" });
    }

    if (String(attempt.studentId) !== userId && !isAdminUser(req.user)) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    if (attempt.status === "in-progress") {
      return res.status(409).json({ error: "Results are not available until the attempt is submitted" });
    }

    const assessment = await getStandardAssessmentModel().findById(attempt.assessmentId);

    res.json({
      success: true,
      results: {
        attemptId: attempt._id,
        totalMarks: attempt.totalMarks,
        obtainedMarks: attempt.obtainedMarks,
        percentage: Number(attempt.percentage || 0).toFixed(2),
        grade: attempt.grade,
        passed: attempt.passed,
        passmark: assessment?.passmark ?? 50,
        duration: attempt.duration,
        timeTaken: Math.round((attempt.timeTaken || 0) / 60), // in minutes
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt,
        markingStatus: attempt.markingStatus || null,
        markingError: attempt.markingError ? formatUserFriendlyAiError(attempt.markingError) : null,
        aiReport: attempt.aiReport || null,
        answers: (attempt.answers || []).map((a) => ({
          questionText: a.questionText,
          studentAnswer: a.studentAnswer,
          correctAnswer: a.correctAnswer,
          marks: a.marks,
          totalMarks: a.totalMarks,
          isCorrect: a.isCorrect,
          aiFeedback: a.aiFeedback || null,
          aiReport: a.aiReport || null,
        })),
      },
    });
  } catch (error) {
    console.error("Error fetching results:", error);
    res.status(500).json({ error: safeServerError(error) });
  }
};

/**
 * Get student's past attempts
 */
exports.getStudentAttempts = async (req, res) => {
  try {
    const userId = getNormalizedUserId(req.user);
    const { assessmentId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    const skip = (page - 1) * limit;

    const attempts = await getAssessmentAttemptModel().find({
      assessmentId,
      studentId: userId,
      assessmentType: "standard",
    })
      .skip(skip)
      .limit(limit)
      .sort({ createdAt: -1 })
      .select(
        "obtainedMarks totalMarks percentage passed grade submittedAt createdAt"
      );

    const total = await getAssessmentAttemptModel().countDocuments({
      assessmentId,
      studentId: userId,
      assessmentType: "standard",
    });

    res.json({
      success: true,
      attempts,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit),
      },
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

// Local copy of normalizeQuestionItems used by loaders
const normalizeQuestionItems = (questions = [], bankPath = "") => {
  const seen = new Set();

  const normalizeOptionsAndAnswer = (question) => {
    let options = question.options;
    let correctAnswer = question.correctAnswer ?? question.answer;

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

    if (Array.isArray(options) && typeof correctAnswer === "string" && /^[A-Z]$/.test(correctAnswer.trim().toUpperCase())) {
      const idx = correctAnswer.trim().toUpperCase().charCodeAt(0) - 65;
      if (options[idx] !== undefined) {
        correctAnswer = options[idx];
      }
    }

    return {
      ...question,
      options,
      correctAnswer,
      answer: correctAnswer,
    };
  };

  return questions
    .map((question, index) => {
      const id = String(
        question.questionId || question.id || question._id?.toString() || `${bankPath || "bank"}_${index}`
      ).trim();
      const normalized = {
        ...question,
        questionId: id,
        text: question.text || question.prompt || question.question || question.topic || "",
        sampleAnswer:
          question.sampleAnswer ||
          question.sample_answer ||
          question.sample_answer_summary ||
          question.answer ||
          "",
      };
      return normalizeOptionsAndAnswer(normalized);
    })
    .filter((question) => {
      const dedupeKey = question.questionId || question.text || question.question;
      if (seen.has(dedupeKey)) return false;
      seen.add(dedupeKey);
      return true;
    });
};

// Re-export oral start flow from the legacy assessment controller to ensure parity
try {
  // require lazily to avoid potential circular require at startup
  const legacyAssessmentController = require('./assessmentController');
  if (legacyAssessmentController) {
    if (typeof legacyAssessmentController.startOralAssessment === 'function') {
      exports.startOralAssessment = legacyAssessmentController.startOralAssessment;
    }
    // Admin question CRUD + import tools
    if (typeof legacyAssessmentController.createQuestion === 'function') exports.createQuestion = legacyAssessmentController.createQuestion;
    if (typeof legacyAssessmentController.getQuestions === 'function') exports.getQuestions = legacyAssessmentController.getQuestions;
    if (typeof legacyAssessmentController.updateQuestion === 'function') exports.updateQuestion = legacyAssessmentController.updateQuestion;
    if (typeof legacyAssessmentController.deleteQuestion === 'function') exports.deleteQuestion = legacyAssessmentController.deleteQuestion;
    if (typeof legacyAssessmentController.importQuestionsFromBank === 'function') exports.importQuestionsFromBank = legacyAssessmentController.importQuestionsFromBank;
    // Question-path loaders
    if (typeof legacyAssessmentController.getQuestionsByPath === 'function') exports.getQuestionsByPath = legacyAssessmentController.getQuestionsByPath;
    if (typeof legacyAssessmentController.loadQuestionsFromNewPath === 'function') exports.loadQuestionsFromNewPath = legacyAssessmentController.loadQuestionsFromNewPath;
  }
} catch (e) {
  // ignore if legacy controller cannot be required in some environments
  console.error('standardAssessmentController: unable to re-export startOralAssessment:', e && e.message);
}

// Admin question CRUD + import tools (implemented here to ensure correct model use)
exports.createQuestion = async (req, res) => {
  try {
    const { assessmentId, partName, sectionName, questionData } = req.body;
    if (!assessmentId || !partName || !sectionName || !questionData) {
      return res.status(400).json({ message: 'Missing required fields' });
    }
    const QuestionModel = getModel('Question');
    const question = await QuestionModel.create({
      ...questionData,
      assessmentId,
      partName,
      sectionName,
      questionId: questionData.questionId || `${assessmentId}_${partName}_${sectionName}_${Date.now()}_${Math.random()}`,
    });
    res.status(201).json({ question });
  } catch (error) {
    console.error('Question creation error', error);
    res.status(500).json({ message: 'Unable to create question' });
  }
};

exports.getQuestions = async (req, res) => {
  try {
    const { assessmentId, partName, sectionName } = req.query;
    const filter = {};
    if (assessmentId) filter.assessmentId = assessmentId;
    if (partName) filter.partName = partName;
    if (sectionName) filter.sectionName = sectionName;
    const QuestionModel = getModel('Question');
    const questions = await QuestionModel.find(filter);
    res.json({ questions });
  } catch (error) {
    console.error('Questions fetch error', error);
    res.status(500).json({ message: 'Unable to fetch questions' });
  }
};

exports.updateQuestion = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    const QuestionModel = getModel('Question');
    const question = await QuestionModel.findByIdAndUpdate(id, updateData, { new: true });
    if (!question) return res.status(404).json({ message: 'Question not found' });
    res.json({ question });
  } catch (error) {
    console.error('Question update error', error);
    res.status(500).json({ message: 'Unable to update question' });
  }
};

exports.deleteQuestion = async (req, res) => {
  try {
    const { id } = req.params;
    const QuestionModel = getModel('Question');
    await QuestionModel.findByIdAndDelete(id);
    res.json({ message: 'Question deleted' });
  } catch (error) {
    console.error('Question deletion error', error);
    res.status(500).json({ message: 'Unable to delete question' });
  }
};

exports.importQuestionsFromBank = async (req, res) => {
  try {
    // Delegate to legacy importer which uses the shared loaders
    const legacy = require('./assessmentController');
    if (typeof legacy.importQuestionsFromBank === 'function') {
      return legacy.importQuestionsFromBank(req, res);
    }
    return res.status(500).json({ message: 'Importer not available' });
  } catch (error) {
    console.error('Question import error', error);
    res.status(500).json({ message: 'Unable to import questions' });
  }
};

// Loader copied from legacy controller: load questions from new path structure
exports.loadQuestionsFromNewPath = async (subject, partType, questionCount, sectionOrFiles = []) => {
  try {
    let fileList = [];
    let section = null;

    if (Array.isArray(sectionOrFiles) && sectionOrFiles.length) {
      fileList = sectionOrFiles.map((file) => String(file || "").trim()).filter(Boolean);
    } else if (sectionOrFiles && typeof sectionOrFiles === "object") {
      section = sectionOrFiles;
      fileList = Array.isArray(section.files) && section.files.length
        ? section.files.map((file) => String(file || "").trim()).filter(Boolean)
        : [];
    }

    if (!fileList.length || (fileList.length === 1 && String(fileList[0]).trim().toLowerCase() === "questions.json")) {
      const candidateFiles = section ? getSectionFileCandidates(section) : [];
      fileList = [...new Set([...(fileList || []), ...candidateFiles, "questions.json"])].filter((file) => Boolean(file));
    }

    if (fileList.length > 1) {
      const specificFiles = fileList.filter((file) => String(file).trim().toLowerCase() !== "questions.json");
      if (specificFiles.length) {
        fileList = [...new Set(specificFiles)];
      }
    }

    if (!fileList.length) {
      fileList = ["questions.json"];
    }

    const normalizedType = String(partType || "objective").trim().toLowerCase();
    const questions = await loadQuestionsFromFiles(subject, normalizedType, fileList);

    if (!questions.length) {
      console.warn(`No questions found for subject=${subject}, type=${normalizedType}, files=${JSON.stringify(fileList)}`);
      return [];
    }

    const { shuffleArray } = require("../utils/random");
    const normalized = normalizeQuestionItems(questions, `${subject}/${normalizedType}`);
    if (questionCount && questionCount < normalized.length) {
      return shuffleArray(normalized).slice(0, questionCount);
    }

    return normalized;
  } catch (err) {
    console.error("Error loading questions from new path:", err);
    return [];
  }
};

module.exports = exports;
