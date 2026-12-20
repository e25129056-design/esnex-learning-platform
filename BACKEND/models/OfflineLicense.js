const mongoose = require("mongoose");

const offlineLicenseSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    courseId: {
      type: String,
      required: true,
      index: true,
    },
    lessonId: {
      type: String,
      required: true,
      index: true,
    },
    // SHA-256 hash of a random browser device ID (never raw PII).
    deviceIdHash: {
      type: String,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "expired", "revoked"],
      default: "active",
      index: true,
    },
    revokedReason: {
      type: String,
      default: "",
    },
    // Per-license AES-256-GCM content key, stored encrypted under the server master key.
    wrappedKeyCiphertext: {
      type: String,
      required: true,
    },
    packaging: {
      type: String,
      enum: ["cmaf-fmp4", "segmented-mp4"],
      default: "segmented-mp4",
    },
    mimeType: {
      type: String,
      default: "video/mp4",
    },
    segmentCount: {
      type: Number,
      default: 0,
    },
    totalBytes: {
      type: Number,
      default: 0,
    },
    issuedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    lastVerifiedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    renewalCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

offlineLicenseSchema.index(
  { userId: 1, courseId: 1, lessonId: 1, deviceIdHash: 1 },
  { unique: true }
);

module.exports = mongoose.model("OfflineLicense", offlineLicenseSchema);
