const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

// This small parser avoids requiring dotenv at the repository root. It reads
// only the backend's local API_PORT and never overwrites process environment.
function readEnvValue(filePath, name) {
  try {
    const contents = fs.readFileSync(filePath, "utf8");
    const line = contents.split(/\r?\n/).find((entry) => entry.trim().startsWith(`${name}=`));
    if (!line) return "";
    return line.trim().slice(name.length + 1).trim().replace(/^(["'])(.*)\1$/, "$2");
  } catch {
    return "";
  }
}

const port = Number(
  process.env.PORT ||
  process.env.API_PORT ||
  readEnvValue(path.join(root, "BACKEND", ".env"), "API_PORT") ||
  readEnvValue(path.join(root, ".env"), "API_PORT") ||
  5001
);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid backend port: ${port}`);
  process.exit(1);
}

const req = http.get({ hostname: "127.0.0.1", port, path: "/health", timeout: 4000 }, (res) => {
  let body = "";
  res.setEncoding("utf8");
  res.on("data", (chunk) => { body += chunk; });
  res.on("end", () => {
    console.log(`HTTP ${res.statusCode} http://127.0.0.1:${port}/health`);
    console.log(body);
    if (res.statusCode < 200 || res.statusCode >= 300) process.exitCode = 1;
  });
});
req.on("timeout", () => { req.destroy(new Error("Request timed out")); });
req.on("error", (error) => {
  console.error(`Unable to reach backend on port ${port}: ${error.message}`);
  console.error("Start the backend with `npm run dev:backend` first.");
  process.exitCode = 1;
});
