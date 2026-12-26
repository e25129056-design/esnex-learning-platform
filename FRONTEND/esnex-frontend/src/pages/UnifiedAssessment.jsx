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
  GraduationCap,
  Lock,
} from "lucide-react";
import toast from "react-hot-toast";
import API from "../api/axios";
import { useAuth } from "../context/AuthContext";
import useExamLockdown from "../hooks/useExamLockdown";
import ExamSecurityOverlay from "../components/ExamSecurityOverlay";
import AssessmentAccessModal from "../components/AssessmentAccessModal";
import QuestionImages from "../components/QuestionImages";
import QuestionDetails from "../components/QuestionDetails";
import FormattedExamText from "../components/FormattedExamText";
import {
  getAssessmentPrice,
  isFreeAssessment,
} from "../utils/assessmentPricing";
import { formatDalasi } from "../utils/subjectAssets";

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

const getPartCategory = (part, fallbackCode = "") => {
  const raw = String(
    part?.partType ||
      part?.type ||
      part?.partName ||
      part?.title ||
      fallbackCode ||
      "",
  )
    .trim()
    .toLowerCase();
  if (raw === "a" || raw.startsWith("part a") || raw.includes("objective")) {
    return "objective";
  }
  if (raw === "b" || raw.startsWith("part b") || raw.includes("theory")) {
    return "theory";
  }
  if (raw === "c" || raw.startsWith("part c") || raw.includes("oral")) {
    return "oral";
  }
  if (raw === "d" || raw.startsWith("part d") || raw.includes("practical")) {
    return "practical";
  }
  return "objective";
};

const CATEGORY_TO_CODE = {
  objective: "A",
  theory: "B",
  oral: "C",
  practical: "D",
};

const CATEGORY_LABELS = {
  objective: "Objective",
  theory: "Theory",
  oral: "Oral",
  practical: "Practical",
};

const DEFAULT_ESSAY_TYPES = ["letter", "story", "article", "debate"];

const ESSAY_TYPE_META = {
  letter: {
    label: "Letter Writing",
    hint: "Formal or informal letter",
  },
  story: {
    label: "Story Writing",
    hint: "Narrative composition",
  },
  article: {
    label: "Article Writing",
    hint: "Publication / editorial piece",
  },
  debate: {
    label: "Debate",
    hint: "Argumentative speech (for/against)",
  },
};

export default function UnifiedAssessment() {
  const {
    id: assessmentId,
    subject: subjectSlug,
    part: partCode,
  } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const studentLabel = user?.name || user?.fullName || user?.email || "ESNEX Student";

  /* =========================
     STATE
  ========================= */
  const [assessmentMeta, setAssessmentMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [started, setStarted] = useState(false);
  const [assessment, setAssessment] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [timeLeft, setTimeLeft] = useState(0);
  const [attemptId, setAttemptId] = useState(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [submissionResult, setSubmissionResult] = useState(null);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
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

  const autoSaveTimerRef = useRef(null);
  const oralAudioRef = useRef(null);
  const oralAudioActivationRef = useRef(false);
  const submissionGuardRef = useRef(false);
  const answersRef = useRef([]);
  const timeLeftRef = useRef(0);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  const normalizedSubjectSlug = subjectSlug || assessmentMeta?.subject || "";
  const normalizedSubjectLower = String(normalizedSubjectSlug)
    .trim()
    .toLowerCase()
    .replace(/-/g, " ");
  const isEnglishSubject =
    ["english", "english language", "oral english"].includes(normalizedSubjectLower) ||
    normalizedSubjectLower.includes("english");
  const isSubjectMode = Boolean(subjectSlug);
  const resolvedAssessmentId =
    assessmentId || assessmentMeta?._id || assessmentMeta?.assessmentId || "";
  const isFree = isFreeAssessment(assessmentMeta);
  const assessmentPaid =
    assessmentMeta?.enrolled || assessmentMeta?.accessGranted || isFree || false;

  const availableParts = useMemo(() => {
    const rawParts = Array.isArray(assessmentMeta?.parts)
      ? assessmentMeta.parts
      : [];
    const seenCodes = new Set();
    const mapped = [];

    if (rawParts.length > 0) {
      rawParts.forEach((part, idx) => {
        const category = getPartCategory(part);
        const code =
          CATEGORY_TO_CODE[category] ||
          mapPartStringToCode(part.partName || part.partType) ||
          String.fromCharCode(65 + idx);
        if (seenCodes.has(code)) return;
        seenCodes.add(code);

        const qCount =
          part.totalQuestions ||
          (part.sections || []).reduce(
            (sum, s) => sum + (Number(s.questionCount) || 0),
            0,
          );
        const duration = part.duration || assessmentMeta?.duration || 0;
        const isEssayCapable =
          category === "theory" &&
          (isEnglishSubject ||
            (part.sections || []).some((s) =>
              String(s.name || s.key || "")
                .toLowerCase()
                .includes("essay"),
            ));

        let subtitle =
          category === "objective"
            ? "Multiple-choice objective questions"
            : category === "practical"
            ? "Practical & written questions"
            : category === "oral"
            ? "Choose Oral WASSCE (with audio) or Oral Private (without audio)"
            : isEssayCapable
            ? "Choose 1 Essay (Letter, Story, Article, Debate) + Comprehension + Summary"
            : "Written theory questions";

        mapped.push({
          code,
          category,
          label: CATEGORY_LABELS[category] || part.partName || `Part ${code}`,
          partName: part.partName || CATEGORY_LABELS[category] || `Part ${code}`,
          subtitle,
          questionCount: qCount,
          duration,
          rawPart: part,
          isEssayCapable,
        });
      });
    } else if (Array.isArray(assessmentMeta?.allowedParts)) {
      assessmentMeta.allowedParts.forEach((rawCode) => {
        const code = mapPartStringToCode(rawCode) || String(rawCode).toUpperCase();
        if (seenCodes.has(code)) return;
        seenCodes.add(code);
        const category = getPartCategory(null, code);
        mapped.push({
          code,
          category,
          label: CATEGORY_LABELS[category] || `Part ${code}`,
          partName: CATEGORY_LABELS[category] || `Part ${code}`,
          subtitle:
            category === "oral"
              ? "Choose Oral WASSCE (with audio) or Oral Private (without audio)"
              : category === "theory" && isEnglishSubject
              ? "Choose 1 Essay + Comprehension + Summary"
              : `${CATEGORY_LABELS[category] || "Assessment"} component`,
          questionCount: assessmentMeta?.totalQuestions || 0,
          duration: assessmentMeta?.duration || 0,
          rawPart: null,
          isEssayCapable: category === "theory" && isEnglishSubject,
        });
      });
    }

    return mapped;
  }, [assessmentMeta, isEnglishSubject]);

  const selectedPartObj = useMemo(
    () =>
      availableParts.find((p) => p.code === selectedPart) ||
      availableParts[0] ||
      null,
    [availableParts, selectedPart],
  );
  const selectedPartCategory =
    selectedPartObj?.category || getPartCategory(null, selectedPart);
  const isTheorySelected =
    selectedPartCategory === "theory" || selectedPart === "B";
  const isOralSelected =
    selectedPartCategory === "oral" || selectedPart === "C";
  const isEssayTheorySelected =
    isTheorySelected &&
    Boolean(selectedPartObj?.isEssayCapable || isEnglishSubject);

  const fetchEssayTypes = useCallback(async (subject) => {
    try {
      const res = await API.get(
        `/assessments/global/subject/${subject}/essay-types`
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

  const triggerAutoSave = useCallback(
    (currentAnswers) => {
      if (!attemptId) return;

      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);

      autoSaveTimerRef.current = setTimeout(async () => {
        try {
          await API.patch(`/assessments/${attemptId}/timeleft`, {
            answers: currentAnswers,
            timeLeft: timeLeftRef.current,
          });
          setLastSavedTime(new Date());
        } catch (err) {
          console.error("Auto-save failed", err);
        }
      }, 2000);
    },
    [attemptId]
  );

  const handleAnswerAt = (questionIndex, val) => {
    setAnswers((prev) => {
      const newAnswers = [...prev];
      newAnswers[questionIndex] = val;
      answersRef.current = newAnswers;
      triggerAutoSave(newAnswers);
      return newAnswers;
    });
  };

  const handleAutoSubmitted = useCallback((payload, reason) => {
    submissionGuardRef.current = true;
    setShowSubmitConfirm(false);
    setSubmissionResult({
      ...payload,
      autoSubmitted: true,
      submissionReason: payload?.submissionReason || reason || "security-violation",
    });
  }, []);

  const submitAssessment = useCallback(async (opts = {}) => {
    if (loading || submissionGuardRef.current) return;
    submissionGuardRef.current = true;
    setLoading(true);
    setStatusMessage("");

    try {
      if (!attemptId) {
        throw new Error("No active assessment session found. Please restart.");
      }

      const res = await API.post(`/assessments/${attemptId}/submit`, {
        answers: answersRef.current,
        timeLeft: timeLeftRef.current,
        ...(opts?.autoSubmitted ? { autoSubmitted: true, reason: opts.reason } : {}),
      });

      if (res.data.success || res.data.attempt) {
        setSubmissionResult(res.data);
        toast.success(
          opts?.autoSubmitted
            ? "Assessment automatically submitted."
            : "Assessment submitted successfully!"
        );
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
  }, [loading, attemptId]);

  const lockdown = useExamLockdown({
    active: Boolean(started && !submissionResult),
    attemptId,
    answersRef,
    timeLeftRef,
    submitEndpoint: attemptId ? `/assessments/${attemptId}/submit` : null,
    onAutoSubmitted: handleAutoSubmitted,
    onManualSubmit: (opts) => submitAssessment(opts),
  });

  const { enterFullScreen, markSubmitted } = lockdown;

  useEffect(() => {
    if (submissionResult) {
      markSubmitted();
    }
  }, [submissionResult, markSubmitted]);

  const autoSubmit = useCallback(() => {
    submitAssessment();
  }, [submitAssessment]);

  const activateOralSchoolAudio = useCallback(async () => {
    if (!attemptId || oralAudioActivationRef.current) return;
    oralAudioActivationRef.current = true;
    try {
      const response = await API.post(`/assessments/${attemptId}/audio/start`);
      setOralAudioActivated(true);
      const t = Number(response.data.timeLeft) || 0;
      setTimeLeft(t);
      timeLeftRef.current = t;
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
      toast.error("Please accept the exam guidelines first.");
      return;
    }

    setLoading(true);
    setStatusMessage("");

    try {
      const endpoint = isSubjectMode
        ? `/assessments/global/subject/${subjectSlug || "english"}/start`
        : `/assessments/${resolvedAssessmentId}/start`;

      const res = await API.post(endpoint, {
        selectedPart: selectedPartObj?.code || selectedPart,
        partName: selectedPartObj?.rawPart?.partName || selectedPartObj?.partName,
        essayType: isEssayTheorySelected ? selectedEssayType : undefined,
        oralMode: isOralSelected ? selectedOralMode : undefined,
        assessmentId: resolvedAssessmentId,
      });

      const data = res.data.attempt || res.data;
      setAttemptId(data._id);
      const qList = data.questions || [];
      setAssessment(qList);
      const blankAnswers = new Array(qList.length).fill("");
      setAnswers(blankAnswers);
      answersRef.current = blankAnswers;
      setOralAudioUrl(data.fullAudio || res.data.fullAudio || "");
      setOralAudioActivated(
        !isOralSelected || selectedOralMode !== "school"
      );
      oralAudioActivationRef.current = false;
      setOralAudioError("");
      const initialTime =
        Number(data.timeLeft) ||
        Number(data.audioDurationSeconds) ||
        (data.duration || assessmentMeta?.duration || 0) * 60;
      setTimeLeft(initialTime);
      timeLeftRef.current = initialTime;
      setStarted(true);
      enterFullScreen();
      toast.success("Assessment started. Good luck!");
    } catch (err) {
      console.error("Failed to start assessment", err);
      const errData = err.response?.data || {};
      if (err.response?.status === 402 || errData.requiresPayment) {
        setAssessmentMeta((prev) => ({
          ...(prev || {}),
          _id: prev?._id || errData.assessmentId || resolvedAssessmentId,
          assessmentId: prev?.assessmentId || errData.assessmentId || resolvedAssessmentId,
          isFree: false,
          price: errData.price ?? prev?.price,
          enrolled: false,
          accessGranted: false,
        }));
        setStatusMessage(
          errData.message || "Please complete enrollment payment to start this assessment."
        );
        toast.error(errData.message || "Enrollment payment required to start.");
      } else {
        setStatusMessage(
          errData.message || "Unable to start assessment session."
        );
        toast.error("Unable to start assessment.");
      }
    } finally {
      setLoading(false);
    }
  };

  /* Visibility, blur, clipboard, screenshot, and exit lockdown are managed by useExamLockdown. */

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
        "Audio playback was blocked. Use Start Audio to begin the Oral School test."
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
            `/assessments/global/subject/${subjectSlug}/with-parts`
          );
        } else {
          res = await API.get(`/assessments/${assessmentId}`);
        }

        const data = res.data.assessment || res.data;
        setAssessmentMeta(data);

        const rawParts = Array.isArray(data?.parts) ? data.parts : [];
        const derivedCodes = rawParts.length
          ? rawParts.map(
              (p, idx) =>
                CATEGORY_TO_CODE[getPartCategory(p)] ||
                mapPartStringToCode(p.partName || p.partType) ||
                String.fromCharCode(65 + idx),
            )
          : data?.allowedParts || ["A"];
        const requestedCode = mapPartStringToCode(partCode);
        const initialPart =
          requestedCode && derivedCodes.includes(requestedCode)
            ? requestedCode
            : derivedCodes[0] || "A";
        setSelectedPart(initialPart);
      } catch (err) {
        console.error("Failed to fetch assessment", err);
        setStatusMessage(
          err.response?.data?.message || "Unable to load assessment details."
        );
      } finally {
        setLoading(false);
      }
    };
    fetchAssessment();
  }, [assessmentId, subjectSlug, partCode, isSubjectMode]);

  useEffect(() => {
    if (isEssayTheorySelected) {
      fetchEssayTypes(subjectSlug || normalizedSubjectSlug || "english");
    }
  }, [isEssayTheorySelected, normalizedSubjectSlug, subjectSlug, fetchEssayTypes]);

  /* =========================
     TIMER LOGIC
  ========================= */
  useEffect(() => {
    let timer;
    const schoolAudioWaiting =
      isOralSelected &&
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
    isOralSelected,
    selectedOralMode,
    oralAudioActivated,
  ]);

  /* =========================
     RENDER HELPERS
  ========================= */
  const hasEnglishTheorySections = assessment.some((q) =>
    ["Essay Writing", "Comprehension", "Summary Writing"].includes(
      q?.sectionName,
    ),
  );
  const isEnglishTheorySession =
    started && isTheorySelected && (isEssayTheorySelected || hasEnglishTheorySections);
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
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#F4F7FB] dark:bg-slate-950">
        <div className="w-12 h-12 border-4 border-[#08B7B0] border-t-transparent rounded-full animate-spin" />
        <p className="mt-4 text-sm font-semibold text-slate-600 dark:text-slate-300">
          Loading assessment...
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
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="card p-10 max-w-md w-full space-y-5">
          <div className="w-16 h-16 bg-red-50 dark:bg-red-900/20 rounded-2xl flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>
          <h2 className="text-2xl font-bold text-[#082B59] dark:text-white">
            Assessment Not Found
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            The requested examination module could not be located or is currently unavailable.
          </p>
          <button
            onClick={() => navigate("/assessments")}
            className="btn-primary w-full py-3 justify-center"
          >
            Return to Assessments
          </button>
        </div>
      </div>
    );
  }

  // PRE-START VIEW
  if (!started) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 pb-20">
        {/* Top Bar */}
        <header className="bg-[#082B59] text-white sticky top-0 z-50 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
            <button
              onClick={() => navigate(-1)}
              className="flex items-center gap-2 text-slate-200 hover:text-white transition-colors text-xs font-semibold"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-white/10 rounded-lg flex items-center justify-center text-[#F5B82E]">
                <GraduationCap className="w-4 h-4" />
              </div>
              <span className="font-extrabold tracking-tight text-sm">
                ESNEX <span className="text-[#08B7B0]">Learning</span>
              </span>
            </div>
            <div className="w-12" />
          </div>
        </header>

        <div className="max-w-5xl mx-auto px-4 mt-8">
          <div className="card overflow-hidden">
            {/* Hero Strip */}
            <div className="p-8 bg-[#082B59] text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#08B7B0] mb-1">
                  {assessmentMeta?.subject || "WASSCE Assessment"}
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
                  {assessmentMeta?.name}
                </h1>
                <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-slate-200 tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#08B7B0]" />
                    {assessmentMeta?.duration || 45} Minutes
                  </span>
                  {assessmentMeta?.totalQuestions && (
                    <span className="inline-flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-[#08B7B0]" />
                      {assessmentMeta.totalQuestions} Questions
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4 bg-white/10 px-4 py-3 rounded-xl">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-300">
                    Access Status
                  </p>
                  <p className="text-sm font-bold text-white">
                    {assessmentPaid ? "Access Active" : "Enrollment Required"}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-8 grid md:grid-cols-2 gap-10">
              {/* Guidelines */}
              <div className="space-y-6">
                <div className="flex items-center gap-2 text-[#082B59] dark:text-white font-bold text-base">
                  <BookOpen className="w-5 h-5 text-[#08B7B0]" />
                  Examination Guidelines
                </div>
                <div className="space-y-4 text-slate-600 dark:text-slate-300 text-sm leading-relaxed">
                  {[
                    "Ensure you have a stable internet connection before starting the assessment.",
                    "The countdown timer starts immediately once you select Start Assessment.",
                    "You are locked inside this assessment once started. Attempting to leave, close the page, or force exit will automatically submit your answers.",
                    "Copy, paste, right-click, printing, developer tools, and screenshot shortcuts are blocked and monitored during the examination.",
                    "Your responses are automatically saved as you answer.",
                  ].map((rule, idx) => (
                    <div key={idx} className="flex gap-3">
                      <div className="flex-shrink-0 w-6 h-6 rounded-full bg-[#082B59]/10 dark:bg-[#08B7B0]/20 flex items-center justify-center font-bold text-[#082B59] dark:text-[#08B7B0] text-xs tabular-nums">
                        {idx + 1}
                      </div>
                      <p>{rule}</p>
                    </div>
                  ))}
                </div>

                {assessmentMeta?.instructions && (
                  <div className="p-4 bg-[#F4F7FB] dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                    <p className="text-xs font-bold text-[#082B59] dark:text-[#08B7B0] uppercase tracking-wider mb-1">
                      Subject Instructions
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 text-sm">
                      {assessmentMeta.instructions}
                    </p>
                  </div>
                )}
              </div>

              {/* Start Configuration */}
              <div className="space-y-6">
                {assessmentPaid ? (
                  <div className="space-y-6">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                          Select Assessment Part
                        </h3>
                        {isFree && (
                          <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-900/20 text-xs font-semibold text-emerald-700 dark:text-emerald-400 rounded">
                            Free Access
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Choose the component you wish to attempt. Each part is timed independently.
                      </p>

                      <div className="grid grid-cols-1 gap-3">
                        {availableParts.map((partItem) => {
                          const isSelected = selectedPart === partItem.code;
                          return (
                            <button
                              key={partItem.code}
                              type="button"
                              onClick={() => {
                                setSelectedPart(partItem.code);
                                setStatusMessage("");
                              }}
                              className={`p-4 rounded-xl border-2 transition-all text-left flex items-center justify-between ${
                                isSelected
                                  ? "border-[#08B7B0] bg-[#08B7B0]/5 dark:bg-[#08B7B0]/10"
                                  : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900"
                              }`}
                            >
                              <div className="flex items-center gap-4 min-w-0">
                                <div
                                  className={`w-11 h-11 rounded-xl flex items-center justify-center font-extrabold text-base shrink-0 ${
                                    isSelected
                                      ? "bg-[#082B59] text-white"
                                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                                  }`}
                                >
                                  {partItem.code}
                                </div>
                                <div className="min-w-0">
                                  <h4 className="text-base font-bold text-[#082B59] dark:text-white">
                                    Part {partItem.code} — {partItem.label}
                                  </h4>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {partItem.subtitle}
                                  </p>
                                  <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                                    {partItem.questionCount > 0 && (
                                      <>
                                        <span>{partItem.questionCount} Questions</span>
                                        <span>•</span>
                                      </>
                                    )}
                                    <span>{partItem.duration} mins</span>
                                  </div>
                                </div>
                              </div>
                              <div
                                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ml-2 ${
                                  isSelected
                                    ? "bg-[#08B7B0] text-white"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                                }`}
                              >
                                {isSelected ? (
                                  <CheckCircle className="w-4 h-4" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Essay Type Selection for Theory (English / Essay-enabled) */}
                    {isEssayTheorySelected && (
                      <div className="space-y-3 p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                        <div>
                          <span className="text-xs font-bold text-[#082B59] dark:text-white uppercase tracking-wider block">
                            Choose 1 Essay Type for Theory
                          </span>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Select one essay question type below. Comprehension and Summary Writing are automatically included with your Theory test.
                          </p>
                        </div>

                        <div
                          className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                          role="group"
                          aria-label="Essay category"
                        >
                          {(essayTypes.length > 0 ? essayTypes : DEFAULT_ESSAY_TYPES).map(
                            (t) => {
                              const meta = ESSAY_TYPE_META[t] || {
                                label: t,
                                hint: "Essay question",
                              };
                              const active = selectedEssayType === t;
                              return (
                                <button
                                  key={t}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => setSelectedEssayType(t)}
                                  className={`p-3 rounded-xl border-2 text-left transition-all ${
                                    active
                                      ? "border-[#08B7B0] bg-white dark:bg-slate-900 shadow-sm"
                                      : "border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 hover:border-slate-300"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-sm font-bold text-[#082B59] dark:text-white">
                                      {meta.label}
                                    </span>
                                    {active && (
                                      <CheckCircle className="w-4 h-4 text-[#08B7B0] shrink-0" />
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {meta.hint}
                                  </p>
                                </button>
                              );
                            },
                          )}
                        </div>

                        <div className="text-xs font-medium text-[#082B59] dark:text-[#08B7B0] bg-white dark:bg-slate-900 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
                          Theory Structure: 1 Selected Essay + Comprehension + Summary Writing
                        </div>

                        {selectedEssayType &&
                          unavailableEssayTypes.includes(selectedEssayType) && (
                            <p className="text-xs text-amber-700 dark:text-amber-400">
                              This category currently has no question bank available.
                            </p>
                          )}
                      </div>
                    )}

                    {/* Oral Candidate Mode Selection */}
                    {isOralSelected && (
                      <div className="space-y-3 p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                        <div>
                          <span className="text-xs font-bold text-[#082B59] dark:text-white uppercase tracking-wider block">
                            Select Oral Mode
                          </span>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Choose whether to take Oral WASSCE (with audio) or Oral Private (without audio).
                          </p>
                        </div>

                        <div
                          className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                          role="group"
                          aria-label="Oral mode"
                        >
                          {[
                            {
                              value: "school",
                              label: "Oral WASSCE (With Audio)",
                              desc: "Includes audio recording; audio controls exam pacing.",
                            },
                            {
                              value: "private",
                              label: "Oral Private (Without Audio)",
                              desc: "Text-based oral questions using the countdown timer.",
                            },
                          ].map((mode) => {
                            const active = selectedOralMode === mode.value;
                            return (
                              <button
                                key={mode.value}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setSelectedOralMode(mode.value)}
                                className={`p-3 rounded-xl border-2 text-left transition-all ${
                                  active
                                    ? "border-[#08B7B0] bg-white dark:bg-slate-900 shadow-sm"
                                    : "border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 hover:border-slate-300"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-sm font-bold text-[#082B59] dark:text-white">
                                    {mode.label}
                                  </span>
                                  {active && (
                                    <CheckCircle className="w-4 h-4 text-[#08B7B0] shrink-0" />
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {mode.desc}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="pt-2 space-y-4">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={acceptedRules}
                          onChange={(e) => setAcceptedRules(e.target.checked)}
                          className="w-4 h-4 accent-[#08B7B0] rounded"
                        />
                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                          I have read and agree to all examination guidelines
                        </span>
                      </label>

                      {statusMessage && (
                        <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl flex items-center gap-2 text-red-700 dark:text-red-300 text-xs">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          {statusMessage}
                        </div>
                      )}

                      <button
                        onClick={startAttempt}
                        disabled={
                          loading ||
                          !acceptedRules ||
                          (isEssayTheorySelected && !selectedEssayType)
                        }
                        className="btn-teal w-full py-3.5 justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {loading ? "Starting Assessment..." : "Start Assessment"}
                        {!loading && <ArrowRight className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 rounded-2xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col items-center text-center space-y-4">
                    <div className="w-14 h-14 bg-white dark:bg-slate-900 rounded-2xl flex items-center justify-center shadow-sm">
                      <ShieldAlert className="w-7 h-7 text-[#F5B82E]" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                        Enrollment Required
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                        Activate your 30-day assessment pass to unlock all WASSCE subjects and grading.
                      </p>
                    </div>
                    <div className="w-full p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between tabular-nums">
                      <span className="text-xs font-semibold text-slate-500">Access Fee</span>
                      <span className="text-xl font-extrabold text-[#082B59] dark:text-white">
                        {formatDalasi(getAssessmentPrice(assessmentMeta))}
                      </span>
                    </div>
                    <button
                      onClick={() => navigate(`/payment/${resolvedAssessmentId}`)}
                      disabled={!resolvedAssessmentId}
                      className="btn-primary w-full py-3 justify-center disabled:opacity-50"
                    >
                      Proceed to Payment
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

  // SUBMISSION COMPLETED VIEW
  if (submissionResult) {
    const isPending = Boolean(submissionResult?.markingPending);
    const obtained =
      submissionResult?.obtainedMarks ?? submissionResult?.attempt?.obtainedMarks ?? null;
    const total =
      submissionResult?.totalMarks ?? submissionResult?.attempt?.totalMarks ?? null;
    const pct =
      submissionResult?.percentage ?? submissionResult?.attempt?.percentage ?? null;
    const grade = submissionResult?.grade ?? submissionResult?.attempt?.grade ?? null;
    const correctCount =
      submissionResult?.correct ??
      submissionResult?.score ??
      submissionResult?.attempt?.correct ??
      null;
    const totalQuestions =
      submissionResult?.total ?? submissionResult?.attempt?.total ?? null;
    const passed =
      submissionResult?.result?.passed ?? submissionResult?.attempt?.passed ?? null;

    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col items-center justify-center p-6">
        <div className="card p-10 max-w-lg w-full text-center space-y-6">
          <div className="w-20 h-20 bg-emerald-50 dark:bg-emerald-900/20 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle className="w-10 h-10 text-emerald-600" />
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-extrabold text-[#082B59] dark:text-white">
              Assessment Submitted
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {submissionResult?.autoSubmitted
                ? "Your assessment was automatically submitted due to a lockdown or exit event and has been flagged for review."
                : isPending
                  ? "Your written answers have been submitted and are queued for AI marking."
                  : "Your responses have been graded immediately against the official answer key."}
            </p>
          </div>

          {!isPending && obtained !== null && total !== null && (
            <div className="p-5 rounded-2xl bg-[#082B59] text-white space-y-2 tabular-nums">
              <p className="text-xs uppercase tracking-wider text-slate-300 font-semibold">
                Final Score
              </p>
              <div className="flex items-baseline justify-center gap-2">
                <span className="text-4xl font-extrabold">{obtained}</span>
                <span className="text-lg text-slate-300 font-semibold">/ {total}</span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold pt-1">
                {pct !== null && (
                  <span className="px-2.5 py-1 rounded-lg bg-white/15">
                    {Number(pct).toFixed(1)}%
                  </span>
                )}
                {grade && (
                  <span className="px-2.5 py-1 rounded-lg bg-white/15">
                    Grade: {grade}
                  </span>
                )}
                {passed !== null && (
                  <span
                    className={`px-2.5 py-1 rounded-lg ${
                      passed
                        ? "bg-emerald-500/25 text-emerald-200"
                        : "bg-red-500/25 text-red-200"
                    }`}
                  >
                    {passed ? "PASS" : "FAIL"}
                  </span>
                )}
              </div>
              {correctCount !== null && totalQuestions !== null && (
                <p className="text-[11px] text-slate-300 pt-1">
                  {correctCount} of {totalQuestions} questions answered correctly
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 text-left">
            <div className="p-4 bg-[#F4F7FB] dark:bg-slate-800 rounded-xl">
              <p className="text-xs text-slate-500 dark:text-slate-400">Attempt ID</p>
              <p className="text-sm font-bold text-[#082B59] dark:text-white font-mono mt-1">
                {attemptId?.slice(-8).toUpperCase()}
              </p>
            </div>
            <div className="p-4 bg-[#F4F7FB] dark:bg-slate-800 rounded-xl">
              <p className="text-xs text-slate-500 dark:text-slate-400">Status</p>
              <p
                className={`text-sm font-bold mt-1 ${
                  submissionResult?.autoSubmitted || isPending
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {submissionResult?.autoSubmitted
                  ? "Auto-Submitted"
                  : isPending
                    ? "Pending AI Marking"
                    : "Marked"}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={() => navigate(`/assessment/results/${attemptId}`)}
              className="btn-teal flex-1 py-3 justify-center"
            >
              View Detailed Results <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => navigate("/results")}
              className="btn-outline flex-1 py-3 justify-center"
            >
              Examination History
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col">
      {/* Exam Header */}
      <header className="bg-[#082B59] text-white sticky top-0 z-[60] shadow-md px-4 lg:px-8 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="hidden sm:flex w-10 h-10 bg-white/10 rounded-xl items-center justify-center text-[#F5B82E]">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold truncate leading-tight">
                {assessmentMeta?.name}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                {assessmentMeta?.subject} •{" "}
                <span className="text-[#08B7B0] font-semibold">Part {selectedPart}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 flex-shrink-0">
            <div className="hidden md:flex flex-col items-end gap-1">
              <div className="text-xs text-slate-200 tabular-nums">
                Progress: <strong>{answeredCount} / {assessment.length}</strong>
              </div>
              <div className="w-32 h-1.5 bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#08B7B0] transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {started && lastSavedTime && (
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-500/15 px-3 py-1 rounded-lg">
                <Save className="w-3.5 h-3.5" />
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
              className={`flex items-center gap-2.5 px-4 py-2 rounded-xl border ${
                timeLeft < 300
                  ? "bg-red-600/25 border-red-400 text-red-100"
                  : "bg-white/10 border-white/15 text-white"
              }`}
            >
              <Clock className="w-4 h-4 text-[#08B7B0]" />
              <div>
                <p className="text-lg font-extrabold font-mono tabular-nums leading-none">
                  {formatTime(timeLeft)}
                </p>
                <p className="text-[10px] text-slate-300 leading-none mt-0.5">Remaining</p>
              </div>
            </div>

            <button
              type="button"
              onClick={lockdown.requestExitModal}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition-colors"
              title="Locked exam session"
            >
              <Lock className="w-3.5 h-3.5 text-[#F5B82E]" />
              <span>Locked</span>
            </button>
          </div>
        </div>
      </header>

      <ExamSecurityOverlay
        active={Boolean(started && !submissionResult)}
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

      {/* Main Content */}
      <main className="flex-1 p-4 lg:p-8">
        <div className="max-w-5xl mx-auto space-y-8">
          {/* Quick Question Palette for non-theory multi-question views */}
          {!isEnglishTheorySession && assessment.length > 1 && (
            <div className="card p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold text-[#082B59] dark:text-white">
                  Question Navigator
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {answeredCount} of {assessment.length} answered
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 tabular-nums">
                {assessment.map((_, idx) => {
                  const answered = !isBlankAnswer(answers[idx]);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        const el = document.getElementById(`assessment-question-${idx + 1}`);
                        if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                      }}
                      className={`w-8 h-8 rounded-lg text-xs font-bold transition-colors ${
                        answered
                          ? "bg-[#08B7B0] text-white"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isOralSelected &&
            selectedOralMode === "school" && (
              <section className="card p-6 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-bold text-[#082B59] dark:text-white">
                    Oral WASSCE Audio
                  </h2>
                  <span className="text-sm font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {formatTime(oralAudioCurrentTime)} / {formatTime(oralAudioDuration)}
                  </span>
                </div>
                <progress
                  aria-label="Audio playback progress"
                  max={oralAudioDuration || 1}
                  value={Math.min(oralAudioCurrentTime, oralAudioDuration || 0)}
                  className="w-full h-2 accent-[#08B7B0]"
                />
                <audio
                  ref={oralAudioRef}
                  src={oralAudioUrl || undefined}
                  preload="auto"
                  onLoadedMetadata={(event) =>
                    setOralAudioDuration(event.currentTarget.duration || 0)
                  }
                  onTimeUpdate={(event) =>
                    setOralAudioCurrentTime(event.currentTarget.currentTime || 0)
                  }
                  onPlay={activateOralSchoolAudio}
                  onEnded={autoSubmit}
                  onError={() =>
                    setOralAudioError("The Oral WASSCE audio recording could not be loaded.")
                  }
                />
                {!oralAudioActivated && oralAudioUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      oralAudioRef.current
                        ?.play()
                        .catch(() =>
                          setOralAudioError("Unable to play the Oral WASSCE audio recording.")
                        )
                    }
                    className="btn-primary px-5 py-2 text-xs"
                  >
                    Start Audio
                  </button>
                )}
                {oralAudioError && (
                  <p role="alert" className="text-sm text-red-600">
                    {oralAudioError}
                  </p>
                )}
              </section>
            )}

          {isOralSelected &&
            selectedOralMode === "private" && (
              <div className="card p-4 text-sm text-slate-600 dark:text-slate-300">
                Oral Private mode (without audio) — answer the questions directly using the countdown timer.
              </div>
            )}

          {isEnglishTheorySession ? (
            <div className="space-y-10 pb-8">
              <section className="space-y-5">
                <h2 className="text-lg font-bold text-[#082B59] dark:text-[#08B7B0]">
                  Part A · Essay Writing
                </h2>
                {englishTheoryGroups.essay.map(({ question, index }) => (
                  <article key={question.questionId || index} className="card p-6 lg:p-8">
                    <QuestionContent
                      question={question}
                      index={index}
                      total={assessment.length}
                      answer={answers[index]}
                      onAnswerChange={(value) => handleAnswerAt(index, value)}
                    />
                  </article>
                ))}
              </section>

              <section className="space-y-5 border-t border-slate-200 dark:border-slate-800 pt-8">
                <h2 className="text-lg font-bold text-[#082B59] dark:text-[#08B7B0]">
                  Part B · Comprehension
                </h2>
                {englishTheoryGroups.comprehension[0]?.question.passage && (
                  <div className="card p-6 whitespace-pre-wrap font-serif leading-relaxed text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900">
                    {englishTheoryGroups.comprehension[0].question.passage}
                  </div>
                )}
                {englishTheoryGroups.comprehension.map(({ question, index }) => (
                  <article key={question.questionId} className="card p-6 lg:p-8">
                    <QuestionContent
                      question={question}
                      index={index}
                      total={assessment.length}
                      answer={answers[index]}
                      onAnswerChange={(value) => handleAnswerAt(index, value)}
                    />
                  </article>
                ))}
              </section>

              <section className="space-y-5 border-t border-slate-200 dark:border-slate-800 pt-8">
                <h2 className="text-lg font-bold text-[#082B59] dark:text-[#08B7B0]">
                  Part C · Summary Writing
                </h2>
                {englishTheoryGroups.summary[0]?.question.passage && (
                  <div className="card p-6 whitespace-pre-wrap font-serif leading-relaxed text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900">
                    {englishTheoryGroups.summary[0].question.passage}
                  </div>
                )}
                {englishTheoryGroups.summary.map(({ question, index }) => (
                  <article key={question.questionId} className="card p-6 lg:p-8">
                    <QuestionContent
                      question={question}
                      index={index}
                      total={assessment.length}
                      answer={answers[index]}
                      onAnswerChange={(value) => handleAnswerAt(index, value)}
                    />
                  </article>
                ))}
              </section>
            </div>
          ) : (
            <div className="space-y-6 pb-8">
              {assessment.map((question, index) => {
                const prevQuestion = assessment[index - 1];
                const showPassage =
                  question.passage &&
                  (question.passage !== prevQuestion?.passage ||
                    (question.passageTitle || "") !== (prevQuestion?.passageTitle || ""));

                return (
                  <article
                    id={`assessment-question-${index + 1}`}
                    key={question.questionId || question.id || index}
                    className="scroll-mt-24 card p-6 lg:p-8"
                  >
                    {showPassage && (
                      <div className="mb-6 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 p-5 border border-slate-200 dark:border-slate-700">
                        <div className="mb-3 flex items-center gap-2">
                          <BookOpen className="h-4 w-4 text-[#08B7B0]" />
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#082B59] dark:text-[#08B7B0]">
                            {question.passageTitle || "Reading Passage"}
                          </h3>
                        </div>
                        <div className="whitespace-pre-wrap font-serif text-base leading-relaxed text-slate-700 dark:text-slate-300">
                          <FormattedExamText text={question.passage} />
                        </div>
                      </div>
                    )}
                    <QuestionContent
                      question={question}
                      index={index}
                      total={assessment.length}
                      answer={answers[index]}
                      onAnswerChange={(value) => handleAnswerAt(index, value)}
                    />
                  </article>
                );
              })}
            </div>
          )}

          <div className="flex justify-end border-t border-slate-200 dark:border-slate-800 pt-6 pb-12">
            <button
              onClick={() => setShowSubmitConfirm(true)}
              className="btn-teal px-8 py-3.5 text-sm"
            >
              Submit Assessment
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </main>

      {/* Confirm Modal */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#082B59]/75 backdrop-blur-sm"
            onClick={() => setShowSubmitConfirm(false)}
          />
          <div className="card w-full max-w-md p-8 relative text-center space-y-6">
            <div className="w-16 h-16 bg-[#08B7B0]/15 rounded-full flex items-center justify-center mx-auto">
              <Send className="w-7 h-7 text-[#08B7B0]" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-[#082B59] dark:text-white">
                Ready to Submit?
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                You have answered{" "}
                <strong className="text-[#082B59] dark:text-white tabular-nums">
                  {answeredCount} of {assessment.length}
                </strong>{" "}
                questions.
                {assessment.length - answeredCount > 0 &&
                  ` ${assessment.length - answeredCount} questions remain unanswered.`}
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
    </div>
  );
}

/* =========================
   SUB-COMPONENT: QUESTION CONTENT
========================= */
function QuestionContent({ question, index, total, answer, onAnswerChange }) {
  const qType = String(
    question?.type || question?.questionType || "",
  )
    .trim()
    .toLowerCase();
  const partType = String(question?.partType || "")
    .trim()
    .toLowerCase();
  const options = useMemo(() => {
    if (!question?.options) return [];
    if (Array.isArray(question.options)) return question.options;
    return Object.values(question.options);
  }, [question]);

  const isSummary = qType === "summary";
  const isComprehension = qType === "comprehension";
  const isWrittenQuestion =
    !isSummary &&
    !isComprehension &&
    (["theory", "essay", "practical", "text", "short-answer", "written", "structured"].includes(qType) ||
      (options.length === 0 &&
        (partType === "theory" || partType === "practical" || qType !== "oral")));

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex items-center gap-3 text-xs font-bold text-[#08B7B0] tabular-nums">
          <span className="px-2.5 py-1 bg-[#082B59]/10 dark:bg-[#08B7B0]/15 text-[#082B59] dark:text-[#08B7B0] rounded">
            {question?.sectionName || `Question ${index + 1}`} · {index + 1} of {total}
          </span>
          {(question?.points || question?.totalMarks || question?.marks) && (
            <span className="text-slate-500 dark:text-slate-400">
              {question?.points || question?.totalMarks || question?.marks} Marks
            </span>
          )}
          {(qType === "practical" || partType === "practical") && (
            <span className="px-2 py-0.5 bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 rounded text-[11px] font-bold">
              Practical
            </span>
          )}
        </div>
        {(question?.title || question?.topic) &&
          question?.title !== question?.text &&
          question?.topic !== question?.text && (
            <div className="text-sm font-bold text-[#08B7B0]">
              {question.title || question.topic}
            </div>
          )}
        <h2 className="text-lg sm:text-xl font-bold text-[#082B59] dark:text-white leading-snug whitespace-pre-line">
          <FormattedExamText
            text={
              question?.text ||
              question?.question ||
              question?.prompt ||
              "No question text available"
            }
          />
        </h2>
        <QuestionImages
          image={question?.image}
          questionNumber={question?.number || index + 1}
        />
        <QuestionDetails question={question} />
        {question?.apparatus && (
          <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1">
            <div className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              Apparatus &amp; Materials
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {question.apparatus}
            </p>
          </div>
        )}
        {Array.isArray(question?.procedure) && question.procedure.length > 0 && (
          <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#082B59] dark:text-[#08B7B0]">
              Procedure
            </div>
            <ol className="space-y-1.5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {question.procedure.map((step, stepIdx) => (
                <li key={stepIdx}>{step}</li>
              ))}
            </ol>
          </div>
        )}
        {question?.instruction && (
          <div className="flex items-start gap-2 text-slate-600 dark:text-slate-300 bg-[#F4F7FB] dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <Info className="w-4 h-4 flex-shrink-0 mt-0.5 text-[#08B7B0]" />
            <p className="text-xs sm:text-sm">{question.instruction}</p>
          </div>
        )}
      </div>

      {/* Choice Questions */}
      {!isWrittenQuestion && !isSummary && !isComprehension && options.length > 0 && (
        <div className="grid gap-3">
          {options.map((opt, i) => {
            const letter = String.fromCharCode(65 + i);
            const isSelected = answer === letter || answer === opt;
            return (
              <button
                key={i}
                type="button"
                onClick={() => onAnswerChange(letter)}
                className={`flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left ${
                  isSelected
                    ? "border-[#08B7B0] bg-[#08B7B0]/10 dark:bg-[#08B7B0]/15"
                    : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900"
                }`}
              >
                <div
                  className={`flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-sm font-extrabold ${
                    isSelected
                      ? "bg-[#082B59] text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {letter}
                </div>
                <div
                  className={`text-sm sm:text-base font-medium flex-1 ${
                    isSelected
                      ? "text-[#082B59] dark:text-white font-semibold"
                      : "text-slate-700 dark:text-slate-300"
                  }`}
                >
                  <FormattedExamText text={opt} />
                </div>
                {isSelected && (
                  <CheckCircle className="w-5 h-5 text-[#08B7B0] shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {!isWrittenQuestion &&
        !isSummary &&
        !isComprehension &&
        qType === "oral" &&
        options.length === 0 && (
          <textarea
            value={answer || ""}
            onChange={(e) => onAnswerChange(e.target.value)}
            rows={3}
            placeholder={question?.answerPlaceholder || "Enter your response..."}
            className="input-field"
          />
        )}

      {/* Theory / Essay / Practical Written Questions */}
      {isWrittenQuestion && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold">
              {qType === "practical" || partType === "practical"
                ? "Practical Observations & Calculations"
                : "Written Theory Response"}
            </span>
            <span className="tabular-nums">
              Word Count:{" "}
              <strong className="text-[#082B59] dark:text-white">
                {answer?.split(/\s+/).filter(Boolean).length || 0}
              </strong>
              {question.minWords && ` / ${question.minWords}`}
            </span>
          </div>
          <textarea
            value={answer || ""}
            onChange={(e) => onAnswerChange(e.target.value)}
            placeholder={
              question?.answerPlaceholder ||
              (qType === "practical" || partType === "practical"
                ? "Record your observations, readings/table, calculations, graph slope, and precautions here..."
                : "Write your answer clearly — include definitions, formulas, step-by-step workings, and units where applicable...")
            }
            className="w-full min-h-[260px] p-5 rounded-xl bg-[#F4F7FB] dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-[#08B7B0] focus:bg-white dark:focus:bg-slate-900 outline-none transition-all text-base font-serif leading-relaxed"
          />
        </div>
      )}

      {isComprehension && (
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Your response
          </label>
          <textarea
            value={answer || ""}
            onChange={(e) => onAnswerChange(e.target.value)}
            rows={4}
            placeholder="Write your answer clearly..."
            className="w-full p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-[#08B7B0] outline-none font-serif leading-relaxed"
          />
        </div>
      )}

      {isSummary && (
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Summary response
          </label>
          <textarea
            value={answer || ""}
            onChange={(e) => onAnswerChange(e.target.value)}
            rows={8}
            placeholder="Write your summary response..."
            className="w-full p-5 rounded-xl bg-[#F4F7FB] dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-[#08B7B0] outline-none font-serif leading-relaxed"
          />
        </div>
      )}
    </div>
  );
}
