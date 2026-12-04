#!/usr/bin/env node
require('dotenv').config({ path: require('node:path').resolve(__dirname, '..', '.env') });
const axios = require('axios');

const apiBase = String(process.env.API_BASE_URL || `http://127.0.0.1:${process.env.API_PORT || 5001}/api`).replace(/\/$/, '');
const token = String(process.env.ESNEX_TEST_TOKEN || '').trim();
const args = process.argv.slice(2);
const paymentIdIndex = args.indexOf('--payment-id');
const paymentId = paymentIdIndex >= 0 ? String(args[paymentIdIndex + 1] || '').trim() : '';
const api = axios.create({
  baseURL: apiBase,
  timeout: 20000,
  headers: token ? { Authorization: `Bearer ${token}` } : {},
});

function getList(responseData) {
  if (Array.isArray(responseData)) return responseData;
  for (const key of ['courses', 'data', 'items', 'results']) {
    if (Array.isArray(responseData?.[key])) return responseData[key];
  }
  if (Array.isArray(responseData?.data?.courses)) return responseData.data.courses;
  return [];
}

async function verifyExistingPayment(id) {
  const response = await api.post('/payments/verify', { paymentId: id, paymentSource: 'Modem Pay', paymentMethod: 'Modem Pay' });
  const data = response.data || {};
  console.log(`Payment reference: ${id}`);
  console.log(`Verification result: ${data.status || data.data?.status || (data.success ? 'success' : 'not verified')}`);
  console.log(data.message || 'The server returned a payment verification response.');
  if (data.success === true && ['completed', 'successful', 'succeeded'].includes(String(data.status || data.data?.status || '').toLowerCase())) {
    console.log('Provider verification reports success. Confirm the purchased course/assessment through the app.');
  } else {
    console.log('No successful payment was confirmed by this check. Access must remain locked unless the backend later verifies success.');
  }
}

async function createSandboxCheckout() {
  const response = await api.get('/courses');
  const courses = getList(response.data?.courses ? response.data : response.data);
  const paidCourse = courses.find((course) => {
    const price = Number(course.price ?? course.pricing?.price ?? course.amount ?? 0);
    return Number.isFinite(price) && price > 0 && course.isFree !== true;
  });
  if (!paidCourse) throw new Error('No paid course was returned by GET /courses. Check that a published paid course exists.');

  const productId = paidCourse._id || paidCourse.id || paidCourse.courseId;
  if (!productId) throw new Error('The selected course response has no usable ID.');

  const price = Number(paidCourse.price ?? paidCourse.pricing?.price ?? paidCourse.amount);
  const fee = Math.max(1, Math.ceil(price * 0.01));
  const expectedTotal = price + fee;
  console.log(`Selected paid course: ${paidCourse.title || paidCourse.name || 'Untitled course'}`);
  console.log(`Server-calculated total should be D${expectedTotal} including the configured transaction fee (subject to backend pricing rules).`);

  const initResponse = await api.post('/payments/initiate', {
    productType: 'course',
    productId,
    amount: expectedTotal,
    currency: 'GMD',
    paymentSource: 'Modem Pay',
    paymentMethod: 'Modem Pay',
    email: process.env.ESNEX_TEST_USER_EMAIL || undefined,
    firstName: 'ESNEX',
    lastName: 'Local Test',
  });

  const payload = initResponse.data || {};
  const details = payload.data || payload.payment || {};
  const checkoutUrl = details.paymentUrl || details.checkoutUrl || details.url || payload.paymentUrl;
  const createdPaymentId = details.paymentId || payload.paymentId;
  if (!payload.success || !checkoutUrl || !createdPaymentId) {
    throw new Error(`Payment initiation did not return a usable checkout and payment ID. Response message: ${payload.message || 'No message returned'}`);
  }

  const parsedUrl = new URL(checkoutUrl);
  if (!['checkout.modempay.com', 'test.checkout.modempay.com'].includes(parsedUrl.hostname)) {
    throw new Error(`Refusing to open an unexpected checkout host: ${parsedUrl.hostname}. Check the official Modem Pay configuration.`);
  }

  console.log(`Pending payment created: ${createdPaymentId}`);
  console.log(`Checkout host: ${parsedUrl.origin}`);
  console.log('Open this checkout in your browser and complete the provider sandbox payment if you intend to test a successful transaction:');
  console.log(checkoutUrl);

  try {
    const verifyResponse = await api.post('/payments/verify', { paymentId: createdPaymentId, paymentSource: 'Modem Pay', paymentMethod: 'Modem Pay' });
    const verifyData = verifyResponse.data || {};
    const resultStatus = String(verifyData.status || verifyData.data?.status || '').toLowerCase();
    if (verifyData.success === true || ['completed', 'successful', 'succeeded'].includes(resultStatus)) {
      throw new Error('The backend reported success before this script completed a provider checkout. Investigate before using this integration.');
    }
    console.log(`Pre-payment verification status: ${resultStatus || 'not completed'} — paid access must remain locked.`);
  } catch (error) {
    if (error.response?.status === 503) {
      console.log('Pre-payment check returned 503: provider verification is unavailable; this must not grant access.');
    } else if (error.message.includes('reported success before')) {
      throw error;
    } else if (error.response) {
      console.log(`Pre-payment check returned HTTP ${error.response.status}; confirm pending payments remain locked.`);
    } else {
      throw error;
    }
  }
  console.log(`After completing checkout, run: set ESNEX_TEST_TOKEN=<student-token> && node BACKEND/scripts/verify_modempay_full_flow.js --payment-id ${createdPaymentId}`);
  console.log('This script never fabricates a successful webhook or manually grants access.');
}

async function main() {
  if (!token) {
    console.error('Set ESNEX_TEST_TOKEN to a valid token for an existing local test student. This script does not generate a fallback token.');
    process.exitCode = 2;
    return;
  }
  try {
    if (paymentId) await verifyExistingPayment(paymentId);
    else await createSandboxCheckout();
  } catch (error) {
    console.error('Modem Pay flow check failed:', error.response?.data?.message || error.message || 'Unknown error');
    process.exitCode = 1;
  }
}

main();
