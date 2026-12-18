const express = require("express");
const { getHomepage, updateHomepage } = require("../controllers/homepageController");
const { protect, adminOnly } = require("../middleware/authMiddleware");
const { createSecureUploadMiddleware } = require("../utils/uploadSecurity");

const router = express.Router();

const upload = {
  any: () =>
    createSecureUploadMiddleware({
      subDir: "homepage",
      categories: ["image", "video"],
      maxFileSize: 20 * 1024 * 1024,
      maxFiles: 25,
      mode: "any",
      errorMessage: "Unsupported homepage media file type. SVG and script files are not allowed.",
    }),
};

router.get("/", getHomepage);
router.put("/", protect, adminOnly, upload.any(), updateHomepage);

module.exports = router;
