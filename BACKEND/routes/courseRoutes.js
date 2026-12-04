const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const router = express.Router();
const {
  createCourse,
  getAllCourses,
  getCourseById,
  updateCourse,
  deleteCourse,
  addSection,
} = require("../controllers/courseController");
const { protect, adminOnly, tryPopulateUser } = require("../middleware/authMiddleware");
const { checkCourseAccess } = require("../middleware/accessMiddleware");

const uploadDir = path.join(__dirname, "..", "uploads", "resources");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const fileExt = path.extname(file.originalname) || "";
    const sanitizedName = file.fieldname.replace(/[^a-zA-Z0-9_-]/g, "_");
    cb(null, `${sanitizedName}-${Date.now()}${fileExt}`);
  },
});

const upload = multer({ storage });

// Admin only routes (must come before public routes to avoid conflicts)
router.post("/", protect, adminOnly, upload.any(), createCourse);
router.post("/:courseId/sections", protect, adminOnly, addSection);
router.post("/:id/duplicate", protect, adminOnly, (req, res) => {
  const { duplicateCourse } = require("../controllers/courseController");
  duplicateCourse(req, res);
});
router.put("/:id", protect, adminOnly, upload.any(), updateCourse);
router.delete("/:id", protect, adminOnly, deleteCourse);

// Admin: View enrolled students
router.get("/:id/students", protect, adminOnly, (req, res) => {
  const { getEnrolledStudents } = require("../controllers/courseController");
  getEnrolledStudents(req, res);
});

// Public routes (must come last)
router.get("/", getAllCourses);

// Protected full course content (lessons/resources) - only for enrolled/paid users
// Must come before /:id route to avoid being shadowed by the generic route
router.get("/:id/content", protect, checkCourseAccess, (req, res) => {
  console.log('[ROUTE HANDLER] Course content route handler called for course:', req.params.id);
  const { getCourseContent } = require("../controllers/courseController");
  getCourseContent(req, res);
});

router.get("/:id", tryPopulateUser, getCourseById);

module.exports = router;
