import React, { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import OralAudioPlayer from "../components/OralAudioPlayer";
import ExamSecurityOverlay from "../components/ExamSecurityOverlay";
import useExamLockdown from "../hooks/useExamLockdown";
import { useAuth } from "../context/AuthContext";
import API from "../api/axios";
import { Clock, Save, Send, Lock, GraduationCap } from "lucide-react";

const TOTAL_QUESTIONS = 60;
const DURATION_SECONDS = 40 * 60;

function formatTimeLeft(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, "0");
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export default function OralAssessment() {
  const { assessmentId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const studentLabel = user?.name || user?.fullName || user?.email || "ESNEX Student";
  const oralType = location?.state?.oralType || "wassce";

  const [questions, setQuestions] = useState([]);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState({});
  const [attemptId, setAttemptId] = useState(null);
  const [timeLeft, setTimeLeft] = useState(DURATION_SECONDS);
  const [saveStatus, setSaveStatus] = useState("Ready");
  const [submitted, setSubmitted] = useState(false);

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
    const qPath =
      oralType === "private"
        ? `/questions/english/oral/private/questions.json`
        : `/questions/english/oral/wassce/questions.json`;

    API.get(qPath)
      .then((r) => setQuestions(r.data || []))
      .catch(() =>
        setQuestions(
          Array.from({ length: TOTAL_QUESTIONS }, (_, i) => ({
            id: i + 1,
            text: `Question ${i + 1}`,
          }))
        )
      );

    const providedAttempt = location?.state?.attemptId;
    if (providedAttempt) {
      setAttemptId(providedAttempt);
      if (typeof location.state.timeLeft === "number") {
        setTimeLeft(location.state.timeLeft);
      }
      return;
    }

    const startAttempt = async () => {
      try {
        const res = await API.post(`/assessments/${assessmentId}/oral/start`, {
          oralType,
        });
        setAttemptId(res.data.attemptId || res.data.id || `local-${Date.now()}`);
        if (typeof res.data.timeLeft === "number") {
          setTimeLeft(res.data.timeLeft);
        }
      } catch {
        setAttemptId(`local-${Date.now()}`);
      }
    };
    startAttempt();
  }, [assessmentId, location, oralType]);

  const handleSubmit = useCallback(async (opts = {}) => {
    setSaveStatus("Submitting...");
    if (!attemptId) {
      setSaveStatus("Submitted (local)");
      setSubmitted(true);
      return;
    }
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
    if (attemptId && !String(attemptId).startsWith("local-")) {
      navigate(`/assessment/results/${attemptId}`);
    } else {
      navigate("/dashboard");
    }
  }, [attemptId, navigate]);

  const lockdown = useExamLockdown({
    active: Boolean(attemptId && !submitted),
    attemptId,
    answersRef,
    timeLeftRef,
    submitEndpoint: attemptId ? `/assessments/${attemptId}/submit` : null,
    onAutoSubmitted: handleAutoSubmitted,
    onManualSubmit: (opts) => handleSubmit(opts),
  });

  useEffect(() => {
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
  }, [handleSubmit]);

  useEffect(() => {
    const iv = setInterval(() => {
      if (!attemptId || String(attemptId).startsWith("local-")) return;
      API.patch(`/assessments/${attemptId}/timeleft`, {
        timeLeft: timeLeftRef.current,
      }).catch(() => {});
    }, 10000);
    return () => clearInterval(iv);
  }, [attemptId]);

  const handleSelect = async (opt) => {
    const q = questions[current] || { id: current + 1 };
    const newAnswers = { ...answers, [current]: opt };
    setAnswers(newAnswers);
    answersRef.current = newAnswers;
    setSaveStatus("Saving...");

    if (!attemptId) {
      setSaveStatus("Saved locally");
      return;
    }

    try {
      await API.post(`/assessments/${attemptId}/answer`, {
        questionIndex: current,
        questionId: q.id,
        answer: opt,
      });
      setSaveStatus("Saved");
    } catch {
      setSaveStatus("Save failed");
    }
  };

  const goTo = (idx) =>
    setCurrent(Math.max(0, Math.min(TOTAL_QUESTIONS - 1, idx)));

  const answeredCount = Object.keys(answers).length;
  const progress = Math.round((answeredCount / TOTAL_QUESTIONS) * 100);
  const currentQuestion = questions[current] || {
    id: current + 1,
    text: `Question ${current + 1}`,
    options: ["A", "B", "C", "D"],
  };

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
                Question {current + 1} of {TOTAL_QUESTIONS}
              </span>
              <span className="uppercase">
                Oral ({oralType === "private" ? "Private" : "WASSCE"})
              </span>
            </div>

            {oralType !== "private" && (
              <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <OralAudioPlayer
                  audioSrc={`/audio/english/oral/wassce/audio.mp3`}
                  autoPlay={true}
                />
              </div>
            )}

            <h2 className="text-lg sm:text-xl font-bold text-[#082B59] dark:text-white">
              {currentQuestion.text}
            </h2>

            <div className="space-y-3">
              {(currentQuestion.options || ["A", "B", "C", "D"]).map((opt, i) => {
                const selected = answers[current] === opt;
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
                      {typeof opt === "string" && opt.length <= 2
                        ? `${opt}. Option ${opt}`
                        : opt}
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
                disabled={current >= TOTAL_QUESTIONS - 1}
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
                  {answeredCount} / {TOTAL_QUESTIONS}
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
                {Array.from({ length: TOTAL_QUESTIONS }).map((_, idx) => {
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
        active={Boolean(attemptId && !submitted)}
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
