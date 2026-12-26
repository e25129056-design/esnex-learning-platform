import React, { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import OralAudioPlayer from "../components/OralAudioPlayer";
import ExamSecurityOverlay from "../components/ExamSecurityOverlay";
import FormattedExamText from "../components/FormattedExamText";
import useExamLockdown from "../hooks/useExamLockdown";
import { useAuth } from "../context/AuthContext";
import API from "../api/axios";
import { resolveMediaUrl } from "../utils/subjectAssets";
import { Clock, Save, Send, Lock, GraduationCap, AlertCircle } from "lucide-react";

const DEFAULT_TOTAL_QUESTIONS = 60;
const DURATION_SECONDS = 40 * 60;

function formatTimeLeft(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const m = Math.floor(safe / 60).toString().padStart(2, "0");
  const s = Math.floor(safe % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function getOptionValue(opt) {
  if (opt && typeof opt === "object") {
    return opt.id ?? opt.value ?? opt.label ?? opt.text ?? "";
  }
  return opt;
}

function getOptionLabel(opt) {
  if (opt && typeof opt === "object") {
    const key = opt.id || opt.label || "";
    const text = opt.text || opt.value || "";
    if (key && text && String(key).toLowerCase() !== String(text).toLowerCase()) {
      return `${String(key).toUpperCase()}. ${text}`;
    }
    return text || String(key);
  }
  if (typeof opt === "string" && opt.length <= 2) {
    return `${opt}. Option ${opt}`;
  }
  return String(opt);
}

function getExampleOptions(options) {
  if (!options) return [];
  if (Array.isArray(options)) {
    return options.map((opt, idx) => ({
      label: typeof opt === "object" ? opt.id || opt.label || String.fromCharCode(65 + idx) : String.fromCharCode(65 + idx),
      text: typeof opt === "object" ? opt.text || opt.value || "" : String(opt),
    }));
  }
  if (typeof options === "object") {
    return Object.entries(options).map(([label, text]) => ({
      label,
      text: String(text ?? ""),
    }));
  }
  return [];
}

export default function OralAssessment() {
  const { assessmentId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const studentLabel = user?.name || user?.fullName || user?.email || "ESNEX Student";
  const oralType = location?.state?.oralType || "wassce";

  const [questions, setQuestions] = useState([]);
  const [fullAudio, setFullAudio] = useState(location?.state?.fullAudio || null);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState({});
  const [attemptId, setAttemptId] = useState(null);
  const [timeLeft, setTimeLeft] = useState(DURATION_SECONDS);
  const [saveStatus, setSaveStatus] = useState("Ready");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState("");

  const answersRef = useRef({});
  const timeLeftRef = useRef(DURATION_SECONDS);
  const timerRef = useRef(null);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  useEffect(() => {
    let active = true;

    const restoreAttemptAnswers = (savedAnswers) => {
      if (!Array.isArray(savedAnswers) || !savedAnswers.length) return;
      const mapped = {};
      savedAnswers.forEach((a) => {
        if (typeof a?.questionIndex === "number" && a?.studentAnswer !== undefined) {
          mapped[a.questionIndex] = a.studentAnswer;
        }
      });
      if (Object.keys(mapped).length) {
        setAnswers(mapped);
        answersRef.current = mapped;
      }
    };

    const handleAuthError = (err) => {
      const status = err?.response?.status;
      if (status === 401) {
        navigate("/login", {
          replace: true,
          state: { from: `/assessment/${assessmentId}/oral` },
        });
        return;
      }
      if (status === 402) {
        navigate(`/assessment-payment/${assessmentId}`, { replace: true });
        return;
      }
      setAccessError(
        err?.response?.data?.message ||
          "You are not authorized to access this oral assessment right now."
      );
    };

    const init = async () => {
      setLoading(true);
      setAccessError("");

      const providedAttempt = location?.state?.attemptId;
      if (providedAttempt) {
        try {
          const res = await API.get(`/assessments/${providedAttempt}/resume`);
          if (!active) return;
          const attempt = res.data?.attempt || {};
          if (attempt.status && attempt.status !== "in-progress") {
            navigate(`/assessment/results/${providedAttempt}`, { replace: true });
            return;
          }
          setAttemptId(attempt._id || providedAttempt);
          if (typeof attempt.timeLeft === "number") {
            setTimeLeft(attempt.timeLeft);
          } else if (typeof location?.state?.timeLeft === "number") {
            setTimeLeft(location.state.timeLeft);
          }
          if (attempt.fullAudio) {
            setFullAudio(attempt.fullAudio);
          }
          const serverQuestions = Array.isArray(attempt.questions)
            ? attempt.questions
            : [];
          const fallbackStateQuestions = Array.isArray(location?.state?.questions)
            ? location.state.questions
            : [];
          setQuestions(serverQuestions.length ? serverQuestions : fallbackStateQuestions);
          restoreAttemptAnswers(attempt.answers);
        } catch (err) {
          if (!active) return;
          handleAuthError(err);
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      try {
        const res = await API.post(`/assessments/${assessmentId}/oral/start`, {
          oralType,
        });
        if (!active) return;
        const data = res.data || {};
        if (!data.attemptId) {
          setAccessError("Unable to initialize an authorized oral exam attempt.");
          return;
        }
        setAttemptId(data.attemptId);
        if (typeof data.timeLeft === "number") {
          setTimeLeft(data.timeLeft);
        }
        if (data.fullAudio) {
          setFullAudio(data.fullAudio);
        }
        setQuestions(Array.isArray(data.questions) ? data.questions : []);
      } catch (err) {
        if (!active) return;
        handleAuthError(err);
      } finally {
        if (active) setLoading(false);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, [assessmentId, location, navigate, oralType]);

  const totalQuestions = questions.length > 0 ? questions.length : DEFAULT_TOTAL_QUESTIONS;

  const handleSubmit = useCallback(async (opts = {}) => {
    if (!attemptId) return;
    setSaveStatus("Submitting...");
    try {
      await API.post(`/assessments/${attemptId}/submit`, {
        answers: answersRef.current,
        timeLeft: timeLeftRef.current,
        ...(opts?.autoSubmitted ? { autoSubmitted: true, reason: opts.reason } : {}),
      });
      setSaveStatus("Submitted");
      setSubmitted(true);
      navigate(`/assessment/results/${attemptId}`);
    } catch {
      setSaveStatus("Submit failed");
    }
  }, [attemptId, navigate]);

  const handleAutoSubmitted = useCallback(() => {
    setSaveStatus("Auto-submitted");
    setSubmitted(true);
    if (attemptId) {
      navigate(`/assessment/results/${attemptId}`);
    } else {
      navigate("/dashboard");
    }
  }, [attemptId, navigate]);

  const lockdown = useExamLockdown({
    active: Boolean(attemptId && !submitted && !accessError),
    attemptId,
    answersRef,
    timeLeftRef,
    submitEndpoint: attemptId ? `/assessments/${attemptId}/submit` : null,
    onAutoSubmitted: handleAutoSubmitted,
    onManualSubmit: (opts) => handleSubmit(opts),
  });

  useEffect(() => {
    if (!attemptId || submitted || accessError) return undefined;
    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(timerRef.current);
          handleSubmit();
          return 0;
        }
        return t - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [attemptId, submitted, accessError, handleSubmit]);

  useEffect(() => {
    if (!attemptId || submitted || accessError) return undefined;
    const iv = setInterval(() => {
      API.patch(`/assessments/${attemptId}/timeleft`, {
        timeLeft: timeLeftRef.current,
      }).catch(() => {});
    }, 10000);
    return () => clearInterval(iv);
  }, [attemptId, submitted, accessError]);

  const handleSelect = async (opt) => {
    if (!attemptId) return;
    const q = questions[current] || { questionId: current + 1 };
    const value = getOptionValue(opt);
    const newAnswers = { ...answers, [current]: value };
    setAnswers(newAnswers);
    answersRef.current = newAnswers;
    setSaveStatus("Saving...");

    try {
      await API.post(`/assessments/${attemptId}/answer`, {
        questionIndex: current,
        questionId: q.questionId || q.id || current + 1,
        answer: value,
      });
      setSaveStatus("Saved");
    } catch {
      setSaveStatus("Save failed");
    }
  };

  const goTo = (idx) =>
    setCurrent(Math.max(0, Math.min(totalQuestions - 1, idx)));

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#082B59] mx-auto" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            Loading your authorized oral assessment...
          </p>
        </div>
      </div>
    );
  }

  if (accessError || !attemptId) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="card max-w-md w-full p-8 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="text-xl font-bold text-[#082B59] dark:text-white">
            Assessment Access Required
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {accessError || "Please start this oral assessment through an authorized enrollment."}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate(`/assessment/${assessmentId}/oral`)}
              className="btn-outline px-5 py-2.5 text-sm"
            >
              Go Back
            </button>
            <button
              type="button"
              onClick={() => navigate("/assessments")}
              className="btn-primary px-5 py-2.5 text-sm"
            >
              View Assessments
            </button>
          </div>
        </div>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const progress = totalQuestions ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const currentQuestion = questions[current] || {
    id: current + 1,
    text: `Question ${current + 1}`,
    options: ["A", "B", "C", "D"],
  };
  const resolvedAudioSrc =
    oralType === "private"
      ? null
      : fullAudio
      ? resolveMediaUrl(fullAudio, "")
      : "/audio/english/oral/wassce/audio.mp3";

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col">
      <header className="bg-[#082B59] text-white sticky top-0 z-[60] shadow-md px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 bg-white/10 rounded-lg flex items-center justify-center text-[#F5B82E] shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold truncate">
                English Oral Assessment ({oralType === "private" ? "Private" : "WASSCE"})
              </h1>
              <p className="text-[11px] text-slate-300">
                Locked exam mode — do not leave this page
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={lockdown.requestExitModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition-colors shrink-0"
          >
            <Lock className="w-3.5 h-3.5 text-[#F5B82E]" />
            <span>Locked</span>
          </button>
        </div>
      </header>

      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 grid lg:grid-cols-[1.6fr_0.9fr] gap-6">
        <div className="space-y-6">
          <div className="card p-6 space-y-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>
                Question {current + 1} of {totalQuestions}
              </span>
              <span className="uppercase">
                Oral ({oralType === "private" ? "Private" : "WASSCE"})
              </span>
            </div>

            {resolvedAudioSrc && (
              <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <OralAudioPlayer
                  audioSrc={resolvedAudioSrc}
                  autoPlay={true}
                />
              </div>
            )}

            {(currentQuestion.sectionName || currentQuestion.sectionInstructions) && (
              <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                {currentQuestion.sectionName && (
                  <p className="text-xs font-bold uppercase tracking-wide text-[#08B7B0]">
                    {currentQuestion.sectionName}
                    {currentQuestion.sectionDescription
                      ? ` · ${currentQuestion.sectionDescription}`
                      : ""}
                  </p>
                )}
                {currentQuestion.sectionInstructions && (
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    <FormattedExamText text={currentQuestion.sectionInstructions} />
                  </p>
                )}
              </div>
            )}

            {currentQuestion.sectionExample && (
              <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-900/15 border border-amber-200/80 dark:border-amber-800/50 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                  Example
                </p>
                {currentQuestion.sectionExample.context && (
                  <p className="text-sm font-bold text-[#082B59] dark:text-white">
                    <FormattedExamText text={currentQuestion.sectionExample.context} />
                  </p>
                )}
                {getExampleOptions(currentQuestion.sectionExample.options).length > 0 && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700 dark:text-slate-200">
                    {getExampleOptions(currentQuestion.sectionExample.options).map((exOpt) => (
                      <span key={exOpt.label}>
                        <strong>{exOpt.label}.</strong>{" "}
                        <FormattedExamText text={exOpt.text} />
                      </span>
                    ))}
                  </div>
                )}
                {(currentQuestion.sectionExample.answer ||
                  currentQuestion.sectionExample.explanation) && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {currentQuestion.sectionExample.answer && (
                      <>
                        <strong>Answer: {currentQuestion.sectionExample.answer}.</strong>{" "}
                      </>
                    )}
                    {currentQuestion.sectionExample.explanation && (
                      <FormattedExamText text={currentQuestion.sectionExample.explanation} />
                    )}
                  </p>
                )}
              </div>
            )}

            {(() => {
              const promptText =
                currentQuestion.text ||
                currentQuestion.prompt ||
                `Question ${current + 1}`;
              const duplicatesInstruction =
                Boolean(currentQuestion.sectionInstructions) &&
                String(promptText).trim() ===
                  String(currentQuestion.sectionInstructions).trim();
              if (duplicatesInstruction) return null;
              return (
                <h2 className="text-lg sm:text-xl font-bold text-[#082B59] dark:text-white leading-relaxed">
                  <FormattedExamText text={promptText} />
                </h2>
              );
            })()}

            <div className="space-y-3">
              {(currentQuestion.options || ["A", "B", "C", "D"]).map((opt, i) => {
                const value = getOptionValue(opt);
                const selected = answers[current] === value;
                return (
                  <label
                    key={i}
                    className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-colors ${
                      selected
                        ? "border-[#08B7B0] bg-[#08B7B0]/10 text-[#082B59] dark:text-white"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`q-${current}`}
                      checked={selected}
                      onChange={() => handleSelect(opt)}
                      className="accent-[#08B7B0]"
                    />
                    <span className="font-medium text-sm">
                      <FormattedExamText text={getOptionLabel(opt)} />
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => goTo(current - 1)}
                disabled={current === 0}
                className="btn-outline px-4 py-2 text-xs disabled:opacity-40"
              >
                Previous
              </button>
              <button
                onClick={() => goTo(current + 1)}
                disabled={current >= totalQuestions - 1}
                className="btn-primary px-5 py-2 text-xs disabled:opacity-40"
              >
                Next
              </button>
              <div className="ml-auto flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Save className="w-3.5 h-3.5 text-[#08B7B0]" />
                <span>{saveStatus}</span>
              </div>
            </div>
          </div>
        </div>

        <aside className="sticky top-24 self-start">
          <div className="card p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Time Remaining</p>
                <p className="text-2xl font-extrabold text-[#082B59] dark:text-white font-mono tabular-nums">
                  {formatTimeLeft(timeLeft)}
                </p>
              </div>
              <Clock className="w-6 h-6 text-[#08B7B0]" />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold tabular-nums">
                <span className="text-slate-500 dark:text-slate-400">Answered</span>
                <span className="text-[#082B59] dark:text-white">
                  {answeredCount} / {totalQuestions}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#08B7B0] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Question Navigator
              </p>
              <div className="grid grid-cols-10 gap-1.5 tabular-nums">
                {Array.from({ length: totalQuestions }).map((_, idx) => {
                  const isCur = idx === current;
                  const isAns = Boolean(answers[idx]);
                  return (
                    <button
                      key={idx}
                      onClick={() => goTo(idx)}
                      className={`h-7 rounded text-[11px] font-bold transition-colors ${
                        isCur
                          ? "bg-[#082B59] text-white"
                          : isAns
                          ? "bg-[#08B7B0]/20 text-[#082B59] dark:text-[#08B7B0] border border-[#08B7B0]/40"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => handleSubmit()}
              className="btn-teal w-full py-2.5 text-xs justify-center"
            >
              <Send className="w-4 h-4" /> Submit Oral Exam
            </button>
          </div>
        </aside>
      </div>

      <ExamSecurityOverlay
        active={Boolean(attemptId && !submitted && !accessError)}
        studentLabel={studentLabel}
        attemptId={attemptId}
        shielded={lockdown.shielded}
        shieldReason={lockdown.shieldReason}
        violationCount={lockdown.violationCount}
        maxWarnings={lockdown.maxWarnings}
        showExitModal={lockdown.showExitModal}
        isForceSubmitting={lockdown.isForceSubmitting}
        onReturnToExam={lockdown.returnToExam}
        onForceExitAndSubmit={lockdown.forceExitAndSubmit}
      />
    </div>
  );
}
