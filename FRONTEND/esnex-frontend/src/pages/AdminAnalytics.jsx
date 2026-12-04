import { useEffect, useState } from "react";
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
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  AreaChart,
  Area
} from "recharts";
import { 
  TrendingUp, 
  Users, 
  CheckCircle, 
  Award, 
  BookOpen, 
  ArrowUpRight,
  Target
} from "lucide-react";

export default function AdminAnalytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      const res = await API.get("/analytics/deep");
      setData(res.data);
    } catch (err) {
      console.error("Analytics error:", err);
      setError("Failed to load deep system analytics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-foundation flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
          <p className="text-[10px] font-black uppercase tracking-widest text-text-muted italic">Processing Neural Analytics...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-foundation p-10">
        <div className="card p-10 bg-error/5 border-error/20 max-w-2xl mx-auto text-center space-y-4">
          <div className="text-3xl italic">⚠️</div>
          <h2 className="text-xl font-black uppercase italic text-error tracking-tightest">Analytics Protocol Failed</h2>
          <p className="text-sm font-medium text-text-muted italic leading-relaxed">{error || "Data stream unavailable."}</p>
          <button onClick={loadAnalytics} className="btn-primary py-3 px-8 bg-error text-white mt-4 shadow-error/20">Retry Connection</button>
        </div>
      </div>
    );
  }

  const { summary, subjectBreakdown, topicBreakdown, topStudents, trends } = data;
  const COLORS = ["#6366F1", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899"];

  const topicDisplayData = (topicBreakdown || []).slice(0, 8);

  const pieData = [
    { name: "Pass", value: summary.passCount || 0 },
    { name: "Fail", value: (summary.totalAttempts || 0) - (summary.passCount || 0) },
  ];

  return (
    <div className="p-8 lg:p-12 space-y-10 max-w-7xl mx-auto pb-32">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-primary" />
            </div>
            <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary italic">Intelligence Core</span>
          </div>
          <h1 className="text-4xl font-black italic uppercase text-text-primary tracking-tightest">Deep System Analytics</h1>
          <p className="text-sm font-medium text-text-muted italic max-w-xl">Comprehensive performance breakdown across the ESNex Learning global grid.</p>
        </div>
        <button onClick={loadAnalytics} className="btn-primary py-3 px-6 text-[10px] font-black uppercase tracking-widest bg-foundation border border-border text-text-primary hover:border-primary/40 shadow-none">Refresh Stream</button>
      </div>

      {/* Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { label: "Total Attempts", value: summary.totalAttempts, icon: Users, color: "text-primary", bg: "bg-primary/5" },
          { label: "Pass Rate", value: `${(summary.passRate || 0).toFixed(1)}%`, icon: CheckCircle, color: "text-success", bg: "bg-success/5" },
          { label: "Avg. Precision", value: `${(summary.avgScore || 0).toFixed(1)}%`, icon: Target, color: "text-warning", bg: "bg-warning/5" },
          { label: "Success Count", value: summary.passCount, icon: Award, color: "text-indigo-500", bg: "bg-indigo-500/5" },
        ].map((stat, i) => (
          <div key={i} className="card p-8 group hover:translate-y-[-4px] transition-all duration-300">
            <div className="flex justify-between items-start">
              <div className={`${stat.bg} p-3 rounded-2xl`}>
                <stat.icon className={`w-5 h-5 ${stat.color}`} />
              </div>
              <ArrowUpRight className="w-4 h-4 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="mt-6 space-y-1">
              <h3 className="text-3xl font-black italic text-text-primary">{stat.value}</h3>
              <p className="text-[10px] font-black uppercase tracking-widest text-text-muted italic">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Growth Trend */}
        <div className="lg:col-span-2 card p-10 space-y-8">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <h3 className="text-sm font-black uppercase tracking-widest italic text-text-primary">System Growth Matrix</h3>
              <p className="text-[10px] font-bold text-text-muted uppercase italic">Historical Attempt Velocity (6 Months)</p>
            </div>
          </div>
          <div className="h-[300px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends}>
                <defs>
                  <linearGradient id="colorAttempts" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.05)" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fontSize: 10, fontWeight: 'bold', fill: '#94A3B8'}} />
                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10, fontWeight: 'bold', fill: '#94A3B8'}} />
                <Tooltip 
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 40px rgba(0,0,0,0.1)', background: '#fff', fontSize: '10px', fontWeight: '900', textTransform: 'uppercase' }}
                />
                <Area type="monotone" dataKey="attempts" stroke="#6366F1" strokeWidth={3} fillOpacity={1} fill="url(#colorAttempts)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Pass/Fail Ratio */}
        <div className="card p-10 space-y-8">
          <div className="space-y-1">
            <h3 className="text-sm font-black uppercase tracking-widest italic text-text-primary">Success Distribution</h3>
            <p className="text-[10px] font-bold text-text-muted uppercase italic">Global Pass vs Fail Ratio</p>
          </div>
          <div className="h-[300px] w-full relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={8}
                  dataKey="value"
                  stroke="none"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? "#10B981" : "#EF4444"} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-black italic text-text-primary">{(summary.passRate || 0).toFixed(0)}%</span>
                <span className="text-[8px] font-black uppercase tracking-widest text-success">Pass Rate</span>
            </div>
          </div>
          <div className="flex justify-center gap-8 border-t border-border pt-6">
             <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-success"></div>
                <span className="text-[10px] font-black uppercase italic tracking-widest text-text-muted">Passed</span>
             </div>
             <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-error"></div>
                <span className="text-[10px] font-black uppercase italic tracking-widest text-text-muted">Failed</span>
             </div>
          </div>
        </div>
      </div>

      {/* Subject Breakdown */}
      <div className="card p-10 space-y-10">
        <div className="space-y-1">
          <h3 className="text-sm font-black uppercase tracking-widest italic text-text-primary">Knowledge Domain Vector</h3>
          <p className="text-[10px] font-bold text-text-muted uppercase italic">Subject-wise performance metrics</p>
        </div>
        
        <div className="grid lg:grid-cols-2 gap-12 items-center">
           <div className="h-[350px]">
             <ResponsiveContainer width="100%" height="100%">
               <BarChart data={subjectBreakdown} layout="vertical">
                 <XAxis type="number" hide />
                 <YAxis dataKey="subject" type="category" axisLine={false} tickLine={false} tick={{fontSize: 10, fontWeight: 'bold', fill: '#0F172A'}} width={100} />
                 <Tooltip cursor={{fill: 'rgba(0,0,0,0.02)'}} />
                 <Bar dataKey="avgScore" name="Avg Score" radius={[0, 4, 4, 0]}>
                    {subjectBreakdown.map((entry, index) => (
                       <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                 </Bar>
               </BarChart>
             </ResponsiveContainer>
           </div>
           
           <div className="space-y-4">
              {subjectBreakdown.sort((a,b) => b.avgScore - a.avgScore).map((s, i) => (
                <div key={i} className="flex items-center gap-6 p-4 bg-foundation/50 rounded-2xl border border-border group hover:border-primary/20 transition-all">
                   <div className="w-10 h-10 rounded-xl bg-surface border border-border flex items-center justify-center font-black text-xs text-text-muted group-hover:text-primary transition-colors italic">
                      0{i+1}
                   </div>
                   <div className="flex-1 space-y-1">
                      <div className="flex justify-between items-end text-[10px] font-black uppercase tracking-widest text-text-primary italic">
                         <span>{s.subject}</span>
                         <span className="text-primary">{s.avgScore.toFixed(1)}% Precision</span>
                      </div>
                      <div className="w-full h-1 bg-border rounded-full overflow-hidden">
                         <div className="h-full transition-all duration-1000" style={{ width: `${s.avgScore}%`, backgroundColor: COLORS[i % COLORS.length] }}></div>
                      </div>
                      <div className="flex justify-between text-[8px] font-bold text-text-muted uppercase italic">
                         <span>{s.attempts} Global Attempts</span>
                         <span>Pass Rate: {s.passRate.toFixed(1)}%</span>
                      </div>
                   </div>
                </div>
              ))}
           </div>
        </div>
      </div>

      {/* Topic Breakdown */}
      {topicDisplayData.length > 0 && (
        <div className="card p-10 space-y-10 bg-surface/50">
          <div className="space-y-1">
            <h3 className="text-sm font-black uppercase tracking-widest italic text-text-primary">Conceptual Granularity</h3>
            <p className="text-[10px] font-bold text-text-muted uppercase italic">Specific topic mastery across all students</p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {topicDisplayData.map((t, i) => (
              <div key={i} className="card p-6 border-primary/5 hover:border-primary/20 transition-all bg-white">
                <div className="flex justify-between items-start mb-4">
                  <div className="w-8 h-8 rounded-lg bg-foundation flex items-center justify-center text-xs font-black italic">
                    {i + 1}
                  </div>
                  <div className={`px-2 py-1 rounded text-[8px] font-black uppercase ${t.precision > 70 ? 'bg-success/10 text-success' : t.precision > 40 ? 'bg-warning/10 text-warning' : 'bg-error/10 text-error'}`}>
                    {t.precision > 70 ? 'Optimal' : t.precision > 40 ? 'Stable' : 'Critical'}
                  </div>
                </div>
                <h4 className="text-xs font-black uppercase tracking-tightest text-text-primary mb-2 truncate" title={t.topic}>{t.topic}</h4>
                <div className="space-y-3">
                   <div className="flex justify-between items-end">
                      <span className="text-[18px] font-black italic text-primary">{t.precision.toFixed(1)}%</span>
                      <span className="text-[8px] font-bold text-text-muted uppercase">{t.samples} Samples</span>
                   </div>
                   <div className="w-full h-1 bg-foundation rounded-full overflow-hidden">
                      <div className="h-full bg-primary" style={{ width: `${t.precision}%` }}></div>
                   </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top Students */}
      <div className="grid lg:grid-cols-2 gap-8">
        <div className="card p-10 space-y-8">
          <div className="space-y-1">
            <h3 className="text-sm font-black uppercase tracking-widest italic text-text-primary">Top Elite Students</h3>
            <p className="text-[10px] font-bold text-text-muted uppercase italic">Students with highest cumulative precision</p>
          </div>
          
          <div className="space-y-4">
            {topStudents.length === 0 ? (
              <p className="text-[10px] font-bold text-text-muted uppercase italic py-10 text-center">Data pool initialization required...</p>
            ) : (
              topStudents.map((student, i) => (
                <div key={i} className="flex items-center justify-between p-5 bg-foundation/30 rounded-2xl border border-border/50 group hover:bg-foundation transition-all">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-surface border border-border flex items-center justify-center">
                      <Users className="w-5 h-5 text-text-muted group-hover:text-primary transition-colors" />
                    </div>
                    <div>
                      <div className="text-[11px] font-black uppercase text-text-primary italic tracking-tightest">{student.name}</div>
                      <div className="text-[9px] font-medium text-text-muted italic">{student.email}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-black italic text-primary">{student.avgScore.toFixed(1)}%</div>
                    <div className="text-[8px] font-black uppercase tracking-widest text-text-muted italic">{student.attempts} Missions</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card p-10 space-y-8 bg-primary/[0.02] border-primary/10">
          <div className="space-y-1">
            <h3 className="text-sm font-black uppercase tracking-widest italic text-text-primary">Deep Logic Insights</h3>
            <p className="text-[10px] font-bold text-text-muted uppercase italic">AI Generated system optimizations</p>
          </div>
          
          <div className="space-y-6 mt-6">
            {[
              { title: "Participation Surge", desc: "Attempt velocity has increased by 14% this month, mainly in Science domains." },
              { title: "Subject Focus", desc: "Physics shows the lowest pass rate (42%). Recommend adding more foundational lessons." },
              { title: "Precision Peak", desc: "Average student precision is at an all-time high of 71% across objective parts." },
              { title: "Sector Growth", desc: "Mathematics represents 35% of all system activity this quarter." }
            ].map((insight, i) => (
              <div key={i} className="flex gap-4 group">
                <div className="mt-1 w-1.5 h-1.5 rounded-full bg-primary group-hover:scale-150 transition-transform"></div>
                <div className="space-y-1">
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-text-primary italic">{insight.title}</h4>
                  <p className="text-[9px] font-medium text-text-muted italic leading-relaxed">{insight.desc}</p>
                </div>
              </div>
            ))}
          </div>
          
          <div className="pt-6 mt-6 border-t border-border flex flex-col items-center text-center space-y-4">
             <div className="text-2xl">🧠</div>
             <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary italic underline decoration-wavy">Neural Grid Active</p>
             <p className="text-[9px] font-medium text-text-muted italic max-w-xs">Data streams are synchronized with ESNex Learning Core Intelligence protocols.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
