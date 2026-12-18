import { useEffect, useMemo, useState } from "react";
import API from "../api/axios";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  CartesianGrid,
  AreaChart,
  Area,
} from "recharts";
import {
  TrendingUp,
  Users,
  CheckCircle2,
  Award,
  Target,
  RefreshCw,
  AlertTriangle,
  BarChart3,
} from "lucide-react";

const CHART_COLORS = ["#082B59", "#08B7B0", "#F5B82E", "#10B981", "#2563EB", "#64748B"];

export default function AdminAnalytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await API.get("/analytics/deep");
      setData(res.data);
    } catch (err) {
      console.error("Analytics error:", err);
      setError("Failed to load platform analytics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const summary = data?.summary || { totalAttempts: 0, avgScore: 0, passRate: 0, passCount: 0 };
  const subjectBreakdown = data?.subjectBreakdown || [];
  const topicBreakdown = data?.topicBreakdown || [];
  const topStudents = data?.topStudents || [];
  const trends = data?.trends || [];

  // Derive real performance highlights from API data (no hardcoded numbers)
  const insights = useMemo(() => {
    const items = [];
    if (summary.totalAttempts > 0) {
      items.push({
        title: "Overall Pass Rate",
        desc: `${summary.passCount || 0} out of ${summary.totalAttempts} graded attempts met the passing benchmark (${(summary.passRate || 0).toFixed(1)}%).`,
      });
      items.push({
        title: "Average Assessment Score",
        desc: `Learners averaged ${(summary.avgScore || 0).toFixed(1)}% across all completed assessments.`,
      });
    }
    if (subjectBreakdown.length > 0) {
      const sorted = [...subjectBreakdown].sort((a, b) => b.avgScore - a.avgScore);
      const strongest = sorted[0];
      const weakest = sorted[sorted.length - 1];
      items.push({
        title: `Highest Performing Subject: ${strongest.subject}`,
        desc: `Average score of ${strongest.avgScore.toFixed(1)}% across ${strongest.attempts} attempt(s).`,
      });
      if (sorted.length > 1) {
        items.push({
          title: `Needs Attention: ${weakest.subject}`,
          desc: `Average score of ${weakest.avgScore.toFixed(1)}% with a ${weakest.passRate.toFixed(1)}% pass rate.`,
        });
      }
    }
    return items;
  }, [summary, subjectBreakdown]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <div className="w-10 h-10 border-4 border-[#082B59]/20 border-t-[#08B7B0] rounded-full animate-spin" />
          <p className="text-sm font-medium">Loading analytics data...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-8 max-w-xl mx-auto text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Analytics Unavailable</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {error || "Unable to fetch analytics data."}
        </p>
        <button
          type="button"
          onClick={loadAnalytics}
          className="px-5 py-2.5 rounded-xl bg-[#082B59] text-white text-sm font-semibold hover:bg-[#0E3D7A] transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  const topicDisplayData = topicBreakdown.slice(0, 8);
  const sortedSubjects = [...subjectBreakdown].sort((a, b) => b.avgScore - a.avgScore);
  const failCount = Math.max(0, (summary.totalAttempts || 0) - (summary.passCount || 0));
  const pieData =
    summary.totalAttempts > 0
      ? [
          { name: "Passed", value: summary.passCount || 0 },
          { name: "Needs Improvement", value: failCount },
        ]
      : [{ name: "No Data", value: 1 }];

  return (
    <div className="space-y-6 pb-16">
      {/* Header action strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#082B59]/10 text-[#082B59] dark:bg-[#08B7B0]/20 dark:text-[#08B7B0] flex items-center justify-center">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#082B59] dark:text-white">
              Assessment & Performance Analytics
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live metrics aggregated from graded and submitted student attempts
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadAnalytics}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-[#08B7B0] transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh Data
        </button>
      </div>

      {/* Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          {
            label: "Total Graded Attempts",
            value: (summary.totalAttempts || 0).toLocaleString("en-US"),
            icon: Users,
            color: "text-[#082B59] dark:text-blue-300",
            bg: "bg-[#082B59]/10 dark:bg-blue-950/60",
          },
          {
            label: "Pass Rate",
            value: `${(summary.passRate || 0).toFixed(1)}%`,
            icon: CheckCircle2,
            color: "text-emerald-600 dark:text-emerald-400",
            bg: "bg-emerald-500/15",
          },
          {
            label: "Average Score",
            value: `${(summary.avgScore || 0).toFixed(1)}%`,
            icon: Target,
            color: "text-[#08B7B0]",
            bg: "bg-[#08B7B0]/15",
          },
          {
            label: "Passed Attempts",
            value: (summary.passCount || 0).toLocaleString("en-US"),
            icon: Award,
            color: "text-amber-700 dark:text-[#F5B82E]",
            bg: "bg-[#F5B82E]/20",
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm"
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4 ${stat.bg}`}>
                <Icon className={`w-5 h-5 ${stat.color}`} />
              </div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {stat.label}
              </p>
              <p className="text-3xl font-extrabold text-[#082B59] dark:text-white mt-1 tabular-nums">
                {stat.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Trends & Pass/Fail */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="mb-6">
            <h3 className="text-base font-bold text-[#082B59] dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#08B7B0]" />
              6-Month Attempt Activity
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Completed exam volume by month
            </p>
          </div>
          <div className="h-[280px] w-full">
            {trends.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                No trend data available yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trends}>
                  <defs>
                    <linearGradient id="colorAttempts" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#08B7B0" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#08B7B0" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#64748B" }} />
                  <YAxis axisLine={false} tickLine={false} allowDecimals={false} tick={{ fontSize: 12, fill: "#64748B" }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="attempts"
                    name="Attempts"
                    stroke="#08B7B0"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#colorAttempts)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col">
          <div className="mb-4">
            <h3 className="text-base font-bold text-[#082B59] dark:text-white">
              Pass vs Needs Improvement
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Based on 50% benchmark
            </p>
          </div>
          <div className="h-[240px] w-full relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={88}
                  paddingAngle={summary.totalAttempts > 0 ? 5 : 0}
                  dataKey="value"
                  stroke="none"
                >
                  {pieData.map((_, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={
                        summary.totalAttempts === 0
                          ? "#CBD5E1"
                          : index === 0
                          ? "#10B981"
                          : "#EF4444"
                      }
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-extrabold text-[#082B59] dark:text-white tabular-nums">
                {(summary.passRate || 0).toFixed(0)}%
              </span>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                Pass Rate
              </span>
            </div>
          </div>
          <div className="flex justify-center gap-6 border-t border-slate-100 dark:border-slate-800 pt-4 mt-auto text-xs font-semibold text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span>Passed</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              <span>Below 50%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Subject Breakdown */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        <div>
          <h3 className="text-base font-bold text-[#082B59] dark:text-white">
            Subject Performance Breakdown
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Average scores and pass rates across subjects
          </p>
        </div>

        {sortedSubjects.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            No subject performance records available yet.
          </p>
        ) : (
          <div className="grid lg:grid-cols-2 gap-8 items-center">
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sortedSubjects} layout="vertical">
                  <XAxis type="number" domain={[0, 100]} hide />
                  <YAxis
                    dataKey="subject"
                    type="category"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fontWeight: 600, fill: "#475569" }}
                    width={120}
                  />
                  <Tooltip />
                  <Bar dataKey="avgScore" name="Avg Score (%)" radius={[0, 6, 6, 0]}>
                    {sortedSubjects.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-3">
              {sortedSubjects.map((s, i) => (
                <div
                  key={s.subject}
                  className="flex items-center gap-4 p-4 bg-[#F4F7FB] dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800"
                >
                  <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-bold text-xs text-[#082B59] dark:text-white shrink-0">
                    {i + 1}
                  </div>
                  <div className="flex-1 space-y-1.5 min-w-0">
                    <div className="flex justify-between items-center text-sm font-bold text-slate-900 dark:text-white">
                      <span className="truncate">{s.subject}</span>
                      <span className="text-[#08B7B0] tabular-nums">{s.avgScore.toFixed(1)}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, s.avgScore)}%`,
                          backgroundColor: CHART_COLORS[i % CHART_COLORS.length],
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{s.attempts} attempt(s)</span>
                      <span>Pass Rate: {s.passRate.toFixed(1)}%</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Topic Breakdown */}
      {topicDisplayData.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#082B59] dark:text-white">Topic Mastery</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Topic accuracy across assessment submissions
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {topicDisplayData.map((t, i) => (
              <div
                key={`${t.topic}-${i}`}
                className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-500">#{i + 1}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      t.precision > 70
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : t.precision > 40
                        ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                        : "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                    }`}
                  >
                    {t.precision > 70 ? "Strong" : t.precision > 40 ? "Moderate" : "Needs Review"}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate" title={t.topic}>
                  {t.topic}
                </h4>
                <div className="space-y-1.5">
                  <div className="flex justify-between items-baseline tabular-nums">
                    <span className="text-lg font-extrabold text-[#082B59] dark:text-[#08B7B0]">
                      {Number(t.precision || 0).toFixed(1)}%
                    </span>
                    <span className="text-xs text-slate-500">{t.samples} sample(s)</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#08B7B0] rounded-full"
                      style={{ width: `${Math.min(100, Number(t.precision || 0))}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top Students & Dynamic Insights */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#082B59] dark:text-white">Top Performing Students</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Highest cumulative assessment averages
            </p>
          </div>
          <div className="space-y-3">
            {topStudents.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No graded student results available yet.
              </p>
            ) : (
              topStudents.map((student, i) => (
                <div
                  key={`${student.email}-${i}`}
                  className="flex items-center justify-between p-4 bg-[#F4F7FB] dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#082B59]/10 text-[#082B59] dark:bg-[#08B7B0]/20 dark:text-[#08B7B0] font-bold flex items-center justify-center shrink-0">
                      {student.name?.charAt(0)?.toUpperCase() || "S"}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {student.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {student.email}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-3 tabular-nums">
                    <p className="text-base font-extrabold text-[#08B7B0]">
                      {Number(student.avgScore || 0).toFixed(1)}%
                    </p>
                    <p className="text-xs text-slate-500">{student.attempts} attempt(s)</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#082B59] dark:text-white">Performance Summary</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically calculated from recorded attempts
            </p>
          </div>
          {insights.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Performance summary insights will appear once students complete assessments.
            </p>
          ) : (
            <div className="space-y-4">
              {insights.map((insight, i) => (
                <div
                  key={i}
                  className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1"
                >
                  <h4 className="text-sm font-bold text-[#082B59] dark:text-white">{insight.title}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {insight.desc}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
