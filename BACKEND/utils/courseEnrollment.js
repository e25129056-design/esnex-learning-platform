const mongoose = require("mongoose");
const { getModel, isMongoConnected } = require("../config/adapter");

const findCourseEnrollmentByContentId = async ({
  EnrollmentModel = getModel("Enrollment"),
  courseId,
  studentId,
} = {}) => {
  if (!courseId || !studentId) return null;

  const localCourseId = String(courseId);
  const localMatch = await EnrollmentModel.findOne({
    student: studentId,
    localCourseId,
  });
  if (localMatch) return localMatch;

  if (
    isMongoConnected() &&
    !mongoose.Types.ObjectId.isValid(localCourseId)
  ) {
    return null;
  }
  return EnrollmentModel.findOne({ student: studentId, course: courseId });
};

module.exports = { findCourseEnrollmentByContentId };
