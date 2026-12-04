import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import API from "../api/axios";

export default function ResultReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("results"); // results, review
  const [expandedQuestion, setExpandedQuestion] = useState(null);

  useEffect(() => {
    const loadAttempt = async () => {
      try {
        const res = await API.get(`/quizzes/attempt/${id}`);
        setAttempt(res.data);
      } catch (err) {
        console.error(err);
        setError(err.response?.data?.message || "Protocol retrieval failure.");
      } finally {
        setLoading(false);
      }
    };

    loadAttempt();
  }, [id]);

  const safeAnswer = (answer) => {
    if (answer === undefined || answer === null || answer === "") return "Not Answered";
    return Array.isArray(answer) ? answer.join(", ") : String(answer);
  };

  const getCorrectAnswerText = (q) => {
    return q.correctAnswer || q.answer || q.sampleAnswer || "N/A";
  };

  const isCorrectAnswer = (userAnswer, q) => {
    const userText = safeAnswer(userAnswer).toLowerCase().trim();
    const correctText = safeAnswer(getCorrectAnswerText(q)).toLowerCase().trim();
    return userText !== "not answered" && userText === correctText;
  };

  const getGrade = (percentage) => {
    if (percentage >= 75) return { grade: "A1", label: "Excellent" };
    if (percentage >= 50) return { grade: "C6", label: "Pass" };
    return { grade: "F9", label: "Fail" };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error || !attempt) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 text-center">
        <div className="bg-slate-900 border border-rose-500/20 rounded-[40px] p-12 max-w-md shadow-2xl">
          <h2 className="text-3xl font-black text-rose-500 mb-4 uppercase italic">Access Denied</h2>
          <p className="text-slate-400 mb-10 font-medium italic">{error || "Attempt not found."}</p>
          <button onClick={() => navigate("/results")} className="bg-indigo-600 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest text-xs">Back to Terminal</button>
        </div>
      </div>
    );
  }

  const quiz = attempt.quiz;
  const answers = attempt.answers;
  const totalQuestions = quiz?.questions?.length || 0;
  const answeredCount = attempt.answeredCount ?? 0;
  const correctCount = attempt.score ?? 0;
  const incorrectCount = Math.max(0, answeredCount - correctCount);
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);
  const percentage = attempt.percentage ?? (attempt.total ? Math.round((attempt.score / attempt.total) * 100) : 0);
  const isPassed = percentage >= 50;

  return (
    <div className="min-h-screen bg-slate-950 p-6 md:p-12 text-slate-100">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-10 flex items-center justify-between">
          <button
            onClick={() => navigate("/results")}
            className="flex items-center gap-2 text-slate-400 hover:text-indigo-400 transition-colors group"
          >
            <span className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center border border-white/5 group-hover:border-indigo-500/30 transition-all">←</span>
            <span className="font-black uppercase tracking-widest text-[10px]">Return to History</span>
          </button>
          <div className="flex items-center gap-3">
            <div className="w-2 h-6 bg-indigo-500 rounded-full"></div>
            <span className="text-sm font-black uppercase tracking-widest text-slate-400 italic">Quiz Analysis</span>
          </div>
        </div>

        {/* Professional Summary */}
        <div className={`relative overflow-hidden rounded-[48px] border border-white/5 p-12 mb-10 shadow-2xl ${isPassed ? "bg-gradient-to-br from-emerald-600/10 to-teal-900/10 border-emerald-500/20" : "bg-gradient-to-br from-rose-600/10 to-red-950/10 border-rose-500/20"}`}>
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-12">
              <div>
                <h1 className="text-4xl font-black text-white uppercase italic tracking-tightest leading-none mb-4">{quiz.title}</h1>
                <p className="text-slate-400 font-medium italic uppercase tracking-widest text-xs">Topic Proficiency Check</p>
              </div>

              <div className="flex items-center gap-12">
                <div className="text-center">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Score</p>
                  <p className="text-5xl font-black text-white italic">{attempt.score} <span className="text-xl opacity-30">/ {attempt.total}</span></p>
                </div>
                <div className="text-center">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Percentage</p>
                  <p className={`text-5xl font-black italic ${isPassed ? 'text-emerald-400' : 'text-rose-400'}`}>{percentage}%</p>
                </div>
              </div>
            </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-12">
            {[
                { label: 'Attempted', val: answeredCount, color: 'text-indigo-400' },
                { label: 'Correct', val: correctCount, color: 'text-emerald-400' },
                { label: 'Incorrect', val: incorrectCount, color: 'text-rose-400' },
                { label: 'Unanswered', val: unansweredCount, color: 'text-slate-500' }
            ].map((s, i) => (
                <div key={i} className="bg-slate-900/50 border border-white/5 rounded-3xl p-8">
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">{s.label}</p>
                    <p className={`text-3xl font-black italic ${s.color}`}>{s.val}</p>
                </div>
            ))}
        </div>

        {/* Detailed Review */}
        <div className="space-y-6">
          <h2 className="text-sm font-black text-slate-500 uppercase tracking-[0.3em] mb-8 italic">Review Protocol</h2>
          {quiz.questions.map((q, i) => {
            const userAnswer = answers[i];
            const isCorrect = isCorrectAnswer(userAnswer, q);
            const isUnanswered = !userAnswer || String(userAnswer).trim() === "";

            return (
              <div key={i} className={`border border-white/5 rounded-[32px] overflow-hidden transition-all duration-300 ${expandedQuestion === i ? 'bg-slate-900 border-indigo-500/30' : 'bg-slate-900/40 hover:bg-slate-900'}`}>
                <div className="p-8 cursor-pointer flex justify-between items-start" onClick={() => setExpandedQuestion(expandedQuestion === i ? null : i)}>
                  <div className="flex-1">
                    <div className="flex items-center gap-4 mb-4">
                      <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">UNIT {i + 1}</span>
                      <span className={`text-[10px] px-3 py-1 rounded-lg font-black uppercase tracking-widest italic border ${isCorrect ? 'border-emerald-500/30 text-emerald-400' : 'border-rose-500/30 text-rose-400'}`}>
                        {isCorrect ? "✓ Accurate" : isUnanswered ? "✕ Bypassed" : "✕ Deviation"}
                      </span>
                    </div>
                    <p className="text-lg font-medium text-slate-100 italic leading-relaxed">{q.question || q.text}</p>
                  </div>
                  <span className={`w-10 h-10 rounded-full bg-slate-950 border border-white/5 flex items-center justify-center text-xl transition-all ${expandedQuestion === i ? 'rotate-45' : ''}`}>+</span>
                </div>

                {expandedQuestion === i && (
                  <div className="px-8 pb-8 pt-4 animate-in fade-in slide-in-from-top-4 duration-300">
                    <div className="grid md:grid-cols-2 gap-6 mb-8">
                       <div className="p-6 bg-slate-950 rounded-3xl border border-white/5">
                         <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3">Your Answer</p>
                         <p className={`text-lg font-bold italic ${isCorrect ? "text-emerald-400" : "text-rose-400"}`}>{safeAnswer(userAnswer)}</p>
                       </div>
                       {!isCorrect && (
                         <div className="p-6 bg-slate-950 rounded-3xl border border-white/5">
                           <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3">Correct Answer</p>
                           <p className="text-lg font-bold text-emerald-400 italic">{getCorrectAnswerText(q)}</p>
                         </div>
                       )}
                    </div>
                    {q.explanation && (
                      <div className="p-6 bg-indigo-500/5 border-l-4 border-indigo-500 rounded-2xl">
                        <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-2 italic">Neural Commentary</p>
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
    </div>
  );
}
