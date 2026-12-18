const crypto = require("crypto");
const { getModel } = require("../config/adapter");

const getUser = () => getModel("User");
const getCourse = () => getModel("Course");
const getEnrollment = () => getModel("Enrollment");
const getCertificate = () => getModel("Certificate");

const getFrontendUrl = () => {
  const configuredUrl = String(process.env.FRONTEND_URL || "").trim();
  if (configuredUrl) return configuredUrl.replace(/\/+$/, "");
  return "http://localhost:3000";
};

const isValidIdentifier = (value) => {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return true;
};

const generateCertificateId = async () => {
  const Certificate = getCertificate();
  const base = `CERT-${new Date().getFullYear()}-`;
  let token = crypto.randomBytes(8).toString("hex").toUpperCase();
  let certificateId = `${base}${token}`;

  while (await Certificate.findOne({ certificateId })) {
    token = crypto.randomBytes(8).toString("hex").toUpperCase();
    certificateId = `${base}${token}`;
  }

  return certificateId;
};

exports.issueCertificate = async (req, res) => {
  try {
    const {
      studentId,
      courseId,
      note,
      qrDetails,
      studentName: providedStudentName,
      courseName: providedCourseName,
      issuedDate: providedIssuedDate,
      studentEmail: providedStudentEmail,
      manualIssuance: manualIssuanceRaw,
    } = req.body;

    const manualIssuance =
      manualIssuanceRaw === true ||
      manualIssuanceRaw === "true" ||
      manualIssuanceRaw === 1 ||
      manualIssuanceRaw === "1" ||
      (req.user && (req.user.roleString === "admin" || (req.user.role && String(req.user.role).toLowerCase().includes("admin"))));

    console.log("Certificate issue request:", {
      studentId,
      courseId,
      manualIssuance,
      studentName: providedStudentName,
      courseName: providedCourseName,
      studentEmail: providedStudentEmail,
    });

    if (!studentId || !courseId) {
      return res.status(400).json({ message: "Student and course are required" });
    }

    if (!isValidIdentifier(studentId) || !isValidIdentifier(courseId)) {
      return res.status(400).json({ message: "Invalid student or course ID" });
    }

    const User = getUser();
    const Course = getCourse();
    const Enrollment = getEnrollment();
    const Certificate = getCertificate();

    const student = await User.findById(studentId);
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (course.certificateEnabled === false && !manualIssuance) {
      return res.status(400).json({ message: "Certificates are not enabled for this course" });
    }

    const enrollment = await Enrollment.findOne({ student: studentId, course: courseId });
    const isFreeCourse = Boolean(course.isFree || !course.price || Number(course.price) <= 0);

    if (!enrollment && !manualIssuance) {
      return res.status(404).json({ message: "Course enrollment not found for this student" });
    }

    if (!isFreeCourse && !manualIssuance) {
      if (!enrollment || enrollment.paymentStatus !== "paid") {
        return res.status(403).json({ message: "Paid and verified course enrollment is required for certificate issuance" });
      }
    }

    if (enrollment) {
      const progress = enrollment.progress && typeof enrollment.progress.percentage === "number" ? enrollment.progress.percentage : 0;
      if (progress < (course.certificateConfig?.minCompletion || 100) && !manualIssuance) {
        return res.status(400).json({ message: `Student has not met minimum course completion (${course.certificateConfig?.minCompletion || 100}%)` });
      }
    }

    // Exam Eligibility Check
    if (!manualIssuance && course.certificateEnabled) {
      const StandardAssessment = getModel("StandardAssessment");
      const AssessmentAttempt = getModel("AssessmentAttempt");

      const eligibilityExams = await StandardAssessment.find({
        linkedCourses: courseId,
        isEligibilityExam: true,
        status: "published"
      });

      if (eligibilityExams.length > 0) {
        const examIds = eligibilityExams.map(e => e._id);
        const bestAttempt = await AssessmentAttempt.findOne({
          studentId,
          assessmentId: { $in: examIds },
          status: { $in: ["marked", "completed"] }
        }).sort({ percentage: -1 });

        const minScore = course.certificateConfig?.minScore || 50;
        if (!bestAttempt || bestAttempt.percentage < minScore) {
          return res.status(400).json({ 
            message: "Student has not passed the eligibility exam required for this certificate.",
            requiredScore: minScore,
            currentBest: bestAttempt ? bestAttempt.percentage : 0
          });
        }
      }
    }

    const existingCertificate = await Certificate.findOne({ student: studentId, course: courseId });
    if (existingCertificate) {
      return res.status(409).json({ message: "Certificate already issued for this student and course" });
    }

    const issuedByUser = await User.findById(req.user.id);
    const issuedByName = issuedByUser?.name || "ESNex Learning Admin";
    const certificateId = await generateCertificateId();
    const issuedDate = new Date();
    const verificationUrl = `${getFrontendUrl()}/verify-certificate/${certificateId}`;
    const finalStudentName = providedStudentName || student.name;
    const finalCourseName = providedCourseName || course.title;
    const finalIssuedDate = providedIssuedDate ? new Date(providedIssuedDate) : issuedDate;
    const finalStudentEmail = providedStudentEmail || student.email;

    const generatedQrDetails = [
      "ESNex Learning CERTIFICATE",
      "",
      `Certificate ID: ${certificateId}`,
      `Student: ${finalStudentName}`,
      `Course: ${finalCourseName}`,
      `Issued Date: ${finalIssuedDate.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`,
      "Status: Valid",
      "",
      `Verification: ${verificationUrl}`,
    ].join("\n");

    const verificationData = {
      certificateId,
      studentName: finalStudentName,
      course: finalCourseName,
      issueDate: finalIssuedDate.toISOString().split("T")[0],
      status: "Valid",
      verificationUrl,
      qrDetails: qrDetails || generatedQrDetails,
    };

    const certificate = await Certificate.create({
      certificateId,
      student: student._id,
      studentName: finalStudentName,
      studentEmail: finalStudentEmail,
      course: course._id,
      courseName: finalCourseName,
      issuedBy: issuedByUser?._id || null,
      issuedByName,
      issuedDate: finalIssuedDate,
      status: "Valid",
      template: "Premium Corporate",
      verificationData,
      note: note || "",
    });

    res.status(201).json({ certificate });
  } catch (err) {
    console.error("Issue certificate error:", err);
    res.status(500).json({ message: "Server error issuing certificate" });
  }
};

exports.listCertificates = async (req, res) => {
  try {
    const Certificate = getCertificate();
    const certificates = await Certificate.find().sort({ issuedDate: -1 });
    res.json({ certificates });
  } catch (err) {
    console.error("List certificates error:", err);
    res.status(500).json({ message: "Server error listing certificates" });
  }
};

exports.getCertificateById = async (req, res) => {
  try {
    const Certificate = getCertificate();
    const certificate = await Certificate.findById(req.params.id);
    if (!certificate) {
      return res.status(404).json({ message: "Certificate not found" });
    }
    const requesterId = String(req.user?.id || req.user?._id || "");
    const roleValue = String(req.user?.roleString || req.user?.role || "").toLowerCase();
    const isAdmin = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"].includes(roleValue);
    const certOwnerId = String(certificate.student?._id || certificate.student || "");
    if (!isAdmin && certOwnerId !== requesterId) {
      return res.status(403).json({ message: "Not authorized to view this certificate" });
    }
    res.json({ certificate });
  } catch (err) {
    console.error("Get certificate error:", err);
    res.status(500).json({ message: "Server error fetching certificate" });
  }
};

exports.revokeCertificate = async (req, res) => {
  try {
    const Certificate = getCertificate();
    const certificate = await Certificate.findById(req.params.id);
    if (!certificate) {
      return res.status(404).json({ message: "Certificate not found" });
    }
    certificate.status = "Revoked";
    certificate.verificationData = {
      ...certificate.verificationData,
      status: "Revoked",
    };
    await certificate.save();
    res.json({ certificate });
  } catch (err) {
    console.error("Revoke certificate error:", err);
    res.status(500).json({ message: "Server error revoking certificate" });
  }
};

exports.getEligibleIssuance = async (req, res) => {
  try {
    const Enrollment = getEnrollment();
    const Certificate = getCertificate();
    const StandardAssessment = getModel("StandardAssessment");
    const AssessmentAttempt = getModel("AssessmentAttempt");

    // Fetch all enrollments with any progress to filter manually
    const enrollments = await Enrollment.find({ "progress.percentage": { $gt: 0 } })
      .populate("student", "name email")
      .populate("course", "title certificateEnabled certificateConfig");

    const eligible = [];

    for (const enrollment of enrollments) {
      if (!enrollment.course || !enrollment.course.certificateEnabled) {
        continue;
      }
      
      const course = enrollment.course;
      const isFreeCourse = Boolean(course.isFree || !course.price || Number(course.price) <= 0);
      if (!isFreeCourse && enrollment.paymentStatus !== "paid") {
        continue;
      }
      const studentId = enrollment.student?._id || enrollment.student;
      if (!studentId) continue;
      const courseId = course._id;

      // 1. Check if already issued
      const alreadyIssued = await Certificate.findOne({ student: studentId, course: courseId });
      if (alreadyIssued) {
        continue;
      }

      // 2. Check course progress
      const minComp = course.certificateConfig?.minCompletion || 100;
      const progress = enrollment.progress?.percentage || 0;
      if (progress < minComp) {
        continue;
      }

      // 3. Check exam eligibility if there are eligibility exams
      const eligibilityExams = await StandardAssessment.find({
        linkedCourses: courseId,
        isEligibilityExam: true,
        status: "published"
      });

      let examScore = null;
      let examPassed = true;

      if (eligibilityExams.length > 0) {
        const examIds = eligibilityExams.map(e => e._id);
        const bestAttempt = await AssessmentAttempt.findOne({
          studentId,
          assessmentId: { $in: examIds },
          status: { $in: ["marked", "completed"] }
        }).sort({ percentage: -1 });

        const minScore = course.certificateConfig?.minScore || 50;
        examScore = bestAttempt ? bestAttempt.percentage : 0;
        if (!bestAttempt || bestAttempt.percentage < minScore) {
          examPassed = false;
        }
      }

      if (examPassed) {
        eligible.push({
          enrollmentId: enrollment._id,
          studentId: studentId,
          studentName: enrollment.student.name,
          studentEmail: enrollment.student.email,
          courseId: courseId,
          courseName: course.title,
          progress: progress,
          minRequiredProgress: minComp,
          examScore: examScore,
          minRequiredScore: course.certificateConfig?.minScore || 50,
          issuedDate: enrollment.updatedAt || enrollment.createdAt,
        });
      }
    }

    res.json({ eligible });
  } catch (err) {
    console.error("Eligible certificates error:", err);
    res.status(500).json({ message: "Server error checking eligible certificates" });
  }
};

exports.verifyCertificate = async (req, res) => {
  try {
    const Certificate = getCertificate();
    const certificate = await Certificate.findOne({ certificateId: req.params.certificateId });
    if (!certificate) {
      return res.status(404).json({ message: "Certificate not found" });
    }
    const plain = certificate.toObject ? certificate.toObject() : certificate;
    const publicCertificate = {
      certificateId: plain.certificateId,
      studentName: plain.studentName,
      courseName: plain.courseName,
      issuedDate: plain.issuedDate,
      issuedByName: plain.issuedByName,
      status: plain.status,
      template: plain.template,
      verificationData: plain.verificationData
        ? {
            certificateId: plain.verificationData.certificateId || plain.certificateId,
            studentName: plain.verificationData.studentName || plain.studentName,
            course: plain.verificationData.course || plain.courseName,
            issueDate: plain.verificationData.issueDate,
            status: plain.verificationData.status || plain.status,
            verificationUrl: plain.verificationData.verificationUrl,
          }
        : undefined,
    };
    res.json({ certificate: publicCertificate });
  } catch (err) {
    console.error("Verify certificate error:", err);
    res.status(500).json({ message: "Server error verifying certificate" });
  }
};

exports.getMyCertificates = async (req, res) => {
  try {
    const Certificate = getCertificate();
    const certificates = await Certificate.find({ student: req.user.id }).sort({ issuedDate: -1 });
    res.json({ certificates });
  } catch (err) {
    console.error("Get my certificates error:", err);
    res.status(500).json({ message: "Server error fetching your certificates" });
  }
};

exports.getMyTranscript = async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || "");
    const User = getUser();
    const Enrollment = getEnrollment();
    const Course = getCourse();
    const Certificate = getCertificate();
    const AssessmentAttempt = getModel("AssessmentAttempt");
    const Assessment = getModel("Assessment");

    const [student, enrollments, certificates, attempts] = await Promise.all([
      User.findById(userId),
      Enrollment.find({ student: userId }),
      Certificate.find({ student: userId }),
      AssessmentAttempt.find({ studentId: userId }),
    ]);

    const enrollmentArr = Array.isArray(enrollments) ? enrollments : [];
    const certArr = Array.isArray(certificates) ? certificates : [];
    const attemptArr = Array.isArray(attempts)
      ? attempts.filter((a) => ["submitted", "marked", "completed", "pending-review"].includes(a.status))
      : [];

    const gradeFromScore = (pct) => {
      if (pct >= 85) return { grade: "A", remark: "Excellent" };
      if (pct >= 70) return { grade: "B", remark: "Very Good" };
      if (pct >= 55) return { grade: "C", remark: "Good" };
      if (pct >= 45) return { grade: "D", remark: "Pass" };
      return { grade: "F", remark: "Needs Review" };
    };

    const rows = [];

    for (const enr of enrollmentArr) {
      const courseId = String(enr.course?._id || enr.course || "");
      const courseObj = enr.course?.title ? enr.course : await Course.findById(courseId);
      const pct = Number(enr.progress?.percentage || 0);
      const cert = certArr.find((c) => String(c.course) === courseId);
      const { grade, remark } = cert
        ? { grade: "A", remark: "Certified" }
        : pct >= 50
        ? gradeFromScore(pct)
        : { grade: "In Progress", remark: `${Math.round(pct)}% Complete` };
      rows.push({
        id: `course-${courseId}`,
        title: courseObj?.title || "Course",
        type: "Course",
        score: Math.round(pct),
        grade,
        status: cert ? "Certified" : remark,
        date: cert?.issuedDate || enr.updatedAt || enr.createdAt,
      });
    }

    for (const att of attemptArr) {
      const aId = String(att.assessmentId || "");
      const assessmentObj = aId ? await Assessment.findById(aId).catch(() => null) : null;
      const pct = Math.round(Number(att.percentage || 0));
      const { grade, remark } = gradeFromScore(pct);
      rows.push({
        id: `attempt-${att._id}`,
        title: assessmentObj?.name || assessmentObj?.title || "Assessment",
        type: "Assessment",
        score: pct,
        grade,
        status: remark,
        date: att.submittedAt || att.updatedAt || att.createdAt,
      });
    }

    const safeStudent = student?.toObject ? student.toObject() : student;
    res.json({
      student: {
        id: userId,
        name: safeStudent?.name || "Student",
        email: safeStudent?.email || "",
        studentCode: `ESNEX-${String(userId).slice(-6).toUpperCase()}`,
      },
      records: rows.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)),
      certificates: certArr,
    });
  } catch (err) {
    console.error("Get transcript error:", err);
    res.status(500).json({ message: "Server error loading academic transcript" });
  }
};
