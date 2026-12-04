const assert = require("assert");
const mongoose = require("mongoose");
const AssessmentAttempt = require("../models/AssessmentAttempt");

const createAttempt = (assessmentId) => new AssessmentAttempt({
  assessmentType: "standard",
  assessmentId,
  assessmentTypeRef: "Assessment",
  studentId: new mongoose.Types.ObjectId(),
  totalMarks: 80,
  duration: 60,
});

const localAssessmentAttempt = createAttempt("mghpmavog");
assert.strictEqual(localAssessmentAttempt.validateSync(), undefined);
assert.strictEqual(localAssessmentAttempt.assessmentId, "mghpmavog");

const mongoAssessmentId = new mongoose.Types.ObjectId();
const mongoAssessmentAttempt = createAttempt(mongoAssessmentId);
assert.strictEqual(mongoAssessmentAttempt.validateSync(), undefined);
assert(mongoAssessmentAttempt.assessmentId.equals(mongoAssessmentId));

console.log("Assessment attempt local-ID tests: PASS");
