const assert = require("node:assert/strict");
const { buildModemPayUrls, isPublicHttpsUrl, isSandboxLocalUrl } = require("../utils/modemPayUrls");

const localSandbox = buildModemPayUrls({
  paymentId: "ESNEX-COURSE-LOCAL1",
  frontendBase: "http://localhost:3000",
  configuredWebhook: "",
  sandbox: true,
});
assert.equal(localSandbox.returnUrl, "http://localhost:3000/payment/return?paymentId=ESNEX-COURSE-LOCAL1");
assert.equal(localSandbox.cancelUrl, "http://localhost:3000/payment/return?paymentId=ESNEX-COURSE-LOCAL1&cancelled=true");
assert.equal(localSandbox.webhookUrl, "");
assert.equal(localSandbox.missingLiveConfiguration, false);

const publicSandbox = buildModemPayUrls({
  paymentId: "ESNEX-ASSESSMENT-TEST2",
  frontendBase: "https://esnex.example.com",
  configuredWebhook: "https://api.esnex.example.com/api/payments/webhook",
  sandbox: true,
});
assert.equal(publicSandbox.returnUrl, "https://esnex.example.com/payment/return?paymentId=ESNEX-ASSESSMENT-TEST2");
assert.equal(publicSandbox.webhookUrl, "https://api.esnex.example.com/api/payments/webhook");

const liveMissing = buildModemPayUrls({
  paymentId: "ESNEX-COURSE-LIVE1",
  frontendBase: "http://localhost:3000",
  configuredWebhook: "",
  sandbox: false,
});
assert.equal(liveMissing.returnUrl, "");
assert.equal(liveMissing.cancelUrl, "");
assert.equal(liveMissing.webhookUrl, "");
assert.equal(liveMissing.missingLiveConfiguration, true);

const liveConfigured = buildModemPayUrls({
  paymentId: "ESNEX-COURSE-LIVE2",
  frontendBase: "https://learn.esnex.example.com",
  configuredReturnBase: "https://learn.esnex.example.com/payment/return",
  configuredCancelBase: "https://learn.esnex.example.com/payment/return",
  configuredWebhook: "https://api.esnex.example.com/api/payments/webhook",
  sandbox: false,
});
assert.equal(liveConfigured.missingLiveConfiguration, false);
assert.equal(isPublicHttpsUrl("https://api.example.com/hook"), true);
assert.equal(isPublicHttpsUrl("http://api.example.com/hook"), false);
assert.equal(isSandboxLocalUrl("http://127.0.0.1:3000/payment/return", true), true);
assert.equal(isSandboxLocalUrl("http://127.0.0.1:3000/payment/return", false), false);
assert.equal(localSandbox.returnUrl.includes("esnexlearning.com"), false);
assert.equal(localSandbox.returnUrl.includes("esnexlearning.netlify.app"), false);

const hostedPreviewSandbox = buildModemPayUrls({
  paymentId: "ESNEX-COURSE-PREVIEW1",
  frontendBase: "http://localhost:3000",
  requestOrigin: "https://ais-dev-example.europe-west1.run.app",
  sandbox: true,
});
assert.equal(
  hostedPreviewSandbox.returnUrl,
  "https://ais-dev-example.europe-west1.run.app/payment/return?paymentId=ESNEX-COURSE-PREVIEW1",
);
assert.equal(
  hostedPreviewSandbox.cancelUrl,
  "https://ais-dev-example.europe-west1.run.app/payment/return?paymentId=ESNEX-COURSE-PREVIEW1&cancelled=true",
);

console.log("Modem Pay URL configuration tests passed (17 assertions)." );
