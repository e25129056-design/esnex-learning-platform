const mongoose = require("mongoose");

const questionSchema = new mongoose.Schema({
  // Question content
  questionId: { type: String },
  text: { type: String, required: true },
  prompt: { type: String },
  type: {
    type: String,
    enum: [
      "mcq",
      "objective",
      "multiple-choice",
      "true-false",
      "theory",
      "practical",
      "oral",
      "essay",
      "comprehension",
      "summary",
      "short-answer",
      "math",
      "text",
    ],
    default: "mcq",
  },
  questionType: { type: String },
  
  // MCQ specific
  options: [{ type: String }],
  correctAnswer: mongoose.Schema.Types.Mixed,
  
  // Theory / Practical specific
  sampleAnswer: { type: String },
  modelAnswer: { type: String },
  expectedAnswer: { type: String },
  answerPlaceholder: { type: String },
  instruction: { type: String },
  apparatus: { type: String },
  procedure: [{ type: String }],
  parts: [mongoose.Schema.Types.Mixed],
  marks: { type: Number, default: 1 },
  totalMarks: { type: Number, default: 1 },
  useAI: { type: Boolean, default: false },
  markingFormat: { type: String },
  markingScheme: mongoose.Schema.Types.Mixed,
  markingCriteria: mongoose.Schema.Types.Mixed,
  rubric: mongoose.Schema.Types.Mixed,
  
  // Math specific
  correctFormat: { type: String },
  
  // Question metadata
  explanation: { type: String },
  subject: { type: String, default: "General" },
  topic: { type: String, default: "General" },
  difficulty: { type: String, enum: ["easy", "medium", "hard"], default: "medium" },
  
  // Linking to assessment structure
  assessmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Assessment" },
  partName: { type: String }, // "Part A", "Part B", etc.
  sectionName: { type: String }, // "Section A", "Section B", etc.
  
  // Linking to quiz
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: "Quiz" },
  
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  visibility: { type: Boolean, default: true },
}, { timestamps: true });

questionSchema.index({ assessmentId: 1, partName: 1, sectionName: 1 });
questionSchema.index({ quizId: 1 });

module.exports = mongoose.model("Question", questionSchema);