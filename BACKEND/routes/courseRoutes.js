const express = require("express");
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
const { createSecureUploadMiddleware } = require("../utils/uploadSecurity");

const upload = {
  any: () =>
    createSecureUploadMiddleware({
      subDir: "resources",
      categories: ["image", "video", "audio", "document"],
      maxFileSize: 50 * 1024 * 1024,
      maxFiles: 30,
      mode: "any",
      errorMessage: "Unsupported or invalid course resource file type.",
    }),
};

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
router.get("/", tryPopulateUser, getAllCourses);

// Protected full course content (lessons/resources) - only for enrolled/paid users
// Must come before /:id route to avoid being shadowed by the generic route
router.get("/:id/content", protect, checkCourseAccess, (req, res) => {
  console.log('[ROUTE HANDLER] Course content route handler called for course:', req.params.id);
  const { getCourseContent } = require("../controllers/courseController");
  getCourseContent(req, res);
});

router.get("/:id", tryPopulateUser, getCourseById);

module.exports = router;
