const assert = require("assert");
const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const { getModel } = require("../config/adapter");
const authController = require("../controllers/authController");
const paymentController = require("../controllers/paymentController");
const { checkAssessmentAccess } = require("../middleware/accessMiddleware");

const createMockRes = () => {
  const res = {
    statusCode: 200,
    headers: {},
    data: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.data = payload;
      return this;
    },
    send(payload) {
      this.data = payload;
      return this;
    },
    setHeader(key, value) {
      this.headers[key] = value;
      return this;
    },
  };
  return res;
};

async function runE2ETest() {
  console.log("==========================================================");
  console.log("🚀 STARTING COMPLETE ASSESSMENT PURCHASE FLOW E2E TEST");
  console.log("==========================================================");

  // STEP 1: Student Login
  console.log("\n[STEP 1] Logging in as test student...");
  const studentEmail = process.env.TEST_STUDENT_EMAIL || "verified@example.com";
  const studentPassword = process.env.TEST_STUDENT_PASSWORD || "secret";

  const loginReq = {
    body: {
      email: studentEmail,
      password: studentPassword,
    },
  };
  const loginRes = createMockRes();
  await authController.login(loginReq, loginRes);

  assert.equal(loginRes.statusCode, 200, `Login failed: ${JSON.stringify(loginRes.data)}`);
  assert(loginRes.data.token, "Login did not return a JWT token");
  const studentToken = loginRes.data.token;
  const studentUser = {
    id: loginRes.data.userId,
    _id: loginRes.data.userId,
    name: loginRes.data.name,
    email: loginRes.data.email,
    role: "student",
  };
  console.log(`✅ Student logged in successfully: ${studentUser.name} (${studentUser.email}), User ID: ${studentUser.id}`);

  // STEP 2 & 3: Find available paid assessment
  console.log("\n[STEP 2 & 3] Locating available paid assessment requiring payment...");
  const AssessmentModel = getModel("Assessment");
  const allAssessments = await AssessmentModel.find({});
  const paidAssessment = allAssessments.find((a) => Number(a.price) > 0 && a.status === "published");

  assert(paidAssessment, "No published paid assessment found in database!");
  const assessmentId = String(paidAssessment._id || paidAssessment.id);
  const basePrice = Number(paidAssessment.price);
  const transactionFee = Math.max(1, Math.ceil(basePrice * 0.01));
  const expectedTotalAmount = basePrice + transactionFee;
  console.log(`✅ Selected assessment: "${paidAssessment.name || paidAssessment.title}"`);
  console.log(`   Assessment ID: ${assessmentId}`);
  console.log(`   Base Price: ${basePrice} GMD, Fee: ${transactionFee} GMD, Expected Total: ${expectedTotalAmount} GMD`);

  // Ensure clean pre-test state for this student and assessment
  const AssessmentEnrollmentModel = getModel("AssessmentEnrollment");
  if (typeof AssessmentEnrollmentModel.deleteMany === "function") {
    await AssessmentEnrollmentModel.deleteMany({ studentId: studentUser.id, assessmentId });
  }

  // Verify access is blocked BEFORE payment
  console.log("\n[STEP 4 - PRE-CHECK] Verifying student has NO access before payment...");
  let accessGrantedBefore = false;
  const preCheckReq = {
    method: "POST",
    originalUrl: `/api/assessments/${assessmentId}/start`,
    params: { assessmentId },
    query: {},
    body: {},
    user: studentUser,
  };
  const preCheckRes = createMockRes();
  await checkAssessmentAccess(preCheckReq, preCheckRes, () => {
    accessGrantedBefore = true;
  });

  assert.strictEqual(accessGrantedBefore, false, "ERROR: Student already had access before paying!");
  assert(
    preCheckRes.statusCode === 402 || preCheckRes.statusCode === 403,
    `Expected status 402 or 403 before payment, got ${preCheckRes.statusCode}`
  );
  console.log(`✅ Pre-payment access denied as expected: Status ${preCheckRes.statusCode} - ${preCheckRes.data?.message}`);

  // STEP 5: Click payment button / Initiate payment with Modem Pay
  console.log("\n[STEP 5] Initiating payment request with Modem Pay...");
  const initiateReq = {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
    },
    user: studentUser,
    body: {
      productType: "assessment",
      productId: assessmentId,
      amount: expectedTotalAmount,
      currency: "GMD",
      email: studentUser.email,
      firstName: studentUser.name?.split(" ")[0] || "Student",
      lastName: studentUser.name?.split(" ")[1] || "Test",
      paymentSource: "Modem Pay",
      paymentMethod: "Modem Pay",
    },
  };
  const initiateRes = createMockRes();
  await paymentController.initiatePayment(initiateReq, initiateRes);

  assert.equal(initiateRes.statusCode, 200, `Initiate payment failed: ${JSON.stringify(initiateRes.data)}`);
  assert(initiateRes.data?.data?.paymentUrl, "No paymentUrl returned from initiatePayment");
  assert(initiateRes.data?.data?.paymentId, "No paymentId returned from initiatePayment");

  const session = initiateRes.data.data;
  console.log(`✅ Modem Pay payment process successfully started!`);
  console.log(`   Internal Payment ID: ${session.paymentId}`);
  console.log(`   Hosted Checkout URL: ${session.paymentUrl}`);
  console.log(`   Status: ${session.status}, Verification Status: ${session.verificationStatus}`);

  // Check hosted payment checkout URL format
  const isModemPayUrl = session.paymentUrl.includes("checkout.modempay.com") || session.paymentUrl.includes("modempay");
  console.log(`   Is valid Modem Pay checkout session: ${isModemPayUrl}`);

  // STEP 6 & 7: Verify payment on backend via Modem Pay Webhook
  console.log("\n[STEP 6 & 7] Processing Modem Pay payment completion / webhook...");
  const PaymentModel = getModel("Payment");
  const initiatedPayment = await PaymentModel.findOne({ paymentId: session.paymentId });
  assert(initiatedPayment, "Payment record not found in database after initiation");

  const modemPayTxnId = initiatedPayment.transactionId || `mp_txn_${Date.now()}`;
  const modemPayEventPayload = {
    event: "charge.succeeded",
    data: {
      id: modemPayTxnId,
      reference: session.paymentId,
      payment_intent_id: initiatedPayment.metadata?.modemPayId || modemPayTxnId,
      status: "completed",
      amount: expectedTotalAmount,
      currency: "GMD",
      customer_email: studentUser.email,
    },
  };

  const webhookReq = {
    method: "POST",
    headers: {},
    body: modemPayEventPayload,
  };
  const webhookRes = createMockRes();
  await paymentController.handleModemPayWebhook(webhookReq, webhookRes);

  assert.equal(webhookRes.statusCode, 200, `Webhook processing failed: ${JSON.stringify(webhookRes.data)}`);
  console.log(`✅ Modem Pay webhook processed successfully: ${JSON.stringify(webhookRes.data)}`);

  // STEP 8: Confirm database records payment as successful
  console.log("\n[STEP 8] Confirming payment recorded as successful in database...");
  const finalizedPayment = await PaymentModel.findOne({ paymentId: session.paymentId });
  assert.equal(finalizedPayment.status, "completed", `Payment status is ${finalizedPayment.status}, expected completed`);
  assert.equal(finalizedPayment.verificationStatus, "verified", `Verification status is ${finalizedPayment.verificationStatus}, expected verified`);
  console.log(`✅ Payment verified in DB: Status=${finalizedPayment.status}, VerificationStatus=${finalizedPayment.verificationStatus}, VerifiedAt=${finalizedPayment.verifiedAt}`);

  // STEP 9: Confirm student receives exactly 30 days of access
  console.log("\n[STEP 9] Confirming exactly 30 days of access granted in AssessmentEnrollment...");
  const enrollment = await AssessmentEnrollmentModel.findOne({
    studentId: studentUser.id,
    assessmentId: assessmentId,
  });

  assert(enrollment, "No AssessmentEnrollment found for student and assessment!");
  assert.equal(enrollment.accessGranted, true, "accessGranted is not true");
  assert.equal(enrollment.accessStatus, "active", "accessStatus is not active");
  assert.equal(enrollment.paymentStatus, "paid", "paymentStatus is not paid");

  const startDate = new Date(enrollment.accessStartDate || enrollment.paymentDate || finalizedPayment.verifiedAt);
  const expiryDate = new Date(enrollment.accessExpiresAt || enrollment.expiryDate);
  const durationMs = expiryDate.getTime() - startDate.getTime();
  const durationDays = Math.round(durationMs / (1000 * 60 * 60 * 24));

  console.log(`   Enrollment ID: ${enrollment._id || enrollment.id}`);
  console.log(`   Access Start Date: ${startDate.toISOString()}`);
  console.log(`   Access Expiry Date: ${expiryDate.toISOString()}`);
  console.log(`   Calculated Access Duration: ${durationDays} days`);

  assert.equal(durationDays, 30, `Expected exactly 30 days of access, got ${durationDays} days`);
  console.log(`✅ Exactly 30 days of access confirmed!`);

  // STEP 10: Confirm assessment becomes available only after successful payment
  console.log("\n[STEP 10] Verifying assessment access is now GRANTED...");
  let accessGrantedAfter = false;
  const postCheckReq = {
    method: "POST",
    originalUrl: `/api/assessments/${assessmentId}/start`,
    params: { assessmentId },
    query: {},
    body: {},
    user: studentUser,
  };
  const postCheckRes = createMockRes();
  await checkAssessmentAccess(postCheckReq, postCheckRes, () => {
    accessGrantedAfter = true;
  });

  assert.strictEqual(accessGrantedAfter, true, `ERROR: Access was NOT granted after payment! Status: ${postCheckRes.statusCode}, Data: ${JSON.stringify(postCheckRes.data)}`);
  console.log(`✅ Assessment access is active and granted!`);

  console.log("\n==========================================================");
  console.log("🎉 ALL 10 STEPS OF THE ASSESSMENT PURCHASE FLOW PASSED!");
  console.log("==========================================================");
}

runE2ETest().catch((err) => {
  console.error("\n❌ E2E TEST FAILED:", err);
  process.exit(1);
});
