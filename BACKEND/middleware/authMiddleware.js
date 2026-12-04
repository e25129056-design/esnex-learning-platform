const jwt = require("jsonwebtoken");
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error("JWT_SECRET environment variable is required");
}
/* =========================
   PROTECT (LOGIN REQUIRED)
========================= */
exports.protect = (req, res, next) => {
  let token = req.headers.authorization;

  // No token
  if (!token) {
    console.log("❌ No token found");
    return res.status(401).json({ message: "No token, access denied" });
  }

  try {
    // Remove "Bearer "
    const parts = token.split(" ");
    token = parts.length > 1 ? parts[1] : parts[0];

    const decoded = jwt.verify(token, JWT_SECRET);

    req.user = decoded; // attach user info

    next(); // go to next function
  } catch (error) {
    console.log("❌ Token verification failed:", error.message);
    res.status(401).json({ message: "Invalid token" });
  }
};

/* =========================
   ADMIN ONLY
========================= */
exports.adminOnly = (req, res, next) => {
  const role = String(req.user.role || "").toLowerCase();
  
  if (role !== "admin" && role !== "super-admin") {
    return res.status(403).json({ message: "Admin access only" });
  }

  next();
};

/* =========================
   OPTIONAL USER POPULATION
========================= */
exports.tryPopulateUser = (req, res, next) => {
  let token = req.headers.authorization;
  if (!token) return next();
  try {
    // Remove "Bearer "
    const parts = token.split(" ");
    const jwtToken = parts.length > 1 ? parts[1] : parts[0];

    const decoded = jwt.verify(jwtToken, JWT_SECRET);
    req.user = decoded;
  } catch (error) {
    // Ignore invalid tokens for optional population
  }
  next();
};
