const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

test("production mode rejects missing MongoDB configuration even if mock mode is set", () => {
  const script = `
    process.env.NODE_ENV = "production";
    process.env.REQUIRE_PERSISTENT_DB = "true";
    process.env.USE_MOCK_DB = "true";
    delete process.env.MONGO_URI;
    delete process.env.MONGODB_URI;
    const db = require("./config/db");
    db().then(() => {
      console.log("unexpected-success");
      process.exit(2);
    }).catch((err) => {
      if (/Persistent database|MONGO_URI|MONGODB_URI/.test(err.message)) {
        process.exit(0);
      }
      process.exit(3);
    });
  `;
  const result = spawnSync(process.execPath, ["-e", script], {
    cwd: path.resolve(__dirname, ".."),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test("development mock mode resolves the selected adapter models consistently", () => {
  const script = `
    process.env.NODE_ENV = "development";
    process.env.REQUIRE_PERSISTENT_DB = "false";
    process.env.USE_MOCK_DB = "true";
    delete process.env.MONGO_URI;
    delete process.env.MONGODB_URI;
    const db = require("./config/db");
    const adapter = require("./config/adapter");
    db().then(() => {
      const names = ["User","Course","Enrollment","Payment","Assessment","AssessmentAttempt","AssessmentEnrollment"];
      const modelNames = names.map((name) => adapter.getModel(name));
      if (modelNames.some((model) => model == null) || db.getSelectedMode() !== "mock") process.exit(2);
      process.exit(0);
    }).catch(() => process.exit(3));
  `;
  const result = spawnSync(process.execPath, ["-e", script], {
    cwd: path.resolve(__dirname, ".."),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test("student attempt deletion route is no longer exposed", () => {
  const routeFile = path.resolve(__dirname, "../routes/assessmentRoutes.js");
  const controllerFile = path.resolve(__dirname, "../controllers/assessmentController.js");
  const routeSource = fs.readFileSync(routeFile, "utf8");
  const controllerSource = fs.readFileSync(controllerFile, "utf8");

  assert.doesNotMatch(routeSource, /clear-my-inprogress/);
  assert.doesNotMatch(controllerSource, /clearMyInProgress/);
});

test("auth assessment enrollment no longer falls back to mock data", () => {
  const authFile = path.resolve(__dirname, "../controllers/authController.js");
  const source = fs.readFileSync(authFile, "utf8");
  assert.doesNotMatch(source, /mock assessment lookup failed/);
  assert.doesNotMatch(source, /last resort: write to mock DB/);
});
