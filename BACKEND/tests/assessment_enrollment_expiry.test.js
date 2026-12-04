const assert = require("node:assert/strict");
const {
  isActiveAssessmentEnrollment,
  parseEnrollmentExpiryDate,
} = require("../utils/assessmentEnrollment");

const expiry = parseEnrollmentExpiryDate("2026-12-01T10:30:00.000Z");
assert(expiry instanceof Date);
assert.strictEqual(expiry.toISOString(), "2026-12-01T10:30:00.000Z");

const dateValue = new Date("2026-12-01T10:30:00.000Z");
assert.strictEqual(parseEnrollmentExpiryDate(dateValue), dateValue);
assert.strictEqual(parseEnrollmentExpiryDate(null), null);
assert.throws(
  () => parseEnrollmentExpiryDate("not-a-date"),
  /invalid expiry date/i,
);
assert.strictEqual(
  isActiveAssessmentEnrollment({
    accessGranted: true,
    subscriptionStatus: "active",
    expiryDate: "2099-12-01T10:30:00.000Z",
  }),
  true,
);
assert.strictEqual(
  isActiveAssessmentEnrollment({
    accessGranted: true,
    subscriptionStatus: "active",
    expiryDate: "2000-12-01T10:30:00.000Z",
  }),
  false,
);
assert.throws(
  () => isActiveAssessmentEnrollment({
    accessGranted: true,
    subscriptionStatus: "active",
    expiryDate: "not-a-date",
  }),
  /invalid expiry date/i,
);

console.log("Assessment enrollment expiry tests: PASS");
