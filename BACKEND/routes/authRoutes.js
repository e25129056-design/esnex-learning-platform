const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const router = express.Router();

const uploadDir = path.join(__dirname, "..", "uploads", "profiles");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const fileExt = path.extname(file.originalname) || "";
    cb(null, `profile-${req.user?.id || 'anon'}-${Date.now()}${fileExt}`);
  },
});

const upload = multer({ storage });

const {
  register,
  adminRegister,
  createUser,
  login,
  forgotPassword,
  resetPassword,
  changePassword,
  getUsers,
  getMe,
  updateProfile,
  googleLogin,
} = require("../controllers/authController");
const { protect, adminOnly } = require("../middleware/authMiddleware");

// REGISTER
router.post("/register", register);
router.post("/create-user", protect, adminOnly, createUser);

// LOGIN
router.post("/login", login);
router.post("/google", googleLogin);

// PASSWORD RESET FLOW
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);

// AUTH PROFILE
router.get("/me", protect, getMe);
router.put("/me", protect, upload.single("profileImage"), updateProfile);
router.put("/change-password", protect, changePassword);

// ADMIN USERS
router.get("/users", protect, adminOnly, getUsers);

// ADMIN: Delete user
router.delete("/users/:id", protect, adminOnly, async (req, res, next) => {
	console.log('[ADMIN] delete user route called', req.params.id);
	next();
}, async (req, res) => {
	// delegate to controller
	const { deleteUser } = require("../controllers/authController");
	return deleteUser(req, res);
});

// ADMIN: Enroll a user into a course or assessment
router.post("/users/:id/enroll", protect, adminOnly, async (req, res, next) => {
	console.log('[ADMIN] enroll user route called', req.params.id, req.body);
	next();
}, async (req, res) => {
	const { enrollUser } = require("../controllers/authController");
	return enrollUser(req, res);
});
module.exports = router;