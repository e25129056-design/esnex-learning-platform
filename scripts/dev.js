#!/usr/bin/env node
const { spawn } = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const services = [
  { name: "backend", cwd: path.join(root, "BACKEND") },
  { name: "frontend", cwd: path.join(root, "FRONTEND", "esnex-frontend") },
];

const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const children = [];
let isStopping = false;

for (const service of services) {
  const child = spawn(npmCommand, ["run", "dev"], {
    cwd: service.cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });
  child.name = service.name;
  children.push(child);
  child.on("error", (error) => {
    console.error(`[${service.name}] Unable to start: ${error.message}`);
    process.exitCode = 1;
    stopChildren();
  });
  child.on("exit", (code, signal) => {
    if (isStopping) return;
    if (code !== 0) {
      console.error(`[${service.name}] stopped (code=${code}, signal=${signal || "none"}).`);
      process.exitCode = typeof code === "number" ? code : 1;
      stopChildren();
    }
  });
}

function stopChildren() {
  if (isStopping) return;
  isStopping = true;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) {
      try { child.kill("SIGTERM"); } catch {}
    }
  }
  setTimeout(() => {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) {
        try { child.kill("SIGKILL"); } catch {}
      }
    }
  }, 2500).unref();
}

process.on("SIGINT", () => { stopChildren(); process.exit(130); });
process.on("SIGTERM", () => { stopChildren(); process.exit(143); });
