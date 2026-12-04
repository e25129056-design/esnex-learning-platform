const crypto = require("crypto");

const generateResetPin = () =>
  crypto.randomInt(100000, 1000000).toString();

const hashResetPin = (pin) =>
  crypto.createHash("sha256").update(String(pin)).digest("hex");

const resetPinsMatch = (providedPin, storedHash) => {
  if (!/^\d{6}$/.test(String(providedPin || ""))) return false;
  if (!/^[a-f0-9]{64}$/i.test(String(storedHash || ""))) return false;

  const providedHash = Buffer.from(hashResetPin(providedPin), "hex");
  const expectedHash = Buffer.from(String(storedHash).toLowerCase(), "hex");
  return crypto.timingSafeEqual(providedHash, expectedHash);
};

module.exports = {
  generateResetPin,
  hashResetPin,
  resetPinsMatch,
};
