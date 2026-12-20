const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");
const jwt = require("jsonwebtoken");

const execFileAsync = promisify(execFile);

const UPLOADS_RESOURCES_ROOT = path.resolve(__dirname, "..", "uploads", "resources");
const PRIVATE_MEDIA_ROOT = path.resolve(
  process.env.PRIVATE_MEDIA_DIR || path.join(__dirname, "..", "private-media")
);

const OFFLINE_LICENSE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const STREAM_TOKEN_TTL_SECONDS = 2 * 60 * 60; // 2 hours
const SEGMENT_DURATION_SECONDS = 6;
const FALLBACK_CHUNK_BYTES = 1024 * 1024; // 1 MB encrypted chunks when ffmpeg is unavailable
const HOSTED_VIDEO_EXTS = new Set([".mp4", ".webm", ".mov", ".m4v"]);

let ephemeralFallbackMasterKey = null;

function getMasterKey() {
  const rawMaster = String(process.env.OFFLINE_VIDEO_MASTER_KEY || "").trim();
  if (rawMaster) {
    if (/^[0-9a-f]{64}$/i.test(rawMaster)) {
      return Buffer.from(rawMaster, "hex");
    }
    return crypto.createHash("sha256").update(rawMaster, "utf8").digest();
  }
  const jwtSecret = String(process.env.JWT_SECRET || "").trim();
  if (jwtSecret) {
    return Buffer.from(
      crypto.hkdfSync("sha256", Buffer.from(jwtSecret, "utf8"), Buffer.from("esnex-offline-salt-v1"), Buffer.from("esnex-offline-master-key"), 32)
    );
  }
  if (!ephemeralFallbackMasterKey) {
    ephemeralFallbackMasterKey = crypto.randomBytes(32);
  }
  return ephemeralFallbackMasterKey;
}

function getSigningSecret() {
  return String(process.env.JWT_SECRET || getMasterKey().toString("hex"));
}

function hashDeviceId(deviceId) {
  const clean = String(deviceId || "default-device").trim().slice(0, 128);
  return crypto.createHash("sha256").update(`esnex-dev:${clean}`, "utf8").digest("hex");
}

function encryptBufferWithKey(plaintextBuf, keyBuf) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyBuf, iv);
  const encrypted = Buffer.concat([cipher.update(plaintextBuf), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // Wire format: [12-byte IV][ciphertext][16-byte GCM authTag] (matches WebCrypto AES-GCM directly!)
  return Buffer.concat([iv, encrypted, authTag]);
}

function decryptBufferWithKey(packedBuf, keyBuf) {
  if (!Buffer.isBuffer(packedBuf) || packedBuf.length < 28) {
    throw new Error("Invalid encrypted payload");
  }
  const iv = packedBuf.subarray(0, 12);
  const authTag = packedBuf.subarray(packedBuf.length - 16);
  const ciphertext = packedBuf.subarray(12, packedBuf.length - 16);
  const decipher = crypto.createDecipheriv("aes-256-gcm", keyBuf, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function wrapKeyForStorage(rawKeyBuf) {
  return encryptBufferWithKey(rawKeyBuf, getMasterKey()).toString("base64");
}

function unwrapKeyFromStorage(base64Cipher) {
  return decryptBufferWithKey(Buffer.from(String(base64Cipher || ""), "base64"), getMasterKey());
}

function safeSegmentName(value) {
  return String(value || "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 80);
}

function isYouTubeUrl(url) {
  return /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/))([A-Za-z0-9_-]{11})/i.test(
    String(url || "")
  );
}

function isVimeoUrl(url) {
  return /(?:vimeo\.com\/(?:channels\/[\w]+\/|groups\/[\w]+\/videos\/|video\/)?)(\d+)/i.test(
    String(url || "")
  );
}

function extractHostedVideoFilename(rawUrl) {
  const value = String(rawUrl || "").trim();
  if (!value) return null;
  let pathname = value;
  if (/^https?:\/\//i.test(value)) {
    try {
      pathname = new URL(value).pathname;
    } catch {
      return null;
    }
  }
  const match = pathname.match(/\/uploads\/resources\/([^/?#]+)$/i);
  if (!match) return null;
  const filename = path.basename(decodeURIComponent(match[1]));
  const ext = path.extname(filename).toLowerCase();
  if (!HOSTED_VIDEO_EXTS.has(ext)) return null;
  return filename;
}

function resolveHostedVideoPath(rawUrl) {
  const filename = extractHostedVideoFilename(rawUrl);
  if (!filename) return null;
  const resolved = path.resolve(UPLOADS_RESOURCES_ROOT, filename);
  if (!resolved.startsWith(UPLOADS_RESOURCES_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}

function getMimeTypeForExt(ext) {
  switch (String(ext || "").toLowerCase()) {
    case ".webm":
      return "video/webm";
    case ".mov":
      return "video/quicktime";
    case ".mp4":
    case ".m4v":
    default:
      return "video/mp4";
  }
}

function classifyLessonOfflineSupport(lesson) {
  if (!lesson || (lesson.mediaType && lesson.mediaType !== "video")) {
    return {
      hostedVideo: false,
      offlineSupported: false,
      offlineReason: "Only hosted video lectures can be saved for offline viewing.",
    };
  }

  const rawUrl = String(lesson.videoUrl || lesson.url || lesson.src || "").trim();
  const sourceType = String(lesson.sourceType || "").trim();

  if (!rawUrl) {
    return {
      hostedVideo: false,
      offlineSupported: false,
      offlineReason: "No hosted video is attached to this lesson.",
    };
  }

  if (sourceType === "YouTube" || isYouTubeUrl(rawUrl)) {
    return {
      hostedVideo: false,
      offlineSupported: false,
      offlineReason: "YouTube lessons are online-only.",
    };
  }

  if (sourceType === "Vimeo" || isVimeoUrl(rawUrl)) {
    return {
      hostedVideo: false,
      offlineSupported: false,
      offlineReason: "External Vimeo lessons are online-only.",
    };
  }

  const filename = extractHostedVideoFilename(rawUrl);
  if (filename) {
    return {
      hostedVideo: true,
      offlineSupported: true,
      offlineReason: "",
    };
  }

  return {
    hostedVideo: false,
    offlineSupported: false,
    offlineReason: "Only uploaded ESNEX hosted video lectures support offline saving.",
  };
}

function createStreamToken({ courseId, lessonId, userId = null, isPreview = false }) {
  return jwt.sign(
    {
      purpose: "offline-stream",
      courseId: String(courseId),
      lessonId: String(lessonId),
      userId: userId ? String(userId) : null,
      isPreview: Boolean(isPreview),
    },
    getSigningSecret(),
    { expiresIn: STREAM_TOKEN_TTL_SECONDS }
  );
}

function verifyStreamToken(token) {
  const payload = jwt.verify(String(token || ""), getSigningSecret());
  if (!payload || payload.purpose !== "offline-stream") {
    throw new Error("Invalid stream token purpose");
  }
  return payload;
}

function createOfflineLicenseToken({ licenseId, userId, courseId, lessonId, deviceIdHash, issuedAt, expiresAt }) {
  const expSeconds = Math.floor(new Date(expiresAt).getTime() / 1000);
  const iatSeconds = Math.floor(new Date(issuedAt).getTime() / 1000);
  return jwt.sign(
    {
      purpose: "offline-license",
      licenseId: String(licenseId),
      userId: String(userId),
      courseId: String(courseId),
      lessonId: String(lessonId),
      deviceIdHash: String(deviceIdHash),
      iat: iatSeconds,
      exp: expSeconds,
    },
    getSigningSecret()
  );
}

function computeLicenseExpiry(enrollmentExpiryDate, fromDate = new Date()) {
  const startMs = new Date(fromDate).getTime();
  const maxOfflineMs = startMs + OFFLINE_LICENSE_TTL_MS;
  if (enrollmentExpiryDate) {
    const enrollMs = new Date(enrollmentExpiryDate).getTime();
    if (Number.isFinite(enrollMs) && enrollMs < maxOfflineMs) {
      return new Date(Math.max(startMs, enrollMs));
    }
  }
  return new Date(maxOfflineMs);
}

function getPackageDir(courseId, lessonId) {
  const safeCourse = safeSegmentName(courseId);
  const safeLesson = safeSegmentName(lessonId);
  const dir = path.resolve(PRIVATE_MEDIA_ROOT, safeCourse, safeLesson);
  if (!dir.startsWith(PRIVATE_MEDIA_ROOT + path.sep)) {
    throw new Error("Invalid private media path");
  }
  return dir;
}

async function hasFfmpeg() {
  try {
    await execFileAsync("ffmpeg", ["-version"], { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

async function prepareLessonPackage({ courseId, lessonId, rawVideoUrl }) {
  const sourcePath = resolveHostedVideoPath(rawVideoUrl);
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    const err = new Error("Hosted lecture video file is not available on the server.");
    err.statusCode = 404;
    throw err;
  }

  const stats = fs.statSync(sourcePath);
  const sourceSignature = `${stats.size}:${Math.floor(stats.mtimeMs)}`;
  const pkgDir = getPackageDir(courseId, lessonId);
  const manifestPath = path.join(pkgDir, "manifest.json");

  if (fs.existsSync(manifestPath)) {
    try {
      const existing = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      if (existing.sourceSignature === sourceSignature && existing.segments?.length > 0) {
        return { pkgDir, manifest: existing };
      }
    } catch {
      // Rebuild corrupt manifest
    }
  }

  // Clean/recreate package directory
  fs.rmSync(pkgDir, { recursive: true, force: true });
  fs.mkdirSync(pkgDir, { recursive: true });

  const tmpDir = path.join(pkgDir, ".tmp");
  fs.mkdirSync(tmpDir, { recursive: true });

  const serverLessonKey = crypto.randomBytes(32);
  const ext = path.extname(sourcePath).toLowerCase();
  const segments = [];
  let packaging = "segmented-mp4";
  let mimeType = getMimeTypeForExt(ext);
  let codecs = "";
  let totalBytes = 0;

  try {
    const canUseFfmpeg = await hasFfmpeg();
    if (canUseFfmpeg && ext !== ".webm") {
      // Produce CMAF / fragmented MP4 HLS segments for clean MSE streaming + offline storage.
      const playlistPath = path.join(tmpDir, "index.m3u8");
      const initName = "init.mp4";
      const segPattern = path.join(tmpDir, "seg_%03d.m4s");
      try {
        await execFileAsync(
          "ffmpeg",
          [
            "-y",
            "-i",
            sourcePath,
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-profile:v",
            "baseline",
            "-level",
            "3.1",
            "-pix_fmt",
            "yuv420p",
            "-g",
            "48",
            "-keyint_min",
            "48",
            "-sc_threshold",
            "0",
            "-c:a",
            "aac",
            "-ac",
            "2",
            "-b:a",
            "96k",
            "-movflags",
            "+frag_keyframe+empty_moov+default_base_moof",
            "-f",
            "hls",
            "-hls_time",
            String(SEGMENT_DURATION_SECONDS),
            "-hls_playlist_type",
            "vod",
            "-hls_segment_type",
            "fmp4",
            "-hls_fmp4_init_filename",
            initName,
            "-hls_segment_filename",
            segPattern,
            playlistPath,
          ],
          { timeout: 180000 }
        );

        const initFile = path.join(tmpDir, initName);
        const mediaFiles = fs
          .readdirSync(tmpDir)
          .filter((f) => /^seg_\d+\.m4s$/.test(f))
          .sort();

        if (fs.existsSync(initFile) && mediaFiles.length > 0) {
          packaging = "cmaf-fmp4";
          mimeType = 'video/mp4; codecs="avc1.42E01F, mp4a.40.2"';
          codecs = "avc1.42E01F, mp4a.40.2";

          const orderedFiles = [initName, ...mediaFiles];
          for (let i = 0; i < orderedFiles.length; i += 1) {
            const rawBytes = fs.readFileSync(path.join(tmpDir, orderedFiles[i]));
            const encName = `seg_${String(i).padStart(4, "0")}.enc`;
            const encrypted = encryptBufferWithKey(rawBytes, serverLessonKey);
            fs.writeFileSync(path.join(pkgDir, encName), encrypted);
            segments.push({
              index: i,
              file: encName,
              kind: i === 0 ? "init" : "media",
              plainBytes: rawBytes.length,
              encBytes: encrypted.length,
              sha256: crypto.createHash("sha256").update(rawBytes).digest("hex"),
            });
            totalBytes += encrypted.length;
          }
        }
      } catch (ffmpegErr) {
        console.warn("[OFFLINE-VIDEO] ffmpeg CMAF packaging failed, using chunked fallback:", ffmpegErr.message);
      }
    }

    // Resilient fallback: split hosted file into 1 MB AES-256-GCM encrypted chunks.
    if (segments.length === 0) {
      packaging = "segmented-mp4";
      mimeType = getMimeTypeForExt(ext);
      codecs = "";
      const fd = fs.openSync(sourcePath, "r");
      try {
        const buffer = Buffer.alloc(FALLBACK_CHUNK_BYTES);
        let index = 0;
        let bytesRead;
        while ((bytesRead = fs.readSync(fd, buffer, 0, FALLBACK_CHUNK_BYTES, null)) > 0) {
          const rawBytes = Buffer.from(buffer.subarray(0, bytesRead));
          const encName = `seg_${String(index).padStart(4, "0")}.enc`;
          const encrypted = encryptBufferWithKey(rawBytes, serverLessonKey);
          fs.writeFileSync(path.join(pkgDir, encName), encrypted);
          segments.push({
            index,
            file: encName,
            kind: "chunk",
            plainBytes: rawBytes.length,
            encBytes: encrypted.length,
            sha256: crypto.createHash("sha256").update(rawBytes).digest("hex"),
          });
          totalBytes += encrypted.length;
          index += 1;
        }
      } finally {
        fs.closeSync(fd);
      }
    }

    const manifest = {
      version: 1,
      packaging,
      mimeType,
      codecs,
      sourceSignature,
      wrappedLessonKey: wrapKeyForStorage(serverLessonKey),
      segmentDurationSeconds: SEGMENT_DURATION_SECONDS,
      segmentCount: segments.length,
      totalBytes,
      segments,
      createdAt: new Date().toISOString(),
    };

    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    return { pkgDir, manifest };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    serverLessonKey.fill(0);
  }
}

function readAndReencryptSegment({ pkgDir, manifest, segmentIndex, licenseKeyBuf }) {
  const seg = manifest.segments?.[Number(segmentIndex)];
  if (!seg) {
    const err = new Error("Segment not found");
    err.statusCode = 404;
    throw err;
  }
  const segPath = path.resolve(pkgDir, path.basename(seg.file));
  if (!segPath.startsWith(pkgDir + path.sep) || !fs.existsSync(segPath)) {
    const err = new Error("Encrypted segment missing");
    err.statusCode = 404;
    throw err;
  }

  const lessonKey = unwrapKeyFromStorage(manifest.wrappedLessonKey);
  try {
    const atRestBuf = fs.readFileSync(segPath);
    const plaintext = decryptBufferWithKey(atRestBuf, lessonKey);
    const licenseCipher = encryptBufferWithKey(plaintext, licenseKeyBuf);
    plaintext.fill(0);
    return {
      buffer: licenseCipher,
      kind: seg.kind,
      sha256: seg.sha256,
      plainBytes: seg.plainBytes,
    };
  } finally {
    lessonKey.fill(0);
  }
}

module.exports = {
  OFFLINE_LICENSE_TTL_MS,
  STREAM_TOKEN_TTL_SECONDS,
  PRIVATE_MEDIA_ROOT,
  UPLOADS_RESOURCES_ROOT,
  hashDeviceId,
  wrapKeyForStorage,
  unwrapKeyFromStorage,
  encryptBufferWithKey,
  decryptBufferWithKey,
  extractHostedVideoFilename,
  resolveHostedVideoPath,
  getMimeTypeForExt,
  classifyLessonOfflineSupport,
  createStreamToken,
  verifyStreamToken,
  createOfflineLicenseToken,
  computeLicenseExpiry,
  prepareLessonPackage,
  readAndReencryptSegment,
};
