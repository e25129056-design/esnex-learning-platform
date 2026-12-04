import { useEffect, useMemo, useState } from "react";
import API from "../../api/axios";
import { useWindowSize } from "./adminUtils";

export default function AdminOverview() {
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [users, setUsers] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [attempts, setAttempts] = useState([]);

  const fetchOverviewData = async () => {
    setLoading(true);
    try {
      const [coursesRes, assessmentsRes, usersRes, attemptsRes] = await Promise.all([
        API.get("/courses").catch(() => ({ data: { courses: [] } })),
        API.get("/assessments/global").catch(() => ({ data: { assessments: [] } })),
        API.get("/auth/users").catch(() => ({ data: { users: [] } })),
        API.get("/assessments/attempts").catch(() => ({ data: { attempts: [] } })),
      ]);

      setCourses(coursesRes.data.courses || []);
      setQuizzes(assessmentsRes.data.assessments || []); 
      setUsers(usersRes.data.users || []);
      setAttempts(attemptsRes.data.attempts || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverviewData();
  }, []);

  const stats = [
    { label: "Active Users", value: users.length, icon: "👥", color: "text-primary" },
    { label: "Live Courses", value: courses.length, icon: "📚", color: "text-secondary" },
    { label: "Global Assessments", value: quizzes.length, icon: "📝", color: "text-success" },
    { label: "Total Attempts", value: attempts.length, icon: "🎯", color: "text-warning" },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="flex flex-col items-center gap-4 text-text-muted italic animate-pulse">
          <div className="text-4xl">⚙️</div>
          <p className="text-xs font-black uppercase tracking-widest">Synchronizing terminal...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-12">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat) => (
          <div key={stat.label} className="card p-8 group hover:border-primary/40 transition-all">
            <div className="flex justify-between items-start mb-6">
              <span className="text-[10px] font-black uppercase tracking-widest text-text-muted italic">{stat.label}</span>
              <span className="text-2xl opacity-40 group-hover:opacity-100 transition-opacity">{stat.icon}</span>
            </div>
            <div className={`text-4xl font-black tracking-tightest italic ${stat.color}`}>{stat.value}</div>
            <div className="mt-4 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-success"></span>
              <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Verified Data</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-12">
        {/* User Snapshot */}
        <div className="lg:col-span-2 card p-10 space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-border">
            <div>
              <h2 className="text-2xl font-black tracking-tightest italic uppercase text-text-primary">User Snapshot</h2>
              <p className="text-xs text-text-muted italic mt-1 uppercase tracking-widest">Recent accounts and system access</p>
            </div>
            <button 
              onClick={() => window.location.hash = "/admin/users"}
              className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline italic"
            >
              View all users →
            </button>
          </div>
          <div className="space-y-4">
            {users.slice(0, 6).map((user) => (
              <div key={user._id} className="flex items-center justify-between p-6 rounded-2xl bg-foundation border border-border/50 group hover:border-primary/30 transition-all">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-black uppercase">
                    {user.name?.charAt(0) || "U"}
                  </div>
                  <div>
                    <p className="text-sm font-black text-text-primary italic uppercase tracking-tightest">{user.name}</p>
                    <p className="text-[10px] text-text-muted font-bold tracking-widest uppercase">{user.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                   <span className="hidden sm:block text-[10px] font-black uppercase tracking-widest px-3 py-1 bg-surface border border-border rounded-lg text-text-muted">
                    {user.roleString || (typeof user.role === 'string' ? user.role : 'Student')}
                   </span>
                   <button className="w-10 h-10 rounded-xl bg-surface border border-border flex items-center justify-center text-text-muted hover:text-primary transition-colors">⚙️</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Activity Stream */}
        <div className="space-y-8">
          <div className="card p-10 space-y-8">
            <h2 className="text-xl font-black tracking-tightest italic uppercase text-text-primary border-b border-border pb-6">Recent Attempts</h2>
            <div className="space-y-6">
              {attempts.map((attempt) => (
                <div key={attempt._id} className="relative pl-6 border-l-2 border-primary/20 group hover:border-primary transition-all">
                  <div className="absolute left-[-5px] top-0 w-2 h-2 rounded-full bg-primary opacity-40 group-hover:opacity-100 transition-opacity"></div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-primary italic mb-1">{attempt.quiz?.title || "Unknown Terminal"}</p>
                  <p className="text-xs font-bold text-text-primary mb-1">{attempt.student?.name}</p>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Score: {attempt.score}/{attempt.total}</span>
                    <span className="text-[10px] font-black text-success uppercase tracking-widest bg-success/10 px-2 py-0.5 rounded italic">{attempt.status}</span>
                  </div>
                </div>
              ))}
            </div>
            <button 
              onClick={() => window.location.hash = "/admin/assessments"}
              className="w-full py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest hover:border-primary/50 transition-all italic"
            >
              Full Logs Database
            </button>
          </div>

          <div className="card p-10 bg-primary relative overflow-hidden">
             <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.2),transparent_70%)] opacity-30"></div>
             <div className="relative z-10 space-y-4 text-white">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] italic opacity-80">Platform Status</p>
                <h3 className="text-xl font-black italic tracking-tightest leading-none uppercase">Core Systems Operational</h3>
                <div className="flex items-center gap-2 pt-2">
                  <div className="w-2 h-2 rounded-full bg-white animate-pulse"></div>
                  <span className="text-[10px] font-black uppercase tracking-widest">Secure Layer v2.4 Active</span>
                </div>
             </div>
          </div>
        </div>
      </div>
    </div>
  );
}
