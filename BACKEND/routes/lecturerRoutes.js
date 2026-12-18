const express = require("express");
const router = express.Router();
const {
  createLecturer,
  getAllLecturers,
  getLecturerById,
  updateLecturer,
  deleteLecturer,
} = require("../controllers/lecturerController");
const { protect, adminOnly } = require("../middleware/authMiddleware");
const { createSecureUploadMiddleware } = require("../utils/uploadSecurity");

const upload = {
  single: (fieldName) =>
    createSecureUploadMiddleware({
      subDir: "",
      categories: ["image"],
      maxFileSize: 5 * 1024 * 1024,
      maxFiles: 1,
      mode: "single",
      fieldName,
      filenamePrefix: "lecturer",
      errorMessage: "Only valid JPEG, PNG, GIF, or WebP lecturer photos are allowed.",
    }),
};

router.route("/")
  .get(getAllLecturers)
  .post(protect, adminOnly, upload.single("photo"), createLecturer);

router.route("/:id")
  .get(getLecturerById)
  .put(protect, adminOnly, upload.single("photo"), updateLecturer)
  .delete(protect, adminOnly, deleteLecturer);

module.exports = router;
