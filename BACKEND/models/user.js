const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    password: {
      type: String,
      minlength: 8,
    },
    role: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Role",
      default: null,
    },
    roleString: {
      type: String,
      enum: ["student", "admin", "super-admin", "lecturer", "support", "moderator"],
      default: "student",
    },
    enrolledCourses: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Course",
      },
    ],
    profileImage: {
      type: String,
      default: "",
    },
    resetPasswordPin: {
      type: String,
      default: "",
    },
    resetPasswordPinHash: {
      type: String,
      default: "",
    },
    resetPasswordPinExpiry: {
      type: Date,
      default: null,
    },
    resetPasswordAttempts: {
      type: Number,
      default: 0,
    },
    resetPasswordRequestedAt: {
      type: Date,
      default: null,
    },
    isBlocked: {
      type: Boolean,
      default: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    eligibleSubjects: [
      {
        type: String,
      },
    ],
    googleId: {
      type: String,
      unique: true,
      sparse: true,
    },
    googleEmail: {
      type: String,
      lowercase: true,
    },
    googlePicture: {
      type: String,
      default: "",
    },
    authProviders: {
      type: [String],
      enum: ["local", "google"],
      default: ["local"],
    },
  },
  { timestamps: true }
);

// Add indexes for better query performance
userSchema.index({ role: 1 });
userSchema.index({ googleId: 1 }, { sparse: true });

module.exports = mongoose.model("User", userSchema);
