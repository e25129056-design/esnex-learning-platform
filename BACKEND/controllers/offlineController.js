const fs = require("fs");
const crypto = require("crypto");
const path = require("path");
const { getModel } = require("../config/adapter");
const { verifyPaidCourseEnrollmentForUser, isCourseFree } = require("../middleware/accessMiddleware");
const {
  hashDeviceId,
  wrapKeyForStorage,
  unwrapKeyFromStorage,
  resolveHostedVideoPath,
  getMimeTypeForExt,
  classifyLessonOfflineSupport,
  createStreamToken,
  verifyStreamToken,
  createOfflineLicenseToken,
  computeLicenseExpiry,
  prepareLessonPackage,
  readAndReencryptSegment,
} = require("../services/offlineVideoService");

const getCourseModel = () => getModel("Course");
const getOfflineLicenseModel = () => getModel("OfflineLicense");

function findLessonInCourse(course, lessonId) {
  const targetId = String(lessonId || "").trim();
  const sections = Array.isArray(course?.sections) ? course.sections : [];
  for (let sIdx = 0; sIdx < sections.length; sIdx += 1) {
    const section = sections[sIdx];
    const lessons = Array.isArray(section?.lessons)
      ? section.lessons
      : Array.isArray(section?.videos)
        ? section.videos
        : [];
    for (let lIdx = 0; lIdx < lessons.length; lIdx += 1) {
      const lesson = lessons[lIdx];
      const currentId = String(lesson?._id || lesson?.id || `${sIdx}:${lIdx}`);
      if (currentId === targetId) {
        return { section, lesson, sectionIndex: sIdx, lessonIndex: lIdx };
      }
    }
  }
  return null;
}

function isPrivilegedUser(course, user) {
  if (!user) return false;
  const userId = String(user.id || user._id || "");
  const role = String(user.roleString || user.role || "").toLowerCase();
  if (role === "admin" || role === "super-admin") return true;
  if (
    role === "lecturer" &&
    userId &&
    course?.instructor?.userId &&
    String(course.instructor.userId) === userId
  ) {
    return true;
  }
  return false;
}

async function loadCourseById(courseId) {
  const Course = getCourseModel();
  let query = Course.findById(courseId);
  if (query && typeof query.lean === "function") {
    query = query.lean();
  }
  return query;
}

async function checkAccessForCourseAndUser(course, user) {
  if (!course) {
    return { allowed: false, status: 404, message: "Course not found" };
  }
  if (isPrivilegedUser(course, user)) {
    return { allowed: true, enrollment: null, privileged: true };
  }
  if (isCourseFree(course)) {
    return { allowed: true, enrollment: null, isFree: true };
  }
  const userId = user?.id || user?._id;
  if (!userId) {
    return { allowed: false, status: 401, message: "Authentication required" };
  }
  return verifyPaidCourseEnrollmentForUser({
    userId,
    courseId: course._id || course.id,
    course,
  });
}

function getEnrollmentExpiry(enrollment) {
  return enrollment?.accessExpiresAt || enrollment?.validUntil || null;
}

function toPlainLicenseSummary(doc) {
  return {
    licenseId: String(doc._id || doc.id),
    courseId: String(doc.courseId),
    lessonId: String(doc.lessonId),
    status: doc.status,
    packaging: doc.packaging,
    mimeType: doc.mimeType,
    segmentCount: Number(doc.segmentCount || 0),
    totalBytes: Number(doc.totalBytes || 0),
    issuedAt: doc.issuedAt,
    expiresAt: doc.expiresAt,
    lastVerifiedAt: doc.lastVerifiedAt,
    renewalCount: Number(doc.renewalCount || 0),
    revokedReason: doc.revokedReason || "",
    serverTime: new Date().toISOString(),
  };
}

/**
 * POST /api/offline/courses/:courseId/lessons/:lessonId/stream-token
 * Issues a short-lived signed online playback URL (no permanent public video URL).
 */
exports.issueStreamToken = async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;
    const course = await loadCourseById(courseId);
    if (!course) return res.status(404).json({ message: "Course not found" });

    const found = findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ message: "Lesson not found" });

    const { lesson } = found;
    const isExplicitPreview = lesson.freePreview === true;
    const access = isExplicitPreview
      ? { allowed: true, isPreview: true }
      : await checkAccessForCourseAndUser(course, req.user);

    if (!access.allowed) {
      return res.status(access.status || 403).json({
        message: access.message || "Enrollment required to stream this lecture.",
        requiresPayment: Boolean(access.requiresPayment),
      });
    }

    const support = classifyLessonOfflineSupport(lesson);
    if (!support.hostedVideo) {
      return res.status(400).json({
        message: support.offlineReason || "This lesson does not use hosted server video.",
      });
    }

    const token = createStreamToken({
      courseId,
      lessonId,
      userId: req.user?.id || req.user?._id || null,
      isPreview: isExplicitPreview && !req.user,
    });

    return res.json({
      playbackUrl: `/api/offline/stream/${encodeURIComponent(courseId)}/${encodeURIComponent(lessonId)}?st=${encodeURIComponent(token)}`,
      expiresInSeconds: 7200,
    });
  } catch (err) {
    console.error("issueStreamToken error:", err.message);
    return res.status(500).json({ message: "Unable to authorize video stream" });
  }
};

/**
 * GET /api/offline/stream/:courseId/:lessonId?st=<signedToken>
 * Authenticated / short-lived signed video stream supporting HTTP Range seeking.
 */
exports.streamHostedVideo = async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;
    const rawToken = String(req.query.st || "");
    if (!rawToken) {
      return res.status(401).json({ message: "Missing stream authorization token." });
    }

    let payload;
    try {
      payload = verifyStreamToken(rawToken);
    } catch {
      return res.status(401).json({ message: "Stream token is invalid or expired." });
    }

    if (
      String(payload.courseId) !== String(courseId) ||
      String(payload.lessonId) !== String(lessonId)
    ) {
      return res.status(403).json({ message: "Stream token does not match requested lecture." });
    }

    const course = await loadCourseById(courseId);
    if (!course) return res.status(404).json({ message: "Course not found" });

    const found = findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ message: "Lesson not found" });

    const { lesson } = found;
    if (!lesson.freePreview) {
      if (!payload.userId) {
        return res.status(403).json({ message: "Authentication required for paid lecture." });
      }
      const User = getModel("User");
      let userDoc = null;
      if (typeof User.findById === "function") {
        const uq = User.findById(payload.userId);
        userDoc = uq && typeof uq.lean === "function" ? await uq.lean() : await uq;
      }
      const access = await checkAccessForCourseAndUser(course, userDoc || { id: payload.userId });
      if (!access.allowed) {
        return res.status(access.status || 403).json({ message: access.message || "Access denied." });
      }
    }

    const filePath = resolveHostedVideoPath(lesson.videoUrl || lesson.url);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ message: "Hosted video file not found." });
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const mimeType = getMimeTypeForExt(path.extname(filePath));
    const range = req.headers.range;

    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Disposition", "inline");

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (!match) {
        res.setHeader("Content-Range", `bytes */${totalSize}`);
        return res.status(416).end();
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= totalSize) {
        res.setHeader("Content-Range", `bytes */${totalSize}`);
        return res.status(416).end();
      }
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
      res.setHeader("Content-Length", end - start + 1);
      res.setHeader("Content-Type", mimeType);
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }

    res.status(200);
    res.setHeader("Content-Length", totalSize);
    res.setHeader("Content-Type", mimeType);
    return fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error("streamHostedVideo error:", err.message);
    return res.status(500).json({ message: "Unable to stream lecture video" });
  }
};

/**
 * POST /api/offline/courses/:courseId/lessons/:lessonId/license
 * Issues a 7-day renewable offline playback authorization and per-license AES-256-GCM key.
 */
exports.issueOfflineLicense = async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;
    const userId = req.user?.id || req.user?._id;
    const deviceId = String(req.body?.deviceId || "").trim();
    if (!userId) return res.status(401).json({ message: "Authentication required." });
    if (!deviceId || deviceId.length < 8) {
      return res.status(400).json({ message: "Valid device identifier is required for offline playback." });
    }

    const course = await loadCourseById(courseId);
    if (!course) return res.status(404).json({ message: "Course not found." });

    const found = findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ message: "Lesson not found." });

    const { lesson } = found;
    const support = classifyLessonOfflineSupport(lesson);
    if (!support.offlineSupported) {
      return res.status(400).json({
        message: support.offlineReason || "This lecture cannot be saved offline.",
        offlineSupported: false,
      });
    }

    // Strict backend enrollment + verified payment check (matches paid course rules).
    const access = await checkAccessForCourseAndUser(course, req.user);
    if (!access.allowed) {
      return res.status(access.status || 403).json({
        message: access.message || "Verified course enrollment is required to save lectures offline.",
        requiresPayment: Boolean(access.requiresPayment),
        expired: Boolean(access.expired),
      });
    }

    const { manifest } = await prepareLessonPackage({
      courseId,
      lessonId,
      rawVideoUrl: lesson.videoUrl || lesson.url,
    });

    const OfflineLicense = getOfflineLicenseModel();
    const deviceIdHash = hashDeviceId(deviceId);
    const now = new Date();
    const expiresAt = computeLicenseExpiry(getEnrollmentExpiry(access.enrollment), now);

    if (expiresAt.getTime() <= now.getTime()) {
      return res.status(403).json({
        message: "Your course access has expired. Renew your enrollment to save lectures offline.",
        expired: true,
      });
    }

    const licenseKeyBuf = crypto.randomBytes(32);
    const wrappedKeyCiphertext = wrapKeyForStorage(licenseKeyBuf);

    let existing = await OfflineLicense.findOne({
      userId,
      courseId: String(courseId),
      lessonId: String(lessonId),
      deviceIdHash,
    });
    if (existing && typeof existing.exec === "function") {
      existing = await existing.exec();
    }

    const payloadToSave = {
      userId,
      courseId: String(courseId),
      lessonId: String(lessonId),
      deviceIdHash,
      status: "active",
      revokedReason: "",
      wrappedKeyCiphertext,
      packaging: manifest.packaging,
      mimeType: manifest.mimeType,
      segmentCount: manifest.segmentCount,
      totalBytes: manifest.totalBytes,
      issuedAt: now,
      expiresAt,
      lastVerifiedAt: now,
    };

    let license;
    if (existing && existing._id) {
      license = await OfflineLicense.findByIdAndUpdate(existing._id, payloadToSave, { new: true });
    } else {
      license = await OfflineLicense.create(payloadToSave);
    }

    const licenseToken = createOfflineLicenseToken({
      licenseId: license._id,
      userId,
      courseId,
      lessonId,
      deviceIdHash,
      issuedAt: now,
      expiresAt,
    });

    // Deliver the license-specific key ONLY over authenticated HTTPS/API response
    // so the browser can import it as a non-extractable WebCrypto key and discard raw bytes.
    const transportKeyBase64 = licenseKeyBuf.toString("base64");
    licenseKeyBuf.fill(0);

    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");

    return res.status(201).json({
      license: {
        ...toPlainLicenseSummary(license),
        licenseToken,
        codecs: manifest.codecs || "",
        segmentDurationSeconds: manifest.segmentDurationSeconds || 6,
      },
      // Sent once during authenticated provisioning; browser imports as non-extractable CryptoKey.
      contentKey: transportKeyBase64,
      protectionNote:
        "Segments are encrypted at rest in browser storage (AES-256-GCM). This is protected offline caching, not hardware DRM.",
    });
  } catch (err) {
    console.error("issueOfflineLicense error:", err.message);
    return res.status(err.statusCode || 500).json({
      message: err.message || "Unable to issue offline playback license.",
    });
  }
};

/**
 * GET /api/offline/licenses/:licenseId/segments/:segmentIndex
 * Streams a single AES-256-GCM encrypted segment wrapped under the caller's license key.
 */
exports.downloadEncryptedSegment = async (req, res) => {
  try {
    const { licenseId, segmentIndex } = req.params;
    const userId = req.user?.id || req.user?._id;
    const deviceId = String(req.headers["x-esnex-device-id"] || req.query.deviceId || "").trim();

    if (!userId) return res.status(401).json({ message: "Authentication required." });
    if (!deviceId) return res.status(400).json({ message: "Device identifier required." });

    const OfflineLicense = getOfflineLicenseModel();
    const license = await OfflineLicense.findById(licenseId);
    if (!license) return res.status(404).json({ message: "Offline license not found." });

    if (String(license.userId) !== String(userId)) {
      return res.status(403).json({ message: "You do not own this offline license." });
    }
    if (license.deviceIdHash !== hashDeviceId(deviceId)) {
      return res.status(403).json({ message: "Device mismatch for offline license." });
    }
    if (license.status !== "active") {
      return res.status(403).json({
        message: "Offline license is no longer active.",
        revoked: license.status === "revoked",
        expired: license.status === "expired",
        wipeLocal: true,
      });
    }
    if (new Date(license.expiresAt).getTime() <= Date.now()) {
      await OfflineLicense.findByIdAndUpdate(license._id, { status: "expired" });
      return res.status(403).json({
        message: "Offline license expired. Renew authorization to continue.",
        expired: true,
      });
    }

    const course = await loadCourseById(license.courseId);
    const access = await checkAccessForCourseAndUser(course, req.user);
    if (!access.allowed) {
      await OfflineLicense.findByIdAndUpdate(license._id, {
        status: "revoked",
        revokedReason: access.message || "Enrollment revoked or expired",
      });
      return res.status(403).json({
        message: access.message || "Course access is no longer active.",
        revoked: true,
        wipeLocal: true,
      });
    }

    const found = findLessonInCourse(course, license.lessonId);
    if (!found) return res.status(404).json({ message: "Lesson not found." });

    const { pkgDir, manifest } = await prepareLessonPackage({
      courseId: license.courseId,
      lessonId: license.lessonId,
      rawVideoUrl: found.lesson.videoUrl || found.lesson.url,
    });

    const licenseKeyBuf = unwrapKeyFromStorage(license.wrappedKeyCiphertext);
    try {
      const seg = readAndReencryptSegment({
        pkgDir,
        manifest,
        segmentIndex: Number(segmentIndex),
        licenseKeyBuf,
      });
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      res.setHeader("X-ESNEX-Segment-Kind", seg.kind);
      res.setHeader("X-ESNEX-Segment-Sha256", seg.sha256);
      res.setHeader("X-ESNEX-Plain-Bytes", String(seg.plainBytes));
      return res.status(200).send(seg.buffer);
    } finally {
      licenseKeyBuf.fill(0);
    }
  } catch (err) {
    console.error("downloadEncryptedSegment error:", err.message);
    return res.status(err.statusCode || 500).json({
      message: err.message || "Unable to fetch encrypted segment.",
    });
  }
};

/**
 * Shared renewal logic for single renewal and batch reconnect sync.
 */
async function evaluateAndRenewLicense({ license, user, deviceId }) {
  const OfflineLicense = getOfflineLicenseModel();
  if (!license) {
    return { status: "not_found", wipeLocal: true, message: "License not found." };
  }
  if (String(license.userId) !== String(user.id || user._id)) {
    return { status: "forbidden", wipeLocal: true, message: "License does not belong to this account." };
  }
  if (deviceId && license.deviceIdHash !== hashDeviceId(deviceId)) {
    return { status: "device_mismatch", wipeLocal: true, message: "License is bound to another device." };
  }
  if (license.status === "revoked") {
    return {
      status: "revoked",
      wipeLocal: true,
      licenseId: String(license._id),
      message: license.revokedReason || "Offline access has been revoked.",
    };
  }

  const course = await loadCourseById(license.courseId);
  if (!course) {
    await OfflineLicense.findByIdAndUpdate(license._id, {
      status: "revoked",
      revokedReason: "Course no longer available",
    });
    return {
      status: "revoked",
      wipeLocal: true,
      licenseId: String(license._id),
      message: "Course is no longer available.",
    };
  }

  const access = await checkAccessForCourseAndUser(course, user);
  if (!access.allowed) {
    const newStatus = access.expired ? "expired" : "revoked";
    await OfflineLicense.findByIdAndUpdate(license._id, {
      status: newStatus,
      revokedReason: access.message || "Course access denied",
    });
    return {
      status: newStatus,
      wipeLocal: true,
      licenseId: String(license._id),
      message: access.message || "Your course access is no longer valid.",
    };
  }

  const found = findLessonInCourse(course, license.lessonId);
  if (!found || !classifyLessonOfflineSupport(found.lesson).offlineSupported) {
    await OfflineLicense.findByIdAndUpdate(license._id, {
      status: "revoked",
      revokedReason: "Lecture is no longer available for offline playback",
    });
    return {
      status: "revoked",
      wipeLocal: true,
      licenseId: String(license._id),
      message: "This lecture is no longer available offline.",
    };
  }

  const now = new Date();
  const expiresAt = computeLicenseExpiry(getEnrollmentExpiry(access.enrollment), now);
  if (expiresAt.getTime() <= now.getTime()) {
    await OfflineLicense.findByIdAndUpdate(license._id, {
      status: "expired",
      revokedReason: "Course enrollment expired",
    });
    return {
      status: "expired",
      wipeLocal: true,
      licenseId: String(license._id),
      message: "Course enrollment has expired.",
    };
  }

  const updated = await OfflineLicense.findByIdAndUpdate(
    license._id,
    {
      status: "active",
      revokedReason: "",
      expiresAt,
      lastVerifiedAt: now,
      renewalCount: Number(license.renewalCount || 0) + 1,
    },
    { new: true }
  );

  const licenseToken = createOfflineLicenseToken({
    licenseId: updated._id,
    userId: updated.userId,
    courseId: updated.courseId,
    lessonId: updated.lessonId,
    deviceIdHash: updated.deviceIdHash,
    issuedAt: now,
    expiresAt,
  });

  return {
    status: "active",
    renewed: true,
    wipeLocal: false,
    license: {
      ...toPlainLicenseSummary(updated),
      licenseToken,
    },
  };
}

/**
 * POST /api/offline/licenses/:licenseId/renew
 * Re-verifies enrollment/payment and extends the offline license window by 7 days.
 */
exports.renewOfflineLicense = async (req, res) => {
  try {
    const OfflineLicense = getOfflineLicenseModel();
    const license = await OfflineLicense.findById(req.params.licenseId);
    const deviceId = String(req.body?.deviceId || req.headers["x-esnex-device-id"] || "").trim();

    const result = await evaluateAndRenewLicense({
      license,
      user: req.user,
      deviceId,
    });

    if (result.status === "not_found") return res.status(404).json(result);
    if (["forbidden", "device_mismatch", "revoked", "expired"].includes(result.status)) {
      return res.status(403).json(result);
    }

    res.setHeader("Cache-Control", "private, no-store");
    return res.json(result);
  } catch (err) {
    console.error("renewOfflineLicense error:", err.message);
    return res.status(500).json({ message: "Unable to renew offline license." });
  }
};

/**
 * POST /api/offline/licenses/sync
 * Automatically verifies and renews all offline licenses saved on this device upon reconnect.
 */
exports.syncOfflineLicenses = async (req, res) => {
  try {
    const OfflineLicense = getOfflineLicenseModel();
    const licenseIds = Array.isArray(req.body?.licenseIds)
      ? req.body.licenseIds.map((id) => String(id || "").trim()).filter(Boolean).slice(0, 100)
      : [];
    const deviceId = String(req.body?.deviceId || req.headers["x-esnex-device-id"] || "").trim();

    const results = [];
    for (const id of licenseIds) {
      const license = await OfflineLicense.findById(id);
      const outcome = await evaluateAndRenewLicense({ license, user: req.user, deviceId });
      results.push({ licenseId: id, ...outcome });
    }

    res.setHeader("Cache-Control", "private, no-store");
    return res.json({
      serverTime: new Date().toISOString(),
      results,
    });
  } catch (err) {
    console.error("syncOfflineLicenses error:", err.message);
    return res.status(500).json({ message: "Unable to sync offline licenses." });
  }
};

/**
 * DELETE /api/offline/licenses/:licenseId
 * Marks a license revoked when the student deletes a saved offline lecture.
 */
exports.revokeOfflineLicense = async (req, res) => {
  try {
    const OfflineLicense = getOfflineLicenseModel();
    const license = await OfflineLicense.findById(req.params.licenseId);
    if (!license) return res.status(404).json({ message: "Offline license not found." });

    const role = String(req.user?.roleString || req.user?.role || "").toLowerCase();
    const isAdmin = role === "admin" || role === "super-admin";
    const isOwner = String(license.userId) === String(req.user?.id || req.user?._id);

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: "Not authorized to revoke this offline license." });
    }

    await OfflineLicense.findByIdAndUpdate(license._id, {
      status: "revoked",
      revokedReason: isOwner ? "Deleted by student" : "Revoked by administrator",
    });

    return res.json({ message: "Offline license revoked.", licenseId: String(license._id) });
  } catch (err) {
    console.error("revokeOfflineLicense error:", err.message);
    return res.status(500).json({ message: "Unable to revoke offline license." });
  }
};

/**
 * GET /api/offline/my-licenses
 * Lists non-sensitive license metadata for the signed-in student.
 */
exports.listMyOfflineLicenses = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const OfflineLicense = getOfflineLicenseModel();
    let q = OfflineLicense.find({ userId });
    if (q && typeof q.lean === "function") {
      q = q.lean();
    }
    const items = (await q) || [];
    return res.json({
      licenses: items.map(toPlainLicenseSummary),
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    console.error("listMyOfflineLicenses error:", err.message);
    return res.status(500).json({ message: "Unable to load offline licenses." });
  }
};
