const mongoose = require("mongoose");
const mockDb = require("./mockDb");

mongoose.set("bufferCommands", false);

let isMongoConnected = false;
let selectedDbMode = null; // Pin the process to one data source for its lifetime.
let reconnectTimer = null;

const isProductionOrPersistent = () =>
  process.env.NODE_ENV === "production" || process.env.REQUIRE_PERSISTENT_DB === "true";

const isPlaceholderMongoUri = (val) =>
  !val || /^(your_|replace_|change_me|placeholder)/i.test(String(val).trim());

const hasConfiguredMongoUri = () => {
  const raw = String(process.env.MONGODB_URI || process.env.MONGO_URI || "").trim();
  return Boolean(raw) && !isPlaceholderMongoUri(raw);
};

const getMongoUri = () => {
  const raw = String(process.env.MONGODB_URI || process.env.MONGO_URI || "").trim();
  if (raw && !isPlaceholderMongoUri(raw)) return raw;
  return process.env.NODE_ENV === "production" ? "" : "mongodb://127.0.0.1:27017/esnex_learning";
};

const scheduleReconnect = () => {
  // Never switch from a selected MongoDB data source to local JSON files.
  if (reconnectTimer || selectedDbMode !== "mongo" || process.env.NODE_ENV === "test") return;
  reconnectTimer = setInterval(async () => {
    if (mongoose.connection.readyState === 1) {
      clearInterval(reconnectTimer);
      reconnectTimer = null;
      return;
    }
    try {
      const uri = getMongoUri();
      if (!uri) throw new Error("MONGO_URI or MONGODB_URI is required for persistent database mode");
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 4000,
        connectTimeoutMS: 5000,
      });
    } catch (err) {
      console.warn("MongoDB reconnection attempt failed; persistent mode remains selected:", err.message);
    }
  }, 15000);
  if (reconnectTimer.unref) reconnectTimer.unref();
};

mongoose.connection.on("connected", () => {
  isMongoConnected = true;
  console.log("MongoDB connection active");
  if (reconnectTimer) {
    clearInterval(reconnectTimer);
    reconnectTimer = null;
  }
});

mongoose.connection.on("disconnected", () => {
  isMongoConnected = false;
  console.warn("MongoDB disconnected");
  if (selectedDbMode === "mongo") scheduleReconnect();
});

mongoose.connection.on("error", (err) => {
  isMongoConnected = false;
  console.error("MongoDB connection error:", err.message);
});

const connectDB = async () => {
  // Local file mode is used only when explicitly forced OR when no persistent
  // MONGO_URI / MONGODB_URI is configured in non-production environments.
  if (
    process.env.USE_MOCK_DB === "true" &&
    !isProductionOrPersistent() &&
    (process.env.FORCE_MOCK_DB === "true" || !hasConfiguredMongoUri())
  ) {
    selectedDbMode = "mock";
    isMongoConnected = false;
    console.warn("Using local file-backed development database (BACKEND/collections). Do not use this mode in production.");
    return { mode: selectedDbMode };
  }

  if (selectedDbMode === "mock") return { mode: selectedDbMode };
  if (selectedDbMode === "mongo" && mongoose.connection.readyState === 1) {
    return { mode: selectedDbMode };
  }

  const mongoUri = getMongoUri();
  if (!mongoUri) {
    const err = new Error("Persistent database mode requires MONGO_URI or MONGODB_URI to be configured.");
    // If the developer explicitly disabled the mock store, do not silently route
    // CMS writes and account/payment data into a separate JSON database.
    if (isProductionOrPersistent() || process.env.USE_MOCK_DB === "false") throw err;
    selectedDbMode = "mock";
    console.warn(`${err.message} Falling back to local JSON storage for development only because mock mode was not explicitly disabled.`);
    return { mode: selectedDbMode };
  }

  try {
    mongoose.set("bufferCommands", false);
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 6000,
      connectTimeoutMS: 6000,
      socketTimeoutMS: 45000,
    });
    selectedDbMode = "mongo";
    isMongoConnected = true;
    console.log("MongoDB connected; persistent database mode selected.");
    return { mode: selectedDbMode };
  } catch (err) {
    isMongoConnected = false;
    if (
      isProductionOrPersistent() ||
      process.env.USE_MOCK_DB === "false" ||
      (hasConfiguredMongoUri() && process.env.FORCE_MOCK_DB !== "true")
    ) {
      selectedDbMode = null;
      console.error("Persistent MongoDB connection is required but unavailable:", err.message);
      throw err;
    }

    selectedDbMode = "mock";
    console.warn("MongoDB is unavailable; using local JSON storage for this process only:", err.message);
    console.warn("Fix the MongoDB configuration and restart the backend to switch data sources. This process will not switch automatically.");
    return { mode: selectedDbMode };
  }
};

module.exports = connectDB;
module.exports.isMongoConnected = () => Boolean(isMongoConnected && mongoose.connection.readyState === 1);
module.exports.getSelectedMode = () => selectedDbMode;
module.exports.getMongoUri = getMongoUri;
module.exports.mockDb = mockDb;
