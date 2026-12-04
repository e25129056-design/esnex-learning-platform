import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import API from "../api/axios";

export default function AssessmentResults() {
  const { attemptId } = useParams();
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("results"); // results, review
  const [expandedQuestion, setExpandedQuestion] = useState(null);
  const [reviewFilter, setReviewFilter] = useState("all"); // all, correct, incorrect, unanswered

  const rubricCategoryLabels = {
    content: 'Content',
    organization: 'Organization',
    expression: 'Expression',
    mechanicalaccuracy: 'Mechanical Accuracy',
    mechanical_accuracy: 'Mechanical Accuracy',
    salutationformat: 'Salutation / Format',
    'salutation/format': 'Salutation / Format',
    'salutation_format': 'Salutation / Format',
  };

  const normalizeRubricKey = (category) =>
    category?.toString().trim().replace(/\s+/g, ' ').replace(/[/ _]/g, '').toLowerCase();

  const getCategoryLabel = (category) => {
    const normalized = normalizeRubricKey(category);
    return (
      rubricCategoryLabels[normalized] ||
      category
        .toString()
        .replace(/([A-Z])/g, ' $1')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase())
        .trim()
    );
  };

  const getCategoryTotalMarks = (category, rubricObj = {}, categoryTotalMarks = {}) => {
    if (!category) return 0;
    if (categoryTotalMarks?.[category] !== undefined) return Number(categoryTotalMarks[category]);
    if (rubricObj?.[category] !== undefined) return Number(rubricObj[category]);

    if (categoryTotalMarks?.[getCategoryLabel(category)] !== undefined) return Number(categoryTotalMarks[getCategoryLabel(category)]);
    if (rubricObj?.[getCategoryLabel(category)] !== undefined) return Number(rubricObj[getCategoryLabel(category)]);

    const normalized = normalizeRubricKey(category);
    return normalized === 'content'
      ? 20
      : normalized === 'organization'
      ? 10
      : normalized === 'expression'
      ? 10
      : normalized === 'mechanicalaccuracy'
      ? 5
      : normalized === 'salutationformat'
      ? 5
      : 0;
  };

  const getCategoryPercentage = (score, totalMarks) =>
    totalMarks ? Math.round((Number(score) / Number(totalMarks)) * 100) : 0;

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

  const score = attempt?.obtainedMarks ?? 0;
  const totalMarks = attempt?.totalMarks ?? 0;
  const percentage = attempt?.percentage ?? (totalMarks ? (score / totalMarks) * 100 : 0);
  const isPassed = attempt?.passed ?? (percentage >= 50);

  const totalQuestions = attempt?.questions?.length || 0;
  const answeredCount = attempt?.answers?.filter(a => a.studentAnswer && String(a.studentAnswer).trim() !== "").length || 0;
  const correctCount = attempt?.answers?.filter(a => a.isCorrect).length || 0;
  const incorrectCount = attempt?.answers?.filter(a => !a.isCorrect && a.studentAnswer && String(a.studentAnswer).trim() !== "").length || 0;
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  const timeUsed = attempt?.timeTaken ? `${Math.floor(attempt.timeTaken / 60)}m ${attempt.timeTaken % 60}s` : "N/A";

  const getFilteredQuestions = () => {
    if (!attempt?.questions) return [];
    return attempt.questions.map((q, idx) => {
      const ans = attempt.answers?.find(a => a.questionIndex === idx || a.questionId === q.questionId);
      const isUnanswered = !ans?.studentAnswer || String(ans.studentAnswer).trim() === "";
      return { ...q, index: idx, answer: ans, isUnanswered };
    }).filter(q => {
      if (reviewFilter === "all") return true;
      if (reviewFilter === "correct") return q.answer?.isCorrect;
      if (reviewFilter === "incorrect") return !q.answer?.isCorrect && !q.isUnanswered;
      if (reviewFilter === "unanswered") return q.isUnanswered;
      return true;
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-6"></div>
          <p className="text-slate-400 font-black uppercase tracking-widest text-xs italic">Syncing result data...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
        <div className="bg-slate-900 border border-rose-500/20 rounded-[40px] p-12 max-w-md text-center shadow-2xl">
          <h2 className="text-3xl font-black text-rose-500 mb-4 uppercase italic tracking-tightest">Access Denied</h2>
          <p className="text-slate-400 mb-10 font-medium italic">{error}</p>
          <button
            onClick={() => navigate("/results")}
            className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-indigo-700 transition shadow-lg shadow-indigo-600/20"
          >
            Back to Terminal
          </button>
        </div>
      </div>
    );
  }

  if (!attempt) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
        <div className="text-center">
          <p className="text-slate-400 text-lg italic">Attempt protocol not found.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 p-6 md:p-12 text-slate-100">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-10 flex items-center justify-between">
          <button
            onClick={() => navigate("/results")}
            className="flex items-center gap-2 text-slate-400 hover:text-indigo-400 transition-colors group"
          >
            <span className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center border border-white/5 group-hover:border-indigo-500/30 transition-all">
              ←
            </span>
            <span className="font-black uppercase tracking-widest text-[10px]">Return to History</span>
          </button>
          
          <div className="flex items-center gap-3">
            <div className="w-2 h-6 bg-indigo-500 rounded-full"></div>
            <span className="text-sm font-black uppercase tracking-widest text-slate-400 italic">Assessment Results</span>
          </div>
        </div>

        {/* Professional Results Summary */}
        <div className="bg-slate-900/50 border border-white/5 rounded-[48px] overflow-hidden mb-10 shadow-2xl">
          <div className="p-10 md:p-16">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-12 border-b border-white/5 pb-12">
              <div>
                <h1 className="text-4xl md:text-5xl font-black text-white uppercase italic tracking-tightest mb-4">
                  Assessment Completed <span className="text-emerald-500">✓</span>
                </h1>
                <p className="text-slate-400 font-medium italic text-lg uppercase tracking-widest">
                  {attempt.selectedPart || "Standard"} Assessment
                </p>
              </div>

              <div className="flex items-center gap-8">
                <div className="text-center">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Total Score</p>
                  <p className="text-6xl font-black text-white italic">{score} <span className="text-2xl opacity-30">/ {totalMarks}</span></p>
                </div>
                <div className="w-px h-16 bg-white/5"></div>
                <div className="text-center">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Percentage</p>
                  <p className={`text-6xl font-black italic ${isPassed ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {Math.round(percentage)}%
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-8 mt-12">
              <div className="bg-slate-950 p-6 rounded-3xl border border-white/5">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Questions</p>
                <p className="text-3xl font-black text-white italic">{totalQuestions}</p>
              </div>
              <div className="bg-slate-950 p-6 rounded-3xl border border-white/5">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Answered</p>
                <p className="text-3xl font-black text-indigo-400 italic">{answeredCount}</p>
              </div>
              <div className="bg-slate-950 p-6 rounded-3xl border border-emerald-500/20 bg-emerald-500/5">
                <p className="text-[10px] font-black text-emerald-500 uppercase tracking-widest mb-2">Correct</p>
                <p className="text-3xl font-black text-emerald-400 italic">{correctCount}</p>
              </div>
              <div className="bg-slate-950 p-6 rounded-3xl border border-rose-500/20 bg-rose-500/5">
                <p className="text-[10px] font-black text-rose-500 uppercase tracking-widest mb-2">Incorrect</p>
                <p className="text-3xl font-black text-rose-400 italic">{incorrectCount}</p>
              </div>
              <div className="bg-slate-950 p-6 rounded-3xl border border-white/5">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Unanswered</p>
                <p className="text-3xl font-black text-slate-400 italic">{unansweredCount}</p>
              </div>
            </div>

            <div className="mt-12 flex flex-wrap gap-4">
              <button
                onClick={() => setActiveTab("review")}
                className="bg-indigo-600 text-white px-10 py-4 rounded-2xl hover:bg-indigo-700 transition-all font-black uppercase tracking-widest text-[10px] shadow-xl shadow-indigo-600/20"
              >
                Review Answers
              </button>
              <button
                onClick={() => window.dispatchEvent(new CustomEvent('toggle-ai-assistant'))}
                className="bg-emerald-600/10 text-emerald-400 border border-emerald-500/20 px-10 py-4 rounded-2xl hover:bg-emerald-600/20 transition-all font-black uppercase tracking-widest text-[10px] flex items-center gap-2"
              >
                <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                Ask AI Assistant
              </button>
              <button
                onClick={() => navigate("/assessments")}
                className="bg-white/5 text-white border border-white/10 px-10 py-4 rounded-2xl hover:bg-white/10 transition-all font-black uppercase tracking-widest text-[10px]"
              >
                Return to Assessments
              </button>
              <div className="ml-auto flex items-center gap-3 bg-slate-950 px-6 py-4 rounded-2xl border border-white/5">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Time Used:</span>
                <span className="text-sm font-black text-white italic">{timeUsed}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Results Breakdown by Part */}
        {attempt.partAttempts && attempt.partAttempts.length > 0 && (
          <div className="mb-12 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-150">
            <h2 className="text-sm font-black text-slate-500 uppercase tracking-[0.3em] mb-6 italic px-2">Performance Breakdown</h2>
            <div className="grid md:grid-cols-3 gap-6">
              {attempt.partAttempts.map((part, i) => (
                <div key={i} className="bg-slate-900 border border-white/5 rounded-[32px] p-8 raised-rim">
                  <div className="flex justify-between items-start mb-6">
                    <div>
                      <h3 className="text-lg font-black text-white uppercase italic tracking-tighter">{part.partName}</h3>
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-1">Status: {part.status}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-black text-indigo-400 italic">{Math.round(part.percentage || 0)}%</p>
                    </div>
                  </div>
                  <div className="flex justify-between items-center py-3 border-b border-white/5">
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Score</span>
                    <span className="text-sm font-black text-white italic">{part.obtainedMarks} / {part.totalMarks}</span>
                  </div>
                  <div className="w-full bg-slate-950 h-1.5 rounded-full mt-6 overflow-hidden">
                    <div className="h-full bg-indigo-500" style={{ width: `${part.percentage || 0}%` }}></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI Graded Theory Analysis (if available) */}
        {attempt.aiReport && (
          <div className="bg-indigo-600/5 border border-indigo-500/20 rounded-[48px] p-10 md:p-16 mb-12 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-300">
             <div className="flex items-center gap-4 mb-10">
                <div className="w-16 h-16 bg-indigo-600 rounded-3xl flex items-center justify-center text-white font-black text-2xl shadow-xl shadow-indigo-600/30">AI</div>
                <div>
                  <h2 className="text-3xl font-black text-white uppercase italic tracking-tightest leading-none">Neural Grading Report</h2>
                  <p className="text-indigo-400 font-medium italic mt-1 uppercase tracking-widest text-[10px]">Deep analysis of theoretical submissions</p>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-12">
                <div>
                  <h3 className="text-sm font-black text-slate-500 uppercase tracking-[0.2em] mb-6 italic">Category Breakdown</h3>
                  <div className="space-y-6">
                    {Object.entries(attempt.aiReport.categoryScores || {}).map(([cat, val]) => {
                      const label = getCategoryLabel(cat);
                      return (
                        <div key={cat} className="space-y-2">
                          <div className="flex justify-between text-[10px] font-black uppercase tracking-widest">
                            <span className="text-slate-400">{label}</span>
                            <span className="text-white">{val} Units</span>
                          </div>
                          <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden">
                            <div className="h-full bg-indigo-500" style={{ width: `${(val / 20) * 100}%` }}></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-8">
                  {attempt.aiReport.strengths && attempt.aiReport.strengths.length > 0 && (
                    <div>
                      <h3 className="text-[10px] font-black text-emerald-400 uppercase tracking-widest mb-4 italic px-2 border-l-2 border-emerald-500">Candidate Strengths</h3>
                      <ul className="space-y-3">
                        {attempt.aiReport.strengths.map((s, i) => (
                          <li key={i} className="bg-slate-950/50 p-4 rounded-2xl text-xs text-slate-400 border border-white/5 flex gap-3">
                            <span className="text-emerald-500">✦</span> {s}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {attempt.aiReport.weaknesses && attempt.aiReport.weaknesses.length > 0 && (
                    <div>
                      <h3 className="text-[10px] font-black text-rose-400 uppercase tracking-widest mb-4 italic px-2 border-l-2 border-rose-500">Areas for Optimization</h3>
                      <ul className="space-y-3">
                        {attempt.aiReport.weaknesses.map((w, i) => (
                          <li key={i} className="bg-slate-950/50 p-4 rounded-2xl text-xs text-slate-400 border border-white/5 flex gap-3">
                            <span className="text-rose-500">⚠</span> {w}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
          </div>
        )}

        {/* Detailed Review Section */}
        {activeTab === "review" && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Filters and Navigator */}
            <div className="flex flex-col md:flex-row justify-between items-center gap-6 mb-10 bg-slate-900/50 p-6 rounded-[32px] border border-white/5">
              <div className="flex gap-2">
                {["all", "correct", "incorrect", "unanswered"].map(f => (
                  <button
                    key={f}
                    onClick={() => setReviewFilter(f)}
                    className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                      reviewFilter === f ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20" : "bg-slate-950 text-slate-500 hover:text-slate-300 border border-white/5"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap justify-center gap-2 max-w-md">
                {attempt.questions?.map((_, i) => {
                   const ans = attempt.answers?.find(a => a.questionIndex === i || a.questionId === attempt.questions[i].questionId);
                   const isUn = !ans?.studentAnswer || String(ans.studentAnswer).trim() === "";
                   const isCor = ans?.isCorrect;
                   return (
                    <button
                      key={i}
                      onClick={() => setExpandedQuestion(i)}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center text-[10px] font-black transition-all ${
                        expandedQuestion === i ? "scale-125 z-10 shadow-lg" : ""
                      } ${
                        isUn ? "bg-slate-950 text-slate-600 border border-white/5" :
                        isCor ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" :
                        "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                      }`}
                    >
                      {i + 1}
                    </button>
                   );
                })}
              </div>
            </div>

            {/* Questions List */}
            <div className="space-y-6">
              {getFilteredQuestions().map((q) => {
                const idx = q.index;
                const answer = q.answer;
                const isObjective = Boolean(q.correctAnswer || q.answer || q.options);
                const isCorrect = answer?.isCorrect || false;
                const isUnanswered = q.isUnanswered;
                
                const statusLabel = isUnanswered ? 'Not Answered' : isCorrect ? 'Correct' : 'Incorrect';
                const statusIcon = isUnanswered ? '—' : isCorrect ? '✓' : '✕';
                const statusClass = isUnanswered ? 'border-slate-500/30 bg-slate-500/5 text-slate-500' : isCorrect ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400' : 'border-rose-500/30 bg-rose-500/5 text-rose-400';

                return (
                  <div key={idx} className={`border border-white/5 rounded-[32px] overflow-hidden transition-all duration-300 ${expandedQuestion === idx ? 'bg-slate-900 border-indigo-500/30' : 'bg-slate-900/40 hover:bg-slate-900 hover:border-white/10'}`}>
                    <div className="p-8 cursor-pointer flex justify-between items-start" onClick={() => setExpandedQuestion(expandedQuestion === idx ? null : idx)}>
                      <div className="flex-1">
                        <div className="flex items-center gap-4 mb-4">
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">Question {idx + 1}</span>
                          <span className={`text-[10px] px-3 py-1 rounded-lg font-black uppercase tracking-widest italic border ${statusClass}`}>{statusIcon} {statusLabel}</span>
                          <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Score: {answer?.marks || 0} / {answer?.totalMarks || q.totalMarks || 1}</span>
                        </div>
                        <p className="text-lg font-medium text-slate-100 leading-relaxed italic">{q.question || q.prompt || q.text}</p>
                      </div>
                      <span className={`w-10 h-10 rounded-full bg-slate-950 border border-white/5 flex items-center justify-center text-xl transition-transform duration-300 ${expandedQuestion === idx ? 'rotate-45' : ''}`}>+</span>
                    </div>

                    {expandedQuestion === idx && (
                      <div className="px-8 pb-8 pt-4 space-y-8 animate-in fade-in slide-in-from-top-4 duration-300">
                        <div className="grid md:grid-cols-2 gap-6">
                          <div className="p-6 bg-slate-950 rounded-3xl border border-white/5">
                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3">Your Answer</p>
                            <p className={`text-lg font-bold italic ${isUnanswered ? "text-slate-500" : isCorrect ? "text-emerald-400" : "text-rose-400"}`}>
                                {isUnanswered ? "Not Answered" : (answer?.studentAnswer || "No data recorded")}
                            </p>
                          </div>
                          {(!isCorrect || isUnanswered) && (
                            <div className="p-6 bg-slate-950 rounded-3xl border border-white/5">
                              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3">Correct Answer</p>
                              <p className="text-lg font-bold text-emerald-400 italic">{q.correctAnswer || q.answer || "Neural Verified"}</p>
                            </div>
                          )}
                        </div>

                        {/* Options Display for MCQ */}
                        {q.options && (
                          <div className="space-y-3">
                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest italic">Options</p>
                            <div className="grid sm:grid-cols-2 gap-3">
                              {q.options.map((option, optIdx) => {
                                const isCorrectOpt = String(option).trim().toLowerCase() === String(q.correctAnswer || q.answer || "").trim().toLowerCase();
                                const isSelectedOpt = String(option).trim().toLowerCase() === String(answer?.studentAnswer || "").trim().toLowerCase();
                                return (
                                  <div key={optIdx} className={`p-4 rounded-xl border text-xs font-medium italic transition-all ${isCorrectOpt ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300' : isSelectedOpt ? 'border-rose-500/50 bg-rose-500/10 text-rose-300' : 'border-white/5 bg-slate-950 text-slate-500'}`}>
                                    <span className="font-black mr-3">{String.fromCharCode(65 + optIdx)}.</span>
                                    {option}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* AI Analysis for Theory */}
                        {answer?.aiReport && (
                           <div className="bg-slate-950 rounded-[32px] p-8 border border-indigo-500/10">
                            <h3 className="text-sm font-black text-indigo-400 uppercase tracking-[0.2em] mb-6 italic">Neural Marking Detail</h3>
                            <div className="grid md:grid-cols-2 gap-4 mb-6">
                                {Object.entries(answer.aiReport.categoryScores || {}).map(([cat, val]) => (
                                    <div key={cat} className="bg-slate-900 p-4 rounded-2xl border border-white/5">
                                        <div className="flex justify-between text-[10px] font-black uppercase tracking-widest mb-2">
                                            <span className="text-slate-400">{getCategoryLabel(cat)}</span>
                                            <span className="text-white">{val} / {getCategoryTotalMarks(cat, answer.rubric || {}, answer.aiReport.categoryTotalMarks)}</span>
                                        </div>
                                        <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden">
                                            <div className="h-full bg-indigo-500" style={{ width: `${(val / getCategoryTotalMarks(cat, answer.rubric || {}, answer.aiReport.categoryTotalMarks)) * 100}%` }}></div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {answer.aiReport.feedback && (
                                <div className="p-6 bg-indigo-500/5 rounded-2xl border border-indigo-500/10">
                                    <p className="text-[10px] font-black text-indigo-300 uppercase tracking-widest mb-2 italic">Neural Feedback</p>
                                    <p className="text-sm text-slate-300 italic leading-relaxed">{answer.aiReport.feedback}</p>
                                </div>
                            )}
                           </div>
                        )}

                        {q.explanation && (
                          <div className="p-6 bg-slate-950 rounded-[24px] border-l-4 border-indigo-500">
                            <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-2 italic">Explanation</p>
                            <p className="text-sm text-slate-300 italic leading-relaxed">{q.explanation}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
