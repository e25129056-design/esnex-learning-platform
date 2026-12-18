const mongoose = require("mongoose");

const lessonSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    videoUrl: {
      type: String,
      default: "",
      trim: true,
    },
    imageUrl: {
      type: String,
      default: "",
      trim: true,
    },
    mediaType: {
      type: String,
      enum: ["image", "video", "notes"],
      default: "video",
    },
    sourceType: {
      type: String,
      enum: ["YouTube", "Vimeo", "Cloudinary", "MP4", "External", "None"],
      default: "External",
    },
    thumbnail: {
      type: String,
      default: "",
    },
    description: {
      type: String,
      default: "",
    },
    notes: {
      type: String,
      default: "",
    },
    lectureNotesUrl: {
      type: String,
      default: "",
      trim: true,
    },
    lectureNotesTitle: {
      type: String,
      default: "",
      trim: true,
    },
    attachments: [
      {
        title: { type: String, default: "" },
        url: { type: String, default: "" },
      },
    ],
    duration: {
      type: String,
      default: "00:00",
    },
    freePreview: {
      type: Boolean,
      default: false,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { _id: true }
);

const sectionQuizSchema = new mongoose.Schema(
  {
    quizId: { type: mongoose.Schema.Types.ObjectId, ref: "Quiz" },
    quizType: { type: String, enum: ["quiz", "mock-test", "monthly-exam"], default: "quiz" },
    duration: { type: Number }, // in minutes
    totalMarks: { type: Number },
    passingScore: { type: Number },
    isActive: { type: Boolean, default: true },
  },
  { _id: true }
);

const sectionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    order: {
      type: Number,
      default: 0,
    },
    resources: [
      {
        title: { type: String, default: "" },
        url: { type: String, default: "" },
      },
    ],
    qa: [
      {
        question: { type: String, default: "" },
        answer: { type: String, default: "" },
      },
    ],
    objectives: {
      type: [String],
      default: [],
    },
    announcements: [
      {
        title: { type: String, default: "" },
        message: { type: String, default: "" },
        date: { type: Date, default: Date.now },
      },
    ],
    lessons: [lessonSchema],
    quizzes: [sectionQuizSchema],
  },
  { _id: true }
);

const courseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    shortTitle: {
      type: String,
      trim: true,
      default: "",
    },
    description: {
      type: String,
      required: true,
    },
    fullDescription: {
      type: String,
      default: "",
    },
    thumbnail: {
      type: String,
      default: "",
    },
    banner: {
      type: String,
      default: "",
    },
    totalDuration: {
      type: String,
      default: "0h 0m",
    },
    category: {
      type: String,
      default: "IT",
    },
    subject: {
      type: String,
      default: "General Subjects",
    },
    academicClass: {
      type: String,
      default: "",
    },
    language: {
      type: String,
      default: "English",
    },
    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft",
    },
    rating: {
      type: Number,
      default: 4.7,
    },
    instructor: {
      name: {
        type: String,
        required: true,
      },
      avatar: {
        type: String,
        default: "",
      },
      bio: {
        type: String,
        default: "",
      },
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    },

    price: {
      type: Number,
      default: 0,
    },
    discountPrice: {
      type: Number,
      default: 0,
    },
    isFree: {
      type: Boolean,
      default: false,
    },
    enrollmentFee: {
      type: Number,
      default: 0,
    },
    currency: {
      type: String,
      default: "D",
    },
    level: {
      type: String,
      enum: ["Beginner", "Intermediate", "Advanced", "All Levels"],
      default: "Beginner",
    },
    prerequisites: {
      type: [String],
      default: [],
    },
    learningObjectives: {
      type: [String],
      default: [],
    },
    targetStudents: {
      type: [String],
      default: [],
    },
    requirements: {
      type: [String],
      default: [],
    },
    sections: [sectionSchema],
    students: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    certificateEnabled: {
      type: Boolean,
      default: false,
    },
    certificateConfig: {
      title: { type: String, default: "" },
      description: { type: String, default: "" },
      minCompletion: { type: Number, default: 80 },
      minScore: { type: Number, default: 50 },
      template: { type: String, default: "standard" },
    },
  },
  { timestamps: true }
);

// Add indexes for better query performance
courseSchema.index({ category: 1 });
courseSchema.index({ level: 1 });
courseSchema.index({ price: 1 });

module.exports = mongoose.model("Course", courseSchema);