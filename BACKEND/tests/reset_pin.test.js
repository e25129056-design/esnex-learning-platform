const test = require("node:test");
const assert = require("node:assert/strict");
const {
  generateResetPin,
  hashResetPin,
  resetPinsMatch,
} = require("../utils/resetPin");

test("generated reset PIN is a six-digit cryptographic PIN", () => {
  for (let index = 0; index < 100; index++) {
    const pin = generateResetPin();
    assert.match(pin, /^\d{6}$/);
  }
});

test("reset PIN hash verifies only the matching PIN", () => {
  const pin = generateResetPin();
  const hash = hashResetPin(pin);
  assert.equal(resetPinsMatch(pin, hash), true);
  assert.equal(resetPinsMatch("000000", hash), false);
  assert.equal(resetPinsMatch("123", hash), false);
});

test("invalid stored hashes do not verify", () => {
  assert.equal(resetPinsMatch("123456", ""), false);
  assert.equal(resetPinsMatch("123456", "not-a-valid-hash"), false);
});
