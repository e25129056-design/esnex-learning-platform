const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
const { getModel } = require("../config/adapter");
const crypto = require("crypto");
const axios = require("axios");
const ModemPay = require("modem-pay");
const { buildModemPayUrls, isPublicHttpsUrl } = require("../utils/modemPayUrls");
const { sanitizeEnvValue } = require("../utils/envSanitizer");
const {
  getAssessmentPrice,
  isFreeAssessment,
  isGlobalAssessment,
} = require("../utils/assessmentPricing");

const getEnrollment = () => getModel("Enrollment");
const getUser = () => getModel("User");
const getCourse = () => getModel("Course");
const getAssessmentEnrollment = () => getModel("AssessmentEnrollment");
const getAssessment = () => getModel("Assessment");
const getPayment = () => getModel("Payment");

const PAYMENT_SOURCES = ["Modem Pay"];
const PAYMENT_METHODS = ["Modem Pay"];

const calculateTransactionFee = (amount) => {
  const numeric = Number(amount || 0);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 0;
  }
  return Math.max(1, Math.ceil(numeric * 0.01));
};

const generatePaymentId = (studentId, productType, productId) => {
  const shortId = crypto.randomBytes(6).toString("hex").toUpperCase();
  return `ESNEX-${String(productType || "PAY").toUpperCase()}-${shortId}`;
};

const createAuditLog = (event, details) => ({ event, details, createdAt: new Date() });

const selectPaymentSecrets = (query) =>
  query && typeof query.select === "function"
    ? query.select("+providerIntentSecret +paymentUrl")
    : query;

const normalizeCurrencyCode = (c) => {
  if (!c) return "";
  const u = String(c).trim().toUpperCase();
  if (u === "D" || u === "DALASI" || u === "GMD") return "GMD";
  return u;
};

/**
 * Canonical Modem Pay amount & currency validator shared by provider verification,
 * return verification, and webhook verification. Accepts either an exact major-unit
 * match (within 0.01) or an exact 100x minor-unit (bututs) representation.
 */
const normalizeModemPayAmount = ({
  receivedAmount,
  expectedAmount,
  receivedCurrency,
  expectedCurrency,
} = {}) => {
  const rec = Number(receivedAmount);
  const exp = Number(expectedAmount);
  const recCurr = normalizeCurrencyCode(receivedCurrency);
  const expCurr = normalizeCurrencyCode(expectedCurrency);

  if (!Number.isFinite(rec) || rec <= 0 || !Number.isFinite(exp) || exp <= 0) {
    return { ok: false, code: "invalid_amount", reason: "Invalid payment amount" };
  }
  if (!recCurr || !expCurr) {
    return { ok: false, code: "missing_currency", reason: "Missing payment currency" };
  }
  if (recCurr !== expCurr) {
    return {
      ok: false,
      code: "currency_mismatch",
      reason: `Currency mismatch: received ${recCurr}, expected ${expCurr}`,
    };
  }

  if (Math.abs(rec - exp) <= 0.01) {
    return { ok: true, normalizedAmount: exp, rawAmount: rec, currency: expCurr, unit: "major" };
  }

  // Exact minor-unit (100x bututs) match only when expected >= 1 and received >= 100
  if (exp >= 1 && rec >= 100 && Math.abs(rec / 100 - exp) <= 0.01) {
    return { ok: true, normalizedAmount: exp, rawAmount: rec, currency: expCurr, unit: "minor" };
  }

  const candidate = rec >= 100 && rec > exp * 10 ? rec / 100 : rec;
  return {
    ok: false,
    code: "amount_mismatch",
    reason: `Amount mismatch: received ${candidate}, expected ${exp}`,
  };
};

const escapeCsvCell = (value) => {
  let str = value === null || value === undefined ? "" : String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

const findPayment = async ({ paymentId, transactionId, gatewayReference, paymentRef, studentId } = {}) => {
  const Payment = getPayment();
  const normalizedStudentId = studentId ? String(studentId).trim() : null;
  const normalizedPaymentId = paymentId ? String(paymentId).trim() : "";
  const normalizedTransactionId = transactionId ? String(transactionId).trim() : "";
  const normalizedGatewayReference = gatewayReference ? String(gatewayReference).trim() : "";
  const normalizedPaymentRef = paymentRef ? String(paymentRef).trim() : "";

  const candidateQueries = [];
  if (normalizedPaymentId) candidateQueries.push({ paymentId: normalizedPaymentId });
  if (normalizedTransactionId) candidateQueries.push({ transactionId: normalizedTransactionId });
  if (normalizedGatewayReference) candidateQueries.push({ gatewayReference: normalizedGatewayReference });
  if (normalizedPaymentRef) candidateQueries.push({ paymentId: normalizedPaymentRef });

  const isSameStudent = (payment) =>
    !normalizedStudentId ||
    String(payment.studentId || "") === normalizedStudentId ||
    String(payment.student_id || "") === normalizedStudentId;

  for (const query of candidateQueries) {
    const payment = await selectPaymentSecrets(Payment.findOne(query));
    if (!payment || !isSameStudent(payment)) continue;
    return payment;
  }

  if (normalizedStudentId && normalizedPaymentId) {
    const directMatch = await selectPaymentSecrets(
      Payment.findOne({ paymentId: normalizedPaymentId, studentId: normalizedStudentId }),
    );
    if (directMatch) return directMatch;
  }

  return null;
};

const resolveProductInfo = async (productType, productId) => {
  try {
    if (productType === "course") {
      const CourseModel = getCourse();
      let course = null;
      if (CourseModel) {
        console.log(`[resolveProductInfo] CourseModel available. hasFindById=${typeof CourseModel.findById==='function'} hasFindOne=${typeof CourseModel.findOne==='function'}`);
        if (typeof CourseModel.findById === 'function') {
          course = await CourseModel.findById(productId);
          console.log('[resolveProductInfo] CourseModel.findById result:', !!course);
        }
        if (!course && typeof CourseModel.findOne === 'function') {
          course = await CourseModel.findOne({ _id: productId }) || await CourseModel.findOne({ id: productId }) || await CourseModel.findOne({ name: productId });
          console.log('[resolveProductInfo] CourseModel.findOne fallback result:', !!course);
        }
      }
      return course ? { productName: course.title || course.name || "Course", productTypeRef: "Course", productModel: course } : null;
    }
    if (productType === "assessment") {
      const AssessmentModel = getAssessment();
      let assessment = null;
      if (AssessmentModel) {
        console.log(`[resolveProductInfo] AssessmentModel available. hasFindById=${typeof AssessmentModel.findById==='function'} hasFindOne=${typeof AssessmentModel.findOne==='function'}`);
        if (typeof AssessmentModel.findById === 'function') {
          assessment = await AssessmentModel.findById(productId);
          console.log('[resolveProductInfo] AssessmentModel.findById result:', !!assessment);
        }
        if (!assessment && typeof AssessmentModel.findOne === 'function') {
          assessment = await AssessmentModel.findOne({ _id: productId })
            || await AssessmentModel.findOne({ id: productId })
            || await AssessmentModel.findOne({ name: productId });
          console.log('[resolveProductInfo] AssessmentModel.findOne fallback result:', !!assessment);
        }
      }
      return assessment ? { productName: assessment.name || assessment.title || "Assessment", productTypeRef: "Assessment", productModel: assessment } : null;
    }
  } catch (error) {
    // Invalid ID format or lookup error should simply bubble as not found
    console.warn(`resolveProductInfo lookup failed for ${productType} ${productId}:`, error.message);
  }
  // As a last resort, attempt to read from file-based mock data so separate mock-only processes
  // (which write into BACKEND/collections/*.json) can still be resolved by the running server.
  try {
    const dataDir = path.join(__dirname, '..', 'collections');
    const fallbackLog = `[resolveProductInfo] fallback file check for ${productType} ${productId} at ${dataDir}`;
    console.log(fallbackLog);
    if (productType === 'assessment') {
      const primaryFile = path.join(dataDir, 'assessments.json');
      const standardFile = path.join(dataDir, 'standard-assessments.json');
      const primary = fs.existsSync(primaryFile) ? JSON.parse(fs.readFileSync(primaryFile, 'utf8')) : [];
      const standard = fs.existsSync(standardFile) ? JSON.parse(fs.readFileSync(standardFile, 'utf8')) : [];
      const merged = [...primary, ...standard];
      const found = merged.find((a) => String(a._id) === String(productId));
      if (found) {
        const msg = `[resolveProductInfo] found in file-based assessments.json ${found._id}`;
        console.log(msg);
        return { productName: found.name || found.title || 'Assessment', productTypeRef: 'Assessment', productModel: found };
      }
    }
    if (productType === 'course') {
      const file = path.join(dataDir, 'courses.json');
      const list = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
      const found = list.find((c) => String(c._id) === String(productId));
      if (found) {
        const msg = `[resolveProductInfo] found in file-based courses.json ${found._id}`;
        console.log(msg);
        return { productName: found.title || found.name || 'Course', productTypeRef: 'Course', productModel: found };
      }
    }
  } catch (err) {
    // ignore file-read errors
  }
  return null;
};

const formatPayment = (payment) => {
  if (!payment) return null;
  return {
    paymentId: payment.paymentId,
    studentId: payment.studentId,
    studentName: payment.studentName,
    email: payment.email,
    productType: payment.productType,
    productId: payment.productId,
    productName: payment.productName,
    courseTitle: payment.productName,
    courseSubject: payment.productType,
    amount: payment.amount,
    amountPaid: payment.amount,
    paymentDate: payment.verifiedAt || payment.createdAt,
    currency: payment.currency,
    paymentMethod: payment.paymentMethod,
    paymentSource: payment.paymentSource,
    transactionId: payment.transactionId,
    paymentReference: payment.paymentId,
    gatewayReference: payment.gatewayReference,
    status: payment.status,
    paymentStatus: payment.status,
    verificationStatus: payment.verificationStatus,
    paymentError: payment.paymentError || "",
    receiptNumber: payment.receiptNumber,
    receiptUrl: payment.receiptUrl,
    approvedBy: payment.approvedBy,
    approvedAt: payment.approvedAt,
    approvalReason: payment.approvalReason,
    allowRepurchase: payment.allowRepurchase,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
    verifiedAt: payment.verifiedAt,
    paidAt: payment.paidAt,
    accessStatus: payment.accessStatus,
    accessStartDate: payment.accessStartDate,
    accessExpiresAt: payment.accessExpiresAt,
    auditLogs: payment.auditLogs || [],
    metadata: payment.metadata || {},
  };
};

const createCourseEnrollment = async (payment) => {
  const Enrollment = getEnrollment();
  const User = getUser();
  const localCourseId = String(payment.metadata?.localProductId || payment.productId);
  let enrollment =
    (await Enrollment.findOne({
      student: payment.studentId,
      localCourseId,
    })) ||
    (await Enrollment.findOne({
      student: payment.studentId,
      course: payment.productId,
    }));
  const accessStartDate = payment.verifiedAt || new Date();
  const accessExpiresAt = addMonths(accessStartDate, 7);

  const paymentMeta = {
    localCourseId,
    paymentStatus: "paid",
    paymentId: payment._id,
    paymentReference: payment.paymentId,
    transactionId: payment.transactionId || payment.gatewayReference || payment.paymentId,
    paymentMethod: payment.paymentMethod,
    paymentAmount: payment.amount,
    paymentCurrency: payment.currency,
    paymentDate: accessStartDate,
    accessType: "full",
    accessStartDate,
    accessExpiresAt,
    accessStatus: "active",
    validUntil: accessExpiresAt,
    auditLogs: [createAuditLog("payment_verified", `Payment completed for course ${payment.productName}. Access granted until ${accessExpiresAt.toISOString()}`)],
  };

  if (enrollment) {
    Object.assign(enrollment, paymentMeta);
    enrollment.paymentStatus = "paid";
    if (typeof enrollment.save === "function") {
      await enrollment.save();
    } else {
      await Enrollment.findByIdAndUpdate(enrollment._id || enrollment.id, paymentMeta);
      enrollment = await Enrollment.findById(enrollment._id || enrollment.id);
    }
  } else {
    enrollment = await Enrollment.create({
      student: payment.studentId,
      course: payment.productId,
      progress: { completedLessons: [] },
      ...paymentMeta,
    });
  }

  const user = await User.findById(payment.studentId);
  if (user) {
    const enrolledCourseIds = Array.isArray(user.enrolledCourses) ? user.enrolledCourses.map(String) : [];
    if (!enrolledCourseIds.includes(localCourseId)) {
      user.enrolledCourses = [...(user.enrolledCourses || []), localCourseId];
      if (typeof user.save === "function") {
        await user.save();
      } else {
        await User.findByIdAndUpdate(user._id || user.id, { enrolledCourses: user.enrolledCourses });
      }
    }
  }

  return enrollment;
};

const createAssessmentEnrollment = async (payment) => {
  const AssessmentEnrollmentModel = getAssessmentEnrollment();
  const metadata = payment.metadata || {};
  // Use the verification timestamp as the start of the monthly period. This
  // ensures idempotency: repeated verifications for the same payment do not
  // keep extending access unintentionally.
  const accessStartDate = payment.verifiedAt ? new Date(payment.verifiedAt) : new Date();
  const accessExpiresAt = new Date(accessStartDate.getTime() + 30 * 24 * 60 * 60 * 1000);

  const subscriptionType = payment.paymentSource === "Admin Granted" || payment.amount === 0 ? "free" : "monthly";

  const assessmentId = payment.productId;
  const localAssessmentId = String(
    metadata.localProductId || payment.productId,
  );
  const studentId = payment.studentId;

  // Load any existing enrollment for this student + assessment
  let existing =
    (await AssessmentEnrollmentModel.findOne({
      localAssessmentId,
      studentId,
    })) ||
    (await AssessmentEnrollmentModel.findOne({ assessmentId, studentId }));

  // If an existing enrollment is found, reconcile it with the verified payment
  if (existing) {

    existing.accessGranted = true;
    existing.localAssessmentId = localAssessmentId;
    existing.paymentId = payment._id;
    existing.paymentDate = accessStartDate;
    existing.paidAt = accessStartDate;
    existing.paymentStatus = "paid";
    existing.paymentReference = payment.paymentId;
    existing.transactionId = payment.transactionId || payment.gatewayReference || payment.paymentId;
    existing.paymentMethod = payment.paymentMethod;
    existing.paymentAmount = payment.amount;
    existing.paymentCurrency = payment.currency;
    existing.subscriptionType = subscriptionType;
    existing.subscriptionStatus = "active";
    existing.accessStatus = "active";
    existing.accessStartDate = accessStartDate;
    existing.accessExpiresAt = accessExpiresAt;
    existing.expiryDate = accessExpiresAt;
    existing.validUntil = accessExpiresAt;
    existing.accessType = "assessment";

    if (typeof existing.save === "function") {
      await existing.save();
    } else {
      await AssessmentEnrollmentModel.findByIdAndUpdate(existing._id || existing.id, existing);
      existing = await AssessmentEnrollmentModel.findById(existing._id || existing.id);
    }
    console.log(`[PAYMENT->ENROLL] Reconciled existing assessment enrollment for student=${studentId} assessment=${assessmentId} id=${existing._id || existing.id}`);
    return existing;
  }

  // No existing enrollment -> create a new one
  const createPayload = {
    assessmentId: assessmentId,
    localAssessmentId,
    studentId: studentId,
    accessGranted: true,
    paymentId: payment._id,
    paymentDate: accessStartDate,
    paidAt: accessStartDate,
    paymentStatus: "paid",
    paymentReference: payment.paymentId,
    transactionId: payment.transactionId || payment.gatewayReference || payment.paymentId,
    paymentMethod: payment.paymentMethod,
    paymentAmount: payment.amount,
    paymentCurrency: payment.currency,
    subscriptionType,
    subscriptionStatus: "active",
    accessStatus: "active",
    accessStartDate,
    accessExpiresAt,
    expiryDate: accessExpiresAt,
    validUntil: accessExpiresAt,
    accessType: "assessment",
  };

  const created = await AssessmentEnrollmentModel.create(createPayload);
  console.log(`[PAYMENT->ENROLL] Created assessment enrollment for student=${studentId} assessment=${assessmentId} id=${created._id || created.id}`);
  return created;
};

const inFlightCompletions = new Map();

const completePayment = async (payment, options = {}) => {
  if (!payment || payment.status !== "completed" || payment.verificationStatus !== "verified") {
    return null;
  }

  const paymentKey = String(payment._id || payment.paymentId || "");
  if (!paymentKey) return null;

  if (inFlightCompletions.has(paymentKey)) {
    return inFlightCompletions.get(paymentKey);
  }

  const runCompletion = async () => {
    const PaymentModel = getPayment();
    let claimed = null;
    let claimedAtomic = false;

    if (typeof PaymentModel.findOneAndUpdate === "function") {
      claimed = await PaymentModel.findOneAndUpdate(
        {
          _id: payment._id,
          status: "completed",
          verificationStatus: "verified",
          completionProcessed: { $ne: true },
          "metadata.completionProcessed": { $ne: true },
        },
        {
          $set: {
            completionProcessed: true,
            "metadata.completionProcessed": true,
          },
        },
        { new: true },
      );
      if (!claimed) {
        return await PaymentModel.findById(payment._id);
      }
      claimedAtomic = true;
    } else {
      const current = await PaymentModel.findById(payment._id);
      if (!current) return null;
      if (current.completionProcessed || current.metadata?.completionProcessed) {
        return current;
      }
      current.completionProcessed = true;
      current.metadata = { ...(current.metadata || {}), completionProcessed: true };
      claimed = current;
    }

    try {
      if (!claimed.metadata) {
        claimed.metadata = {};
      }

      if (claimed.productType === "course") {
        const enrollment = await createCourseEnrollment(claimed);
        claimed.metadata.enrollmentId = enrollment._id || enrollment.id;
      } else if (claimed.productType === "assessment") {
        const assessmentEnrollment = await createAssessmentEnrollment(claimed);
        claimed.metadata.assessmentEnrollmentId = assessmentEnrollment._id || assessmentEnrollment.id;
      }

      claimed.completionProcessed = true;
      claimed.metadata.completionProcessed = true;
      claimed.auditLogs = Array.isArray(claimed.auditLogs) ? claimed.auditLogs : [];
      claimed.auditLogs.push(createAuditLog("payment_enrollment_processed", `Enrollment ensured for ${claimed.productType}`));

      const accessAnchorDate = claimed.verifiedAt ? new Date(claimed.verifiedAt) : new Date();
      claimed.accessStartDate = accessAnchorDate;
      claimed.accessExpiresAt =
        claimed.productType === "course"
          ? addMonths(accessAnchorDate, 7)
          : new Date(accessAnchorDate.getTime() + 30 * 24 * 60 * 60 * 1000);
      claimed.accessStatus = "active";

      if (typeof claimed.save === "function") {
        await claimed.save();
      } else if (typeof PaymentModel.findByIdAndUpdate === "function") {
        await PaymentModel.findByIdAndUpdate(claimed._id, {
          completionProcessed: true,
          metadata: claimed.metadata,
          auditLogs: claimed.auditLogs,
          accessStartDate: claimed.accessStartDate,
          accessExpiresAt: claimed.accessExpiresAt,
          accessStatus: claimed.accessStatus,
        });
      }

      if (claimed.metadata && claimed.metadata.assessmentEnrollmentId) {
        console.log(`[COMPLETE_PAYMENT] assessmentEnrollmentId=${claimed.metadata.assessmentEnrollmentId}`);
      }
      return claimed;
    } catch (err) {
      if (claimedAtomic && typeof PaymentModel.findByIdAndUpdate === "function") {
        await PaymentModel.findByIdAndUpdate(payment._id, {
          $set: { completionProcessed: false, "metadata.completionProcessed": false },
        }).catch(() => {});
      }
      throw err;
    }
  };

  const promise = runCompletion().finally(() => {
    inFlightCompletions.delete(paymentKey);
  });
  inFlightCompletions.set(paymentKey, promise);
  return promise;
};

// Payment API Configuration
const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;
const PAYSTACK_PUBLIC_KEY = process.env.PAYSTACK_PUBLIC_KEY;
const PAYSTACK_API_URL = process.env.PAYSTACK_API_URL || "https://api.paystack.co";
const PAYSTACK_CALLBACK_URL = process.env.PAYSTACK_CALLBACK_URL || (
  process.env.NODE_ENV === "production"
    ? process.env.FRONTEND_URL
      ? `${String(process.env.FRONTEND_URL).trim().replace(/\/+$/, "")}/payment/return`
      : ""
    : "http://localhost:3000/payment/return"
);

const WAVE_API_KEY = process.env.WAVE_API_KEY;
const WAVE_WEBHOOK_SECRET = process.env.WAVE_WEBHOOK_SECRET;
const WAVE_API_URL = process.env.WAVE_API_URL || "https://api.wave.co/charges";

const IS_PRODUCTION = String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
const rawModemPayKey = sanitizeEnvValue(process.env.MODEM_PAY_API_KEY, "MODEM_PAY_API_KEY");
const isPlaceholderKey = (val) =>
  !val || /^(your_|replace_|change_me|placeholder|test_key_here)/i.test(val);
const MODEM_PAY_API_KEY = isPlaceholderKey(rawModemPayKey) ? "" : rawModemPayKey;

const rawModemPayApiUrl = sanitizeEnvValue(process.env.MODEM_PAY_API_URL, "MODEM_PAY_API_URL");
const MODEM_PAY_API_URL =
  (rawModemPayApiUrl ? rawModemPayApiUrl.replace(/\/+$/, "").replace(/\/v1$/i, "") : "") ||
  "https://api.modempay.com";

const rawModemPayWebhookSecret = sanitizeEnvValue(
  process.env.MODEM_PAY_WEBHOOK_SECRET,
  "MODEM_PAY_WEBHOOK_SECRET",
);
const isPlaceholderWebhookSecret = (val) =>
  !val || /^(replace_with_|your_|placeholder|change_me)/i.test(String(val).trim());
const MODEM_PAY_WEBHOOK_SECRET = isPlaceholderWebhookSecret(rawModemPayWebhookSecret)
  ? ""
  : rawModemPayWebhookSecret;

const REQUESTED_MODEM_PAY_SANDBOX =
  sanitizeEnvValue(process.env.MODEM_PAY_SANDBOX, "MODEM_PAY_SANDBOX").toLowerCase() === "true";
const SANDBOX_MISCONFIGURED_IN_PRODUCTION = IS_PRODUCTION && REQUESTED_MODEM_PAY_SANDBOX;
const HAS_LIVE_SECRET_KEY = /^sk_live_/i.test(MODEM_PAY_API_KEY);
const SANDBOX_OVERRIDDEN_BY_LIVE_KEY =
  !IS_PRODUCTION && REQUESTED_MODEM_PAY_SANDBOX && HAS_LIVE_SECRET_KEY;
// Production environments and sk_live_ keys must never verify or run as sandbox/test mode.
const MODEM_PAY_SANDBOX =
  IS_PRODUCTION || HAS_LIVE_SECRET_KEY ? false : REQUESTED_MODEM_PAY_SANDBOX;
const INVALID_LIVE_KEY_IN_PRODUCTION =
  IS_PRODUCTION && Boolean(MODEM_PAY_API_KEY) && /^(?:sk_test_|pk_test_|pk_live_)/i.test(MODEM_PAY_API_KEY);
const INVALID_API_URL_IN_PRODUCTION = IS_PRODUCTION && !isPublicHttpsUrl(MODEM_PAY_API_URL);

if (SANDBOX_OVERRIDDEN_BY_LIVE_KEY) {
  console.warn(
    "Modem Pay configuration notice: sk_live_ key detected while MODEM_PAY_SANDBOX=true. Enforcing live mode so real payments match provider verification.",
  );
}

const MODEM_PAY_CLIENT =
  MODEM_PAY_API_KEY &&
  !SANDBOX_MISCONFIGURED_IN_PRODUCTION &&
  !INVALID_LIVE_KEY_IN_PRODUCTION &&
  !INVALID_API_URL_IN_PRODUCTION
    ? new ModemPay(MODEM_PAY_API_KEY, { maxRetries: 1, timeout: 15 })
    : null;
if (MODEM_PAY_CLIENT && MODEM_PAY_API_URL) {
  MODEM_PAY_CLIENT.paymentIntents.apiURL = MODEM_PAY_API_URL;
}
// The official SDK supports webhook verification without an API key.
const MODEM_PAY_WEBHOOK_CLIENT = new ModemPay();

const addMonths = (date, months) => {
  const d = new Date(date);
  const m = d.getMonth();
  const y = d.getFullYear();
  // Standard JS Date.setMonth handles year wrapping automatically
  d.setMonth(m + months);
  
  // If the result month is not what we expect (e.g. Jan 31 + 1 month -> March 2)
  // we roll back to the last day of the previous month
  const expectedMonth = (m + months) % 12;
  if (d.getMonth() !== (expectedMonth < 0 ? expectedMonth + 12 : expectedMonth)) {
    d.setDate(0);
  }
  return d;
};

if (SANDBOX_MISCONFIGURED_IN_PRODUCTION) {
  console.error("Modem Pay misconfiguration: MODEM_PAY_SANDBOX=true is not allowed when NODE_ENV=production. Live checkout is blocked.");
} else if (INVALID_LIVE_KEY_IN_PRODUCTION) {
  console.error("Modem Pay misconfiguration: A test or publishable key cannot be used in production live mode. Provide the live secret MODEM_PAY_API_KEY.");
} else if (INVALID_API_URL_IN_PRODUCTION) {
  console.error("Modem Pay misconfiguration: MODEM_PAY_API_URL must be a public HTTPS URL in production.");
} else if (MODEM_PAY_API_KEY) {
  console.log(`Modem Pay credentials configured (${MODEM_PAY_SANDBOX ? "sandbox/test" : "live"} mode).`);
  if (!MODEM_PAY_SANDBOX && !MODEM_PAY_WEBHOOK_SECRET) {
    console.warn("Modem Pay live mode active without MODEM_PAY_WEBHOOK_SECRET configured; set MODEM_PAY_WEBHOOK_SECRET in Render before processing live payments.");
  }
} else {
  console.warn("Modem Pay is not configured. Checkout and independent verification will remain unavailable; payments will not be simulated.");
}

const maybePopulate = (query, path, select) => {
  if (query && typeof query.populate === "function") {
    return query.populate(path, select);
  }
  return query;
};

const maybePopulateMany = (query, fields) => {
  if (query && typeof query.populate === "function") {
    let q = query;
    fields.forEach(({ path, select }) => {
      q = q.populate(path, select);
    });
    return q;
  }
  return query;
};

const buildCoursePaymentQuery = (query) => {
  const filter = buildAdminPaymentQuery(query);
  if (query.courseId && mongoose.Types.ObjectId.isValid(query.courseId)) {
    filter.course = query.courseId;
  }
  return filter;
};

const buildAssessmentPaymentQuery = (query) => {
  const filter = buildAdminPaymentQuery(query);
  if (query.courseId && mongoose.Types.ObjectId.isValid(query.courseId)) {
    filter.assessmentId = query.courseId;
  }
  return filter;
};

const findPaymentRecordByReference = async (reference) => {
  let enrollment = await getEnrollment().findOne({ paymentReference: reference });
  if (!enrollment) {
    enrollment = await getAssessmentEnrollment().findOne({ paymentReference: reference });
  }
  return enrollment;
};

const normalizeEnrollment = (enrollment) => {
  const student = enrollment.student || enrollment.studentId || {};
  const product = enrollment.course || enrollment.assessmentId || {};
  const isAssessment = Boolean(enrollment.assessmentId);
  const courseId = enrollment.course?._id || enrollment.course || undefined;
  const assessmentId = isAssessment ? (enrollment.assessmentId?._id || enrollment.assessmentId) : undefined;

  return {
    enrollmentId: enrollment._id,
    studentName: student?.name || "Unknown",
    studentEmail: student?.email || "",
    courseTitle: product?.title || product?.name || "Unknown",
    courseSubject: product?.subject || "",
    productType: isAssessment ? "Assessment" : "Course",
    amountPaid: enrollment.paymentAmount || product?.price || 0,
    paymentMethod: enrollment.paymentMethod || "Manual",
    transactionId: enrollment.transactionId || enrollment.paymentReference || "",
    paymentReference: enrollment.paymentReference || "",
    paymentStatus: enrollment.paymentStatus || (enrollment.paymentReference ? "paid" : "pending"),
    paymentDate: enrollment.paymentDate || enrollment.createdAt,
    validUntil: enrollment.validUntil || enrollment.expiryDate,
    accessType: enrollment.accessType || (isAssessment ? "assessment" : "full"),
    createdAt: enrollment.createdAt,
    paymentCurrency: enrollment.paymentCurrency || "GMD",
    paymentError: enrollment.paymentError || "",
    refundReference: enrollment.refundReference || "",
    deviceInfo: enrollment.deviceInfo || {},
    auditLogs: Array.isArray(enrollment.auditLogs) ? enrollment.auditLogs : [],
    courseId,
    assessmentId,
  };
};

/**
 * Initialize Payment - Create Wave Payment Session
 */
exports.initiatePayment = async (req, res) => {
  try {
    const {
      productType,
      productId: productIdBody,
      courseId,
      assessmentId,
      amount,
      currency = "GMD",
      email,
      firstName,
      lastName,
      paymentSource = "Modem Pay",
      paymentMethod = "Modem Pay",
      allowRepurchase = false,
      idempotencyKey,
    } = req.body;
    const userId = req.user.id;
    const productId = productIdBody || courseId || assessmentId;
    const resolvedProductType = productType
      || (assessmentId ? "assessment" : courseId ? "course" : undefined);
    const customerEmail = email || req.user.email;

    const normalizeCurrency = (c) => {
      if (!c) return "GMD";
      const u = String(c).trim().toUpperCase();
      if (u === "D" || u === "DALASI" || u === "GMD") return "GMD";
      return u;
    };
    const requestedCurrency = normalizeCurrency(currency);
    console.log("[PAYMENT INITIATE] Request received for authenticated user and product.");

    if (!resolvedProductType || !productId || !customerEmail) {
      return res.status(400).json({
        success: false,
        message: "productType, productId, and email are required",
      });
    }

    if (!["course", "assessment"].includes(resolvedProductType)) {
      return res.status(400).json({
        success: false,
        message: "productType must be either 'course' or 'assessment'",
      });
    }

    if (typeof amount !== "undefined" && (!Number.isFinite(Number(amount)) || Number(amount) < 0)) {
      return res.status(400).json({
        success: false,
        message: "amount must be a non-negative number",
      });
    }

    if (!PAYMENT_SOURCES.includes(paymentSource) || !PAYMENT_METHODS.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment source or payment method",
      });
    }

    const productInfo = await resolveProductInfo(resolvedProductType, productId);
    // If the product was found in file-based fallback but the server is running
    // with a live MongoDB connection, create a corresponding Mongo document
    // so subsequent operations (which expect ObjectId references) succeed.
    let importedAssessment = null;
    let importedCourse = null;
    try {
      const isMongooseConnected = mongoose.connection && mongoose.connection.readyState > 0;
      const isMongooseDocument = Boolean(productInfo?.productModel?.$__);
      const wasLocalContent = Boolean(productInfo?.productModel) && !isMongooseDocument;

      // Import assessments into Mongo when running with a real DB
      if (wasLocalContent && isMongooseConnected && resolvedProductType === "assessment") {
        const AssessmentModel =
          mongoose.models.Assessment || require("../models/Assessment").Assessment;
        const fileModel = productInfo.productModel;
        const createPayload = {
          name: fileModel.name || fileModel.title || `Imported ${resolvedProductType}`,
          title: fileModel.title || fileModel.name,
          price: fileModel.price || fileModel.amount || 0,
          duration: fileModel.duration,
          totalMarks: fileModel.totalMarks,
          status: fileModel.status || 'published',
          visibility: typeof fileModel.visibility !== 'undefined' ? fileModel.visibility : true,
          subject: fileModel.subject,
          type: fileModel.type || 'global',
        };
        try {
          importedAssessment = await AssessmentModel.create(createPayload);
          const msg = `[INITIATE_PAYMENT] Imported file-based ${resolvedProductType} ${String(productId)} into mongo as ${importedAssessment._id}`;
          console.log(msg);
          productInfo.productModel = importedAssessment;
          productInfo.productName = productInfo.productName || importedAssessment.name || importedAssessment.title;
        } catch (err) {
          const warn = `[INITIATE_PAYMENT] Failed to import file-based ${resolvedProductType} ${String(productId)} into mongo: ${err && err.message}`;
          console.warn(warn);
        }
      }

      // Import courses into Mongo similarly, to avoid ObjectId cast errors
      if (wasLocalContent && isMongooseConnected && resolvedProductType === "course") {
        const CourseModel =
          mongoose.models.Course || require("../models/Courses");
        const fileModel = productInfo.productModel;
        const createPayload = {
            title: fileModel.title || fileModel.name || `Imported ${resolvedProductType}`,
            description: fileModel.description || fileModel.desc || `Imported ${resolvedProductType} from file`,
            name: fileModel.name || fileModel.title,
            price: fileModel.price || fileModel.amount || 0,
            currency: fileModel.currency || 'GMD',
            category: fileModel.category || undefined,
            status: fileModel.status || 'published',
            visibility: typeof fileModel.visibility !== 'undefined' ? fileModel.visibility : true,
            subject: fileModel.subject || 'General Subjects',
            instructor: {
              name: (fileModel.instructor && fileModel.instructor.name) || fileModel.instructorName || 'Imported Instructor',
              avatar: (fileModel.instructor && fileModel.instructor.avatar) || fileModel.instructorAvatar || '',
              userId: (fileModel.instructor && fileModel.instructor.userId) || undefined,
            },
            sections: fileModel.sections || [],
          };
        try {
          importedCourse = await CourseModel.create(createPayload);
          const msg = `[INITIATE_PAYMENT] Imported file-based ${resolvedProductType} ${String(productId)} into mongo as ${importedCourse._id}`;
          console.log(msg);
          productInfo.productModel = importedCourse;
          productInfo.productName = productInfo.productName || importedCourse.title || importedCourse.name;
        } catch (err) {
          const warn = `[INITIATE_PAYMENT] Failed to import file-based ${resolvedProductType} ${String(productId)} into mongo: ${err && err.message}`;
          console.warn(warn);
        }
      }
    } catch (e) {
      // ignore
    }

    const finalProductId = importedAssessment ? String(importedAssessment._id) : (importedCourse ? String(importedCourse._id) : productId);
    if (!productInfo) {
      try {
        const dbg = `[INITIATE_PAYMENT] resolveProductInfo failed for ${resolvedProductType} ${productId}`;
        console.warn(dbg);
        const dataDir = path.join(__dirname, '..', 'data');
        const primaryFile = path.join(dataDir, 'assessments.json');
        if (fs.existsSync(primaryFile)) {
          const arr = JSON.parse(fs.readFileSync(primaryFile, 'utf8'));
          const sample = arr.slice(-5).map(a=>a._id).join(',');
          const msg = `[INITIATE_PAYMENT] file assessments sample last5: ${sample}`;
        }
      } catch (e) {}
      return res.status(404).json({
        success: false,
        message: `${resolvedProductType.charAt(0).toUpperCase() + resolvedProductType.slice(1)} not found`,
      });
    }

    // The server owns price calculation; the submitted amount is only a consistency check.
    let expectedAmount;
    let resolvedCurrency;
    try {
      const product = productInfo.productModel;
      const globalAssessment =
        resolvedProductType === "assessment" && isGlobalAssessment(product);
      const priceOnRecord = globalAssessment
        ? getAssessmentPrice(product)
        : Number(product?.price ?? product?.amount ?? 0);

      if (
        resolvedProductType === "assessment" &&
        isFreeAssessment(product)
      ) {
        return res.status(400).json({
          success: false,
          message: "This assessment does not require payment",
        });
      }
      if (
        resolvedProductType === "course" &&
        (product?.isFree === true || !Number.isFinite(priceOnRecord) || priceOnRecord <= 0)
      ) {
        return res.status(400).json({
          success: false,
          message: "This course does not require payment",
        });
      }

      resolvedCurrency = normalizeCurrency(
        globalAssessment ? "GMD" : product?.currency || "GMD",
      );
      if (resolvedCurrency !== "GMD") {
        return res.status(400).json({
          success: false,
          message: "Modem Pay checkout requires currency GMD (Gambian Dalasi)",
        });
      }
      if (requestedCurrency !== resolvedCurrency) {
        return res.status(400).json({
          success: false,
          message: "Currency does not match the product currency (GMD)",
        });
      }

      const transactionFee = globalAssessment
        ? 0
        : calculateTransactionFee(priceOnRecord);
      expectedAmount = priceOnRecord + transactionFee;
      if (!Number.isFinite(expectedAmount) || expectedAmount <= 0) {
        return res.status(400).json({
          success: false,
          message: "Product price is invalid",
        });
      }

      if (typeof amount !== "undefined" && Number(amount) !== expectedAmount) {
        return res.status(400).json({
          success: false,
          message: "Amount does not match the server-calculated product price",
        });
      }
      if (resolvedCurrency === "GMD" && expectedAmount < 10) {
        return res.status(400).json({ success: false, message: "Modem Pay requires a minimum payment of 10 GMD" });
      }
    } catch (err) {
      return res.status(400).json({ success: false, message: "Unable to validate product price" });
    }

    // Debug finalProductId to diagnose ObjectId casting issues

    // Use the resolved product type (from request body fallback) when checking existing access
    const EnrollmentModel = getEnrollment();
    const AssessmentEnrollmentModel = getAssessmentEnrollment();
    const now = new Date();
    
    let existingProductAccess = null;
    if (resolvedProductType === "course") {
      existingProductAccess = await EnrollmentModel.findOne({ 
        student: userId, 
        course: finalProductId, 
        paymentStatus: "paid",
        $or: [
          { accessExpiresAt: { $gt: now } },
          { validUntil: { $gt: now } },
          { accessExpiresAt: { $exists: false }, validUntil: { $exists: false } } // Legacy active
        ]
      });
    } else {
      existingProductAccess = await AssessmentEnrollmentModel.findOne({ 
        studentId: userId, 
        assessmentId: finalProductId, 
        accessGranted: true, 
        subscriptionStatus: "active",
        $or: [
          { accessExpiresAt: { $gt: now } },
          { expiryDate: { $gt: now } },
          { accessExpiresAt: { $exists: false }, expiryDate: { $exists: false } } // Legacy active
        ]
      });
    }

    if (existingProductAccess && !allowRepurchase) {
      if (
        resolvedProductType === "assessment" &&
        isGlobalAssessment(productInfo.productModel)
      ) {
        const linkedPayment = existingProductAccess.paymentId
          ? await getPayment().findById(existingProductAccess.paymentId)
          : existingProductAccess.paymentReference
            ? await getPayment().findOne({
                paymentId: existingProductAccess.paymentReference,
              })
            : null;
        const hasVerifiedProviderPayment = Boolean(
          linkedPayment &&
            linkedPayment.status === "completed" &&
            linkedPayment.verificationStatus === "verified" &&
            linkedPayment.paymentSource === "Modem Pay" &&
            String(linkedPayment.studentId) === String(userId) &&
            linkedPayment.productType === "assessment" &&
            String(linkedPayment.productId) === String(finalProductId) &&
            Number(linkedPayment.amount) === getAssessmentPrice(productInfo.productModel),
        );
        if (!hasVerifiedProviderPayment) existingProductAccess = null;
      }
    }

    if (existingProductAccess && !allowRepurchase) {
      return res.status(400).json({
        success: false,
        message: `You already have access to this ${resolvedProductType}`,
      });
    }

    // Never create a pending payment row when production live configuration is invalid or missing.
    if (SANDBOX_MISCONFIGURED_IN_PRODUCTION) {
      return res.status(503).json({
        success: false,
        message: "Sandbox/Test mode cannot be enabled in production. Set MODEM_PAY_SANDBOX=false and configure live Modem Pay credentials.",
      });
    }
    if (INVALID_LIVE_KEY_IN_PRODUCTION) {
      return res.status(503).json({
        success: false,
        message: "A Modem Pay test or publishable key cannot be used in production live mode. Configure your live secret MODEM_PAY_API_KEY.",
      });
    }
    if (INVALID_API_URL_IN_PRODUCTION) {
      return res.status(503).json({
        success: false,
        message: "MODEM_PAY_API_URL must be a public HTTPS URL in production.",
      });
    }
    if (!MODEM_PAY_CLIENT) {
      return res.status(503).json({
        success: false,
        message: "Payment provider (Modem Pay) is not configured. Please contact the administrator.",
      });
    }
    if (IS_PRODUCTION && !MODEM_PAY_WEBHOOK_SECRET) {
      return res.status(503).json({
        success: false,
        message: "Live payment webhook secret (MODEM_PAY_WEBHOOK_SECRET) is not configured.",
      });
    }

    // Validate live callback configuration before consuming an idempotency key
    // or creating a payment record. Sandbox mode may return to localhost.
    const urlPreflight = buildModemPayUrls({
      paymentId: "configuration-check",
      frontendBase: sanitizeEnvValue(process.env.FRONTEND_URL, "FRONTEND_URL"),
      requestOrigin: req.get ? req.get("origin") : "",
      requestReferer: req.get ? req.get("referer") : "",
      requestProtocol: req.protocol || "http",
      requestHost: req.get ? req.get("host") : "localhost",
      configuredReturnBase: sanitizeEnvValue(process.env.MODEM_PAY_RETURN_URL, "MODEM_PAY_RETURN_URL"),
      configuredCancelBase: sanitizeEnvValue(process.env.MODEM_PAY_CANCEL_URL, "MODEM_PAY_CANCEL_URL"),
      configuredWebhook: sanitizeEnvValue(process.env.MODEM_PAY_WEBHOOK_URL, "MODEM_PAY_WEBHOOK_URL"),
      sandbox: MODEM_PAY_SANDBOX,
    });
    if (urlPreflight.missingLiveConfiguration) {
      return res.status(503).json({
        success: false,
        message: "Live payment checkout is not configured. The administrator must set public HTTPS Modem Pay return, cancel, and webhook URLs.",
      });
    }

    const currentModeLabel = MODEM_PAY_SANDBOX ? "sandbox" : "live";
    const Payment = getPayment();
    if (idempotencyKey) {
      const existingPayment = await selectPaymentSecrets(
        Payment.findOne({
          studentId: userId,
          productType: resolvedProductType,
          productId: finalProductId,
          idempotencyKey,
        }),
      );
      if (existingPayment) {
        const existingMode = existingPayment.metadata?.mode || currentModeLabel;
        if (
          existingPayment.status !== "pending" ||
          !existingPayment.paymentUrl ||
          Number(existingPayment.amount) !== expectedAmount ||
          String(existingPayment.currency || "").toUpperCase() !== resolvedCurrency ||
          existingMode !== currentModeLabel
        ) {
          return res.status(409).json({
            success: false,
            message: "This payment session is no longer active. Start a new payment attempt.",
          });
        }
        return res.status(200).json({
          success: true,
          message: "Existing payment session returned",
          data: {
            ...formatPayment(existingPayment),
            paymentUrl: existingPayment.paymentUrl,
          },
        });
      }
    }

    // Guard against double charges: check for a recent pending Modem Pay session
    // for the same student + product + mode before creating a new provider intent.
    if (!allowRepurchase) {
      const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
      const pendingQuery = {
        studentId: userId,
        productType: resolvedProductType,
        productId: finalProductId,
        status: "pending",
      };
      const candidateResult = Payment.find(pendingQuery);
      const candidateDocs =
        candidateResult && typeof candidateResult.sort === "function"
          ? await selectPaymentSecrets(candidateResult.sort({ createdAt: -1 }))
          : await selectPaymentSecrets(candidateResult);
      const recentPending = (Array.isArray(candidateDocs) ? candidateDocs : [])
        .find((p) => {
          if (!p || p.status !== "pending") return false;
          if (p.paymentSource !== "Modem Pay") return false;
          if ((p.metadata?.mode || currentModeLabel) !== currentModeLabel) return false;
          if (Number(p.amount) !== expectedAmount) return false;
          if (String(p.currency || "").toUpperCase() !== resolvedCurrency) return false;
          const created = p.createdAt ? new Date(p.createdAt) : null;
          return !created || created >= thirtyMinutesAgo;
        });

      if (recentPending) {
        if (recentPending.providerIntentSecret || recentPending.metadata?.modemPayId) {
          const check = await verifyModemPayPaymentRecord(recentPending, {
            transactionId: recentPending.transactionId,
            gatewayReference: recentPending.gatewayReference,
          });
          if (check.verified) {
            const amountCheck = normalizeModemPayAmount({
              receivedAmount: check.amount,
              expectedAmount: recentPending.amount,
              receivedCurrency: check.currency,
              expectedCurrency: recentPending.currency,
            });
            if (amountCheck.ok) {
              recentPending.transactionId =
                check.transactionId || recentPending.transactionId || recentPending.paymentId;
              recentPending.gatewayReference =
                check.gatewayReference || recentPending.gatewayReference || recentPending.paymentId;
              recentPending.paymentMethod =
                check.paymentMethod || recentPending.paymentMethod || "Modem Pay";
              recentPending.paymentSource = "Modem Pay";
              recentPending.verificationStatus = "verified";
              recentPending.status = "completed";
              recentPending.paymentError = "";
              recentPending.verifiedAt = recentPending.verifiedAt || new Date();
              recentPending.auditLogs = Array.isArray(recentPending.auditLogs)
                ? recentPending.auditLogs
                : [];
              recentPending.auditLogs.push(
                createAuditLog(
                  "payment_verified",
                  `Payment verified with Modem Pay before initiating new charge: ${recentPending.paymentId}`,
                ),
              );
              await recentPending.save();
              await completePayment(recentPending);
              return res.status(200).json({
                success: true,
                alreadyPaid: true,
                status: "completed",
                message: "Your previous payment was confirmed and access is now active.",
                data: formatPayment(recentPending),
                paymentId: recentPending.paymentId,
              });
            }
          }
        }

        if (recentPending.paymentUrl) {
          return res.status(200).json({
            success: true,
            reusedSession: true,
            message:
              "You already have a pending checkout session for this item. Complete or verify it before starting another payment.",
            data: {
              ...formatPayment(recentPending),
              paymentUrl: recentPending.paymentUrl,
            },
            paymentId: recentPending.paymentId,
          });
        }
      }
    }

    const paymentId = generatePaymentId(userId, resolvedProductType, finalProductId);
    const studentName = req.user.name || `${firstName || ""} ${lastName || ""}`.trim() || "Student";

    const payment = await Payment.create({
      paymentId,
      studentId: userId,
      studentName,
      email: customerEmail,
      productType: resolvedProductType,
      productTypeRef: productInfo.productTypeRef,
      productId: finalProductId,
      productName: productInfo.productName,
      amount: expectedAmount,
      currency: resolvedCurrency,
      paymentMethod: "Modem Pay",
      paymentSource: "Modem Pay",
      status: "pending",
      verificationStatus: "unverified",
      idempotencyKey: idempotencyKey || "",
      allowRepurchase: Boolean(allowRepurchase),
      receiptNumber: `RCT_${paymentId}`,
      auditLogs: [createAuditLog("payment_initiated", `Payment initiated in ${currentModeLabel} mode for ${productInfo.productName} (${expectedAmount} ${resolvedCurrency})`)],
      metadata: {
        productTitle: productInfo.productName,
        localProductId: String(productId),
        mode: currentModeLabel,
      },
    });

    // Build callback URLs from the actual environment/request instead of silently
    // redirecting local tests to a legacy, hard-coded production domain.
    const urls = buildModemPayUrls({
      paymentId: payment.paymentId,
      frontendBase: sanitizeEnvValue(process.env.FRONTEND_URL, "FRONTEND_URL"),
      requestOrigin: req.get ? req.get("origin") : "",
      requestReferer: req.get ? req.get("referer") : "",
      requestProtocol: req.protocol || "http",
      requestHost: req.get ? req.get("host") : "localhost",
      configuredReturnBase: sanitizeEnvValue(process.env.MODEM_PAY_RETURN_URL, "MODEM_PAY_RETURN_URL"),
      configuredCancelBase: sanitizeEnvValue(process.env.MODEM_PAY_CANCEL_URL, "MODEM_PAY_CANCEL_URL"),
      configuredWebhook: sanitizeEnvValue(process.env.MODEM_PAY_WEBHOOK_URL, "MODEM_PAY_WEBHOOK_URL"),
      sandbox: MODEM_PAY_SANDBOX,
    });

    const modemPayReturnUrl = urls.returnUrl;
    const modemPayCancelUrl = urls.cancelUrl;
    const modemPayWebhookUrl = urls.webhookUrl;

    let sessionUrl = "";

    try {
      const checkoutPayload = {
        amount: Number(payment.amount),
        currency: resolvedCurrency || 'GMD',
        customer_name: studentName,
        customer_email: payment.email,
        title: payment.productName,
        return_url: modemPayReturnUrl,
        cancel_url: modemPayCancelUrl,
        // URL validation may be skipped for the sandbox only, never for live mode.
        skip_url_validation: MODEM_PAY_SANDBOX,
        metadata: {
          productType: payment.productType,
          productId: payment.productId,
          localProductId: payment.metadata.localProductId,
          studentId: payment.studentId,
          paymentId: payment.paymentId,
        },
      };
      if (modemPayWebhookUrl) checkoutPayload.callback_url = modemPayWebhookUrl;
      const modempayIntent = await MODEM_PAY_CLIENT.paymentIntents.create(checkoutPayload);

      const modemPayData = modempayIntent?.data || modempayIntent || {};
      const modemPayLink = modemPayData.payment_link || modemPayData.checkout_url || modemPayData.payment_url || modemPayData.url || modemPayData.link;

      if (!modemPayLink || !modemPayData.intent_secret) {
        payment.status = "failed";
        payment.verificationStatus = "rejected";
        payment.paymentError = !modemPayLink
          ? "Modem Pay did not return a checkout URL"
          : "Modem Pay did not return an intent secret";
        payment.auditLogs.push(createAuditLog("checkout_creation_failed", payment.paymentError));
        await payment.save();
        return res.status(502).json({
          success: false,
          message: "Failed to generate payment link from Modem Pay",
        });
      }

      sessionUrl = modemPayLink;

      const resolvedModemId = modemPayData.payment_intent_id || modemPayData.id || modemPayData.reference;
      payment.transactionId = resolvedModemId || payment.paymentId;
      payment.gatewayReference = resolvedModemId || payment.paymentId;
      payment.metadata = { ...(payment.metadata || {}), modemPayId: modemPayData.payment_intent_id || modemPayData.id };
      payment.providerIntentSecret = modemPayData.intent_secret || "";
      payment.paymentSource = 'Modem Pay';
      payment.paymentMethod = 'Modem Pay';
    } catch (err) {
      const providerStatus = Number(err?.statusCode || err?.response?.status) || undefined;
      const isAuthFailure = providerStatus === 401 || providerStatus === 403;
      if (isAuthFailure) {
        console.warn("Modem Pay rejected API authentication during checkout initiation", {
          providerStatus,
          sandbox: MODEM_PAY_SANDBOX,
        });
      } else {
        console.error("Failed to create Modem Pay checkout session", {
          providerStatus,
          errorType: err?.name || "Error",
        });
      }
      payment.status = "failed";
      payment.verificationStatus = "rejected";
      payment.paymentError = isAuthFailure
        ? "Modem Pay authentication failed (invalid or mismatched API key)"
        : "Modem Pay checkout creation failed";
      payment.auditLogs.push(createAuditLog("checkout_creation_failed", payment.paymentError));
      await payment.save();
      return res.status(isAuthFailure ? 503 : 502).json({
        success: false,
        message: isAuthFailure
          ? "Modem Pay authentication failed. Please contact the administrator to verify the Modem Pay API key and sandbox/live mode."
          : "Failed to create Modem Pay checkout session. Please try again or contact support.",
      });
    }

    // Persist payment URL for client redirection and later verification
    payment.paymentUrl = sessionUrl;
    await payment.save();

    const paymentSession = {
      paymentId: payment.paymentId,
      amount: payment.amount,
      currency: payment.currency,
      paymentMethod: payment.paymentMethod,
      paymentSource: payment.paymentSource,
      status: payment.status,
      verificationStatus: payment.verificationStatus,
      paymentUrl: sessionUrl,
    };

    return res.status(200).json({ success: true, message: 'Payment session initiated', data: paymentSession, paymentId: payment.paymentId });
  } catch (error) {
    console.error("Payment initiation error:", error && error.message);
    return res.status(500).json({
      success: false,
      message: "Payment initiation failed. Please retry or contact support.",
    });
  }
};

/**
 * Verify Payment - Check Wave Payment Status
 */

exports.verifyPayment = async (req, res) => {
  try {
    const {
      paymentId,
      transactionId,
      gatewayReference,
      paymentMethod,
    } = req.body;

    const Payment = getPayment();
    const authenticatedId = String(req.user?.id || req.user?._id || "").trim();
    const isUserAdmin = ["admin", "super-admin"].includes(String(req.user?.role || "").toLowerCase());
    const payment = await findPayment({
      paymentId,
      transactionId,
      gatewayReference,
      paymentRef: paymentId,
      studentId: isUserAdmin ? undefined : authenticatedId,
    });

    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment record not found" });
    }

    // Strict ownership verification: students can only verify their own payments
    const authenticatedStudentId = authenticatedId;
    const paymentStudentId = String(payment.studentId || payment.student_id || "").trim();
    if (!isUserAdmin && (!authenticatedStudentId || !paymentStudentId || authenticatedStudentId !== paymentStudentId)) {
      return res.status(403).json({
        success: false,
        message: "Unauthorized: this payment record does not belong to the authenticated user",
      });
    }

    if (
      payment.status === "completed" &&
      payment.verificationStatus === "verified"
    ) {
      if (
        payment.paymentSource !== "Modem Pay" ||
        !payment.providerIntentSecret
      ) {
        return res.status(403).json({
          success: false,
          message: "This payment lacks a verified Modem Pay provider record",
        });
      }
      const completionResult = await completePayment(payment);
      if (completionResult && completionResult.metadata && completionResult.metadata.completionProcessed) {
        return res.status(200).json({
          success: true,
          message: "Payment already verified and access restored",
          data: formatPayment(completionResult),
        });
      }

      return res.status(200).json({
        success: true,
        message: "Payment already verified",
        data: formatPayment(payment),
      });
    }

    // Client-supplied status/failed flags are deliberately ignored. Only the
    // provider's server-side verification result may confirm a payment.

    if (MODEM_PAY_CLIENT) {
      const verificationResult = await verifyModemPayPaymentRecord(payment, {
        transactionId,
        gatewayReference,
        allowRecheck: payment.status === "failed",
      });
      
      if (!verificationResult.verified) {
        const currentLocalStatus = String(payment.status || "").toLowerCase();
        if (["refunded", "cancelled", "canceled", "expired"].includes(currentLocalStatus)) {
          return res.status(200).json({
            success: false,
            status: currentLocalStatus,
            message: payment.paymentError || `This payment is ${currentLocalStatus} and cannot be reopened.`,
            data: formatPayment(payment),
          });
        }
        if (verificationResult.status === "failed") {
          payment.status = "failed";
          payment.verificationStatus = "rejected";
          payment.paymentError = verificationResult.reason || "Payment declined or expired by Modem Pay";
          payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
          payment.auditLogs.push(createAuditLog("payment_verification_failed", `Modem Pay verification failed for ${payment.paymentId}: ${verificationResult.reason || "unknown reason"}`));
          await payment.save();
          return res.status(200).json({
            success: false,
            status: "failed",
            message: `Payment verification failed: ${verificationResult.reason || "Payment was not successful"}`,
            data: formatPayment(payment),
          });
        }

        // Verification still pending or temporary network status: fail safe, KEEP ACCESS LOCKED
        const pendingReason = String(verificationResult.reason || "awaiting confirmation");
        payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
        payment.auditLogs.push(createAuditLog("payment_verification_pending", `Verification pending with Modem Pay for ${payment.paymentId}: ${pendingReason}`));
        await payment.save();
        return res.status(200).json({
          success: false,
          status: "pending",
          message: `Payment is pending verification with Modem Pay (${pendingReason}). Access remains locked until verified.`,
          data: formatPayment(payment),
        });
      }

      // A successful status is not enough: the provider response must contain
      // a usable amount and currency matching the server's order under the canonical helper.
      const amountCheck = normalizeModemPayAmount({
        receivedAmount: verificationResult.amount,
        expectedAmount: payment.amount,
        receivedCurrency: verificationResult.currency,
        expectedCurrency: payment.currency,
      });

      if (!amountCheck.ok && (amountCheck.code === "invalid_amount" || amountCheck.code === "missing_currency")) {
        payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
        payment.paymentError = "Provider verification did not return a valid amount and currency; access remains locked.";
        payment.auditLogs.push(createAuditLog("payment_verification_incomplete", payment.paymentError));
        await payment.save();
        return res.status(200).json({
          success: false,
          status: "pending",
          message: "Payment is awaiting complete provider verification. Access remains locked.",
          data: formatPayment(payment),
        });
      }

      if (!amountCheck.ok) {
        payment.status = "failed";
        payment.verificationStatus = "rejected";
        payment.paymentError = amountCheck.reason;
        payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
        payment.auditLogs.push(createAuditLog(amountCheck.code === "currency_mismatch" ? "payment_currency_mismatch" : "payment_amount_mismatch", payment.paymentError));
        await payment.save();
        return res.status(400).json({
          success: false,
          status: "failed",
          message: amountCheck.code === "currency_mismatch"
            ? "Payment currency does not match the order. Access denied."
            : "Payment amount does not match the order. Access denied.",
          data: formatPayment(payment),
        });
      }

      // Genuine successful, verified payment
      payment.transactionId = verificationResult.transactionId || transactionId || payment.transactionId || payment.paymentId;
      payment.gatewayReference = verificationResult.gatewayReference || gatewayReference || payment.gatewayReference || payment.paymentId;
      payment.paymentMethod = verificationResult.paymentMethod || paymentMethod || payment.paymentMethod || "Modem Pay";
      payment.paymentSource = "Modem Pay";
      payment.verificationStatus = "verified";
      payment.status = "completed";
      payment.paymentError = "";
      payment.verifiedAt = payment.verifiedAt || new Date();
      payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
      payment.auditLogs.push(createAuditLog("payment_verified", `Payment verified with Modem Pay: ${payment.paymentId}`));
      await payment.save();
      await completePayment(payment);

      return res.status(200).json({
        success: true,
        status: "completed",
        message: "Payment verified successfully",
        data: formatPayment(payment),
      });
    }

    // Fail closed: Never grant paid access without independent provider verification
    return res.status(503).json({
      success: false,
      message: "Modem Pay payment verification is currently unavailable. Access remains locked.",
    });
  } catch (error) {
    console.error("Payment verification error:", error && error.message);
    return res.status(500).json({
      success: false,
      message: "Payment verification failed. Please retry or contact support.",
    });
  }
};

/**
 * Modem Pay Webhook Handler
 */
exports.handleModemPayWebhook = async (req, res) => {
  try {
    const rawBody = Buffer.isBuffer(req.rawBody)
      ? req.rawBody.toString("utf8")
      : "";
    const signature =
      req.headers["x-modem-signature"] ||
      req.headers["x-modempay-signature"];

    if (!rawBody) {
      return res.status(400).json({
        success: false,
        message: "Raw webhook body is required for signature verification",
      });
    }
    if (!signature || typeof signature !== "string") {
      return res.status(401).json({ success: false, message: "Missing signature" });
    }

    const runtimeWebhookSecret = sanitizeEnvValue(
      process.env.MODEM_PAY_WEBHOOK_SECRET,
      "MODEM_PAY_WEBHOOK_SECRET",
    );
    const webhookSecret =
      !isPlaceholderWebhookSecret(runtimeWebhookSecret)
        ? runtimeWebhookSecret
        : MODEM_PAY_WEBHOOK_SECRET;
    const hasConfiguredSecret = Boolean(
      webhookSecret && !isPlaceholderWebhookSecret(webhookSecret),
    );
    const signatureSecrets = [];
    if (hasConfiguredSecret) signatureSecrets.push(webhookSecret);

    const signatureKeySuffix = req.headers["x-modem-signature-key"];
    if (
      MODEM_PAY_API_KEY &&
      typeof signatureKeySuffix === "string" &&
      signatureKeySuffix === MODEM_PAY_API_KEY.slice(-4)
    ) {
      signatureSecrets.push(
        crypto.createHash("sha256").update(MODEM_PAY_API_KEY).digest("hex"),
      );
    }

    if (!signatureSecrets.length) {
      console.error("Modem Pay webhook rejected because no signing secret is configured.");
      return res.status(503).json({
        success: false,
        message: "Payment webhook verification is not configured. No access was granted.",
      });
    }

    let verifiedEvent = null;
    for (const secret of signatureSecrets) {
      try {
        verifiedEvent = MODEM_PAY_WEBHOOK_CLIENT.webhooks.composeEventDetails(
          rawBody,
          signature,
          secret,
        );
        break;
      } catch {
        // Try the next documented signing-key source.
      }
    }
    if (!verifiedEvent) {
      console.warn("Modem Pay webhook signature verification failed.");
      return res.status(401).json({ success: false, message: "Invalid signature" });
    }

    if (!verifiedEvent || !verifiedEvent.event) {
      return res.status(400).json({ success: false, message: "Invalid webhook event payload" });
    }

    const event = String(verifiedEvent.event).toLowerCase();
    const data =
      verifiedEvent.payload?.data ||
      verifiedEvent.payload?.payload ||
      verifiedEvent.payload;
    const metadata = data?.metadata || {};
    const reference = String(metadata.paymentId || "").trim();
    const providerIntentId = String(
      data?.payment_intent_id || data?.paymentIntentId || data?.id || "",
    ).trim();
    const status = String(data?.status || data?.payment_status || "").toLowerCase();

    if (!reference || !providerIntentId) {
      return res.status(400).json({ success: false, message: "ESNEX payment reference not found in webhook" });
    }

    const PaymentModel = getPayment();
    const payment = await selectPaymentSecrets(
      PaymentModel.findOne({ paymentId: reference }),
    );

    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment record not found" });
    }

    const providerPaymentId = String(
      payment.metadata?.modemPayId || payment.transactionId || "",
    );
    const metadataMatches =
      String(metadata.paymentId) === String(payment.paymentId) &&
      String(metadata.productType) === String(payment.productType) &&
      String(metadata.productId) === String(payment.productId) &&
      String(metadata.localProductId || "") ===
        String(payment.metadata?.localProductId || payment.productId) &&
      String(metadata.studentId) === String(payment.studentId);
    if (
      !metadataMatches ||
      (providerPaymentId && providerPaymentId !== providerIntentId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Webhook order details do not match the payment record",
      });
    }

    const eventId = String(
      data.event_id ||
        data.eventId ||
        req.headers["x-modem-event-id"] ||
        `${event}:${providerIntentId}:${status}:${data.created_at || data.updated_at || ""}`,
    );
    payment.webhookEventIds = Array.isArray(payment.webhookEventIds)
      ? payment.webhookEventIds
      : [];
    if (payment.webhookEventIds.includes(eventId)) {
      return res.status(200).json({ success: true, message: "Duplicate webhook ignored" });
    }

    if (typeof data?.test_mode !== "undefined") {
      const webhookIsTestMode =
        data.test_mode === true || String(data.test_mode).toLowerCase() === "true";
      if (webhookIsTestMode !== MODEM_PAY_SANDBOX) {
        return res.status(400).json({
          success: false,
          message: "Webhook test/live mode does not match server configuration",
        });
      }
    }

    if (
      payment.status === "completed" &&
      payment.verificationStatus === "verified" &&
      event !== "charge.refunded"
    ) {
      await completePayment(payment);
      payment.webhookEventIds.push(eventId);
      await payment.save();
      return res.status(200).json({ success: true, message: "Payment already completed" });
    }

    if (event === "charge.succeeded") {
      const amountCheck = normalizeModemPayAmount({
        receivedAmount: data.amount,
        expectedAmount: payment.amount,
        receivedCurrency: data.currency,
        expectedCurrency: payment.currency,
      });

      if (!amountCheck.ok && (amountCheck.code === "invalid_amount" || amountCheck.code === "missing_currency")) {
        return res.status(400).json({ success: false, message: "Webhook amount or currency is missing; payment remains unverified" });
      }

      if (!amountCheck.ok) {
        payment.status = "failed";
        payment.verificationStatus = "rejected";
        payment.paymentError = `Webhook ${amountCheck.reason}`;
        payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
        payment.auditLogs.push(createAuditLog(amountCheck.code === "currency_mismatch" ? "webhook_currency_mismatch" : "webhook_amount_mismatch", payment.paymentError));
        await payment.save();
        return res.status(400).json({
          success: false,
          message: amountCheck.code === "currency_mismatch"
            ? "Transaction currency does not match the order"
            : "Transaction amount does not match the order",
        });
      }

      const verificationResult = await verifyModemPayPaymentRecord(payment, {
        transactionId: providerIntentId,
        gatewayReference: data.transaction_reference || data.reference,
      });
      if (!verificationResult.verified) {
        if (verificationResult.status === "pending") {
          return res.status(503).json({
            success: false,
            message: "Provider verification is pending; webhook may be retried",
          });
        }
        payment.status = "failed";
        payment.verificationStatus = "rejected";
        payment.paymentError = "Provider verification did not confirm the successful webhook";
        payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
        payment.auditLogs.push(
          createAuditLog("webhook_provider_verification_failed", payment.paymentError),
        );
        payment.webhookEventIds.push(eventId);
        await payment.save();
        return res.status(400).json({
          success: false,
          message: "Provider verification did not confirm this payment",
        });
      }

      payment.status = "completed";
      payment.verificationStatus = "verified";
      payment.verifiedAt = payment.verifiedAt || new Date();
      payment.transactionId = verificationResult.transactionId || providerIntentId;
      payment.gatewayReference =
        verificationResult.gatewayReference ||
        data.transaction_reference ||
        payment.gatewayReference;
      payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
      payment.auditLogs.push(createAuditLog("webhook_verified", "Payment verified by Modem Pay"));
      payment.webhookEventIds.push(eventId);
      await payment.save();
      await completePayment(payment);
    } else if (
      ["charge.failed", "charge.cancelled", "payment_intent.cancelled", "payment_intent.expired"].includes(event)
    ) {
      const isCancelledEvent = event.includes("cancelled");
      payment.status = isCancelledEvent ? "cancelled" : event.includes("expired") ? "expired" : "failed";
      payment.verificationStatus = "rejected";
      payment.paymentError = isCancelledEvent
        ? "Payment was cancelled on Modem Pay"
        : "Payment failed or expired on Modem Pay";
      payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
      payment.auditLogs.push(createAuditLog("webhook_failed", payment.paymentError));
      payment.webhookEventIds.push(eventId);
      await payment.save();
    } else if (event === "charge.refunded") {
      payment.status = "refunded";
      payment.verificationStatus = "verified";
      payment.paymentError = "Payment refunded by Modem Pay";
      payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
      payment.auditLogs.push(createAuditLog("webhook_refunded", payment.paymentError));
      payment.webhookEventIds.push(eventId);
      await payment.save();
      const enrollmentQuery = payment.productType === "course"
        ? { student: payment.studentId, course: payment.productId }
        : { studentId: payment.studentId, assessmentId: payment.productId };
      const EnrollmentModel = payment.productType === "course"
        ? getEnrollment()
        : getAssessmentEnrollment();
      const enrollment = await EnrollmentModel.findOne(enrollmentQuery);
      if (enrollment) {
        enrollment.paymentStatus = "refunded";
        enrollment.accessGranted = false;
        enrollment.accessStatus = "revoked";
        enrollment.subscriptionStatus = "cancelled";
        if (typeof enrollment.save === "function") {
          await enrollment.save();
        }
      }
    }

    return res.status(200).json({ success: true, message: "Webhook processed" });
  } catch (error) {
    console.error("Modem Pay webhook processing failed", {
      errorType: error?.name || "Error",
    });
    return res.status(500).json({ success: false, message: "Webhook processing failed" });
  }
};
exports.handleWaveWebhook = async (req, res) => {
  try {
    const { data } = req.body;

    const rawBody = Buffer.isBuffer(req.rawBody) ? req.rawBody : null;
    const signature = req.headers["x-wave-signature"];
    if (!WAVE_WEBHOOK_SECRET) {
      console.warn("Rejecting Wave webhook: WAVE_WEBHOOK_SECRET is not configured");
      return res.status(503).json({ success: false, message: "Wave webhook verification is not configured" });
    }
    if (!rawBody || rawBody.length === 0) {
      return res.status(400).json({ success: false, message: "Raw webhook body is required for signature verification" });
    }
    if (!signature || typeof signature !== "string") {
      console.warn("Missing webhook signature while WAVE_WEBHOOK_SECRET is configured");
      return res.status(401).json({ success: false, message: "Missing signature" });
    }
    if (!verifyWaveSignature(rawBody, signature)) {
      console.warn("Invalid webhook signature");
      return res.status(401).json({ success: false, message: "Invalid signature" });
    }

    if (!data?.event || !data.data) {
      return res.status(400).json({ success: false, message: "Invalid webhook payload" });
    }

    const eventType = data.event;
    const payload = data.data;
    const reference = payload.reference || payload.transaction_id || payload.gatewayReference;
    const transactionId = payload.transaction_id || payload.transactionId || payload.id;
    const gatewayReference = payload.gateway_reference || payload.gatewayReference || payload.reference;

    const payment = await findPayment({ paymentId: reference, transactionId, gatewayReference });
    if (!payment) {
      console.warn(`Webhook payment not found for reference: ${reference}`);
      return res.status(200).json({ success: true, message: "Webhook received but payment not found" });
    }

    if (eventType === "charge.success") {
      if (payload.amount !== undefined && Math.abs(Number(payload.amount) - Number(payment.amount)) > 0.01) {
        console.warn(`Webhook amount mismatch for ${payment.paymentId}: expected ${payment.amount}, got ${payload.amount}`);
        return res.status(400).json({ success: false, message: "Webhook payment amount mismatch" });
      }
      if (
        payload.currency &&
        payment.currency &&
        String(payload.currency).toUpperCase() !== String(payment.currency).toUpperCase()
      ) {
        console.warn(`Webhook currency mismatch for ${payment.paymentId}: expected ${payment.currency}, got ${payload.currency}`);
        return res.status(400).json({ success: false, message: "Webhook currency mismatch" });
      }

      if (payment.status === "completed" && payment.verificationStatus === "verified") {
        await completePayment(payment);
        return res.status(200).json({ success: true, message: "Webhook already processed" });
      }

      payment.status = "completed";
      payment.verificationStatus = "verified";
      payment.transactionId = payment.transactionId || transactionId || payment.paymentId;
      payment.gatewayReference = payment.gatewayReference || gatewayReference;
      payment.verifiedAt = payment.verifiedAt || new Date();
      payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
      payment.auditLogs.push(createAuditLog("webhook_verified", `Webhook verified payment ${payment.paymentId}`));
      await payment.save();
      await completePayment(payment);
      console.log(`✅ Payment completed via webhook: ${payment.paymentId}`);
    }

    if (eventType === "charge.failed") {
      payment.status = "failed";
      payment.verificationStatus = "rejected";
      payment.transactionId = payment.transactionId || transactionId || payment.paymentId;
      payment.paymentError = payload.message || payload.error_message || "Payment failed";
      payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
      payment.auditLogs.push(createAuditLog("webhook_failed", `Webhook reported failure for ${payment.paymentId}`));
      await payment.save();
      console.log(`❌ Payment failed via webhook: ${payment.paymentId}`);
    }

    if (eventType === "charge.refunded" || eventType === "charge.refund") {
      payment.status = "cancelled";
      payment.verificationStatus = "rejected";
      payment.refundReference = payload.refund_reference || `refund_${Date.now()}`;
      payment.auditLogs = Array.isArray(payment.auditLogs) ? payment.auditLogs : [];
      payment.auditLogs.push(createAuditLog("webhook_refunded", `Webhook refunded payment ${payment.paymentId}`));
      await payment.save();
      console.log(`🔄 Payment refunded via webhook: ${payment.paymentId}`);
    }

    return res.status(200).json({ success: true, message: "Webhook processed" });
  } catch (error) {
    console.error("Webhook processing error:", error);
    return res.status(500).json({
      success: false,
      message: "Webhook processing failed",
      error: error.message,
    });
  }
};

/**
 * Get Payment History
 */
exports.getPaymentHistory = async (req, res) => {
  try {
    const userId = req.user.id;
    const Payment = getPayment();

    const payments = await Payment.find({ studentId: userId }).sort({ createdAt: -1 });

    const history = payments.map((payment) => ({
      paymentId: payment.paymentId,
      productType: payment.productType,
      productId: payment.productId,
      productName: payment.productName,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      verificationStatus: payment.verificationStatus,
      paymentMethod: payment.paymentMethod,
      paymentSource: payment.paymentSource,
      transactionId: payment.transactionId,
      receiptNumber: payment.receiptNumber,
      paymentDate: payment.verifiedAt || payment.createdAt,
      receiptUrl: payment.receiptUrl,
      allowRepurchase: payment.allowRepurchase,
      createdAt: payment.createdAt,
    }));

    return res.status(200).json({
      success: true,
      data: history,
    });
  } catch (error) {
    console.error("Payment history error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve payment history",
      error: error.message,
    });
  }
};

const buildAdminPaymentQuery = (query) => {
  const filter = {};

  if (query.status) {
    filter.paymentStatus = query.status;
  }
  if (query.method) {
    filter.paymentMethod = query.method;
  }
  if (query.courseId && mongoose.Types.ObjectId.isValid(query.courseId)) {
    filter.course = query.courseId;
  }
  if (query.from || query.to) {
    filter.paymentDate = {};
    if (query.from) filter.paymentDate.$gte = new Date(query.from);
    if (query.to) filter.paymentDate.$lte = new Date(query.to);
  }

  return filter;
};

exports.getAdminPaymentSummary = async (req, res) => {
  try {
    const Payment = getPayment();
    const payments = await Payment.find({}).sort({ createdAt: -1 }).lean();

    const filteredPayments = payments.filter((payment) => payment.paymentSource && payment.paymentSource !== "");

    const totalRevenue = filteredPayments
      .filter((payment) => payment.status === "completed" && payment.verificationStatus === "verified")
      .reduce((sum, payment) => sum + (payment.amount || 0), 0);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const last7Days = Array.from({ length: 7 }).map((_, index) => {
      const day = new Date();
      day.setDate(day.getDate() - (6 - index));
      day.setHours(0, 0, 0, 0);
      return { date: day, label: day.toLocaleDateString("en-US", { month: "short", day: "numeric" }), revenue: 0 };
    });

    const monthlyRevenue = [];
    for (let i = 5; i >= 0; i -= 1) {
      const month = new Date();
      month.setMonth(month.getMonth() - i);
      month.setDate(1);
      month.setHours(0, 0, 0, 0);
      monthlyRevenue.push({
        label: month.toLocaleDateString("en-US", { month: "short", year: "numeric" }),
        month: month.getMonth(),
        year: month.getFullYear(),
        revenue: 0,
      });
    }

    const productSales = {};
    const statusTrend = { completed: 0, pending: 0, failed: 0, cancelled: 0 };

    let pendingPayments = 0;
    let completedPayments = 0;
    let failedPayments = 0;
    let cancelledPayments = 0;
    let refundedPayments = 0;
    let todaysRevenue = 0;

    const studentSet = new Set();

    filteredPayments.forEach((payment) => {
      const paymentDate = payment.verifiedAt || payment.createdAt;
      const status = payment.status;
      if (status === "pending") pendingPayments += 1;
      if (status === "completed") completedPayments += 1;
      if (status === "failed") failedPayments += 1;
      if (status === "cancelled") cancelledPayments += 1;
      if (status === "refunded") refundedPayments += 1;
      statusTrend[status] = (statusTrend[status] || 0) + 1;

      if (payment.studentId) {
        studentSet.add(String(payment.studentId));
      }

      if (paymentDate && status === "completed" && payment.verificationStatus === "verified") {
        if (paymentDate >= todayStart) {
          todaysRevenue += payment.amount || 0;
        }

        last7Days.forEach((dayRow) => {
          if (paymentDate >= dayRow.date && paymentDate < new Date(dayRow.date.getTime() + 24 * 60 * 60 * 1000)) {
            dayRow.revenue += payment.amount || 0;
          }
        });

        monthlyRevenue.forEach((monthRow) => {
          if (paymentDate.getMonth() === monthRow.month && paymentDate.getFullYear() === monthRow.year) {
            monthRow.revenue += payment.amount || 0;
          }
        });
      }

      const productKey = `${payment.productName || "Unknown"} (${payment.productType})`;
      productSales[productKey] = (productSales[productKey] || 0) + 1;
    });

    const topSellingProducts = Object.entries(productSales)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));

    return res.status(200).json({
      success: true,
      data: {
        totalRevenue,
        todaysRevenue,
        weeklyRevenue: last7Days.reduce((sum, item) => sum + item.revenue, 0),
        monthlyRevenue: monthlyRevenue.reduce((sum, item) => sum + item.revenue, 0),
        pendingPayments,
        completedPayments,
        successfulPayments: completedPayments,
        failedPayments,
        cancelledPayments,
        refundedPayments,
        totalStudents: studentSet.size,
        dailyRevenue: last7Days.map((item) => ({ label: item.label, revenue: item.revenue })),
        monthlyRevenueChart: monthlyRevenue.map((item) => ({ label: item.label, revenue: item.revenue })),
        topSellingProducts,
        statusTrend: Object.entries(statusTrend).map(([status, count]) => ({ status, count })),
      },
    });
  } catch (error) {
    console.error("Admin payment summary error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve admin payment summary",
      error: error.message,
    });
  }
};

exports.getAdminPayments = async (req, res) => {
  try {
    const { search, status, productType, productName, paymentMethod, from, to, page = 1, limit = 50 } = req.query;
    const Payment = getPayment();

    const query = {};
    if (status) query.status = status;
    if (productType) query.productType = productType;
    if (paymentMethod) query.paymentMethod = paymentMethod;
    if (from || to) query.createdAt = {};
    if (from) query.createdAt.$gte = new Date(from);
    if (to) query.createdAt.$lte = new Date(to);

    const payments = await Payment.find(query).sort({ createdAt: -1 }).lean();

    const filtered = payments.filter((payment) => {
      const term = search?.trim().toLowerCase();
      if (term) {
        return (
          String(payment.studentName || "").toLowerCase().includes(term) ||
          String(payment.email || "").toLowerCase().includes(term) ||
          String(payment.productName || "").toLowerCase().includes(term) ||
          String(payment.productType || "").toLowerCase().includes(term) ||
          String(payment.paymentMethod || "").toLowerCase().includes(term)
        );
      }
      if (productName && !String(payment.productName || "").toLowerCase().includes(String(productName).toLowerCase())) {
        return false;
      }
      return true;
    });

    const total = filtered.length;
    const pageInt = Math.max(1, Number(page));
    const limitInt = Math.max(1, Number(limit));
    const startIndex = (pageInt - 1) * limitInt;
    const pageRecords = filtered.slice(startIndex, startIndex + limitInt);

    return res.status(200).json({
      success: true,
      data: {
        payments: pageRecords.map(formatPayment),
        total,
      },
    });
  } catch (error) {
    console.error("Admin payment list error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve admin payments",
      error: error.message,
    });
  }
};

exports.getPaymentDetails = async (req, res) => {
  try {
    const { paymentId } = req.params;
    const payment = await getPayment().findOne({ paymentId });
    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment record not found" });
    }

    return res.status(200).json({ success: true, data: formatPayment(payment) });
  } catch (error) {
    console.error("Payment details error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve payment details",
      error: error.message,
    });
  }
};

exports.exportPayments = async (req, res) => {
  try {
    const { format = "csv", status, productType, paymentMethod, from, to } = req.query;
    const query = {};
    if (status) query.status = status;
    if (productType) query.productType = productType;
    if (paymentMethod) query.paymentMethod = paymentMethod;
    if (from || to) query.createdAt = {};
    if (from) query.createdAt.$gte = new Date(from);
    if (to) query.createdAt.$lte = new Date(to);

    const payments = await getPayment().find(query).lean();
    const rows = payments.map((payment) => ({
      studentName: payment.studentName,
      studentEmail: payment.email,
      product: `${payment.productName || "Unknown"} (${payment.productType})`,
      amount: payment.amount,
      currency: payment.currency,
      paymentMethod: payment.paymentMethod,
      paymentSource: payment.paymentSource,
      transactionId: payment.transactionId,
      gatewayReference: payment.gatewayReference,
      status: payment.status,
      verificationStatus: payment.verificationStatus,
      paymentDate: payment.verifiedAt || payment.createdAt,
      receiptNumber: payment.receiptNumber,
      approvedBy: payment.approvedBy || "",
      approvedAt: payment.approvedAt || "",
      approvalReason: payment.approvalReason || "",
      createdAt: payment.createdAt,
    }));

    const csvRows = [
      [
        "Student Name",
        "Student Email",
        "Product",
        "Amount",
        "Currency",
        "Payment Method",
        "Payment Source",
        "Transaction ID",
        "Gateway Reference",
        "Status",
        "Verification Status",
        "Payment Date",
        "Receipt Number",
        "Approved By",
        "Approved At",
        "Approval Reason",
        "Created At",
      ].join(","),
      ...rows.map((row) => [
        row.studentName,
        row.studentEmail,
        row.product,
        row.amount,
        row.currency,
        row.paymentMethod,
        row.paymentSource,
        row.transactionId,
        row.gatewayReference,
        row.status,
        row.verificationStatus,
        row.paymentDate ? new Date(row.paymentDate).toISOString() : "",
        row.receiptNumber,
        row.approvedBy,
        row.approvedAt ? new Date(row.approvedAt).toISOString() : "",
        row.approvalReason,
        row.createdAt ? new Date(row.createdAt).toISOString() : "",
      ].map((value) => escapeCsvCell(value)).join(",")),
    ].join("\n");

    const filename = `payments_export_${Date.now()}.${format === "excel" ? "xls" : "csv"}`;
    const contentType = format === "excel" ? "application/vnd.ms-excel" : "text/csv";

    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Type", contentType);
    res.send(csvRows);
  } catch (error) {
    console.error("Export payments error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to export payments",
      error: error.message,
    });
  }
};

const verifyModemPayPaymentRecord = async (payment, { transactionId, gatewayReference, allowRecheck = false } = {}) => {
  if (!MODEM_PAY_CLIENT) {
    return { verified: false, status: "failed", reason: "Modem Pay is not configured" };
  }

  const localStatus = String(payment?.status || "").toLowerCase();
  const localVerification = String(payment?.verificationStatus || "").toLowerCase();
  const isFinalLocal = ["cancelled", "canceled", "expired", "refunded"].includes(localStatus);
  if (
    isFinalLocal ||
    (!allowRecheck &&
      (localStatus === "failed" || ["rejected", "failed"].includes(localVerification)))
  ) {
    return { verified: false, status: "failed", reason: payment?.paymentError || "Payment is already marked failed or cancelled" };
  }

  const parseMeta = (raw) => {
    if (!raw) return {};
    if (typeof raw === "string") {
      try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      } catch {
        return {};
      }
    }
    return typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  };

  const extractVerificationPayload = (responseBody = {}) => {
    const payload =
      responseBody?.data?.data ||
      responseBody?.data ||
      responseBody ||
      {};
    const intent = payload?.payment_intent || payload?.paymentIntent || {};
    const resolvedPayload =
      intent && typeof intent === "object" && Object.keys(intent).length
        ? intent
        : payload;
    const remoteStatus = String(
      resolvedPayload.status ||
        resolvedPayload.payment_status ||
        resolvedPayload.state ||
        resolvedPayload.transaction_status ||
        payload.status ||
        "",
    )
      .trim()
      .toLowerCase();
    return { responseBody, payload, resolvedPayload, remoteStatus };
  };

  try {
    const intentSecret = String(payment?.providerIntentSecret || "").trim();
    const expectedProviderId = String(
      payment?.metadata?.modemPayId ||
        (payment?.transactionId && payment.transactionId !== payment.paymentId
          ? payment.transactionId
          : ""),
    ).trim();
    const safeProviderId = /^[A-Za-z0-9_-]+$/.test(expectedProviderId)
      ? expectedProviderId
      : "";

    if (!intentSecret && !safeProviderId) {
      return {
        verified: false,
        status: "pending",
        reason: "Stored provider payment identifier is unavailable",
      };
    }

    const apiBase = MODEM_PAY_API_URL.replace(/\/+$/, "").replace(/\/v1$/i, "");
    const authHeaders = { Authorization: `Bearer ${MODEM_PAY_API_KEY}` };

    let parsed = null;
    let sourceEndpoint = "";
    let primaryErrorStatus = null;

    if (intentSecret) {
      try {
        const response = await axios.get(`${apiBase}/v1/payments/verify`, {
          params: { intent_secret: intentSecret },
          headers: authHeaders,
          timeout: 15000,
        });
        const candidate = extractVerificationPayload(response?.data || {});
        if (candidate.remoteStatus) {
          parsed = candidate;
          sourceEndpoint = "verify";
        }
      } catch (err) {
        primaryErrorStatus = Number(err?.response?.status || err?.statusCode) || null;
      }
    }

    // Official Modem Pay SDK retrieval fallback (GET /v1/payments/:id)
    if (!parsed && safeProviderId) {
      try {
        const response = await axios.get(
          `${apiBase}/v1/payments/${encodeURIComponent(safeProviderId)}`,
          {
            headers: authHeaders,
            timeout: 15000,
          },
        );
        const candidate = extractVerificationPayload(response?.data || {});
        if (candidate.remoteStatus) {
          parsed = candidate;
          sourceEndpoint = "retrieve";
        }
      } catch (retrieveErr) {
        const retrieveStatus =
          Number(retrieveErr?.response?.status || retrieveErr?.statusCode) || null;
        console.warn("Modem Pay retrieval fallback failed", {
          paymentId: payment.paymentId,
          verifyStatus: primaryErrorStatus,
          retrieveStatus,
          errorType: retrieveErr?.name || "Error",
        });
        return {
          verified: false,
          status: "pending",
          reason:
            retrieveStatus === 401 || retrieveStatus === 403
              ? "Modem Pay rejected API authentication while verifying payment"
              : "Modem Pay verification endpoint did not confirm status yet",
        };
      }
    }

    if (!parsed) {
      console.warn("Modem Pay verification returned no payment status", {
        paymentId: payment.paymentId,
        verifyStatus: primaryErrorStatus,
        hasProviderId: Boolean(safeProviderId),
      });
      return {
        verified: false,
        status: "pending",
        reason: "Modem Pay did not return a payment status yet",
      };
    }

    const { responseBody, payload, resolvedPayload, remoteStatus } = parsed;
    const resolvedStatus = [
      "paid",
      "completed",
      "success",
      "succeeded",
      "successful",
      "settled",
    ].includes(remoteStatus)
      ? "verified"
      : ["failed", "cancelled", "canceled", "declined", "expired", "rejected"].includes(remoteStatus)
        ? "failed"
        : "pending";

    if (resolvedStatus !== "verified") {
      return {
        verified: false,
        status: resolvedStatus,
        reason:
          resolvedPayload.message ||
          `Modem Pay reports status "${remoteStatus || "pending"}"`,
      };
    }

    const providerAmountCheck = normalizeModemPayAmount({
      receivedAmount: resolvedPayload.amount ?? payload.amount,
      expectedAmount: payment.amount,
      receivedCurrency: resolvedPayload.currency ?? payload.currency,
      expectedCurrency: payment.currency,
    });
    if (!providerAmountCheck.ok) {
      console.warn("Modem Pay verification amount/currency mismatch", {
        paymentId: payment.paymentId,
        sourceEndpoint,
        code: providerAmountCheck.code,
        expectedAmount: payment.amount,
        expectedCurrency: payment.currency,
        receivedAmountType: typeof (resolvedPayload.amount ?? payload.amount),
        hasCurrency: Boolean(resolvedPayload.currency ?? payload.currency),
      });
      return {
        verified: false,
        status: "failed",
        reason:
          providerAmountCheck.reason ||
          "Provider amount or currency does not match the payment order",
      };
    }

    const metadata = Object.assign(
      {},
      parseMeta(responseBody.metadata),
      parseMeta(payload.metadata),
      parseMeta(payload.transaction?.metadata),
      parseMeta(resolvedPayload.metadata),
    );
    const hasReturnedMetadata = Object.keys(metadata).length > 0;
    const providerIdCandidate = String(
      resolvedPayload.payment_intent_id ||
        resolvedPayload.id ||
        payload.payment_intent_id ||
        payload.id ||
        resolvedPayload.transaction_id ||
        "",
    ).trim();
    const returnedIntentSecret = String(
      resolvedPayload.intent_secret || payload.intent_secret || "",
    ).trim();
    const storedModemId = String(payment.metadata?.modemPayId || "").trim();
    const strongProviderIdentityMatch = Boolean(
      (storedModemId && providerIdCandidate && storedModemId === providerIdCandidate) ||
        (intentSecret && returnedIntentSecret && intentSecret === returnedIntentSecret),
    );

    if (hasReturnedMetadata) {
      const paymentIdOk =
        !metadata.paymentId || String(metadata.paymentId) === String(payment.paymentId);
      const productTypeOk =
        !metadata.productType || String(metadata.productType) === String(payment.productType);
      const productIdOk =
        !metadata.productId || String(metadata.productId) === String(payment.productId);
      const localProductIdOk =
        !metadata.localProductId ||
        String(metadata.localProductId) ===
          String(payment.metadata?.localProductId || payment.productId);
      const studentIdOk =
        !metadata.studentId || String(metadata.studentId) === String(payment.studentId);
      const hasAnyOrderKey = Boolean(
        metadata.paymentId || metadata.productId || metadata.studentId,
      );
      if (
        !paymentIdOk ||
        !productTypeOk ||
        !productIdOk ||
        !localProductIdOk ||
        !studentIdOk ||
        (!hasAnyOrderKey && !strongProviderIdentityMatch)
      ) {
        console.warn("Modem Pay verification metadata mismatch", {
          paymentId: payment.paymentId,
          sourceEndpoint,
          metadataKeys: Object.keys(metadata),
          paymentIdOk,
          productTypeOk,
          productIdOk,
          localProductIdOk,
          studentIdOk,
          strongProviderIdentityMatch,
        });
        return {
          verified: false,
          status: "failed",
          reason: "Provider order metadata does not match the payment record",
        };
      }
    } else if (!strongProviderIdentityMatch) {
      console.warn("Modem Pay verification missing metadata and intent match", {
        paymentId: payment.paymentId,
        sourceEndpoint,
        hasStoredModemId: Boolean(storedModemId),
        hasProviderIdCandidate: Boolean(providerIdCandidate),
      });
      return {
        verified: false,
        status: "pending",
        reason: "Modem Pay response did not include order metadata yet",
      };
    }

    // Resolve test/live mode across Modem Pay response variants (test_mode, livemode, mode/environment)
    const rawTestMode =
      resolvedPayload.test_mode ?? payload.test_mode ?? responseBody.test_mode;
    const rawLiveMode =
      resolvedPayload.livemode ?? payload.livemode ?? responseBody.livemode;
    const rawModeLabel = String(
      resolvedPayload.mode ??
        payload.mode ??
        resolvedPayload.environment ??
        payload.environment ??
        "",
    )
      .trim()
      .toLowerCase();

    let isTestMode;
    if (typeof rawTestMode !== "undefined") {
      isTestMode =
        rawTestMode === true || String(rawTestMode).toLowerCase() === "true";
    } else if (typeof rawLiveMode !== "undefined") {
      const isLive =
        rawLiveMode === true || String(rawLiveMode).toLowerCase() === "true";
      isTestMode = !isLive;
    } else if (["test", "sandbox"].includes(rawModeLabel)) {
      isTestMode = true;
    } else if (["live", "production"].includes(rawModeLabel)) {
      isTestMode = false;
    } else {
      // Official PaymentIntent retrieve responses may omit test_mode; verify
      // consistency using the checkout link host and recorded session mode.
      const linkValue = String(
        resolvedPayload.payment_link ||
          resolvedPayload.link ||
          payment.paymentUrl ||
          "",
      );
      if (linkValue) {
        try {
          const linkHost = new URL(linkValue).hostname.toLowerCase();
          if (linkHost.startsWith("test.") || linkHost.includes("sandbox")) {
            isTestMode = true;
          } else if (linkHost === "checkout.modempay.com") {
            isTestMode = false;
          }
        } catch {
          // ignore malformed URL
        }
      }
      if (typeof isTestMode === "undefined") {
        const recordedMode = String(payment.metadata?.mode || "").toLowerCase();
        if (recordedMode === "sandbox" && MODEM_PAY_SANDBOX) {
          isTestMode = true;
        } else if (recordedMode === "live" && !MODEM_PAY_SANDBOX) {
          isTestMode = false;
        }
      }
    }

    if (typeof isTestMode === "undefined") {
      return {
        verified: false,
        status: "pending",
        reason: "Provider verification did not confirm test/live mode",
      };
    }
    if (isTestMode !== MODEM_PAY_SANDBOX) {
      const expectedLabel = MODEM_PAY_SANDBOX ? "sandbox/test" : "live";
      const receivedLabel = isTestMode ? "sandbox/test" : "live";
      return {
        verified: false,
        status: "failed",
        reason: `Provider test/live mode does not match server configuration (Modem Pay returned ${receivedLabel}, server is set to ${expectedLabel})`,
      };
    }

    const providerId = String(
      resolvedPayload.payment_intent_id ||
        resolvedPayload.id ||
        resolvedPayload.transaction_id ||
        "",
    );
    if (storedModemId && providerId && storedModemId !== providerId) {
      return {
        verified: false,
        status: "failed",
        reason: "Provider intent does not match the payment record",
      };
    }

    return {
      verified: true,
      status: "verified",
      amount: providerAmountCheck.normalizedAmount,
      currency: providerAmountCheck.currency,
      transactionId: providerId || transactionId || payment.transactionId,
      gatewayReference: String(
        resolvedPayload.transaction_reference ||
          resolvedPayload.reference ||
          gatewayReference ||
          payment.gatewayReference ||
          "",
      ),
      paymentMethod:
        resolvedPayload.payment_method ||
        resolvedPayload.method ||
        payment.paymentMethod,
    };
  } catch (error) {
    console.error("Modem Pay provider verification failed", {
      providerStatus: Number(error?.response?.status || error?.statusCode) || undefined,
      errorType: error?.name || "Error",
    });
    return {
      verified: false,
      status: "pending",
      reason: "Modem Pay verification is temporarily unavailable",
    };
  }
};

/**
 * Helper: Verify Wave Webhook Signature
 */
function verifyWaveSignature(rawBody, signature) {
  try {
    if (!WAVE_WEBHOOK_SECRET || !Buffer.isBuffer(rawBody) || !rawBody.length) {
      return false;
    }
    if (typeof signature !== "string") {
      return false;
    }
    const providedHex = signature.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(providedHex)) {
      return false;
    }
    const expectedHex = crypto
      .createHmac("sha256", WAVE_WEBHOOK_SECRET)
      .update(rawBody)
      .digest("hex");

    const providedBuf = Buffer.from(providedHex, "hex");
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (providedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(providedBuf, expectedBuf);
  } catch (error) {
    console.error("Signature verification error:", error);
    return false;
  }
}

/**
 * Get Payment Status
 */
exports.getPaymentStatus = async (req, res) => {
  try {
    const { enrollmentId } = req.params;

    let enrollment = await getEnrollment().findById(enrollmentId);
    if (!enrollment) {
      enrollment = await getAssessmentEnrollment().findById(enrollmentId);
    }

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: "Enrollment not found",
      });
    }

    const requesterId = String(req.user?.id || req.user?._id || "");
    const enrollmentOwnerId = String(
      enrollment.studentId ||
        enrollment.student?._id ||
        enrollment.student?.id ||
        enrollment.student ||
        "",
    );
    const isAdmin = ["admin", "super-admin"].includes(
      String(req.user?.role || "").toLowerCase(),
    );
    if (!isAdmin && (!requesterId || requesterId !== enrollmentOwnerId)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this enrollment",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        enrollmentId,
        paymentStatus: enrollment.paymentStatus,
        validUntil: enrollment.validUntil,
        accessType: enrollment.accessType,
      },
    });
  } catch (error) {
    console.error("Payment status error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve payment status",
    });
  }
};

/**
 * GET /api/payments/admin/revenue-chart
 * Get revenue chart data for dashboard
 * Query params: period=day|week|month
 */
exports.getAdminRevenueChart = async (req, res) => {
  try {
    const { period = "month" } = req.query;
    const Payment = getPayment();

    const now = new Date();
    let startDate, dateFormat;

    if (period === "day") {
      // Last 24 hours by hour
      startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      dateFormat = "hour";
    } else if (period === "week") {
      // Last 7 days by day
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      dateFormat = "day";
    } else {
      // Last 30 days by day (default)
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      dateFormat = "day";
    }

    const payments = await Payment.find({
      status: "completed",
      verificationStatus: "verified",
      verifiedAt: { $gte: startDate },
    }).lean();

    // Group by date/hour
    const revenueMap = {};
    payments.forEach((payment) => {
      const dateValue = payment.verifiedAt || payment.createdAt || new Date();
      const date = new Date(dateValue);
      if (Number.isNaN(date.getTime())) return;

      let key;
      if (dateFormat === "hour") {
        key = new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours())
          .toISOString()
          .split("T")[0] + `T${String(date.getHours()).padStart(2, "0")}:00Z`;
      } else {
        key = date.toISOString().split("T")[0];
      }

      revenueMap[key] = (revenueMap[key] || 0) + (payment.amount || 0);
    });

    // Convert to array and sort
    const chartData = Object.entries(revenueMap)
      .map(([date, revenue]) => ({
        date,
        revenue,
      }))
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    return res.status(200).json({
      success: true,
      data: chartData,
    });
  } catch (error) {
    console.error("Revenue chart error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve revenue chart data",
      error: error.message,
    });
  }
};

/**
 * GET /api/payments/admin/reconciliation
 * Get payment reconciliation summary (verified, manual, unverified, orphaned)
 */
exports.getPaymentReconciliation = async (req, res) => {
  try {
    const Enrollment = getEnrollment();
    const AssessmentEnrollment = getAssessmentEnrollment();
    const Payment = getPayment();

    // Get all payments
    const allPayments = await Payment.find().lean();
    const allEnrollments = await Enrollment.find().lean();
    const allAssessmentEnrollments = await AssessmentEnrollment.find().lean();

    const verifiedPaymentIds = new Set();
    const manualEnrollmentIds = new Set();
    const unverifiedEnrollmentIds = new Set();
    const orphanedPaymentIds = new Set();

    // Classify course enrollments
    allEnrollments.forEach((enrollment) => {
      if (enrollment.paymentId) {
        const payment = allPayments.find((p) => p._id.toString() === enrollment.paymentId.toString());
        if (payment && payment.status === "completed" && payment.verificationStatus === "verified") {
          verifiedPaymentIds.add(enrollment.paymentId.toString());
        } else if (enrollment.paymentMethod === "Manual" || !payment) {
          manualEnrollmentIds.add(enrollment._id.toString());
        } else {
          unverifiedEnrollmentIds.add(enrollment._id.toString());
        }
      } else if (enrollment.paymentMethod === "Manual") {
        manualEnrollmentIds.add(enrollment._id.toString());
      } else {
        unverifiedEnrollmentIds.add(enrollment._id.toString());
      }
    });

    // Classify assessment enrollments
    allAssessmentEnrollments.forEach((enrollment) => {
      if (enrollment.paymentId) {
        const payment = allPayments.find((p) => p._id.toString() === enrollment.paymentId.toString());
        if (payment && payment.status === "completed" && payment.verificationStatus === "verified") {
          verifiedPaymentIds.add(enrollment.paymentId.toString());
        } else if (enrollment.paymentMethod === "Manual" || !payment) {
          manualEnrollmentIds.add(enrollment._id.toString());
        } else {
          unverifiedEnrollmentIds.add(enrollment._id.toString());
        }
      } else if (enrollment.paymentMethod === "Manual") {
        manualEnrollmentIds.add(enrollment._id.toString());
      } else {
        unverifiedEnrollmentIds.add(enrollment._id.toString());
      }
    });

    // Find orphaned payments (no linked enrollment)
    const linkedPaymentIds = new Set([
      ...allEnrollments.map((e) => e.paymentId?.toString()).filter(Boolean),
      ...allAssessmentEnrollments.map((e) => e.paymentId?.toString()).filter(Boolean),
    ]);

    allPayments.forEach((payment) => {
      if (!linkedPaymentIds.has(payment._id.toString())) {
        orphanedPaymentIds.add(payment._id.toString());
      }
    });

    return res.status(200).json({
      success: true,
      data: {
        verified: verifiedPaymentIds.size,
        manual: manualEnrollmentIds.size,
        unverified: unverifiedEnrollmentIds.size,
        orphaned: orphanedPaymentIds.size,
      },
    });
  } catch (error) {
    console.error("Payment reconciliation error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve reconciliation data",
      error: error.message,
    });
  }
};

