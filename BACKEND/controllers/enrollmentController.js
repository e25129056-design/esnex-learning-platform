const mongoose = require("mongoose");
const { getModel } = require("../config/adapter");
const {
  findCourseEnrollmentByContentId,
} = require("../utils/courseEnrollment");
const {
  verifyPaidCourseEnrollmentForUser,
  isCourseFree,
} = require("../middleware/accessMiddleware");

const getEnrollment = () => getModel("Enrollment");
const getCourse = () => getModel("Course");
const getUser = () => getModel("User");
const getPayment = () => getModel("Payment");

const getLessonCount = (course) => {
  if (!course || !Array.isArray(course.sections)) return 0;
  return course.sections.reduce((sum, section) => {
    const lessons = Array.isArray(section.lessons)
      ? section.lessons
      : Array.isArray(section.videos)
        ? section.videos
        : [];
    return sum + lessons.length;
  }, 0);
};

const findLessonCoordinates = (course, lessonId) => {
  if (!course || !Array.isArray(course.sections)) return null;
  for (let sectionIndex = 0; sectionIndex < course.sections.length; sectionIndex += 1) {
    const section = course.sections[sectionIndex];
    const lessons = Array.isArray(section.lessons)
      ? section.lessons
      : Array.isArray(section.videos)
        ? section.videos
        : [];

    for (let lessonIndex = 0; lessonIndex < lessons.length; lessonIndex += 1) {
      const lesson = lessons[lessonIndex];
      if (!lesson) continue;
      const id = lesson._id ? String(lesson._id) : String(lesson);
      if (String(lessonId) === id) {
        return { sectionIndex, lessonIndex };
      }
    }
  }
  return null;
};

const buildProgressResponse = async (enrollment, courseId) => {
  const course = await getCourse().findById(courseId);
  const totalLessons = getLessonCount(course);
  const completedLessons = Array.isArray(enrollment.progress?.completedLessons)
    ? enrollment.progress.completedLessons
    : [];
  const completedCount = completedLessons.length;
  const percentage = totalLessons ? Math.round((completedCount / totalLessons) * 100) : 0;
  const completed = totalLessons > 0 && completedCount >= totalLessons;

  return {
    enrolled: true,
    paymentStatus: enrollment.paymentStatus || "pending",
    accessType: enrollment.accessType,
    validUntil: enrollment.validUntil,
    accessExpiresAt: enrollment.accessExpiresAt || enrollment.validUntil || null,
    progress: {
      completedLessons,
      percentage,
    },
    totalLessons,
    completedCount,
    completed,
    certificateIssuedAt: enrollment.certificateIssuedAt,
  };
};

exports.enrollCourse = async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || "");
    const {
      courseId,
      accessType: requestedAccessType = "full",
      paymentId,
    } = req.body;

    if (!courseId) {
      return res.status(400).json({ message: "Course ID required" });
    }

    const course = await getCourse().findById(courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    let enrollment = await findCourseEnrollmentByContentId({
      courseId,
      studentId: userId,
    });
    const freeCourse = isCourseFree(course);
    let accessType = requestedAccessType === "assessment" ? "assessment" : "full";
    const validUntil = accessType === "assessment"
      ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      : null;

    const Payment = getPayment();
    let verifiedPayment = null;
    let paymentStatus = "pending";
    let paymentMethod = "Manual";
    let paymentAmount = course.price || 0;
    let paymentCurrency = "GMD";
    let resolvedPaymentReference = "";
    let resolvedTransactionId = "";
    let resolvedPaymentDate;

    if (!freeCourse) {
      if (!paymentId) {
        return res.status(402).json({
          message: "Verified payment is required to enroll in this course. Use the canonical payment flow.",
          requiresPayment: true,
        });
      }
      if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        return res.status(400).json({ message: "Invalid paymentId" });
      }
      verifiedPayment = await Payment.findById(paymentId);
      if (
        !verifiedPayment ||
        String(verifiedPayment.studentId) !== userId ||
        verifiedPayment.productType !== "course" ||
        String(verifiedPayment.metadata?.localProductId || verifiedPayment.productId) !== String(courseId) ||
        verifiedPayment.paymentSource !== "Modem Pay" ||
        verifiedPayment.status !== "completed" ||
        verifiedPayment.verificationStatus !== "verified"
      ) {
        return res.status(403).json({
          message: "Payment record is not verified or does not match this enrollment.",
          requiresPayment: true,
        });
      }
      paymentStatus = "paid";
      paymentMethod = verifiedPayment.paymentMethod || "Modem Pay";
      paymentAmount = Number(verifiedPayment.amount) || Number(course.price) || 0;
      paymentCurrency = verifiedPayment.currency || "GMD";
      resolvedPaymentReference = verifiedPayment.paymentId || "";
      resolvedTransactionId = verifiedPayment.transactionId || resolvedPaymentReference;
      resolvedPaymentDate = verifiedPayment.verifiedAt || verifiedPayment.paidAt || new Date();
    } else {
      paymentStatus = "paid";
      paymentMethod = "Free";
      paymentAmount = 0;
      accessType = "full";
      resolvedPaymentReference = `FREE_${userId}_${courseId}`;
      resolvedTransactionId = resolvedPaymentReference;
      resolvedPaymentDate = new Date();
    }

    const User = getUser();
    const user = await User.findById(userId);

    if (enrollment) {
      if (enrollment.paymentStatus === "paid" && accessType === "full") {
        return res.status(400).json({ message: "Already enrolled and paid" });
      }
      enrollment.accessType = accessType;
      enrollment.localCourseId = String(courseId);
      enrollment.paymentStatus = paymentStatus;
      enrollment.paymentId = verifiedPayment?._id || enrollment.paymentId || null;
      enrollment.paymentMethod = paymentMethod;
      enrollment.paymentAmount = paymentAmount;
      enrollment.paymentCurrency = paymentCurrency;
      if (paymentStatus === "paid") {
        enrollment.paymentReference = enrollment.paymentReference || resolvedPaymentReference;
        enrollment.transactionId = enrollment.transactionId || resolvedTransactionId;
        enrollment.paymentDate = enrollment.paymentDate || resolvedPaymentDate;
      }
      enrollment.validUntil = validUntil;
      if (typeof enrollment.save === "function") {
        await enrollment.save();
      } else if (typeof getEnrollment().findByIdAndUpdate === "function") {
        await getEnrollment().findByIdAndUpdate(enrollment._id || enrollment.id || null, {
          accessType: enrollment.accessType,
          paymentStatus: enrollment.paymentStatus,
          paymentId: enrollment.paymentId || null,
          paymentMethod: enrollment.paymentMethod,
          paymentAmount: enrollment.paymentAmount,
          paymentCurrency: enrollment.paymentCurrency,
          paymentReference: enrollment.paymentReference,
          transactionId: enrollment.transactionId,
          paymentDate: enrollment.paymentDate,
          validUntil: enrollment.validUntil,
        });
      }
    } else {
      enrollment = await getEnrollment().create({
        student: userId,
        course: verifiedPayment?.productId || courseId,
        localCourseId: String(courseId),
        accessType,
        paymentStatus,
        accessStatus: "active",
        paymentId: verifiedPayment?._id || null,
        paymentMethod,
        paymentAmount,
        paymentCurrency,
        paymentReference: resolvedPaymentReference,
        transactionId: resolvedTransactionId,
        paymentDate: resolvedPaymentDate,
        validUntil,
        progress: { completedLessons: [], percentage: 0 },
      });

      if (!course.students?.includes(req.user.id)) {
        course.students = [...(course.students || []), req.user.id];
        if (typeof course.save === "function") {
          await course.save();
        } else if (typeof getCourse().findByIdAndUpdate === "function") {
          await getCourse().findByIdAndUpdate(course._id || courseId, { students: course.students });
        }
      }
    }

    if (user && !user.enrolledCourses?.map(String).includes(String(courseId))) {
      const updatedCourses = [...(user.enrolledCourses || []), courseId];
      if (typeof user.save === "function") {
        user.enrolledCourses = updatedCourses;
        await user.save();
      } else if (typeof User.findByIdAndUpdate === "function") {
        await User.findByIdAndUpdate(req.user.id, { enrolledCourses: updatedCourses });
      }
    }

    res.status(201).json({ message: "Enrollment created", enrollment });
  } catch (err) {
    console.error("Enroll error:", err);
    res.status(500).json({ message: "Server error" });
  }
};

exports.handlePayment = async (req, res) => {
  try {
    const { courseId, accessType = "full", paymentId } = req.body;

    if (!courseId) {
      return res.status(400).json({ message: "Course ID required" });
    }

    const course = await getCourse().findById(courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    const validUntil = accessType === "assessment"
      ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      : null;

    const Payment = getPayment();
    let verifiedPayment = null;
    if (!isCourseFree(course)) {
      if (!paymentId) {
        return res.status(402).json({
          message: "Payment is required to complete enrollment. Use the verified payment flow.",
          requiresPayment: true,
        });
      }
      if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        return res.status(400).json({ message: "Invalid paymentId" });
      }
      verifiedPayment = await Payment.findById(paymentId);
      if (!verifiedPayment || String(verifiedPayment.studentId) !== String(req.user.id) || verifiedPayment.productType !== "course" || String(verifiedPayment.metadata?.localProductId || verifiedPayment.productId) !== String(courseId) || verifiedPayment.paymentSource !== "Modem Pay" || verifiedPayment.status !== "completed" || verifiedPayment.verificationStatus !== "verified") {
        return res.status(403).json({ message: "Payment record is not verified or does not match this course." });
      }
    }

    let enrollment = await findCourseEnrollmentByContentId({
      courseId,
      studentId: req.user.id,
    });
    const resolvedAmount = verifiedPayment ? verifiedPayment.amount : course.price || 0;
    const paymentReference = verifiedPayment ? verifiedPayment.paymentId : enrollment?.paymentReference || `ESNEX_${req.user.id}_${courseId}_${Date.now()}`;
    const transactionId = verifiedPayment ? (verifiedPayment.transactionId || paymentReference) : paymentReference;

    if (enrollment) {
      enrollment.localCourseId = String(courseId);
      enrollment.paymentStatus = verifiedPayment ? "paid" : enrollment.paymentStatus;
      enrollment.accessType = accessType;
      enrollment.validUntil = validUntil;
      enrollment.paymentMethod = verifiedPayment ? verifiedPayment.paymentMethod : enrollment.paymentMethod || "Manual";
      enrollment.paymentAmount = resolvedAmount;
      enrollment.paymentCurrency = enrollment.paymentCurrency || "GMD";
      enrollment.paymentDate = verifiedPayment ? verifiedPayment.verifiedAt || new Date() : enrollment.paymentDate;
      enrollment.paymentReference = paymentReference;
      enrollment.transactionId = transactionId;
      enrollment.paymentId = verifiedPayment?._id || enrollment.paymentId || null;
      enrollment.deviceInfo = enrollment.deviceInfo || {};
      enrollment.auditLogs = Array.isArray(enrollment.auditLogs) ? enrollment.auditLogs : [];
      if (verifiedPayment) {
        enrollment.auditLogs.push({
          event: "payment_verified",
          details: `Verified payment applied for course ${course.title}`,
          createdAt: new Date(),
        });
      }
      if (typeof enrollment.save === "function") {
        await enrollment.save();
      } else if (typeof getEnrollment().findByIdAndUpdate === "function") {
        await getEnrollment().findByIdAndUpdate(enrollment._id || enrollment?.id || null, {
          paymentStatus: enrollment.paymentStatus,
          accessType: enrollment.accessType,
          validUntil: enrollment.validUntil,
          paymentMethod: enrollment.paymentMethod,
          paymentAmount: enrollment.paymentAmount,
          paymentCurrency: enrollment.paymentCurrency,
          paymentDate: enrollment.paymentDate,
          paymentReference: enrollment.paymentReference,
          transactionId: enrollment.transactionId,
          paymentId: enrollment.paymentId,
          deviceInfo: enrollment.deviceInfo,
          auditLogs: enrollment.auditLogs,
        });
      }
    } else {
      enrollment = await getEnrollment().create({
        student: req.user.id,
        course: verifiedPayment?.productId || courseId,
        localCourseId: String(courseId),
        paymentStatus: verifiedPayment ? "paid" : "pending",
        accessType,
        validUntil,
        paymentMethod: verifiedPayment ? verifiedPayment.paymentMethod : "Manual",
        paymentAmount: resolvedAmount,
        paymentCurrency: "GMD",
        paymentDate: verifiedPayment ? (verifiedPayment.verifiedAt || new Date()) : undefined,
        paymentReference,
        transactionId,
        paymentId: verifiedPayment?._id || null,
        progress: { completedLessons: [], percentage: 0 },
        auditLogs: [
          {
            event: verifiedPayment ? "payment_verified" : "payment_pending",
            details: verifiedPayment ? `Verified course payment created for ${course.title}` : `Payment pending for ${course.title}`,
            createdAt: new Date(),
          },
        ],
      });
    }

    if (!course.students?.map(String).includes(String(req.user.id))) {
      course.students = [...(course.students || []), req.user.id];
      if (typeof course.save === "function") {
        await course.save();
      } else if (typeof getCourse().findByIdAndUpdate === "function") {
        await getCourse().findByIdAndUpdate(course._id || courseId, { students: course.students });
      }
    }

    const User = getUser();
    const user = await User.findById(req.user.id);
    if (user && !user.enrolledCourses?.map(String).includes(String(courseId))) {
      const updatedCourses = [...(user.enrolledCourses || []), courseId];
      if (typeof user.save === "function") {
        user.enrolledCourses = updatedCourses;
        await user.save();
      } else if (typeof User.findByIdAndUpdate === "function") {
        await User.findByIdAndUpdate(req.user.id, { enrolledCourses: updatedCourses });
      }
    }

    res.json({ message: "Payment confirmed", enrollment, paymentId: verifiedPayment?._id || null });
  } catch (err) {
    console.error("Payment error:", err);
    res.status(500).json({ message: "Server error processing payment" });
  }
};

exports.getMyCourses = async (req, res) => {
  try {
    const Enrollment = getEnrollment();
    const CourseModel = getCourse();
    const studentId = req.user?.id || req.user?._id;

    if (!studentId) {
      return res.json([]);
    }

    let enrollments = [];
    console.log('[getMyCourses] studentId:', studentId);
    console.log('[getMyCourses] Enrollment.find type:', typeof Enrollment.find);
    try {
      enrollments = await Enrollment.find({ student: studentId }).populate({
        path: "course",
        model: CourseModel,
        strictPopulate: false,
      });
    } catch (populateError) {
      console.warn("Populate course failed for my-courses, falling back to unpopulated results:", populateError?.message || populateError);
      enrollments = await Enrollment.find({ student: studentId });
    }

    const normalized = (Array.isArray(enrollments) ? enrollments : []).map((enrollment) => {
      const safeEnrollment = enrollment && typeof enrollment.toObject === "function" ? enrollment.toObject() : (enrollment || {});
      const course = safeEnrollment.course || enrollment?.course || null;
      const courseId =
        safeEnrollment.localCourseId ||
        course?._id ||
        safeEnrollment.courseId ||
        course ||
        null;

      return {
        ...safeEnrollment,
        courseId,
        course: course && typeof course === "object" ? course : null,
      };
    });

    res.json(normalized);
  } catch (err) {
    console.error("Get my courses error:", err && err.stack ? err.stack : err);
    res.status(500).json({ message: "Server error" });
  }
};

exports.getCourseProgress = async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || "");
    const course = await getCourse().findById(req.params.courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    let enrollment = await findCourseEnrollmentByContentId({
      courseId: req.params.courseId,
      studentId: userId,
    });
    
    // For free courses, if no enrollment exists, treat them as enrolled for access purposes.
    if (!enrollment && isCourseFree(course)) {
      const totalLessons = getLessonCount(course);
      return res.json({
        enrolled: true,
        isFreeAccess: true,
        paymentStatus: "paid",
        accessType: "full",
        progress: { completedLessons: [], percentage: 0 },
        totalLessons,
        completedCount: 0,
        completed: false
      });
    }

    if (!enrollment) {
      return res.json({ enrolled: false, progress: { completedLessons: [], percentage: 0 }, totalLessons: 0, completedCount: 0, completed: false });
    }

    if (!isCourseFree(course)) {
      const accessCheck = await verifyPaidCourseEnrollmentForUser({
        userId,
        courseId: req.params.courseId,
        course,
      });
      if (!accessCheck.allowed) {
        return res.json({
          enrolled: false,
          requiresPayment: true,
          expired: Boolean(accessCheck.expired),
          paymentStatus: enrollment.paymentStatus || "pending",
          progress: { completedLessons: [], percentage: 0 },
          totalLessons: 0,
          completedCount: 0,
          completed: false,
        });
      }
    }

    const response = await buildProgressResponse(enrollment, req.params.courseId);
    res.json(response);
  } catch (err) {
    console.error("Get course progress error:", err);
    res.status(500).json({ message: "Server error" });
  }
};

exports.getUserAccessFlags = async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || "");
    const Enrollment = getEnrollment();
    const AssessmentEnrollment = getModel("AssessmentEnrollment");

    const allCourseEnrollments = await Enrollment.find({ student: userId });
    const now = new Date();
    const paidCourseEnrollments = (Array.isArray(allCourseEnrollments) ? allCourseEnrollments : []).filter((item) => {
      if (item.paymentStatus !== "paid") return false;
      if (item.accessStatus === "revoked" || item.accessStatus === "expired") return false;
      const expiry = item.accessExpiresAt || item.validUntil;
      if (expiry && now > new Date(expiry)) return false;
      return true;
    });

    const allAssessmentEnrollments = await AssessmentEnrollment.find({ studentId: userId, accessGranted: true });
    const activeAssessmentEnrollments = (Array.isArray(allAssessmentEnrollments) ? allAssessmentEnrollments : []).filter((item) => {
      const expiry = item.accessExpiresAt || item.expiryDate;
      if (expiry && now > new Date(expiry)) return false;
      return item.accessStatus !== "revoked" && item.status !== "expired";
    });

    const enrolledCourseIds = paidCourseEnrollments.flatMap((item) =>
      [item.localCourseId, item.course].filter(Boolean).map(String),
    );
    const enrolledAssessmentIds = activeAssessmentEnrollments.map((item) => String(item.assessmentId));

    res.json({
      isEnrolledCourse: enrolledCourseIds.length > 0,
      isEnrolledAssessment: enrolledAssessmentIds.length > 0,
      enrolledCourseIds,
      enrolledAssessmentIds,
    });
  } catch (err) {
    console.error("Get access flags error:", err);
    res.status(500).json({ message: "Server error" });
  }
};

exports.updateLessonProgress = async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || "");
    const { sectionIndex, lessonIndex, lessonId, completed } = req.body;
    const course = await getCourse().findById(req.params.courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    let coords = null;
    if (lessonId) {
      coords = findLessonCoordinates(course, lessonId);
    }
    if (!coords) {
      if (typeof sectionIndex !== "number" || typeof lessonIndex !== "number") {
        return res.status(400).json({ message: "Lesson ID or section/lesson index required" });
      }
      coords = { sectionIndex, lessonIndex };
    }

    let enrollment = await findCourseEnrollmentByContentId({
      courseId: req.params.courseId,
      studentId: userId,
    });
    
    const freeCourse = isCourseFree(course);
    // Auto-enroll for free courses if tracking progress and not already enrolled
    if (!enrollment && freeCourse) {
      const Enrollment = getEnrollment();
      enrollment = await Enrollment.create({
        student: userId,
        course: req.params.courseId,
        accessType: "full",
        paymentStatus: "paid",
        accessStatus: "active",
        paymentMethod: "Free",
        paymentAmount: 0,
        progress: { completedLessons: [], percentage: 0 },
      });

      if (!course.students?.map(String).includes(userId)) {
        course.students = [...(course.students || []), userId];
        await getCourse().findByIdAndUpdate(course._id, { students: course.students });
      }
      const User = getUser();
      const user = await User.findById(userId);
      if (user && !user.enrolledCourses?.map(String).includes(String(course._id))) {
        const updatedCourses = [...(user.enrolledCourses || []), course._id];
        await User.findByIdAndUpdate(userId, { enrolledCourses: updatedCourses });
      }
    }

    if (!enrollment) {
      return res.status(403).json({ message: "Verified enrollment required before tracking progress", requiresPayment: true });
    }

    if (!freeCourse) {
      const accessCheck = await verifyPaidCourseEnrollmentForUser({
        userId,
        courseId: req.params.courseId,
        course,
      });
      if (!accessCheck.allowed) {
        return res.status(accessCheck.status || 403).json({
          message: accessCheck.message || "Verified paid enrollment is required to track progress.",
          requiresPayment: true,
        });
      }
    }

    const existingLessons = Array.isArray(enrollment.progress?.completedLessons)
      ? enrollment.progress.completedLessons
      : [];

    const resolvedLessonId = lessonId || (coords.lessonId ? String(coords.lessonId) : null);

    const completedLessons = existingLessons.filter((item) => {
      if (resolvedLessonId && item.lessonId) {
        return String(item.lessonId) !== String(resolvedLessonId);
      }
      return !(item.sectionIndex === coords.sectionIndex && item.lessonIndex === coords.lessonIndex);
    });

    if (completed) {
      const newEntry = {
        completedAt: new Date(),
        lessonId: lessonId || null,
        sectionIndex: coords.sectionIndex,
        lessonIndex: coords.lessonIndex,
      };
      completedLessons.push(newEntry);
    }

    const totalLessons = getLessonCount(course);
    const percentage = totalLessons ? Math.round((completedLessons.length / totalLessons) * 100) : 0;

    enrollment.progress = {
      completedLessons,
      percentage,
    };

    if (percentage === 100 && !enrollment.certificateIssuedAt && (freeCourse || enrollment.paymentStatus === "paid")) {
      enrollment.certificateIssuedAt = new Date();
    }

    await enrollment.save();
    const response = await buildProgressResponse(enrollment, req.params.courseId);
    res.json(response);
  } catch (err) {
    console.error("Update lesson progress error:", err);
    res.status(500).json({ message: "Server error" });
  }
};