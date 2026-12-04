import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Search, 
  BookOpen, 
  Clock, 
  Layers, 
  ChevronRight, 
  Sparkles, 
  Filter, 
  ArrowRight,
  ShieldCheck,
  Zap,
  Globe,
  Award
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import API from "../api/axios";
import {
  getAssessmentPrice,
  isFreeAssessment,
} from "../utils/assessmentPricing";

const iconMap = {
  english: { icon: <BookOpen className="w-6 h-6" />, color: "text-blue-600", bg: "bg-blue-50 dark:bg-blue-900/30", border: "border-blue-100 dark:border-blue-800" },
  maths: { icon: <Layers className="w-6 h-6" />, color: "text-indigo-600", bg: "bg-indigo-50 dark:bg-indigo-900/30", border: "border-indigo-100 dark:border-indigo-800" },
  biology: { icon: <Zap className="w-6 h-6" />, color: "text-green-600", bg: "bg-green-50 dark:bg-green-900/30", border: "border-green-100 dark:border-green-800" },
  chemistry: { icon: <Sparkles className="w-6 h-6" />, color: "text-orange-600", bg: "bg-orange-50 dark:bg-orange-900/30", border: "border-orange-100 dark:border-orange-800" },
  physics: { icon: <Globe className="w-6 h-6" />, color: "text-purple-600", bg: "bg-purple-50 dark:bg-purple-900/30", border: "border-purple-100 dark:border-purple-800" },
};

const defaultIcon = { icon: <Award className="w-6 h-6" />, color: "text-slate-600", bg: "bg-slate-50 dark:bg-slate-800", border: "border-slate-100 dark:border-slate-700" };

export default function GlobalAssessments() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");

  const fetchAssessments = async () => {
    setLoading(true);
    try {
      const res = await API.get("/assessments/global");
      // Ensure res and res.data exist before accessing assessments
      const data = res?.data || {};
      setAssessments(data.assessments || []);
    } catch (err) {
      console.error("Failed to fetch assessments", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssessments();
  }, []);

  const filteredAssessments = useMemo(() => {
    return assessments.filter(a => {
      const matchesSearch = (a.name || a.subject || "").toLowerCase().includes(searchTerm.toLowerCase());
      // For now, no strict category mapping in DB, but we could add it
      return matchesSearch;
    });
  }, [assessments, searchTerm]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-24">
      
      {/* PROFESSIONAL HERO SECTION */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 pt-16 pb-20 px-6 lg:px-12 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-1/3 h-full bg-gradient-to-l from-indigo-50/50 to-transparent dark:from-indigo-900/10 pointer-events-none"></div>
        
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-12">
            <div className="max-w-3xl space-y-6">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 dark:bg-indigo-900/40 rounded-full border border-indigo-100 dark:border-indigo-800">
                <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-600 dark:text-indigo-400">Official CBT Terminal</span>
              </div>
              <h1 className="text-5xl lg:text-7xl font-black text-slate-900 dark:text-white leading-[1.1] tracking-tight uppercase italic">
                National <span className="text-indigo-600 italic">Assessment</span> Grid
              </h1>
              <p className="text-lg lg:text-xl text-slate-500 dark:text-slate-400 font-medium leading-relaxed max-w-2xl">
                Access a comprehensive library of WAEC-style examinations. Professionally structured CBT environments designed for high-fidelity performance evaluation.
              </p>
            </div>
            
            <div className="flex items-center gap-8 lg:mb-4">
              <div className="text-center">
                <p className="text-3xl font-black text-slate-900 dark:text-white italic">{assessments.length}</p>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Active Modules</p>
              </div>
              <div className="w-px h-12 bg-slate-200 dark:bg-slate-800"></div>
              <div className="text-center">
                <p className="text-3xl font-black text-slate-900 dark:text-white italic">24/7</p>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Uplink Access</p>
              </div>
            </div>
          </div>

          {/* SEARCH & FILTERS */}
          <div className="mt-16 flex flex-col md:flex-row gap-4 items-center">
            <div className="relative flex-1 group">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
              <input 
                type="text" 
                placeholder="Search examination domains..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-14 pr-6 py-5 bg-slate-50 dark:bg-slate-800 border-2 border-slate-100 dark:border-slate-700 rounded-3xl text-slate-900 dark:text-white font-medium outline-none focus:border-indigo-600 dark:focus:border-indigo-600 transition-all shadow-sm"
              />
            </div>
            <button className="h-[68px] px-8 bg-white dark:bg-slate-800 border-2 border-slate-100 dark:border-slate-700 rounded-3xl flex items-center gap-3 text-slate-600 dark:text-slate-300 font-bold hover:border-indigo-600 transition-all shadow-sm">
              <Filter className="w-5 h-5" />
              All Categories
            </button>
          </div>
        </div>
      </section>

      {/* ASSESSMENT GRID */}
      <section className="max-w-7xl mx-auto px-6 lg:px-12 mt-20">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1,2,3,4,5,6].map(i => (
              <div key={i} className="h-80 bg-white dark:bg-slate-900 rounded-[48px] border-2 border-slate-100 dark:border-slate-800 animate-pulse"></div>
            ))}
          </div>
        ) : filteredAssessments.length === 0 ? (
          <div className="py-32 flex flex-col items-center text-center space-y-6">
            <div className="w-24 h-24 bg-slate-100 dark:bg-slate-900 rounded-full flex items-center justify-center">
              <BookOpen className="w-12 h-12 text-slate-300" />
            </div>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white">No Modules Detected</h3>
            <p className="text-slate-500 max-w-sm">Adjust your search parameters to find the desired examination module.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 lg:gap-12">
              {filteredAssessments.map((a) => {
                const subjectKey = (a.subject || a.name || "").toLowerCase().trim();
                const style = iconMap[Object.keys(iconMap).find(k => subjectKey.includes(k))] || defaultIcon;
                const partsCount = (a.parts || []).length;
                
                const isDraft = a.status === "draft" || !a.status;
                const isAdmin = user?.role === "admin" || user?.role === "super-admin";
                const isFree = isFreeAssessment(a);
                
                return (
                <div 
                  key={a._id}
                  className="bg-white dark:bg-slate-900 rounded-[48px] p-10 border-2 border-slate-100 dark:border-slate-800 hover:border-indigo-600 dark:hover:border-indigo-600 transition-all group shadow-sm hover:shadow-2xl hover:-translate-y-2 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-10">
                      <div className={`w-16 h-16 ${style.bg} rounded-[24px] flex items-center justify-center ${style.color} border ${style.border}`}>
                        {style.icon}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        {isDraft && isAdmin && (
                          <span className="px-3 py-1 bg-amber-50 dark:bg-amber-900/30 text-[10px] font-black uppercase tracking-widest text-amber-600 rounded-lg border border-amber-100 dark:border-amber-800">
                            System Draft
                          </span>
                        )}
                        {!isDraft && (
                          <span className="px-3 py-1 bg-slate-50 dark:bg-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400 rounded-lg border border-slate-100 dark:border-slate-700">
                            {a.status || 'Active'}
                          </span>
                        )}
                        {isFree && (
                          <span className="px-3 py-1 bg-green-50 dark:bg-green-900/30 text-[10px] font-black uppercase tracking-widest text-green-600 rounded-lg border border-green-100 dark:border-green-800 animate-pulse">
                            Free Assessment
                          </span>
                        )}
                        {!isFree && (
                          <span className="px-3 py-1 bg-indigo-50 dark:bg-indigo-900/30 text-[10px] font-black uppercase tracking-widest text-indigo-600 rounded-lg border border-indigo-100 dark:border-indigo-800">
                            D{getAssessmentPrice(a)} / 30 days
                          </span>
                        )}
                        {a.isEligibilityExam && (
                          <span className="px-3 py-1 bg-purple-50 dark:bg-purple-900/30 text-[10px] font-black uppercase tracking-widest text-purple-600 rounded-lg border border-purple-100 dark:border-purple-800">
                            Eligibility Protocol
                          </span>
                        )}
                      </div>
                    </div>

                    <h3 className="text-3xl font-black text-slate-900 dark:text-white uppercase italic leading-tight group-hover:text-indigo-600 transition-colors">
                      {a.name}
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400 font-medium mt-4 line-clamp-2 leading-relaxed">
                      {a.description || `Comprehensive examination covering ${a.subject || 'core competencies'}.`}
                    </p>

                    <div className="grid grid-cols-2 gap-6 mt-10 pt-8 border-t border-slate-50 dark:border-slate-800">
                      <div className="space-y-1">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Structure</p>
                        <div className="flex items-center gap-2">
                          <Layers className="w-4 h-4 text-indigo-600" />
                          <span className="text-lg font-bold text-slate-700 dark:text-slate-300">{partsCount} Parts</span>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Duration</p>
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-indigo-600" />
                          <span className="text-lg font-bold text-slate-700 dark:text-slate-300">{a.duration}m</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-12">
                    <button 
                      onClick={() => {
                        if (a.subject) {
                          navigate(`/assessment/subject/${a.subject}`);
                        } else {
                          navigate(`/assessment/${a._id}`);
                        }
                      }}
                      className={`w-full py-5 font-black uppercase tracking-[0.2em] text-xs rounded-[24px] transition-all flex items-center justify-center gap-3 group/btn shadow-xl ${isFree ? 'bg-green-600 hover:bg-green-700 shadow-green-600/10 hover:shadow-green-600/20' : 'bg-slate-900 dark:bg-slate-800 hover:bg-indigo-600 dark:hover:bg-indigo-600 shadow-slate-950/10 hover:shadow-indigo-600/20'} text-white`}
                    >
                      {isFree ? 'Start Free Assessment' : 'Enter Module'}
                      <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* CTA SECTION */}
      <section className="max-w-7xl mx-auto px-6 lg:px-12 mt-32">
        <div className="bg-indigo-600 rounded-[64px] p-12 lg:p-24 text-center relative overflow-hidden shadow-2xl shadow-indigo-600/20">
          <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
            <div className="absolute top-10 left-10 w-64 h-64 bg-white rounded-full blur-3xl"></div>
            <div className="absolute bottom-10 right-10 w-96 h-96 bg-indigo-400 rounded-full blur-3xl"></div>
          </div>
          
          <div className="relative z-10 space-y-8">
            <h2 className="text-4xl lg:text-6xl font-black text-white uppercase italic tracking-tight">Need Specialized Help?</h2>
            <p className="text-indigo-100 text-xl font-medium max-w-2xl mx-auto">Our support terminal is active 24/7 to assist with enrollment or technical inquiries.</p>
            <div className="flex flex-col sm:flex-row justify-center gap-4">
              <button 
                onClick={() => navigate('/contact')}
                className="px-12 py-5 bg-white text-indigo-600 font-black uppercase tracking-widest text-sm rounded-[24px] hover:bg-indigo-50 transition-all shadow-xl"
              >
                Open Support Ticket
              </button>
              <button 
                onClick={() => navigate('/dashboard')}
                className="px-12 py-5 bg-indigo-700 text-white font-black uppercase tracking-widest text-sm rounded-[24px] hover:bg-indigo-800 transition-all border border-indigo-500/30 shadow-xl"
              >
                Go to Dashboard
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
