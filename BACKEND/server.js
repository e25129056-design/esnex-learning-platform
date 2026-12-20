const express = require("express");
console.log(
  "[SERVER] Starting ESNEX Learning Backend at " + new Date().toISOString(),
);
const cors = require("cors");
const compression = require("compression");
const helmet = require("helmet");
const dotenv = require("dotenv");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { uploadsStaticSecurityMiddleware } = require("./utils/uploadSecurity");

dotenv.config({ path: path.join(__dirname, ".env"), override: true });
dotenv.config({ path: path.join(__dirname, "..", ".env"), override: false });

const ENV_KEYS_TO_NORMALIZE = [
  "MONGO_URI",
  "MONGODB_URI",
  "USE_MOCK_DB",
  "REQUIRE_PERSISTENT_DB",
  "FORCE_MOCK_DB",
  "ADMIN_EMAIL",
  "ADMIN_NAME",
  "ADMIN_PASSWORD",
  "MODEM_PAY_API_KEY",
  "MODEM_PAY_WEBHOOK_SECRET",
  "MODEM_PAY_API_URL",
  "MODEM_PAY_RETURN_URL",
  "MODEM_PAY_CANCEL_URL",
  "MODEM_PAY_WEBHOOK_URL",
  "MODEM_PAY_SANDBOX",
  "AI_PROVIDER",
  "GROQ_API_KEY",
  "GROQ_MODEL",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
  "GOOGLE_API_KEY",
  "GOOGLE_CLIENT_ID",
  "OPENAI_API_KEY",
  "OPENAI_MODEL",
  "OPENAI_EMBEDDING_MODEL",
  "JWT_SECRET",
  "FRONTEND_URL",
  "PAYSTACK_SECRET_KEY",
  "PAYSTACK_PUBLIC_KEY",
  "WAVE_API_KEY",
  "WAVE_WEBHOOK_SECRET",
];
for (const key of ENV_KEYS_TO_NORMALIZE) {
  if (typeof process.env[key] !== "string") continue;
  let val = process.env[key].trim();
  if (val.startsWith(`${key}=`)) {
    val = val.slice(key.length + 1).trim();
  }
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  process.env[key] = val;
}

if (!process.env.JWT_SECRET) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("FATAL: JWT_SECRET environment variable must be set in production.");
  }
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
  console.warn("[AUTH] JWT_SECRET not set; using ephemeral runtime secret.");
}

if (
  !(process.env.MONGO_URI || process.env.MONGODB_URI) &&
  process.env.NODE_ENV !== "production" &&
  process.env.REQUIRE_PERSISTENT_DB !== "true" &&
  !process.env.USE_MOCK_DB
) {
  process.env.USE_MOCK_DB = "true";
}

// AI and payment credentials must be supplied through environment variables.
// Never load private credentials from project files or hidden bundled keys.
const requestedGeminiModel = String(process.env.GEMINI_MODEL || "").trim().toLowerCase();
if (
  !requestedGeminiModel ||
  requestedGeminiModel.includes("2.5") ||
  requestedGeminiModel.includes("1.5") ||
  requestedGeminiModel.includes("2.0") ||
  requestedGeminiModel === "gemini-3.8-flash" ||
  requestedGeminiModel === "gemini-3.1-flash-lite"
) {
  process.env.GEMINI_MODEL = "gemini-4-hydrogen";
}

const bcrypt = require("bcryptjs");
const connectDB = require("./config/db");
const { getModel } = require("./config/adapter");

// Routes
const authRoutes = require("./routes/authRoutes");
const courseRoutes = require("./routes/courseRoutes");
const sectionRoutes = require("./routes/sectionRoutes");
const lessonRoutes = require("./routes/lessonRoutes");
const enrollmentRoutes = require("./routes/enrollmentRoutes");
const quizRoutes = require("./routes/quizRoutes");
const assessmentRoutes = require("./routes/assessmentRoutes");
const assessmentPartRoutes = require("./routes/assessmentPartRoutes");
const roleRoutes = require("./routes/roleRoutes");
const questionRoutes = require("./routes/questionRoutes");
const wassceQuestionRoutes = require("./routes/wassceQuestionRoutes");
const adminWassceQuestionRoutes = require("./routes/adminWassceQuestionRoutes");
const homepageRoutes = require("./routes/homepageRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const periodicQuizRoutes = require("./routes/periodicQuizRoutes");
const certificateRoutes = require("./routes/certificateRoutes");
const messageRoutes = require("./routes/messageRoutes");
const standardAssessmentRoutes = require("./routes/standardAssessmentRoutes");
const aiAssistantRoutes = require("./routes/aiAssistantRoutes");
const lecturerRoutes = require("./routes/lecturerRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const offlineRoutes = require("./routes/offlineRoutes");

const printRouterPaths = (router, label) => {
  try {
    const paths = router.stack
      .filter((layer) => layer.route)
      .map((layer) => {
        const methods = Object.keys(layer.route.methods).join(",");
        return `${methods} ${layer.route.path}`;
      });
    console.log(`ROUTES [${label}]:`, paths);
  } catch (err) {
    console.error(`Unable to print router paths for ${label}:`, err.message);
  }
};
// New Assessment Routes (Temporarily disabled to avoid model conflicts)
// const standardAssessmentRoutes = require("./routes/standardAssessmentRoutes");
// const sectionQuizRoutes = require("./routes/sectionQuizRoutes");
// const periodicQuizRoutes = require("./routes/periodicQuizRoutes");
const { initializeDefaultRoles } = require("./controllers/roleController");
const { protect } = require("./middleware/authMiddleware");
const {
  enrollCourse,
  getMyCourses,
  getCourseProgress,
  updateLessonProgress,
  handlePayment,
} = require("./controllers/enrollmentController");

const app = express();
app.set("trust proxy", 1);
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: false,
  }),
);

const configuredOrigins = [
  process.env.FRONTEND_URL,
  "https://esnexlearning.netlify.app",
  ...(process.env.CORS_ORIGINS || "").split(","),
]
  .map((origin) =>
    String(origin || "")
      .trim()
      .replace(/\/$/, ""),
  )
  .filter(Boolean);
const allowedOrigins = new Set(configuredOrigins);

app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    const hostHeader = String(
      req.headers["x-forwarded-host"] || req.headers.host || "",
    )
      .split(",")[0]
      .trim();
    const isSameOrigin = Boolean(
      origin &&
      hostHeader &&
      (origin === `https://${hostHeader}` || origin === `http://${hostHeader}`),
    );
    const isLocalDevOrigin =
      process.env.NODE_ENV !== "production" &&
      Boolean(
        origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin),
      );
    const isAllowed =
      !origin ||
      isSameOrigin ||
      isLocalDevOrigin ||
      allowedOrigins.has(origin.replace(/\/$/, ""));

    callback(
      isAllowed ? null : new Error("Origin is not allowed by the ESNEX CORS policy"),
      {
        origin: isAllowed,
        credentials: false,
        methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
        optionsSuccessStatus: 204,
      },
    );
  }),
);
app.use(compression());
app.use(express.json({
  limit: "10mb",
  verify: (req, res, buffer) => {
    if (req.originalUrl.startsWith("/api/payments/webhook")) {
      req.rawBody = Buffer.from(buffer);
    }
  },
}));
app.use(express.urlencoded({ limit: "10mb", extended: true }));

// Keep request logs useful without writing request bodies, tokens, or query strings.
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    console.log(
      `${new Date().toISOString()} ${req.method} ${req.path} ${res.statusCode} ${Date.now() - start}ms`,
    );
  });
  next();
});

// Keep API JSON, uploads, audio, and question data out of search engine indexes.
app.use(["/api", "/uploads", "/audio", "/questions"], (_req, res, next) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  next();
});

app.use(
  "/uploads",
  uploadsStaticSecurityMiddleware,
  express.static(path.join(__dirname, "uploads"), {
    index: false,
    dotfiles: "deny",
  }),
);
app.use(
  "/audio",
  express.static(path.join(__dirname, "public", "audio"), {
    index: false,
    fallthrough: false,
  }),
);
app.use(
  "/questions/mathematics/images",
  express.static(path.join(__dirname, "questions", "mathematics", "images"), {
    maxAge: "1d",
    etag: true,
    index: false,
  }),
);
app.use(
  "/questions/biology/images",
  express.static(path.join(__dirname, "questions", "biology", "images"), {
    maxAge: "1d",
    etag: true,
    index: false,
  }),
);
app.use(
  "/questions/chemistry/images",
  express.static(path.join(__dirname, "questions", "chemistry", "images"), {
    maxAge: "1d",
    etag: true,
    index: false,
  }),
);
app.use(
  "/questions/physics/images",
  express.static(path.join(__dirname, "questions", "physics", "images"), {
    maxAge: "1d",
    etag: true,
    index: false,
  }),
);

app.get("/health", (req, res) => {
  const db = require("./config/db");
  const selectedMode =
    typeof db.getSelectedMode === "function" ? db.getSelectedMode() : null;
  const mongoConnected =
    typeof db.isMongoConnected === "function" && db.isMongoConnected();
  const persistentRequired =
    process.env.NODE_ENV === "production" ||
    process.env.REQUIRE_PERSISTENT_DB === "true";
  if (persistentRequired && (!mongoConnected || selectedMode !== "mongo")) {
    return res.status(503).json({
      ok: false,
      database: "unavailable",
      persistentDatabaseRequired: true,
    });
  }
  return res.json({
    ok: true,
    service: "esnex-backend",
    databaseMode: selectedMode || (mongoConnected ? "mongo" : "initializing"),
  });
});

const frontendDistDir = path.join(
  __dirname,
  "..",
  "FRONTEND",
  "esnex-frontend",
  "dist",
);
const frontendIndexHtml = path.join(frontendDistDir, "index.html");
const hasFrontendBuild = () => fs.existsSync(frontendIndexHtml);

app.get("/", (req, res, next) => {
  if (hasFrontendBuild()) return next();
  return res.json({ ok: true, service: "esnex-backend", message: "API is running" });
});

app.use("/api/ai-assistant", aiAssistantRoutes);
app.use("/api/sections", sectionRoutes);
app.use("/api/lessons", lessonRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/quizzes", quizRoutes);
app.use("/api/messages", messageRoutes);
printRouterPaths(messageRoutes, "messageRoutes");
// Mount standardAssessmentRoutes BEFORE assessmentRoutes to prevent generic /:assessmentId/start pattern from catching /assessments/standard/start
app.use("/api", standardAssessmentRoutes);
printRouterPaths(standardAssessmentRoutes, "standardAssessmentRoutes");
app.use("/api/assessments", assessmentRoutes);
printRouterPaths(assessmentRoutes, "assessmentRoutes");
app.use("/api/assessments/:assessmentId/parts", assessmentPartRoutes);
app.use("/api/roles", roleRoutes);
app.use("/api/questions", questionRoutes);
app.use("/api/questions/mathematics", wassceQuestionRoutes);
app.use("/api/admin/questions/mathematics", adminWassceQuestionRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/homepage", homepageRoutes);
app.use("/api/payments", paymentRoutes);
// Mount Routes
app.use("/api/auth", authRoutes);
printRouterPaths(authRoutes, "authRoutes");
app.use("/api/courses", courseRoutes);
app.use("/api/offline", offlineRoutes);
app.use("/api/lecturers", lecturerRoutes);
app.use("/api/certificates", certificateRoutes);
printRouterPaths(certificateRoutes, "certificateRoutes");

// Diagnostic routes are available only in explicit local development mode.
app.get("/test-message-route", (req, res) => {
  if (process.env.NODE_ENV === "production")
    return res.status(404).json({ message: "Route not found" });
  return res.json({ message: "Test route works" });
});

app.get("/local-preview-start", (req, res) => {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.ENABLE_LOCAL_PREVIEW_ROUTE !== "true"
  ) {
    return res.status(404).json({ message: "Route not found" });
  }
  try {
    return require("./controllers/assessmentController").previewStartBySubject(
      req,
      res,
    );
  } catch (error) {
    console.error("Local preview route failed:", error.message);
    return res.status(500).json({ message: "Unable to load local preview" });
  }
});

// Temporary debug route to inspect raw course document (enabled when DEBUG_RAW_ROUTE=1)
app.get("/debug/raw-course/:id", async (req, res) => {
  if (
    process.env.NODE_ENV === "production" ||
    String(process.env.DEBUG_RAW_ROUTE) !== "1"
  )
    return res.status(404).json({ message: "Route not found" });
  try {
    const Course = getModel("Course");
    const doc =
      (await Course.findById(req.params.id).lean?.()) ??
      (await Course.findById(req.params.id));
    return res.json({ doc });
  } catch (err) {
    console.error("debug raw-course error", err);
    return res
      .status(500)
      .json({ message: "Error fetching raw course", error: err.message });
  }
});

// New Assessment Routes (Temporarily disabled to avoid model conflicts)
// app.use("/api/assessments", standardAssessmentRoutes);
// app.use("/api/quizzes", sectionQuizRoutes);
// Register LAST to avoid catching other routes
app.use("/api", periodicQuizRoutes);

app.post("/api/enroll", protect, enrollCourse);
app.post("/api/payment", protect, handlePayment);
app.get("/api/user/courses", protect, getMyCourses);
app.post("/api/progress", protect, updateLessonProgress);
app.get("/api/progress/:courseId", protect, getCourseProgress);

app.use(express.static(frontendDistDir));

const PRIVATE_SPA_PREFIXES = [
  "/admin",
  "/dashboard",
  "/payment",
  "/assessment-payment",
  "/results",
  "/messages",
  "/progress",
  "/quizzes",
  "/quiz",
  "/assessment",
  "/assessment-exam",
  "/student",
  "/attempt",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/certificate",
  "/verify-certificate",
];

app.get(
  /^(?!\/api(?:\/|$)|\/uploads(?:\/|$)|\/audio(?:\/|$)|\/questions(?:\/|$)|\/health$).*/,
  (req, res, next) => {
    const reqPath = String(req.path || "/").toLowerCase().replace(/\/+$/, "") || "/";
    if (
      PRIVATE_SPA_PREFIXES.some(
        (prefix) => reqPath === prefix || reqPath.startsWith(`${prefix}/`),
      )
    ) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
    }
    if (hasFrontendBuild()) {
      return res.sendFile(frontendIndexHtml);
    }
    return next();
  },
);

// Global Error Handler: detailed errors remain server-side only.
app.use((err, req, res, next) => {
  console.error(
    `[ERROR] ${req.method} ${req.path}:`,
    err && err.message ? err.message : "Unknown error",
  );
  if (res.headersSent) return next(err);
  if (
    err &&
    (err.name === "MongooseError" ||
      err.name === "MongoNetworkError" ||
      (err.message && err.message.includes("buffering timed out")))
  ) {
    console.warn("[AI Studio] Database offline — returning mock empty response");
    if (req.method === "GET") {
      return res.json(
        req.path.endsWith("s") || req.path.endsWith("s/") ? [] : {},
      );
    }
    return res
      .status(503)
      .json({ error: "Service temporarily unavailable (database offline)" });
  }
  const status =
    err && err.message === "Origin is not allowed by the ESNEX CORS policy"
      ? 403
      : 500;
  res.status(status).json({
    message:
      status === 403
        ? "Request origin is not allowed"
        : "Internal Server Error",
  });
});

app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

const rawEnvPort =
  process.env.NGINX_PORT && process.env.PORT === process.env.NGINX_PORT
    ? ""
    : process.env.PORT;
const PORT = Number(
  rawEnvPort || process.env.API_PORT || process.env.DEFAULT_APP_PORT || 3000,
);

async function createConfiguredAdmin() {
  const email = String(process.env.ADMIN_EMAIL || "")
    .trim()
    .toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || "");
  const name = String(process.env.ADMIN_NAME || "ESNEX Administrator").trim();

  // Never create public, hard-coded administrator or demo accounts at startup.
  if (
    !email ||
    !password ||
    /^(your_|replace_|change_me|placeholder)/i.test(password)
  ) {
    console.info(
      "[AUTH] Bootstrap admin skipped; configure ADMIN_EMAIL and ADMIN_PASSWORD to create/update the designated admin account.",
    );
    return;
  }
  if (password.length < 12) {
    console.warn(
      "[AUTH] Bootstrap admin skipped: ADMIN_PASSWORD must contain at least 12 characters.",
    );
    return;
  }

  const UserModel = getModel("User");
  const RoleModel = getModel("Role");
  const adminRole = await RoleModel.findOne({ key: "admin" });
  const existing = await UserModel.findOne({ email });

  if (existing) {
    const updates = {};
    if (
      existing.roleString !== "admin" &&
      existing.roleString !== "super-admin"
    )
      updates.roleString = "admin";
    if (adminRole && String(existing.role || "") !== String(adminRole._id))
      updates.role = adminRole._id;
    if (Object.keys(updates).length) {
      if (typeof existing.save === "function") {
        Object.assign(existing, updates);
        await existing.save();
      } else if (typeof UserModel.findByIdAndUpdate === "function") {
        await UserModel.findByIdAndUpdate(existing._id, updates);
      }
      console.info("[AUTH] Designated ADMIN_EMAIL role was synchronized.");
    }
    // Do not reset an existing account's password on every backend restart.
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 12);
  await UserModel.create({
    name: name || "ESNEX Administrator",
    email,
    password: hashedPassword,
    role: adminRole ? adminRole._id : null,
    roleString: "admin",
    authProviders: ["local"],
  });
  console.info("[AUTH] Configured bootstrap administrator created.");
}

connectDB()
  .then(async () => {
    await initializeDefaultRoles();
    await createConfiguredAdmin();
    app.listen(PORT, "0.0.0.0", () =>
      console.log(`ESNEX backend listening on port ${PORT}`),
    );
  })
  .catch((err) => {
    console.error("Server failed to start:", err.message);
    process.exitCode = 1;
  });
