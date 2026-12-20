const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const UPLOADS_ROOT = path.resolve(__dirname, "..", "uploads");

const UPLOAD_PROFILES = {
  image: {
    mimes: new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]),
    extensions: new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]),
  },
  video: {
    mimes: new Set(["video/mp4", "video/webm", "video/quicktime"]),
    extensions: new Set([".mp4", ".webm", ".mov"]),
  },
  audio: {
    mimes: new Set(["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav"]),
    extensions: new Set([".mp3", ".wav"]),
  },
  document: {
    mimes: new Set([
      "application/pdf",
      "application/zip",
      "application/x-zip-compressed",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ]),
    extensions: new Set([".pdf", ".zip", ".docx", ".pptx"]),
  },
};

const BLOCKED_EXTENSIONS = new Set([
  ".svg",
  ".html",
  ".htm",
  ".xhtml",
  ".xml",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".ts",
  ".tsx",
  ".php",
  ".phtml",
  ".asp",
  ".aspx",
  ".jsp",
  ".sh",
  ".bash",
  ".bat",
  ".cmd",
  ".ps1",
  ".exe",
  ".dll",
  ".msi",
  ".vbs",
  ".swf",
]);

const MIME_TO_DEFAULT_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "application/pdf": ".pdf",
  "application/zip": ".zip",
  "application/x-zip-compressed": ".zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
};

const MIME_TO_ALLOWED_EXTS = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/jpg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/gif": [".gif"],
  "video/mp4": [".mp4"],
  "video/webm": [".webm"],
  "video/quicktime": [".mov"],
  "audio/mpeg": [".mp3"],
  "audio/mp3": [".mp3"],
  "audio/wav": [".wav"],
  "audio/x-wav": [".wav"],
  "application/pdf": [".pdf"],
  "application/zip": [".zip"],
  "application/x-zip-compressed": [".zip"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],
};

const ATTACHMENT_EXTENSIONS = new Set([".zip", ".docx", ".pptx", ".doc", ".ppt", ".csv", ".txt"]);
const INLINE_SAFE_MEDIA_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".mp4",
  ".webm",
  ".mov",
  ".mp3",
  ".wav",
  ".pdf",
]);

function readFileHeader(filePath, maxBytes = 64) {
  const fd = fs.openSync(filePath, "r");
  try {
    const buffer = Buffer.alloc(maxBytes);
    const bytesRead = fs.readSync(fd, buffer, 0, maxBytes, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
}

function containsMarkupSignature(buf) {
  const headText = buf.toString("utf8").trimStart().toLowerCase();
  return (
    headText.startsWith("<svg") ||
    headText.startsWith("<?xml") ||
    headText.startsWith("<!doctype html") ||
    headText.startsWith("<html") ||
    headText.startsWith("<script")
  );
}

function matchesMagicBytes(buf, ext) {
  if (!buf || buf.length < 3) return false;
  if (containsMarkupSignature(buf)) return false;

  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case ".png":
      return (
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    case ".gif": {
      if (buf.length < 6) return false;
      const sig = buf.subarray(0, 6).toString("ascii");
      return sig === "GIF87a" || sig === "GIF89a";
    }
    case ".webp":
      return (
        buf.length >= 12 &&
        buf.subarray(0, 4).toString("ascii") === "RIFF" &&
        buf.subarray(8, 12).toString("ascii") === "WEBP"
      );
    case ".pdf": {
      const pdfWindow = buf.subarray(0, Math.min(buf.length, 32)).toString("latin1");
      return pdfWindow.includes("%PDF-");
    }
    case ".zip":
    case ".docx":
    case ".pptx":
      return (
        buf.length >= 4 &&
        buf[0] === 0x50 &&
        buf[1] === 0x4b &&
        ((buf[2] === 0x03 && buf[3] === 0x04) ||
          (buf[2] === 0x05 && buf[3] === 0x06) ||
          (buf[2] === 0x07 && buf[3] === 0x08))
      );
    case ".mp4":
    case ".mov":
      return (
        buf.length >= 12 &&
        ["ftyp", "moov", "mdat", "wide", "free", "skip"].includes(
          buf.subarray(4, 8).toString("ascii"),
        )
      );
    case ".webm":
      return (
        buf.length >= 4 &&
        buf[0] === 0x1a &&
        buf[1] === 0x45 &&
        buf[2] === 0xdf &&
        buf[3] === 0xa3
      );
    case ".mp3":
      return (
        (buf.length >= 3 && buf.subarray(0, 3).toString("ascii") === "ID3") ||
        (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
      );
    case ".wav":
      return (
        buf.length >= 12 &&
        buf.subarray(0, 4).toString("ascii") === "RIFF" &&
        buf.subarray(8, 12).toString("ascii") === "WAVE"
      );
    default:
      return false;
  }
}

function getAllowedSets(categories = ["image"]) {
  const mimes = new Set();
  const extensions = new Set();
  for (const cat of categories) {
    const profile = UPLOAD_PROFILES[cat];
    if (!profile) continue;
    for (const m of profile.mimes) mimes.add(m);
    for (const e of profile.extensions) extensions.add(e);
  }
  return { mimes, extensions };
}

function resolveSafeExtension(file, allowedExtensions) {
  const mime = String(file?.mimetype || "").toLowerCase().split(";")[0].trim();
  const rawExt = path.extname(path.basename(String(file?.originalname || ""))).toLowerCase();

  if (rawExt && BLOCKED_EXTENSIONS.has(rawExt)) {
    return null;
  }

  const allowedForMime = MIME_TO_ALLOWED_EXTS[mime];
  if (!allowedForMime) {
    return null;
  }

  if (rawExt) {
    if (!allowedExtensions.has(rawExt) || !allowedForMime.includes(rawExt)) {
      return null;
    }
    return rawExt;
  }

  const fallbackExt = MIME_TO_DEFAULT_EXT[mime];
  return fallbackExt && allowedExtensions.has(fallbackExt) ? fallbackExt : null;
}

function cleanupUploadedFiles(req) {
  const files = [];
  if (req?.file) files.push(req.file);
  if (Array.isArray(req?.files)) files.push(...req.files);
  else if (req?.files && typeof req.files === "object") {
    Object.values(req.files).forEach((arr) => {
      if (Array.isArray(arr)) files.push(...arr);
    });
  }
  for (const file of files) {
    if (!file?.path) continue;
    try {
      const resolved = path.resolve(file.path);
      if (resolved.startsWith(UPLOADS_ROOT + path.sep) && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    } catch {
      // Best-effort cleanup
    }
  }
}

function createSecureUploadMiddleware({
  subDir = "",
  categories = ["image"],
  maxFileSize = 5 * 1024 * 1024,
  maxFiles = 1,
  mode = "single",
  fieldName = "file",
  filenamePrefix = "",
  errorMessage = "Unsupported or invalid file upload.",
} = {}) {
  const resolvedDest = subDir
    ? path.resolve(UPLOADS_ROOT, subDir)
    : UPLOADS_ROOT;
  if (
    resolvedDest !== UPLOADS_ROOT &&
    !resolvedDest.startsWith(UPLOADS_ROOT + path.sep)
  ) {
    throw new Error("Invalid upload destination outside uploads root.");
  }
  fs.mkdirSync(resolvedDest, { recursive: true });

  const { mimes, extensions } = getAllowedSets(categories);

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, resolvedDest),
    filename: (req, file, cb) => {
      const safeExt = resolveSafeExtension(file, extensions);
      if (!safeExt) {
        return cb(new Error(errorMessage));
      }
      const rawField = String(filenamePrefix || file.fieldname || "file");
      const safeField = rawField.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40) || "file";
      const userTag = req.user?.id
        ? `-${String(req.user.id).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24)}`
        : "";
      const uniqueName = `${safeField}${userTag}-${Date.now()}-${crypto.randomUUID()}${safeExt}`;
      const targetPath = path.resolve(resolvedDest, uniqueName);
      if (!targetPath.startsWith(resolvedDest + path.sep)) {
        return cb(new Error("Invalid destination path."));
      }
      return cb(null, uniqueName);
    },
  });

  const upload = multer({
    storage,
    limits: {
      fileSize: maxFileSize,
      files: maxFiles,
    },
    fileFilter: (_req, file, cb) => {
      const mime = String(file?.mimetype || "").toLowerCase().split(";")[0].trim();
      if (!mimes.has(mime)) {
        return cb(new Error(errorMessage));
      }
      const safeExt = resolveSafeExtension(file, extensions);
      if (!safeExt) {
        return cb(new Error(errorMessage));
      }
      return cb(null, true);
    },
  });

  const multerHandler = mode === "any" ? upload.any() : upload.single(fieldName);

  return (req, res, next) => {
    multerHandler(req, res, (err) => {
      if (err) {
        cleanupUploadedFiles(req);
        const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        const message =
          err.code === "LIMIT_FILE_SIZE"
            ? `File exceeds maximum allowed size (${Math.round(maxFileSize / (1024 * 1024))}MB).`
            : err.code === "LIMIT_FILE_COUNT"
              ? `Too many files uploaded (maximum ${maxFiles}).`
              : err.message || errorMessage;
        return res.status(status).json({ message });
      }

      const uploadedFiles = [];
      if (req.file) uploadedFiles.push(req.file);
      if (Array.isArray(req.files)) uploadedFiles.push(...req.files);

      for (const file of uploadedFiles) {
        const resolved = path.resolve(file.path || "");
        if (!resolved.startsWith(resolvedDest + path.sep)) {
          cleanupUploadedFiles(req);
          return res.status(400).json({ message: "Invalid uploaded file path." });
        }
        const ext = path.extname(resolved).toLowerCase();
        if (!extensions.has(ext) || BLOCKED_EXTENSIONS.has(ext)) {
          cleanupUploadedFiles(req);
          return res.status(400).json({ message: errorMessage });
        }
        let header;
        try {
          header = readFileHeader(resolved, 64);
        } catch {
          cleanupUploadedFiles(req);
          return res.status(400).json({ message: "Unable to verify uploaded file contents." });
        }
        if (!matchesMagicBytes(header, ext)) {
          cleanupUploadedFiles(req);
          return res.status(400).json({
            message: "Uploaded file contents do not match the allowed file type.",
          });
        }
      }

      return next();
    });
  };
}

const PROTECTED_COURSE_VIDEO_EXTENSIONS = new Set([
  ".mp4",
  ".webm",
  ".mov",
  ".m4v",
  ".m3u8",
  ".ts",
  ".m4s",
  ".key",
  ".enc",
]);

function uploadsStaticSecurityMiddleware(req, res, next) {
  const cleanPath = String(req.path || "").split("?")[0];
  const ext = path.extname(cleanPath).toLowerCase();

  if (BLOCKED_EXTENSIONS.has(ext)) {
    return res.status(403).json({ message: "File type is not permitted." });
  }

  // Never serve course lecture videos or packaged segments as permanent public URLs.
  if (
    /^\/resources\//i.test(cleanPath) &&
    PROTECTED_COURSE_VIDEO_EXTENSIONS.has(ext)
  ) {
    return res.status(403).json({
      message: "Direct video access is disabled. Use authorized ESNEX course playback.",
    });
  }

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");

  if (ATTACHMENT_EXTENSIONS.has(ext) || (ext && !INLINE_SAFE_MEDIA_EXTENSIONS.has(ext))) {
    const safeName = path.basename(cleanPath).replace(/[^a-zA-Z0-9._-]/g, "_") || "download";
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
  }

  return next();
}

module.exports = {
  UPLOADS_ROOT,
  BLOCKED_EXTENSIONS,
  matchesMagicBytes,
  resolveSafeExtension,
  cleanupUploadedFiles,
  createSecureUploadMiddleware,
  uploadsStaticSecurityMiddleware,
};
