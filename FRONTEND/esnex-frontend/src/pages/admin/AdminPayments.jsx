import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import API from "../../api/axios";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  CartesianGrid,
} from "recharts";

const STATUS_LABELS = {
  paid: "Success",
  pending: "Pending",
  failed: "Failed",
  refunded: "Refunded",
};

const STATUS_COLORS = {
  paid: "#22c55e",
  pending: "#f59e0b",
  failed: "#ef4444",
  refunded: "#3b82f6",
};

const PAYMENT_METHODS = ["Wave", "Card", "Bank Transfer", "Manual", "Wallet", "Other"];

const formatCurrency = (value) => {
  return typeof value === "number" ? `D${value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}` : "D0";
};

export default function AdminPayments() {
  const { searchTerm = "" } = useOutletContext() || {};
  const [summary, setSummary] = useState(null);
  const [chartData, setChartData] = useState([]);
  const [reconciliation, setReconciliation] = useState(null);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [details, setDetails] = useState(null);
  const [chartPeriod, setChartPeriod] = useState("month");
  const [filters, setFilters] = useState({
    search: searchTerm || "",
    status: "",
    method: "",
    course: "",
    from: "",
    to: "",
  });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [courses, setCourses] = useState([]);

  const loadSummary = async () => {
    try {
      const res = await API.get("/payments/admin/summary");
      setSummary(res.data.data);
      const availableCourses = Array.from(new Set((res.data.data.mostPurchasedCourses || []).map((item) => item.name)));
      setCourses(availableCourses);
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
          course: filters.course,
          from: filters.from,
          to: filters.to,
          page,
          limit: 25,
        },
      });
      setPayments(res.data.data.payments || []);
      setTotal(res.data.data.total || 0);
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
      setChartData(res.data.data || []);
    } catch (err) {
      console.error("Failed to load revenue chart data", err);
    }
  };

  const loadReconciliation = async () => {
    try {
      const res = await API.get("/payments/admin/reconciliation");
      setReconciliation(res.data.data || {});
    } catch (err) {
      console.error("Failed to load reconciliation data", err);
    }
  };

  useEffect(() => {
    loadSummary();
    loadReconciliation();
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
    try {
      const res = await API.get(`/payments/admin/${paymentId}/details`);
      setDetails(res.data.data);
    } catch (err) {
      console.error("Failed to load payment detail", err);
    }
  };

  const closeDetails = () => setDetails(null);

  const chartColors = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#3b82f6"];

  return (
    <div className="space-y-8 pb-20">
      {/* Page Header */}
      <div className="card p-8 bg-foundation/40 border-primary/20">
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
               <h2 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Revenue Terminal</h2>
               <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2">Monitoring Institutional Financial Flow</p>
            </div>
            <div className="flex items-center gap-4">
               <div className="px-4 py-2 bg-surface border border-border rounded-lg">
                  <span className="text-[10px] font-black uppercase tracking-widest text-text-muted mr-3">Live Feed:</span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-success italic animate-pulse">Syncing...</span>
               </div>
            </div>
         </div>
      </div>

      {/* Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
         {[
           { label: 'Total Revenue', value: formatCurrency(summary?.totalRevenue), icon: '💰' },
           { label: 'Verified Nodes', value: summary?.successfulPayments, icon: '✅' },
           { label: 'Pending Grid', value: summary?.pendingPayments, icon: '⏳' },
           { label: 'System Refunds', value: summary?.refundedPayments, icon: '↩️' }
         ].map((stat) => (
           <div key={stat.label} className="card p-6 space-y-4 bg-surface/50 border-border/50">
              <div className="flex items-center justify-between">
                 <span className="text-xl">{stat.icon}</span>
                 <span className="w-1.5 h-1.5 rounded-full bg-primary/40 animate-pulse"></span>
              </div>
              <div>
                 <div className="text-[9px] font-black uppercase tracking-widest text-text-muted italic">{stat.label}</div>
                 <div className="text-xl font-black text-text-primary mt-1 tracking-tightest italic">{stat.value || '0'}</div>
              </div>
           </div>
         ))}
      </div>

      {/* Analytics Grid */}
      <div className="grid lg:grid-cols-2 gap-8">
         {/* Revenue Chart */}
         <div className="card p-8 space-y-8">
            <div className="flex items-center justify-between">
               <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic">Projection Grid (Revenue)</h3>
               <div className="flex bg-foundation rounded-lg p-1">
                  {['day', 'week', 'month'].map((p) => (
                    <button key={p} onClick={() => setChartPeriod(p)} className={`px-4 py-1.5 rounded-md text-[8px] font-black uppercase tracking-widest transition-all ${chartPeriod === p ? 'bg-primary text-white shadow-lg' : 'text-text-muted hover:text-text-primary'}`}>
                       {p}
                    </button>
                  ))}
               </div>
            </div>
            <div className="h-[300px] w-full">
               <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                     <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                     <XAxis dataKey="date" stroke="#64748b" fontSize={8} fontWeight={900} />
                     <YAxis stroke="#64748b" fontSize={8} fontWeight={900} />
                     <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: '12px', fontSize: '10px' }} />
                     <Line type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={4} dot={{ fill: '#6366f1', strokeWidth: 2, r: 4 }} />
                  </LineChart>
               </ResponsiveContainer>
            </div>
         </div>

         {/* Pie Charts Grid */}
         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="card p-6 space-y-4">
               <h3 className="text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Enrollment Vectors</h3>
               <div className="h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                     <PieChart>
                        <Pie data={summary?.mostPurchasedCourses || []} dataKey="count" nameKey="name" innerRadius={40} outerRadius={60} paddingAngle={5}>
                           {(summary?.mostPurchasedCourses || []).map((_, i) => <Cell key={i} fill={chartColors[i % chartColors.length]} />)}
                        </Pie>
                        <Tooltip />
                     </PieChart>
                  </ResponsiveContainer>
               </div>
            </div>
            <div className="card p-6 space-y-4">
               <h3 className="text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Status Distribution</h3>
               <div className="h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                     <BarChart data={summary?.statusTrend || []}>
                        <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
                        <XAxis dataKey="status" fontSize={8} hide />
                        <Tooltip />
                     </BarChart>
                  </ResponsiveContainer>
               </div>
            </div>
         </div>
      </div>

      {/* Transaction Terminal */}
      <div className="card overflow-hidden">
         <div className="p-8 border-b border-border bg-surface/30">
            <div className="grid md:grid-cols-4 gap-4">
               <input value={filters.search} onChange={(e) => handleFilterChange('search', e.target.value)} placeholder="Identity Search..." className="px-5 py-3 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest focus:border-primary outline-none" />
               <select value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)} className="px-5 py-3 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest outline-none">
                  <option value="">All Statuses</option>
                  <option value="paid">Verified</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
               </select>
               <select value={filters.method} onChange={(e) => handleFilterChange('method', e.target.value)} className="px-5 py-3 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest outline-none">
                  <option value="">All Methods</option>
                  {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
               </select>
               <div className="flex gap-2">
                  <button onClick={() => setPage(Math.max(1, page - 1))} className="flex-1 py-3 bg-surface border border-border rounded-xl text-[10px] font-black hover:border-primary transition-all disabled:opacity-30" disabled={page === 1}>PREV</button>
                  <button onClick={() => setPage(page + 1)} className="flex-1 py-3 bg-surface border border-border rounded-xl text-[10px] font-black hover:border-primary transition-all disabled:opacity-30" disabled={page * 25 >= total}>NEXT</button>
               </div>
            </div>
         </div>

         <div className="overflow-x-auto">
            <table className="w-full border-collapse">
               <thead>
                  <tr className="bg-surface/50 border-b border-border">
                     <th className="px-8 py-6 text-left text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Identity / Course</th>
                     <th className="px-8 py-6 text-left text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Amount</th>
                     <th className="px-8 py-6 text-left text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Protocol / Provider</th>
                     <th className="px-8 py-6 text-left text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Status / Access</th>
                     <th className="px-8 py-6 text-right text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Actions</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-border/40">
                  {loading ? (
                    <tr><td colSpan={5} className="px-8 py-12 text-center text-[10px] font-black uppercase tracking-widest text-text-muted animate-pulse italic">Scanning Financial Grids...</td></tr>
                  ) : payments.length === 0 ? (
                    <tr><td colSpan={5} className="px-8 py-12 text-center text-[10px] font-black uppercase tracking-widest text-text-muted italic">No Transaction Log Data Identified</td></tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p.paymentId} className="group hover:bg-foundation/40 transition-all">
                        <td className="px-8 py-6">
                           <div>
                              <div className="text-xs font-black italic uppercase tracking-tightest text-text-primary group-hover:text-primary transition-colors">{p.studentName}</div>
                              <div className="text-[9px] font-black text-text-muted uppercase tracking-widest mt-1 italic">{p.courseTitle}</div>
                           </div>
                        </td>
                        <td className="px-8 py-6">
                           <div className="text-xs font-black text-text-primary italic tracking-widest">{formatCurrency(p.amountPaid)}</div>
                        </td>
                        <td className="px-8 py-6">
                           <div className="text-[9px] font-black uppercase tracking-widest text-text-muted">{p.paymentMethod}</div>
                           <div className="text-[8px] font-black text-primary/80 mt-0.5 uppercase tracking-tighter">{p.paymentSource || 'Modem Pay'}</div>
                           <div className="text-[8px] font-medium text-text-muted mt-0.5">{p.transactionId || '---'}</div>
                        </td>
                        <td className="px-8 py-6">
                           <div className="flex flex-col gap-1.5">
                              <span className={`px-4 py-1 rounded-full text-[8px] font-black uppercase tracking-widest border ${p.paymentStatus === 'paid' ? 'bg-success/5 border-success/20 text-success' : p.paymentStatus === 'pending' ? 'bg-warning/5 border-warning/20 text-warning' : 'bg-error/5 border-error/20 text-error'}`}>
                                 {STATUS_LABELS[p.paymentStatus] || p.paymentStatus}
                              </span>
                              {p.accessExpiresAt && (
                                <span className={`text-[8px] font-black uppercase tracking-tighter italic ${new Date(p.accessExpiresAt) < new Date() ? 'text-error' : 'text-success/80'}`}>
                                  {new Date(p.accessExpiresAt) < new Date() ? 'Expired' : 'Active'} Until {new Date(p.accessExpiresAt).toLocaleDateString()}
                                </span>
                              )}
                           </div>
                        </td>
                        <td className="px-8 py-6">
                           <div className="flex items-center justify-end">
                              <button onClick={() => openDetails(p.paymentId)} className="p-2 bg-surface border border-border rounded-lg text-text-primary hover:border-primary hover:text-primary transition-all opacity-0 group-hover:opacity-100">
                                 <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                              </button>
                           </div>
                        </td>
                      </tr>
                    ))
                  )}
               </tbody>
            </table>
         </div>
      </div>

      {/* Modal Detail Terminal */}
      {details && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-foundation/80 backdrop-blur-xl animate-in fade-in">
           <div className="card w-full max-w-4xl max-h-[90vh] overflow-y-auto p-12 space-y-10 relative">
              <button onClick={closeDetails} className="absolute top-8 right-8 p-2 text-text-muted hover:text-error transition-colors">
                 <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>

              <div className="border-b border-border pb-8">
                 <h2 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Transaction Brief</h2>
                 <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2 italic">{details.paymentReference || details.transactionId}</p>
              </div>

              <div className="grid md:grid-cols-3 gap-8">
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Identity Terminal</label>
                    <div className="p-5 bg-foundation border border-border rounded-2xl">
                       <div className="text-xs font-black uppercase text-text-primary italic">{details.studentName}</div>
                       <div className="text-[9px] font-medium text-text-muted mt-1">{details.studentEmail}</div>
                    </div>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Subject Vector</label>
                    <div className="p-5 bg-foundation border border-border rounded-2xl">
                       <div className="text-xs font-black uppercase text-text-primary italic">{details.courseTitle}</div>
                       <div className="text-[9px] font-black text-primary/80 mt-1 uppercase tracking-widest">{details.productType}</div>
                    </div>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Value Transferred</label>
                    <div className="p-5 bg-foundation border border-border rounded-2xl">
                       <div className="text-xl font-black uppercase text-primary italic tracking-tightest">{formatCurrency(details.amountPaid)}</div>
                       <div className="text-[9px] font-black text-text-muted mt-1 uppercase tracking-widest">{details.paymentMethod} ({details.paymentSource || 'Modem Pay'})</div>
                    </div>
                 </div>
              </div>

              <div className="grid md:grid-cols-2 gap-8">
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Access Protocol</label>
                    <div className="p-5 bg-foundation border border-border rounded-2xl">
                       <div className="flex justify-between items-center mb-2">
                          <span className="text-[9px] font-black uppercase text-text-muted italic">Status</span>
                          <span className={`text-[10px] font-black uppercase tracking-widest ${details.accessStatus === 'active' && (!details.accessExpiresAt || new Date(details.accessExpiresAt) > new Date()) ? 'text-success' : 'text-error'}`}>
                             {details.accessStatus === 'active' && (!details.accessExpiresAt || new Date(details.accessExpiresAt) > new Date()) ? 'ACTIVE' : 'EXPIRED / INACTIVE'}
                          </span>
                       </div>
                       <div className="grid grid-cols-2 gap-4">
                          <div>
                             <div className="text-[8px] font-black uppercase text-text-muted italic">Start Date</div>
                             <div className="text-[10px] font-black text-text-primary mt-1">{details.accessStartDate ? new Date(details.accessStartDate).toLocaleString() : '---'}</div>
                          </div>
                          <div>
                             <div className="text-[8px] font-black uppercase text-text-muted italic">Expiration</div>
                             <div className="text-[10px] font-black text-text-primary mt-1">{details.accessExpiresAt ? new Date(details.accessExpiresAt).toLocaleString() : '---'}</div>
                          </div>
                       </div>
                    </div>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Verification Details</label>
                    <div className="p-5 bg-foundation border border-border rounded-2xl h-full">
                       <div className="flex justify-between items-center mb-2">
                          <span className="text-[9px] font-black uppercase text-text-muted italic">Reference</span>
                          <span className="text-[9px] font-black uppercase text-text-primary tracking-widest">{details.paymentId}</span>
                       </div>
                       <div>
                          <div className="text-[8px] font-black uppercase text-text-muted italic">Verified At</div>
                          <div className="text-[10px] font-black text-text-primary mt-1">{details.verifiedAt ? new Date(details.verifiedAt).toLocaleString() : (details.paymentStatus === 'paid' ? 'Verified (Date Unknown)' : 'Pending Verification')}</div>
                       </div>
                    </div>
                 </div>
              </div>

              <div className="space-y-6">
                 <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4 ml-1">System Audit Logs</h4>
                 <div className="space-y-3">
                    {details.auditLogs?.map((log, i) => (
                      <div key={i} className="p-5 bg-foundation border border-border rounded-2xl flex items-start justify-between gap-6">
                         <div>
                            <div className="text-[10px] font-black uppercase tracking-widest text-text-primary">{log.event.replace(/_/g, ' ')}</div>
                            <div className="text-[9px] font-medium text-text-muted mt-1 italic">{log.details}</div>
                         </div>
                         <div className="text-[8px] font-black text-text-muted uppercase whitespace-nowrap">{new Date(log.createdAt).toLocaleString()}</div>
                      </div>
                    ))}
                 </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
}
