import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  RefreshCw,
  Search,
  Target,
  XCircle,
} from "lucide-react";
import API from "../../api/axios";

export default function AdminAttempts() {
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [localSearch, setLocalSearch] = useState("");
  const { searchTerm = "" } = useOutletContext() || {};

  const fetchAttempts = async () => {
    setLoading(true);
    try {
      const res = await API.get("/assessments/attempts");
      setAttempts(res.data?.attempts || []);
    } catch (err) {
      console.error("Failed to fetch attempts:", err);
      setAttempts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttempts();
  }, []);

  const combinedQuery = (localSearch || searchTerm).trim().toLowerCase();

  const filteredAttempts = useMemo(() => {
    return attempts.filter((attempt) => {
      const status = String(attempt.status || "in_progress").toLowerCase();
      if (statusFilter !== "all" && status !== statusFilter) {
        return false;
      }
      if (!combinedQuery) return true;
      const studentName = String(attempt.student?.name || "").toLowerCase();
      const studentEmail = String(attempt.student?.email || "").toLowerCase();
      const title = String(
        attempt.assessment?.name || attempt.quiz?.title || attempt.subject || ""
      ).toLowerCase();
      const subject = String(
        attempt.subject || attempt.assessment?.subject || ""
      ).toLowerCase();

      return (
        studentName.includes(combinedQuery) ||
        studentEmail.includes(combinedQuery) ||
        title.includes(combinedQuery) ||
        subject.includes(combinedQuery) ||
        String(attempt._id || "").toLowerCase().includes(combinedQuery)
      );
    });
  }, [attempts, statusFilter, combinedQuery]);

  const stats = useMemo(() => {
    const completed = attempts.filter((a) =>
      ["marked", "submitted", "completed"].includes(String(a.status || "").toLowerCase())
    );
    const passed = completed.filter(
      (a) => a.passed || Number(a.percentage || 0) >= 50
    );
    const avgPct =
      completed.length > 0
        ? completed.reduce((acc, a) => acc + Number(a.percentage || 0), 0) / completed.length
        : 0;
    return {
      total: attempts.length,
      completed: completed.length,
      passed: passed.length,
      avgPct,
    };
  }, [attempts]);

  const getStatusStyle = (status) => {
    const s = String(status || "").toLowerCase();
    if (s === "marked" || s === "completed" || s === "submitted") {
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800";
    }
    if (s === "in_progress" || s === "started") {
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800";
    }
    return "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header & KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Attempts</p>
          <p className="text-2xl font-extrabold text-[#082B59] dark:text-white mt-1 tabular-nums">
            {stats.total.toLocaleString("en-US")}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Submitted / Graded</p>
          <p className="text-2xl font-extrabold text-[#08B7B0] mt-1 tabular-nums">
            {stats.completed.toLocaleString("en-US")}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Passed Attempts</p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {stats.passed.toLocaleString("en-US")}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Average Score</p>
          <p className="text-2xl font-extrabold text-[#F5B82E] mt-1 tabular-nums">
            {stats.avgPct.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search by student, subject, or assessment..."
            className="w-full pl-10 pr-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#08B7B0]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Filter className="w-4 h-4" />
            <span>Status:</span>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#08B7B0]"
          >
            <option value="all">All Statuses</option>
            <option value="marked">Marked</option>
            <option value="submitted">Submitted</option>
            <option value="completed">Completed</option>
            <option value="in_progress">In Progress</option>
          </select>

          <button
            type="button"
            onClick={fetchAttempts}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#082B59] hover:bg-[#0E3D7A] text-white text-sm font-semibold transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F4F7FB] dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="px-6 py-4">Student</th>
                <th className="px-6 py-4">Assessment / Subject</th>
                <th className="px-6 py-4">Score</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-14 text-center text-slate-500 dark:text-slate-400">
                    Loading assessment attempts...
                  </td>
                </tr>
              ) : filteredAttempts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-14 text-center text-slate-500 dark:text-slate-400">
                    <Target className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    No assessment attempts match your current filters.
                  </td>
                </tr>
              ) : (
                filteredAttempts.map((attempt) => {
                  const title =
                    attempt.assessment?.name ||
                    attempt.quiz?.title ||
                    attempt.subject ||
                    "Assessment";
                  const subtitle =
                    attempt.partName ||
                    attempt.assessment?.subject ||
                    attempt.subject ||
                    "General";
                  const scoreVal = attempt.score ?? attempt.obtainedMarks ?? 0;
                  const totalVal = attempt.total ?? attempt.totalMarks ?? 0;
                  const pct = Number(
                    attempt.percentage ??
                      (totalVal > 0 ? (scoreVal / totalVal) * 100 : 0)
                  );
                  const dateValue = attempt.submittedAt || attempt.createdAt;
                  const isCompleted = ["marked", "submitted", "completed"].includes(
                    String(attempt.status || "").toLowerCase()
                  );

                  return (
                    <tr
                      key={attempt._id}
                      className="hover:bg-[#F4F7FB]/60 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-[#082B59]/10 text-[#082B59] dark:bg-[#08B7B0]/20 dark:text-[#08B7B0] font-bold flex items-center justify-center shrink-0">
                            {(attempt.student?.name || "S").charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {attempt.student?.name || "Student"}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {attempt.student?.email || "—"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-900 dark:text-white">{title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
                      </td>
                      <td className="px-6 py-4 tabular-nums">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {totalVal > 0 ? `${scoreVal} / ${totalVal}` : `${pct.toFixed(0)}%`}
                        </div>
                        <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                          {isCompleted ? (
                            pct >= 50 ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-rose-500" />
                            )
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-amber-500" />
                          )}
                          <span>{pct.toFixed(1)}%</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border capitalize ${getStatusStyle(
                            attempt.status
                          )}`}
                        >
                          {String(attempt.status || "in_progress").replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {dateValue ? new Date(dateValue).toLocaleString() : "—"}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Link
                          to={`/assessment/results/${attempt._id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#082B59] dark:text-[#08B7B0] hover:border-[#08B7B0] transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Review
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
