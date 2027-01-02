const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { createSecureUploadMiddleware } = require("../utils/uploadSecurity");
const router = express.Router();

const upload = {
  single: (fieldName) =>
    createSecureUploadMiddleware({
      subDir: "profiles",
      categories: ["image"],
      maxFileSize: 5 * 1024 * 1024,
      maxFiles: 1,
      mode: "single",
      fieldName,
      filenamePrefix: "profile",
      errorMessage: "Only valid JPEG, PNG, GIF, or WebP profile images are allowed.",
    }),
};

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 200 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many authentication attempts. Please try again in a few minutes." },
});

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 100 : 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many password reset requests. Please try again later." },
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 300 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many session refresh requests. Please try again shortly." },
});

const {
  register,
  createUser,
  login,
  forgotPassword,
  resetPassword,
  changePassword,
  getUsers,
  getMe,
  updateProfile,
  googleLogin,
  updateUserByAdmin,
  deleteUser,
  enrollUser,
  refreshToken,
} = require("../controllers/authController");
const { protect, adminOnly } = require("../middleware/authMiddleware");

// REGISTER
router.post("/register", authLimiter, register);
router.post("/create-user", protect, adminOnly, createUser);

// LOGIN
router.post("/login", authLimiter, login);
router.post("/google", authLimiter, googleLogin);
router.post("/refresh", refreshLimiter, protect, refreshToken);

// PASSWORD RESET FLOW
router.post("/forgot-password", resetLimiter, forgotPassword);
router.post("/reset-password", resetLimiter, resetPassword);

// AUTH PROFILE
router.get("/me", protect, getMe);
router.put("/me", protect, upload.single("profileImage"), updateProfile);
router.put("/change-password", protect, changePassword);

// ADMIN USERS
router.get("/users", protect, adminOnly, getUsers);
router.put("/users/:id", protect, adminOnly, updateUserByAdmin);
router.delete("/users/:id", protect, adminOnly, deleteUser);
router.post("/users/:id/enroll", protect, adminOnly, enrollUser);

module.exports = router;