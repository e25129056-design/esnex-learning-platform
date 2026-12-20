"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

// Isolated temp media dir so tests never touch real course files.
const tmpMediaDir = fs.mkdtempSync(path.join(os.tmpdir(), "esnex-offline-test-"));
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex");
process.env.OFFLINE_VIDEO_MASTER_KEY = crypto.randomBytes(32).toString("hex");
process.env.PRIVATE_MEDIA_DIR = tmpMediaDir;

const adapter = require("../config/adapter");
const origGetModel = adapter.getModel;
const stores = {
  Course: [],
  Enrollment: [],
  Payment: [],
  OfflineLicense: [],
  User: [],
};
const {
  UPLOADS_RESOURCES_ROOT,
  decryptBufferWithKey,
  OFFLINE_LICENSE_TTL_MS,
} = require("../services/offlineVideoService");
const { uploadsStaticSecurityMiddleware } = require("../utils/uploadSecurity");

function makeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

function makeStores() {
  return {
    Course: [],
    Enrollment: [],
    Payment: [],
    OfflineLicense: [],
    User: [],
  };
}

function attachFindHelpers(list) {
  return {
    find(query = {}) {
      const matched = list.filter((item) =>
        Object.entries(query).every(([k, v]) => {
          if (k === "$or") {
            return v.some((cond) =>
              Object.entries(cond).every(([ck, cv]) => String(item[ck] || "") === String(cv))
            );
          }
          return String(item[k] || "") === String(v);
        })
      );
      const q = {
        populate() { return q; },
        sort() { return q; },
        lean: async () => matched.map((m) => ({ ...m })),
        then: (resolve, reject) => Promise.resolve(matched).then(resolve, reject),
      };
      return q;
    },
    findOne(query = {}) {
      const matched =
        list.find((item) =>
          Object.entries(query).every(([k, v]) => {
            if (k === "$or") {
              return v.some((cond) =>
                Object.entries(cond).every(([ck, cv]) => String(item[ck] || "") === String(cv))
              );
            }
            return String(item[k] || "") === String(v);
          })
        ) || null;
      const q = {
        populate() { return q; },
        lean: async () => (matched ? { ...matched } : null),
        exec: async () => matched,
        then: (resolve, reject) => Promise.resolve(matched).then(resolve, reject),
      };
      return q;
    },
    findById(id) {
      const matched = list.find((item) => String(item._id) === String(id)) || null;
      const q = {
        populate() { return q; },
        lean: async () => (matched ? { ...matched } : null),
        then: (resolve, reject) => Promise.resolve(matched).then(resolve, reject),
      };
      return q;
    },
    async create(doc) {
      const created = { _id: crypto.randomBytes(12).toString("hex"), ...doc };
      list.push(created);
      return created;
    },
    async findByIdAndUpdate(id, update) {
      const idx = list.findIndex((i) => String(i._id) === String(id));
      if (idx === -1) return null;
      list[idx] = { ...list[idx], ...update };
      return list[idx];
    },
  };
}

async function run() {
  adapter.getModel = (name) => {
    if (stores[name]) return attachFindHelpers(stores[name]);
    return origGetModel(name);
  };
  const courseController = require("../controllers/courseController");
  const offlineController = require("../controllers/offlineController");

  // Create a real tiny valid MP4 file in uploads/resources for packaging test (cleaned up in finally).
  fs.mkdirSync(UPLOADS_RESOURCES_ROOT, { recursive: true });
  const testVideoName = `test-offline-fixture-${Date.now()}.mp4`;
  const testVideoPath = path.join(UPLOADS_RESOURCES_ROOT, testVideoName);
  let usedFfmpegFixture = false;
  try {
    execFileSync("ffmpeg", [
      "-y",
      "-f", "lavfi", "-i", "color=c=0x082B59:s=160x90:d=2",
      "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
      "-shortest",
      "-c:v", "libx264", "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      testVideoPath,
    ], { stdio: "ignore" });
    usedFfmpegFixture = true;
  } catch {
    fs.writeFileSync(testVideoPath, crypto.randomBytes(64 * 1024));
  }

  try {
    const courseId = "course_paid_offline_1";
    const paidLessonId = "lesson_paid_hosted_1";
    const previewLessonId = "lesson_preview_hosted_1";
    const youtubeLessonId = "lesson_youtube_1";
    const paidUser = { _id: "user_paid_1", id: "user_paid_1", roleString: "student" };
    const unpaidUser = { _id: "user_unpaid_1", id: "user_unpaid_1", roleString: "student" };
    const otherUser = { _id: "user_other_1", id: "user_other_1", roleString: "student" };

    stores.User.push(paidUser, unpaidUser, otherUser);
    stores.Course.push({
      _id: courseId,
      title: "Protected Offline Physics",
      description: "Test course",
      isFree: false,
      price: 500,
      status: "published",
      sections: [
        {
          title: "Module 1 (Mixed Paid + Preview)",
          quizzes: [{ quizId: "secret_quiz_s0", isActive: true }],
          resources: [{ title: "Paid PDF", url: "https://cdn.example/paid.pdf" }],
          lessons: [
            {
              _id: paidLessonId,
              title: "Section 0 Paid Hosted Video",
              mediaType: "video",
              sourceType: "MP4",
              videoUrl: `https://api.example.com/uploads/resources/${testVideoName}`,
              notes: "Paid Section 0 notes",
              lectureNotesUrl: "https://cdn.example/sec0-notes.pdf",
              freePreview: false,
            },
            {
              _id: youtubeLessonId,
              title: "YouTube Lesson",
              mediaType: "video",
              sourceType: "YouTube",
              videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
              freePreview: false,
            },
          ],
        },
        {
          title: "Module 2 (Explicit Preview)",
          lessons: [
            {
              _id: previewLessonId,
              title: "Approved Preview Hosted",
              mediaType: "video",
              sourceType: "MP4",
              videoUrl: `https://api.example.com/uploads/resources/${testVideoName}`,
              notes: "Public preview notes",
              freePreview: true,
            },
          ],
        },
      ],
    });

    const paymentId = "pay_verified_1";
    stores.Payment.push({
      _id: paymentId,
      paymentId: "ESNEX-OFFLINE-PAY-1",
      studentId: paidUser._id,
      productType: "course",
      productId: courseId,
      amount: 500,
      currency: "GMD",
      paymentSource: "Modem Pay",
      status: "completed",
      verificationStatus: "verified",
    });

    const enrollmentDoc = {
      _id: "enroll_paid_1",
      student: paidUser._id,
      course: courseId,
      paymentId,
      paymentStatus: "paid",
      accessStatus: "active",
      accessExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    };
    stores.Enrollment.push(enrollmentDoc);

    // 1. Direct static upload access to course videos is blocked; images remain allowed.
    for (const blockedPath of [
      "/resources/lecture.mp4",
      "/resources/seg_000.m4s",
      "/resources/index.m3u8",
      "/resources/key.key",
    ]) {
      const r = makeRes();
      let nextCalled = false;
      uploadsStaticSecurityMiddleware({ path: blockedPath }, r, () => { nextCalled = true; });
      assert.strictEqual(r.statusCode, 403, `Expected 403 for ${blockedPath}`);
      assert.strictEqual(nextCalled, false, `Static next() must not run for ${blockedPath}`);
    }
    {
      const r = makeRes();
      let nextCalled = false;
      uploadsStaticSecurityMiddleware({ path: "/resources/banner.png" }, r, () => { nextCalled = true; });
      assert.strictEqual(nextCalled, true, "Images under /resources/ must remain accessible");
    }
    {
      const r = makeRes();
      let nextCalled = false;
      uploadsStaticSecurityMiddleware({ path: "/homepage/hero.mp4" }, r, () => { nextCalled = true; });
      assert.strictEqual(nextCalled, true, "Homepage hero videos outside /resources/ must remain accessible");
    }
    console.log("PASS 1: Direct /uploads/resources/ video downloads blocked; images/hero preserved");

    // 2. Public course redaction strictly enforces freePreview === true (NO Section 0 bypass).
    {
      const r = makeRes();
      await courseController.getCourseById({ params: { id: courseId }, user: unpaidUser }, r);
      assert.strictEqual(r.statusCode, 200);
      const pub = r.body;
      const sec0Paid = pub.sections[0].lessons[0];
      assert.strictEqual(sec0Paid.videoUrl, "", "Section 0 paid videoUrl must be empty");
      assert.strictEqual(sec0Paid.playbackUrl, "", "Section 0 paid playbackUrl must be empty");
      assert.strictEqual(sec0Paid.notes, "", "Section 0 paid notes must be redacted");
      assert.strictEqual(sec0Paid.lectureNotesUrl, "", "Section 0 paid lectureNotesUrl must be redacted");
      assert.strictEqual(sec0Paid.offlineSupported, false, "Section 0 paid lesson must not advertise offline saving");
      assert.deepStrictEqual(pub.sections[0].quizzes, [], "Section 0 locked quizzes must be redacted");
      assert.deepStrictEqual(pub.sections[0].resources, [], "Section 0 locked resources must be redacted");

      const sec1Preview = pub.sections[1].lessons[0];
      assert.strictEqual(sec1Preview.notes, "Public preview notes");
      assert.strictEqual(sec1Preview.videoUrl, "", "Preview hosted video must not expose raw /uploads/resources/ URL");
      assert.ok(sec1Preview.playbackUrl.startsWith("/api/offline/stream/"), "Preview hosted video must use signed stream URL");
    }
    console.log("PASS 2: Section 0 freePreview bypass fixed; only explicit freePreview lessons exposed");

    // 3. YouTube lessons are online-only; unpaid students are denied offline license.
    {
      const r = makeRes();
      await offlineController.issueOfflineLicense(
        { params: { courseId, lessonId: youtubeLessonId }, user: paidUser, body: { deviceId: "device-alpha-12345" } },
        r
      );
      assert.strictEqual(r.statusCode, 400);
      assert.strictEqual(r.body.offlineSupported, false);
    }
    {
      const r = makeRes();
      await offlineController.issueOfflineLicense(
        { params: { courseId, lessonId: paidLessonId }, user: unpaidUser, body: { deviceId: "device-unpaid-12345" } },
        r
      );
      assert.strictEqual(r.statusCode, 403);
      assert.strictEqual(r.body.requiresPayment, true);
    }
    console.log("PASS 3: YouTube lessons rejected (online-only) and unpaid users blocked");

    // 4. Paid enrolled student receives 7-day license and AES-256-GCM encrypted segments.
    const deviceId = "device-paid-alpha-12345";
    const issueRes = makeRes();
    await offlineController.issueOfflineLicense(
      { params: { courseId, lessonId: paidLessonId }, user: paidUser, body: { deviceId } },
      issueRes
    );
    assert.strictEqual(issueRes.statusCode, 201, JSON.stringify(issueRes.body));
    const { license, contentKey } = issueRes.body;
    assert.ok(license.licenseId);
    assert.ok(contentKey);
    const ttlDelta = new Date(license.expiresAt).getTime() - new Date(license.issuedAt).getTime();
    assert.ok(ttlDelta > 6 * 24 * 60 * 60 * 1000 && ttlDelta <= OFFLINE_LICENSE_TTL_MS + 1000, "License window must be ~7 days");

    const segRes = makeRes();
    await offlineController.downloadEncryptedSegment(
      {
        params: { licenseId: license.licenseId, segmentIndex: "0" },
        user: paidUser,
        headers: { "x-esnex-device-id": deviceId },
        query: {},
      },
      segRes
    );
    assert.strictEqual(segRes.statusCode, 200);
    assert.ok(Buffer.isBuffer(segRes.body));
    const plain = decryptBufferWithKey(segRes.body, Buffer.from(contentKey, "base64"));
    assert.ok(plain.length > 0);
    const actualSha = crypto.createHash("sha256").update(plain).digest("hex");
    assert.strictEqual(actualSha, segRes.headers["x-esnex-segment-sha256"], "Decrypted segment SHA-256 must match");
    assert.notStrictEqual(
      segRes.body.subarray(0, 16).toString("hex"),
      plain.subarray(0, 16).toString("hex"),
      "Stored segment bytes must be encrypted ciphertext"
    );

    // Ownership & device binding checks
    const wrongUserRes = makeRes();
    await offlineController.downloadEncryptedSegment(
      {
        params: { licenseId: license.licenseId, segmentIndex: "0" },
        user: otherUser,
        headers: { "x-esnex-device-id": deviceId },
        query: {},
      },
      wrongUserRes
    );
    assert.strictEqual(wrongUserRes.statusCode, 403);

    const wrongDeviceRes = makeRes();
    await offlineController.downloadEncryptedSegment(
      {
        params: { licenseId: license.licenseId, segmentIndex: "0" },
        user: paidUser,
        headers: { "x-esnex-device-id": "different-device-99999" },
        query: {},
      },
      wrongDeviceRes
    );
    assert.strictEqual(wrongDeviceRes.statusCode, 403);
    console.log(`PASS 4: 7-day license issued (${license.packaging}, ${license.segmentCount} segments, ffmpeg=${usedFfmpegFixture}); encrypted round-trip + device/owner checks passed`);

    // 5. Expired license blocks segment download; automatic reconnect renewal extends 7 days.
    const storedLic = stores.OfflineLicense.find((l) => String(l._id) === license.licenseId);
    storedLic.expiresAt = new Date(Date.now() - 60 * 1000);
    const expiredSegRes = makeRes();
    await offlineController.downloadEncryptedSegment(
      {
        params: { licenseId: license.licenseId, segmentIndex: "0" },
        user: paidUser,
        headers: { "x-esnex-device-id": deviceId },
        query: {},
      },
      expiredSegRes
    );
    assert.strictEqual(expiredSegRes.statusCode, 403);
    assert.strictEqual(expiredSegRes.body.expired, true);

    const renewRes = makeRes();
    await offlineController.renewOfflineLicense(
      { params: { licenseId: license.licenseId }, user: paidUser, body: { deviceId }, headers: {} },
      renewRes
    );
    assert.strictEqual(renewRes.statusCode, 200);
    assert.strictEqual(renewRes.body.renewed, true);
    assert.strictEqual(renewRes.body.license.renewalCount, 1);
    assert.ok(new Date(renewRes.body.license.expiresAt).getTime() > Date.now() + 6 * 24 * 60 * 60 * 1000);
    console.log("PASS 5: Expired offline license blocked and renewed cleanly for 7 more days");

    // 6. Enrollment expiry caps offline license expiry.
    enrollmentDoc.accessExpiresAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const capRes = makeRes();
    await offlineController.renewOfflineLicense(
      { params: { licenseId: license.licenseId }, user: paidUser, body: { deviceId }, headers: {} },
      capRes
    );
    assert.strictEqual(capRes.statusCode, 200);
    assert.ok(
      new Date(capRes.body.license.expiresAt).getTime() <= enrollmentDoc.accessExpiresAt.getTime() + 1000,
      "Offline license must not exceed course enrollment expiry"
    );
    console.log("PASS 6: Offline license expiry capped by course enrollment expiration");

    // 7. Revoked enrollment triggers wipeLocal on sync & blocks further segment downloads.
    enrollmentDoc.accessStatus = "revoked";
    const syncRes = makeRes();
    await offlineController.syncOfflineLicenses(
      { user: paidUser, body: { deviceId, licenseIds: [license.licenseId] }, headers: {} },
      syncRes
    );
    assert.strictEqual(syncRes.statusCode, 200);
    assert.strictEqual(syncRes.body.results[0].wipeLocal, true);
    assert.strictEqual(syncRes.body.results[0].status, "revoked");

    const postRevokeSegRes = makeRes();
    await offlineController.downloadEncryptedSegment(
      {
        params: { licenseId: license.licenseId, segmentIndex: "0" },
        user: paidUser,
        headers: { "x-esnex-device-id": deviceId },
        query: {},
      },
      postRevokeSegRes
    );
    assert.strictEqual(postRevokeSegRes.statusCode, 403);
    assert.strictEqual(postRevokeSegRes.body.wipeLocal, true);

    const otherRevokeRes = makeRes();
    await offlineController.revokeOfflineLicense(
      { params: { licenseId: license.licenseId }, user: otherUser },
      otherRevokeRes
    );
    assert.strictEqual(otherRevokeRes.statusCode, 403);
    console.log("PASS 7: Revoked enrollment wipes local license on reconnect and blocks access");

    console.log("\nALL 7 OFFLINE PLAYBACK & SECURITY TEST GROUPS PASSED");
  } finally {
    adapter.getModel = origGetModel;
    fs.rmSync(testVideoPath, { force: true });
    fs.rmSync(tmpMediaDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
