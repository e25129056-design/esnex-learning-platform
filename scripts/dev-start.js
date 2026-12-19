#!/usr/bin/env node
const { spawn, execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const frontendDir = path.join(root, "FRONTEND", "esnex-frontend");
const distIndex = path.join(frontendDir, "dist", "index.html");
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";

function latestMtimeMs(targetPath) {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (!stat.isDirectory()) return stat.mtimeMs;

  let latest = stat.mtimeMs;
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist") continue;
    const childLatest = latestMtimeMs(path.join(targetPath, entry.name));
    if (childLatest > latest) latest = childLatest;
  }
  return latest;
}

function needsFrontendBuild() {
  if (!fs.existsSync(distIndex)) return true;
  const distMtime = fs.statSync(distIndex).mtimeMs;
  const watchPaths = [
    path.join(frontendDir, "src"),
    path.join(frontendDir, "public"),
    path.join(frontendDir, "index.html"),
    path.join(frontendDir, "vite.config.js"),
    path.join(frontendDir, "package.json"),
  ];
  return watchPaths.some((p) => latestMtimeMs(p) > distMtime);
}

const backendReady =
  fs.existsSync(
    path.join(root, "BACKEND", "node_modules", "express", "package.json"),
  ) &&
  fs.existsSync(
    path.join(root, "BACKEND", "node_modules", "helmet", "package.json"),
  );
const frontendReady = fs.existsSync(
  path.join(frontendDir, "node_modules", ".bin", "vite"),
);

try {
  if (!backendReady || !frontendReady) {
    console.log("[dev] Missing workspace dependencies detected; running install:all...");
    execSync(`${process.execPath} ${JSON.stringify(path.join(root, "scripts", "install-all.js"))}`, {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    });
  }
  if (needsFrontendBuild()) {
    console.log("[dev] Building frontend bundle...");
    execSync(`${npmCommand} --prefix FRONTEND/esnex-frontend run build`, {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    });
  } else {
    console.log("[dev] Frontend dist is up-to-date; starting backend immediately.");
  }
} catch (err) {
  console.error("[dev] Frontend build failed:", err.message);
  process.exit(1);
}

const serverChild = spawn(process.execPath, [path.join(root, "BACKEND", "server.js")], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});

serverChild.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    if (serverChild.exitCode === null && serverChild.signalCode === null) {
      serverChild.kill(sig);
    }
  });
}
