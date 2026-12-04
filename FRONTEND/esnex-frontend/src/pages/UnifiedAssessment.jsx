import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Clock,
  CheckCircle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Save,
  Send,
  BookOpen,
  Info,
  ExternalLink,
  ShieldAlert,
  ArrowRight,
  Layers,
} from "lucide-react";
import toast from "react-hot-toast";
import API from "../api/axios";
import AssessmentAccessModal from "../components/AssessmentAccessModal";
import QuestionImages from "../components/QuestionImages";
import {
  getAssessmentPrice,
  isFreeAssessment,
} from "../utils/assessmentPricing";

/* =========================
   HELPERS
========================= */
const mapPartStringToCode = (partString) => {
  if (!partString || typeof partString !== "string") return null;
  const normalized = partString.trim().toLowerCase();
  if (
    normalized === "a" ||
    normalized.startsWith("part a") ||
    normalized.includes("objective")
  )
    return "A";
  if (
    normalized === "b" ||
    normalized.startsWith("part b") ||
    normalized.includes("theory")
  )
    return "B";
  if (
    normalized === "c" ||
    normalized.startsWith("part c") ||
    normalized.includes("oral")
  )
    return "C";
  if (
    normalized === "d" ||
    normalized.startsWith("part d") ||
    normalized.includes("practical")
  )
    return "D";
  return normalized.toUpperCase().slice(0, 1);
};

const getPartCounts = (assessmentData) => {
  const parts = Array.isArray(assessmentData?.parts)
    ? assessmentData.parts
    : [];
  return parts.reduce(
    (counts, part) => {
      const partType = (part.partType || part.type || "")
        .toString()
        .toLowerCase();
      const sectionQuestionCount = Array.isArray(part.sections)
        ? part.sections.reduce(
            (sum, section) => sum + (Number(section.questionCount) || 0),
            0,
          )
        : 0;
      const count =
        sectionQuestionCount ||
        Number(part.totalQuestions || part.questionCount || 0) ||
        0;
      if (partType === "objective") counts.objectiveCount += count;
      if (partType === "theory") counts.theoryCount += count;
      if (partType === "oral") counts.oralCount += count;
      if (partType === "practical") counts.practicalCount += count;
      return counts;
    },
    { objectiveCount: 0, theoryCount: 0, oralCount: 0, practicalCount: 0 },
  );
};

export default function UnifiedAssessment() {
  const {
    id: assessmentId,
    subject: subjectSlug,
    part: partCode,
  } = useParams();
  const navigate = useNavigate();

  /* =========================
     STATE
  ========================= */
  const [assessmentMeta, setAssessmentMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [started, setStarted] = useState(false);
  const [assessment, setAssessment] = useState([]); // Questions
  const [answers, setAnswers] = useState([]);
  const [timeLeft, setTimeLeft] = useState(0);
  const [attemptId, setAttemptId] = useState(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [isExpired, setIsExpired] = useState(false);
  const [submissionResult, setSubmissionResult] = useState(null);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [lastSavedTime, setLastSavedTime] = useState(null);

  // Selection States
  const [selectedPart, setSelectedPart] = useState("A");
  const [selectedEssayType, setSelectedEssayType] = useState(null);
  const [essayTypes, setEssayTypes] = useState([]);
  const [unavailableEssayTypes, setUnavailableEssayTypes] = useState([]);
  const [selectedOralMode, setSelectedOralMode] = useState("school");
  const [oralAudioUrl, setOralAudioUrl] = useState("");
  const [oralAudioActivated, setOralAudioActivated] = useState(false);
  const [oralAudioError, setOralAudioError] = useState("");
  const [oralAudioCurrentTime, setOralAudioCurrentTime] = useState(0);
  const [oralAudioDuration, setOralAudioDuration] = useState(0);
  const [showEssayModal, setShowEssayModal] = useState(false);

  const autoSaveTimerRef = useRef(null);
  const tabVisibilityRef = useRef(true);
  const oralAudioRef = useRef(null);
  const oralAudioActivationRef = useRef(false);
  const submissionGuardRef = useRef(false);

  const normalizedSubjectSlug = subjectSlug || assessmentMeta?.subject || "";
  const isEnglishSubject = ["english", "english language"].includes(
    String(normalizedSubjectSlug).trim().toLowerCase().replace(/-/g, " "),
  );
  const isSubjectMode = Boolean(subjectSlug);
  const isFree = isFreeAssessment(assessmentMeta);
  const assessmentPaid =
    assessmentMeta?.enrolled ||
    assessmentMeta?.accessGranted ||
    isFree ||
    false;

  const fetchEssayTypes = useCallback(async (subject) => {
    try {
      const res = await API.get(
        `/assessments/global/subject/${subject}/essay-types`,
      );
      setEssayTypes(res.data.types || res.data.essayTypes || []);
      setUnavailableEssayTypes(res.data.unavailableEssayTypes || []);
    } catch (err) {
      console.error("Failed to fetch essay types", err);
    }
  }, []);

  const formatTime = (sec) => {
    if (!sec) return "00:00";
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const handleAnswerAt = (questionIndex, val) => {
    const newAnswers = [...answers];
    newAnswers[questionIndex] = val;
    setAnswers(newAnswers);
    triggerAutoSave(newAnswers);
  };

  const triggerAutoSave = useCallback(
    (currentAnswers) => {
      if (!attemptId) return;

      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);

      autoSaveTimerRef.current = setTimeout(async () => {
        try {
          await API.patch(`/assessments/${attemptId}/timeleft`, {
            answers: currentAnswers,
            timeLeft: timeLeft,
          });
          setLastSavedTime(new Date());
        } catch (err) {
          console.error("Auto-save failed", err);
        }
      }, 2000); // Save every 2 seconds after last change
    },
    [attemptId, timeLeft],
  );

  const enterFullScreen = useCallback(() => {
    try {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen();
      }
    } catch (e) {
      // Fullscreen request failed or not supported
    }
  }, []);

  const exitFullScreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      }
    } catch (e) {
      // Exit fullscreen failed
    }
  }, []);

  const submitAssessment = useCallback(async () => {
    if (loading || submissionGuardRef.current) return;
    submissionGuardRef.current = true;
    setLoading(true);
    setStatusMessage("");

    try {
      // Validate that we have an attemptId and questions
      if (!attemptId) {
        throw new Error("No active assessment session found. Please restart.");
      }

      const res = await API.post(`/assessments/${attemptId}/submit`, {
        answers,
        timeLeft,
      });

      if (res.data.success || res.data.attempt) {
        setSubmissionResult(res.data);
        toast.success("Assessment submitted successfully!");
        exitFullScreen();
      } else {
        throw new Error(res.data.message || "Submission failed");
      }
    } catch (err) {
      submissionGuardRef.current = false;
      console.error("Submission failed", err);
      const msg =
        err.response?.data?.message ||
        err.message ||
        "Failed to submit. Please try again.";
      setStatusMessage(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setShowSubmitConfirm(false);
    }
  }, [loading, attemptId, answers, timeLeft, exitFullScreen]);

  const autoSubmit = useCallback(() => {
    submitAssessment();
  }, [submitAssessment]);

  const activateOralSchoolAudio = useCallback(async () => {
    if (!attemptId || oralAudioActivationRef.current) return;
    oralAudioActivationRef.current = true;
    try {
      const response = await API.post(`/assessments/${attemptId}/audio/start`);
      setOralAudioActivated(true);
      setTimeLeft(Number(response.data.timeLeft) || 0);
      setOralAudioError("");
    } catch (error) {
      oralAudioActivationRef.current = false;
      oralAudioRef.current?.pause();
      const message =
        error.response?.data?.message ||
        "Unable to activate Oral School audio.";
      setOralAudioError(message);
      setStatusMessage(message);
    }
  }, [attemptId]);

  const startAttempt = async () => {
    if (!acceptedRules) {
      toast.error("Please accept the exam protocols first.");
      return;
    }

    setLoading(true);
    setStatusMessage("");

    try {
      const useEnglishSubjectStart =
        isEnglishSubject && assessmentMeta?.type === "global";
      const endpoint =
        isSubjectMode || useEnglishSubjectStart
          ? `/assessments/global/subject/${subjectSlug || "english"}/start`
          : `/assessments/${assessmentId}/start`;

      const res = await API.post(endpoint, {
        selectedPart,
        essayType: selectedEssayType,
        oralMode: selectedOralMode,
        assessmentId: assessmentId || assessmentMeta?._id,
      });

      const data = res.data.attempt || res.data;
      setAttemptId(data._id);
      setAssessment(data.questions || []);
      setAnswers(new Array((data.questions || []).length).fill(""));
      setOralAudioUrl(data.fullAudio || res.data.fullAudio || "");
      setOralAudioActivated(
        selectedPart !== "C" || selectedOralMode !== "school",
      );
      oralAudioActivationRef.current = false;
      setOralAudioError("");
      setTimeLeft(
        Number(data.timeLeft) ||
          Number(data.audioDurationSeconds) ||
          (data.duration || assessmentMeta?.duration || 0) * 60,
      );
      setStarted(true);
      enterFullScreen();
      toast.success("Assessment started. Good luck!");
    } catch (err) {
      console.error("Failed to start assessment", err);
      setStatusMessage(
        err.response?.data?.message || "Unable to initialize assessment cycle.",
      );
      toast.error("Initialization failed.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (started && !submissionResult) {
        if (document.visibilityState === "hidden") {
          tabVisibilityRef.current = false;
          const newCount = tabSwitchCount + 1;
          setTabSwitchCount(newCount);

          // Record switch on backend
          API.post(`/assessments/${attemptId}/tab-switch`, {
            count: newCount,
            timestamp: new Date().toISOString(),
          }).catch(console.error);

          toast.error(
            "SECURITY ALERT: Tab switching detected. This incident has been logged.",
            {
              duration: 5000,
              icon: "⚠️",
            },
          );
        } else {
          tabVisibilityRef.current = true;
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [started, submissionResult, tabSwitchCount, attemptId]);

  useEffect(() => {
    if (
      !started ||
      selectedPart !== "C" ||
      selectedOralMode !== "school" ||
      oralAudioActivated ||
      !oralAudioUrl
    ) {
      return;
    }

    const audio = oralAudioRef.current;
    if (!audio) return;
    audio.load();
    audio.play().catch(() => {
      setOralAudioError(
        "Audio playback was blocked. Use Start Audio to begin the Oral School test.",
      );
    });
  }, [
    started,
    selectedPart,
    selectedOralMode,
    oralAudioActivated,
    oralAudioUrl,
  ]);

  /* =========================
     INITIAL FETCH
  ========================= */
  useEffect(() => {
    const fetchAssessment = async () => {
      setLoading(true);
      try {
        let res;
        if (isSubjectMode) {
          res = await API.get(
            `/assessments/global/subject/${subjectSlug}/with-parts`,
          );
        } else {
          res = await API.get(`/assessments/${assessmentId}`);
        }

        const data = res.data.assessment || res.data;
        setAssessmentMeta(data);

        // Auto-select part from URL or default
        const initialPart =
          mapPartStringToCode(partCode) || data?.allowedParts?.[0] || "A";
        setSelectedPart(initialPart);
      } catch (err) {
        console.error("Failed to fetch assessment", err);
        setStatusMessage(
          err.response?.data?.message || "Unable to load assessment details.",
        );
      } finally {
        setLoading(false);
      }
    };
    fetchAssessment();
  }, [assessmentId, subjectSlug, partCode, isSubjectMode, fetchEssayTypes]);

  useEffect(() => {
    if (
      selectedPart === "B" &&
      String(normalizedSubjectSlug).toLowerCase().includes("english")
    ) {
      fetchEssayTypes(subjectSlug || normalizedSubjectSlug);
    }
  }, [selectedPart, normalizedSubjectSlug, subjectSlug, fetchEssayTypes]);

  /* =========================
     TIMER LOGIC
  ========================= */
  useEffect(() => {
    let timer;
    const schoolAudioWaiting =
      selectedPart === "C" &&
      selectedOralMode === "school" &&
      !oralAudioActivated;
    if (started && timeLeft > 0 && !submissionResult && !schoolAudioWaiting) {
      timer = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            autoSubmit();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [
    started,
    timeLeft,
    submissionResult,
    autoSubmit,
    selectedPart,
    selectedOralMode,
    oralAudioActivated,
  ]);

  /* =========================
     RENDER HELPERS
  ========================= */
  const isEnglishTheorySession =
    started && selectedPart === "B" && isEnglishSubject;
  const englishTheoryGroups = {
    essay: assessment
      .map((question, index) => ({ question, index }))
      .filter(({ question }) => question.sectionName === "Essay Writing"),
    comprehension: assessment
      .map((question, index) => ({ question, index }))
      .filter(({ question }) => question.sectionName === "Comprehension"),
    summary: assessment
      .map((question, index) => ({ question, index }))
      .filter(({ question }) => question.sectionName === "Summary Writing"),
  };
  const answeredCount = Array.isArray(answers)
    ? answers.filter((a) => !isBlankAnswer(a)).length
    : 0;
  const progressPercent =
    assessment?.length > 0 ? (answeredCount / assessment.length) * 100 : 0;

  function isBlankAnswer(answer) {
    if (answer === null || answer === undefined) return true;
    if (typeof answer === "string") return answer.trim() === "";
    if (Array.isArray(answer))
      return answer.length === 0 || answer.every(isBlankAnswer);
    return false;
  }

  /* =========================
     SUB-COMPONENTS
  ========================= */

  if (loading && !started) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-foundation">
        <div className="relative w-20 h-20">
          <div className="absolute inset-0 border-4 border-primary/10 rounded-full"></div>
          <div className="absolute inset-0 border-4 border-primary rounded-full border-t-transparent animate-spin"></div>
        </div>
        <p className="mt-6 text-text-secondary font-medium animate-pulse uppercase tracking-[0.2em] text-[10px]">
          Synchronizing Exam Protocol...
        </p>
      </div>
    );
  }

  if (
    (!assessmentMeta || assessmentMeta.length === 0) &&
    !loading &&
    !started
  ) {
    return (
      <div className="min-h-screen bg-foundation flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 bg-error/10 rounded-[32px] flex items-center justify-center mb-8">
          <AlertCircle className="w-10 h-10 text-error" />
        </div>
        <h2 className="text-2xl font-black text-text-primary uppercase italic tracking-tightest">
          Assessment Not Found
        </h2>
        <p className="text-text-muted mt-2 mb-10 max-w-sm italic">
          The requested examination module could not be located in the neural
          grid. It may have been archived or decommissioned.
        </p>
        <button
          onClick={() => navigate("/assessments")}
          className="btn-primary py-4 px-10"
        >
          Return to Terminal
        </button>
      </div>
    );
  }

  // PRE-START VIEW
  if (!started) {
    return (
      <div className="min-h-screen bg-foundation pb-20 text-text-primary">
        {/* Simple Navbar */}
        <div className="bg-surface border-b border-border sticky top-0 z-50 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
            <button
              onClick={() => navigate(-1)}
              className="flex items-center gap-2 text-text-secondary hover:text-primary transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
              <span className="font-bold text-[10px] uppercase tracking-widest">
                Back
              </span>
            </button>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center text-white font-black">
                E
              </div>
              <span className="font-black text-text-primary tracking-tightest italic uppercase">
                ESNex <span className="text-primary">Learning</span>
              </span>
            </div>
            <div className="w-10"></div>
          </div>
        </div>

        <div className="max-w-4xl mx-auto px-4 mt-8">
          <div className="bg-surface rounded-[40px] border border-border shadow-2xl overflow-hidden raised-rim">
            {/* Hero Section */}
            <div className="p-10 border-b border-border bg-gradient-to-br from-primary/5 to-transparent">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
                <div>
                  <h1 className="text-4xl font-black text-text-primary tracking-tightest italic uppercase">
                    {assessmentMeta?.name}
                  </h1>
                  <div className="flex flex-wrap items-center gap-4 mt-4">
                    <span className="px-4 py-1 bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest rounded-lg border border-primary/20 italic">
                      {assessmentMeta?.subject}
                    </span>
                    <div className="flex items-center gap-2 text-text-secondary text-[10px] font-black uppercase tracking-widest italic">
                      <Clock className="w-4 h-4 text-primary" />
                      {assessmentMeta?.duration} Minutes
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <div className="text-right hidden sm:block">
                    <p className="text-[10px] text-text-muted uppercase tracking-[0.2em] font-black italic">
                      Domain Data
                    </p>
                    <p className="text-2xl font-black text-text-primary italic tracking-tightest">
                      {assessmentMeta?.totalQuestions || "--"} UNITS
                    </p>
                  </div>
                  <div className="w-px h-12 bg-border hidden sm:block"></div>
                  <div className="text-right">
                    <p className="text-[10px] text-text-muted uppercase tracking-[0.2em] font-black italic">
                      Access State
                    </p>
                    <div className="flex items-center gap-2 justify-end mt-1">
                      <div
                        className={`w-2 h-2 rounded-full ${assessmentPaid ? "bg-success animate-pulse" : "bg-warning"}`}
                      ></div>
                      <p className="text-[10px] font-black text-text-primary uppercase tracking-widest italic">
                        {assessmentPaid
                          ? "Authenticated"
                          : "Enrollment Required"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-10 grid md:grid-cols-2 gap-16">
              {/* Instructions */}
              <div className="space-y-8">
                <div className="flex items-center gap-3 text-text-primary font-black uppercase tracking-[0.2em] text-[10px] italic">
                  <BookOpen className="w-4 h-4 text-primary" />
                  Execution Protocols
                </div>
                <div className="space-y-6 text-text-secondary text-sm leading-relaxed italic font-medium">
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-indigo-600 text-xs">
                      1
                    </div>
                    <p>
                      Ensure you have a stable internet connection before
                      starting the assessment.
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-indigo-600 text-xs">
                      2
                    </div>
                    <p>
                      The timer starts immediately after you click the "Start
                      Assessment" button.
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-indigo-600 text-xs">
                      3
                    </div>
                    <p>
                      Tab switching or exiting full-screen mode may result in
                      automatic submission or warnings.
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-indigo-600 text-xs">
                      4
                    </div>
                    <p>
                      Your answers are auto-saved. If disconnected, you can
                      resume by re-entering the assessment.
                    </p>
                  </div>
                </div>

                {assessmentMeta?.instructions && (
                  <div className="mt-8 p-4 bg-slate-50 dark:bg-slate-950/50 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-2">
                      Subject Specifics
                    </p>
                    <p className="text-slate-700 dark:text-slate-300 text-sm italic">
                      {assessmentMeta.instructions}
                    </p>
                  </div>
                )}
              </div>

              {/* Start Configuration */}
              <div className="space-y-8">
                {assessmentPaid ? (
                  <div className="space-y-8">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xl font-black text-slate-900 dark:text-white uppercase italic tracking-tight">
                          Select Assessment Part
                        </h3>
                        {isFree && (
                          <span className="px-3 py-1 bg-green-50 dark:bg-green-900/30 text-[10px] font-black uppercase tracking-widest text-green-600 rounded-lg border border-green-100 dark:border-green-800 animate-pulse">
                            Free Access
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Choose the specific component you wish to attempt. Each
                        part is timed separately.
                      </p>

                      <div className="grid grid-cols-1 gap-4 mt-6">
                        {["A", "B", "C", "D"].map((code) => {
                          const assessmentPart = (
                            assessmentMeta?.parts || []
                          ).find(
                            (p) => mapPartStringToCode(p.partName) === code,
                          );
                          const isAvailable =
                            (assessmentMeta?.allowedParts || []).includes(
                              code,
                            ) || !!assessmentPart;
                          if (!isAvailable) return null;

                          const label =
                            code === "A"
                              ? "Objective"
                              : code === "B"
                                ? "Theory"
                                : code === "C"
                                  ? "Oral"
                                  : "Practical";
                          const partData = assessmentPart || {};
                          const qCount =
                            partData.totalQuestions ||
                            (partData.sections || []).reduce(
                              (sum, s) => sum + (s.questionCount || 0),
                              0,
                            );
                          const duration =
                            partData.duration || assessmentMeta?.duration || 0;

                          return (
                            <button
                              key={code}
                              onClick={() => setSelectedPart(code)}
                              className={`group relative p-6 rounded-[32px] border-2 transition-all text-left flex items-center justify-between overflow-hidden ${selectedPart === code ? "border-indigo-600 bg-indigo-50/30 dark:bg-indigo-950/20 shadow-lg shadow-indigo-600/10" : "border-slate-100 dark:border-slate-800 hover:border-slate-200 dark:hover:border-slate-700 bg-white dark:bg-slate-900"}`}
                            >
                              {selectedPart === code && (
                                <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-600/5 rounded-full -mr-16 -mt-16 blur-2xl"></div>
                              )}

                              <div className="flex items-center gap-6 relative z-10">
                                <div
                                  className={`w-14 h-14 rounded-2xl flex items-center justify-center font-black text-xl transition-all ${selectedPart === code ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 rotate-3" : "bg-slate-100 dark:bg-slate-800 text-slate-400 group-hover:bg-slate-200"}`}
                                >
                                  {code}
                                </div>
                                <div>
                                  <h4
                                    className={`text-lg font-black uppercase italic tracking-tight ${selectedPart === code ? "text-indigo-600" : "text-slate-900 dark:text-white"}`}
                                  >
                                    {label}
                                  </h4>
                                  <div className="flex items-center gap-4 mt-1">
                                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                      <Layers className="w-3 h-3" />
                                      {qCount} Questions
                                    </div>
                                    <div className="w-1 h-1 rounded-full bg-slate-200 dark:bg-slate-700"></div>
                                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                      <Clock className="w-3 h-3" />
                                      {duration}m
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${selectedPart === code ? "bg-indigo-600 text-white scale-100" : "bg-slate-50 dark:bg-slate-800 text-slate-300 scale-75 group-hover:scale-90"}`}
                              >
                                {selectedPart === code ? (
                                  <CheckCircle className="w-5 h-5" />
                                ) : (
                                  <ChevronRight className="w-5 h-5" />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Essay Type Selection for English Theory */}
                    {selectedPart === "B" &&
                      isEnglishSubject &&
                      essayTypes.length > 0 && (
                        <div className="space-y-3 animate-in fade-in slide-in-from-top-2">
                          <label className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider block">
                            Essay Selection
                          </label>
                          <select
                            value={selectedEssayType || ""}
                            onChange={(e) =>
                              setSelectedEssayType(e.target.value)
                            }
                            className="w-full px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-600 transition-all font-medium"
                          >
                            <option value="">
                              -- Select Essay Category --
                            </option>
                            {essayTypes.map((t) => (
                              <option key={t} value={t}>
                                {{
                                  letter: "Letter Writing",
                                  article: "Article Writing",
                                  story: "Story Writing",
                                  debate: "Debate",
                                }[t] || t}
                              </option>
                            ))}
                          </select>
                          {selectedEssayType &&
                            unavailableEssayTypes.includes(
                              selectedEssayType,
                            ) && (
                              <p className="text-sm text-amber-700 dark:text-amber-400">
                                This category has no question bank yet. Starting
                                it will return an availability error.
                              </p>
                            )}
                        </div>
                      )}

                    {selectedPart === "C" && isEnglishSubject && (
                      <div className="space-y-3">
                        <span className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider block">
                          Oral Mode
                        </span>
                        <div
                          className="grid grid-cols-2 gap-2"
                          role="group"
                          aria-label="Oral mode"
                        >
                          {[
                            { value: "school", label: "Oral School" },
                            { value: "private", label: "Oral Private" },
                          ].map((mode) => (
                            <button
                              key={mode.value}
                              type="button"
                              aria-pressed={selectedOralMode === mode.value}
                              onClick={() => setSelectedOralMode(mode.value)}
                              className={`px-4 py-3 rounded-xl border font-bold transition-colors ${selectedOralMode === mode.value ? "border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-300" : "border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"}`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {selectedOralMode === "school"
                            ? "The recording controls the assessment duration."
                            : "A countdown uses the duration configured for this assessment."}
                        </p>
                      </div>
                    )}

                    <div className="pt-4 space-y-6">
                      <label className="flex items-center gap-3 group cursor-pointer">
                        <div className="relative">
                          <input
                            type="checkbox"
                            checked={acceptedRules}
                            onChange={(e) => setAcceptedRules(e.target.checked)}
                            className="sr-only"
                          />
                          <div
                            className={`w-6 h-6 rounded-lg border-2 transition-all flex items-center justify-center ${acceptedRules ? "border-indigo-600 bg-indigo-600" : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 group-hover:border-indigo-300"}`}
                          >
                            {acceptedRules && (
                              <CheckCircle className="w-4 h-4 text-white" />
                            )}
                          </div>
                        </div>
                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                          I have read and agree to all exam protocols
                        </span>
                      </label>

                      {statusMessage && (
                        <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/50 rounded-xl flex items-center gap-2 text-rose-600 dark:text-rose-400 text-sm">
                          <AlertCircle className="w-4 h-4" />
                          {statusMessage}
                        </div>
                      )}

                      <button
                        onClick={startAttempt}
                        disabled={
                          loading ||
                          !acceptedRules ||
                          (selectedPart === "B" &&
                            isEnglishSubject &&
                            !selectedEssayType)
                        }
                        className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-2xl shadow-xl shadow-indigo-600/20 transition-all flex items-center justify-center gap-2 group"
                      >
                        {loading ? "Initializing..." : "Start Assessment"}
                        {!loading && (
                          <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 rounded-3xl bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-white dark:bg-slate-900 rounded-2xl flex items-center justify-center shadow-sm mb-4">
                      <ShieldAlert className="w-8 h-8 text-amber-500" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                      Authorization Required
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 mb-6">
                      You must be enrolled and have an active subscription to
                      attempt this assessment.
                    </p>
                    <div className="w-full p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between mb-8">
                      <span className="text-xs font-bold uppercase tracking-widest text-slate-400">
                        Access Fee
                      </span>
                      <span className="text-xl font-black text-indigo-600">
                        D{getAssessmentPrice(assessmentMeta).toLocaleString()}
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        navigate(`/payment/${assessmentMeta?._id}`)
                      }
                      className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl shadow-xl shadow-indigo-600/20 transition-all flex items-center justify-center gap-2"
                    >
                      Process Payment
                      <ExternalLink className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {showAccessModal && (
          <AssessmentAccessModal
            isOpen={showAccessModal}
            onClose={() => setShowAccessModal(false)}
            assessment={assessmentMeta}
          />
        )}
      </div>
    );
  }

  // EXAM STARTED VIEW
  if (submissionResult) {
    return (
      <div className="min-h-screen bg-white dark:bg-slate-950 flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-2xl mx-auto">
          <div className="w-24 h-24 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mb-8">
            <CheckCircle className="w-12 h-12 text-green-600" />
          </div>
          <h1 className="text-4xl font-black text-slate-900 dark:text-white tracking-tight">
            Examination Completed
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-4 text-lg">
            Your response has been securely recorded and submitted for grading.
          </p>

          <div className="grid grid-cols-2 gap-4 w-full mt-12">
            <div className="p-6 bg-slate-50 dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                Submission ID
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-1 break-all">
                {attemptId?.slice(-8).toUpperCase()}
              </p>
            </div>
            <div className="p-6 bg-slate-50 dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                Status
              </p>
              <p className="text-sm font-bold text-green-600 mt-1 uppercase tracking-wider">
                Success
              </p>
            </div>
          </div>

          <div className="mt-12 flex flex-col sm:flex-row gap-4 w-full">
            <button
              onClick={() => navigate(`/assessment/results/${attemptId}`)}
              className="flex-1 py-4 bg-indigo-600 text-white font-bold rounded-2xl shadow-xl shadow-indigo-600/20 hover:bg-indigo-700 transition-all flex items-center justify-center gap-2"
            >
              View Full Results
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => navigate("/results")}
              className="flex-1 py-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-bold rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
            >
              History Terminal
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col text-slate-900 dark:text-slate-100 selection:bg-indigo-100 dark:selection:bg-indigo-900/50">
      {/* PROFESSIONAL CBT HEADER */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 h-20 flex-shrink-0 sticky top-0 z-[60] shadow-sm px-4 lg:px-8">
        <div className="h-full max-w-full mx-auto flex items-center justify-between gap-4">
          {/* Header Left: Branding & Subject */}
          <div className="flex items-center gap-6 overflow-hidden">
            <div className="hidden sm:flex items-center gap-2.5">
              <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white font-black text-xl shadow-lg shadow-indigo-600/20">
                E
              </div>
              <div className="leading-none">
                <p className="text-xs font-black uppercase tracking-widest text-indigo-600">
                  ESNex Learning
                </p>
                <p className="text-[10px] font-bold text-slate-400 uppercase">
                  Technologies
                </p>
              </div>
            </div>
            <div className="w-px h-10 bg-slate-200 dark:bg-slate-800 hidden sm:block"></div>
            <div className="min-w-0">
              <h2 className="text-lg font-black tracking-tight truncate leading-tight uppercase italic">
                {assessmentMeta?.name}
              </h2>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-0.5 truncate">
                {assessmentMeta?.subject} —{" "}
                <span className="text-indigo-600">PART {selectedPart}</span>
              </p>
            </div>
          </div>

          {/* Header Right: Stats & Timer */}
          <div className="flex items-center gap-3 lg:gap-8 flex-shrink-0">
            {/* Progress Stats */}
            <div className="hidden md:flex flex-col items-end gap-1">
              <div className="flex items-center gap-3 text-[10px] font-black uppercase tracking-widest text-slate-500">
                <span>Progress</span>
                <span className="text-slate-900 dark:text-white">
                  {answeredCount} / {assessment.length}
                </span>
              </div>
              <div className="w-32 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-500 ease-out"
                  style={{ width: `${progressPercent}%` }}
                ></div>
              </div>
            </div>

            {/* Global Timer */}
            <div className="flex items-center gap-4">
              {started && lastSavedTime && (
                <div className="hidden sm:flex items-center gap-1.5 text-[9px] font-bold text-success uppercase tracking-widest bg-success/5 px-3 py-1 rounded-full border border-success/10">
                  <Save className="w-3 h-3" />
                  <span>
                    Saved{" "}
                    {lastSavedTime.toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                </div>
              )}

              <div
                className={`flex items-center gap-3 px-5 py-3 rounded-2xl border transition-all ${timeLeft < 300 ? "bg-rose-50 border-rose-200 dark:bg-rose-950/20 dark:border-rose-900/50 animate-pulse" : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-800"}`}
              >
                <Clock
                  className={`w-5 h-5 ${timeLeft < 300 ? "text-rose-600" : "text-indigo-600"}`}
                />
                <div className="leading-none">
                  <p
                    className={`text-xl font-black tabular-nums tracking-tighter ${timeLeft < 300 ? "text-rose-600" : "text-slate-900 dark:text-white"}`}
                  >
                    {formatTime(timeLeft)}
                  </p>
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">
                    Remaining
                  </p>
                </div>
              </div>
            </div>

          </div>
        </div>
      </header>

      <div className="flex-1 relative">
        {/* MAIN QUESTION AREA */}
        <main className="p-4 lg:p-10 scroll-smooth bg-white dark:bg-slate-950 transition-all">
          <div className="max-w-6xl mx-auto space-y-12">
            {selectedPart === "C" &&
              isEnglishSubject &&
              selectedOralMode === "school" && (
                <section className="max-w-3xl mx-auto w-full p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-4 mb-3">
                    <h2 className="font-bold text-slate-900 dark:text-white">
                      Oral School Audio
                    </h2>
                    <span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">
                      {formatTime(oralAudioCurrentTime)} /{" "}
                      {formatTime(oralAudioDuration)}
                    </span>
                  </div>
                  <progress
                    aria-label="Audio playback progress"
                    max={oralAudioDuration || 1}
                    value={Math.min(
                      oralAudioCurrentTime,
                      oralAudioDuration || 0,
                    )}
                    className="w-full h-2 accent-indigo-600"
                  />
                  <audio
                    ref={oralAudioRef}
                    src={oralAudioUrl || undefined}
                    preload="auto"
                    onLoadedMetadata={(event) =>
                      setOralAudioDuration(event.currentTarget.duration || 0)
                    }
                    onTimeUpdate={(event) =>
                      setOralAudioCurrentTime(
                        event.currentTarget.currentTime || 0,
                      )
                    }
                    onPlay={activateOralSchoolAudio}
                    onEnded={autoSubmit}
                    onError={() =>
                      setOralAudioError(
                        "The Oral School recording could not be loaded.",
                      )
                    }
                  />
                  {!oralAudioActivated && oralAudioUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        oralAudioRef.current
                          ?.play()
                          .catch(() =>
                            setOralAudioError(
                              "Unable to play the Oral School recording.",
                            ),
                          )
                      }
                      className="mt-3 px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold"
                    >
                      Start Audio
                    </button>
                  )}
                  {oralAudioError && (
                    <p role="alert" className="mt-3 text-sm text-rose-600">
                      {oralAudioError}
                    </p>
                  )}
                </section>
              )}

            {selectedPart === "C" &&
              isEnglishSubject &&
              selectedOralMode === "private" && (
                <p className="max-w-3xl mx-auto w-full text-sm text-slate-500 dark:text-slate-400">
                  Oral Private has no audio. The assessment uses its configured
                  countdown.
                </p>
              )}

            {isEnglishTheorySession ? (
              <div className="max-w-4xl mx-auto space-y-12 pb-12">
                <section className="space-y-6">
                  <h2 className="text-lg font-black uppercase text-indigo-600">
                    Part A · Essay Writing
                  </h2>
                  {englishTheoryGroups.essay.map(({ question, index }) => (
                    <article
                      key={question.questionId || index}
                      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:p-8"
                    >
                      <QuestionContent
                        question={question}
                        index={index}
                        total={assessment.length}
                        answer={answers[index]}
                        onAnswerChange={(value) =>
                          handleAnswerAt(index, value)
                        }
                      />
                    </article>
                  ))}
                </section>

                <section className="space-y-6 border-t border-slate-200 dark:border-slate-800 pt-10">
                  <h2 className="text-lg font-black uppercase text-indigo-600">
                    Part B · Comprehension
                  </h2>
                  {englishTheoryGroups.comprehension[0]?.question.passage && (
                    <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 whitespace-pre-wrap font-serif leading-relaxed">
                      {englishTheoryGroups.comprehension[0].question.passage}
                    </div>
                  )}
                  {englishTheoryGroups.comprehension.map(
                    ({ question, index }) => (
                      <article
                        key={question.questionId}
                        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:p-8"
                      >
                        <QuestionContent
                          question={question}
                          index={index}
                          total={assessment.length}
                          answer={answers[index]}
                          onAnswerChange={(value) =>
                            handleAnswerAt(index, value)
                          }
                        />
                      </article>
                    ),
                  )}
                </section>

                <section className="space-y-6 border-t border-slate-200 dark:border-slate-800 pt-10">
                  <h2 className="text-lg font-black uppercase text-indigo-600">
                    Part C · Summary Writing
                  </h2>
                  {englishTheoryGroups.summary[0]?.question.passage && (
                    <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 whitespace-pre-wrap font-serif leading-relaxed">
                      {englishTheoryGroups.summary[0].question.passage}
                    </div>
                  )}
                  {englishTheoryGroups.summary.map(({ question, index }) => (
                    <article
                      key={question.questionId}
                      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:p-8"
                    >
                      <QuestionContent
                        question={question}
                        index={index}
                        total={assessment.length}
                        answer={answers[index]}
                        onAnswerChange={(value) =>
                          handleAnswerAt(index, value)
                        }
                      />
                    </article>
                  ))}
                </section>
              </div>
            ) : (
              <div className="max-w-4xl mx-auto space-y-8 pb-12">
                {assessment.map((question, index) => {
                  const showPassage =
                    question.passage &&
                    question.passage !== assessment[index - 1]?.passage;

                  return (
                    <article
                      id={`assessment-question-${index + 1}`}
                      key={question.questionId || question.id || index}
                      className="scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:p-8"
                    >
                      {showPassage && (
                        <div className="mb-8 rounded-2xl bg-slate-50 p-6 dark:bg-slate-950/50">
                          <div className="mb-4 flex items-center gap-2">
                            <BookOpen className="h-5 w-5 text-indigo-600" />
                            <h3 className="text-sm font-black uppercase tracking-[0.2em] text-indigo-600">
                              Reading Passage
                            </h3>
                          </div>
                          <div className="whitespace-pre-wrap font-serif text-lg leading-relaxed text-slate-600 dark:text-slate-400">
                            {question.passage}
                          </div>
                        </div>
                      )}
                      <QuestionContent
                        question={question}
                        index={index}
                        total={assessment.length}
                        answer={answers[index]}
                        onAnswerChange={(value) =>
                          handleAnswerAt(index, value)
                        }
                      />
                    </article>
                  );
                })}
              </div>
            )}

            <div className="mx-auto flex max-w-4xl justify-end border-t border-slate-100 pb-12 pt-8 dark:border-slate-800">
              <button
                onClick={() => setShowSubmitConfirm(true)}
                className="flex items-center gap-2 rounded-2xl bg-green-600 px-10 py-4 font-bold text-white shadow-xl shadow-green-600/20 transition-all hover:bg-green-700"
              >
                Submit Assessment
                <Send className="h-5 w-5" />
              </button>
            </div>
          </div>
        </main>
      </div>

      {/* CONFIRM SUBMIT MODAL */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 lg:p-8">
          <div
            className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
            onClick={() => setShowSubmitConfirm(false)}
          ></div>
          <div className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-[40px] p-10 lg:p-12 relative shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="w-20 h-20 bg-indigo-50 dark:bg-indigo-900/30 rounded-full flex items-center justify-center mb-10 mx-auto">
              <Send className="w-10 h-10 text-indigo-600" />
            </div>
            <h3 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight text-center">
              Ready to Submit?
            </h3>
            <p className="text-slate-500 dark:text-slate-400 mt-4 text-center leading-relaxed">
              You have answered{" "}
              <span className="font-bold text-indigo-600">{answeredCount}</span>{" "}
              of{" "}
              <span className="font-bold text-indigo-600">
                {assessment.length}
              </span>{" "}
              questions.
              {assessment.length - answeredCount > 0 &&
                ` There are still ${assessment.length - answeredCount} unanswered questions.`}
            </p>

            <div className="mt-12 flex flex-col gap-3">
              <button
                onClick={submitAssessment}
                disabled={loading}
                className="w-full py-5 bg-green-600 text-white font-black uppercase tracking-[0.2em] text-sm rounded-[24px] shadow-2xl shadow-green-600/30 hover:bg-green-700 transition-all"
              >
                {loading ? "Submitting..." : "Yes, Submit Assessment"}
              </button>
              <button
                onClick={() => setShowSubmitConfirm(false)}
                className="w-full py-5 text-slate-400 hover:text-slate-900 dark:hover:text-white font-black uppercase tracking-[0.2em] text-sm transition-colors"
              >
                Wait, Go Back
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================
   SUB-COMPONENT: QUESTION CONTENT
========================= */
function QuestionContent({ question, index, total, answer, onAnswerChange }) {
  const isTheory =
    question?.type === "theory" ||
    question?.questionType === "theory" ||
    question?.type === "essay";
  const isSummary = question?.type === "summary";
  const options = useMemo(() => {
    if (!question?.options) return [];
    if (Array.isArray(question.options)) return question.options;
    return Object.values(question.options);
  }, [question]);

  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-4 text-[11px] font-black uppercase tracking-[0.3em] text-indigo-600">
          <span className="px-3 py-1 bg-indigo-50 dark:bg-indigo-900/40 rounded-lg">
            {question?.sectionName || `Question ${index + 1}`} · {index + 1} of{" "}
            {total}
          </span>
          {question?.points && <span>{question.points} Points</span>}
        </div>
        <h2 className="text-2xl lg:text-3xl font-bold text-slate-900 dark:text-white leading-tight mt-4">
          {question?.text ||
            question?.question ||
            question?.prompt ||
            "No question text available"}
        </h2>
        <QuestionImages
          image={question?.image}
          questionNumber={question?.number || index + 1}
        />
        {question?.instruction && (
          <div className="mt-4 flex items-start gap-2 text-slate-500 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
            <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <p className="text-sm">{question.instruction}</p>
          </div>
        )}
      </div>

      {/* Choice Questions */}
      {!isTheory && !isSummary && options.length > 0 && (
        <div className="grid gap-4">
          {options.map((opt, i) => {
            const letter = String.fromCharCode(65 + i);
            const isSelected = answer === letter || answer === opt;
            return (
              <button
                key={i}
                onClick={() => onAnswerChange(letter)}
                className={`
                  group flex items-center gap-6 p-6 rounded-3xl border-2 transition-all text-left relative overflow-hidden
                  ${
                    isSelected
                      ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30"
                      : "border-slate-100 dark:border-slate-800 hover:border-slate-200 dark:hover:border-slate-700 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md"
                  }
                `}
              >
                <div
                  className={`
                  flex-shrink-0 w-12 h-12 rounded-2xl border-2 flex items-center justify-center text-lg font-black transition-all
                  ${isSelected ? "bg-indigo-600 border-indigo-600 text-white scale-110 shadow-lg shadow-indigo-600/20" : "bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700 text-slate-400 group-hover:border-indigo-300 group-hover:text-indigo-600"}
                `}
                >
                  {letter}
                </div>
                <div
                  className={`text-lg font-medium transition-all ${isSelected ? "text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"}`}
                >
                  {opt}
                </div>
                {isSelected && (
                  <div className="absolute right-6 opacity-20 scale-150">
                    <CheckCircle className="w-12 h-12 text-indigo-600" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {!isTheory &&
        !isSummary &&
        question?.type === "oral" &&
        options.length === 0 && (
          <textarea
            value={answer || ""}
            onChange={(e) => onAnswerChange(e.target.value)}
            rows={3}
            placeholder="Enter your response..."
            className="w-full p-5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-600 outline-none"
          />
        )}

      {/* Theory / Essay Questions */}
      {isTheory && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Response Area
              </span>
              <div className="flex items-center gap-1.5 px-3 py-1 bg-green-50 dark:bg-green-950/30 rounded-full text-green-600 text-[10px] font-black tracking-widest border border-green-100 dark:border-green-900/50">
                <Save className="w-3 h-3" />
                AUTO-SAVING
              </div>
            </div>
            <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
              Word Count:{" "}
              <span
                className={
                  answer?.split(/\s+/).filter(Boolean).length >
                  (question.minWords || 450)
                    ? "text-green-600"
                    : "text-indigo-600"
                }
              >
                {answer?.split(/\s+/).filter(Boolean).length || 0}
              </span>
              {question.minWords && ` / ${question.minWords}`}
            </div>
          </div>
          <textarea
            value={answer || ""}
            onChange={(e) => onAnswerChange(e.target.value)}
            placeholder="Structure your answer clearly. Begin writing here..."
            className="w-full min-h-[400px] p-8 lg:p-12 rounded-[40px] bg-slate-50 dark:bg-slate-900 border-2 border-slate-100 dark:border-slate-800 focus:border-indigo-600 focus:bg-white dark:focus:bg-slate-900 outline-none transition-all text-lg lg:text-xl font-serif leading-relaxed placeholder:italic placeholder:opacity-40"
          ></textarea>
        </div>
      )}

      {question?.type === "comprehension" && (
        <div className="space-y-3">
          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            Your response
          </label>
          <textarea
            value={answer || ""}
            onChange={(e) => onAnswerChange(e.target.value)}
            rows={4}
            placeholder="Write your answer clearly..."
            className="w-full min-h-32 p-5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-600 outline-none transition-colors font-serif leading-relaxed"
          />
        </div>
      )}

      {/* Summary Questions (multiple points) */}
      {isSummary && (
        <div className="space-y-8">
          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            Summary response
          </label>
          <textarea
            value={answer || ""}
            onChange={(e) => onAnswerChange(e.target.value)}
            rows={8}
            placeholder="Write your summary response..."
            className="w-full min-h-64 p-6 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-600 outline-none transition-colors font-serif leading-relaxed"
          />
        </div>
      )}
    </div>
  );
}
