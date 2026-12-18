const express = require("express");
const router = express.Router();
const {
  listCertificates,
  getCertificateById,
  issueCertificate,
  revokeCertificate,
  getEligibleIssuance,
  verifyCertificate,
  getMyCertificates,
  getMyTranscript,
} = require("../controllers/certificateController");
const { protect, adminOnly } = require("../middleware/authMiddleware");

router.get("/eligible", protect, adminOnly, getEligibleIssuance);
router.get("/my", protect, getMyCertificates);
router.get("/transcript/my", protect, getMyTranscript);
router.post("/", protect, adminOnly, issueCertificate);
router.patch("/:id/revoke", protect, adminOnly, revokeCertificate);
router.get("/verify/:certificateId", verifyCertificate);
router.get("/:id", protect, getCertificateById);
router.get("/", protect, adminOnly, listCertificates);

module.exports = router;
