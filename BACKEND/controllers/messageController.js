const { getModel } = require("../config/adapter");
const {
  getSupportEmail,
  getEmailConfigStatus,
  sendContactNotificationEmail,
  sendContactConfirmationEmail,
  sendContactAdminReplyEmail,
} = require("../services/emailService");

const getUser = () => getModel("User");
const getMessage = () => getModel("Message");

// Get all unread messages for the logged-in user
const getUnreadMessages = async (req, res) => {
  try {
    console.log("🎯🎯 getUnreadMessages called!");
    const userId = req.user.id;
    const Message = getMessage();

    const unreadCount = await Message.countDocuments({
      recipient: userId,
      isRead: false,
    });

    console.log("✅ Returning unread count:", unreadCount);
    res.status(200).json({
      success: true,
      unreadCount,
    });
  } catch (error) {
    console.error("Error fetching unread messages:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching unread messages",
      error: error.message,
    });
  }
};

// Get all messages for the logged-in user (inbox)
const getMessages = async (req, res) => {
  try {
    const userId = req.user.id;
    const { page = 1, limit = 20, isRead, category, type } = req.query;
    const skip = (page - 1) * limit;

    const Message = getMessage();
    const User = getUser();

    // Build filter
    const filter = { recipient: userId };
    if (isRead !== undefined) {
      filter.isRead = isRead === "true";
    }
    if (category) {
      filter.category = category;
    }
    if (type) {
      filter.type = type;
    }

    // Get messages with sender details
    const messages = await Message.find(filter)
      .populate("sender", "name email profileImage")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Get total count
    const total = await Message.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: messages,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching messages:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching messages",
      error: error.message,
    });
  }
};

// Get a single message by ID
const getMessageById = async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user.id;
    const Message = getMessage();

    const message = await Message.findById(messageId).populate(
      "sender",
      "name email profileImage"
    );

    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    // Check if user is the recipient
    if (message.recipient.toString() !== userId) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to view this message",
      });
    }

    // Mark as read if not already
    if (!message.isRead) {
      message.isRead = true;
      message.readAt = new Date();
      await message.save();
    }

    res.status(200).json({
      success: true,
      data: message,
    });
  } catch (error) {
    console.error("Error fetching message:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching message",
      error: error.message,
    });
  }
};

// Send a message (Admin to Student or Student to Student)
const sendMessage = async (req, res) => {
  try {
    const { recipientId, subject, message, type, priority, category } = req.body;
    const senderId = req.user.id;

    if (!recipientId || !message) {
      return res.status(400).json({
        success: false,
        message: "Recipient ID and message are required",
      });
    }

    const Message = getMessage();
    const User = getUser();

    // Check if recipient exists
    const recipient = await User.findById(recipientId);
    if (!recipient) {
      return res.status(404).json({
        success: false,
        message: "Recipient not found",
      });
    }

    // Create message
    const newMessage = await Message.create({
      sender: senderId,
      recipient: recipientId,
      subject: subject || "New Message",
      message,
      type: type || "message",
      priority: priority || "normal",
      category: category || "other",
    });

    // Populate sender details
    const populatedMessage = await newMessage.populate(
      "sender",
      "name email profileImage"
    );

    res.status(201).json({
      success: true,
      message: "Message sent successfully",
      data: populatedMessage,
    });
  } catch (error) {
    console.error("Error sending message:", error);
    res.status(500).json({
      success: false,
      message: "Error sending message",
      error: error.message,
    });
  }
};

// Mark message as read
const markAsRead = async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user.id;
    const Message = getMessage();

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    if (message.recipient.toString() !== userId) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to update this message",
      });
    }

    message.isRead = true;
    message.readAt = new Date();
    await message.save();

    res.status(200).json({
      success: true,
      message: "Message marked as read",
      data: message,
    });
  } catch (error) {
    console.error("Error marking message as read:", error);
    res.status(500).json({
      success: false,
      message: "Error marking message as read",
      error: error.message,
    });
  }
};

// Mark all messages as read
const markAllAsRead = async (req, res) => {
  try {
    const userId = req.user.id;
    const Message = getMessage();

    const result = await Message.updateMany(
      { recipient: userId, isRead: false },
      { isRead: true, readAt: new Date() }
    );

    res.status(200).json({
      success: true,
      message: "All messages marked as read",
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error("Error marking all messages as read:", error);
    res.status(500).json({
      success: false,
      message: "Error marking all messages as read",
      error: error.message,
    });
  }
};

// Delete a message
const deleteMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user.id;
    const Message = getMessage();

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    if (message.recipient.toString() !== userId) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to delete this message",
      });
    }

    await Message.deleteOne({ _id: messageId });

    res.status(200).json({
      success: true,
      message: "Message deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting message:", error);
    res.status(500).json({
      success: false,
      message: "Error deleting message",
      error: error.message,
    });
  }
};

// Admin: Send notification to user(s)
const sendNotification = async (req, res) => {
  try {
    const { recipientIds, subject, message, type, priority, category } = req.body;

    if (!recipientIds || !Array.isArray(recipientIds) || recipientIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Recipient IDs array is required",
      });
    }

    if (!message) {
      return res.status(400).json({
        success: false,
        message: "Message content is required",
      });
    }

    const Message = getMessage();
    const senderId = req.user.id;

    // Create messages for each recipient
    const messages = recipientIds.map((recipientId) => ({
      sender: senderId,
      recipient: recipientId,
      subject: subject || "System Notification",
      message,
      type: type || "notification",
      priority: priority || "normal",
      category: category || "system",
    }));

    const result = await Message.insertMany(messages);

    res.status(201).json({
      success: true,
      message: `Notification sent to ${result.length} recipient(s)`,
      data: result,
    });
  } catch (error) {
    console.error("Error sending notification:", error);
    res.status(500).json({
      success: false,
      message: "Error sending notification",
      error: error.message,
    });
  }
};

// Get message statistics for admin
const getMessageStats = async (req, res) => {
  try {
    const Message = getMessage();

    const stats = {
      totalMessages: await Message.countDocuments(),
      unreadMessages: await Message.countDocuments({ isRead: false }),
      readMessages: await Message.countDocuments({ isRead: true }),
      byType: await Message.aggregate([
        { $group: { _id: "$type", count: { $sum: 1 } } },
      ]),
      byPriority: await Message.aggregate([
        { $group: { _id: "$priority", count: { $sum: 1 } } },
      ]),
      byCategory: await Message.aggregate([
        { $group: { _id: "$category", count: { $sum: 1 } } },
      ]),
    };

    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error("Error fetching message stats:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching message stats",
      error: error.message,
    });
  }
};

// Public: Submit Contact Us inquiry
const submitContactInquiry = async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const phone = String(req.body?.phone || "").trim();
    const subject = String(req.body?.subject || "General Inquiry").trim();
    const messageText = String(req.body?.message || "").trim();

    if (name.length < 2) {
      return res.status(400).json({ success: false, message: "Please enter your full name (at least 2 characters)." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: "Please provide a valid email address." });
    }
    if (messageText.length < 10) {
      return res.status(400).json({ success: false, message: "Please enter a message of at least 10 characters." });
    }

    const ContactInquiry = getModel("ContactInquiry");
    const inquiry = await ContactInquiry.create({
      name: name.slice(0, 120),
      email: email.slice(0, 160),
      phone: phone.slice(0, 40),
      subject: (subject || "General Inquiry").slice(0, 200),
      message: messageText.slice(0, 5000),
      ipAddress: String(req.ip || "").slice(0, 64),
    });

    const supportEmail = getSupportEmail();
    let emailDelivered = false;
    let emailReason = "";

    try {
      const notifyRes = await sendContactNotificationEmail({
        name: inquiry.name,
        email: inquiry.email,
        phone: inquiry.phone,
        subject: inquiry.subject,
        message: inquiry.message,
      });
      emailDelivered = Boolean(notifyRes?.delivered);
      if (!emailDelivered && notifyRes?.reason) {
        emailReason = notifyRes.reason;
      } else if (emailDelivered) {
        // Best-effort confirmation receipt to the sender
        await sendContactConfirmationEmail({
          name: inquiry.name,
          email: inquiry.email,
          subject: inquiry.subject,
        }).catch((err) => {
          console.warn("Contact confirmation email failed:", err.message);
        });
      }
    } catch (mailErr) {
      emailReason = mailErr.message || "Email delivery failed";
      console.warn("Contact inquiry email notification failed:", emailReason);
    }

    return res.status(201).json({
      success: true,
      message: emailDelivered
        ? `Thank you for contacting ESNEX Learning. Your message has been sent to ${supportEmail} and our team will reply shortly.`
        : `Thank you for contacting ESNEX Learning. Your message has been saved for ${supportEmail} and our helpdesk team will review it shortly.`,
      emailDelivered,
      supportEmail,
      ...(emailReason ? { emailNotice: emailReason } : {}),
      data: {
        _id: inquiry._id,
        name: inquiry.name,
        email: inquiry.email,
        subject: inquiry.subject,
        createdAt: inquiry.createdAt,
      },
    });
  } catch (error) {
    console.error("Contact inquiry submission error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to send your message right now. Please try again shortly.",
    });
  }
};

// Admin: List contact inquiries
const getContactInquiries = async (req, res) => {
  try {
    const ContactInquiry = getModel("ContactInquiry");
    const inquiries = await ContactInquiry.find().sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      data: Array.isArray(inquiries) ? inquiries : [],
      emailStatus: getEmailConfigStatus(),
    });
  } catch (error) {
    console.error("Error fetching contact inquiries:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load contact inquiries",
    });
  }
};

// Admin: Reply to a contact inquiry via esnexhelpdesk@gmail.com
const replyToContactInquiry = async (req, res) => {
  try {
    const { inquiryId } = req.params;
    const replyMessage = String(req.body?.replyMessage || req.body?.message || "").trim();

    if (replyMessage.length < 3) {
      return res.status(400).json({
        success: false,
        message: "Please write a reply message before sending.",
      });
    }

    const ContactInquiry = getModel("ContactInquiry");
    const inquiry = await ContactInquiry.findById(inquiryId);
    if (!inquiry) {
      return res.status(404).json({
        success: false,
        message: "Contact inquiry not found.",
      });
    }

    let sendResult;
    try {
      sendResult = await sendContactAdminReplyEmail({
        toEmail: inquiry.email,
        recipientName: inquiry.name,
        originalSubject: inquiry.subject,
        replyMessage,
      });
    } catch (mailErr) {
      return res.status(502).json({
        success: false,
        emailDelivered: false,
        message: `Failed to send email reply via ${getSupportEmail()}: ${mailErr.message}`,
      });
    }

    if (!sendResult?.delivered) {
      return res.status(503).json({
        success: false,
        emailDelivered: false,
        message:
          sendResult?.reason ||
          `Email credentials for ${getSupportEmail()} are not configured on the backend.`,
      });
    }

    const updatedPayload = {
      status: "resolved",
      adminReply: replyMessage.slice(0, 5000),
      repliedAt: new Date(),
      repliedBy: String(req.user?.email || getSupportEmail()),
    };

    const updatedInquiry =
      typeof ContactInquiry.findByIdAndUpdate === "function"
        ? await ContactInquiry.findByIdAndUpdate(inquiryId, updatedPayload, { new: true })
        : Object.assign(inquiry, updatedPayload) && (await inquiry.save());

    return res.status(200).json({
      success: true,
      emailDelivered: true,
      supportEmail: getSupportEmail(),
      message: `Reply emailed to ${inquiry.email} from ${getSupportEmail()}.`,
      data: updatedInquiry,
    });
  } catch (error) {
    console.error("Error replying to contact inquiry:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to send reply right now.",
    });
  }
};

// Admin: Get email configuration status
const getEmailStatus = async (_req, res) => {
  return res.status(200).json({
    success: true,
    data: getEmailConfigStatus(),
  });
};

module.exports = {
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
};
