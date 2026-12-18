process.env.NODE_ENV = "test";
process.env.USE_MOCK_DB = "true";
process.env.FORCE_MOCK_DB = "true";

const fs = require("fs");
const path = require("path");
const assert = require("assert");

const COLLECTIONS_DIR = path.join(__dirname, "..", "collections");
const COURSES_FILE = path.join(COLLECTIONS_DIR, "courses.json");
const snapshot = fs.existsSync(COURSES_FILE) ? fs.readFileSync(COURSES_FILE, "utf8") : null;

function restoreCoursesCollection() {
  if (snapshot === null) {
    if (fs.existsSync(COURSES_FILE)) fs.unlinkSync(COURSES_FILE);
  } else {
    fs.writeFileSync(COURSES_FILE, snapshot, "utf8");
  }
}

const connectDB = require("../config/db");
const courseController = require("../controllers/courseController");

function createMockReqRes({ params = {}, body = {}, user = undefined } = {}) {
  const req = {
    method: "POST",
    url: "/",
    protocol: "http",
    get: () => "localhost:3000",
    params,
    query: {},
    body,
    files: [],
    user,
    headers: {},
  };

  const res = {
    statusCode: 200,
    data: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.data = payload;
      return this;
    },
  };

  return { req, res };
}

async function runTests() {
  await connectDB();

  // 1. Create a paid course with video+notes, reading-only notes, freePreview in Module 2, and XSS URLs
  const createPayload = {
    title: "WAEC Biology Mastery",
    description: "Complete cell biology and genetics with lecture notes.",
    subject: "Biology",
    category: "Science",
    isFree: false,
    price: 500,
    status: "published",
    sections: [
      {
        title: "Module 1: Cell Structure",
        lessons: [
          {
            title: "Prokaryotic vs Eukaryotic Cells",
            mediaType: "video",
            sourceType: "YouTube",
            videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            duration: "12:30",
            lectureNotesTitle: "Cell Comparison Handout (Google Doc)",
            lectureNotesUrl: "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit",
            notes: "Key difference: Eukaryotes possess membrane-bound organelles.",
            attachments: [
              { title: "Microscopy Worksheet PDF", url: "https://example.org/microscopy.pdf" },
              { title: "Unsafe Link", url: "javascript:alert(1)" },
            ],
          },
          {
            title: "Organelle Functions Summary",
            mediaType: "notes",
            duration: "8 min read",
            lectureNotesTitle: "Organelles Study Sheet",
            lectureNotesUrl: "https://example.org/organelles.pdf",
            notes: "Mitochondria generate ATP; ribosomes synthesize proteins.",
          },
        ],
      },
      {
        title: "Module 2: Genetics",
        lessons: [
          {
            title: "Mendelian Inheritance Deep Dive",
            mediaType: "notes",
            freePreview: false,
            duration: "15 min read",
            lectureNotesTitle: "Genetics Full Notes",
            lectureNotesUrl: "https://docs.google.com/document/d/SECRET_DOC_ID/edit",
            notes: "Dominant and recessive alleles segregate during gamete formation.",
            attachments: [{ title: "Punnett Squares PDF", url: "https://example.org/punnett.pdf" }],
          },
          {
            title: "Genetics Free Sample Reading",
            mediaType: "notes",
            freePreview: true,
            duration: "5 min read",
            lectureNotesTitle: "Intro Genetics PDF",
            lectureNotesUrl: "https://example.org/genetics-preview.pdf",
            notes: "Sample genetics notes visible to preview visitors.",
          },
        ],
      },
    ],
  };

  const createCall = createMockReqRes({
    body: createPayload,
    user: { id: "admin-1", role: "admin" },
  });
  await courseController.createCourse(createCall.req, createCall.res);
  assert.strictEqual(createCall.res.statusCode, 201, "createCourse should succeed with 201");
  const createdCourse = createCall.res.data.course;
  assert.ok(createdCourse._id, "Created course should have an _id");

  // Validate XSS URL sanitization and mediaType preservation
  const m1l1 = createdCourse.sections[0].lessons[0];
  assert.strictEqual(m1l1.mediaType, "video");
  assert.strictEqual(m1l1.lectureNotesTitle, "Cell Comparison Handout (Google Doc)");
  assert.ok(m1l1.lectureNotesUrl.includes("docs.google.com"));
  assert.strictEqual(m1l1.hasLectureNotes, true);
  assert.strictEqual(m1l1.attachments[0].url, "https://example.org/microscopy.pdf");
  assert.strictEqual(m1l1.attachments[1].url, "", "javascript: URL must be sanitized to empty string");

  const m1l2 = createdCourse.sections[0].lessons[1];
  assert.strictEqual(m1l2.mediaType, "notes", "Reading-only lesson must keep mediaType='notes'");
  assert.strictEqual(m1l2.sourceType, "None");
  assert.strictEqual(m1l2.videoUrl, "");

  // 2. Public getCourseById (unauthenticated visitor): Module 1 + freePreview accessible, locked Module 2 redacted
  const publicCall = createMockReqRes({ params: { id: createdCourse._id } });
  await courseController.getCourseById(publicCall.req, publicCall.res);
  assert.strictEqual(publicCall.res.statusCode, 200);
  const publicCourse = publicCall.res.data;

  // Module 1 visible
  assert.strictEqual(
    publicCourse.sections[0].lessons[0].notes,
    "Key difference: Eukaryotes possess membrane-bound organelles."
  );
  assert.strictEqual(publicCourse.sections[0].lessons[1].mediaType, "notes");
  assert.ok(publicCourse.sections[0].lessons[1].lectureNotesUrl.endsWith("/organelles.pdf"));

  // Module 2 Lesson 1 locked -> notes & links stripped
  const lockedLesson = publicCourse.sections[1].lessons[0];
  assert.strictEqual(lockedLesson.mediaType, "notes");
  assert.strictEqual(lockedLesson.hasLectureNotes, true);
  assert.strictEqual(lockedLesson.notesLocked, true);
  assert.strictEqual(lockedLesson.notes, "", "Locked lesson inline notes must be stripped");
  assert.strictEqual(lockedLesson.lectureNotesUrl, "", "Locked lesson notes URL must be stripped");
  assert.strictEqual(lockedLesson.lectureNotesTitle, "", "Locked lesson notes title must be stripped");
  assert.deepStrictEqual(lockedLesson.attachments, [], "Locked lesson attachments must be stripped");

  // Module 2 Lesson 2 freePreview -> accessible
  const freePreviewLesson = publicCourse.sections[1].lessons[1];
  assert.strictEqual(freePreviewLesson.freePreview, true);
  assert.strictEqual(freePreviewLesson.notesLocked, false);
  assert.strictEqual(freePreviewLesson.notes, "Sample genetics notes visible to preview visitors.");
  assert.strictEqual(freePreviewLesson.lectureNotesUrl, "https://example.org/genetics-preview.pdf");

  // 3. Admin getCourseById: full access including locked lesson notes
  const adminCall = createMockReqRes({
    params: { id: createdCourse._id },
    user: { id: "admin-1", role: "admin" },
  });
  await courseController.getCourseById(adminCall.req, adminCall.res);
  assert.strictEqual(adminCall.res.statusCode, 200);
  assert.strictEqual(
    adminCall.res.data.sections[1].lessons[0].lectureNotesUrl,
    "https://docs.google.com/document/d/SECRET_DOC_ID/edit"
  );

  // 4. Enrolled student getCourseContent: full access to all lecture notes
  const contentCall = createMockReqRes({
    params: { id: createdCourse._id },
    user: { id: "student-1", role: "student" },
  });
  await courseController.getCourseContent(contentCall.req, contentCall.res);
  assert.strictEqual(contentCall.res.statusCode, 200);
  const fullLocked = contentCall.res.data.course.sections[1].lessons[0];
  assert.strictEqual(fullLocked.notes, "Dominant and recessive alleles segregate during gamete formation.");
  assert.strictEqual(fullLocked.lectureNotesUrl, "https://docs.google.com/document/d/SECRET_DOC_ID/edit");
  assert.strictEqual(fullLocked.attachments.length, 1);

  // 5. updateCourse persists reading-only lesson updates cleanly
  const updatePayload = {
    ...createPayload,
    sections: [
      ...createPayload.sections,
      {
        title: "Module 3: Ecology",
        lessons: [
          {
            title: "Food Webs Reading",
            mediaType: "notes",
            duration: "6 min read",
            lectureNotesUrl: "data:text/html,<script>alert(1)</script>",
            notes: "Energy decreases by ~90% per trophic level.",
          },
        ],
      },
    ],
  };
  const updateCall = createMockReqRes({
    params: { id: createdCourse._id },
    body: updatePayload,
    user: { id: "admin-1", role: "admin" },
  });
  await courseController.updateCourse(updateCall.req, updateCall.res);
  assert.strictEqual(updateCall.res.statusCode, 200);
  const m3l1 = updateCall.res.data.course.sections[2].lessons[0];
  assert.strictEqual(m3l1.mediaType, "notes");
  assert.strictEqual(m3l1.lectureNotesUrl, "", "data: URI must be rejected by sanitizeExternalUrl");
  assert.strictEqual(m3l1.notes, "Energy decreases by ~90% per trophic level.");

  console.log("PASS: course_lecture_notes.test.js (all assertions passed)");
}

(async () => {
  try {
    await runTests();
  } finally {
    restoreCoursesCollection();
  }
})();
