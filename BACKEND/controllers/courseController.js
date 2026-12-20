const mongoose = require("mongoose");
const { getModel } = require("../config/adapter");
const connectDB = require("../config/db");
const {
  classifyLessonOfflineSupport,
  createStreamToken,
} = require("../services/offlineVideoService");
require("../models/Quiz");

const getCourse = () => getModel("Course");
const sanitizeOptionalObjectId = (val) => {
  if (!val) return undefined;
  const str = String(val).trim();
  if (!str) return undefined;
  if (mongoose.connection.readyState > 0 && !mongoose.Types.ObjectId.isValid(str)) {
    return undefined;
  }
  return str;
};

const toNumber = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isNaN(number) ? fallback : number;
};

const sanitizeExternalUrl = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^(https?:\/\/|\/uploads\/)/i.test(raw)) return raw;
  return "";
};

const normalizeLessonAttachments = (attachments) =>
  Array.isArray(attachments)
    ? attachments
        .map((attachment) => ({
          title: String(attachment?.title || "").trim(),
          url: sanitizeExternalUrl(attachment?.url || attachment?.fileUrl || ""),
        }))
        .filter((item) => item.url || item.title)
    : [];

const normalizeLesson = (lesson) => {
  if (!lesson) return null;

  // Safely interpret mediaType if missing
  let mediaType = lesson.mediaType;
  if (!mediaType) {
    const url = lesson.videoUrl || lesson.url || lesson.src || "";
    const isImg = /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(url);
    const hasNotesOnly =
      !url &&
      !lesson.imageUrl &&
      Boolean(
        String(lesson.notes || "").trim() ||
          String(lesson.lectureNotesUrl || "").trim() ||
          (Array.isArray(lesson.attachments) && lesson.attachments.length > 0),
      );
    mediaType = hasNotesOnly ? "notes" : isImg ? "image" : "video";
  }

  const attachments = normalizeLessonAttachments(lesson.attachments);
  const lectureNotesUrl = sanitizeExternalUrl(lesson.lectureNotesUrl || "");
  const notes = String(lesson.notes || "");
  const hasLectureNotes = Boolean(
    notes.trim() || lectureNotesUrl || attachments.some((a) => Boolean(a.url)),
  );

  const support = classifyLessonOfflineSupport(lesson);

  return {
    _id: lesson._id,
    title: lesson.title || "Untitled Lesson",
    videoUrl: lesson.videoUrl || lesson.url || lesson.src || "",
    imageUrl:
      lesson.imageUrl ||
      (mediaType === "image" ? lesson.videoUrl || lesson.url || lesson.src : "") ||
      "",
    mediaType,
    sourceType:
      mediaType === "notes"
        ? "None"
        : lesson.sourceType || "External",
    thumbnail: lesson.thumbnail || "",
    description: lesson.description || "",
    notes,
    lectureNotesUrl,
    lectureNotesTitle: String(lesson.lectureNotesTitle || "").trim(),
    attachments,
    hasLectureNotes,
    hostedVideo: support.hostedVideo,
    offlineSupported: support.offlineSupported,
    offlineReason: support.offlineReason,
    duration: lesson.duration || (mediaType === "notes" ? "Reading" : "00:00"),
    freePreview: Boolean(lesson.freePreview),
    isPublished: lesson.isPublished !== false,
    order: lesson.order || 0,
  };
};

const normalizeSection = (section) => {
  if (!section) return null;
  const lessons = Array.isArray(section.lessons)
    ? section.lessons.map(normalizeLesson)
    : Array.isArray(section.videos)
      ? section.videos.map(normalizeLesson)
      : [];

  const resources = Array.isArray(section.resources)
    ? section.resources.map((resource) => ({ title: resource.title || "", url: resource.url || "" }))
    : [];

  const qa = Array.isArray(section.qa)
    ? section.qa.map((item) => ({ question: item.question || "", answer: item.answer || "" }))
    : [];

  const announcements = Array.isArray(section.announcements)
    ? section.announcements.map((item) => ({ title: item.title || "", message: item.message || "", date: item.date }))
    : [];

  const quizzes = Array.isArray(section.quizzes)
    ? section.quizzes.map((quiz) => ({
        quizId: quiz.quizId?._id || quiz.quizId,
        quizType: quiz.quizType || "quiz",
        duration: quiz.duration || 30,
        totalMarks: quiz.totalMarks || 20,
        passingScore: quiz.passingScore || 50,
        isActive: quiz.isActive !== false,
        quizData: quiz.quizId ? {
          _id: quiz.quizId._id,
          title: quiz.quizId.title,
          description: quiz.quizId.description,
          duration: quiz.quizId.duration,
          totalMarks: quiz.quizId.totalMarks,
          passingScore: quiz.quizId.passingScore,
          status: quiz.quizId.status,
          questionsCount: quiz.quizId.questions?.length || 0
        } : null
      }))
    : [];

  return {
    _id: section._id,
    title: section.title || "Section",
    description: section.description || "",
    objectives: Array.isArray(section.objectives) ? section.objectives : [],
    order: section.order || 0,
    lessons,
    videos: lessons,
    resources,
    qa,
    announcements,
    quizzes: Array.isArray(quizzes) ? quizzes : [],
  };
};

const normalizeCourse = (course) => {
  const data = course.toObject ? course.toObject() : course;
  const students = Array.isArray(data.students) ? data.students : [];
  const sections = Array.isArray(data.sections) ? data.sections : [];

  const totalLessons = sections.reduce((sum, section) => {
    const lessons = Array.isArray(section.lessons)
      ? section.lessons
      : Array.isArray(section.videos)
        ? section.videos
        : [];
    return sum + lessons.length;
  }, 0);

  return {
    _id: data._id,
    title: data.title,
    description: data.description,
    thumbnail: data.thumbnail || "",
    subject: data.subject || "General Subjects",
    status: data.status || "draft",
    totalDuration: data.totalDuration || data.duration || "0h 0m",
    category: data.category || "IT",
    rating: data.rating ?? 4.7,
    price: toNumber(data.price, 0),
    discountPrice: toNumber(data.discountPrice, 0),
    isFree: Boolean(data.isFree),
    enrollmentFee: toNumber(data.enrollmentFee, 0),
    currency: data.currency || "D",
    level: data.level || "Beginner",
    shortTitle: data.shortTitle || "",
    fullDescription: data.fullDescription || "",
    academicClass: data.academicClass || "",
    language: data.language || "English",
    banner: data.banner || "",
    prerequisites: Array.isArray(data.prerequisites) ? data.prerequisites : [],
    learningObjectives: Array.isArray(data.learningObjectives) ? data.learningObjectives : [],
    targetStudents: Array.isArray(data.targetStudents) ? data.targetStudents : [],
    requirements: Array.isArray(data.requirements) ? data.requirements : [],
    instructor: {
      name: data.instructor?.name || "Instructor",
      avatar: data.instructor?.avatar || data.instructor?.photo || "",
      userId: data.instructor?.userId,
      bio: data.instructor?.bio || "",
    },
    sections: sections.map(normalizeSection),
    students,
    certificateEnabled: Boolean(data.certificateEnabled),
    certificateConfig: data.certificateConfig || {
      title: "",
      description: "",
      minCompletion: 80,
      minScore: 50,
      template: "standard",
    },
    enrollment: students.length,
    lectures: totalLessons,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
};

const normalizeLessonInput = (lesson, index = 0) => {
  const rawType = String(lesson?.mediaType || "video").toLowerCase();
  const mediaType = ["image", "video", "notes"].includes(rawType) ? rawType : "video";

  return {
    title: lesson?.title || `Lesson ${index + 1}`,
    videoUrl: mediaType === "notes" ? "" : lesson?.videoUrl || lesson?.url || lesson?.src || "",
    imageUrl: mediaType === "notes" ? "" : lesson?.imageUrl || "",
    mediaType,
    sourceType: mediaType === "notes" ? "None" : lesson?.sourceType || "External",
    thumbnail: lesson?.thumbnail || "",
    description: lesson?.description || "",
    notes: String(lesson?.notes || ""),
    lectureNotesUrl: sanitizeExternalUrl(lesson?.lectureNotesUrl || ""),
    lectureNotesTitle: String(lesson?.lectureNotesTitle || "").trim(),
    attachments: normalizeLessonAttachments(lesson?.attachments),
    duration: lesson?.duration || (mediaType === "notes" ? "Reading" : "00:00"),
    freePreview: Boolean(lesson?.freePreview),
    isPublished: lesson?.isPublished !== false,
    order: lesson?.order ?? index + 1,
  };
};

const normalizeSectionInput = (section, index = 0) => ({
  title: section?.title || `Section ${index + 1}`,
  description: section?.description || "",
  objectives: Array.isArray(section?.objectives) ? section.objectives.map((o) => String(o)) : [],
  order: section?.order ?? index + 1,
  lessons: Array.isArray(section?.lessons)
    ? section.lessons.map((lesson, lessonIndex) => normalizeLessonInput(lesson, lessonIndex))
    : Array.isArray(section?.videos)
      ? section.videos.map((lesson, lessonIndex) => normalizeLessonInput(lesson, lessonIndex))
      : [],
  resources: Array.isArray(section?.resources)
    ? section.resources.map((resource) => ({ title: resource.title || "", url: resource.url || "" }))
    : [],
  qa: Array.isArray(section?.qa)
    ? section.qa.map((item) => ({ question: item.question || "", answer: item.answer || "" }))
    : [],
  announcements: Array.isArray(section?.announcements)
    ? section.announcements.map((item) => ({ title: item.title || "", message: item.message || "", date: item.date || new Date() }))
    : [],
  quizzes: Array.isArray(section?.quizzes)
    ? section.quizzes.map((q) => {
        const cleanQuizId = sanitizeOptionalObjectId(q?.quizId?._id || q?.quizId);
        const item = { ...q };
        if (cleanQuizId) item.quizId = cleanQuizId;
        else delete item.quizId;
        return item;
      })
    : [],
});

// Sanitize and validate objectives: trim, cast to string, limit count and length
const sanitizeObjectives = (arr = [], { maxCount = 8, maxLength = 200 } = {}) => {
  if (!Array.isArray(arr)) return [];
  const out = arr
    .map((o) => String(o || "").trim())
    .filter(Boolean)
    .map((s) => (s.length > maxLength ? s.slice(0, maxLength) : s));
  return out.slice(0, maxCount);
};

const normalizeCourseInput = (courseData = {}) => ({
  title: courseData.title || "Untitled Course",
  shortTitle: courseData.shortTitle || "",
  description: courseData.description || "",
  fullDescription: courseData.fullDescription || "",
  thumbnail: courseData.thumbnail || courseData.image || "",
  banner: courseData.banner || "",
  category: courseData.category || "IT",
  subject: courseData.subject || courseData.category || "General Subjects",
  status: courseData.status || "draft",
  price: toNumber(courseData.price, 0),
  discountPrice: toNumber(courseData.discountPrice, 0),
  isFree: Boolean(courseData.isFree),
  enrollmentFee: toNumber(courseData.enrollmentFee, 0),
  currency: courseData.currency || "D",
  level: courseData.level || "Beginner",
  academicClass: courseData.academicClass || "",
  language: courseData.language || "English",
  totalDuration: courseData.totalDuration || courseData.duration || "0h 0m",
  certificateEnabled: Boolean(courseData.certificateEnabled),
  certificateConfig: courseData.certificateConfig || {
    title: "",
    description: "",
    minCompletion: 80,
    minScore: 50,
    template: "standard",
  },
  prerequisites: Array.isArray(courseData.prerequisites) ? courseData.prerequisites : [],
  learningObjectives: Array.isArray(courseData.learningObjectives) ? courseData.learningObjectives : [],
  targetStudents: Array.isArray(courseData.targetStudents) ? courseData.targetStudents : [],
  requirements: Array.isArray(courseData.requirements) ? courseData.requirements : [],
  instructor: {
    name: courseData.instructor?.name || courseData.instructorName || "Instructor",
    avatar: courseData.instructor?.avatar || courseData.instructorAvatar || courseData.instructor?.photo || "",
    bio: courseData.instructor?.bio || courseData.instructorBio || "",
    ...(sanitizeOptionalObjectId(courseData.instructor?.userId)
      ? { userId: sanitizeOptionalObjectId(courseData.instructor?.userId) }
      : {}),
  },
  sections: Array.isArray(courseData.sections)
    ? courseData.sections.map((section, index) => normalizeSectionInput(section, index))
    : Array.isArray(courseData.videos)
      ? courseData.videos.map((section, index) => normalizeSectionInput(section, index))
      : [],
  students: Array.isArray(courseData.students) ? courseData.students : [],
  rating: typeof courseData.rating === "number" ? courseData.rating : undefined,
});

const findCourseBySectionId = async (sectionId) => {
  const course = await getCourse().findOne({ "sections._id": sectionId });
  if (!course) return null;
  const section = course.sections.id(sectionId);
  return { course, section };
};

const findCourseByLessonId = async (lessonId) => {
  const course = await getCourse().findOne({ "sections.lessons._id": lessonId });
  if (!course) return null;
  let section = null;
  let lesson = null;
  course.sections.some((s) => {
    const found = s.lessons.id(lessonId);
    if (found) {
      section = s;
      lesson = found;
      return true;
    }
    return false;
  });
  return { course, section, lesson };
};

exports.addSection = async (req, res) => {
  try {
    const { title, order, lessons = [] } = req.body;
    const course = await getCourse().findById(req.params.courseId);

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    const rawObjectives = req.body.objectives;
    console.log('DEBUG addSection received objectives:', rawObjectives);
    const section = {
      title: title || `Section ${course.sections.length + 1}`,
      order: order ?? course.sections.length + 1,
      lessons: lessons.map(normalizeLessonInput),
      objectives: sanitizeObjectives(rawObjectives),
    };

    course.sections.push(section);
    await course.save();

    res.status(201).json({ message: "Section added", section: course.sections.at(-1) });
  } catch (err) {
    console.error("Add section error:", err);
    res.status(500).json({ message: "Server error adding section" });
  }
};

exports.updateSection = async (req, res) => {
  try {
    const result = await findCourseBySectionId(req.params.id);
    if (!result) {
      return res.status(404).json({ message: "Section not found" });
    }

    const { course, section } = result;
    if (req.body.title !== undefined) section.title = req.body.title;
    if (req.body.order !== undefined) section.order = req.body.order;
    if (req.body.objectives !== undefined) {
      console.log('DEBUG updateSection incoming objectives:', req.body.objectives);
      const sanitized = sanitizeObjectives(req.body.objectives);
      console.log('DEBUG updateSection sanitized objectives:', sanitized);
      section.objectives = sanitized;
    }
    if (Array.isArray(req.body.lessons)) {
      section.lessons = req.body.lessons.map(normalizeLessonInput);
    }

    console.log('DEBUG updateSection before save, section.objectives:', section.objectives);
    await course.save();
    try {
      const fresh = await getCourse().findById(course._id).lean();
      const freshSection = Array.isArray(fresh.sections) ? fresh.sections.find((s) => String(s._id) === String(section._id)) : null;
      console.log('DEBUG updateSection after save, freshSection.objectives:', freshSection ? freshSection.objectives : 'not found');
    } catch (e) {
      console.error('DEBUG updateSection reload error:', e.message);
    }

    res.json({ message: "Section updated", section });
  } catch (err) {
    console.error("Update section error:", err);
    res.status(500).json({ message: "Server error updating section" });
  }
};

exports.deleteSection = async (req, res) => {
  try {
    const result = await findCourseBySectionId(req.params.id);
    if (!result) {
      return res.status(404).json({ message: "Section not found" });
    }

    const { course } = result;
    course.sections.id(req.params.id).remove();
    await course.save();

    res.json({ message: "Section deleted" });
  } catch (err) {
    console.error("Delete section error:", err);
    res.status(500).json({ message: "Server error deleting section" });
  }
};

exports.addLesson = async (req, res) => {
  try {
    const { sectionId } = req.params;
    const {
      title,
      videoUrl,
      imageUrl,
      mediaType,
      sourceType,
      thumbnail,
      description,
      notes,
      lectureNotesUrl,
      lectureNotesTitle,
      attachments,
      duration,
      freePreview,
      isPublished,
      order,
    } = req.body;

    const result = await findCourseBySectionId(sectionId);
    if (!result) {
      return res.status(404).json({ message: "Section not found" });
    }

    const { course, section } = result;
    const lesson = normalizeLessonInput(
      {
        title,
        videoUrl,
        imageUrl,
        mediaType,
        sourceType,
        thumbnail,
        description,
        notes,
        lectureNotesUrl,
        lectureNotesTitle,
        attachments,
        duration,
        freePreview,
        isPublished,
        order,
      },
      section.lessons.length,
    );
    section.lessons.push(lesson);
    await course.save();

    res.status(201).json({ message: "Lesson added", lesson: section.lessons.at(-1) });
  } catch (err) {
    console.error("Add lesson error:", err);
    res.status(500).json({ message: "Server error adding lesson" });
  }
};

exports.updateLesson = async (req, res) => {
  try {
    const result = await findCourseByLessonId(req.params.id);
    if (!result || !result.lesson) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    const { course, lesson } = result;
    if (req.body.title !== undefined) lesson.title = req.body.title;
    if (req.body.videoUrl !== undefined) lesson.videoUrl = req.body.videoUrl;
    if (req.body.imageUrl !== undefined) lesson.imageUrl = req.body.imageUrl;
    if (req.body.mediaType !== undefined) lesson.mediaType = req.body.mediaType;
    if (req.body.sourceType !== undefined) lesson.sourceType = req.body.sourceType;
    if (req.body.thumbnail !== undefined) lesson.thumbnail = req.body.thumbnail;
    if (req.body.description !== undefined) lesson.description = req.body.description;
    if (req.body.notes !== undefined) lesson.notes = String(req.body.notes || "");
    if (req.body.lectureNotesUrl !== undefined) lesson.lectureNotesUrl = sanitizeExternalUrl(req.body.lectureNotesUrl);
    if (req.body.lectureNotesTitle !== undefined) lesson.lectureNotesTitle = String(req.body.lectureNotesTitle || "").trim();
    if (Array.isArray(req.body.attachments)) lesson.attachments = normalizeLessonAttachments(req.body.attachments);
    if (req.body.duration !== undefined) lesson.duration = req.body.duration;
    if (req.body.freePreview !== undefined) lesson.freePreview = Boolean(req.body.freePreview);
    if (req.body.isPublished !== undefined) lesson.isPublished = Boolean(req.body.isPublished);
    if (req.body.order !== undefined) lesson.order = req.body.order;

    await course.save();
    res.json({ message: "Lesson updated", lesson });
  } catch (err) {
    console.error("Update lesson error:", err);
    res.status(500).json({ message: "Server error updating lesson" });
  }
};

exports.deleteLesson = async (req, res) => {
  try {
    const result = await findCourseByLessonId(req.params.id);
    if (!result || !result.lesson) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    const { course, section } = result;
    section.lessons.id(req.params.id).remove();
    await course.save();

    res.json({ message: "Lesson deleted" });
  } catch (err) {
    console.error("Delete lesson error:", err);
    res.status(500).json({ message: "Server error deleting lesson" });
  }
};

/* =========================
   CREATE COURSE (ADMIN)
========================= */
exports.createCourse = async (req, res) => {
  try {
    let courseData = req.body;
    if (typeof req.body.courseData === "string") {
      courseData = JSON.parse(req.body.courseData);
    }

    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    const baseUrl = `${req.protocol}://${req.get("host")}`;

    if (uploadedFiles.length > 0) {
      uploadedFiles.forEach((file) => {
        if (file.fieldname === "thumbnail") {
          courseData.thumbnail = `${baseUrl}/uploads/resources/${file.filename}`;
        } else if (file.fieldname === "banner") {
          courseData.banner = `${baseUrl}/uploads/resources/${file.filename}`;
        } else if (file.fieldname.startsWith("resourceFile-")) {
          const [, sectionIndex, resourceIndex] = file.fieldname.split("-");
          const section = courseData.sections?.[Number(sectionIndex)];
          if (section && Array.isArray(section.resources)) {
            const resource = section.resources[Number(resourceIndex)];
            if (resource) {
              resource.url = `${baseUrl}/uploads/resources/${file.filename}`;
              if (!resource.title) resource.title = file.originalname;
            }
          }
        } else if (file.fieldname.startsWith("lessonImage-")) {
          const [, sectionIndex, lessonIndex] = file.fieldname.split("-");
          const section = courseData.sections?.[Number(sectionIndex)];
          if (section && Array.isArray(section.lessons)) {
            const lesson = section.lessons[Number(lessonIndex)];
            if (lesson) {
              lesson.imageUrl = `${baseUrl}/uploads/resources/${file.filename}`;
              lesson.mediaType = "image";
            }
          }
        } else if (file.fieldname.startsWith("lessonVideo-")) {
          const [, sectionIndex, lessonIndex] = file.fieldname.split("-");
          const section = courseData.sections?.[Number(sectionIndex)];
          if (section && Array.isArray(section.lessons)) {
            const lesson = section.lessons[Number(lessonIndex)];
            if (lesson) {
              lesson.videoUrl = `${baseUrl}/uploads/resources/${file.filename}`;
              lesson.mediaType = "video";
              lesson.sourceType = "MP4";
            }
          }
        }
      });
    }

    const normalizedCourse = normalizeCourseInput(courseData);
    if (!normalizedCourse.title || !normalizedCourse.description || !normalizedCourse.sections.length) {
      return res.status(400).json({
        message: "Title, description, and at least one section with lessons are required",
      });
    }

    const instructor = {
      name: courseData.instructor?.name || "Instructor",
      avatar: courseData.instructor?.avatar || courseData.instructor?.photo || "",
      userId: courseData.instructor?.userId || req.user.id,
      bio: courseData.instructor?.bio || "",
    };

    const course = await getCourse().create({
      ...normalizedCourse,
      instructor,
    });

    res.status(201).json({
      message: "Course created successfully",
      course: sanitizeAuthorizedCourseMedia(normalizeCourse(course), req.user),
    });
  } catch (err) {
    console.error("Create course error:", err);
    res.status(500).json({ message: "Server error creating course", error: err.message });
  }
};

const isPrivilegedCourseUser = (course, reqUser) => {
  if (!reqUser) return false;
  const userId = String(reqUser.id || reqUser._id || "");
  const userRole = String(reqUser.roleString || reqUser.role || "").toLowerCase();
  if (userRole === "admin" || userRole === "super-admin") return true;
  if (
    userRole === "lecturer" &&
    userId &&
    course?.instructor?.userId &&
    String(course.instructor.userId) === userId
  ) {
    return true;
  }
  return false;
};

const attachSignedPlaybackIfHosted = (lesson, courseId, userId = null, isPreview = false) => {
  if (!lesson || !lesson.hostedVideo) return lesson;
  const lessonId = String(lesson._id || lesson.id || "");
  if (!lessonId) return lesson;
  const token = createStreamToken({ courseId, lessonId, userId, isPreview });
  return {
    ...lesson,
    // Never expose permanent /uploads/resources/*.mp4 URLs to clients.
    videoUrl: "",
    url: "",
    src: "",
    playbackUrl: `/api/offline/stream/${encodeURIComponent(courseId)}/${encodeURIComponent(lessonId)}?st=${encodeURIComponent(token)}`,
    hasHostedVideo: true,
  };
};

const sanitizeAuthorizedCourseMedia = (courseObj, reqUser = null) => {
  const courseId = String(courseObj._id || courseObj.id || "");
  const userId = reqUser?.id || reqUser?._id || null;
  courseObj.sections = (courseObj.sections || []).map((section) => {
    const lessons = (section.lessons || []).map((lesson) =>
      attachSignedPlaybackIfHosted(lesson, courseId, userId, false)
    );
    return {
      ...section,
      lessons,
      videos: lessons,
    };
  });
  return courseObj;
};

const redactCourseForPublic = (course, reqUser) => {
  const publicCourse = normalizeCourse(course);
  const courseId = String(publicCourse._id || publicCourse.id || "");
  const userId = reqUser?.id || reqUser?._id || null;
  const isFreeCourse =
    publicCourse.isFree === true ||
    !publicCourse.price ||
    Number(publicCourse.price) <= 0;

  if (isFreeCourse || isPrivilegedCourseUser(course, reqUser)) {
    return sanitizeAuthorizedCourseMedia(publicCourse, reqUser);
  }

  publicCourse.sections = (course.sections || []).map((origSection) => {
    const normSection = normalizeSection(origSection);
    let hasPreviewLesson = false;

    normSection.lessons = (normSection.lessons || []).map((lesson, lIdx) => {
      const origLesson =
        origSection.lessons?.[lIdx] ||
        (Array.isArray(origSection.videos) ? origSection.videos[lIdx] : null);
      // Only explicitly approved freePreview lessons are publicly accessible (no sIdx === 0 bypass).
      const isPreview = origLesson?.freePreview === true;
      if (isPreview) hasPreviewLesson = true;

      if (!isPreview) {
        const lessonHasNotes = Boolean(
          lesson.hasLectureNotes ||
            String(lesson.notes || "").trim() ||
            String(lesson.lectureNotesUrl || "").trim() ||
            (Array.isArray(lesson.attachments) && lesson.attachments.length > 0),
        );
        return {
          ...lesson,
          videoUrl: "",
          imageUrl: "",
          url: "",
          src: "",
          playbackUrl: "",
          hasHostedVideo: Boolean(lesson.hostedVideo),
          notes: "",
          lectureNotesUrl: "",
          lectureNotesTitle: "",
          attachments: [],
          hasLectureNotes: lessonHasNotes,
          notesLocked: lessonHasNotes,
          offlineSupported: false,
          offlineReason: "Enroll to unlock this lecture.",
        };
      }

      const previewLesson = {
        ...lesson,
        notesLocked: false,
        url: lesson.videoUrl || lesson.url || "",
      };
      return attachSignedPlaybackIfHosted(previewLesson, courseId, userId, !userId);
    });

    if (!hasPreviewLesson) {
      normSection.resources = [];
      normSection.quizzes = [];
      delete normSection.quizId;
    }
    normSection.videos = normSection.lessons;
    return normSection;
  });

  return publicCourse;
};

/* =========================
   GET ALL COURSES
========================= */
exports.getAllCourses = async (req, res) => {
  try {
    const courses = await getCourse().find().populate({
      path: 'sections.quizzes.quizId',
      model: 'Quiz'
    });

    res.json({
      message: "Courses fetched successfully",
      courses: courses.map((course) => redactCourseForPublic(course, req.user)),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error fetching courses" });
  }
};

/* =========================
   GET SINGLE COURSE
========================= */
exports.getCourseById = async (req, res) => {
  try {
    const course = await getCourse().findById(req.params.id).populate({
      path: 'sections.quizzes.quizId',
      model: 'Quiz'
    });

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    res.json(redactCourseForPublic(course, req.user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

// Return full course content for protected routes
exports.getCourseContent = async (req, res) => {
  try {
    const Course = getCourse();
    let query = Course.findById(req.params.id);
    
    // Safely attempt to populate if method exists (mongoose only, not mock models)
    if (typeof query.populate === 'function') {
      try {
        query = query.populate({
          path: 'sections.quizzes.quizId',
          model: 'Quiz'
        });
      } catch (popErr) {
        // Silently continue if populate fails; it's optional for mock models
        console.warn('Populate failed (expected for mock models):', popErr.message);
      }
    }
    
    const course = await query;
    if (!course) return res.status(404).json({ message: 'Course not found' });

    console.log(`[CONTENT-FETCH] Returning full content for course: ${req.params.id}`);
    const normalized = sanitizeAuthorizedCourseMedia(normalizeCourse(course), req.user);
    
    // Debug: check if first lesson has a video URL or signed hosted stream URL
    if (normalized.sections?.[0]?.lessons?.[0]) {
      const firstLesson = normalized.sections[0].lessons[0];
      console.log(
        `[CONTENT-FETCH] Section 0 Lesson 0 video: ${
          firstLesson.playbackUrl || firstLesson.videoUrl ? "PRESENT" : "MISSING"
        }`
      );
    }

    res.json({ message: 'Course content', course: normalized });
  } catch (err) {
    console.error('getCourseContent error:', err);
    res.status(500).json({ message: 'Server error loading course content' });
  }
};

/* =========================
   UPDATE COURSE (ADMIN)
========================= */
exports.updateCourse = async (req, res) => {
  try {
    let courseData = req.body;
    if (typeof req.body.courseData === "string") {
      courseData = JSON.parse(req.body.courseData);
    }

    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    const baseUrl = `${req.protocol}://${req.get("host")}`;

    if (uploadedFiles.length > 0) {
      uploadedFiles.forEach((file) => {
        if (file.fieldname === "thumbnail") {
          courseData.thumbnail = `${baseUrl}/uploads/resources/${file.filename}`;
        } else if (file.fieldname === "banner") {
          courseData.banner = `${baseUrl}/uploads/resources/${file.filename}`;
        } else if (file.fieldname.startsWith("resourceFile-")) {
          const [, sectionIndex, resourceIndex] = file.fieldname.split("-");
          const section = courseData.sections?.[Number(sectionIndex)];
          if (section && Array.isArray(section.resources)) {
            const resource = section.resources[Number(resourceIndex)];
            if (resource) {
              resource.url = `${baseUrl}/uploads/resources/${file.filename}`;
              if (!resource.title) resource.title = file.originalname;
            }
          }
        } else if (file.fieldname.startsWith("lessonImage-")) {
          const [, sectionIndex, lessonIndex] = file.fieldname.split("-");
          const section = courseData.sections?.[Number(sectionIndex)];
          if (section && Array.isArray(section.lessons)) {
            const lesson = section.lessons[Number(lessonIndex)];
            if (lesson) {
              lesson.imageUrl = `${baseUrl}/uploads/resources/${file.filename}`;
              lesson.mediaType = "image";
            }
          }
        } else if (file.fieldname.startsWith("lessonVideo-")) {
          const [, sectionIndex, lessonIndex] = file.fieldname.split("-");
          const section = courseData.sections?.[Number(sectionIndex)];
          if (section && Array.isArray(section.lessons)) {
            const lesson = section.lessons[Number(lessonIndex)];
            if (lesson) {
              lesson.videoUrl = `${baseUrl}/uploads/resources/${file.filename}`;
              lesson.mediaType = "video";
              lesson.sourceType = "MP4";
            }
          }
        }
      });
    }

    // Preserve existing private hosted videoUrl when admin updates metadata without re-uploading.
    const existingCourse = await getCourse().findById(req.params.id);
    if (!existingCourse) {
      return res.status(404).json({ message: "Course not found" });
    }
    const existingObj = existingCourse.toObject ? existingCourse.toObject() : existingCourse;
    const existingLessonsById = new Map();
    (existingObj.sections || []).forEach((s) => {
      (s.lessons || s.videos || []).forEach((l) => {
        if (l && l._id) existingLessonsById.set(String(l._id), l);
      });
    });

    const updatedData = normalizeCourseInput(courseData);
    updatedData.sections = (updatedData.sections || []).map((section, sIdx) => {
      const origSection = existingObj.sections?.[sIdx];
      const origLessons = origSection?.lessons || origSection?.videos || [];
      const incomingLessons = courseData.sections?.[sIdx]?.lessons || courseData.sections?.[sIdx]?.videos || [];
      return {
        ...section,
        lessons: (section.lessons || []).map((lesson, lIdx) => {
          const incomingRaw = incomingLessons[lIdx] || {};
          const prev =
            (incomingRaw._id && existingLessonsById.get(String(incomingRaw._id))) ||
            origLessons[lIdx];
          if (
            lesson.mediaType === "video" &&
            !lesson.videoUrl &&
            prev?.videoUrl &&
            classifyLessonOfflineSupport(prev).hostedVideo
          ) {
            return {
              ...lesson,
              videoUrl: prev.videoUrl,
              sourceType: prev.sourceType || "MP4",
            };
          }
          return lesson;
        }),
      };
    });

    const updated = await getCourse().findByIdAndUpdate(req.params.id, updatedData, {
      new: true,
      runValidators: true,
    });

    if (!updated) {
      return res.status(404).json({ message: "Course not found" });
    }

    res.json({
      message: "Course updated successfully",
      course: sanitizeAuthorizedCourseMedia(normalizeCourse(updated), req.user),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error updating course" });
  }
};

/* =========================
   DELETE COURSE (ADMIN)
========================= */
exports.deleteCourse = async (req, res) => {
  try {
    const courseId = req.params.id;
    const Course = getCourse();
    const Enrollment = getModel("Enrollment");
    const Payment = getModel("Payment");
    const AssessmentAttempt = getModel("AssessmentAttempt");
    const User = getModel("User");

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    const localCourseId = String(courseId);
    const isObjectId = /^[a-f\d]{24}$/i.test(localCourseId);
    const isMongoMode = connectDB.getSelectedMode() === "mongo" || connectDB.isMongoConnected();
    const canQueryCourseReference = isObjectId || !isMongoMode;
    const paymentQuery = isMongoMode
      ? {
          productType: "course",
          $or: [
            { "metadata.localProductId": localCourseId },
            ...(isObjectId ? [{ productId: localCourseId }] : []),
          ],
        }
      : { productType: "course" };
    const coursePayments = await Payment.find(paymentQuery).lean();
    const linkedPayments = coursePayments.filter((payment) =>
      String(payment.productId || "") === localCourseId ||
      String(payment.metadata?.localProductId || "") === localCourseId
    );
    const enrollmentConditions = [{ localCourseId }];
    const courseReferences = new Set([localCourseId]);
    linkedPayments.forEach((payment) => {
      if (payment.productId) {
        const productId = String(payment.productId);
        courseReferences.add(productId);
        enrollmentConditions.push({ course: productId });
      }
      if (payment._id) enrollmentConditions.push({ paymentId: payment._id });
      if (payment.paymentId) enrollmentConditions.push({ paymentReference: payment.paymentId });
    });
    if (canQueryCourseReference) {
      enrollmentConditions.push({ course: localCourseId });
    }
    const attemptReferences = [...courseReferences].filter((id) =>
      !isMongoMode || /^[a-f\d]{24}$/i.test(id)
    );

    const [enrollmentResult, attemptResults] = await Promise.all([
      Enrollment.deleteMany({ $or: enrollmentConditions }),
      Promise.all(attemptReferences.map((id) =>
        AssessmentAttempt.deleteMany({ courseId: id })
      )),
    ]);

    if (!isMongoMode) {
      const users = await User.find({});
      await Promise.all(users
        .filter((user) =>
          user.enrolledCourses?.some((id) => courseReferences.has(String(id)))
        )
        .map((user) => User.findByIdAndUpdate(user._id, {
          enrolledCourses: user.enrolledCourses.filter((id) => !courseReferences.has(String(id))),
        })));
    } else {
      const mongoCourseReferences = [...courseReferences].filter((id) => /^[a-f\d]{24}$/i.test(id));
      await Promise.all(mongoCourseReferences.map((id) =>
        User.updateMany({ enrolledCourses: id }, { $pull: { enrolledCourses: id } })
      ));
    }

    const deletedCourse = await Course.findByIdAndDelete(courseId);
    if (!deletedCourse) {
      return res.status(404).json({ message: "Course could not be deleted" });
    }

    res.json({
      message: "Course and student enrollment/progress records deleted. Payment records were retained.",
      id: courseId,
      operation: "deleted",
      deletedEnrollments: enrollmentResult.deletedCount || 0,
      deletedAttempts: attemptResults.reduce((total, result) => total + (result.deletedCount || 0), 0),
    });
  } catch (err) {
    console.error("[ADMIN-DELETE] Course deletion failed:", err);
    res.status(500).json({
      message: "Server error during course deletion",
      details: err.message,
    });
  }
};

/* =========================
   GET ENROLLED STUDENTS
========================= */
exports.getEnrolledStudents = async (req, res) => {
  try {
    const courseId = req.params.id;
    console.log(`[ADMIN-STUDENTS] Fetching for course: ${courseId}`);
    
    const Course = getCourse();
    const User = getModel("User");
    const Enrollment = getModel("Enrollment");

    const course = await Course.findById(courseId);
    if (!course) {
      console.warn(`[ADMIN-STUDENTS] Course not found: ${courseId}`);
      return res.status(404).json({ message: "Course not found" });
    }

    // 1. Get students from course.students array (Mongoose/Legacy)
    let studentIdsFromCourse = Array.isArray(course.students) ? course.students : [];
    
    // 2. Also check Enrollments table for this course (Modern ESNEX)
    // We want to find all enrollments, even if they are for free courses
    const enrollments = await Enrollment.find({ course: courseId });
    const studentIdsFromEnrollments = Array.isArray(enrollments) ? enrollments.map(e => e.student) : [];
    
    console.log(`[ADMIN-STUDENTS] Course Array Count: ${studentIdsFromCourse.length}, Enrollment Count: ${studentIdsFromEnrollments.length}`);
    
    // Combine and unique
    const allStudentIds = [...new Set([
        ...studentIdsFromCourse.map(s => String(s)), 
        ...studentIdsFromEnrollments.map(s => String(s))
    ])].filter(id => id && id !== "undefined" && id !== "null" && id !== "");

    console.log(`[ADMIN-STUDENTS] Total unique IDs to look up: ${allStudentIds.length}`, allStudentIds);

    if (allStudentIds.length === 0) {
      return res.json({ 
        message: "No students enrolled", 
        students: [],
        courseId,
        count: 0
      });
    }

    // 3. Look up user profiles
    // Ensure we handle potential ObjectId vs String issues by using String casting if needed, 
    // but usually Mongoose handles it. For mock db, it handles String.
    const students = await User.find({ _id: { $in: allStudentIds } });
    console.log(`[ADMIN-STUDENTS] Profiles found: ${students.length}`);

    // 4. Merge enrollment data (progress)
    const studentsWithData = students.map(student => {
        const studentObj = student.toObject ? student.toObject() : student;
        const studentIdStr = String(studentObj._id || studentObj.id);
        
        // Find matching enrollment for detailed stats
        const enrollment = Array.isArray(enrollments) 
            ? enrollments.find(e => String(e.student) === studentIdStr)
            : null;
            
        return {
            _id: studentIdStr,
            name: studentObj.name || studentObj.username || "Unknown Student",
            email: studentObj.email || "N/A",
            phone: studentObj.phone || "",
            status: studentObj.status || "active",
            progress: enrollment?.progress?.percentage || 0,
            enrolledAt: enrollment?.createdAt || course.createdAt,
            paymentStatus: enrollment?.paymentStatus || (course.isFree ? 'paid' : 'pending'),
            lastActivity: enrollment?.updatedAt || enrollment?.createdAt || null,
            accessType: enrollment?.accessType || 'full'
        };
    });

    res.json({
      message: "Enrolled students fetched successfully",
      students: studentsWithData,
      count: studentsWithData.length
    });
  } catch (err) {
    console.error("[ADMIN-STUDENTS] FATAL ERROR:", err);
    res.status(500).json({ message: "Server error fetching enrolled students", details: err.message });
  }
};

/* =========================
   ENROLL STUDENT
========================= */
exports.enrollCourse = async (req, res) => {
  try {
    const course = await getCourse().findById(req.params.id);

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (!course.students) course.students = [];
    const alreadyEnrolled = course.students.includes(req.user.id);

    if (!alreadyEnrolled) {
      course.students.push(req.user.id);
      await getCourse().findByIdAndUpdate(req.params.id, { students: course.students });
    }

    res.json({
      message: "Enrolled successfully",
      course: normalizeCourse(course),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error enrolling course" });
  }
};
/* =========================
   DUPLICATE COURSE (ADMIN)
 ========================= */
exports.duplicateCourse = async (req, res) => {
  try {
    const course = await getCourse().findById(req.params.id);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    const courseObj = course.toObject();
    delete courseObj._id;
    delete courseObj.createdAt;
    delete courseObj.updatedAt;
    delete courseObj.students; // DO NOT copy students
    
    // Clean IDs from sections and lessons to avoid duplication issues
    if (Array.isArray(courseObj.sections)) {
      courseObj.sections = courseObj.sections.map(section => {
        const newSection = { ...section };
        delete newSection._id;
        if (Array.isArray(newSection.lessons)) {
          newSection.lessons = newSection.lessons.map(lesson => {
            const newLesson = { ...lesson };
            delete newLesson._id;
            return newLesson;
          });
        }
        return newSection;
      });
    }

    courseObj.title = `${courseObj.title} (Copy)`;
    courseObj.status = "draft"; // Always start as draft

    const duplicatedCourse = await getCourse().create(courseObj);

    res.status(201).json({
      message: "Course duplicated successfully",
      course: normalizeCourse(duplicatedCourse),
    });
  } catch (err) {
    console.error("Duplicate course error:", err);
    res.status(500).json({ message: "Server error duplicating course" });
  }
};
