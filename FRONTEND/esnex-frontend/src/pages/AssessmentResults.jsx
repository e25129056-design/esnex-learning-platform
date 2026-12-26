import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import API from "../api/axios";
import Navbar from "../components/Navbar";
import QuestionImages from "../components/QuestionImages";
import QuestionDetails from "../components/QuestionDetails";
import FormattedExamText from "../components/FormattedExamText";
import {
  formatDisplayText,
  extractWorkingAndFinal,
  getQuestionImagesList,
  getAnswerImagesList,
  isEnglishEssayQuestion,
} from "../utils/formatAnswer";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Sparkles,
  Clock,
  ChevronDown,
} from "lucide-react";

export default function AssessmentResults() {
  const { attemptId } = useParams();
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("results");
  const [expandedQuestion, setExpandedQuestion] = useState(null);
  const [reviewFilter, setReviewFilter] = useState("all");

  const [retryingAi, setRetryingAi] = useState(false);
  const [retryMessage, setRetryMessage] = useState("");

  const rubricCategoryLabels = {
    content: "Content",
    organization: "Organisation",
    organisation: "Organisation",
    expression: "Expression",
    mechanicalaccuracy: "Mechanical Accuracy",
    mechanical_accuracy: "Mechanical Accuracy",
    wordcount: "Word Count",
    word_count: "Word Count",
    conceptaccuracy: "Concept & Idea Match",
    stepsandcompleteness: "Steps & Completeness",
    clarityandterminology: "Clarity & Terminology",
    salutationformat: "Salutation / Format",
    "salutation/format": "Salutation / Format",
    salutation_format: "Salutation / Format",
  };

  const normalizeRubricKey = (category) =>
    category?.toString().trim().replace(/\s+/g, " ").replace(/[/ _]/g, "").toLowerCase();

  const getCategoryLabel = (category) => {
    const normalized = normalizeRubricKey(category);
    return (
      rubricCategoryLabels[normalized] ||
      category
        .toString()
        .replace(/([A-Z])/g, " $1")
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase())
        .trim()
    );
  };

  const getCategoryTotalMarks = (category, rubricObj = {}, categoryTotalMarks = {}) => {
    if (!category) return 0;
    if (categoryTotalMarks?.[category] !== undefined) return Number(categoryTotalMarks[category]);
    if (rubricObj?.[category] !== undefined && Number(rubricObj[category]) > 0) {
      return Number(rubricObj[category]);
    }

    if (categoryTotalMarks?.[getCategoryLabel(category)] !== undefined)
      return Number(categoryTotalMarks[getCategoryLabel(category)]);

    const normalized = normalizeRubricKey(category);
    for (const [k, v] of Object.entries(categoryTotalMarks || {})) {
      if (normalizeRubricKey(k) === normalized) return Number(v);
    }

    return normalized === "content"
      ? 15
      : normalized === "organization" || normalized === "organisation"
      ? 10
      : normalized === "expression"
      ? 10
      : normalized === "mechanicalaccuracy"
      ? 10
      : normalized === "wordcount" || normalized === "salutationformat"
      ? 5
      : 0;
  };

  const loadAttempt = async () => {
    try {
      setLoading(true);
      const res = await API.get(`/assessments/attempt/${attemptId}`);
      setAttempt(res.data.attempt || res.data);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load results");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttempt();
  }, [attemptId]);

  const handleRetryAiMarking = async () => {
    try {
      setRetryingAi(true);
      setRetryMessage("");
      const res = await API.post(`/assessments/${attemptId}/ai-mark`, {}, { timeout: 60000 });
      if (res.data?.attempt) {
        setAttempt(res.data.attempt);
      } else {
        await loadAttempt();
      }
    } catch (err) {
      if (err.response?.data?.attempt) {
        setAttempt(err.response.data.attempt);
      } else if (err.code === "ECONNABORTED") {
        await loadAttempt();
      }
      setRetryMessage(
        err.response?.data?.message ||
          err.response?.data?.error ||
          (err.code === "ECONNABORTED"
            ? "AI marking is taking longer than expected. Any completed answers have been saved — please refresh or try Retry AI Marking again."
            : "AI marking is still temporarily unavailable. Please try again shortly."),
      );
    } finally {
      setRetryingAi(false);
    }
  };

  const sanitizeMarkingError = (msg) => {
    const text = String(msg || "").trim();
    if (!text) return "";
    const lower = text.toLowerCase();
    if (
      lower.includes("free tier is not available") ||
      lower.includes("aistudio.google.com/billing") ||
      lower.includes("gemini_api_key") ||
      lower.includes("groq_api_key") ||
      lower.includes("openai_api_key") ||
      lower.includes("settings > secrets") ||
      (lower.includes("403") && lower.includes("gemini"))
    ) {
      return "Automated marking is temporarily unavailable. Your answers are saved safely — please try Retry AI Marking again shortly or contact support if the issue continues.";
    }
    return text;
  };

  const isPendingAi =
    attempt?.status === "pending-review" ||
    attempt?.markingStatus === "unavailable" ||
    attempt?.markingStatus === "failed";
  const score = attempt?.obtainedMarks ?? 0;
  const totalMarks = attempt?.totalMarks ?? 0;
  const percentage = attempt?.percentage ?? (totalMarks ? (score / totalMarks) * 100 : 0);
  const isPassed = !isPendingAi && (attempt?.passed ?? percentage >= 50);

  const answerLookups = useMemo(() => {
    const byIndex = new Map();
    const byId = new Map();
    const answersList = attempt?.answers;
    if (Array.isArray(answersList)) {
      answersList.forEach((ans) => {
        if (!ans) return;
        if (ans.questionIndex !== undefined && ans.questionIndex !== null) {
          byIndex.set(ans.questionIndex, ans);
        }
        if (ans.questionId !== undefined && ans.questionId !== null) {
          byId.set(String(ans.questionId), ans);
        }
      });
    }
    return { byIndex, byId };
  }, [attempt]);

  const getAnswerForQuestion = (q, idx) => {
    if (answerLookups.byIndex.has(idx)) return answerLookups.byIndex.get(idx);
    const qId = q?.questionId ?? q?.id;
    if (qId !== undefined && qId !== null && answerLookups.byId.has(String(qId))) {
      return answerLookups.byId.get(String(qId));
    }
    return undefined;
  };

  const totalQuestions = attempt?.questions?.length || 0;
  const answeredCount =
    attempt?.answers?.filter((a) => formatDisplayText(a?.studentAnswer) !== "").length || 0;
  const correctCount = attempt?.answers?.filter((a) => a?.isCorrect).length || 0;
  const incorrectCount =
    attempt?.answers?.filter(
      (a) => !a?.isCorrect && formatDisplayText(a?.studentAnswer) !== ""
    ).length || 0;
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  const timeUsed = attempt?.timeTaken
    ? `${Math.floor(attempt.timeTaken / 60)}m ${attempt.timeTaken % 60}s`
    : "N/A";

  const filteredQuestions = useMemo(() => {
    const questionsList = attempt?.questions;
    if (!Array.isArray(questionsList)) return [];
    return questionsList
      .map((q, idx) => {
        const ans = answerLookups.byIndex.has(idx)
          ? answerLookups.byIndex.get(idx)
          : (() => {
              const qId = q?.questionId ?? q?.id;
              return qId !== undefined && qId !== null
                ? answerLookups.byId.get(String(qId))
                : undefined;
            })();
        const isUnanswered = formatDisplayText(ans?.studentAnswer) === "";
        return { ...q, index: idx, studentAnswerRecord: ans, isUnanswered };
      })
      .filter((q) => {
        if (reviewFilter === "all") return true;
        if (reviewFilter === "correct") return q.studentAnswerRecord?.isCorrect;
        if (reviewFilter === "incorrect") return !q.studentAnswerRecord?.isCorrect && !q.isUnanswered;
        if (reviewFilter === "unanswered") return q.isUnanswered;
        return true;
      });
  }, [attempt, answerLookups, reviewFilter]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#08B7B0] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            Loading assessment results...
          </p>
        </div>
      </div>
    );
  }

  if (error || !attempt) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="card p-10 max-w-md w-full text-center space-y-4">
            <h2 className="text-2xl font-bold text-red-600">Unable to Load Results</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {error || "Assessment attempt record was not found."}
            </p>
            <button
              onClick={() => navigate("/results")}
              className="btn-primary w-full py-3"
            >
              Back to Examination History
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950">
      <Navbar />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate("/results")}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#082B59] dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to History
          </button>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Assessment Results
          </span>
        </div>

        {/* Summary Banner */}
        <div className="bg-[#082B59] text-white rounded-2xl p-8 md:p-10 shadow-lg space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-white/10 pb-8">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#08B7B0] mb-2">
                <CheckCircle2 className="w-4 h-4" />
                {isPendingAi ? "Saved — AI Marking Pending" : "Assessment Completed"}
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold text-white">
                {attempt.assessmentName || "Standard Assessment"}
              </h1>
              <p className="text-sm text-slate-300 mt-1">
                {attempt.selectedPart ? `Part ${attempt.selectedPart}` : "Complete Assessment"}
              </p>
            </div>

            <div className="flex items-center gap-8 tabular-nums">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-300">Total Score</p>
                <p className="text-4xl font-extrabold">
                  {isPendingAi ? "Pending" : score}{" "}
                  <span className="text-xl text-slate-300 font-semibold">/ {totalMarks}</span>
                </p>
              </div>
              <div className="w-px h-14 bg-white/15" />
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-300">Percentage</p>
                <p
                  className={`text-4xl font-extrabold ${
                    isPendingAi
                      ? "text-[#F5B82E]"
                      : isPassed
                      ? "text-[#08B7B0]"
                      : "text-[#F5B82E]"
                  }`}
                >
                  {isPendingAi ? "—" : `${Math.round(percentage)}%`}
                </p>
              </div>
              {!isPendingAi && (attempt.grade || attempt.aiReport?.grade) && (
                <>
                  <div className="w-px h-14 bg-white/15" />
                  <div>
                    <p className="text-xs uppercase tracking-wider text-slate-300">Grade</p>
                    <p className="text-4xl font-extrabold text-white">
                      {attempt.grade || attempt.aiReport?.grade}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 tabular-nums">
            <div className="bg-white/10 rounded-xl p-4">
              <p className="text-xs text-slate-300">Questions</p>
              <p className="text-2xl font-bold mt-1">{totalQuestions}</p>
            </div>
            <div className="bg-white/10 rounded-xl p-4">
              <p className="text-xs text-slate-300">Answered</p>
              <p className="text-2xl font-bold mt-1 text-[#08B7B0]">{answeredCount}</p>
            </div>
            <div className="bg-emerald-500/20 rounded-xl p-4">
              <p className="text-xs text-emerald-200">Correct</p>
              <p className="text-2xl font-bold mt-1 text-emerald-300">{correctCount}</p>
            </div>
            <div className="bg-red-500/20 rounded-xl p-4">
              <p className="text-xs text-red-200">Incorrect</p>
              <p className="text-2xl font-bold mt-1 text-red-300">{incorrectCount}</p>
            </div>
            <div className="bg-white/10 rounded-xl p-4 col-span-2 sm:col-span-1">
              <p className="text-xs text-slate-300">Unanswered</p>
              <p className="text-2xl font-bold mt-1">{unansweredCount}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={() => setActiveTab(activeTab === "review" ? "results" : "review")}
              className="btn-teal text-xs px-6 py-3"
            >
              {activeTab === "review" ? "Hide Answer Review" : "Review Answers"}
            </button>
            <button
              onClick={() => window.dispatchEvent(new CustomEvent("toggle-ai-assistant"))}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#F5B82E]" />
              Ask Study Assistant
            </button>
            <button
              onClick={() => navigate("/assessments")}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white text-[#082B59] hover:bg-slate-100 text-xs font-semibold transition-colors"
            >
              Return to Assessments
            </button>
            {isPendingAi && (
              <button
                onClick={handleRetryAiMarking}
                disabled={retryingAi}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#F5B82E] hover:bg-amber-400 text-[#082B59] text-xs font-bold transition-colors disabled:opacity-60"
              >
                {retryingAi ? "Retrying AI Marking..." : "Retry AI Marking"}
              </button>
            )}
            <div className="sm:ml-auto flex items-center gap-2 text-xs text-slate-200 bg-white/10 px-4 py-2.5 rounded-lg tabular-nums">
              <Clock className="w-4 h-4 text-[#08B7B0]" />
              <span>Time Used:</span>
              <strong>{timeUsed}</strong>
            </div>
          </div>

          {isPendingAi && (
            <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-100 text-xs sm:text-sm space-y-1">
              <p className="font-bold">AI Marking Temporarily Unavailable</p>
              <p>
                {sanitizeMarkingError(retryMessage || attempt.markingError) ||
                  "Your written submission has been saved safely. Please click Retry AI Marking once service capacity is available."}
              </p>
            </div>
          )}
        </div>

        {/* Performance Breakdown by Part */}
        {attempt.partAttempts && attempt.partAttempts.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
              Performance Breakdown by Part
            </h2>
            <div className="grid md:grid-cols-3 gap-5">
              {attempt.partAttempts.map((part, i) => (
                <div key={i} className="card p-6 space-y-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="text-base font-bold text-[#082B59] dark:text-white">
                        {part.partName}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 capitalize mt-0.5">
                        Status: {part.status}
                      </p>
                    </div>
                    <p className="text-xl font-extrabold text-[#08B7B0] tabular-nums">
                      {Math.round(part.percentage || 0)}%
                    </p>
                  </div>
                  <div className="flex justify-between items-center text-sm border-t border-slate-100 dark:border-slate-800 pt-3 tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400">Score</span>
                    <span className="font-bold text-[#082B59] dark:text-white">
                      {part.obtainedMarks} / {part.totalMarks}
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#08B7B0] rounded-full"
                      style={{ width: `${Math.min(100, part.percentage || 0)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Automated Essay & Theory Evaluation */}
        {attempt.aiReport && (
          <section className="card p-6 md:p-8 space-y-6">
            <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="w-11 h-11 rounded-xl bg-[#082B59] text-white flex items-center justify-center font-bold">
                <Sparkles className="w-5 h-5 text-[#F5B82E]" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#082B59] dark:text-white">
                  Automated Essay Evaluation
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Detailed rubric scoring and feedback on your written responses
                </p>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[#082B59] dark:text-white">
                  Rubric Category Scores
                </h3>
                {Object.entries(attempt.aiReport.categoryScores || {}).map(([cat, val]) => {
                  const label = getCategoryLabel(cat);
                  const maxVal = getCategoryTotalMarks(
                    cat,
                    attempt.aiReport.categoryScores,
                    attempt.aiReport.categoryTotalMarks
                  );
                  const barPct = maxVal > 0 ? (Number(val) / maxVal) * 100 : 0;
                  return (
                    <div key={cat} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-semibold tabular-nums">
                        <span className="text-slate-600 dark:text-slate-300">{label}</span>
                        <span className="text-[#082B59] dark:text-white">
                          {val}{maxVal ? ` / ${maxVal}` : " marks"}
                        </span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#082B59] dark:bg-[#08B7B0] rounded-full"
                          style={{ width: `${Math.min(100, barPct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                {(attempt.aiReport.examinerComment || attempt.aiReport.feedback) && (
                  <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                    <p className="text-xs font-bold text-[#082B59] dark:text-[#08B7B0]">
                      Examiner&apos;s Overall Comment
                    </p>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                      {formatDisplayText(attempt.aiReport.examinerComment || attempt.aiReport.feedback)}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-6">
                {attempt.aiReport.strengths?.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                      Key Strengths
                    </h3>
                    <ul className="space-y-2">
                      {attempt.aiReport.strengths.map((s, i) => (
                        <li
                          key={i}
                          className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/15 text-xs text-slate-700 dark:text-slate-300 flex gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{formatDisplayText(s)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {attempt.aiReport.weaknesses?.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-amber-700 dark:text-amber-400">
                      Areas for Improvement
                    </h3>
                    <ul className="space-y-2">
                      {attempt.aiReport.weaknesses.map((w, i) => (
                        <li
                          key={i}
                          className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/15 text-xs text-slate-700 dark:text-slate-300 flex gap-2"
                        >
                          <HelpCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>{formatDisplayText(w)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {(attempt.aiReport.corrections?.length > 0 || attempt.aiReport.grammarCorrections) && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-[#082B59] dark:text-[#08B7B0]">
                      Spelling, Grammar &amp; Punctuation Corrections
                    </h3>
                    {Array.isArray(attempt.aiReport.corrections) && attempt.aiReport.corrections.length > 0 ? (
                      <ul className="space-y-2">
                        {attempt.aiReport.corrections.map((item, i) => (
                          <li
                            key={i}
                            className="p-3 rounded-lg bg-[#F4F7FB] dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-300"
                          >
                            {typeof item === "string" ? (
                              <span>{item}</span>
                            ) : (
                              <>
                                <span className="line-through text-red-600 dark:text-red-400 mr-2">
                                  {formatDisplayText(item?.error)}
                                </span>
                                <span className="font-bold text-emerald-700 dark:text-emerald-400 mr-2">
                                  &rarr; {formatDisplayText(item?.correction)}
                                </span>
                                {item?.explanation && (
                                  <span className="text-slate-500 dark:text-slate-400">
                                    ({formatDisplayText(item.explanation)})
                                  </span>
                                )}
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="p-3 rounded-lg bg-[#F4F7FB] dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">
                        {formatDisplayText(attempt.aiReport.grammarCorrections)}
                      </p>
                    )}
                  </div>
                )}

                {attempt.aiReport.suggestions && (
                  <div className="p-3.5 rounded-lg bg-[#082B59]/5 dark:bg-[#08B7B0]/10 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                    <p className="font-bold text-[#082B59] dark:text-[#08B7B0]">Suggestions</p>
                    <p className="whitespace-pre-line">{formatDisplayText(attempt.aiReport.suggestions)}</p>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Detailed Question Review */}
        {activeTab === "review" && (
          <section className="space-y-6">
            <div className="card p-5 flex flex-col md:flex-row justify-between items-center gap-4">
              <div className="flex flex-wrap gap-2">
                {["all", "correct", "incorrect", "unanswered"].map((f) => (
                  <button
                    key={f}
                    onClick={() => setReviewFilter(f)}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold capitalize transition-colors ${
                      reviewFilter === f
                        ? "bg-[#082B59] text-white"
                        : "bg-[#F4F7FB] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap justify-center gap-1.5 max-w-md tabular-nums">
                {attempt.questions?.map((questionItem, i) => {
                  const ans = getAnswerForQuestion(questionItem, i);
                  const isUn = formatDisplayText(ans?.studentAnswer) === "";
                  const isCor = ans?.isCorrect;
                  return (
                    <button
                      key={i}
                      onClick={() => setExpandedQuestion(i)}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold border transition-all ${
                        expandedQuestion === i ? "ring-2 ring-[#082B59]" : ""
                      } ${
                        isUn
                          ? "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"
                          : isCor
                          ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800"
                          : "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800"
                      }`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              {filteredQuestions.map((q) => {
                const idx = q.index;
                const answer = q.studentAnswerRecord;
                const isCorrect = answer?.isCorrect || false;
                const isUnanswered = q.isUnanswered;
                const isExpanded = expandedQuestion === idx;
                const isEssay = isEnglishEssayQuestion(q, attempt);
                const { working, finalAnswer, fullAnswer } = extractWorkingAndFinal(q, answer);
                const questionImages = getQuestionImagesList(q);
                const answerImages = getAnswerImagesList(q);
                const subjectHint = attempt?.subject || attempt?.assessmentName || "";
                const studentAnswerText = formatDisplayText(answer?.studentAnswer);
                const expectedAnswerText = finalAnswer || fullAnswer;

                return (
                  <div key={idx} className="card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedQuestion(isExpanded ? null : idx)}
                      className="w-full p-6 text-left flex justify-between items-start gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            Question {idx + 1}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded ${
                              isUnanswered
                                ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                                : isCorrect
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400"
                                : "bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400"
                            }`}
                          >
                            {isUnanswered ? (
                              <HelpCircle className="w-3.5 h-3.5" />
                            ) : isCorrect ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            {isUnanswered ? "Not Answered" : isCorrect ? "Correct" : "Incorrect"}
                          </span>
                          <span className="text-xs font-semibold text-[#082B59] dark:text-[#08B7B0] tabular-nums">
                            Score: {answer?.marks || 0} / {answer?.totalMarks || q.totalMarks || 1}
                          </span>
                        </div>
                        <p className="text-base font-semibold text-[#082B59] dark:text-white leading-relaxed whitespace-pre-line">
                          <FormattedExamText text={formatDisplayText(q.question || q.prompt || q.text)} />
                        </p>
                      </div>
                      <ChevronDown
                        className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {isExpanded && (
                      <div className="px-6 pb-6 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-5">
                        {questionImages.length > 0 && (
                          <QuestionImages
                            image={questionImages}
                            questionNumber={q.number || idx + 1}
                            subject={subjectHint}
                          />
                        )}
                        <QuestionDetails question={q} />

                        <div className={`grid gap-4 ${isEssay ? "md:grid-cols-1" : "md:grid-cols-2"}`}>
                          <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60">
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              Your Answer
                            </p>
                            <p
                              className={`text-sm font-bold whitespace-pre-line ${
                                isUnanswered
                                  ? "text-slate-500"
                                  : isCorrect
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-red-600 dark:text-red-400"
                              }`}
                            >
                              {isUnanswered
                                ? "Not Answered"
                                : studentAnswerText
                                  ? <FormattedExamText text={studentAnswerText} />
                                  : "No response recorded"}
                            </p>
                          </div>

                          {!isEssay && (
                            <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-900/15">
                              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                Expected / Final Answer
                              </p>
                              <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 whitespace-pre-line">
                                {expectedAnswerText ? (
                                  <FormattedExamText text={expectedAnswerText} />
                                ) : working ? (
                                  "See step-by-step working below."
                                ) : answer?.aiReport ? (
                                  "See examiner feedback below."
                                ) : (
                                  "No model answer is stored for this question yet."
                                )}
                              </p>
                            </div>
                          )}
                        </div>

                        {isEssay && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                            English essays are evaluated against the WAEC rubric below rather than a single expected answer.
                          </p>
                        )}

                        {!isEssay && working && (
                          <div className="p-4 rounded-xl bg-sky-50/70 dark:bg-sky-900/15 border border-sky-200/70 dark:border-sky-800/50 space-y-1.5">
                            <p className="text-xs font-bold text-[#082B59] dark:text-sky-300">
                              Step-by-Step Working
                            </p>
                            <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                              {working}
                            </p>
                          </div>
                        )}

                        {!isEssay && answerImages.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                              Expected Solution / Graph Diagram
                            </p>
                            <QuestionImages
                              image={answerImages}
                              questionNumber={q.number || idx + 1}
                              subject={subjectHint}
                              label="Solution diagram"
                            />
                          </div>
                        )}

                        {Array.isArray(q.options) && q.options.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                              Options
                            </p>
                            <div className="grid sm:grid-cols-2 gap-2.5">
                              {q.options.map((option, optIdx) => {
                                const optionText = formatDisplayText(option);
                                const isCorrectOpt =
                                  optionText.toLowerCase() ===
                                  formatDisplayText(q.correctAnswer || q.answer).toLowerCase();
                                const isSelectedOpt =
                                  optionText.toLowerCase() === studentAnswerText.toLowerCase();
                                return (
                                  <div
                                    key={optIdx}
                                    className={`p-3.5 rounded-lg border text-xs font-medium ${
                                      isCorrectOpt
                                        ? "border-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300"
                                        : isSelectedOpt
                                        ? "border-red-400 bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-300"
                                        : "border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-slate-800/40 text-slate-600 dark:text-slate-300"
                                    }`}
                                  >
                                    <span className="font-bold mr-2">
                                      {String.fromCharCode(65 + optIdx)}.
                                    </span>
                                    <FormattedExamText text={optionText} />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {answer?.aiReport && (
                          <div className="p-5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
                            <h3 className="text-sm font-bold text-[#082B59] dark:text-white">
                              Written Marking Breakdown
                            </h3>
                            <div className="grid md:grid-cols-2 gap-3">
                              {Object.entries(answer.aiReport.categoryScores || {}).map(
                                ([cat, val]) => {
                                  const maxVal = getCategoryTotalMarks(
                                    cat,
                                    answer.rubric || {},
                                    answer.aiReport.categoryTotalMarks
                                  );
                                  const pct = maxVal ? (Number(val) / maxVal) * 100 : 0;
                                  return (
                                    <div
                                      key={cat}
                                      className="bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-700"
                                    >
                                      <div className="flex justify-between text-xs font-semibold mb-1.5 tabular-nums">
                                        <span className="text-slate-600 dark:text-slate-300">
                                          {getCategoryLabel(cat)}
                                        </span>
                                        <span className="text-[#082B59] dark:text-white">
                                          {formatDisplayText(val)} / {maxVal}
                                        </span>
                                      </div>
                                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                        <div
                                          className="h-full bg-[#08B7B0]"
                                          style={{ width: `${Math.min(100, pct)}%` }}
                                        />
                                      </div>
                                    </div>
                                  );
                                }
                              )}
                            </div>
                            {(answer.aiReport.examinerComment || answer.aiReport.feedback) && (
                              <div className="p-4 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                                <p className="text-xs font-bold text-[#082B59] dark:text-[#08B7B0] mb-1">
                                  Examiner Feedback
                                </p>
                                <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                                  {formatDisplayText(answer.aiReport.examinerComment || answer.aiReport.feedback)}
                                </p>
                              </div>
                            )}
                            {(answer.aiReport.corrections?.length > 0 || answer.aiReport.grammarCorrections) && (
                              <div className="p-4 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 space-y-1.5">
                                <p className="text-xs font-bold text-[#082B59] dark:text-[#08B7B0]">
                                  Grammar &amp; Mechanical Corrections
                                </p>
                                {Array.isArray(answer.aiReport.corrections) && answer.aiReport.corrections.length > 0 ? (
                                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                                    {answer.aiReport.corrections.map((c, ci) => (
                                      <li key={ci}>
                                        {typeof c === "string" ? (
                                          c
                                        ) : (
                                          <>
                                            <span className="line-through text-red-600 mr-1.5">{formatDisplayText(c?.error)}</span>
                                            <span className="font-semibold text-emerald-700 mr-1.5">&rarr; {formatDisplayText(c?.correction)}</span>
                                            {c?.explanation ? `(${formatDisplayText(c.explanation)})` : ""}
                                          </>
                                        )}
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">
                                    {formatDisplayText(answer.aiReport.grammarCorrections)}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {q.explanation && (
                          <div className="p-4 rounded-xl bg-[#082B59]/5 dark:bg-[#08B7B0]/10">
                            <p className="text-xs font-bold text-[#082B59] dark:text-[#08B7B0] mb-1">
                              Explanation
                            </p>
                            <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                              {formatDisplayText(q.explanation)}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
