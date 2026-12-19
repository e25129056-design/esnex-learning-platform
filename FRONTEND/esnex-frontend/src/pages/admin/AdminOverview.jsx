import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  Award,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import API from "../../api/axios";

export default function AdminOverview() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [users, setUsers] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [paymentSummary, setPaymentSummary] = useState(null);
  const [certificates, setCertificates] = useState([]);

  const fetchOverviewData = async () => {
    setLoading(true);
    try {
      const [
        coursesRes,
        assessmentsRes,
        usersRes,
        attemptsRes,
        paymentRes,
        certRes,
      ] = await Promise.all([
        API.get("/courses").catch(() => ({ data: { courses: [] } })),
        API.get("/assessments/global").catch(() => ({ data: { assessments: [] } })),
        API.get("/auth/users").catch(() => ({ data: { users: [] } })),
        API.get("/assessments/attempts").catch(() => ({ data: { attempts: [] } })),
        API.get("/payments/admin/summary").catch(() => ({ data: { data: null } })),
        API.get("/certificates").catch(() => ({ data: { certificates: [] } })),
      ]);

      setCourses(coursesRes.data?.courses || []);
      setAssessments(assessmentsRes.data?.assessments || []);
      setUsers(usersRes.data?.users || []);
      setAttempts(attemptsRes.data?.attempts || []);
      setPaymentSummary(paymentRes.data?.data || null);
      setCertificates(certRes.data?.certificates || []);
    } catch (err) {
      console.error("Failed to fetch overview data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverviewData();
  }, []);

  const totalRevenue = Number(paymentSummary?.totalRevenue || 0);

  const stats = [
    {
      label: "Total Users",
      value: users.length.toLocaleString("en-US"),
      subtext: `${users.filter((u) => (u.roleString || u.role || "student") === "student").length} students`,
      icon: Users,
      iconBg: "bg-[#082B59]/10 text-[#082B59] dark:bg-blue-950/60 dark:text-blue-300",
      to: "/admin/users",
    },
    {
      label: "Courses",
      value: courses.length.toLocaleString("en-US"),
      subtext: `${courses.filter((c) => c.status === "published").length} published`,
      icon: BookOpen,
      iconBg: "bg-[#08B7B0]/15 text-[#08B7B0]",
      to: "/admin/courses",
    },
    {
      label: "Total Revenue",
      value: `D${totalRevenue.toLocaleString("en-US")}`,
      subtext: `${paymentSummary?.successfulPayments ?? paymentSummary?.completedPayments ?? 0} verified payments`,
      icon: CreditCard,
      iconBg: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      to: "/admin/payments",
    },
    {
      label: "Certificates & Attempts",
      value: certificates.length.toLocaleString("en-US"),
      subtext: `${attempts.length} exam attempts • ${assessments.length} exams`,
      icon: Award,
      iconBg: "bg-[#F5B82E]/20 text-amber-700 dark:text-[#F5B82E]",
      to: "/admin/certificates",
    },
  ];

  // Build real 6-month activity trend from attempts and user signups
  const overviewTrend = useMemo(() => {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const buckets = [];
    const now = new Date();
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({
        key: `${d.getFullYear()}-${d.getMonth()}`,
        month: months[d.getMonth()],
        attempts: 0,
        signups: 0,
      });
    }
    const bucketMap = new Map(buckets.map((b) => [b.key, b]));

    attempts.forEach((a) => {
      const dt = new Date(a.createdAt || a.submittedAt || 0);
      if (Number.isNaN(dt.getTime())) return;
      const entry = bucketMap.get(`${dt.getFullYear()}-${dt.getMonth()}`);
      if (entry) entry.attempts += 1;
    });

    users.forEach((u) => {
      const dt = new Date(u.createdAt || 0);
      if (Number.isNaN(dt.getTime())) return;
      const entry = bucketMap.get(`${dt.getFullYear()}-${dt.getMonth()}`);
      if (entry) entry.signups += 1;
    });

    return buckets;
  }, [attempts, users]);

  const recentActivities = useMemo(() => {
    const items = [];
    users.slice(0, 3).forEach((u) => {
      items.push({
        id: `u-${u._id}`,
        title: `New account: ${u.name || "User"}`,
        detail: `${u.email || ""} (${u.roleString || u.role || "student"})`,
        date: u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "Active",
        icon: UserPlus,
        color: "text-[#08B7B0] bg-[#08B7B0]/10",
      });
    });
    attempts.slice(0, 3).forEach((a) => {
      items.push({
        id: `a-${a._id}`,
        title: `${a.student?.name || "Student"} attempted ${a.assessment?.name || a.quiz?.title || a.subject || "Assessment"}`,
        detail: `Score: ${a.score ?? 0}/${a.total ?? a.totalMarks ?? 0} • ${a.status || "submitted"}`,
        date: a.createdAt ? new Date(a.createdAt).toLocaleDateString() : "Recent",
        icon: ClipboardCheck,
        color: "text-[#082B59] dark:text-blue-300 bg-[#082B59]/10 dark:bg-blue-950/60",
      });
    });
    return items.slice(0, 6);
  }, [users, attempts]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <div className="w-10 h-10 border-4 border-[#082B59]/20 border-t-[#08B7B0] rounded-full animate-spin" />
          <p className="text-sm font-medium">Loading platform overview...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <button
              key={stat.label}
              type="button"
              onClick={() => navigate(stat.to)}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm hover:border-[#08B7B0] hover:shadow-md transition-all group"
            >
              <div className="flex items-center justify-between mb-4">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${stat.iconBg}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#08B7B0] transition-colors" />
              </div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {stat.label}
              </p>
              <p className="text-3xl font-extrabold text-[#082B59] dark:text-white mt-1 tabular-nums">
                {stat.value}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                {stat.subtext}
              </p>
            </button>
          );
        })}
      </div>

      {/* Platform Overview Chart & Recent Activities */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-bold text-[#082B59] dark:text-white flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-[#08B7B0]" />
                Platform Overview
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Assessment attempts and user registrations over the last 6 months
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/admin/analytics")}
              className="text-xs font-bold text-[#08B7B0] hover:underline"
            >
              Full Analytics
            </button>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overviewTrend}>
                <defs>
                  <linearGradient id="esnexAttemptsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#08B7B0" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#08B7B0" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="esnexSignupsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#082B59" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#082B59" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#64748B" }} />
                <YAxis axisLine={false} tickLine={false} allowDecimals={false} tick={{ fontSize: 12, fill: "#64748B" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #E2E8F0",
                    boxShadow: "0 10px 25px rgba(8,43,89,0.08)",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="attempts"
                  name="Assessment Attempts"
                  stroke="#08B7B0"
                  strokeWidth={2.5}
                  fill="url(#esnexAttemptsGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="signups"
                  name="New Registrations"
                  stroke="#082B59"
                  strokeWidth={2}
                  fill="url(#esnexSignupsGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Activities */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-bold text-[#082B59] dark:text-white">Recent Activities</h2>
            <button
              type="button"
              onClick={() => navigate("/admin/attempts")}
              className="text-xs font-bold text-[#08B7B0] hover:underline"
            >
              View All
            </button>
          </div>

          <div className="space-y-3 flex-1">
            {recentActivities.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No recent platform activity recorded yet.
              </p>
            ) : (
              recentActivities.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    className="flex items-start gap-3 p-3 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.detail}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">{item.date}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Recent Users & Recent Attempts */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Recent Users */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-[#082B59] dark:text-white">Recent Users</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Latest registered accounts</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/admin/users")}
              className="text-xs font-bold text-[#08B7B0] hover:underline"
            >
              Manage Users
            </button>
          </div>
          <div className="space-y-3">
            {users.slice(0, 5).map((user) => (
              <div
                key={user._id}
                className="flex items-center justify-between p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#082B59]/10 text-[#082B59] dark:bg-[#08B7B0]/20 dark:text-[#08B7B0] font-bold flex items-center justify-center shrink-0">
                    {user.name?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {user.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {user.email}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold capitalize text-slate-600 dark:text-slate-300">
                  {user.roleString || (typeof user.role === "string" ? user.role : "student")}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Assessment Attempts */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-[#082B59] dark:text-white">
                Recent Assessment Attempts
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Latest student submissions</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/admin/attempts")}
              className="text-xs font-bold text-[#08B7B0] hover:underline"
            >
              View All Attempts
            </button>
          </div>
          <div className="space-y-3">
            {attempts.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">No attempts recorded yet.</p>
            ) : (
              attempts.slice(0, 5).map((attempt) => (
                <div
                  key={attempt._id}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {attempt.assessment?.name || attempt.quiz?.title || attempt.subject || "Assessment"}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {attempt.student?.name || "Student"}
                    </p>
                  </div>
                  <div className="text-right shrink-0 ml-3">
                    <p className="text-sm font-bold text-[#082B59] dark:text-white tabular-nums">
                      {attempt.score ?? 0}/{attempt.total ?? attempt.totalMarks ?? 0}
                    </p>
                    <span className="text-xs font-semibold capitalize text-emerald-600 dark:text-emerald-400">
                      {attempt.status || "submitted"}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
