const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { getModel } = require("../config/adapter");

const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("FATAL: JWT_SECRET environment variable must be set in production.");
  }
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
  return process.env.JWT_SECRET;
};

/* =========================
   PROTECT (LOGIN REQUIRED)
========================= */
exports.protect = async (req, res, next) => {
  let token = req.headers.authorization;

  if (!token) {
    return res.status(401).json({ message: "No token, access denied" });
  }

  try {
    const parts = token.split(" ");
    token = parts.length > 1 ? parts[1] : parts[0];

    const decoded = jwt.verify(token, getJwtSecret());

    // Live DB check: reject deleted users, blocked users, and revoked tokenVersions
    const User = getModel("User");
    let userQuery = User.findById(decoded.id);
    if (userQuery && typeof userQuery.select === "function") {
      userQuery = userQuery.select("_id roleString role isBlocked tokenVersion name email");
    }
    const user = await userQuery;

    if (!user) {
      return res.status(401).json({ message: "Invalid token: account not found" });
    }

    if (user.isBlocked) {
      return res.status(403).json({ message: "Your account has been blocked. Contact support." });
    }

    const dbTokenVersion = Number(user.tokenVersion ?? 0);
    const tokenVersion = Number(decoded.tokenVersion ?? 0);
    if (tokenVersion !== dbTokenVersion) {
      return res.status(401).json({
        message: "Session has been revoked or expired. Please log in again.",
        revoked: true,
      });
    }

    const effectiveRole = String(user.roleString || decoded.role || "student");
    req.user = {
      ...decoded,
      id: String(user._id || decoded.id),
      _id: user._id || decoded.id,
      role: effectiveRole,
      roleString: effectiveRole,
      tokenVersion: dbTokenVersion,
    };

    next();
  } catch (error) {
    if (error?.name !== "TokenExpiredError") {
      console.warn("Token verification failed:", error?.message || "Invalid token");
    }
    res.status(401).json({
      message: "Invalid token",
      expired: error?.name === "TokenExpiredError",
    });
  }
};

/* =========================
   ADMIN ONLY
========================= */
exports.adminOnly = (req, res, next) => {
  const role = String(req.user?.roleString || req.user?.role || "").toLowerCase();

  if (role !== "admin" && role !== "super-admin") {
    return res.status(403).json({ message: "Admin access only" });
  }

  next();
};

/* =========================
   SUPER ADMIN ONLY
========================= */
exports.superAdminOnly = (req, res, next) => {
  const role = String(req.user?.roleString || req.user?.role || "").toLowerCase();

  if (role !== "super-admin") {
    return res.status(403).json({ message: "Super Admin access only" });
  }

  next();
};

/* =========================
   OPTIONAL USER POPULATION
========================= */
exports.tryPopulateUser = async (req, res, next) => {
  let token = req.headers.authorization;
  if (!token) return next();
  try {
    const parts = token.split(" ");
    const jwtToken = parts.length > 1 ? parts[1] : parts[0];

    const decoded = jwt.verify(jwtToken, getJwtSecret());
    const User = getModel("User");
    let userQuery = User.findById(decoded.id);
    if (userQuery && typeof userQuery.select === "function") {
      userQuery = userQuery.select("_id roleString role isBlocked tokenVersion");
    }
    const user = await userQuery;
    if (
      user &&
      !user.isBlocked &&
      Number(decoded.tokenVersion ?? 0) === Number(user.tokenVersion ?? 0)
    ) {
      const effectiveRole = String(user.roleString || decoded.role || "student");
      req.user = {
        ...decoded,
        id: String(user._id || decoded.id),
        _id: user._id || decoded.id,
        role: effectiveRole,
        roleString: effectiveRole,
        tokenVersion: Number(user.tokenVersion ?? 0),
      };
    }
  } catch (error) {
    // Ignore invalid tokens for optional population
  }
  next();
};
