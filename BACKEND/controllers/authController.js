const { getModel } = require("../config/adapter");
const { isMongoConnected } = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { OAuth2Client } = require("google-auth-library");
const { sendResetPINEmail: sendResetPinViaService } = require("../services/emailService");
const {
  generateResetPin,
  hashResetPin,
  resetPinsMatch,
} = require("../utils/resetPin");

const crypto = require("crypto");
const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("FATAL: JWT_SECRET environment variable must be set in production.");
  }
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
  return process.env.JWT_SECRET;
};

const ACCESS_TOKEN_TTL = "60m";
const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;
const MAX_SESSION_AGE_MS = 24 * 60 * 60 * 1000;

const signSessionToken = ({ id, role, tokenVersion, sessionStartedAt }) =>
  jwt.sign(
    {
      id,
      role,
      tokenVersion: Number(tokenVersion ?? 0),
      sessionStartedAt: Number(sessionStartedAt || Date.now()),
    },
    getJwtSecret(),
    { expiresIn: ACCESS_TOKEN_TTL },
  );

const sendResetPINEmail = async (email, pin) => {
  const result = await sendResetPinViaService(email, pin);
  if (!result?.delivered) {
    console.warn("Email credentials are not configured. Skipping email send.");
    return false;
  }
  return result;
};

const findByIdFallback = async (Model, id) => {
  if (!Model || !id) return null;

  if (typeof Model.findById !== "function") {
    return null;
  }

  try {
    return await Model.findById(id);
  } catch (err) {
    if (err.name === "CastError" && err.kind === "ObjectId") {
      if (typeof Model.findOne === "function") {
        try {
          return await Model.findOne({ _id: id });
        } catch (innerErr) {
          console.warn(
            "findByIdFallback secondary lookup failed",
            innerErr.message,
          );
          return null;
        }
      }
    }
    throw err;
  }
};

// Get models (either Mongoose or mock)
const getUser = () => getModel("User");
const getRole = () => getModel("Role");

// Helper: Validate email format
const isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

// Helper: Validate password strength
const isStrongPassword = (password) => {
  // At least 8 chars, 1 uppercase, 1 lowercase, 1 number
  if (typeof password !== "string") return false;
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,128}$/;
  return passwordRegex.test(password);
};

const isSafeProfileImageUrl = (url) => {
  if (url === "") return true;
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (trimmed === "") return true;
  if (trimmed.startsWith("/uploads/")) return !trimmed.includes("..");
  return /^https?:\/\/[^\s"'<>]+$/i.test(trimmed);
};

const sanitizeUserRecord = (userObj) => {
  if (!userObj || typeof userObj !== "object") return userObj;
  const copy = { ...userObj };
  delete copy.password;
  delete copy.resetPasswordPin;
  delete copy.resetPasswordPinHash;
  delete copy.resetPasswordPinExpiry;
  delete copy.resetPasswordAttempts;
  delete copy.resetPasswordRequestedAt;
  return copy;
};

/* =========================
   REGISTER
========================= */
exports.register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Validation
    if (!name || !email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    if (name.length < 2) {
      return res
        .status(400)
        .json({ message: "Name must be at least 2 characters" });
    }

    if (!isValidEmail(email)) {
      return res
        .status(400)
        .json({ message: "Please provide a valid email address" });
    }

    if (!isStrongPassword(password)) {
      return res.status(400).json({
        message:
          "Password must be at least 8 characters with uppercase, lowercase, and numbers",
      });
    }

    const normalizedEmail = email.toLowerCase();

    const User = getUser();
    const exists = await User.findOne({ email: normalizedEmail });
    if (exists) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const studentRole = await getRole().findOne({ key: "student" });
    const hashed = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email: normalizedEmail,
      password: hashed,
      role: studentRole ? studentRole._id : null,
      roleString: "student",
      authProviders: ["local"],
    });

    res.status(201).json({
      message: "User registered successfully",
      userId: user._id,
      email: user.email,
      profileImage: user.profileImage || "",
    });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ message: "Server error during registration" });
  }
};

/* =========================
   ADMIN REGISTER
========================= */
const ALLOWED_USER_ROLES = [
  "student",
  "lecturer",
  "admin",
  "support",
  "moderator",
];

const normalizeRoleKey = (roleKey) => {
  const key = String(roleKey || "")
    .trim()
    .toLowerCase();
  return ALLOWED_USER_ROLES.includes(key) ? key : "student";
};

exports.adminRegister = async (req, res) => {
  try {
    const { name, email, password, adminCode } = req.body;

    if (!name || !email || !password || !adminCode) {
      return res.status(400).json({ message: "All fields are required" });
    }

    if (name.length < 2) {
      return res
        .status(400)
        .json({ message: "Name must be at least 2 characters" });
    }

    if (!isValidEmail(email)) {
      return res
        .status(400)
        .json({ message: "Please provide a valid email address" });
    }

    if (!isStrongPassword(password)) {
      return res.status(400).json({
        message:
          "Password must be at least 8 characters with uppercase, lowercase, and numbers",
      });
    }

    const normalizedEmail = email.toLowerCase();
    const User = getUser();
    const exists = await User.findOne({ email: normalizedEmail });
    if (exists) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const expectedCode = process.env.ADMIN_SIGNUP_CODE;
    if (!expectedCode) {
      return res.status(503).json({ message: "Admin signup is disabled" });
    }
    if (adminCode !== expectedCode) {
      return res.status(401).json({ message: "Invalid admin signup code" });
    }

    const adminRole = await getRole().findOne({ key: "admin" });
    const hashed = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email: normalizedEmail,
      password: hashed,
      role: adminRole ? adminRole._id : null,
      roleString: "admin",
      authProviders: ["local"],
    });

    res.status(201).json({
      message: "Admin user registered successfully",
      userId: user._id,
      email: user.email,
      profileImage: user.profileImage || "",
    });
  } catch (err) {
    console.error("Admin register error:", err);
    res.status(500).json({ message: "Server error during admin registration" });
  }
};

/* =========================
   CREATE USER (ADMIN ONLY)
========================= */
exports.createUser = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ message: "Name, email, and password are required" });
    }

    if (name.length < 2) {
      return res
        .status(400)
        .json({ message: "Name must be at least 2 characters" });
    }

    if (!isValidEmail(email)) {
      return res
        .status(400)
        .json({ message: "Please provide a valid email address" });
    }

    if (!isStrongPassword(password)) {
      return res.status(400).json({
        message:
          "Password must be at least 8 characters with uppercase, lowercase, and numbers",
      });
    }

    const normalizedEmail = email.toLowerCase();
    const User = getUser();
    const exists = await User.findOne({ email: normalizedEmail });
    if (exists) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const roleKey = normalizeRoleKey(role);
    const roleDoc = await getRole().findOne({ key: roleKey });
    const hashed = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email: normalizedEmail,
      password: hashed,
      role: roleDoc ? roleDoc._id : null,
      roleString: roleKey,
      authProviders: ["local"],
    });

    res.status(201).json({
      message: "User created successfully",
      userId: user._id,
      email: user.email,
      role: roleKey,
      profileImage: user.profileImage || "",
    });
  } catch (err) {
    console.error("Create user error:", err);
    res.status(500).json({ message: "Server error during user creation" });
  }
};

/* =========================
   LOGIN
========================= */
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "Email and password are required" });
    }

    const User = getUser();
    const user = await User.findOne({ email: email.toLowerCase() });

    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.isBlocked) {
      return res
        .status(403)
        .json({ message: "Your account has been blocked. Contact support." });
    }

    const isBcrypt =
      typeof user.password === "string" &&
      (user.password.startsWith("$2b$") ||
        user.password.startsWith("$2a$") ||
        user.password.startsWith("$2y$"));
    const match = isBcrypt
      ? await bcrypt.compare(password, user.password)
      : false;
    if (!match) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Get role string
    let roleString = user.roleString;

    // Roles are determined from trusted database fields, never from an email allowlist.
    if (!roleString) {
      try {
        const roleDoc = await getRole().findById(user.role);
        roleString = roleDoc ? roleDoc.key : "student";
      } catch (err) {
        console.error("Error looking up role:", err);
        roleString = "student";
      }
    }

    const token = signSessionToken({
      id: user._id,
      role: roleString,
      tokenVersion: Number(user.tokenVersion ?? 0),
      sessionStartedAt: Date.now(),
    });

    res.status(200).json({
      message: "Login successful",
      token,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      role: roleString,
      name: user.name,
      email: user.email,
      profileImage: user.profileImage || "",
      userId: user._id,
      authProviders: user.authProviders || ["local"],
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Server error during login" });
  }
};

/* =========================
   GOOGLE LOGIN
 ========================= */
exports.googleLogin = async (req, res) => {
  try {
    const { credential } = req.body || {};
    console.log("[GOOGLE-AUTH] Received request", {
      hasCredential: !!credential,
    });

    if (!credential) {
      return res.status(400).json({ message: "Google credential is required" });
    }

    const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
    if (
      !GOOGLE_CLIENT_ID ||
      GOOGLE_CLIENT_ID.includes("your_google_client_id_here")
    ) {
      console.error(
        "[GOOGLE-AUTH] ERROR: GOOGLE_CLIENT_ID is not configured or is using a placeholder.",
      );
      return res.status(503).json({
        message:
          "Google login is currently unavailable due to missing configuration (GOOGLE_CLIENT_ID).",
        details:
          "Please ensure GOOGLE_CLIENT_ID is set in the environment variables.",
      });
    }

    const client = new OAuth2Client(GOOGLE_CLIENT_ID);

    // 1. Verify the ID token
    let ticket;
    try {
      console.log("[GOOGLE-AUTH] Verifying token...");
      ticket = await client.verifyIdToken({
        idToken: credential,
        audience: GOOGLE_CLIENT_ID,
      });
      console.log("[GOOGLE-AUTH] Token verified successfully");
    } catch (verifyErr) {
      console.error(
        "[GOOGLE-AUTH] Token verification failed:",
        verifyErr.message,
      );
      return res.status(401).json({ message: "Invalid Google credential" });
    }

    const payload = ticket.getPayload();
    const { sub: googleId, email, email_verified: emailVerified, name, picture } = payload || {};
    console.log("[GOOGLE-AUTH] Payload received", { email, emailVerified });

    if (!email) {
      return res
        .status(400)
        .json({ message: "Google account must have an email address" });
    }

    if (emailVerified !== true) {
      return res
        .status(403)
        .json({ message: "Google account email must be verified" });
    }

    const User = getUser();
    const normalizedEmail = email.toLowerCase();

    // 2. Find user by googleId
    let user = await User.findOne({ googleId });

    if (!user) {
      // 3. Find user by email (linking case)
      user = await User.findOne({ email: normalizedEmail });

      if (user) {
        // Link account
        user.googleId = googleId;
        user.googleEmail = normalizedEmail;
        if (!user.googlePicture) user.googlePicture = picture;
        if (!user.authProviders.includes("google")) {
          user.authProviders.push("google");
        }
        await user.save();
      } else {
        // 4. Create new user
        const studentRole = await getRole().findOne({ key: "student" });
        user = await User.create({
          name: name || "Google User",
          email: normalizedEmail,
          googleId,
          googleEmail: normalizedEmail,
          googlePicture: picture,
          authProviders: ["google"],
          role: studentRole ? studentRole._id : null,
          roleString: "student",
          profileImage: picture || "",
        });
      }
    }

    if (user.isBlocked) {
      return res
        .status(403)
        .json({ message: "Your account has been blocked. Contact support." });
    }

    // Determine role (reuse login logic)
    let roleString = user.roleString;
    // Google sign-in follows the existing database role; Google email alone never grants admin access.
    if (!roleString) {
      try {
        const roleDoc = await getRole().findById(user.role);
        roleString = roleDoc ? roleDoc.key : "student";
      } catch (err) {
        roleString = "student";
      }
    }

    // 6. Generate application JWT
    const token = signSessionToken({
      id: user._id,
      role: roleString,
      tokenVersion: Number(user.tokenVersion ?? 0),
      sessionStartedAt: Date.now(),
    });

    res.status(200).json({
      message: "Google login successful",
      token,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      role: roleString,
      name: user.name,
      email: user.email,
      profileImage: user.profileImage || user.googlePicture || "",
      userId: user._id,
      authProviders: user.authProviders,
    });
  } catch (err) {
    console.error("Google login error:", err);
    res.status(500).json({ message: "Server error during Google login" });
  }
};

/* =========================
   REFRESH ACTIVE SESSION JWT
 ========================= */
exports.refreshToken = async (req, res) => {
  try {
    const rawUser = req.user;
    if (!rawUser?.id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const sessionStartedAt = Number(
      rawUser.sessionStartedAt || (rawUser.iat ? rawUser.iat * 1000 : Date.now()),
    );

    if (Date.now() - sessionStartedAt > MAX_SESSION_AGE_MS) {
      return res.status(401).json({
        message: "Your session has reached its maximum duration. Please sign in again.",
        expired: true,
      });
    }

    const roleString = String(rawUser.roleString || rawUser.role || "student");
    const token = signSessionToken({
      id: rawUser._id || rawUser.id,
      role: roleString,
      tokenVersion: Number(rawUser.tokenVersion ?? 0),
      sessionStartedAt,
    });

    return res.status(200).json({
      token,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      role: roleString,
    });
  } catch (err) {
    console.error("Token refresh error:", err);
    return res.status(500).json({ message: "Unable to refresh session" });
  }
};

/* =========================
   FORGOT PASSWORD
========================= */
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    if (!isValidEmail(email)) {
      return res
        .status(400)
        .json({ message: "Please provide a valid email address" });
    }

    const User = getUser();
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      // Don't reveal if email exists or not for security
      return res
        .status(200)
        .json({
          message:
            "If an account with that email exists, a password reset PIN has been sent.",
        });
    }

    const recentRequest =
      user.resetPasswordRequestedAt &&
      new Date(user.resetPasswordRequestedAt).getTime() >
        Date.now() - 60 * 1000;
    if (recentRequest) {
      return res.status(200).json({
        message:
          "If an account with that email exists, a password reset PIN has been sent.",
      });
    }

    const pin = generateResetPin();
    const expiry = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    user.resetPasswordPin = "";
    user.resetPasswordPinHash = hashResetPin(pin);
    user.resetPasswordPinExpiry = expiry;
    user.resetPasswordAttempts = 0;
    user.resetPasswordRequestedAt = new Date();
    await user.save();

    let emailSent = false;
    try {
      const info = await sendResetPINEmail(user.email, pin);
      emailSent = !!info;
      if (emailSent) {
        console.log(`Password reset PIN email sent to ${user.email}`);
      }
    } catch (err) {
      console.error("Failed to send password reset email:", err);
    }

    if (!emailSent) {
      console.log(
        `Password reset PIN for ${email}: ${pin} (expires at ${expiry.toISOString()})`,
      );
    }

    res.status(200).json({
      message:
        "If an account with that email exists, a password reset PIN has been sent.",
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    res.status(500).json({ message: "Server error during password reset" });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const { email, pin, newPassword } = req.body;

    if (!email || !pin || !newPassword) {
      return res
        .status(400)
        .json({ message: "Email, PIN, and new password are required" });
    }

    if (!isValidEmail(email)) {
      return res
        .status(400)
        .json({ message: "Please provide a valid email address" });
    }

    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({
        message:
          "Password must be at least 8 characters with uppercase, lowercase, and numbers",
      });
    }

    const User = getUser();
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(400).json({ message: "Invalid email or PIN" });
    }

    if (Number(user.resetPasswordAttempts || 0) >= 5) {
      return res.status(400).json({
        message: "Too many invalid PIN attempts. Please request a new PIN.",
      });
    }

    if (!user.resetPasswordPinHash) {
      return res.status(400).json({ message: "Invalid email or PIN" });
    }

    if (!resetPinsMatch(pin, user.resetPasswordPinHash)) {
      user.resetPasswordAttempts = Number(user.resetPasswordAttempts || 0) + 1;
      if (user.resetPasswordAttempts >= 5) {
        user.resetPasswordPinHash = "";
        user.resetPasswordPinExpiry = null;
      }
      await user.save();
      return res.status(400).json({ message: "Invalid email or PIN" });
    }

    if (
      !user.resetPasswordPinExpiry ||
      user.resetPasswordPinExpiry < new Date()
    ) {
      return res
        .status(400)
        .json({ message: "Reset PIN has expired. Please request a new one." });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.tokenVersion = Number(user.tokenVersion || 0) + 1;
    user.resetPasswordPin = "";
    user.resetPasswordPinHash = "";
    user.resetPasswordPinExpiry = null;
    user.resetPasswordAttempts = 0;
    user.resetPasswordRequestedAt = null;
    await user.save();

    res
      .status(200)
      .json({
        message:
          "Password has been reset successfully. Please log in with your new password.",
      });
  } catch (err) {
    console.error("Reset password error:", err);
    res.status(500).json({ message: "Server error during password reset" });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res
        .status(400)
        .json({ message: "Current password and new password are required" });
    }

    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({
        message:
          "New password must be at least 8 characters with uppercase, lowercase, and numbers",
      });
    }

    const User = getUser();
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const isMatch =
      typeof user.password === "string" &&
      (user.password.startsWith("$2b$") ||
        user.password.startsWith("$2a$") ||
        user.password.startsWith("$2y$")) &&
      (await bcrypt.compare(currentPassword, user.password));
    if (!isMatch) {
      return res.status(401).json({ message: "Current password is incorrect" });
    }

    if (currentPassword === newPassword) {
      return res
        .status(400)
        .json({
          message: "New password must be different from current password",
        });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.tokenVersion = Number(user.tokenVersion || 0) + 1;
    await user.save();

    res.status(200).json({ message: "Password changed successfully" });
  } catch (err) {
    console.error("Change password error:", err);
    res.status(500).json({ message: "Server error changing password" });
  }
};

/* =========================
   GET CURRENT USER
========================= */
exports.getMe = async (req, res) => {
  try {
    const User = getUser();
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const safeUser = user.toObject ? user.toObject() : user;
    let role = safeUser.roleString;
    if (!role && safeUser.role) {
      try {
        const roleDoc = await getRole().findById(safeUser.role);
        role = roleDoc ? roleDoc.key : "student";
      } catch {
        role = "student";
      }
    }
    role = role || "student";

    res.status(200).json({
      user: {
        name: safeUser.name,
        email: safeUser.email,
        role: role,
        profileImage: safeUser.profileImage || "",
        createdAt: safeUser.createdAt,
        authProviders: safeUser.authProviders || ["local"],
      },
    });
  } catch (err) {
    console.error("Get me error:", err);
    res.status(500).json({ message: "Server error fetching profile" });
  }
};

/* =========================
   UPDATE CURRENT USER PROFILE
========================= */
exports.updateProfile = async (req, res) => {
  try {
    const { name, email, password, profileImage: profileImageUrl } = req.body;
    const User = getUser();

    const existingUser = await User.findById(req.user.id);
    if (!existingUser) {
      return res.status(404).json({ message: "User not found" });
    }

    const safeExisting = existingUser.toObject
      ? existingUser.toObject()
      : existingUser;

    const updateData = {};
    if (email) {
      if (!isValidEmail(email)) {
        return res
          .status(400)
          .json({ message: "Please provide a valid email address" });
      }
      if (email.toLowerCase() !== safeExisting.email) {
        const existingEmailUser = await User.findOne({
          email: email.toLowerCase(),
        });
        if (existingEmailUser) {
          return res.status(400).json({ message: "Email is already taken" });
        }
      }
      updateData.email = email.toLowerCase();
    }

    if (name) updateData.name = name;

    // Handle Profile Image (File or URL)
    if (req.file) {
      const baseUrl = `${req.protocol}://${req.get("host")}`;
      updateData.profileImage = `${baseUrl}/uploads/profiles/${req.file.filename}`;
    } else if (profileImageUrl !== undefined) {
      if (!isSafeProfileImageUrl(profileImageUrl)) {
        return res
          .status(400)
          .json({ message: "Profile image URL must be an HTTP/HTTPS URL or uploaded image path" });
      }
      updateData.profileImage = String(profileImageUrl).trim();
    }

    if (password) {
      if (!isStrongPassword(password)) {
        return res.status(400).json({
          message:
            "Password must be at least 8 characters with uppercase, lowercase, and numbers",
        });
      }
      updateData.password = await bcrypt.hash(password, 10);
      updateData.tokenVersion = Number(safeExisting.tokenVersion || 0) + 1;
    }

    const updatedUser = await User.findByIdAndUpdate(req.user.id, updateData, {
      new: true,
    });
    const savedUser = updatedUser || safeExisting;
    const safeUser = savedUser.toObject ? savedUser.toObject() : savedUser;

    res.status(200).json({
      message: "Profile updated successfully",
      user: {
        name: safeUser.name,
        email: safeUser.email,
        profileImage: safeUser.profileImage || "",
        role: safeUser.roleString || safeUser.role,
      },
    });
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ message: "Server error updating profile" });
  }
};

/* =========================
   GET ALL USERS (ADMIN ONLY)
========================= */
exports.getUsers = async (req, res) => {
  try {
    const User = getUser();
    const Course = getModel("Course");
    const AssessmentAttempt = getModel("AssessmentAttempt");

    let usersQuery = User.find();
    if (usersQuery && typeof usersQuery.select === "function") {
      usersQuery = usersQuery.select(
        "-password -resetPasswordPin -resetPasswordPinHash -resetPasswordPinExpiry -resetPasswordAttempts -resetPasswordRequestedAt",
      );
    }
    const usersRaw = await usersQuery;
    const users = Array.isArray(usersRaw)
      ? usersRaw.map((user) => {
          const safeUser = sanitizeUserRecord(
            user.toObject ? user.toObject() : user,
          );
          const roleString = safeUser.roleString || "student";
          return { ...safeUser, roleString };
        })
      : [];

    if (!isMongoConnected()) {
      const Enrollment = getModel("Enrollment");
      const allEnrollments = await Enrollment.find().catch(() => []);
      const allAttempts = await AssessmentAttempt.find().catch(() => []);
      const enrArr = Array.isArray(allEnrollments) ? allEnrollments : [];
      const attArr = Array.isArray(allAttempts) ? allAttempts : [];

      const usersWithStats = users.map((user) => {
        const uid = String(user._id);
        const enrolledCount = enrArr.filter((e) => String(e.student) === uid).length;
        const completedCount = attArr.filter(
          (a) =>
            String(a.studentId) === uid &&
            ["submitted", "marked", "completed"].includes(String(a.status || ""))
        ).length;
        return {
          ...user,
          enrolledCourses: enrolledCount,
          completedAssessments: completedCount,
        };
      });
      return res.status(200).json({ users: usersWithStats });
    }

    const userIds = users.map((user) => user._id);

    const enrollmentCounts = await Course.aggregate([
      { $unwind: "$students" },
      { $match: { students: { $in: userIds } } },
      { $group: { _id: "$students", enrolledCourses: { $sum: 1 } } },
    ]);

    const assessmentCounts = await AssessmentAttempt.aggregate([
      {
        $match: {
          studentId: { $in: userIds },
          status: { $in: ["submitted", "marked", "completed"] },
        },
      },
      { $group: { _id: "$studentId", completedAssessments: { $sum: 1 } } },
    ]);

    const enrollmentMap = enrollmentCounts.reduce((map, item) => {
      map[item._id.toString()] = item.enrolledCourses;
      return map;
    }, {});

    const assessmentMap = assessmentCounts.reduce((map, item) => {
      map[item._id.toString()] = item.completedAssessments;
      return map;
    }, {});

    const usersWithStats = users.map((user) => ({
      ...user,
      enrolledCourses: enrollmentMap[user._id.toString()] || 0,
      completedAssessments: assessmentMap[user._id.toString()] || 0,
    }));

    res.status(200).json({ users: usersWithStats });
  } catch (err) {
    console.error("Get users error:", err);
    res.status(500).json({ message: "Server error fetching users" });
  }
};

/* =========================
   UPDATE USER BY ADMIN
   PUT /api/auth/users/:id
========================= */
exports.updateUserByAdmin = async (req, res) => {
  try {
    const userId = req.params.id;
    if (!userId) {
      return res.status(400).json({ message: "User id is required" });
    }

    const User = getUser();
    const target = await User.findById(userId);
    if (!target) {
      return res.status(404).json({ message: "User not found" });
    }

    const isProtected =
      String(target.roleString || "").toLowerCase() === "super-admin" ||
      (process.env.ADMIN_EMAIL &&
        String(target.email || "").toLowerCase() ===
          process.env.ADMIN_EMAIL.trim().toLowerCase());

    const updates = {};
    if (typeof req.body?.name === "string") {
      const cleanName = req.body.name.trim();
      if (cleanName.length < 2) {
        return res.status(400).json({ message: "Name must be at least 2 characters" });
      }
      updates.name = cleanName;
    }

    if (typeof req.body?.email === "string") {
      const cleanEmail = req.body.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ message: "Valid email is required" });
      }
      if (cleanEmail !== String(target.email || "").toLowerCase()) {
        if (isProtected) {
          return res.status(403).json({ message: "Cannot change email of protected administrator" });
        }
        const conflict = await User.findOne({ email: cleanEmail });
        if (conflict && String(conflict._id) !== String(userId)) {
          return res.status(409).json({ message: "Email address is already in use" });
        }
        updates.email = cleanEmail;
      }
    }

    if (typeof req.body?.phone === "string") {
      updates.phone = req.body.phone.trim();
    }

    if (typeof req.body?.isBlocked === "boolean") {
      if (req.body.isBlocked && (isProtected || String(target._id) === String(req.user?.id))) {
        return res.status(403).json({ message: "Cannot block protected or current administrator account" });
      }
      updates.isBlocked = req.body.isBlocked;
      updates.tokenVersion = Number(target.tokenVersion || 0) + 1;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "No valid editable fields supplied" });
    }

    const updated = await User.findByIdAndUpdate(userId, updates, { new: true });
    const safe = sanitizeUserRecord(updated?.toObject ? updated.toObject() : updated);

    return res.status(200).json({
      message: "User updated successfully",
      user: safe,
    });
  } catch (err) {
    console.error("Update user by admin error:", err);
    return res.status(500).json({ message: "Server error updating user" });
  }
};

/* =========================
   DELETE USER (ADMIN)
========================= */
exports.deleteUser = async (req, res) => {
  try {
    const userId = req.params.id;
    if (!userId)
      return res.status(400).json({ message: "User id is required" });

    const User = getUser();
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    // prevent deleting system admin accounts
    if (
      (user.roleString || "").toLowerCase() === "super-admin" ||
      (process.env.ADMIN_EMAIL &&
        String(user.email).toLowerCase() ===
          process.env.ADMIN_EMAIL.trim().toLowerCase()) ||
      String(user._id) === String(req.user?.id)
    ) {
      return res
        .status(403)
        .json({ message: "Cannot delete protected admin user" });
    }

    // remove related enrollments and assessment enrollments
    try {
      const Enrollment = getModel("Enrollment");
      const AssessmentEnrollment = getModel("AssessmentEnrollment");
      if (Enrollment && typeof Enrollment.deleteMany === "function") {
        await Enrollment.deleteMany({ student: userId });
      }
      if (
        AssessmentEnrollment &&
        typeof AssessmentEnrollment.deleteMany === "function"
      ) {
        await AssessmentEnrollment.deleteMany({ studentId: userId });
      }
    } catch (e) {
      console.warn(
        "Failed to remove related enrollments for user",
        userId,
        e.message,
      );
    }

    await User.findByIdAndDelete(userId);

    return res.status(200).json({ message: "User deleted successfully" });
  } catch (err) {
    console.error("Delete user error:", err);
    return res.status(500).json({ message: "Server error deleting user" });
  }
};

/* =========================
   ENROLL USER (ADMIN) - add student to course or assessment
   POST /api/auth/users/:id/enroll
   body: { productType: 'course'|'assessment', productId: '<id>', paymentData?: {} }
========================= */
exports.enrollUser = async (req, res) => {
  try {
    const userId = req.params.id;
    const { productType, productId } = req.body;
    if (!userId || !productType || !productId)
      return res
        .status(400)
        .json({ message: "user id, productType and productId are required" });

    const User = getUser();
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (!["course", "assessment"].includes(productType))
      return res
        .status(400)
        .json({ message: "productType must be 'course' or 'assessment'" });

    if (productType === "course") {
      const Enrollment = getModel("Enrollment");
      const Course = getModel("Course");
      const course = await Course.findById(productId);
      if (!course) return res.status(404).json({ message: "Course not found" });

      const existing = await Enrollment.findOne({
        student: userId,
        course: productId,
      });
      if (existing)
        return res
          .status(200)
          .json({ message: "User already enrolled", enrollment: existing });

      const enrollment = await Enrollment.create({
        student: userId,
        course: productId,
        paymentStatus: "paid",
        paymentAmount: 0,
        paymentCurrency: course.currency || "GMD",
        paymentDate: new Date(),
        accessType: "full",
        validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      });

      // add course to user's enrolledCourses array (if using Mongo model)
      try {
        if (user.enrolledCourses && Array.isArray(user.enrolledCourses)) {
          user.enrolledCourses = Array.from(
            new Set([...user.enrolledCourses.map(String), String(productId)]),
          );
        } else {
          user.enrolledCourses = [productId];
        }
        await User.findByIdAndUpdate(userId, {
          enrolledCourses: user.enrolledCourses,
        });
      } catch (e) {
        console.warn("Failed to update user's enrolledCourses", e.message);
      }

      return res
        .status(201)
        .json({ message: "User enrolled in course", enrollment });
    }

    // assessment
    if (productType === "assessment") {
      let StandardAssessmentEnrollment = getModel("AssessmentEnrollment");
      const Assessment = getModel("Assessment");
      let assessment = null;
      try {
        assessment = await findByIdFallback(Assessment, productId);
      } catch (e) {
        console.warn("findByIdFallback secondary lookup failed", e.message);
      }

      if (!assessment)
        return res.status(404).json({ message: "Assessment not found" });

      const existing = await StandardAssessmentEnrollment.findOne({
        assessmentId: productId,
        studentId: userId,
      });
      if (existing)
        return res
          .status(200)
          .json({ message: "User already enrolled", enrollment: existing });

      const now = new Date();
      const expiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

      const attemptsAllowed =
        assessment.attemptsAllowed || assessment.attempts?.total || 1;
      const enrollmentData = {
        assessmentId: productId,
        studentId: userId,
        status: "active",
        accessGranted: true,
        paymentStatus: "paid",
        amountPaid: 0,
        currency: assessment.currency || "GMD",
        paymentDate: now,
        enrolledDate: now,
        activationDate: now,
        expiryDate: expiry,
        attempts: {
          total: attemptsAllowed,
          used: 0,
          remaining: attemptsAllowed,
        },
        source: "admin-grant",
      };

      let enrollment = null;
      if (typeof StandardAssessmentEnrollment.create === "function") {
        enrollment = await StandardAssessmentEnrollment.create(enrollmentData);
      } else if (typeof StandardAssessmentEnrollment.insert === "function") {
        enrollment = await StandardAssessmentEnrollment.insert(enrollmentData);
      }

      if (!enrollment)
        return res.status(500).json({ message: "Failed to create enrollment" });

      return res
        .status(201)
        .json({ message: "User enrolled in assessment", enrollment });
    }

    return res.status(400).json({ message: "Unknown productType" });
  } catch (err) {
    console.error("Enroll user error:", err);
    return res.status(500).json({ message: "Server error enrolling user" });
  }
};
