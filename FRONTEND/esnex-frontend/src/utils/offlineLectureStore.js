import API from "../api/axios";
import { isLoggedIn } from "./auth";

const DB_NAME = "esnex_offline_v1";
const DB_VERSION = 1;
const STORE_PACKAGES = "packages";
const STORE_SEGMENTS = "segments";
const STORE_KEYS = "keys";
const DEVICE_ID_STORAGE_KEY = "esnex_offline_device_id";
const CLOCK_ROLLBACK_TOLERANCE_MS = 5 * 60 * 1000;

export function getOrCreateDeviceId() {
  if (typeof window === "undefined") return "server-device";
  let existing;
  try {
    existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY) || "";
  } catch {
    existing = "";
  }
  if (existing && existing.length >= 8) return existing;
  const generated =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  try {
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
  } catch {
    // Fallback ephemeral ID if storage is blocked
  }
  return generated;
}

export function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRemainingDays(expiresAt, serverClockOffsetMs = 0) {
  const ms = new Date(expiresAt).getTime() - (Date.now() + Number(serverClockOffsetMs || 0));
  if (ms <= 0) return "Expired";
  const hours = Math.ceil(ms / (60 * 60 * 1000));
  if (hours < 24) return `${hours}h left`;
  const days = Math.ceil(hours / 24);
  return `${days}d left`;
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Offline storage (IndexedDB) is not supported in this browser."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PACKAGES)) {
        const pkgStore = db.createObjectStore(STORE_PACKAGES, { keyPath: "licenseId" });
        pkgStore.createIndex("courseId", "courseId", { unique: false });
        pkgStore.createIndex("courseLesson", ["courseId", "lessonId"], { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SEGMENTS)) {
        db.createObjectStore(STORE_SEGMENTS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_KEYS)) {
        db.createObjectStore(STORE_KEYS, { keyPath: "licenseId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Unable to open offline storage."));
  });
}

function reqToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction failed."));
    tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted."));
  });
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importNonExtractableKey(base64Key) {
  if (!window.crypto?.subtle) {
    throw new Error("WebCrypto encryption is not supported in this browser context (HTTPS required).");
  }
  const rawBytes = base64ToBytes(base64Key);
  try {
    return await window.crypto.subtle.importKey(
      "raw",
      rawBytes,
      { name: "AES-GCM", length: 256 },
      false, // Non-extractable: JS cannot call exportKey() on stored key
      ["decrypt"]
    );
  } finally {
    rawBytes.fill(0);
  }
}

async function decryptSegmentBuffer(packedBuffer, cryptoKey) {
  const view = new Uint8Array(packedBuffer);
  if (view.byteLength < 28) {
    throw new Error("Corrupted encrypted video segment.");
  }
  const iv = view.subarray(0, 12);
  const cipherWithTag = view.subarray(12);
  return window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    cryptoKey,
    cipherWithTag
  );
}

export async function listOfflineLectures() {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_PACKAGES, "readonly");
    const items = await reqToPromise(tx.objectStore(STORE_PACKAGES).getAll());
    db.close();
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export async function listOfflineLecturesForCourse(courseId) {
  const all = await listOfflineLectures();
  return all.filter((item) => String(item.courseId) === String(courseId));
}

export async function getOfflineLectureByCourseAndLesson(courseId, lessonId) {
  const all = await listOfflineLectures();
  return (
    all.find(
      (item) =>
        String(item.courseId) === String(courseId) &&
        String(item.lessonId) === String(lessonId)
    ) || null
  );
}

export async function deleteOfflineLecture(licenseId, { notifyServer = true } = {}) {
  const db = await openDb();
  let pkg;
  try {
    const readTx = db.transaction(STORE_PACKAGES, "readonly");
    pkg = await reqToPromise(readTx.objectStore(STORE_PACKAGES).get(String(licenseId)));
    const segCount = Number(pkg?.segmentCount || 0);

    const tx = db.transaction([STORE_PACKAGES, STORE_SEGMENTS, STORE_KEYS], "readwrite");
    tx.objectStore(STORE_PACKAGES).delete(String(licenseId));
    tx.objectStore(STORE_KEYS).delete(String(licenseId));
    const segStore = tx.objectStore(STORE_SEGMENTS);
    for (let i = 0; i < segCount; i += 1) {
      segStore.delete(`${licenseId}:${i}`);
    }
    await txDone(tx);
  } finally {
    db.close();
  }

  if (notifyServer && navigator.onLine && isLoggedIn()) {
    try {
      await API.delete(`/offline/licenses/${encodeURIComponent(licenseId)}`);
    } catch {
      // Best effort: local encrypted copy is already wiped.
    }
  }
}

export async function saveLectureOffline({
  courseId,
  courseTitle = "",
  lesson,
  lessonId,
  onProgress,
}) {
  if (!navigator.onLine) {
    throw new Error("Connect to the internet to save this lecture for offline viewing.");
  }
  if (!isLoggedIn()) {
    throw new Error("Please sign in to save lectures offline.");
  }

  try {
    if (navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // Non-fatal
  }

  const deviceId = getOrCreateDeviceId();
  onProgress?.({ percent: 2, label: "Verifying course access..." });

  const { data } = await API.post(
    `/offline/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/license`,
    { deviceId }
  );

  const license = data?.license;
  const contentKeyBase64 = data?.contentKey;
  if (!license?.licenseId || !contentKeyBase64) {
    throw new Error("Server did not return a valid offline playback license.");
  }

  const cryptoKey = await importNonExtractableKey(contentKeyBase64);
  const licenseId = String(license.licenseId);
  const segmentCount = Number(license.segmentCount || 0);
  if (segmentCount <= 0) {
    throw new Error("No video segments are available for offline saving.");
  }

  // Delete any prior local copy for the same course/lesson before writing new segments.
  const previous = await getOfflineLectureByCourseAndLesson(courseId, lessonId);
  if (previous && previous.licenseId !== licenseId) {
    await deleteOfflineLecture(previous.licenseId, { notifyServer: false });
  }

  const db = await openDb();
  let downloadedBytes = 0;

  try {
    // Save non-extractable key first.
    {
      const keyTx = db.transaction(STORE_KEYS, "readwrite");
      keyTx.objectStore(STORE_KEYS).put({ licenseId, key: cryptoKey });
      await txDone(keyTx);
    }

    for (let i = 0; i < segmentCount; i += 1) {
      const segRes = await API.get(
        `/offline/licenses/${encodeURIComponent(licenseId)}/segments/${i}`,
        {
          responseType: "arraybuffer",
          headers: { "x-esnex-device-id": deviceId },
        }
      );

      const encryptedBuffer = segRes.data;
      if (!encryptedBuffer || encryptedBuffer.byteLength < 28) {
        throw new Error(`Received invalid encrypted segment ${i + 1}.`);
      }

      const segTx = db.transaction(STORE_SEGMENTS, "readwrite");
      segTx.objectStore(STORE_SEGMENTS).put({
        id: `${licenseId}:${i}`,
        licenseId,
        index: i,
        data: encryptedBuffer,
      });
      await txDone(segTx);

      downloadedBytes += encryptedBuffer.byteLength;
      const percent = Math.min(99, Math.round(((i + 1) / segmentCount) * 95) + 3);
      onProgress?.({
        percent,
        label: `Saving encrypted segment ${i + 1} of ${segmentCount}...`,
      });
    }

    const serverTimeMs = new Date(license.serverTime || Date.now()).getTime();
    const serverClockOffsetMs = serverTimeMs - Date.now();

    // Non-PII package metadata only — NO student email, name, JWT auth token, or password.
    const pkg = {
      licenseId,
      courseId: String(courseId),
      lessonId: String(lessonId),
      courseTitle: String(courseTitle || ""),
      lessonTitle: String(lesson?.title || "Lecture"),
      duration: String(lesson?.duration || ""),
      packaging: license.packaging || "segmented-mp4",
      mimeType: license.mimeType || "video/mp4",
      codecs: license.codecs || "",
      segmentCount,
      totalBytes: downloadedBytes,
      issuedAt: license.issuedAt,
      expiresAt: license.expiresAt,
      lastVerifiedAt: license.lastVerifiedAt,
      lastSeenAt: serverTimeMs,
      serverClockOffsetMs,
      status: "active",
      licenseToken: license.licenseToken || "",
    };

    const pkgTx = db.transaction(STORE_PACKAGES, "readwrite");
    pkgTx.objectStore(STORE_PACKAGES).put(pkg);
    await txDone(pkgTx);

    onProgress?.({ percent: 100, label: "Saved securely for offline viewing." });
    return pkg;
  } catch (err) {
    // Roll back partial encrypted segments so no broken lecture stays on device.
    try {
      const cleanupTx = db.transaction([STORE_PACKAGES, STORE_SEGMENTS, STORE_KEYS], "readwrite");
      cleanupTx.objectStore(STORE_PACKAGES).delete(licenseId);
      cleanupTx.objectStore(STORE_KEYS).delete(licenseId);
      const segStore = cleanupTx.objectStore(STORE_SEGMENTS);
      for (let i = 0; i < segmentCount; i += 1) {
        segStore.delete(`${licenseId}:${i}`);
      }
      await txDone(cleanupTx);
    } catch {
      // Best-effort rollback
    }
    throw err;
  } finally {
    db.close();
  }
}

export async function checkOfflineAccess(pkg) {
  if (!pkg) {
    return { allowed: false, reason: "missing", message: "Lecture is not saved on this device." };
  }
  if (pkg.status !== "active") {
    return {
      allowed: false,
      reason: pkg.status || "revoked",
      message: "Offline access for this lecture is no longer active.",
    };
  }
  const effectiveNow = Date.now() + Number(pkg.serverClockOffsetMs || 0);
  if (pkg.lastSeenAt && effectiveNow + CLOCK_ROLLBACK_TOLERANCE_MS < Number(pkg.lastSeenAt)) {
    return {
      allowed: false,
      reason: "clock_tamper",
      message: "Device clock changed. Connect to the internet to verify your offline access.",
    };
  }
  const expiryMs = new Date(pkg.expiresAt).getTime();
  if (!Number.isFinite(expiryMs) || effectiveNow >= expiryMs) {
    return {
      allowed: false,
      reason: "expired",
      message: "Your 7-day offline access has expired. Connect to the internet to renew automatically.",
    };
  }

  // Update monotonic lastSeenAt
  try {
    const db = await openDb();
    const updated = { ...pkg, lastSeenAt: Math.max(Number(pkg.lastSeenAt || 0), effectiveNow) };
    const tx = db.transaction(STORE_PACKAGES, "readwrite");
    tx.objectStore(STORE_PACKAGES).put(updated);
    await txDone(tx);
    db.close();
  } catch {
    // Non-fatal
  }

  return {
    allowed: true,
    remainingMs: expiryMs - effectiveNow,
  };
}

export async function syncAndRenewOfflineLicenses() {
  if (!navigator.onLine || !isLoggedIn()) {
    return { skipped: true, renewed: [], removed: [] };
  }

  const packages = await listOfflineLectures();
  if (packages.length === 0) {
    return { skipped: false, renewed: [], removed: [] };
  }

  const deviceId = getOrCreateDeviceId();
  const { data } = await API.post("/offline/licenses/sync", {
    deviceId,
    licenseIds: packages.map((p) => p.licenseId),
  });

  const serverTimeMs = new Date(data?.serverTime || Date.now()).getTime();
  const serverClockOffsetMs = serverTimeMs - Date.now();
  const results = Array.isArray(data?.results) ? data.results : [];
  const renewed = [];
  const removed = [];

  for (const result of results) {
    const pkg = packages.find((p) => p.licenseId === String(result.licenseId));
    if (!pkg) continue;

    if (result.wipeLocal) {
      await deleteOfflineLecture(pkg.licenseId, { notifyServer: false });
      removed.push({
        licenseId: pkg.licenseId,
        lessonTitle: pkg.lessonTitle,
        reason: result.message || "Access revoked or expired.",
      });
    } else if (result.renewed && result.license) {
      const db = await openDb();
      const updated = {
        ...pkg,
        status: "active",
        expiresAt: result.license.expiresAt,
        lastVerifiedAt: result.license.lastVerifiedAt,
        lastSeenAt: serverTimeMs,
        serverClockOffsetMs,
        licenseToken: result.license.licenseToken || pkg.licenseToken,
      };
      const tx = db.transaction(STORE_PACKAGES, "readwrite");
      tx.objectStore(STORE_PACKAGES).put(updated);
      await txDone(tx);
      db.close();
      renewed.push(updated);
    }
  }

  return { skipped: false, renewed, removed };
}

/**
 * Decrypts encrypted segments from IndexedDB in memory and streams them into the <video> element.
 * Uses MediaSource Extensions for CMAF/fMP4 whenever supported, falling back to a short-lived
 * in-memory Blob URL revoked immediately on cleanup.
 */
export async function attachOfflinePlaybackToVideo({ videoEl, pkg }) {
  if (!videoEl || !pkg) {
    throw new Error("Video player or offline package is missing.");
  }

  const access = await checkOfflineAccess(pkg);
  if (!access.allowed) {
    const err = new Error(access.message);
    err.code = access.reason;
    throw err;
  }

  const db = await openDb();
  let cryptoKey;
  try {
    const keyTx = db.transaction(STORE_KEYS, "readonly");
    const keyEntry = await reqToPromise(keyTx.objectStore(STORE_KEYS).get(pkg.licenseId));
    cryptoKey = keyEntry?.key;
  } finally {
    db.close();
  }

  if (!cryptoKey) {
    throw new Error("Offline decryption key is unavailable. Please re-save this lecture online.");
  }

  const canUseMSE =
    pkg.packaging === "cmaf-fmp4" &&
    typeof window.MediaSource !== "undefined" &&
    window.MediaSource.isTypeSupported(pkg.mimeType);

  let objectUrl = "";
  let cancelled = false;

  const cleanup = () => {
    cancelled = true;
    try {
      videoEl.pause();
      videoEl.removeAttribute("src");
      videoEl.load();
    } catch {
      // ignore
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = "";
    }
  };

  if (canUseMSE) {
    const mediaSource = new window.MediaSource();
    objectUrl = URL.createObjectURL(mediaSource);
    videoEl.src = objectUrl;

    await new Promise((resolve, reject) => {
      mediaSource.addEventListener(
        "sourceopen",
        async () => {
          let segDb;
          try {
            const sourceBuffer = mediaSource.addSourceBuffer(pkg.mimeType);
            segDb = await openDb();
            for (let i = 0; i < pkg.segmentCount; i += 1) {
              if (cancelled) return;
              const tx = segDb.transaction(STORE_SEGMENTS, "readonly");
              const entry = await reqToPromise(tx.objectStore(STORE_SEGMENTS).get(`${pkg.licenseId}:${i}`));
              if (!entry?.data) {
                throw new Error(`Missing encrypted segment ${i + 1}. Please re-save this lecture.`);
              }
              const plainBuf = await decryptSegmentBuffer(entry.data, cryptoKey);
              if (cancelled) return;
              await new Promise((resAppend, rejAppend) => {
                const onEnd = () => {
                  sourceBuffer.removeEventListener("updateend", onEnd);
                  sourceBuffer.removeEventListener("error", onErr);
                  resAppend();
                };
                const onErr = (e) => {
                  sourceBuffer.removeEventListener("updateend", onEnd);
                  sourceBuffer.removeEventListener("error", onErr);
                  rejAppend(e);
                };
                sourceBuffer.addEventListener("updateend", onEnd);
                sourceBuffer.addEventListener("error", onErr);
                sourceBuffer.appendBuffer(plainBuf);
              });
            }
            if (!cancelled && mediaSource.readyState === "open") {
              mediaSource.endOfStream();
            }
            resolve();
          } catch (e) {
            reject(e);
          } finally {
            if (segDb) segDb.close();
          }
        },
        { once: true }
      );
    });

    return { mode: "mse-cmaf", cleanup };
  }

  // Fallback for segmented-mp4 or browsers without MSE codec support
  const plainChunks = [];
  const segDb = await openDb();
  try {
    for (let i = 0; i < pkg.segmentCount; i += 1) {
      const tx = segDb.transaction(STORE_SEGMENTS, "readonly");
      const entry = await reqToPromise(tx.objectStore(STORE_SEGMENTS).get(`${pkg.licenseId}:${i}`));
      if (!entry?.data) {
        throw new Error(`Missing encrypted segment ${i + 1}. Please re-save this lecture.`);
      }
      const plainBuf = await decryptSegmentBuffer(entry.data, cryptoKey);
      plainChunks.push(plainBuf);
    }
  } finally {
    segDb.close();
  }

  const blobType = (pkg.mimeType || "video/mp4").split(";")[0];
  const blob = new Blob(plainChunks, { type: blobType });
  objectUrl = URL.createObjectURL(blob);
  videoEl.src = objectUrl;
  return { mode: "memory-blob", cleanup };
}
