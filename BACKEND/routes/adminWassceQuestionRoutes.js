"use strict";

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const controller = require("../controllers/wassceQuestionController");
const { protect, adminOnly } = require("../middleware/authMiddleware");

const router = express.Router();
const adminQuestionRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many question requests. Please try again shortly." },
});

router.use(adminQuestionRateLimit, protect, adminOnly);
router.get("/review", controller.listReviewQuestions);
router.patch("/review/:type/:year/:number", controller.clearReviewFlag);

module.exports = router;
