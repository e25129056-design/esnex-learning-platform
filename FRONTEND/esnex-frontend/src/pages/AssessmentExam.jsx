import { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  Menu,
  X,
  Save,
  ArrowRight,
  GraduationCap,
  Lock,
} from "lucide-react";
import toast from "react-hot-toast";
import API from "../api/axios";
import { useAuth } from "../context/AuthContext";
import useExamLockdown from "../hooks/useExamLockdown";
import ExamSecurityOverlay from "../components/ExamSecurityOverlay";
import ObjectiveRenderer from "../components/renderers/ObjectiveRenderer";

export default function AssessmentExam() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const studentLabel = user?.name || user?.fullName || user?.email || "ESNEX Student";
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  const attemptId = window.location.pathname.split("/").pop();
  const mainScrollRef = useRef(null);
  const autoSaveTimerRef = useRef(null);
  const answersRef = useRef({});
  const timeLeftRef = useRef(0);
  const submittingRef = useRef(false);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  useEffect(() => {
    const buildInitialAnswers = (data) => {
      const initial = {};
      (data.questions || []).forEach((q) => {
        if (q.questionId) initial[q.questionId] = "";
        if (Array.isArray(q.questions)) {
          q.questions.forEach((sub) => {
            if (sub.questionId) initial[sub.questionId] = "";
          });
        }
      });
      (data.answers || []).forEach((answer) => {
        const qid = answer.questionId || answer.question?.questionId;
        if (qid) initial[String(qid)] = answer.studentAnswer || "";
      });
      return initial;
    };

    const loadAssessment = async () => {
      setLoading(true);
      try {
        const sessionData = sessionStorage.getItem("currentAssessment");
        if (sessionData) {
          const data = JSON.parse(sessionData);
          const initAns = buildInitialAnswers(data);
          setAttempt(data);
          setAnswers(initAns);
          answersRef.current = initAns;
          const t = Number(data.timeLeft || data.timeLimit * 60 || 3600);
          setTimeLeft(t);
          timeLeftRef.current = t;
          setLoading(false);
          return;
        }

        const res = await API.get(`/assessments/attempt/${attemptId}`);
        const data = res.data.attempt || res.data;
        const initAns = buildInitialAnswers(data);
        setAttempt(data);
        setAnswers(initAns);
        answersRef.current = initAns;
        const t = Number(data.timeLeft || 3600);
        setTimeLeft(t);
        timeLeftRef.current = t;
      } catch {
        setError("Unable to load assessment session. Please start again.");
      } finally {
        setLoading(false);
      }
    };

    loadAssessment();
  }, [attemptId]);

  const formatAnswersPayload = useCallback((raw) => {
    return Object.entries(raw || {}).map(([qid, val]) => ({
      questionId: qid,
      studentAnswer: val,
    }));
  }, []);

  const submitAssessment = useCallback(async (opts = {}) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true);
    try {
      const formattedAnswers = formatAnswersPayload(answersRef.current);

      const res = await API.post(`/assessments/submit/${attemptId}`, {
        answers: formattedAnswers,
        timeLeft: timeLeftRef.current,
        ...(opts?.autoSubmitted ? { autoSubmitted: true, reason: opts.reason } : {}),
      });

      if (res.data.success || res.data.attempt) {
        setIsSubmitted(true);
        if (opts?.autoSubmitted) {
          toast.error("Assessment was automatically submitted due to a lockdown/exit event.");
        } else if (res.data.markingPending) {
          toast.success(
            "Assessment submitted! AI marking is currently pending — you can retry on the results page.",
          );
        } else {
          toast.success("Assessment submitted successfully!");
        }
        navigate(`/assessment/results/${attemptId}`);
      } else {
        throw new Error(res.data.message || "Submission failed");
      }
    } catch (err) {
      submittingRef.current = false;
      const msg =
        err.response?.data?.message || err.message || "Submission failed. Please try again.";
      toast.error(msg);
      setLoading(false);
    }
  }, [attemptId, formatAnswersPayload, navigate]);

  const handleAutoSubmitted = useCallback(() => {
    submittingRef.current = true;
    setIsSubmitted(true);
    navigate(`/assessment/results/${attemptId}`);
  }, [attemptId, navigate]);

  const lockdown = useExamLockdown({
    active: Boolean(attempt && !error && !isSubmitted),
    attemptId,
    answersRef,
    timeLeftRef,
    formatAnswersForSubmit: formatAnswersPayload,
    submitEndpoint: `/assessments/submit/${attemptId}`,
    onAutoSubmitted: handleAutoSubmitted,
    onManualSubmit: (opts) => submitAssessment(opts),
  });

  useEffect(() => {
    if (attempt && !isSubmitted) {
      lockdown.enterFullScreen();
    }
  }, [Boolean(attempt), isSubmitted]);

  useEffect(() => {
    if (!attempt || timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          submitAssessment();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    const sync = setInterval(() => {
      API.patch(`/assessments/${attemptId}/timeleft`, {
        timeLeft: timeLeftRef.current,
      }).catch(() => {});
    }, 30000);
    return () => {
      clearInterval(timer);
      clearInterval(sync);
    };
  }, [attempt, attemptId, submitAssessment]);

  const handleAnswerChange = (qid, val) => {
    setAnswers((prev) => {
      const next = { ...prev, [qid]: val };
      answersRef.current = next;
      return next;
    });

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(async () => {
      try {
        await API.post(`/assessments/${attemptId}/answer`, {
          questionId: qid,
          answer: val,
          timeLeft: timeLeftRef.current,
        });
      } catch (err) {
        console.error("Auto-save failed", err);
      }
    }, 1500);
  };

  const formatTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  if (loading && !attempt) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#08B7B0] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            Loading examination...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="card p-8 max-w-md w-full text-center space-y-4">
          <h2 className="text-xl font-bold text-red-600">Session Unavailable</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">{error}</p>
          <button onClick={() => navigate("/assessments")} className="btn-primary w-full py-2.5">
            Back to Assessments
          </button>
        </div>
      </div>
    );
  }

  const questions = attempt?.questions || [];
  const answeredCount = Object.values(answers).filter((v) => v !== "").length;
  const progress = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col">
      {/* Header */}
      <header className="h-18 bg-[#082B59] text-white sticky top-0 z-[60] px-4 lg:px-8 py-3 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-4">
          <div className="w-9 h-9 bg-white/10 rounded-lg flex items-center justify-center text-[#F5B82E]">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold leading-tight">
              {attempt?.subject} Examination
            </h1>
            <p className="text-xs text-slate-300">
              {attempt?.partName || "Standard Assessment"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden md:flex flex-col items-end gap-1">
            <div className="flex items-center gap-2 text-xs text-slate-200 tabular-nums">
              <Save className="w-3.5 h-3.5 text-[#08B7B0]" />
              <span>
                {answeredCount} / {questions.length} Answered
              </span>
            </div>
            <div className="w-32 h-1.5 bg-white/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#08B7B0] transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div
            className={`flex items-center gap-2.5 px-4 py-2 rounded-xl border ${
              timeLeft < 300
                ? "bg-red-600/20 border-red-400 text-red-100"
                : "bg-white/10 border-white/15 text-white"
            }`}
          >
            <Clock className="w-4 h-4 text-[#08B7B0]" />
            <span className="text-lg font-bold font-mono tabular-nums">
              {formatTime(timeLeft)}
            </span>
          </div>

          <button
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            aria-label="Toggle question navigator"
            className="lg:hidden w-10 h-10 bg-white/10 rounded-lg flex items-center justify-center"
          >
            {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <main ref={mainScrollRef} className="flex-1 overflow-y-auto p-6 lg:p-10">
          <div className="max-w-4xl mx-auto space-y-8">
            {lockdown.violationCount > 0 && (
              <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-red-800 dark:text-red-300 text-sm">
                    Security Warning ({lockdown.violationCount}/{lockdown.maxWarnings})
                  </h4>
                  <p className="text-red-700 dark:text-red-400 text-xs mt-0.5">
                    Keep this window active. Copy/paste, screenshots, and leaving are blocked and trigger auto-submit.
                  </p>
                </div>
              </div>
            )}

            <ObjectiveRenderer
              questions={questions}
              answers={answers}
              onAnswerChange={handleAnswerChange}
            />

            <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center pb-12">
              <button
                type="button"
                onClick={lockdown.requestExitModal}
                className="btn-outline text-xs px-5 py-2.5"
              >
                <Lock className="w-3.5 h-3.5" /> Exit (Submits Exam)
              </button>
              <button
                onClick={() => setShowSubmitConfirm(true)}
                className="btn-teal text-xs px-7 py-3"
              >
                Submit Assessment <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </main>

        <aside
          className={`fixed inset-y-16 right-0 w-72 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 z-50 transform transition-transform lg:relative lg:inset-y-0 lg:translate-x-0 ${
            isSidebarOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="p-6 h-full flex flex-col justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">
                Question Overview
              </h3>
              <div className="grid grid-cols-5 gap-2 tabular-nums">
                {questions.map((q, i) => {
                  const answered = Boolean(answers[q.questionId]);
                  return (
                    <button
                      key={i}
                      onClick={() => {
                        const el = document.getElementById(`question-${q.questionId}`);
                        if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                      }}
                      className={`aspect-square rounded-lg text-xs font-bold transition-colors flex items-center justify-center ${
                        answered
                          ? "bg-[#08B7B0]/15 text-[#082B59] dark:text-[#08B7B0] border border-[#08B7B0]/40"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => setShowSubmitConfirm(true)}
              className="btn-primary w-full py-3 text-xs justify-center"
            >
              Finish & Submit
            </button>
          </div>
        </aside>
      </div>

      {showSubmitConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#082B59]/75 backdrop-blur-sm">
          <div className="card p-8 max-w-md w-full text-center space-y-6">
            <div className="w-16 h-16 bg-[#08B7B0]/15 text-[#08B7B0] rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-[#082B59] dark:text-white">
                Confirm Submission
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                You have answered{" "}
                <strong className="text-[#082B59] dark:text-white tabular-nums">
                  {answeredCount} / {questions.length}
                </strong>{" "}
                questions. Ready to submit for grading?
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={submitAssessment}
                disabled={loading}
                className="btn-teal w-full py-3 justify-center"
              >
                {loading ? "Submitting..." : "Yes, Submit Assessment"}
              </button>
              <button
                onClick={() => setShowSubmitConfirm(false)}
                className="btn-outline w-full py-2.5 justify-center text-xs"
              >
                Continue Reviewing
              </button>
            </div>
          </div>
        </div>
      )}

      <ExamSecurityOverlay
        active={Boolean(attempt && !error && !isSubmitted)}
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
