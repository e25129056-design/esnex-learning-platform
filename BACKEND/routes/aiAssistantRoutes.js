const express = require("express");
const router = express.Router();
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { chat, test } = require("../controllers/aiAssistantController");
const { protect, adminOnly } = require("../middleware/authMiddleware");

const aiDiagLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyGenerator: (req) => String(req.user?.id || req.user?._id || ipKeyGenerator(req.ip)),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many diagnostic requests, please try again later." },
});

const aiChatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  keyGenerator: (req) => String(req.user?.id || req.user?._id || ipKeyGenerator(req.ip)),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "AI assistant rate limit reached. Please wait a few minutes and try again." },
});

// Admin-only non-sensitive status check; no public diagnostic endpoint
router.get("/test", protect, adminOnly, aiDiagLimiter, test);
router.post("/chat", protect, aiChatLimiter, chat);

module.exports = router;
