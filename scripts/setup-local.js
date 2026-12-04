#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const backendDir = path.join(root, "BACKEND");
const frontendDir = path.join(root, "FRONTEND", "esnex-frontend");

function ensureFromExample(targetPath, examplePath) {
  if (fs.existsSync(targetPath)) {
    console.log(`Preserving existing ${path.relative(root, targetPath)}`);
    return false;
  }
  if (!fs.existsSync(examplePath)) throw new Error(`Missing example file: ${examplePath}`);
  // copyFileSync takes a numeric mode flag, not writeFileSync-style options.
  // COPYFILE_EXCL prevents accidentally overwriting a file created concurrently.
  fs.copyFileSync(examplePath, targetPath, fs.constants.COPYFILE_EXCL);
  console.log(`Created ${path.relative(root, targetPath)}`);
  return true;
}

function readEnv(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function getEnvValue(text, name) {
  const match = text.match(new RegExp(`^${name}=(.*)$`, "m"));
  return match ? match[1].trim() : "";
}

function setEnvValue(text, name, value, { replacePlaceholder = true } = {}) {
  const linePattern = new RegExp(`^${name}=.*$`, "m");
  const current = getEnvValue(text, name);
  const shouldReplace = !current || (replacePlaceholder && /^(your_|replace_|change_me|placeholder)/i.test(current));
  if (linePattern.test(text)) {
    return shouldReplace ? text.replace(linePattern, `${name}=${value}`) : text;
  }
  return `${text.trimEnd()}\n${name}=${value}\n`;
}

try {
  const backendEnvPath = path.join(backendDir, ".env");
  const frontendEnvPath = path.join(frontendDir, ".env");
  ensureFromExample(backendEnvPath, path.join(backendDir, ".env.example"));
  ensureFromExample(frontendEnvPath, path.join(frontendDir, ".env.example"));

  let backendEnv = readEnv(backendEnvPath);
  const currentJwt = getEnvValue(backendEnv, "JWT_SECRET");
  let generatedJwt = false;
  if (!currentJwt || /^(your_|replace_|change_me|placeholder)/i.test(currentJwt)) {
    backendEnv = setEnvValue(backendEnv, "JWT_SECRET", crypto.randomBytes(32).toString("hex"));
    generatedJwt = true;
  }
  const defaults = {
    NODE_ENV: "development",
    API_PORT: "5001",
    USE_MOCK_DB: "true",
    REQUIRE_PERSISTENT_DB: "false",
    FRONTEND_URL: "http://localhost:3000",
    CORS_ORIGINS: "http://localhost:3000,http://127.0.0.1:3000",
    MODEM_PAY_SANDBOX: "true",
  };
  for (const [key, value] of Object.entries(defaults)) {
    backendEnv = setEnvValue(backendEnv, key, value, { replacePlaceholder: false });
  }
  fs.writeFileSync(backendEnvPath, backendEnv, { mode: 0o600 });
  if (generatedJwt) console.log("Generated a random local JWT_SECRET in BACKEND/.env");

  let frontendEnv = readEnv(frontendEnvPath);
  frontendEnv = setEnvValue(frontendEnv, "VITE_API_URL", "/api");
  frontendEnv = setEnvValue(frontendEnv, "VITE_GOOGLE_CLIENT_ID", "");
  frontendEnv = setEnvValue(frontendEnv, "VITE_DEV_API_PROXY_TARGET", "http://127.0.0.1:5001");
  fs.writeFileSync(frontendEnvPath, frontendEnv, { mode: 0o600 });

  console.log("\nLocal environment setup is ready.");
  console.log("Backend:  http://localhost:5001");
  console.log("Health:   http://localhost:5001/health");
  console.log("Frontend: http://localhost:3000");
  console.log("\nLocal storage defaults to BACKEND/collections JSON files. To use MongoDB, set USE_MOCK_DB=false and configure MONGO_URI in BACKEND/.env, then restart.");
  console.log("Configure AI, Google Sign-In, and Modem Pay credentials in BACKEND/.env / frontend .env only when needed. Never put backend secrets in VITE_* variables.");
} catch (error) {
  console.error("Local setup failed:", error.message);
  process.exitCode = 1;
}
