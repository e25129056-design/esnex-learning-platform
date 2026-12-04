const path = require('path');
const crypto = require('crypto');
const adapter = require('../config/adapter');
const paymentController = require('../controllers/paymentController');
const { checkCourseAccess, checkAssessmentAccess } = require('../middleware/accessMiddleware');

const computeHmac = (payload, secret, alg = 'sha512') => {
  const str = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHmac(alg, secret).update(str).digest('hex');
};

async function runTests() {
  console.log('=== STARTING ESNEX PAYMENT SYSTEM & ACCESS TESTS ===\n');

  const User = adapter.getModel('User');
  const Course = adapter.getModel('Course');
  const Assessment = adapter.getModel('Assessment');
  const Enrollment = adapter.getModel('Enrollment');
  const AssessmentEnrollment = adapter.getModel('AssessmentEnrollment');
  const Payment = adapter.getModel('Payment');

  // 1. Create Test Users
  const studentUser = await User.create({
    name: 'Alice Student',
    email: `alice_${Date.now()}@example.com`,
    password: 'password123',
    role: 'student',
  });
  const studentId = String(studentUser._id || studentUser.id);

  const anotherStudent = await User.create({
    name: 'Bob Student',
    email: `bob_${Date.now()}@example.com`,
    password: 'password123',
    role: 'student',
  });
  const anotherStudentId = String(anotherStudent._id || anotherStudent.id);

  const adminUser = await User.create({
    name: 'Root Admin',
    email: `admin_${Date.now()}@example.com`,
    password: 'password123',
    role: 'admin',
  });

  // 2. Create Paid Course & Paid Assessment
  const course = await Course.create({
    title: 'Advanced Full Stack Web Dev',
    name: 'Advanced Full Stack Web Dev',
    price: 500,
    currency: 'GMD',
    category: 'Engineering',
    status: 'published',
    visibility: true,
  });
  const courseId = String(course._id || course.id);

  const assessment = await Assessment.create({
    name: 'Full Stack Engineering Final Exam',
    title: 'Full Stack Engineering Final Exam',
    subject: 'Web Dev',
    price: 250,
    currency: 'GMD',
    type: 'global',
    status: 'published',
    visibility: true,
  });
  const assessmentId = String(assessment._id || assessment.id);

  console.log(`[SETUP] Student ID: ${studentId}, Course ID: ${courseId}, Assessment ID: ${assessmentId}`);

  // ----------------------------------------------------
  // TEST 1: Initiate Payment with incorrect amount must fail
  // ----------------------------------------------------
  console.log('\n[TEST 1] Initiate payment rejects underpriced/manipulated amount');
  {
    let statusCode = null;
    let resBody = null;
    const req = {
      body: {
        productType: 'course',
        productId: courseId,
        amount: 450, // Correct is 500 + 5 fee = 505
        email: studentUser.email,
        paymentSource: 'Modem Pay',
        paymentMethod: 'Modem Pay',
      },
      user: { id: studentId, name: studentUser.name, email: studentUser.email },
    };
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { resBody = b; return this; },
    };
    await paymentController.initiatePayment(req, res);
    console.log(`  -> status: ${statusCode}, message: ${resBody?.message}`);
    if (statusCode !== 400) throw new Error('Expected 400 when amount does not match price + 1% fee');
    console.log('  [PASS] Tampered amount rejected successfully.');
  }

  // ----------------------------------------------------
  // TEST 2: Initiate Course Payment with valid amount
  // ----------------------------------------------------
  console.log('\n[TEST 2] Initiate genuine course payment');
  let coursePaymentRecord = null;
  {
    let statusCode = null;
    let resBody = null;
    const req = {
      body: {
        productType: 'course',
        productId: courseId,
        amount: 505, // 500 + 5 fee
        currency: 'GMD',
        email: studentUser.email,
        paymentSource: 'Modem Pay',
        paymentMethod: 'Modem Pay',
      },
      user: { id: studentId, name: studentUser.name, email: studentUser.email },
    };
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { resBody = b; return this; },
    };
    await paymentController.initiatePayment(req, res);
    console.log(`  -> status: ${statusCode}, paymentId: ${resBody?.paymentId}`);
    if (statusCode !== 200 || !resBody?.paymentId) throw new Error('Failed to initiate course payment');
    
    coursePaymentRecord = await Payment.findOne({ paymentId: resBody.paymentId });
    if (!coursePaymentRecord || coursePaymentRecord.status !== 'pending' || coursePaymentRecord.verificationStatus !== 'unverified') {
      throw new Error('Payment record should be created with pending / unverified state');
    }
    console.log('  [PASS] Payment initiated with pending/unverified state.');
  }

  // ----------------------------------------------------
  // TEST 3: Access Middleware blocks unverified payment
  // ----------------------------------------------------
  console.log('\n[TEST 3] Course content access is strictly blocked before verified payment');
  {
    let accessGranted = false;
    let statusCode = null;
    let resBody = null;
    const req = {
      params: { id: courseId },
      user: { id: studentId, role: 'student' },
    };
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { resBody = b; return this; },
    };
    const next = () => { accessGranted = true; };
    await checkCourseAccess(req, res, next);
    console.log(`  -> accessGranted: ${accessGranted}, statusCode: ${statusCode}, message: ${resBody?.message}`);
    if (accessGranted || (statusCode !== 403 && statusCode !== 402)) {
      throw new Error('Access middleware should strictly block access for unverified payment');
    }
    console.log('  [PASS] Access blocked as expected.');
  }

  // ----------------------------------------------------
  // TEST 4: Student cannot verify someone else's payment
  // ----------------------------------------------------
  console.log('\n[TEST 4] Student cannot verify or hijack another student payment');
  {
    let statusCode = null;
    let resBody = null;
    const req = {
      body: { paymentId: coursePaymentRecord.paymentId },
      user: { id: anotherStudentId, role: 'student' },
    };
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { resBody = b; return this; },
    };
    await paymentController.verifyPayment(req, res);
    console.log(`  -> status: ${statusCode}, message: ${resBody?.message}`);
    if (statusCode !== 403 && statusCode !== 404) throw new Error('Expected 403 or 404 when user does not own payment record');
    console.log('  [PASS] Cross-user payment hijacking prevented.');
  }

  // ----------------------------------------------------
  // TEST 5: Client-supplied fake status="completed" is rejected
  // ----------------------------------------------------
  console.log('\n[TEST 5] Client cannot grant self-access with fake status: completed parameter');
  {
    let statusCode = null;
    let resBody = null;
    const req = {
      body: {
        paymentId: coursePaymentRecord.paymentId,
        status: 'completed', // Client attempts to pass fake status!
        paid: true,
      },
      user: { id: studentId, role: 'student' },
    };
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { resBody = b; return this; },
    };
    await paymentController.verifyPayment(req, res);
    console.log(`  -> status: ${statusCode}, success: ${resBody?.success}`);
    
    // Check payment record in DB
    const checkPayment = await Payment.findOne({ paymentId: coursePaymentRecord.paymentId });
    if (checkPayment.status === 'completed' && checkPayment.verificationStatus === 'verified') {
      throw new Error('Payment was wrongly marked completed from client fake status!');
    }
    console.log('  [PASS] Client fake status rejected, access remains locked.');
  }

  // ----------------------------------------------------
  // TEST 6: Webhook completes genuine payment and grants course access
  // ----------------------------------------------------
  console.log('\n[TEST 6] Modem Pay Webhook verification (sha512 signature)');
  {
    process.env.MODEM_PAY_WEBHOOK_SECRET = 'secret_webhook_key_123';
    const webhookPayload = {
      event: 'payment.success',
      data: {
        id: 'modem_tx_' + Date.now(),
        reference: coursePaymentRecord.paymentId,
        amount: 505,
        currency: 'GMD',
        status: 'successful',
      },
    };
    const validSignature = computeHmac(webhookPayload, process.env.MODEM_PAY_WEBHOOK_SECRET, 'sha512');

    let statusCode = null;
    let resBody = null;
    const req = {
      body: webhookPayload,
      headers: { 'x-modempay-signature': validSignature },
    };
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { resBody = b; return this; },
    };
    await paymentController.handleModemPayWebhook(req, res);
    console.log(`  -> status: ${statusCode}, message: ${resBody?.message}`);
    if (statusCode !== 200) throw new Error('Webhook processing failed');

    // Check payment status
    const updatedPayment = await Payment.findOne({ paymentId: coursePaymentRecord.paymentId });
    if (updatedPayment.status !== 'completed' || updatedPayment.verificationStatus !== 'verified') {
      throw new Error('Payment status should be completed and verified after genuine webhook');
    }

    // Check enrollment created
    const enrollment = await Enrollment.findOne({ student: studentId, course: courseId });
    if (!enrollment || enrollment.paymentStatus !== 'paid' || enrollment.accessStatus !== 'active') {
      throw new Error('Course enrollment was not activated after payment completion');
    }
    console.log('  [PASS] Payment verified and enrollment active.');
  }

  // ----------------------------------------------------
  // TEST 7: Access Middleware allows verified course access
  // ----------------------------------------------------
  console.log('\n[TEST 7] Course content access is unlocked after verified payment');
  {
    let accessGranted = false;
    let statusCode = null;
    let resBody = null;
    const req = {
      params: { id: courseId },
      user: { id: studentId, role: 'student' },
    };
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { resBody = b; return this; },
    };
    const next = () => { accessGranted = true; };
    await checkCourseAccess(req, res, next);
    console.log(`  -> accessGranted: ${accessGranted}`);
    if (!accessGranted) throw new Error('Course access should be granted after verified payment');
    console.log('  [PASS] Course access unlocked successfully.');
  }

  // ----------------------------------------------------
  // TEST 8: Assessment Access - Initiate, Webhook, and Access Check
  // ----------------------------------------------------
  console.log('\n[TEST 8] Assessment payment and access verification');
  {
    // 8a. Check blocked before payment
    let accessGrantedBefore = false;
    const reqBefore = {
      params: { assessmentId },
      user: { id: studentId, role: 'student' },
    };
    const resBefore = {
      status(c) { return this; },
      json(b) { return this; },
    };
    await checkAssessmentAccess(reqBefore, resBefore, () => { accessGrantedBefore = true; });
    if (accessGrantedBefore) throw new Error('Assessment should be locked before payment');
    console.log('  [PASS] Assessment locked before payment.');

    // 8b. Initiate assessment payment (250 + 3 fee = 253)
    let assessPaymentId = null;
    const reqInit = {
      body: {
        productType: 'assessment',
        productId: assessmentId,
        amount: 253,
        currency: 'GMD',
        email: studentUser.email,
        paymentSource: 'Modem Pay',
        paymentMethod: 'Modem Pay',
      },
      user: { id: studentId, name: studentUser.name, email: studentUser.email },
    };
    const resInit = {
      status(c) { return this; },
      json(b) { assessPaymentId = b?.paymentId; return this; },
    };
    await paymentController.initiatePayment(reqInit, resInit);
    if (!assessPaymentId) throw new Error('Failed to initiate assessment payment');

    // 8c. Webhook confirms assessment payment
    const assessWebhookPayload = {
      event: 'payment.success',
      data: {
        id: 'modem_tx_assess_' + Date.now(),
        reference: assessPaymentId,
        amount: 253,
        currency: 'GMD',
        status: 'successful',
      },
    };
    const sig = computeHmac(assessWebhookPayload, process.env.MODEM_PAY_WEBHOOK_SECRET, 'sha512');
    await paymentController.handleModemPayWebhook(
      { body: assessWebhookPayload, headers: { 'x-modempay-signature': sig } },
      { status(c) { return this; }, json(b) { return this; } }
    );

    // 8d. Check AssessmentEnrollment exists and access is granted
    const aEnrollment = await AssessmentEnrollment.findOne({ studentId, assessmentId });
    if (!aEnrollment || !aEnrollment.accessGranted || aEnrollment.subscriptionStatus !== 'active') {
      throw new Error('Assessment enrollment was not granted after verified payment');
    }

    // 8e. Check checkAssessmentAccess middleware
    let accessGrantedAfter = false;
    const reqAfter = {
      params: { assessmentId },
      user: { id: studentId, role: 'student' },
    };
    const resAfter = {
      status(c) { return this; },
      json(b) { return this; },
    };
    await checkAssessmentAccess(reqAfter, resAfter, () => { accessGrantedAfter = true; });
    if (!accessGrantedAfter) throw new Error('Assessment access should be granted after verified payment');
    console.log('  [PASS] Assessment access granted after verified payment.');
  }

  // ----------------------------------------------------
  // TEST 9: Idempotency - Repeated Webhook and Verification
  // ----------------------------------------------------
  console.log('\n[TEST 9] Idempotent verification: no duplicate enrollments');
  {
    const initialCourseEnrollmentsCount = await Enrollment.countDocuments({ student: studentId, course: courseId });
    
    // Repeat webhook
    const repeatPayload = {
      event: 'payment.success',
      data: {
        reference: coursePaymentRecord.paymentId,
        amount: 505,
        status: 'successful',
      },
    };
    const repeatSig = computeHmac(repeatPayload, process.env.MODEM_PAY_WEBHOOK_SECRET, 'sha512');
    await paymentController.handleModemPayWebhook(
      { body: repeatPayload, headers: { 'x-modempay-signature': repeatSig } },
      { status(c) { return this; }, json(b) { return this; } }
    );

    const postEnrollmentsCount = await Enrollment.countDocuments({ student: studentId, course: courseId });
    if (initialCourseEnrollmentsCount !== postEnrollmentsCount) {
      throw new Error(`Duplicate enrollment created! Count was ${initialCourseEnrollmentsCount}, now ${postEnrollmentsCount}`);
    }
    console.log(`  [PASS] Idempotency preserved: exactly ${postEnrollmentsCount} enrollment record exists.`);
  }

  console.log('\n🎉 ALL PAYMENT & ACCESS ENFORCEMENT TESTS PASSED SUCCESSFULLY! 🎉\n');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('\n❌ TEST FAILED:', err && (err.stack || err.message));
  process.exit(1);
});
