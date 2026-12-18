const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const { protect, adminOnly } = require("../middleware/authMiddleware");
const {
  getUnreadMessages,
  getMessages,
  getMessageById,
  sendMessage,
  markAsRead,
  markAllAsRead,
  deleteMessage,
  sendNotification,
  getMessageStats,
  submitContactInquiry,
  getContactInquiries,
  replyToContactInquiry,
  getEmailStatus,
} = require("../controllers/messageController");

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 100 : 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many contact requests. Please wait a few minutes and try again." },
});

// Public Contact Us endpoint (must come before /:messageId)
router.post("/contact", contactLimiter, submitContactInquiry);

// Authenticated routes (specific paths before /:messageId)
router.get("/unread-count", protect, getUnreadMessages);
router.patch("/mark-all-read", protect, markAllAsRead);
router.post("/admin/send-notification", protect, adminOnly, sendNotification);
router.get("/admin/stats", protect, adminOnly, getMessageStats);
router.get("/admin/contact-inquiries", protect, adminOnly, getContactInquiries);
router.post("/admin/contact-inquiries/:inquiryId/reply", protect, adminOnly, replyToContactInquiry);
router.get("/admin/email-status", protect, adminOnly, getEmailStatus);

router.get("/", protect, getMessages);
router.get("/:messageId", protect, getMessageById);
router.post("/", protect, sendMessage);
router.patch("/:messageId/mark-read", protect, markAsRead);
router.delete("/:messageId", protect, deleteMessage);

module.exports = router;
