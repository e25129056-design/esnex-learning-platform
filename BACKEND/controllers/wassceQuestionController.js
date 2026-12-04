"use strict";

const questions = require("../services/wassceQuestionService");

function handleError(res, error, action) {
  console.error(`WASSCE question ${action} failed:`, error.message);
  return res
    .status(500)
    .json({ message: `Unable to ${action} WASSCE questions` });
}

exports.listYears = async (_req, res) => {
  try {
    return res.json({ years: await questions.listYears() });
  } catch (error) {
    return handleError(res, error, "list");
  }
};

exports.listQuestions = async (req, res) => {
  try {
    const result = await questions.listQuestions(
      req.params.type,
      req.query.year,
      req.query,
    );
    if (!result)
      return res.status(404).json({ message: "Question paper not found" });
    return res.json(result);
  } catch (error) {
    return handleError(res, error, "load");
  }
};

exports.getQuestion = async (req, res) => {
  try {
    const question = await questions.getStudentQuestion(
      req.params.type,
      req.params.year,
      req.params.number,
    );
    if (!question)
      return res.status(404).json({ message: "Question not found" });
    return res.json({ question });
  } catch (error) {
    return handleError(res, error, "load");
  }
};

exports.checkObjectiveAnswer = async (req, res) => {
  const answer = req.body?.answer;
  if (typeof answer !== "string" || !/^[A-D]$/i.test(answer.trim())) {
    return res
      .status(400)
      .json({ message: "answer must be one of A, B, C, or D" });
  }
  try {
    const result = await questions.getObjectiveAnswer(
      req.params.year,
      req.params.number,
      answer,
    );
    if (!result) return res.status(404).json({ message: "Question not found" });
    return res.json(result);
  } catch (error) {
    return handleError(res, error, "check");
  }
};

exports.getTheorySolution = async (req, res) => {
  try {
    const solution = await questions.getTheorySolution(
      req.params.year,
      req.params.number,
    );
    if (!solution)
      return res.status(404).json({ message: "Question not found" });
    return res.json(solution);
  } catch (error) {
    return handleError(res, error, "load");
  }
};

exports.listReviewQuestions = async (_req, res) => {
  try {
    return res.json({ questions: await questions.listReviewQuestions() });
  } catch (error) {
    return handleError(res, error, "list for review");
  }
};

exports.clearReviewFlag = async (req, res) => {
  try {
    const question = await questions.clearReviewFlag(
      req.params.type,
      req.params.year,
      req.params.number,
    );
    if (!question)
      return res.status(404).json({ message: "Question not found" });
    return res.json({ message: "Question cleared for student use", question });
  } catch (error) {
    return handleError(res, error, "update review status for");
  }
};
