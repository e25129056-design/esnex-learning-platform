import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import API from "../api/axios";
import Navbar from "../components/Navbar";
import QuestionImages from "../components/QuestionImages";
import FormattedExamText from "../components/FormattedExamText";
import {
  formatDisplayText,
  extractWorkingAndFinal,
  getQuestionImagesList,
  getAnswerImagesList,
} from "../utils/formatAnswer";
import { ArrowLeft, CheckCircle2, XCircle, HelpCircle, ChevronDown } from "lucide-react";

export default function ResultReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedQuestion, setExpandedQuestion] = useState(null);

  useEffect(() => {
    const loadAttempt = async () => {
      try {
        const res = await API.get(`/quizzes/attempt/${id}`);
        setAttempt(res.data);
      } catch (err) {
        console.error(err);
        setError(err.response?.data?.message || "Unable to retrieve quiz attempt.");
      } finally {
        setLoading(false);
      }
    };

    loadAttempt();
  }, [id]);

  const safeAnswer = (answer) => {
    const text = formatDisplayText(answer);
    return text || "Not Answered";
  };

  const getCorrectAnswerText = (q) => {
    const { finalAnswer, fullAnswer } = extractWorkingAndFinal(q);
    return finalAnswer || fullAnswer || "N/A";
  };

  const isCorrectAnswer = (userAnswer, q) => {
    const userText = safeAnswer(userAnswer).toLowerCase().trim();
    const correctText = safeAnswer(getCorrectAnswerText(q)).toLowerCase().trim();
    return userText !== "not answered" && userText === correctText;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-[#08B7B0] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !attempt) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center p-6 text-center">
          <div className="card p-10 max-w-md w-full space-y-4">
            <h2 className="text-2xl font-bold text-red-600">Attempt Unavailable</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {error || "Attempt not found."}
            </p>
            <button
              onClick={() => navigate("/results")}
              className="btn-primary w-full py-3"
            >
              Back to Results
            </button>
          </div>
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
  const percentage =
    attempt.percentage ??
    (attempt.total ? Math.round((attempt.score / attempt.total) * 100) : 0);
  const isPassed = percentage >= 50;

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950">
      <Navbar />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate("/results")}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#082B59] dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to Examination History
          </button>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Quiz Review
          </span>
        </div>

        {/* Summary Card */}
        <div className="bg-[#082B59] text-white rounded-2xl p-8 flex flex-col md:flex-row md:items-center justify-between gap-8 shadow-lg">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#08B7B0] mb-1">
              Topic Proficiency Check
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">{quiz.title}</h1>
          </div>

          <div className="flex items-center gap-8 tabular-nums">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-300">Score</p>
              <p className="text-3xl font-extrabold">
                {attempt.score}{" "}
                <span className="text-lg text-slate-300 font-semibold">
                  / {attempt.total}
                </span>
              </p>
            </div>
            <div className="w-px h-12 bg-white/15" />
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-300">
                Percentage
              </p>
              <p
                className={`text-3xl font-extrabold ${
                  isPassed ? "text-[#08B7B0]" : "text-[#F5B82E]"
                }`}
              >
                {percentage}%
              </p>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 tabular-nums">
          {[
            { label: "Attempted", val: answeredCount, color: "text-[#082B59] dark:text-white" },
            { label: "Correct", val: correctCount, color: "text-emerald-600 dark:text-emerald-400" },
            { label: "Incorrect", val: incorrectCount, color: "text-red-600 dark:text-red-400" },
            { label: "Unanswered", val: unansweredCount, color: "text-slate-500 dark:text-slate-400" },
          ].map((s, i) => (
            <div key={i} className="card p-5">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {s.label}
              </p>
              <p className={`text-2xl font-extrabold ${s.color}`}>{s.val}</p>
            </div>
          ))}
        </div>

        {/* Detailed Question Review */}
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
            Question Breakdown
          </h2>
          {quiz.questions.map((q, i) => {
            const userAnswer = answers[i];
            const isCorrect = isCorrectAnswer(userAnswer, q);
            const isUnanswered = !formatDisplayText(userAnswer);
            const isExpanded = expandedQuestion === i;
            const { working, finalAnswer, fullAnswer } = extractWorkingAndFinal(q);
            const questionImages = getQuestionImagesList(q);
            const answerImages = getAnswerImagesList(q);
            const subjectHint = quiz?.subject || quiz?.title || "";

            return (
              <div key={i} className="card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedQuestion(isExpanded ? null : i)}
                  className="w-full p-6 text-left flex justify-between items-start gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        Question {i + 1}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded ${
                          isCorrect
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400"
                            : isUnanswered
                            ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                            : "bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400"
                        }`}
                      >
                        {isCorrect ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : isUnanswered ? (
                          <HelpCircle className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        {isCorrect ? "Correct" : isUnanswered ? "Unanswered" : "Incorrect"}
                      </span>
                    </div>
                    <p className="text-base font-semibold text-[#082B59] dark:text-white whitespace-pre-line">
                      <FormattedExamText text={formatDisplayText(q.question || q.text)} />
                    </p>
                  </div>
                  <ChevronDown
                    className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${
                      isExpanded ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {isExpanded && (
                  <div className="px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
                    {questionImages.length > 0 && (
                      <QuestionImages
                        image={questionImages}
                        questionNumber={q.number || i + 1}
                        subject={subjectHint}
                      />
                    )}
                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                          Your Answer
                        </p>
                        <p
                          className={`text-sm font-bold whitespace-pre-line ${
                            isCorrect
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {safeAnswer(userAnswer)}
                        </p>
                      </div>
                      <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-900/15">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                          Expected Answer
                        </p>
                        <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 whitespace-pre-line">
                          {finalAnswer || fullAnswer || "N/A"}
                        </p>
                      </div>
                    </div>
                    {working && (
                      <div className="p-4 rounded-xl bg-sky-50/70 dark:bg-sky-900/15 border border-sky-200/70 dark:border-sky-800/50">
                        <p className="text-xs font-bold text-[#082B59] dark:text-sky-300 mb-1">
                          Step-by-Step Working
                        </p>
                        <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                          {working}
                        </p>
                      </div>
                    )}
                    {answerImages.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Solution Diagram
                        </p>
                        <QuestionImages
                          image={answerImages}
                          questionNumber={q.number || i + 1}
                          subject={subjectHint}
                          label="Solution diagram"
                        />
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
      </div>
    </div>
  );
}
