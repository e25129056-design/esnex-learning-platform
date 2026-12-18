#!/usr/bin/env node
require('dotenv').config({ path: require('node:path').resolve(__dirname, '..', '.env') });
const axios = require('axios');

const apiBase = String(
  process.env.API_BASE_URL || `http://127.0.0.1:${process.env.API_PORT || 5001}/api`,
).replace(/\/$/, '');
const token = String(process.env.ESNEX_TEST_TOKEN || '').trim();
const args = process.argv.slice(2);

const getArgValue = (flag) => {
  const idx = args.indexOf(flag);
  return idx >= 0 ? String(args[idx + 1] || '').trim() : '';
};

const hasFlag = (flag) => args.includes(flag);
const paymentId = getArgValue('--payment-id');
const confirmAmount = Number(getArgValue('--confirm-amount'));
const initiateCourse = hasFlag('--initiate-course');
const initiateAssessment = hasFlag('--initiate-assessment');
const targetProductId = getArgValue('--product-id');

const api = axios.create({
  baseURL: apiBase,
  timeout: 20000,
  headers: token ? { Authorization: `Bearer ${token}` } : {},
});

function getList(responseData) {
  if (Array.isArray(responseData)) return responseData;
  for (const key of ['courses', 'assessments', 'data', 'items', 'results']) {
    if (Array.isArray(responseData?.[key])) return responseData[key];
  }
  if (Array.isArray(responseData?.data?.courses)) return responseData.data.courses;
  if (Array.isArray(responseData?.data?.assessments)) return responseData.data.assessments;
  return [];
}

async function verifyExistingPayment(id) {
  const response = await api.post('/payments/verify', {
    paymentId: id,
    paymentSource: 'Modem Pay',
    paymentMethod: 'Modem Pay',
  });
  const data = response.data || {};
  const record = data.data || {};
  console.log(`Payment reference: ${id}`);
  console.log(`Verification result: ${data.status || record.status || (data.success ? 'completed' : 'pending')}`);
  console.log(`Currency / Amount: ${record.currency || 'GMD'} ${record.amount ?? 'unknown'}`);
  console.log(data.message || 'The server returned a payment verification response.');

  if (data.success === true && record.status === 'completed' && record.verificationStatus === 'verified') {
    // Re-verify idempotency: second verify must return success without error or duplicate access.
    const repeat = await api.post('/payments/verify', {
      paymentId: id,
      paymentSource: 'Modem Pay',
      paymentMethod: 'Modem Pay',
    });
    console.log(`Idempotent repeat check: HTTP ${repeat.status} (${repeat.data?.message || 'OK'})`);
    if (record.productType === 'course' && record.productId) {
      const progressRes = await api.get(`/enrollments/progress/${record.productId}`).catch((e) => e.response);
      console.log(`Course access check: enrolled=${Boolean(progressRes?.data?.enrolled)}`);
    } else if (record.productType === 'assessment') {
      const assessRes = await api.get('/assessments/enrolled').catch((e) => e.response);
      const list = assessRes?.data?.assessments || [];
      const active = list.some((a) => String(a.assessmentId || a._id) === String(record.productId));
      console.log(`Assessment access check: active=${active}`);
    }
  } else {
    console.log('Access remains locked until Modem Pay confirms the completed transaction.');
  }
}

async function createAuthorizedCheckout(productType) {
  const listEndpoint = productType === 'course' ? '/courses' : '/assessments';
  const response = await api.get(listEndpoint);
  const items = getList(response.data);

  const selected = items.find((item) => {
    const id = String(item._id || item.id || '');
    if (targetProductId) return id === targetProductId;
    if (productType === 'assessment' && String(item.type || '').toLowerCase() === 'global') {
      return item.isFree !== true;
    }
    const price = Number(item.price ?? item.amount ?? 0);
    return Number.isFinite(price) && price > 0 && item.isFree !== true;
  });

  if (!selected) {
    throw new Error(`No paid ${productType} found via GET ${listEndpoint}.`);
  }

  const productId = selected._id || selected.id;
  const isGlobal = productType === 'assessment' && String(selected.type || '').toLowerCase() === 'global';
  const basePrice = isGlobal && !(Number(selected.price) > 0) ? 10 : Number(selected.price ?? selected.amount ?? 0);
  const fee = isGlobal ? 0 : Math.max(1, Math.ceil(basePrice * 0.01));
  const expectedTotal = basePrice + fee;
  const title = selected.title || selected.name || `Untitled ${productType}`;

  console.log(`Selected ${productType}: ${title} (${productId})`);
  console.log(`Calculated total: D${expectedTotal} GMD (base D${basePrice} + fee D${fee})`);

  if (!Number.isFinite(confirmAmount) || confirmAmount !== expectedTotal) {
    throw new Error(
      `Explicit approval required: re-run with --confirm-amount ${expectedTotal} to authorize creating checkout for D${expectedTotal} GMD.`,
    );
  }

  const initResponse = await api.post('/payments/initiate', {
    productType,
    productId,
    amount: expectedTotal,
    currency: 'GMD',
    paymentSource: 'Modem Pay',
    paymentMethod: 'Modem Pay',
    email: process.env.ESNEX_TEST_USER_EMAIL || undefined,
    firstName: 'ESNEX',
    lastName: 'Controlled Test',
  });

  const payload = initResponse.data || {};
  const details = payload.data || {};
  const checkoutUrl = details.paymentUrl || details.checkoutUrl || details.url;
  const createdPaymentId = details.paymentId || payload.paymentId;

  if (!payload.success || !checkoutUrl || !createdPaymentId) {
    throw new Error(`Payment initiation failed: ${payload.message || 'Missing checkout URL'}`);
  }

  const parsedUrl = new URL(checkoutUrl);
  if (!['checkout.modempay.com', 'test.checkout.modempay.com'].includes(parsedUrl.hostname)) {
    throw new Error(`Unexpected checkout host: ${parsedUrl.hostname}`);
  }

  console.log(`Pending payment created: ${createdPaymentId}`);
  console.log(`Checkout host: ${parsedUrl.origin}`);
  console.log(`Open checkout manually only if authorized to complete D${expectedTotal} GMD:`);
  console.log(checkoutUrl);

  const verifyResponse = await api.post('/payments/verify', {
    paymentId: createdPaymentId,
    paymentSource: 'Modem Pay',
    paymentMethod: 'Modem Pay',
  });
  const preStatus = String(verifyResponse.data?.status || 'pending').toLowerCase();
  if (verifyResponse.data?.success === true || preStatus === 'completed') {
    throw new Error('Backend prematurely confirmed an unpaid checkout!');
  }
  console.log(`Pre-payment verification check: status=${preStatus} (access locked as expected).`);
  console.log(`After completing the authorized payment, verify via:`);
  console.log(`  node BACKEND/scripts/verify_modempay_full_flow.js --payment-id ${createdPaymentId}`);
}

async function main() {
  if (!token) {
    console.error('Set ESNEX_TEST_TOKEN for a dedicated test student account.');
    process.exitCode = 2;
    return;
  }
  if (!paymentId && !initiateCourse && !initiateAssessment) {
    console.log('Controlled Modem Pay Verification Tool (does not initiate charges automatically):');
    console.log('  Verify payment:      node BACKEND/scripts/verify_modempay_full_flow.js --payment-id <PAYMENT_ID>');
    console.log('  Authorize course:    node BACKEND/scripts/verify_modempay_full_flow.js --initiate-course --confirm-amount <GMD>');
    console.log('  Authorize assessment:node BACKEND/scripts/verify_modempay_full_flow.js --initiate-assessment --confirm-amount <GMD>');
    return;
  }
  try {
    if (paymentId) {
      await verifyExistingPayment(paymentId);
    } else if (initiateCourse) {
      await createAuthorizedCheckout('course');
    } else if (initiateAssessment) {
      await createAuthorizedCheckout('assessment');
    }
  } catch (error) {
    console.error('Modem Pay verification error:', error.response?.data?.message || error.message || 'Unknown error');
    process.exitCode = 1;
  }
}

main();
