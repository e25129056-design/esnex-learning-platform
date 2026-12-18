const nodemailer = require("nodemailer");

const DEFAULT_SUPPORT_EMAIL = "esnexhelpdesk@gmail.com";

const escapeHtml = (value = "") =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const getSupportEmail = () => {
  const configured = String(process.env.SUPPORT_EMAIL || "").trim();
  return configured || DEFAULT_SUPPORT_EMAIL;
};

const getEmailConfig = () => {
  const supportEmail = getSupportEmail();
  const user = String(
    process.env.EMAIL_USER || process.env.SMTP_USER || supportEmail,
  ).trim();
  const pass = String(
    process.env.EMAIL_PASS ||
      process.env.SMTP_PASS ||
      process.env.GMAIL_APP_PASSWORD ||
      "",
  ).trim();
  const host = String(
    process.env.EMAIL_HOST || process.env.SMTP_HOST || "",
  ).trim();
  const port = Number(process.env.EMAIL_PORT || process.env.SMTP_PORT || 587);
  const from = String(
    process.env.EMAIL_FROM ||
      process.env.SMTP_FROM ||
      `ESNEX Learning <${user || supportEmail}>`,
  ).trim();

  const isGmailUser = /@(gmail|googlemail)\.com$/i.test(user);
  const canSend = Boolean(pass && (host || (user && isGmailUser)));

  return {
    supportEmail,
    user,
    pass,
    host,
    port,
    from,
    isGmailUser,
    canSend,
  };
};

const getEmailConfigStatus = () => {
  const cfg = getEmailConfig();
  return {
    configured: cfg.canSend,
    supportEmail: cfg.supportEmail,
    fromEmail: cfg.user || cfg.supportEmail,
    transportMode: cfg.host
      ? `smtp:${cfg.host}:${cfg.port}`
      : cfg.isGmailUser
        ? "gmail-smtp"
        : "unconfigured",
  };
};

const createTransporter = () => {
  const cfg = getEmailConfig();
  if (!cfg.canSend) return null;

  if (cfg.host) {
    return nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.port === 465,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
    });
  }

  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });
};

const sendEmail = async ({ to, subject, text, html, replyTo, from }) => {
  const cfg = getEmailConfig();
  const transporter = createTransporter();

  if (!transporter) {
    return {
      delivered: false,
      configured: false,
      reason:
        "Email delivery is not configured (set EMAIL_PASS or GMAIL_APP_PASSWORD in backend environment variables).",
    };
  }

  const mailOptions = {
    from: from || cfg.from,
    to: to || cfg.supportEmail,
    subject: String(subject || "Message from ESNEX Learning").trim(),
    text: String(text || "").trim(),
    ...(html ? { html } : {}),
    ...(replyTo ? { replyTo } : {}),
  };

  const info = await transporter.sendMail(mailOptions);
  return {
    delivered: true,
    configured: true,
    messageId: info?.messageId || null,
    accepted: Array.isArray(info?.accepted) ? info.accepted : [],
  };
};

const sendResetPINEmail = async (email, pin) => {
  const supportEmail = getSupportEmail();
  const safeEmail = escapeHtml(email);
  const safePin = escapeHtml(pin);
  const safeSupport = escapeHtml(supportEmail);

  return sendEmail({
    to: email,
    replyTo: supportEmail,
    subject: "ESNEX Learning Password Reset PIN",
    text: `Your ESNEX Learning password reset PIN is ${pin}. It expires in 15 minutes. If you did not request this, please ignore this email or contact ${supportEmail}.`,
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0f172a;">
        <h2 style="color: #1d4ed8;">ESNEX Learning Password Reset</h2>
        <p>Hello (${safeEmail}),</p>
        <p>Your password reset PIN is:</p>
        <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px; color: #0f172a;">${safePin}</p>
        <p>This PIN expires in 15 minutes.</p>
        <p>If you did not request this, please ignore this email or contact us at <a href="mailto:${safeSupport}">${safeSupport}</a>.</p>
      </div>
    `,
  });
};

const sendContactNotificationEmail = async ({
  name,
  email,
  phone,
  subject,
  message,
}) => {
  const supportEmail = getSupportEmail();
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safePhone = escapeHtml(phone || "N/A");
  const safeSubject = escapeHtml(subject || "General Inquiry");
  const safeMessage = escapeHtml(message).replace(/\n/g, "<br/>");

  return sendEmail({
    to: supportEmail,
    replyTo: email,
    subject: `[ESNEX Contact] ${subject || "General Inquiry"}`,
    text: [
      `New Contact Inquiry submitted on ESNEX Learning`,
      `From: ${name} (${email})`,
      `Phone: ${phone || "N/A"}`,
      `Subject: ${subject || "General Inquiry"}`,
      ``,
      `${message}`,
    ].join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0f172a;">
        <h2 style="color: #1d4ed8;">New Contact Inquiry</h2>
        <p><strong>From:</strong> ${safeName} (&lt;${safeEmail}&gt;)</p>
        <p><strong>Phone:</strong> ${safePhone}</p>
        <p><strong>Subject:</strong> ${safeSubject}</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
        <p>${safeMessage}</p>
      </div>
    `,
  });
};

const sendContactConfirmationEmail = async ({ name, email, subject }) => {
  const supportEmail = getSupportEmail();
  const safeName = escapeHtml(name);
  const safeSubject = escapeHtml(subject || "General Inquiry");
  const safeSupport = escapeHtml(supportEmail);

  return sendEmail({
    to: email,
    replyTo: supportEmail,
    subject: `We received your inquiry: ${subject || "ESNEX Learning Support"}`,
    text: [
      `Hello ${name},`,
      ``,
      `Thank you for contacting ESNEX Learning regarding "${subject || "General Inquiry"}".`,
      `Our helpdesk team (${supportEmail}) has received your message and will respond shortly.`,
      ``,
      `Best regards,`,
      `ESNEX Learning Helpdesk`,
      `${supportEmail}`,
    ].join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0f172a;">
        <p>Hello ${safeName},</p>
        <p>Thank you for contacting <strong>ESNEX Learning</strong> regarding <em>"${safeSubject}"</em>.</p>
        <p>Our helpdesk team at <a href="mailto:${safeSupport}">${safeSupport}</a> has received your message and will respond shortly.</p>
        <p>Best regards,<br/>ESNEX Learning Helpdesk</p>
      </div>
    `,
  });
};

const sendContactAdminReplyEmail = async ({
  toEmail,
  recipientName,
  originalSubject,
  replyMessage,
}) => {
  const supportEmail = getSupportEmail();
  const safeName = escapeHtml(recipientName || "Student");
  const safeReply = escapeHtml(replyMessage).replace(/\n/g, "<br/>");
  const safeSupport = escapeHtml(supportEmail);
  const subjectLine = originalSubject
    ? `Re: ${originalSubject}`
    : "Reply from ESNEX Learning Helpdesk";

  return sendEmail({
    to: toEmail,
    replyTo: supportEmail,
    subject: subjectLine,
    text: [
      `Hello ${recipientName || "there"},`,
      ``,
      `${replyMessage}`,
      ``,
      `Best regards,`,
      `ESNEX Learning Helpdesk`,
      `${supportEmail}`,
    ].join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0f172a;">
        <p>Hello ${safeName},</p>
        <p>${safeReply}</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
        <p style="font-size: 13px; color: #475569;">
          Best regards,<br/>
          <strong>ESNEX Learning Helpdesk</strong><br/>
          <a href="mailto:${safeSupport}">${safeSupport}</a>
        </p>
      </div>
    `,
  });
};

module.exports = {
  DEFAULT_SUPPORT_EMAIL,
  getSupportEmail,
  getEmailConfig,
  getEmailConfigStatus,
  createTransporter,
  sendEmail,
  sendResetPINEmail,
  sendContactNotificationEmail,
  sendContactConfirmationEmail,
  sendContactAdminReplyEmail,
};
