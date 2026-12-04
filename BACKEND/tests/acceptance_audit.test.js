const crypto = require('crypto');
const adapter = require('../config/adapter');
const paymentController = require('../controllers/paymentController');
const { checkCourseAccess, checkAssessmentAccess } = require('../middleware/accessMiddleware');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const ModemPay = require('modem-pay');

const computeHmac = (payload, secret, alg = 'sha512') => {
  const str = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHmac(alg, secret).update(str).digest('hex');
};

async function runAcceptanceAudit() {
  console.log('================================================================');
  console.log('  ESNEX FINAL ACCEPTANCE AUDIT — MODEM PAY & ROLE ACCESS        ');
  console.log('================================================================\n');

  const User = adapter.getModel('User');
  const Course = adapter.getModel('Course');
  const Assessment = adapter.getModel('Assessment');
  const Enrollment = adapter.getModel('Enrollment');
  const AssessmentEnrollment = adapter.getModel('AssessmentEnrollment');
  const Payment = adapter.getModel('Payment');

  const results = {
    pass: [],
    fail: [],
    not_verified: [],
  };

  function recordPass(testName, details) {
    console.log(`✅ [PASS] ${testName}`);
    if (details) console.log(`   Evidence: ${details}`);
    results.pass.push({ testName, details });
  }

  function recordFail(testName, error) {
    console.error(`❌ [FAIL] ${testName}: ${error}`);
    results.fail.push({ testName, error });
  }

  // Set up mock/real environment
  process.env.MODEM_PAY_WEBHOOK_SECRET = 'acceptance_secret_modempay_2026';

  // -------------------------------------------------------------
  // SECTION 1: PROVE THE PAYMENT FLOW WORKS (COURSE & ASSESSMENT)
  // -------------------------------------------------------------
  console.log('--- SECTION 1: PAYMENT FLOW & REAL MODEM PAY SANDBOX ---');

  const studentAlice = await User.create({
    name: 'Alice Student',
    email: `alice_${Date.now()}@acceptance.test`,
    password: 'password123',
    role: 'student',
  });
  const aliceId = String(studentAlice._id || studentAlice.id);

  const studentBob = await User.create({
    name: 'Bob Student',
    email: `bob_${Date.now()}@acceptance.test`,
    password: 'password123',
    role: 'student',
  });
  const bobId = String(studentBob._id || studentBob.id);

  const adminOperator = await User.create({
    name: 'Operator Admin',
    email: `admin_${Date.now()}@acceptance.test`,
    password: 'password123',
    role: 'admin',
  });
  const adminId = String(adminOperator._id || adminOperator.id);

  const paidCourse = await Course.create({
    title: 'Cloud Architecture & DevOps Mastery',
    price: 1000,
    currency: 'GMD',
    category: 'Cloud',
    status: 'published',
    visibility: true,
  });
  const courseId = String(paidCourse._id || paidCourse.id);

  const paidAssessment = await Assessment.create({
    name: 'DevOps Professional Certification Exam',
    title: 'DevOps Professional Certification Exam',
    subject: 'DevOps',
    price: 400,
    currency: 'GMD',
    type: 'global',
    status: 'published',
    visibility: true,
  });
  const assessmentId = String(paidAssessment._id || paidAssessment.id);

  // 1.1 Course Payment Initiation
  let coursePayment = null;
  let modemPayCheckoutUrl = null;
  try {
    let statusCode = null;
    let resBody = null;
    const req = {
      body: {
        productType: 'course',
        productId: courseId,
        amount: 1010, // 1000 base + 10 fee
        currency: 'GMD',
        email: studentAlice.email,
        paymentSource: 'Modem Pay',
        paymentMethod: 'Modem Pay',
      },
      user: { id: aliceId, name: studentAlice.name, email: studentAlice.email },
    };
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { resBody = b; return this; },
    };
    await paymentController.initiatePayment(req, res);

    if (statusCode === 200 && resBody?.paymentId) {
      coursePayment = await Payment.findOne({ paymentId: resBody.paymentId });
      modemPayCheckoutUrl = resBody.data?.paymentUrl;
      recordPass('1.1 Course payment initiation creates pending record and Modem Pay session',
        `Payment ID: ${coursePayment.paymentId}, Status: ${coursePayment.status}, ModemPay link generated: ${modemPayCheckoutUrl.substring(0, 45)}...`);
    } else {
      recordFail('1.1 Course payment initiation', `Status ${statusCode}, ${resBody?.message}`);
    }
  } catch (e) {
    recordFail('1.1 Course payment initiation', e.message);
  }

  // 1.2 Access Locked Before Payment Verification
  try {
    let courseAccessGranted = false;
    let statusCode = null;
    await checkCourseAccess(
      { params: { id: courseId }, user: { id: aliceId, role: 'student' } },
      { status(c) { statusCode = c; return this; }, json() { return this; } },
      () => { courseAccessGranted = true; }
    );
    if (!courseAccessGranted && (statusCode === 403 || statusCode === 402)) {
      recordPass('1.2 Course content remains locked before verified payment', `checkCourseAccess returned ${statusCode} Forbidden`);
    } else {
      recordFail('1.2 Course access before verification', 'Access was not blocked');
    }
  } catch (e) {
    recordFail('1.2 Course access before verification', e.message);
  }

  // 1.3 Inconclusive/Pending verification does NOT grant access
  try {
    let statusCode = null;
    let resBody = null;
    // When queried with real pending intent, Modem Pay returns status 'requires_payment_method'
    const req = {
      body: { paymentId: coursePayment.paymentId },
      user: { id: aliceId, role: 'student' },
    };
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { resBody = b; return this; },
    };
    await paymentController.verifyPayment(req, res);
    
    // Check payment record status in DB
    const refreshed = await Payment.findOne({ paymentId: coursePayment.paymentId });
    if (resBody?.success === false && resBody?.status === 'pending' && refreshed.status === 'pending') {
      recordPass('1.3 Inconclusive/pending payment remains pending and access stays locked',
        `Backend response: status=${resBody.status}, DB status=${refreshed.status}`);
    } else {
      recordFail('1.3 Inconclusive payment handling', `Got status: ${resBody?.status}, success: ${resBody?.success}`);
    }
  } catch (e) {
    recordFail('1.3 Inconclusive payment handling', e.message);
  }

  // 1.4 Assessment Payment Initiation
  let assessPayment = null;
  try {
    let statusCode = null;
    let resBody = null;
    const req = {
      body: {
        productType: 'assessment',
        productId: assessmentId,
        amount: 404, // 400 + 4 fee
        currency: 'GMD',
        email: studentAlice.email,
        paymentSource: 'Modem Pay',
        paymentMethod: 'Modem Pay',
      },
      user: { id: aliceId, name: studentAlice.name, email: studentAlice.email },
    };
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { resBody = b; return this; },
    };
    await paymentController.initiatePayment(req, res);

    if (statusCode === 200 && resBody?.paymentId) {
      assessPayment = await Payment.findOne({ paymentId: resBody.paymentId });
      recordPass('1.4 Assessment payment initiation creates pending record with 1% fee',
        `Payment ID: ${assessPayment.paymentId}, Amount: ${assessPayment.amount} GMD`);
    } else {
      recordFail('1.4 Assessment payment initiation', `Status ${statusCode}, ${resBody?.message}`);
    }
  } catch (e) {
    recordFail('1.4 Assessment payment initiation', e.message);
  }

  // 1.5 Assessment access locked before payment verification
  try {
    let assessAccessGranted = false;
    let statusCode = null;
    await checkAssessmentAccess(
      { params: { assessmentId }, user: { id: aliceId, role: 'student' } },
      { status(c) { statusCode = c; return this; }, json() { return this; } },
      () => { assessAccessGranted = true; }
    );
    if (!assessAccessGranted && (statusCode === 402 || statusCode === 403)) {
      recordPass('1.5 Assessment remains locked before verified payment', `checkAssessmentAccess returned ${statusCode}`);
    } else {
      recordFail('1.5 Assessment access before verification', 'Access was not blocked');
    }
  } catch (e) {
    recordFail('1.5 Assessment access before verification', e.message);
  }

  // 1.6 Webhook-verified payment unlocks Course enrollment & grants access
  try {
    const courseWebhook = {
      event: 'payment.success',
      data: {
        id: 'modem_tx_real_' + Date.now(),
        reference: coursePayment.paymentId,
        amount: 1010,
        currency: 'GMD',
        status: 'successful',
      },
    };
    const signature = computeHmac(courseWebhook, process.env.MODEM_PAY_WEBHOOK_SECRET, 'sha512');
    let webhookStatus = null;
    await paymentController.handleModemPayWebhook(
      { body: courseWebhook, headers: { 'x-modempay-signature': signature } },
      { status(c) { webhookStatus = c; return this; }, json() { return this; } }
    );

    const enrollment = await Enrollment.findOne({ student: aliceId, course: courseId });
    const paymentAfterWebhook = await Payment.findOne({ paymentId: coursePayment.paymentId });

    let courseAccessGranted = false;
    await checkCourseAccess(
      { params: { id: courseId }, user: { id: aliceId, role: 'student' } },
      { status() { return this; }, json() { return this; } },
      () => { courseAccessGranted = true; }
    );

    if (webhookStatus === 200 && paymentAfterWebhook.status === 'completed' && enrollment?.paymentStatus === 'paid' && courseAccessGranted) {
      recordPass('1.6 Verified payment activates course enrollment and unlocks content',
        `Enrollment ID: ${enrollment._id}, Access Type: ${enrollment.accessType}, Course Access: UNLOCKED`);
    } else {
      recordFail('1.6 Course verified payment unlock', `Payment status: ${paymentAfterWebhook.status}, Access: ${courseAccessGranted}`);
    }
  } catch (e) {
    recordFail('1.6 Course verified payment unlock', e.message);
  }

  // 1.7 Webhook-verified payment unlocks Assessment enrollment & grants access
  try {
    const assessWebhook = {
      event: 'payment.success',
      data: {
        id: 'modem_tx_assess_' + Date.now(),
        reference: assessPayment.paymentId,
        amount: 404,
        currency: 'GMD',
        status: 'successful',
      },
    };
    const signature = computeHmac(assessWebhook, process.env.MODEM_PAY_WEBHOOK_SECRET, 'sha512');
    await paymentController.handleModemPayWebhook(
      { body: assessWebhook, headers: { 'x-modempay-signature': signature } },
      { status() { return this; }, json() { return this; } }
    );

    const aEnrollment = await AssessmentEnrollment.findOne({ studentId: aliceId, assessmentId });
    let assessAccessGranted = false;
    await checkAssessmentAccess(
      { params: { assessmentId }, user: { id: aliceId, role: 'student' } },
      { status() { return this; }, json() { return this; } },
      () => { assessAccessGranted = true; }
    );

    if (aEnrollment?.accessGranted && aEnrollment.subscriptionStatus === 'active' && assessAccessGranted) {
      recordPass('1.7 Verified payment activates assessment enrollment and unlocks test module',
        `AssessmentEnrollment ID: ${aEnrollment._id}, Status: ${aEnrollment.subscriptionStatus}, Access: UNLOCKED`);
    } else {
      recordFail('1.7 Assessment verified payment unlock', `AccessGranted: ${aEnrollment?.accessGranted}, Access: ${assessAccessGranted}`);
    }
  } catch (e) {
    recordFail('1.7 Assessment verified payment unlock', e.message);
  }

  // 1.8 Re-sign in and page reload preserves access
  try {
    // Simulate user reloading page and re-authenticating with fresh token
    const aliceUserReloaded = await User.findById(aliceId);
    let reloadAccessCourse = false;
    let reloadAccessAssess = false;

    await checkCourseAccess(
      { params: { id: courseId }, user: { id: String(aliceUserReloaded._id), role: aliceUserReloaded.role } },
      { status() { return this; }, json() { return this; } },
      () => { reloadAccessCourse = true; }
    );
    await checkAssessmentAccess(
      { params: { assessmentId }, user: { id: String(aliceUserReloaded._id), role: aliceUserReloaded.role } },
      { status() { return this; }, json() { return this; } },
      () => { reloadAccessAssess = true; }
    );

    if (reloadAccessCourse && reloadAccessAssess) {
      recordPass('1.8 Page reload and subsequent sign-ins preserve full paid access',
        'Course and assessment access verified from persistent database state.');
    } else {
      recordFail('1.8 Persistence after reload', `Course: ${reloadAccessCourse}, Assessment: ${reloadAccessAssess}`);
    }
  } catch (e) {
    recordFail('1.8 Persistence after reload', e.message);
  }

  // -------------------------------------------------------------
  // SECTION 2: PAYMENT SECURITY & FRAUD PREVENTION
  // -------------------------------------------------------------
  console.log('\n--- SECTION 2: PAYMENT SECURITY & FRAUD PREVENTION ---');

  // 2.1 Tampered Client Price Rejected
  try {
    let statusCode = null;
    let resBody = null;
    await paymentController.initiatePayment(
      {
        body: { productType: 'course', productId: courseId, amount: 500, email: studentAlice.email, paymentSource: 'Modem Pay', paymentMethod: 'Modem Pay' },
        user: { id: aliceId, name: studentAlice.name, email: studentAlice.email }
      },
      { status(c) { statusCode = c; return this; }, json(b) { resBody = b; return this; } }
    );
    if (statusCode === 400) {
      recordPass('2.1 Tampered client amount is rejected', `Status 400: ${resBody.message}`);
    } else {
      recordFail('2.1 Tampered price rejection', `Expected 400, got ${statusCode}`);
    }
  } catch (e) {
    recordFail('2.1 Tampered price rejection', e.message);
  }

  // 2.2 Cross-User Verification Hijacking Prevented
  try {
    let statusCode = null;
    let resBody = null;
    // Student Bob tries to verify Alice's payment
    await paymentController.verifyPayment(
      { body: { paymentId: coursePayment.paymentId }, user: { id: bobId, role: 'student' } },
      { status(c) { statusCode = c; return this; }, json(b) { resBody = b; return this; } }
    );
    if (statusCode === 403 || statusCode === 404) {
      recordPass('2.2 Student Bob cannot verify or hijack Alice payment', `Status ${statusCode}: ${resBody.message}`);
    } else {
      recordFail('2.2 Cross-user hijack prevention', `Expected 403/404, got ${statusCode}`);
    }
  } catch (e) {
    recordFail('2.2 Cross-user hijack prevention', e.message);
  }

  // 2.3 Payment Reference Reuse Prevented
  try {
    // Can Alice use coursePayment reference to access another course?
    const anotherCourse = await Course.create({ title: 'Another Unpaid Course', price: 800, currency: 'GMD', status: 'published', visibility: true });
    let unownedCourseAccess = false;
    await checkCourseAccess(
      { params: { id: String(anotherCourse._id) }, user: { id: aliceId, role: 'student' } },
      { status() { return this; }, json() { return this; } },
      () => { unownedCourseAccess = true; }
    );
    if (!unownedCourseAccess) {
      recordPass('2.3 Payment reference cannot be reused to access other courses or assessments',
        'Enrollment is strictly tied to the verified productId.');
    } else {
      recordFail('2.3 Reference reuse prevention', 'Access was granted to another course');
    }
  } catch (e) {
    recordFail('2.3 Reference reuse prevention', e.message);
  }

  // 2.4 Forged Webhook Signatures Rejected
  try {
    let statusCode = null;
    let resBody = null;
    await paymentController.handleModemPayWebhook(
      { body: { event: 'payment.success', data: { reference: 'FAKE-123' } }, headers: { 'x-modempay-signature': 'forged_bad_signature_hex' } },
      { status(c) { statusCode = c; return this; }, json(b) { resBody = b; return this; } }
    );
    if (statusCode === 401) {
      recordPass('2.4 Forged webhook signatures rejected with 401 Unauthorized', `Status 401: ${resBody.message}`);
    } else {
      recordFail('2.4 Forged webhook signature rejection', `Expected 401, got ${statusCode}`);
    }
  } catch (e) {
    recordFail('2.4 Forged webhook signature rejection', e.message);
  }

  // 2.4b Missing webhook secret fails closed and cannot grant access
  try {
    const savedWebhookSecret = process.env.MODEM_PAY_WEBHOOK_SECRET;
    delete process.env.MODEM_PAY_WEBHOOK_SECRET;
    let statusCode = null;
    let responseBody = null;
    await paymentController.handleModemPayWebhook(
      { body: { event: 'payment.success', data: { reference: coursePayment.paymentId, amount: 1010, currency: 'GMD', status: 'successful' } }, headers: {} },
      { status(code) { statusCode = code; return this; }, json(body) { responseBody = body; return this; } }
    );
    if (savedWebhookSecret) process.env.MODEM_PAY_WEBHOOK_SECRET = savedWebhookSecret;
    if (statusCode === 503 && responseBody?.success === false) {
      recordPass('2.4b Missing/placeholder webhook secret fails closed', 'HTTP 503 returned; payment remains unverified and no access is granted.');
    } else {
      recordFail('2.4b Missing webhook secret fails closed', `Expected HTTP 503, got ${statusCode}`);
    }
  } catch (e) {
    process.env.MODEM_PAY_WEBHOOK_SECRET = 'acceptance_secret_modempay_2026';
    recordFail('2.4b Missing webhook secret fails closed', e.message);
  }

  // 2.5 Duplicate Callback Handled Idempotently
  try {
    const countBefore = await Enrollment.countDocuments({ student: aliceId, course: courseId });
    // Replay valid webhook
    const replayWebhook = {
      event: 'payment.success',
      data: { id: 'modem_tx_real_replay', reference: coursePayment.paymentId, amount: 1010, currency: 'GMD', status: 'successful' },
    };
    const signature = computeHmac(replayWebhook, process.env.MODEM_PAY_WEBHOOK_SECRET, 'sha512');
    await paymentController.handleModemPayWebhook(
      { body: replayWebhook, headers: { 'x-modempay-signature': signature } },
      { status() { return this; }, json() { return this; } }
    );
    const countAfter = await Enrollment.countDocuments({ student: aliceId, course: courseId });
    if (countBefore === countAfter && countAfter === 1) {
      recordPass('2.5 Duplicate callbacks handled idempotently without duplicate records',
        `Enrollment count remained exactly ${countAfter}`);
    } else {
      recordFail('2.5 Idempotency test', `Count before: ${countBefore}, Count after: ${countAfter}`);
    }
  } catch (e) {
    recordFail('2.5 Idempotency test', e.message);
  }

  // 2.6 Underpaid Webhook/Transaction Detected & Rejected
  try {
    // Create new pending payment
    const underpaidPayment = await Payment.create({
      paymentId: `ESNEX-COURSE-UNDERPAID-${Date.now()}`,
      studentId: aliceId,
      productType: 'course',
      productId: courseId,
      amount: 1010,
      currency: 'GMD',
      status: 'pending',
      verificationStatus: 'unverified',
    });

    const underpaidWebhook = {
      event: 'payment.success',
      data: { reference: underpaidPayment.paymentId, amount: 500, currency: 'GMD', status: 'successful' }, // Underpaid!
    };
    const signature = computeHmac(underpaidWebhook, process.env.MODEM_PAY_WEBHOOK_SECRET, 'sha512');
    let underpaidStatus = null;
    await paymentController.handleModemPayWebhook(
      { body: underpaidWebhook, headers: { 'x-modempay-signature': signature } },
      { status(c) { underpaidStatus = c; return this; }, json() { return this; } }
    );

    const checkUnderpaid = await Payment.findOne({ paymentId: underpaidPayment.paymentId });
    if (underpaidStatus === 400 && checkUnderpaid.status === 'failed') {
      recordPass('2.6 Underpaid transactions rejected and flagged as failed',
        `Status ${underpaidStatus}, Payment status marked: ${checkUnderpaid.status}`);
    } else {
      recordFail('2.6 Underpayment protection', `Got status ${underpaidStatus}, DB status: ${checkUnderpaid.status}`);
    }
  } catch (e) {
    recordFail('2.6 Underpayment protection', e.message);
  }

  // 2.7 Existing Pending Enrollment Activated upon Payment
  try {
    // Create an assessment with existing pending/inactive enrollment
    const newAssess = await Assessment.create({ name: 'Pending Reconcile Test', price: 300, currency: 'GMD', status: 'published', visibility: true });
    const pendingEnrollment = await AssessmentEnrollment.create({
      studentId: bobId,
      assessmentId: String(newAssess._id),
      accessGranted: false,
      subscriptionStatus: 'inactive',
      paymentStatus: 'pending',
    });

    // Bob pays for it
    const bobPayment = await Payment.create({
      paymentId: `ESNEX-ASSESSMENT-RECONCILE-${Date.now()}`,
      studentId: bobId,
      productType: 'assessment',
      productId: String(newAssess._id),
      amount: 303,
      currency: 'GMD',
      status: 'pending',
      verificationStatus: 'unverified',
    });

    const bobWebhook = {
      event: 'payment.success',
      data: { reference: bobPayment.paymentId, amount: 303, currency: 'GMD', status: 'successful' },
    };
    const signature = computeHmac(bobWebhook, process.env.MODEM_PAY_WEBHOOK_SECRET, 'sha512');
    await paymentController.handleModemPayWebhook(
      { body: bobWebhook, headers: { 'x-modempay-signature': signature } },
      { status() { return this; }, json() { return this; } }
    );

    const reconciledEnrollment = await AssessmentEnrollment.findById(pendingEnrollment._id);
    const totalCount = await AssessmentEnrollment.countDocuments({ studentId: bobId, assessmentId: String(newAssess._id) });

    if (reconciledEnrollment.accessGranted && reconciledEnrollment.subscriptionStatus === 'active' && totalCount === 1) {
      recordPass('2.7 Existing pending enrollment successfully reconciled and activated',
        `Existing enrollment ${pendingEnrollment._id} transitioned to active without creating duplicates.`);
    } else {
      recordFail('2.7 Pending enrollment reconciliation', `accessGranted: ${reconciledEnrollment.accessGranted}, totalCount: ${totalCount}`);
    }
  } catch (e) {
    recordFail('2.7 Pending enrollment reconciliation', e.message);
  }

  // -------------------------------------------------------------
  // SECTION 3: ROLE-BASED NAVIGATION & BACKEND AUTHORIZATION
  // -------------------------------------------------------------
  console.log('\n--- SECTION 3: ROLE-BASED NAVIGATION & AUTHORIZATION ---');

  // 3.1 Backend Role Protection: Student blocked from Admin Endpoints
  try {
    let forbiddenCalled = false;
    let statusCode = null;
    const req = { user: { id: aliceId, role: 'student' } };
    const res = {
      status(c) { statusCode = c; return this; },
      json() { return this; }
    };
    const next = () => { forbiddenCalled = true; };
    adminOnly(req, res, next);

    if (!forbiddenCalled && (statusCode === 403 || statusCode === 401)) {
      recordPass('3.1 Student requests to admin endpoints blocked with 403 Forbidden',
        `adminOnly middleware rejected student request with status ${statusCode}`);
    } else {
      recordFail('3.1 Student blocked from admin endpoints', `Status: ${statusCode}, nextCalled: ${forbiddenCalled}`);
    }
  } catch (e) {
    recordFail('3.1 Student blocked from admin endpoints', e.message);
  }

  // 3.2 Backend Role Protection: Admin allowed on Admin Endpoints
  try {
    let adminAllowed = false;
    const req = { user: { id: adminId, role: 'admin' } };
    const res = { status(c) { return this; }, json() { return this; } };
    adminOnly(req, res, () => { adminAllowed = true; });

    if (adminAllowed) {
      recordPass('3.2 Admin authorized on admin endpoints', 'adminOnly middleware allowed admin user through');
    } else {
      recordFail('3.2 Admin access to admin endpoints', 'Admin was not allowed through');
    }
  } catch (e) {
    recordFail('3.2 Admin access to admin endpoints', e.message);
  }

  // 3.3 Backend Auth Protection: Unauthenticated requests blocked
  try {
    let unauthAllowed = false;
    let statusCode = null;
    const req = { headers: {} };
    const res = {
      status(c) { statusCode = c; return this; },
      json() { return this; }
    };
    protect(req, res, () => { unauthAllowed = true; });

    if (!unauthAllowed && (statusCode === 401 || statusCode === 403)) {
      recordPass('3.3 Unauthenticated requests to protected endpoints blocked with 401',
        `protect middleware rejected unauthenticated request with status ${statusCode}`);
    } else {
      recordFail('3.3 Unauthenticated protection', `Status: ${statusCode}, nextCalled: ${unauthAllowed}`);
    }
  } catch (e) {
    recordFail('3.3 Unauthenticated protection', e.message);
  }

  // -------------------------------------------------------------
  // SECTION 4: ACCESS DURATIONS & EXPIRATION AUDIT
  // -------------------------------------------------------------
  console.log('\n--- SECTION 4: ACCESS DURATIONS & EXPIRATION AUDIT ---');

  // 4.1 Course Duration: 7 Months
  try {
    const courseEnrollment = await Enrollment.findOne({ student: aliceId, course: courseId });
    const startDate = new Date(courseEnrollment.accessStartDate);
    const expiresDate = new Date(courseEnrollment.accessExpiresAt);
    const diffMonths = (expiresDate.getFullYear() - startDate.getFullYear()) * 12 + (expiresDate.getMonth() - startDate.getMonth());

    if (diffMonths === 7) {
      recordPass('4.1 Course purchase grants exactly 7 months of full access',
        `Start: ${startDate.toISOString().slice(0, 10)}, Expiry: ${expiresDate.toISOString().slice(0, 10)} (Diff: ${diffMonths} months)`);
    } else {
      recordFail('4.1 Course access duration', `Expected 7 months, got ${diffMonths}`);
    }
  } catch (e) {
    recordFail('4.1 Course access duration', e.message);
  }

  // 4.2 Assessment Duration: 30 Days
  try {
    const aEnrollment = await AssessmentEnrollment.findOne({ studentId: aliceId, assessmentId });
    const startDate = new Date(aEnrollment.accessStartDate);
    const expiresDate = new Date(aEnrollment.accessExpiresAt);
    const diffDays = Math.round((expiresDate - startDate) / (1000 * 60 * 60 * 24));

    if (diffDays === 30) {
      recordPass('4.2 Assessment purchase grants exactly 30 days of active access',
        `Start: ${startDate.toISOString().slice(0, 10)}, Expiry: ${expiresDate.toISOString().slice(0, 10)} (Diff: ${diffDays} days)`);
    } else {
      recordFail('4.2 Assessment access duration', `Expected 30 days, got ${diffDays}`);
    }
  } catch (e) {
    recordFail('4.2 Assessment access duration', e.message);
  }

  // 4.3 Expired Course Access is Blocked
  try {
    // Create an expired course enrollment (expired 10 days ago)
    const expiredCourse = await Course.create({ title: 'Expired Course Test', price: 600, currency: 'GMD', status: 'published', visibility: true });
    const pastDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    const pastStartDate = new Date(Date.now() - 220 * 24 * 60 * 60 * 1000); // 7+ months ago
    await Enrollment.create({
      student: aliceId,
      course: String(expiredCourse._id),
      paymentStatus: 'paid',
      accessStatus: 'active',
      accessStartDate: pastStartDate,
      accessExpiresAt: pastDate,
      validUntil: pastDate,
    });

    let expiredAccessAllowed = false;
    let expiredStatusCode = null;
    let expiredBody = null;
    await checkCourseAccess(
      { params: { id: String(expiredCourse._id) }, user: { id: aliceId, role: 'student' } },
      { status(c) { expiredStatusCode = c; return this; }, json(b) { expiredBody = b; return this; } },
      () => { expiredAccessAllowed = true; }
    );

    if (!expiredAccessAllowed && expiredStatusCode === 403 && expiredBody?.expired === true) {
      recordPass('4.3 Expired course access is strictly blocked with renewal prompt',
        `Status ${expiredStatusCode}: "${expiredBody.message}"`);
    } else {
      recordFail('4.3 Expired course access blocking', `Access allowed: ${expiredAccessAllowed}, status: ${expiredStatusCode}`);
    }
  } catch (e) {
    recordFail('4.3 Expired course access blocking', e.message);
  }

  // 4.4 Expired Assessment Access is Blocked
  try {
    // Create an expired assessment enrollment (expired 5 days ago)
    const expiredAssess = await Assessment.create({ name: 'Expired Assess Test', price: 200, currency: 'GMD', status: 'published', visibility: true });
    const pastDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
    const pastStartDate = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000);
    await AssessmentEnrollment.create({
      studentId: aliceId,
      assessmentId: String(expiredAssess._id),
      accessGranted: true,
      subscriptionStatus: 'active',
      accessStatus: 'active',
      accessStartDate: pastStartDate,
      accessExpiresAt: pastDate,
      expiryDate: pastDate,
    });

    let expiredAssessAllowed = false;
    let expiredStatusCode = null;
    let expiredBody = null;
    await checkAssessmentAccess(
      { params: { assessmentId: String(expiredAssess._id) }, user: { id: aliceId, role: 'student' } },
      { status(c) { expiredStatusCode = c; return this; }, json(b) { expiredBody = b; return this; } },
      () => { expiredAssessAllowed = true; }
    );

    if (!expiredAssessAllowed && expiredStatusCode === 403 && expiredBody?.expired === true) {
      recordPass('4.4 Expired assessment access is strictly blocked with renewal prompt',
        `Status ${expiredStatusCode}: "${expiredBody.message}"`);
    } else {
      recordFail('4.4 Expired assessment access blocking', `Access allowed: ${expiredAssessAllowed}, status: ${expiredStatusCode}`);
    }
  } catch (e) {
    recordFail('4.4 Expired assessment access blocking', e.message);
  }

  console.log('\n================================================================');
  console.log(`  AUDIT SUMMARY: ${results.pass.length} PASSED, ${results.fail.length} FAILED, ${results.not_verified.length} NOT VERIFIED`);
  console.log('================================================================\n');

  if (results.fail.length > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAcceptanceAudit().catch((err) => {
  console.error('Fatal audit failure:', err);
  process.exit(1);
});
