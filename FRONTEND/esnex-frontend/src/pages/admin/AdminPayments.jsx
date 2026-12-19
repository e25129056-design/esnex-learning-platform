import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  RotateCcw,
  Wallet,
  X,
} from "lucide-react";
import API from "../../api/axios";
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
  LineChart,
  Line,
} from "recharts";

const STATUS_LABELS = {
  paid: "Completed",
  completed: "Completed",
  pending: "Pending",
  failed: "Failed",
  refunded: "Refunded",
};

const PAYMENT_METHODS = ["Wave", "Modem Pay", "Card", "Bank Transfer", "Manual", "Wallet", "Other"];

const formatCurrency = (value) => {
  const num = Number(value || 0);
  return `D${num.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
};

export default function AdminPayments() {
  const { searchTerm = "" } = useOutletContext() || {};
  const [summary, setSummary] = useState(null);
  const [chartData, setChartData] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [details, setDetails] = useState(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState(null);
  const [chartPeriod, setChartPeriod] = useState("month");
  const [filters, setFilters] = useState({
    search: searchTerm || "",
    status: "",
    method: "",
  });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const loadSummary = async () => {
    try {
      const res = await API.get("/payments/admin/summary");
      setSummary(res.data?.data || null);
    } catch (err) {
      console.error("Failed to load payment summary", err);
    }
  };

  const loadPayments = async () => {
    setLoading(true);
    try {
      const res = await API.get("/payments/admin/list", {
        params: {
          search: filters.search,
          status: filters.status,
          method: filters.method,
          page,
          limit: 25,
        },
      });
      setPayments(res.data?.data?.payments || []);
      setTotal(res.data?.data?.total || 0);
    } catch (err) {
      console.error("Failed to load admin payments", err);
    } finally {
      setLoading(false);
    }
  };

  const loadChartData = async () => {
    try {
      const res = await API.get("/payments/admin/revenue-chart", {
        params: { period: chartPeriod },
      });
      setChartData(res.data?.data || []);
    } catch (err) {
      console.error("Failed to load revenue chart data", err);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  useEffect(() => {
    loadChartData();
  }, [chartPeriod]);

  useEffect(() => {
    if (searchTerm) {
      setFilters((prev) => ({ ...prev, search: searchTerm }));
      setPage(1);
    }
  }, [searchTerm]);

  useEffect(() => {
    loadPayments();
  }, [filters, page]);

  const handleFilterChange = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const openDetails = async (paymentId) => {
    setVerifyNotice(null);
    try {
      const res = await API.get(`/payments/admin/${paymentId}/details`);
      setDetails(res.data?.data || null);
    } catch (err) {
      console.error("Failed to load payment detail", err);
    }
  };

  const handleVerifyPayment = async (paymentId) => {
    if (!paymentId || verifyingPayment) return;
    setVerifyingPayment(true);
    setVerifyNotice(null);
    try {
      const res = await API.post("/payments/verify", { paymentId });
      const ok = Boolean(res.data?.success && res.data?.status === "completed");
      setVerifyNotice({
        type: ok ? "success" : "info",
        text: res.data?.message || (ok ? "Payment verified and access granted." : "Verification still pending."),
      });
      if (res.data?.data) {
        setDetails(res.data.data);
      }
      await Promise.all([loadPayments(), loadSummary()]);
    } catch (err) {
      setVerifyNotice({
        type: "error",
        text: err.response?.data?.message || "Failed to verify payment with Modem Pay.",
      });
    } finally {
      setVerifyingPayment(false);
    }
  };

  const chartColors = ["#082B59", "#08B7B0", "#F5B82E", "#10B981", "#2563EB"];

  return (
    <div className="space-y-6 pb-16">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          {
            label: "Total Revenue",
            value: formatCurrency(summary?.totalRevenue),
            icon: Wallet,
            iconBg: "bg-[#082B59]/10 text-[#082B59] dark:bg-blue-950/60 dark:text-blue-300",
          },
          {
            label: "Verified Payments",
            value: (summary?.successfulPayments ?? summary?.completedPayments ?? 0).toLocaleString("en-US"),
            icon: CheckCircle2,
            iconBg: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
          },
          {
            label: "Pending Payments",
            value: (summary?.pendingPayments || 0).toLocaleString("en-US"),
            icon: Clock,
            iconBg: "bg-[#F5B82E]/20 text-amber-700 dark:text-[#F5B82E]",
          },
          {
            label: "Refunded",
            value: (summary?.refundedPayments || 0).toLocaleString("en-US"),
            icon: RotateCcw,
            iconBg: "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300",
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm"
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4 ${stat.iconBg}`}>
                <Icon className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {stat.label}
              </p>
              <p className="text-2xl font-extrabold text-[#082B59] dark:text-white mt-1 tabular-nums">
                {stat.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Revenue & Breakdown Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#082B59] dark:text-white">Revenue Trend</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Completed payment totals (GMD)</p>
            </div>
            <div className="flex bg-[#F4F7FB] dark:bg-slate-800 rounded-xl p-1 border border-slate-200 dark:border-slate-700">
              {["day", "week", "month"].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setChartPeriod(p)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors ${
                    chartPeriod === p
                      ? "bg-[#082B59] text-white"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-white"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="date" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue (D)"
                  stroke="#08B7B0"
                  strokeWidth={3}
                  dot={{ fill: "#082B59", strokeWidth: 2, r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-[#082B59] dark:text-white">
              Top Purchased Items
            </h3>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={summary?.mostPurchasedCourses || []}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={72}
                    paddingAngle={4}
                  >
                    {(summary?.mostPurchasedCourses || []).map((_, i) => (
                      <Cell key={i} fill={chartColors[i % chartColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-[#082B59] dark:text-white">
              Status Distribution
            </h3>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary?.statusTrend || []}>
                  <XAxis dataKey="status" fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="count" name="Payments" fill="#082B59" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            value={filters.search}
            onChange={(e) => handleFilterChange("search", e.target.value)}
            placeholder="Search student or course..."
            className="px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
          />
          <select
            value={filters.status}
            onChange={(e) => handleFilterChange("status", e.target.value)}
            className="px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
          >
            <option value="">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </select>
          <select
            value={filters.method}
            onChange={(e) => handleFilterChange("method", e.target.value)}
            className="px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
          >
            <option value="">All Payment Methods</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
              className="flex-1 py-2 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage(page + 1)}
              disabled={page * 25 >= total}
              className="flex-1 py-2 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F4F7FB] dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="px-6 py-4">Student & Item</th>
                <th className="px-6 py-4">Amount</th>
                <th className="px-6 py-4">Method & Reference</th>
                <th className="px-6 py-4">Status & Access</th>
                <th className="px-6 py-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                    Loading transactions...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                    <CreditCard className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    No transactions match your filters.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr
                    key={p.paymentId}
                    className="hover:bg-[#F4F7FB]/60 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {p.studentName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {p.courseTitle}
                      </p>
                    </td>
                    <td className="px-6 py-4 font-bold text-[#082B59] dark:text-white tabular-nums">
                      {formatCurrency(p.amountPaid)}
                    </td>
                    <td className="px-6 py-4 text-xs">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {p.paymentMethod} • {p.paymentSource || "Modem Pay"}
                        </p>
                        {p.metadata?.mode && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              String(p.metadata.mode).toLowerCase() === "live"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            }`}
                          >
                            {p.metadata.mode}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500 tabular-nums">{p.transactionId || "—"}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          p.paymentStatus === "paid" || p.paymentStatus === "completed"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                            : p.paymentStatus === "pending"
                            ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                            : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                        }`}
                      >
                        {STATUS_LABELS[p.paymentStatus] || p.paymentStatus}
                      </span>
                      {p.verificationStatus && (
                        <p className="text-[11px] text-slate-500 mt-1 capitalize">
                          Verification: {p.verificationStatus}
                        </p>
                      )}
                      {p.paymentStatus === "failed" && p.paymentError && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5 max-w-[220px] truncate" title={p.paymentError}>
                          {p.paymentError}
                        </p>
                      )}
                      {p.accessExpiresAt && (
                        <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                          {new Date(p.accessExpiresAt) < new Date() ? "Expired" : "Expires"}{" "}
                          {new Date(p.accessExpiresAt).toLocaleDateString()}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDetails(p.paymentId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#082B59] dark:text-[#08B7B0] hover:border-[#08B7B0]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transaction Detail Modal */}
      {details && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6 relative shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-xl font-bold text-[#082B59] dark:text-white">
                  Transaction Details
                </h2>
                <p className="text-xs text-slate-500 tabular-nums mt-1">
                  Ref: {details.paymentReference || details.transactionId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetails(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <p className="text-xs font-semibold text-slate-500">Student</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                  {details.studentName}
                </p>
                <p className="text-xs text-slate-500">{details.studentEmail}</p>
              </div>
              <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <p className="text-xs font-semibold text-slate-500">Product</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                  {details.courseTitle}
                </p>
                <p className="text-xs text-[#08B7B0] capitalize">{details.productType}</p>
              </div>
              <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <p className="text-xs font-semibold text-slate-500">Amount Paid</p>
                <p className="text-xl font-extrabold text-[#082B59] dark:text-[#08B7B0] mt-1 tabular-nums">
                  {formatCurrency(details.amountPaid)}
                </p>
                <p className="text-xs text-slate-500">
                  {details.paymentMethod} ({details.paymentSource || "Modem Pay"})
                </p>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Access Status</span>
                  <span className="font-bold text-emerald-600">
                    {details.accessStatus === "active" &&
                    (!details.accessExpiresAt || new Date(details.accessExpiresAt) > new Date())
                      ? "Active"
                      : "Inactive / Expired"}
                  </span>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-500">Start Date</span>
                  <span className="font-medium">
                    {details.accessStartDate ? new Date(details.accessStartDate).toLocaleString() : "—"}
                  </span>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-500">Expiration</span>
                  <span className="font-medium">
                    {details.accessExpiresAt ? new Date(details.accessExpiresAt).toLocaleString() : "—"}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Payment ID</span>
                  <span className="font-mono text-slate-700 dark:text-slate-200">
                    {details.paymentId}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Transaction ID</span>
                  <span className="font-mono text-slate-700 dark:text-slate-200 break-all text-right">
                    {details.transactionId || "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Gateway Ref</span>
                  <span className="font-mono text-slate-700 dark:text-slate-200 break-all text-right">
                    {details.gatewayReference || "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Mode</span>
                  <span className="font-bold uppercase text-slate-700 dark:text-slate-200">
                    {details.metadata?.mode || "Unknown"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Verification Status</span>
                  <span className="font-semibold capitalize text-slate-700 dark:text-slate-200">
                    {details.verificationStatus || "—"}
                  </span>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-500">Verified At</span>
                  <span className="font-medium">
                    {details.verifiedAt
                      ? new Date(details.verifiedAt).toLocaleString()
                      : details.paymentStatus === "paid"
                      ? "Verified"
                      : "Pending"}
                  </span>
                </div>
              </div>
            </div>

            {details.paymentError && (
              <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300 text-xs font-medium">
                <span className="font-bold">Reason: </span>
                {details.paymentError}
              </div>
            )}

            {verifyNotice && (
              <div
                className={`p-3 rounded-xl border text-xs font-medium ${
                  verifyNotice.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
                    : verifyNotice.type === "error"
                    ? "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300"
                    : "bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300"
                }`}
              >
                {verifyNotice.text}
              </div>
            )}

            {(details.paymentStatus === "pending" || details.paymentStatus === "failed") && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={verifyingPayment}
                  onClick={() => handleVerifyPayment(details.paymentId)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#08B7B0] text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
                >
                  {verifyingPayment ? "Checking Modem Pay..." : "Verify Now with Modem Pay"}
                </button>
              </div>
            )}

            {Array.isArray(details.auditLogs) && details.auditLogs.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[#082B59] dark:text-white">Audit Trail</h4>
                <div className="space-y-2">
                  {details.auditLogs.map((log, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-4 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-800 dark:text-slate-200 capitalize">
                          {String(log.event || "").replace(/_/g, " ")}
                        </p>
                        <p className="text-slate-500 mt-0.5">{log.details}</p>
                      </div>
                      <span className="text-slate-400 whitespace-nowrap tabular-nums">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
