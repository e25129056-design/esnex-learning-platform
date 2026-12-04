const mongoose = require("mongoose");

const LecturerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    photoUrl: { type: String },
    bio: { type: String },
    qualification: { type: String },
    specialization: { type: String },
    socialLinks: {
      linkedin: { type: String },
      twitter: { type: String },
      website: { type: String },
    },
    cvUrl: { type: String },
    permissions: {
      uploadCourse: { type: Boolean, default: true },
      editOwnCourse: { type: Boolean, default: true },
      viewStudents: { type: Boolean, default: false },
      createQuizzes: { type: Boolean, default: false },
      gradeTheory: { type: Boolean, default: false },
      messageStudents: { type: Boolean, default: false },
    },
    status: { type: String, enum: ["active", "suspended", "disabled"], default: "active" },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    enrolledCourses: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Lecturer", LecturerSchema);
