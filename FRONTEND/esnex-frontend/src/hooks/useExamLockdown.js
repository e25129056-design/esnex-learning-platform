import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import API from "../api/axios";
import { resolveApiBase } from "../api/apiBase";
import { getToken } from "../utils/auth";

const isEditableElement = (target) => {
  if (!target || typeof target.closest !== "function") return false;
  return Boolean(
    target.closest("input, textarea, [contenteditable='true'], [contenteditable='']")
  );
};

const isServerAttemptId = (attemptId) => {
  if (!attemptId) return false;
  const id = String(attemptId).trim();
  return id.length > 0 && !id.startsWith("local-");
};

const EVENT_MESSAGES = {
  "tab-switch": "Tab switching or leaving the exam window was detected.",
  "window-blur": "Focus moved outside the exam window.",
  "fullscreen-exit": "Full-screen exam mode was exited.",
  "copy-paste": "Copy, cut, paste, and drag actions are disabled during this exam.",
  "screenshot-attempt": "Screenshot, save, and print shortcuts are blocked during this exam.",
  "screen-record-attempt": "Screen capture was blocked during this exam.",
  "inspect-opened": "Developer tools and page inspection are blocked during this exam.",
  "force-exit": "Leaving the assessment forces immediate submission.",
};

/**
 * Enforces browser-level assessment lockdown while an attempt is active:
 * - Fullscreen entry & exit monitoring (iframe-safe)
 * - History back-button trap + Exit confirmation modal
 * - beforeunload warning + pagehide keepalive auto-submit with auth header
 * - Copy, cut, paste, drag, drop, right-click & text selection blocking
 * - Screenshot / Print / Save / DevTools shortcut blocking + clipboard clear
 * - Instant screen blackout/blur shield on focus loss or screenshot attempt
 * - getDisplayMedia capture guard (restored cleanly on unmount)
 * - Server-side violation reporting & auto-submit synchronization
 */
export default function useExamLockdown({
  active = false,
  attemptId = null,
  answersRef = null,
  timeLeftRef = null,
  formatAnswersForSubmit = null,
  submitEndpoint = null,
  onAutoSubmitted = null,
  onManualSubmit = null,
  maxWarnings = 3,
} = {}) {
  const [shielded, setShielded] = useState(false);
  const [shieldReason, setShieldReason] = useState("");
  const [violationCount, setViolationCount] = useState(0);
  const [maxWarningLimit, setMaxWarningLimit] = useState(maxWarnings);
  const [showExitModal, setShowExitModal] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isForceSubmitting, setIsForceSubmitting] = useState(false);

  const autoSubmittedRef = useRef(false);
  const enteredFullscreenRef = useRef(false);
  const historyGuardPushedRef = useRef(false);
  const lastEventAtRef = useRef({});
  const reportingRef = useRef(false);
  const shieldTimerRef = useRef(null);

  const getCurrentAnswersPayload = useCallback(() => {
    const rawAnswers = answersRef ? answersRef.current : [];
    if (typeof formatAnswersForSubmit === "function") {
      return formatAnswersForSubmit(rawAnswers);
    }
    return rawAnswers;
  }, [answersRef, formatAnswersForSubmit]);

  const enterFullScreen = useCallback(async () => {
    try {
      const el = document.documentElement;
      if (el?.requestFullscreen && !document.fullscreenElement) {
        await el.requestFullscreen();
      } else if (el?.webkitRequestFullscreen && !document.webkitFullscreenElement) {
        await el.webkitRequestFullscreen();
      }
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        enteredFullscreenRef.current = true;
        setIsFullscreen(true);
      }
    } catch {
      // Gracefully ignore when browser or iframe blocks fullscreen
    }
  }, []);

  const exitFullScreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      } else if (document.webkitFullscreenElement) {
        document.webkitExitFullscreen?.();
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }, []);

  const activateShield = useCallback((eventType, minDurationMs = 0) => {
    setShieldReason(
      EVENT_MESSAGES[eventType] || "Security alert detected during your assessment."
    );
    setShielded(true);
    if (shieldTimerRef.current) {
      clearTimeout(shieldTimerRef.current);
      shieldTimerRef.current = null;
    }
    if (minDurationMs > 0) {
      shieldTimerRef.current = setTimeout(() => {
        shieldTimerRef.current = null;
      }, minDurationMs);
    }
  }, []);

  const handleAutoSubmittedPayload = useCallback(
    (payload, eventType) => {
      if (autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      setShowExitModal(false);
      setShielded(false);
      exitFullScreen();
      const friendlyReason =
        eventType === "force-exit"
          ? "You left the assessment, so it was automatically submitted."
          : "A security rule was triggered, so your assessment was automatically submitted.";
      toast.error(friendlyReason, { duration: 6000 });
      if (typeof onAutoSubmitted === "function") {
        onAutoSubmitted(payload, eventType);
      }
    },
    [exitFullScreen, onAutoSubmitted]
  );

  const reportViolation = useCallback(
    async (eventType, { force = false, bypassThrottle = false } = {}) => {
      if (!active || autoSubmittedRef.current) return;

      const now = Date.now();
      const last = lastEventAtRef.current[eventType] || 0;
      const throttleMs = eventType === "window-blur" || eventType === "tab-switch" ? 1500 : 1200;
      if (!bypassThrottle && now - last < throttleMs) {
        return;
      }
      lastEventAtRef.current[eventType] = now;

      // Avoid double-counting simultaneous blur + visibilitychange in the same tick
      if (eventType === "window-blur" && now - (lastEventAtRef.current["tab-switch"] || 0) < 900) {
        return;
      }

      if (!isServerAttemptId(attemptId)) {
        setViolationCount((prev) => {
          const next = prev + 1;
          if (force || next >= maxWarnings) {
            if (typeof onManualSubmit === "function") {
              autoSubmittedRef.current = true;
              onManualSubmit({ autoSubmitted: true, reason: eventType });
            }
          }
          return next;
        });
        return;
      }

      if (reportingRef.current && !force) return;
      reportingRef.current = true;

      try {
        const res = await API.post(`/assessments/${attemptId}/tab-switch`, {
          event: eventType,
          answers: getCurrentAnswersPayload(),
          timeLeft: timeLeftRef ? timeLeftRef.current : 0,
          timestamp: new Date().toISOString(),
        });

        const data = res?.data || {};
        if (typeof data.maxWarnings === "number" && data.maxWarnings > 0) {
          setMaxWarningLimit(data.maxWarnings);
        }
        if (typeof data.warnings === "number") {
          setViolationCount(data.warnings);
        } else {
          setViolationCount((prev) => prev + 1);
        }

        if (data.attempt || data.alreadySubmitted || data.submitted === true) {
          handleAutoSubmittedPayload(data, eventType);
          return;
        }

        if (force && typeof onManualSubmit === "function") {
          autoSubmittedRef.current = true;
          onManualSubmit({ autoSubmitted: true, reason: eventType });
        } else if (EVENT_MESSAGES[eventType]) {
          const remaining =
            typeof data.remainingWarnings === "number" ? data.remainingWarnings : null;
          const suffix =
            remaining !== null
              ? ` (${remaining} warning${remaining === 1 ? "" : "s"} left before auto-submit)`
              : "";
          toast.error(`${EVENT_MESSAGES[eventType]}${suffix}`, { duration: 4500 });
        }
      } catch (err) {
        const status = err?.response?.status;
        if (status === 409) {
          handleAutoSubmittedPayload(
            err.response?.data || { alreadySubmitted: true },
            eventType
          );
          return;
        }
        // If forced exit failed on tab-switch endpoint, fall back to direct submit
        if (force && typeof onManualSubmit === "function") {
          autoSubmittedRef.current = true;
          onManualSubmit({ autoSubmitted: true, reason: eventType });
        }
      } finally {
        reportingRef.current = false;
      }
    },
    [
      active,
      attemptId,
      getCurrentAnswersPayload,
      handleAutoSubmittedPayload,
      maxWarnings,
      onManualSubmit,
      timeLeftRef,
    ]
  );

  const requestExitModal = useCallback(() => {
    if (!active || autoSubmittedRef.current) return;
    setShowExitModal(true);
  }, [active]);

  const dismissExitModal = useCallback(() => {
    setShowExitModal(false);
  }, []);

  const returnToExam = useCallback(() => {
    if (shieldTimerRef.current) {
      // Allow immediate return after user explicitly acknowledges shield
      clearTimeout(shieldTimerRef.current);
      shieldTimerRef.current = null;
    }
    setShielded(false);
    setShowExitModal(false);
    enterFullScreen();
  }, [enterFullScreen]);

  const forceExitAndSubmit = useCallback(async () => {
    if (autoSubmittedRef.current || isForceSubmitting) return;
    setIsForceSubmitting(true);
    try {
      await reportViolation("force-exit", { force: true, bypassThrottle: true });
    } finally {
      setIsForceSubmitting(false);
    }
  }, [isForceSubmitting, reportViolation]);

  // Reset guard state when a new attempt starts
  useEffect(() => {
    if (active) {
      autoSubmittedRef.current = false;
      enteredFullscreenRef.current = Boolean(
        document.fullscreenElement || document.webkitFullscreenElement
      );
      setIsFullscreen(enteredFullscreenRef.current);
    }
  }, [active, attemptId]);

  // Main lockdown listeners
  useEffect(() => {
    if (!active) {
      document.body.classList.remove("exam-locked");
      return undefined;
    }

    document.body.classList.add("exam-locked");

    // Push a history entry to trap the browser Back button
    if (!historyGuardPushedRef.current) {
      try {
        window.history.pushState(
          { ...(window.history.state || {}), esnexExamLock: true },
          "",
          window.location.href
        );
        historyGuardPushedRef.current = true;
      } catch {
        // Ignore history restrictions
      }
    }

    const handlePopState = () => {
      if (autoSubmittedRef.current) return;
      try {
        window.history.pushState(
          { ...(window.history.state || {}), esnexExamLock: true },
          "",
          window.location.href
        );
      } catch {
        // Ignore
      }
      setShowExitModal(true);
    };

    const handleBeforeUnload = (e) => {
      if (autoSubmittedRef.current) return;
      e.preventDefault();
      e.returnValue =
        "Leaving this assessment will automatically submit your answers.";
      return e.returnValue;
    };

    const handlePageHide = () => {
      if (autoSubmittedRef.current || !isServerAttemptId(attemptId)) return;
      autoSubmittedRef.current = true;

      try {
        const apiBase = resolveApiBase(
          String(import.meta.env.VITE_API_URL || "").trim(),
          import.meta.env.PROD
        );
        const path = submitEndpoint || `/assessments/${attemptId}/submit`;
        const fullUrl = `${apiBase}${path.startsWith("/") ? path : `/${path}`}`;
        const token = getToken();
        const body = JSON.stringify({
          answers: getCurrentAnswersPayload(),
          timeLeft: timeLeftRef ? timeLeftRef.current : 0,
          autoSubmitted: true,
          reason: "page-exit",
        });

        fetch(fullUrl, {
          method: "POST",
          keepalive: true,
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body,
        }).catch(() => {});
      } catch {
        // Best-effort keepalive submission
      }
    };

    const handleVisibilityChange = () => {
      if (autoSubmittedRef.current) return;
      if (document.visibilityState === "hidden") {
        activateShield("tab-switch");
        reportViolation("tab-switch");
      }
    };

    const handleWindowBlur = () => {
      if (autoSubmittedRef.current) return;
      setTimeout(() => {
        if (autoSubmittedRef.current) return;
        if (document.hasFocus()) return;
        activateShield("window-blur");
        reportViolation("window-blur");
      }, 150);
    };

    const handleFullscreenChange = () => {
      const nowFs = Boolean(
        document.fullscreenElement || document.webkitFullscreenElement
      );
      setIsFullscreen(nowFs);
      if (nowFs) {
        enteredFullscreenRef.current = true;
      } else if (enteredFullscreenRef.current && !autoSubmittedRef.current) {
        activateShield("fullscreen-exit");
        reportViolation("fullscreen-exit");
      }
    };

    const handleContextMenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleClipboardBlock = (e) => {
      e.preventDefault();
      e.stopPropagation();
      reportViolation("copy-paste");
    };

    const handleDragOrDrop = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleSelectStart = (e) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
    };

    const clearClipboardBestEffort = () => {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText("").catch(() => {});
        }
      } catch {
        // Clipboard permission denied — safe to ignore
      }
    };

    const handleKeyDown = (e) => {
      if (autoSubmittedRef.current) return;
      const key = String(e.key || "").toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      // PrintScreen / Screenshot capture shortcuts
      const isPrintScreen = key === "printscreen" || e.keyCode === 44;
      const isMacScreenshot = e.metaKey && e.shiftKey && ["3", "4", "5", "6"].includes(key);
      const isSnipShortcut = ctrlOrMeta && e.shiftKey && key === "s";
      const isPrintOrSave = ctrlOrMeta && (key === "p" || key === "s");

      if (isPrintScreen || isMacScreenshot || isSnipShortcut || isPrintOrSave) {
        e.preventDefault();
        e.stopPropagation();
        clearClipboardBestEffort();
        activateShield("screenshot-attempt", 3000);
        reportViolation("screenshot-attempt");
        return;
      }

      // DevTools / View Source shortcuts
      const isDevTools =
        key === "f12" ||
        (ctrlOrMeta && e.shiftKey && ["i", "j", "c"].includes(key)) ||
        (ctrlOrMeta && key === "u");

      if (isDevTools) {
        e.preventDefault();
        e.stopPropagation();
        activateShield("inspect-opened", 2500);
        reportViolation("inspect-opened");
        return;
      }

      // Copy / Cut / Paste shortcuts (also blocked inside editable fields)
      const isCopyPaste = ctrlOrMeta && ["c", "v", "x"].includes(key);
      if (isCopyPaste) {
        e.preventDefault();
        e.stopPropagation();
        reportViolation("copy-paste");
      }
    };

    const handleKeyUp = (e) => {
      const key = String(e.key || "").toLowerCase();
      if (key === "printscreen" || e.keyCode === 44) {
        clearClipboardBestEffort();
        activateShield("screenshot-attempt", 3000);
        reportViolation("screenshot-attempt");
      }
    };

    // Guard JS screen-recording / capture API while exam is active
    let originalGetDisplayMedia = null;
    const mediaDevices = typeof navigator !== "undefined" ? navigator.mediaDevices : null;
    if (mediaDevices && typeof mediaDevices.getDisplayMedia === "function") {
      originalGetDisplayMedia = mediaDevices.getDisplayMedia.bind(mediaDevices);
      try {
        mediaDevices.getDisplayMedia = async () => {
          activateShield("screen-record-attempt", 3000);
          reportViolation("screen-record-attempt");
          const err = new Error("Screen recording is disabled during an active assessment.");
          err.name = "NotAllowedError";
          throw err;
        };
      } catch {
        originalGetDisplayMedia = null;
      }
    }

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    document.addEventListener("contextmenu", handleContextMenu, true);
    document.addEventListener("copy", handleClipboardBlock, true);
    document.addEventListener("cut", handleClipboardBlock, true);
    document.addEventListener("paste", handleClipboardBlock, true);
    document.addEventListener("drop", handleDragOrDrop, true);
    document.addEventListener("dragstart", handleDragOrDrop, true);
    document.addEventListener("selectstart", handleSelectStart, true);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("keyup", handleKeyUp, true);

    return () => {
      document.body.classList.remove("exam-locked");
      historyGuardPushedRef.current = false;
      if (shieldTimerRef.current) {
        clearTimeout(shieldTimerRef.current);
        shieldTimerRef.current = null;
      }
      if (mediaDevices && originalGetDisplayMedia) {
        try {
          mediaDevices.getDisplayMedia = originalGetDisplayMedia;
        } catch {
          // Ignore restore errors
        }
      }
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      document.removeEventListener("contextmenu", handleContextMenu, true);
      document.removeEventListener("copy", handleClipboardBlock, true);
      document.removeEventListener("cut", handleClipboardBlock, true);
      document.removeEventListener("paste", handleClipboardBlock, true);
      document.removeEventListener("drop", handleDragOrDrop, true);
      document.removeEventListener("dragstart", handleDragOrDrop, true);
      document.removeEventListener("selectstart", handleSelectStart, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("keyup", handleKeyUp, true);
    };
  }, [
    active,
    activateShield,
    attemptId,
    getCurrentAnswersPayload,
    reportViolation,
    submitEndpoint,
    timeLeftRef,
  ]);

  return {
    shielded,
    shieldReason,
    violationCount,
    maxWarnings: maxWarningLimit,
    showExitModal,
    isFullscreen,
    isForceSubmitting,
    enterFullScreen,
    exitFullScreen,
    requestExitModal,
    dismissExitModal,
    returnToExam,
    forceExitAndSubmit,
    markSubmitted: useCallback(() => {
      autoSubmittedRef.current = true;
      setShielded(false);
      setShowExitModal(false);
      exitFullScreen();
    }, [exitFullScreen]),
  };
}
