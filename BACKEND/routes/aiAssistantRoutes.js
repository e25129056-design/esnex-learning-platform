const express = require("express");
const router = express.Router();
const { chat, test } = require("../controllers/aiAssistantController");
const { protect } = require("../middleware/authMiddleware");

// All AI Assistant routes are protected
router.get("/test", protect, test);
router.get("/diag", test); // Public diagnostic for debugging
router.post("/chat", protect, chat);

module.exports = router;
