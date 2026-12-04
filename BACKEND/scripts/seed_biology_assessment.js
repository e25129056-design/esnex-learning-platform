require("dotenv").config({
  path: require("path").join(__dirname, "..", ".env"),
});

const mongoose = require("mongoose");
const { countAvailableQuestionsForSection } = require("../utils/assessmentEngine");

const assessmentData = {
  name: "Biology Assessment",
  description: "WASSCE Biology objective assessment.",
  subject: "biology",
  type: "global",
  duration: 45,
  totalMarks: 50,
  totalQuestions: 50,
  status: "published",
  visibility: true,
  price: 5000,
  subscription: "monthly",
  parts: [
    {
      partName: "objective",
      partType: "Objective",
      duration: 45,
      totalQuestions: 50,
      totalMarks: 50,
      instructions:
        "Answer all 50 objective questions. Select the best option (A, B, C, or D).",
      sections: [
        {
          name: "obj",
          type: "standard",
          questionCount: 50,
          totalMarks: 50,
          instructions: "Select the best answer for each question.",
          bankPath: "biology/objective",
          files: ["questions.json"],
        },
      ],
    },
  ],
  randomizeQuestions: true,
  autoSubmit: true,
  antiCheat: {
    enabled: true,
    fullscreen: true,
    tabSwitchDetection: true,
  },
  markingScheme: {
    autoMark: true,
    aiTheoryMarking: false,
    markingGuide: "One mark per correct objective answer.",
  },
  retakeRules: {
    allowRetake: true,
    maxAttempts: 2,
    retakeDelay: 7,
  },
};

const getAssessmentModel = () => {
  const model = require("../config/adapter").getModel("Assessment");
  return model.Assessment || model.default || model;
};

async function seedBiologyAssessment() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error("MONGO_URI is required to seed the Biology assessment.");
  }

  const availableQuestions = await countAvailableQuestionsForSection(
    "biology",
    "Objective",
    assessmentData.parts[0].sections[0],
  );
  if (availableQuestions < 50) {
    throw new Error(
      `Biology objective bank has ${availableQuestions} usable questions; 50 are required.`,
    );
  }

  await mongoose.connect(mongoUri);
  const Assessment = getAssessmentModel();
  const existing = await Assessment.findOne({
    type: "global",
    subject: "biology",
    name: assessmentData.name,
  });

  if (existing) {
    console.log(
      `Biology assessment already exists (${existing._id}); no database changes made.`,
    );
    return;
  }

  await Assessment.create(assessmentData);
  console.log(
    `Created published Biology assessment with ${availableQuestions} available objective questions.`,
  );
}

if (require.main === module) {
  seedBiologyAssessment()
    .catch((error) => {
      console.error("Failed to seed Biology assessment:", error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close();
      }
    });
}

module.exports = { assessmentData, seedBiologyAssessment };
