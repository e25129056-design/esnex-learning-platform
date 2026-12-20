const express = require("express");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { protect, tryPopulateUser } = require("../middleware/authMiddleware");
const {
  issueStreamToken,
  streamHostedVideo,
  issueOfflineLicense,
  downloadEncryptedSegment,
  renewOfflineLicense,
  syncOfflineLicenses,
  revokeOfflineLicense,
  listMyOfflineLicenses,
} = require("../controllers/offlineController");

const router = express.Router();

const offlineApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 1000 : 120,
  keyGenerator: (req) => String(req.user?.id || req.user?._id || ipKeyGenerator(req.ip)),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many offline playback requests. Please try again shortly." },
});

const segmentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 5000 : 1200,
  keyGenerator: (req) => String(req.user?.id || req.user?._id || ipKeyGenerator(req.ip)),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Segment download rate limit reached. Please try again shortly." },
});

// Online signed streaming (supports Range seeking; never exposes permanent public video URLs)
router.post(
  "/courses/:courseId/lessons/:lessonId/stream-token",
  tryPopulateUser,
  offlineApiLimiter,
  issueStreamToken
);
router.get("/stream/:courseId/:lessonId", streamHostedVideo);

// Offline license lifecycle (strictly authenticated + course access verified on backend)
router.get("/my-licenses", protect, offlineApiLimiter, listMyOfflineLicenses);
router.post(
  "/courses/:courseId/lessons/:lessonId/license",
  protect,
  offlineApiLimiter,
  issueOfflineLicense
);
router.get(
  "/licenses/:licenseId/segments/:segmentIndex",
  protect,
  segmentLimiter,
  downloadEncryptedSegment
);
router.post("/licenses/:licenseId/renew", protect, offlineApiLimiter, renewOfflineLicense);
router.post("/licenses/sync", protect, offlineApiLimiter, syncOfflineLicenses);
router.delete("/licenses/:licenseId", protect, offlineApiLimiter, revokeOfflineLicense);

module.exports = router;
