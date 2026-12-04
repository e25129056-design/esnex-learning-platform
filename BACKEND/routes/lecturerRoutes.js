const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const {
  createLecturer,
  getAllLecturers,
  getLecturerById,
  updateLecturer,
  deleteLecturer,
} = require("../controllers/lecturerController");
const { protect, adminOnly } = require("../middleware/authMiddleware");

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => {
    cb(null, `lecturer-${Date.now()}${path.extname(file.originalname)}`);
  },
});
const upload = multer({ storage });

router.route("/")
  .get(getAllLecturers)
  .post(protect, adminOnly, upload.single("photo"), createLecturer);

router.route("/:id")
  .get(getLecturerById)
  .put(protect, adminOnly, upload.single("photo"), updateLecturer)
  .delete(protect, adminOnly, deleteLecturer);

module.exports = router;
