"use strict";

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const controller = require("../controllers/wassceQuestionController");
const { protect, adminOnly } = require("../middleware/authMiddleware");

const router = express.Router();
const questionRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many question requests. Please try again shortly." },
});

router.use(questionRateLimit, protect, adminOnly);
router.get("/years", controller.listYears);
router.get("/objectives", (req, res) => {
  req.params.type = "objective";
  return controller.listQuestions(req, res);
});
router.get("/objectives/:year/:number", (req, res) => {
  req.params.type = "objective";
  return controller.getQuestion(req, res);
});
router.post(
  "/objectives/:year/:number/check-answer",
  controller.checkObjectiveAnswer,
);
router.get("/theories", (req, res) => {
  req.params.type = "theory";
  return controller.listQuestions(req, res);
});
router.get("/theories/:year/:number", (req, res) => {
  req.params.type = "theory";
  return controller.getQuestion(req, res);
});
router.get("/theories/:year/:number/solution", controller.getTheorySolution);

module.exports = router;
