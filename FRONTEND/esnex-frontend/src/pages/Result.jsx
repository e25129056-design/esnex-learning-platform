import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import API from "../api/axios";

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
          API.get("/assessments/student/progress")
        ]);
        setResults(quizRes.data || []);
        // Only show completed/submitted assessments in the results list
        const completedAssessments = (assessmentRes.data?.progress || []).filter(a => 
          ["submitted", "marked", "completed", "pending-review"].includes(a.status)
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

  const allEmpty = !loading && results.length === 0 && assessmentResults.length === 0;

  return (
    <div className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100 sm:px-12">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 rounded-3xl border border-white/10 bg-slate-900/90 p-8 shadow-card">
          <p className="text-sm uppercase tracking-[0.25em] text-sky-300">Performance Terminal</p>
          <h1 className="mt-4 text-4xl font-semibold text-white">Examination History</h1>
          <p className="max-w-2xl text-slate-400">
            Review your overall scores, percentage benchmarks, and detailed attempt breakdowns for both Quizzes and Standard Assessments.
          </p>
        </div>

        {loading && (
          <div className="flex items-center gap-3 text-slate-400 animate-pulse">
            <div className="w-5 h-5 border-2 border-sky-500 border-t-transparent rounded-full animate-spin"></div>
            Loading performance data...
          </div>
        )}
        {error && <p className="text-rose-400 p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl">{error}</p>}

        {allEmpty && (
          <div className="rounded-3xl border border-white/10 bg-slate-900/90 p-12 text-center shadow-card">
            <p className="text-slate-400 italic">No examination history found in the neural records.</p>
            <Link to="/courses" className="inline-block mt-6 text-sky-400 hover:text-sky-300 font-bold uppercase tracking-widest text-xs">Start a Course to Begin</Link>
          </div>
        )}

        <div className="space-y-12">
          {/* ASSESSMENTS SECTION */}
          {assessmentResults.length > 0 && (
            <section>
              <div className="flex items-center gap-3 mb-6">
                <div className="w-2 h-8 bg-sky-500 rounded-full"></div>
                <h2 className="text-2xl font-bold text-white uppercase tracking-tighter italic">Standard Assessments</h2>
              </div>
              <div className="grid gap-4">
                {assessmentResults.map((result) => (
                  <div key={result._id} className="group rounded-3xl border border-white/10 bg-slate-900/90 p-6 shadow-card transition hover:-translate-y-0.5 hover:bg-slate-900 hover:border-sky-500/30">
                    <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-2xl font-semibold text-white group-hover:text-sky-300 transition-colors">{result.assessmentName}</h3>
                          <span className="px-3 py-0.5 bg-sky-500/10 text-sky-400 text-[10px] font-black uppercase tracking-widest rounded-lg border border-sky-500/20 italic">
                            Part {result.selectedPart || 'A'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                          <p className="text-slate-300 font-medium">
                            Score: <span className="text-white font-black">{result.obtainedMarks} / {result.totalMarks}</span>
                          </p>
                          <p className="text-slate-300 font-medium">
                            Attempted: <span className="text-sky-400 font-black">{result.answeredCount ?? 0} / {result.totalQuestions ?? 0}</span>
                          </p>
                          <p className="text-slate-300 font-medium">
                            Percentage: <span className={`font-black ${result.percentage >= 50 ? 'text-emerald-400' : 'text-rose-400'}`}>{result.percentage}%</span>
                          </p>
                          <p className="text-sm text-slate-500 italic">
                            {new Date(result.submittedAt || result.updatedAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                      <Link
                        to={`/assessment/results/${result._id}`}
                        className="inline-flex items-center justify-center rounded-2xl bg-sky-500 px-8 py-4 text-sm font-black uppercase tracking-widest text-slate-950 transition hover:bg-sky-400 shadow-lg shadow-sky-500/20 active:scale-95"
                      >
                        Review Analysis
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* QUIZZES SECTION */}
          {results.length > 0 && (
            <section>
              <div className="flex items-center gap-3 mb-6">
                <div className="w-2 h-8 bg-indigo-500 rounded-full"></div>
                <h2 className="text-2xl font-bold text-white uppercase tracking-tighter italic">Topic Quizzes</h2>
              </div>
              <div className="grid gap-4">
                {results.map((result) => (
                  <div key={result._id} className="group rounded-3xl border border-white/10 bg-slate-900/90 p-6 shadow-card transition hover:-translate-y-0.5 hover:bg-slate-900 hover:border-indigo-500/30">
                    <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                      <div className="flex-1">
                        <h3 className="text-2xl font-semibold text-white group-hover:text-indigo-300 transition-colors mb-2">{result.quiz?.title || "Untitled Quiz"}</h3>
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                          <p className="text-slate-300 font-medium">
                            Score: <span className="text-white font-black">{result.score} / {result.total}</span>
                          </p>
                          <p className="text-slate-300 font-medium">
                            Attempted: <span className="text-sky-400 font-black">{result.answeredCount ?? 0} / {result.total ?? 0}</span>
                          </p>
                          <p className="text-slate-300 font-medium">
                            Percentage: <span className={`font-black ${(result.score/result.total*100) >= 50 ? 'text-emerald-400' : 'text-rose-400'}`}>{Math.round(result.score/result.total*100)}%</span>
                          </p>
                          <p className="text-sm text-slate-500 italic">
                            {new Date(result.submittedAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                      <Link
                        to={`/attempt/${result._id}`}
                        className="inline-flex items-center justify-center rounded-2xl bg-indigo-500 px-8 py-4 text-sm font-black uppercase tracking-widest text-white transition hover:bg-indigo-400 shadow-lg shadow-indigo-500/20 active:scale-95"
                      >
                        Review Attempt
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
