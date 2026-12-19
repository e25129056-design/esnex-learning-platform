import { useEffect, useMemo, useState } from "react";
import { ShieldAlert, ShieldCheck, Lock, AlertTriangle } from "lucide-react";

const WATERMARK_TILES = Array.from({ length: 18 }, (_, i) => i);

/**
 * Renders the proctored exam security layer over an active assessment:
 * 1. Subtle repeating diagonal watermark (student name/email + attempt ID + live clock)
 * 2. Instant blur/blackout shield when focus is lost or a screenshot shortcut is triggered
 * 3. Locked exit/back-button modal warning that forcing out auto-submits the attempt
 */
export default function ExamSecurityOverlay({
  active = false,
  studentLabel = "Student",
  attemptId = "",
  shielded = false,
  shieldReason = "",
  violationCount = 0,
  maxWarnings = 3,
  showExitModal = false,
  isForceSubmitting = false,
  onReturnToExam,
  onForceExitAndSubmit,
}) {
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  );

  useEffect(() => {
    if (!active) return undefined;
    const iv = setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      );
    }, 30000);
    return () => clearInterval(iv);
  }, [active]);

  const watermarkText = useMemo(() => {
    const shortAttempt = attemptId ? String(attemptId).slice(-6).toUpperCase() : "EXAM";
    return `${studentLabel}  •  #${shortAttempt}  •  ${clockText}`;
  }, [attemptId, clockText, studentLabel]);

  if (!active) return null;

  return (
    <>
      {/* Subtle repeating anti-screenshot / anti-recording watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none fixed inset-0 z-40 overflow-hidden grid grid-cols-2 sm:grid-cols-3 gap-12 p-6 opacity-[0.06] dark:opacity-[0.08]"
      >
        {WATERMARK_TILES.map((idx) => (
          <div
            key={idx}
            className="flex items-center justify-center -rotate-24 whitespace-nowrap text-xs sm:text-sm font-bold tracking-wider text-[#082B59] dark:text-white"
          >
            {watermarkText}
          </div>
        ))}
      </div>

      {/* Blur / Blackout shield on focus loss, fullscreen exit, or screenshot attempt */}
      {shielded && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="exam-shield-title"
          className="fixed inset-0 z-[120] bg-[#082B59]/95 backdrop-blur-2xl flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl p-8 text-center shadow-2xl space-y-5 border border-slate-200 dark:border-slate-700">
            <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2
                id="exam-shield-title"
                className="text-xl font-extrabold text-[#082B59] dark:text-white"
              >
                Exam Screen Protected
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {shieldReason ||
                  "Focus moved outside the assessment window. Your screen was hidden to protect exam integrity."}
              </p>
              <p className="text-xs font-semibold text-red-600 dark:text-red-400 tabular-nums pt-1">
                Security warnings recorded: {violationCount} / {maxWarnings}
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={onReturnToExam}
                className="btn-teal w-full py-3 justify-center"
              >
                <ShieldCheck className="w-4 h-4" />
                Return to Assessment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit / Back-Button Lock Warning Modal */}
      {showExitModal && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="exam-exit-title"
          className="fixed inset-0 z-[130] bg-[#082B59]/85 backdrop-blur-md flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl p-8 text-center shadow-2xl space-y-5 border border-slate-200 dark:border-slate-700">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2
                id="exam-exit-title"
                className="text-xl font-extrabold text-[#082B59] dark:text-white"
              >
                Assessment Is Locked
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                You cannot leave an active assessment once started. If you force your way
                out now, your current answers will be{" "}
                <strong className="text-red-600 dark:text-red-400">
                  submitted immediately
                </strong>{" "}
                and flagged for review.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={onReturnToExam}
                disabled={isForceSubmitting}
                className="btn-teal w-full py-3 justify-center"
              >
                <Lock className="w-4 h-4" />
                Stay &amp; Continue Assessment
              </button>
              <button
                type="button"
                onClick={onForceExitAndSubmit}
                disabled={isForceSubmitting}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-bold border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
              >
                {isForceSubmitting ? "Submitting Assessment..." : "Force Exit & Submit Now"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
