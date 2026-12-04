/**
 * Database adapter.
 * The active store is selected once during backend startup so a temporary
 * MongoDB disconnect cannot silently move reads/writes to unrelated JSON data.
 */
const connectDB = require("./db");
const mockDb = require("./mockDb");
const mongoose = require("mongoose");

const isMongoActive = () => Boolean(
  typeof connectDB.isMongoConnected === "function" && connectDB.isMongoConnected()
);

const shouldUseMongoModels = () => {
  const selectedMode = typeof connectDB.getSelectedMode === "function"
    ? connectDB.getSelectedMode()
    : null;
  if (selectedMode === "mongo") return true;
  if (selectedMode === "mock") return false;
  return mongoose.connection.readyState === 1;
};

const getModel = (modelName) => {
  const useDatabase = shouldUseMongoModels();
  if (useDatabase) {
    if (mongoose.modelNames().includes(modelName)) return mongoose.model(modelName);

    const modelFiles = {
      User: "user",
      Enrollment: "Enrollment",
      Quiz: "Quiz",
      Attempt: "Attempt",
      AssessmentAttempt: "AssessmentAttempt",
      AssessmentEnrollment: "StandardAssessmentEnrollment",
      Payment: "Payment",
      Message: "Message",
      Lecturer: "Lecturer",
      Certificate: "Certificate",
      Role: "Role",
      HomepageSettings: "HomepageSettings",
    };
    const fileName = modelFiles[modelName] || modelName;
    const modelModule = require(`../models/${fileName}`);
    if (modelModule && modelModule[modelName]) return modelModule[modelName];
    return modelModule;
  }

  switch (modelName) {
    case "user":
    case "User": return mockDb.UserMock;
    case "Courses":
    case "Course": return mockDb.CourseMock;
    case "Enrollment": return mockDb.EnrollmentMock;
    case "Quiz": return mockDb.QuizMock;
    case "Attempt":
    case "attempt": return mockDb.AttemptMock;
    case "HomepageSettings": return mockDb.HomepageMock;
    case "Question": return mockDb.QuestionMock;
    case "Assessment":
    case "GlobalAssessment":
    case "CourseSectionAssessment": return mockDb.AssessmentMock;
    case "StandardAssessment": return mockDb.StandardAssessmentMock;
    case "AssessmentAttempt": return mockDb.AssessmentAttemptMock;
    case "AssessmentEnrollment": return mockDb.AssessmentEnrollmentMock;
    case "Certificate": return mockDb.CertificateMock;
    case "Role": return mockDb.RoleMock;
    case "Payment": return mockDb.PaymentMock;
    case "Message": return mockDb.MessageMock;
    case "Lecturer": return mockDb.LecturerMock;
    default: throw new Error(`No mock model for ${modelName}`);
  }
};

module.exports = { getModel, isMongoConnected: isMongoActive, isMongoActive };
