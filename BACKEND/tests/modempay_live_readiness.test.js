/*
 * Modem Pay Live Mode Readiness & Verification Tests
 * Uses isolated in-memory model stores and mocked HTTP/SDK transport so no
 * real charges are created and BACKEND/collections/*.json is never modified.
 */
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const axios = require("axios");

const rows = {
  payments: [],
  enrollments: [],
  assessmentEnrollments: [],
  courses: [],
  assessments: [],
  users: [],
};

let seq = 1;
const nextId = () => `live-test-id-${seq++}`;

const matches = (row, query = {}) => {
  if (!row) return false;
  return Object.entries(query).every(([key, value]) => {
    if (key === "$or" && Array.isArray(value)) {
      return value.some((clause) => matches(row, clause));
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      if ("$gt" in value) return row[key] && new Date(row[key]) > new Date(value.$gt);
      if ("$exists" in value) return value.$exists ? key in row : !(key in row);
    }
    return String(row[key] ?? "") === String(value ?? "");
  });
};

const makeDoc = (row) => {
  if (!row) return null;
  row.save = async () => row;
  return row;
};

const createCollectionModel = (collectionName) => ({
  async findById(idValue) {
    return makeDoc(rows[collectionName].find((r) => String(r._id) === String(idValue)));
  },
  async findOne(query) {
    return makeDoc(rows[collectionName].find((r) => matches(r, query)));
  },
  async create(data) {
    const row = { _id: data._id || nextId(), createdAt: new Date(), ...data };
    rows[collectionName].push(row);
    return makeDoc(row);
  },
  async findByIdAndUpdate(idValue, update) {
    const row = rows[collectionName].find((r) => String(r._id) === String(idValue));
    if (!row) return null;
    Object.assign(row, update);
    return makeDoc(row);
  },
  find(query = {}) {
    const result = rows[collectionName].filter((r) => matches(r, query)).map((r) => makeDoc(r));
    return {
      then: (resolve) => Promise.resolve(result).then(resolve),
      lean: async () => result,
      sort: () => ({
        lean: async () => result,
        then: (resolve) => Promise.resolve(result).then(resolve),
      }),
    };
  },
});

const adapter = require("../config/adapter");
adapter.getModel = (name) =>
  ({
    Payment: createCollectionModel("payments"),
    Enrollment: createCollectionModel("enrollments"),
    AssessmentEnrollment: createCollectionModel("assessmentEnrollments"),
    Course: createCollectionModel("courses"),
    Assessment: createCollectionModel("assessments"),
    User: createCollectionModel("users"),
    AssessmentAttempt: { async deleteMany() { return { deletedCount: 0 }; } },
  }[name]);

const resMock = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const signRawWebhook = (rawPayload, secret) =>
  crypto.createHmac("sha512", secret).update(rawPayload).digest("hex");

function loadControllerWithEnv(envOverrides, modemSdkFactory) {
  const saved = { ...process.env };
  Object.assign(process.env, envOverrides);

  const modemPayPath = require.resolve("modem-pay");
  const originalModemPayCache = require.cache[modemPayPath];
  if (modemSdkFactory) {
    require.cache[modemPayPath] = {
      id: modemPayPath,
      filename: modemPayPath,
      loaded: true,
      exports: modemSdkFactory(),
    };
  }

  delete require.cache[require.resolve("../controllers/paymentController")];
  const controller = require("../controllers/paymentController");

  return {
    controller,
    restoreEnv() {
      process.env = saved;
      if (originalModemPayCache) {
        require.cache[modemPayPath] = originalModemPayCache;
      }
    },
  };
}

(async () => {
  // Seed test student, course, and assessment
  const student = await createCollectionModel("users").create({
    _id: "507f1f77bcf86cd799439011",
    name: "Test Live Student",
    email: "test-student@esnex.test",
    role: "student",
    enrolledCourses: [],
  });
  const otherStudent = await createCollectionModel("users").create({
    _id: "507f1f77bcf86cd799439012",
    name: "Other Student",
    email: "other-student@esnex.test",
    role: "student",
    enrolledCourses: [],
  });
  const course = await createCollectionModel("courses").create({
    _id: "507f1f77bcf86cd799439021",
    title: "WASSCE Mathematics Live Test Course",
    price: 100,
    currency: "GMD",
    isFree: false,
    status: "published",
  });
  const globalAssessment = await createCollectionModel("assessments").create({
    _id: "507f1f77bcf86cd799439031",
    name: "WASSCE English Global Mock",
    type: "global",
    price: 10,
    currency: "GMD",
    isFree: false,
    status: "published",
    visibility: true,
  });

  // ------------------------------------------------------------------
  // 1. Production Sandbox & Key Isolation Guards
  // ------------------------------------------------------------------
  {
    const { controller, restoreEnv } = loadControllerWithEnv({
      NODE_ENV: "production",
      MODEM_PAY_SANDBOX: "true",
      MODEM_PAY_API_KEY: "sk_live_placeholder_value_1234",
      MODEM_PAY_API_URL: "https://api.modempay.com",
      MODEM_PAY_WEBHOOK_SECRET: "whsec_live_test_secret_1234",
      MODEM_PAY_RETURN_URL: "https://esnexlearning.netlify.app/payment/return",
      MODEM_PAY_CANCEL_URL: "https://esnexlearning.netlify.app/payment/return",
      MODEM_PAY_WEBHOOK_URL: "https://esnex-learning-platform.onrender.com/api/payments/webhook",
    });
    const res = resMock();
    await controller.initiatePayment(
      {
        body: { productType: "assessment", productId: globalAssessment._id, amount: 10, currency: "GMD", email: student.email },
        user: { id: student._id, name: student.name, email: student.email },
        protocol: "https",
        get: () => "esnex-learning-platform.onrender.com",
      },
      res,
    );
    assert.equal(res.statusCode, 503, "MODEM_PAY_SANDBOX=true in production must fail closed with 503");
    restoreEnv();
  }

  {
    const { controller, restoreEnv } = loadControllerWithEnv({
      NODE_ENV: "production",
      MODEM_PAY_SANDBOX: "false",
      MODEM_PAY_API_KEY: "sk_test_wrong_environment_key",
      MODEM_PAY_API_URL: "https://api.modempay.com",
      MODEM_PAY_WEBHOOK_SECRET: "whsec_live_test_secret_1234",
      MODEM_PAY_RETURN_URL: "https://esnexlearning.netlify.app/payment/return",
      MODEM_PAY_CANCEL_URL: "https://esnexlearning.netlify.app/payment/return",
      MODEM_PAY_WEBHOOK_URL: "https://esnex-learning-platform.onrender.com/api/payments/webhook",
    });
    const res = resMock();
    await controller.initiatePayment(
      {
        body: { productType: "assessment", productId: globalAssessment._id, amount: 10, currency: "GMD", email: student.email },
        user: { id: student._id, name: student.name, email: student.email },
        protocol: "https",
        get: () => "esnex-learning-platform.onrender.com",
      },
      res,
    );
    assert.equal(res.statusCode, 503, "sk_test_ key in production must fail closed with 503");
    restoreEnv();
  }

  {
    const { controller, restoreEnv } = loadControllerWithEnv({
      NODE_ENV: "production",
      MODEM_PAY_SANDBOX: "false",
      MODEM_PAY_API_KEY: "sk_live_valid_format_only_1234",
      MODEM_PAY_API_URL: "http://localhost:9090",
      MODEM_PAY_WEBHOOK_SECRET: "whsec_live_test_secret_1234",
      MODEM_PAY_RETURN_URL: "https://esnexlearning.netlify.app/payment/return",
      MODEM_PAY_CANCEL_URL: "https://esnexlearning.netlify.app/payment/return",
      MODEM_PAY_WEBHOOK_URL: "https://esnex-learning-platform.onrender.com/api/payments/webhook",
    });
    const res = resMock();
    await controller.initiatePayment(
      {
        body: { productType: "assessment", productId: globalAssessment._id, amount: 10, currency: "GMD", email: student.email },
        user: { id: student._id, name: student.name, email: student.email },
        protocol: "https",
        get: () => "esnex-learning-platform.onrender.com",
      },
      res,
    );
    assert.equal(res.statusCode, 503, "Non-HTTPS MODEM_PAY_API_URL in production must fail closed with 503");
    restoreEnv();
  }

  // ------------------------------------------------------------------
  // 2. Full Live-Mode Mocked Checkout + Verification + Webhooks
  // ------------------------------------------------------------------
  const createdIntents = [];
  const providerResponses = new Map();
  const originalAxiosGet = axios.get;
  axios.get = async (url, config) => {
    assert.equal(url, "https://api.modempay.com/v1/payments/verify");
    assert.equal(config.headers.Authorization, "Bearer sk_live_mocked_key_for_unit_test");
    const secret = config.params.intent_secret;
    return { data: providerResponses.get(secret) };
  };

  class FakeModemPay {
    constructor() {
      this.paymentIntents = {
        apiURL: "https://api.modempay.com",
        create: async (payload) => {
          createdIntents.push(payload);
          const intentId = `pi_live_${createdIntents.length}`;
          const intentSecret = `secret_live_${createdIntents.length}`;
          return {
            status: true,
            data: {
              id: intentId,
              payment_intent_id: intentId,
              intent_secret: intentSecret,
              payment_link: `https://checkout.modempay.com/pay/${intentId}`,
              amount: payload.amount,
              currency: payload.currency,
              status: "initialized",
            },
          };
        },
      };
      this.webhooks = {
        composeEventDetails: (rawBody, signature, secret) => {
          const expected = signRawWebhook(rawBody, secret);
          if (signature !== expected) throw new Error("Invalid signature");
          const parsed = JSON.parse(rawBody);
          return { event: parsed.event, payload: parsed.payload };
        },
      };
    }
  }

  const LIVE_WEBHOOK_SECRET = "whsec_live_unit_test_secret_98765";
  const { controller: liveController, restoreEnv: restoreLiveEnv } = loadControllerWithEnv(
    {
      NODE_ENV: "production",
      MODEM_PAY_SANDBOX: "false",
      MODEM_PAY_API_KEY: "sk_live_mocked_key_for_unit_test",
      MODEM_PAY_API_URL: "https://api.modempay.com",
      MODEM_PAY_WEBHOOK_SECRET: LIVE_WEBHOOK_SECRET,
      MODEM_PAY_RETURN_URL: "https://esnexlearning.netlify.app/payment/return",
      MODEM_PAY_CANCEL_URL: "https://esnexlearning.netlify.app/payment/return",
      MODEM_PAY_WEBHOOK_URL: "https://esnex-learning-platform.onrender.com/api/payments/webhook",
    },
    () => FakeModemPay,
  );

  delete require.cache[require.resolve("../middleware/accessMiddleware")];
  const { checkCourseAccess, checkAssessmentAccess } = require("../middleware/accessMiddleware");

  try {
    // 2A. Course initiation: rejects wrong amount/currency, accepts 101 GMD (100 + 1% fee)
    const badCurrencyRes = resMock();
    await liveController.initiatePayment(
      {
        body: { productType: "course", productId: course._id, amount: 101, currency: "USD", email: student.email },
        user: { id: student._id, name: student.name, email: student.email },
        protocol: "https",
        get: () => "esnex-learning-platform.onrender.com",
      },
      badCurrencyRes,
    );
    assert.equal(badCurrencyRes.statusCode, 400, "Non-GMD currency must be rejected");

    const courseInitRes = resMock();
    await liveController.initiatePayment(
      {
        body: { productType: "course", productId: course._id, amount: 101, currency: "GMD", email: student.email },
        user: { id: student._id, name: student.name, email: student.email },
        protocol: "https",
        get: () => "esnex-learning-platform.onrender.com",
      },
      courseInitRes,
    );
    assert.equal(courseInitRes.statusCode, 200);
    const coursePayId = courseInitRes.body.paymentId;
    const courseIntentPayload = createdIntents[0];
    assert.equal(courseIntentPayload.skip_url_validation, false, "Live checkout must never skip URL validation");
    assert.equal(courseIntentPayload.currency, "GMD");
    assert.equal(courseIntentPayload.amount, 101);
    assert.equal(courseIntentPayload.callback_url, "https://esnex-learning-platform.onrender.com/api/payments/webhook");

    // 2B. Pending payment must keep course locked
    providerResponses.set("secret_live_1", {
      data: {
        payment_intent_id: "pi_live_1",
        status: "requires_payment_method",
        amount: 101,
        currency: "GMD",
        test_mode: false,
        metadata: courseIntentPayload.metadata,
      },
    });
    const pendingVerifyRes = resMock();
    await liveController.verifyPayment(
      { body: { paymentId: coursePayId }, user: { id: student._id, role: "student" } },
      pendingVerifyRes,
    );
    assert.equal(pendingVerifyRes.body.success, false);
    assert.equal(pendingVerifyRes.body.status, "pending");

    let courseAllowedBefore = false;
    await checkCourseAccess(
      { params: { id: course._id }, user: { id: student._id, role: "student" } },
      resMock(),
      () => { courseAllowedBefore = true; },
    );
    assert.equal(courseAllowedBefore, false, "Pending course payment must not grant access");

    // 2C. Reject test_mode=true response while running in Live Mode
    providerResponses.set("secret_live_1", {
      data: {
        payment_intent_id: "pi_live_1",
        status: "completed",
        amount: 101,
        currency: "GMD",
        test_mode: true,
        metadata: courseIntentPayload.metadata,
      },
    });
    const sandboxMismatchRes = resMock();
    await liveController.verifyPayment(
      { body: { paymentId: coursePayId }, user: { id: student._id, role: "student" } },
      sandboxMismatchRes,
    );
    assert.equal(sandboxMismatchRes.body.success, false);
    assert.equal(sandboxMismatchRes.body.status, "failed");

    // Reset record back to pending to simulate legitimate live confirmation
    const coursePayRecord = rows.payments.find((p) => p.paymentId === coursePayId);
    coursePayRecord.status = "pending";
    coursePayRecord.verificationStatus = "unverified";

    // 2D. Webhook missing / invalid signature rejected
    const courseWebhookObj = {
      event: "charge.succeeded",
      payload: {
        event_id: "evt_live_course_1",
        payment_intent_id: "pi_live_1",
        status: "completed",
        amount: 101,
        currency: "GMD",
        test_mode: false,
        transaction_reference: "TXN_LIVE_COURSE_1",
        metadata: courseIntentPayload.metadata,
      },
    };
    const courseWebhookRaw = JSON.stringify(courseWebhookObj);

    const noSigRes = resMock();
    await liveController.handleModemPayWebhook(
      { rawBody: Buffer.from(courseWebhookRaw), body: courseWebhookObj, headers: {} },
      noSigRes,
    );
    assert.equal(noSigRes.statusCode, 401);

    const badSigRes = resMock();
    await liveController.handleModemPayWebhook(
      { rawBody: Buffer.from(courseWebhookRaw), body: courseWebhookObj, headers: { "x-modem-signature": "bad" } },
      badSigRes,
    );
    assert.equal(badSigRes.statusCode, 401);

    // 2E. Valid live provider verify + signed webhook unlocks course once
    providerResponses.set("secret_live_1", {
      data: {
        payment_intent_id: "pi_live_1",
        transaction_reference: "TXN_LIVE_COURSE_1",
        status: "completed",
        amount: 101,
        currency: "GMD",
        test_mode: false,
        metadata: courseIntentPayload.metadata,
      },
    });
    const validSig = signRawWebhook(courseWebhookRaw, LIVE_WEBHOOK_SECRET);
    const okHookRes = resMock();
    await liveController.handleModemPayWebhook(
      { rawBody: Buffer.from(courseWebhookRaw), body: courseWebhookObj, headers: { "x-modem-signature": validSig } },
      okHookRes,
    );
    assert.equal(okHookRes.statusCode, 200);
    assert.equal(rows.enrollments.filter((e) => String(e.student) === String(student._id)).length, 1);

    // Duplicate webhook replay must ignore and keep single enrollment
    const dupHookRes = resMock();
    await liveController.handleModemPayWebhook(
      { rawBody: Buffer.from(courseWebhookRaw), body: courseWebhookObj, headers: { "x-modem-signature": validSig } },
      dupHookRes,
    );
    assert.equal(dupHookRes.statusCode, 200);
    assert.equal(rows.enrollments.filter((e) => String(e.student) === String(student._id)).length, 1);

    let courseAllowedAfter = false;
    await checkCourseAccess(
      { params: { id: course._id }, user: { id: student._id, role: "student" } },
      resMock(),
      () => { courseAllowedAfter = true; },
    );
    assert.equal(courseAllowedAfter, true, "Verified course payment must grant course access");

    // ------------------------------------------------------------------
    // 3. Assessment Live Payment + Return-Before-Webhook & Delayed Webhook
    // ------------------------------------------------------------------
    const assessInitRes = resMock();
    await liveController.initiatePayment(
      {
        body: { productType: "assessment", productId: globalAssessment._id, amount: 10, currency: "GMD", email: student.email },
        user: { id: student._id, name: student.name, email: student.email },
        protocol: "https",
        get: () => "esnex-learning-platform.onrender.com",
      },
      assessInitRes,
    );
    assert.equal(assessInitRes.statusCode, 200);
    const assessPayId = assessInitRes.body.paymentId;
    const assessIntentPayload = createdIntents[1];
    assert.equal(assessIntentPayload.amount, 10);
    assert.equal(assessIntentPayload.currency, "GMD");

    // Another student cannot verify this assessment payment
    const crossVerifyRes = resMock();
    await liveController.verifyPayment(
      { body: { paymentId: assessPayId }, user: { id: otherStudent._id, role: "student" } },
      crossVerifyRes,
    );
    assert.ok([403, 404].includes(crossVerifyRes.statusCode));

    // Student returns BEFORE webhook arrives -> /payments/verify queries Modem Pay API directly
    providerResponses.set("secret_live_2", {
      data: {
        payment_intent_id: "pi_live_2",
        transaction_reference: "TXN_LIVE_ASSESS_1",
        status: "completed",
        amount: 10,
        currency: "GMD",
        test_mode: false,
        metadata: assessIntentPayload.metadata,
      },
    });
    const returnVerifyRes = resMock();
    await liveController.verifyPayment(
      { body: { paymentId: assessPayId }, user: { id: student._id, role: "student" } },
      returnVerifyRes,
    );
    assert.equal(returnVerifyRes.statusCode, 200);
    assert.equal(returnVerifyRes.body.success, true);
    assert.equal(rows.assessmentEnrollments.filter((e) => String(e.studentId) === String(student._id)).length, 1);

    const initialExpiry = rows.assessmentEnrollments[0].accessExpiresAt.toISOString();

    // Delayed webhook arrives afterwards -> reconciles safely, does NOT duplicate or extend expiry
    const delayedHookObj = {
      event: "charge.succeeded",
      payload: {
        event_id: "evt_live_assess_delayed",
        payment_intent_id: "pi_live_2",
        status: "completed",
        amount: 10,
        currency: "GMD",
        test_mode: false,
        metadata: assessIntentPayload.metadata,
      },
    };
    const delayedRaw = JSON.stringify(delayedHookObj);
    const delayedSig = signRawWebhook(delayedRaw, LIVE_WEBHOOK_SECRET);
    const delayedRes = resMock();
    await liveController.handleModemPayWebhook(
      { rawBody: Buffer.from(delayedRaw), body: delayedHookObj, headers: { "x-modem-signature": delayedSig } },
      delayedRes,
    );
    assert.equal(delayedRes.statusCode, 200);
    assert.equal(rows.assessmentEnrollments.filter((e) => String(e.studentId) === String(student._id)).length, 1);
    assert.equal(rows.assessmentEnrollments[0].accessExpiresAt.toISOString(), initialExpiry);

    let assessAllowed = false;
    await checkAssessmentAccess(
      { params: { assessmentId: globalAssessment._id }, body: {}, query: {}, originalUrl: "/api/assessments/start", user: { id: student._id, role: "student" } },
      resMock(),
      () => { assessAllowed = true; },
    );
    assert.equal(assessAllowed, true, "Verified assessment payment must grant assessment access");

    console.log("PASS: modempay_live_readiness.test.js (all production live-mode, course, assessment, and webhook checks passed)");
  } finally {
    axios.get = originalAxiosGet;
    restoreLiveEnv();
  }
})();
