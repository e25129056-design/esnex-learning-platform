#!/usr/bin/env node
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const force = process.argv.includes("--force");

const targets = [
  {
    name: "backend",
    dir: path.join(root, "BACKEND"),
    readyMarkers: [
      path.join(root, "BACKEND", "node_modules", "express", "package.json"),
      path.join(root, "BACKEND", "node_modules", "helmet", "package.json"),
    ],
  },
  {
    name: "frontend",
    dir: path.join(root, "FRONTEND", "esnex-frontend"),
    readyMarkers: [
      path.join(root, "FRONTEND", "esnex-frontend", "node_modules", ".bin", "vite"),
    ],
  },
];

function installTarget(target) {
  return new Promise((resolve, reject) => {
    const allPresent = target.readyMarkers.every((marker) => fs.existsSync(marker));
    if (!force && allPresent) {
      console.log(`[install:all] ${target.name} dependencies already present; skipping.`);
      resolve();
      return;
    }

    const args = [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--prefer-offline",
    ];
    const child = spawn(npmCommand, args, {
      cwd: target.dir,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: process.env,
    });

    child.on("error", (err) => {
      reject(new Error(`[install:all] Failed to start npm for ${target.name}: ${err.message}`));
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`[install:all] ${target.name} npm install exited with code ${code}`));
    });
  });
}

Promise.all(targets.map(installTarget))
  .then(() => {
    console.log("[install:all] All dependencies ready.");
  })
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
