const express = require("express");
console.log(
  "[SERVER] Starting ESNEX Learning Backend at " + new Date().toISOString(),
);
const cors = require("cors");
const compression = require("compression");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.join(__dirname, ".env"), override: true });
dotenv.config({ path: path.join(__dirname, "..", ".env"), override: false });

// AI and payment credentials must be supplied through environment variables.
// Never load private credentials from project files or hidden bundled keys.
if (
  !process.env.GEMINI_MODEL ||
  process.env.GEMINI_MODEL.includes("2.5") ||
  process.env.GEMINI_MODEL.includes("1.5") ||
  process.env.GEMINI_MODEL.includes("2.0")
) {
  process.env.GEMINI_MODEL = "gemini-3.8-flash";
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

const configuredOrigins = [
  process.env.FRONTEND_URL,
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
  cors({
    origin(origin, callback) {
      // Permit non-browser clients and explicitly configured frontend origins.
      if (!origin || allowedOrigins.has(origin.replace(/\/$/, "")))
        return callback(null, true);
      const isLocalDevOrigin =
        process.env.NODE_ENV !== "production" &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
      if (isLocalDevOrigin) return callback(null, true);
      return callback(
        new Error("Origin is not allowed by the ESNEX CORS policy"),
      );
    },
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

app.use("/uploads", express.static(path.join(__dirname, "uploads")));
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
  express.static(path.join(__dirname, "../FRONTEND/esnex-frontend/dist")),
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

app.get("/", (req, res) => {
  res.sendFile(
    path.join(__dirname, "../FRONTEND/esnex-frontend/dist/index.html"),
    (err) => {
      if (err) {
        res.send("Server is running ✅ (Frontend not built yet)");
      }
    },
  );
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

// Global Error Handler: detailed errors remain server-side only.
app.use((err, req, res, next) => {
  console.error(
    `[ERROR] ${req.method} ${req.path}:`,
    err && err.message ? err.message : "Unknown error",
  );
  if (res.headersSent) return next(err);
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

app.use((req, res, next) => {
  if (
    (req.method === "GET" || req.method === "HEAD") &&
    !req.url.startsWith("/api") &&
    !req.url.includes(".")
  ) {
    const indexPath = path.resolve(
      __dirname,
      "../FRONTEND/esnex-frontend/dist/index.html",
    );
    return res.sendFile(indexPath, (err) => {
      if (err) {
        console.error("SPA Error: Failed to send index.html", err);
        res.status(500).send("Internal Server Error: Missing assets");
      }
    });
  }
  res.status(404).json({ message: "Route not found", path: req.url });
});

const PORT = Number(process.env.PORT || process.env.API_PORT || 5001);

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
