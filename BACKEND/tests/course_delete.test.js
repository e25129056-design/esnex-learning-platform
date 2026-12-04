const assert = require("assert");

const dbPath = require.resolve("../config/db");
const adapterPath = require.resolve("../config/adapter");
const controllerPath = require.resolve("../controllers/courseController");

const createHarness = ({
  enrollments = [],
  users = [],
  attempts = [],
  payments = [],
  failCleanup = false,
} = {}) => {
  let deleted = false;
  const course = {
    status: "published",
  };
  const models = {
    Course: {
      async findById() {
        return course;
      },
      async findByIdAndDelete() {
        deleted = true;
        return course;
      },
    },
    Enrollment: {
      async countDocuments(query) {
        return enrollments.filter((enrollment) => {
          const clauses = query.$or || [query];
          return clauses.some((clause) =>
            Object.entries(clause).every(([field, value]) =>
              String(enrollment[field] || "") === String(value)
            )
          );
        }).length;
      },
      async deleteMany(query) {
        if (failCleanup) throw new Error("Enrollment cleanup failed");
        const clauses = query.$or || [query];
        const remaining = enrollments.filter((enrollment) =>
          !clauses.some((clause) =>
            Object.entries(clause).every(([field, value]) =>
              String(enrollment[field] || "") === String(value)
            )
          )
        );
        const deletedCount = enrollments.length - remaining.length;
        enrollments.splice(0, enrollments.length, ...remaining);
        return { deletedCount };
      },
    },
    Payment: {
      find() {
        return { lean: async () => payments };
      },
    },
    AssessmentAttempt: {
      async deleteMany(query) {
        if (failCleanup) throw new Error("Attempt cleanup failed");
        const remaining = attempts.filter((attempt) =>
          String(attempt.courseId || "") !== String(query.courseId)
        );
        const deletedCount = attempts.length - remaining.length;
        attempts.splice(0, attempts.length, ...remaining);
        return { deletedCount };
      },
    },
    User: {
      async find() {
        return users;
      },
      async findByIdAndUpdate(id, update) {
        const user = users.find((item) => String(item._id) === String(id));
        if (user) Object.assign(user, update);
        return user;
      },
    },
  };

  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: {
      getSelectedMode: () => "mock",
      isMongoConnected: () => false,
    },
  };
  require.cache[adapterPath] = {
    id: adapterPath,
    filename: adapterPath,
    loaded: true,
    exports: {
      getModel(name) {
        return models[name];
      },
    },
  };
  delete require.cache[controllerPath];
  const { deleteCourse } = require("../controllers/courseController");
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  return {
    response,
    wasDeleted: () => deleted,
    enrollments,
    users,
    attempts,
    payments,
    run: () => deleteCourse({ params: { id: "local-course-1" } }, response),
  };
};

const run = async () => {
  const withHistory = createHarness({
    enrollments: [
      { localCourseId: "local-course-1" },
      { course: "mongo-course-id", paymentId: "payment-record-id", paymentReference: "ESNEX-1" },
    ],
    users: [{
      _id: "student-1",
      enrolledCourses: ["local-course-1", "mongo-course-id", "other-course"],
    }],
    attempts: [{ courseId: "local-course-1" }],
    payments: [{
      _id: "payment-record-id",
      paymentId: "ESNEX-1",
      productId: "mongo-course-id",
      productType: "course",
      metadata: { localProductId: "local-course-1" },
    }],
  });
  await withHistory.run();
  assert.strictEqual(withHistory.response.body.operation, "deleted");
  assert.strictEqual(withHistory.wasDeleted(), true);
  assert.strictEqual(withHistory.enrollments.length, 0);
  assert.strictEqual(withHistory.attempts.length, 0);
  assert.deepStrictEqual(withHistory.users[0].enrolledCourses, ["other-course"]);
  assert.strictEqual(withHistory.payments.length, 1);
  assert.strictEqual(withHistory.response.body.deletedEnrollments, 2);
  assert.strictEqual(withHistory.response.body.deletedAttempts, 1);

  const noHistory = createHarness();
  await noHistory.run();
  assert.strictEqual(noHistory.response.body.operation, "deleted");
  assert.strictEqual(noHistory.wasDeleted(), true);

  const failedCleanup = createHarness({ failCleanup: true });
  const originalError = console.error;
  console.error = () => {};
  try {
    await failedCleanup.run();
  } finally {
    console.error = originalError;
  }
  assert.strictEqual(failedCleanup.response.statusCode, 500);
  assert.strictEqual(failedCleanup.wasDeleted(), false);

  console.log("Course deletion tests: PASS");
};

run().finally(() => {
  delete require.cache[controllerPath];
  delete require.cache[adapterPath];
  delete require.cache[dbPath];
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
