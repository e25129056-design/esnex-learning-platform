import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import API from "../api/axios";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { Award, ClipboardCheck, ArrowRight, BookOpen } from "lucide-react";

export default function Result() {
  const [results, setResults] = useState([]);
  const [assessmentResults, setAssessmentResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadResults = async () => {
      try {
        const [quizRes, assessmentRes] = await Promise.all([
          API.get("/quizzes/results"),
          API.get("/assessments/student/progress"),
        ]);
        setResults(quizRes.data || []);
        const completedAssessments = (assessmentRes.data?.progress || []).filter(
          (a) =>
            ["submitted", "marked", "completed", "pending-review"].includes(
              a.status
            )
        );
        setAssessmentResults(completedAssessments);
      } catch (err) {
        setError(err.response?.data?.message || "Unable to load results");
      } finally {
        setLoading(false);
      }
    };

    loadResults();
  }, []);

  const allEmpty =
    !loading && results.length === 0 && assessmentResults.length === 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-slate-950">
      <Navbar />

      <div className="bg-[#082B59] text-white py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#08B7B0] mb-1">
              Academic Performance
            </p>
            <h1 className="text-3xl font-extrabold text-white">Examination History</h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Review your scores, percentage benchmarks, and detailed breakdowns for Quizzes and Standard Assessments.
            </p>
          </div>
          <Link to="/dashboard" className="btn-teal text-xs px-5 py-2.5 self-start">
            Back to Dashboard
          </Link>
        </div>
      </div>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        {loading && (
          <div className="card p-8 flex items-center justify-center gap-3 text-slate-600 dark:text-slate-300">
            <div className="w-5 h-5 border-2 border-[#08B7B0] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm font-medium">Loading examination results...</span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {allEmpty && (
          <div className="card p-12 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#082B59]/10 text-[#082B59] dark:text-[#08B7B0] flex items-center justify-center mx-auto">
              <BookOpen className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
              No Examination History Yet
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Complete a course quiz or WASSCE assessment to see your scores here.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link to="/courses" className="btn-primary text-xs">
                Browse Courses
              </Link>
              <Link to="/assessments" className="btn-teal text-xs">
                Take Assessment
              </Link>
            </div>
          </div>
        )}

        {assessmentResults.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Award className="w-5 h-5 text-[#08B7B0]" />
              <h2 className="text-xl font-bold text-[#082B59] dark:text-white">
                Standard Assessments
              </h2>
            </div>
            <div className="grid gap-4">
              {assessmentResults.map((result) => (
                <div
                  key={result._id}
                  className="card p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 hover:border-[#08B7B0]/50 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                        {result.assessmentName}
                      </h3>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded bg-[#F4F7FB] dark:bg-slate-800 text-[#082B59] dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                        Part {result.selectedPart || "A"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                      <span>
                        Score:{" "}
                        <strong className="text-[#082B59] dark:text-white">
                          {result.obtainedMarks} / {result.totalMarks}
                        </strong>
                      </span>
                      <span>
                        Attempted:{" "}
                        <strong className="text-[#08B7B0]">
                          {result.answeredCount ?? 0} / {result.totalQuestions ?? 0}
                        </strong>
                      </span>
                      <span>
                        Percentage:{" "}
                        <strong
                          className={
                            result.percentage >= 50
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400"
                          }
                        >
                          {result.percentage}%
                        </strong>
                      </span>
                      <span className="text-xs text-slate-500">
                        {new Date(
                          result.submittedAt || result.updatedAt
                        ).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <Link
                    to={`/assessment/results/${result._id}`}
                    className="btn-teal text-xs px-5 py-2.5 shrink-0"
                  >
                    Review Analysis <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        {results.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center gap-2.5">
              <ClipboardCheck className="w-5 h-5 text-[#082B59] dark:text-[#08B7B0]" />
              <h2 className="text-xl font-bold text-[#082B59] dark:text-white">
                Topic Quizzes
              </h2>
            </div>
            <div className="grid gap-4">
              {results.map((result) => {
                const pct = result.total
                  ? Math.round((result.score / result.total) * 100)
                  : 0;
                return (
                  <div
                    key={result._id}
                    className="card p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 hover:border-[#082B59]/40 transition-colors"
                  >
                    <div className="space-y-2">
                      <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                        {result.quiz?.title || "Untitled Quiz"}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                        <span>
                          Score:{" "}
                          <strong className="text-[#082B59] dark:text-white">
                            {result.score} / {result.total}
                          </strong>
                        </span>
                        <span>
                          Attempted:{" "}
                          <strong className="text-[#08B7B0]">
                            {result.answeredCount ?? 0} / {result.total ?? 0}
                          </strong>
                        </span>
                        <span>
                          Percentage:{" "}
                          <strong
                            className={
                              pct >= 50
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-red-600 dark:text-red-400"
                            }
                          >
                            {pct}%
                          </strong>
                        </span>
                        <span className="text-xs text-slate-500">
                          {new Date(result.submittedAt).toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <Link
                      to={`/attempt/${result._id}`}
                      className="btn-primary text-xs px-5 py-2.5 shrink-0"
                    >
                      Review Attempt <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
