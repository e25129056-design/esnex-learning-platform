import { useEffect, useState, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Clock, 
  Send, 
  AlertTriangle, 
  ChevronLeft, 
  ChevronRight, 
  CheckCircle2, 
  BookOpen, 
  Layout, 
  Menu, 
  X,
  Save,
  ArrowRight
} from "lucide-react";
import toast from "react-hot-toast";
import API from "../api/axios";
import ComprehensionRenderer from "../components/renderers/ComprehensionRenderer";
import SummaryRenderer from "../components/renderers/SummaryRenderer";
import ObjectiveRenderer from "../components/renderers/ObjectiveRenderer";

export default function AssessmentExam() {
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  const attemptId = window.location.pathname.split("/").pop();
  const mainScrollRef = useRef(null);
  const autoSaveTimerRef = useRef(null);

  useEffect(() => {
    const buildInitialAnswers = (data) => {
      const initial = {};
      (data.questions || []).forEach((q) => {
        if (q.questionId) initial[q.questionId] = "";
        if (Array.isArray(q.questions)) {
          q.questions.forEach((sub) => { if (sub.questionId) initial[sub.questionId] = ""; });
        }
      });
      (data.answers || []).forEach((answer) => {
        const qid = answer.questionId || answer.question?.questionId;
        if (qid) initial[String(qid)] = answer.studentAnswer || "";
      });
      return initial;
    };

    const loadAssessment = async () => {
      setLoading(true);
      try {
        // Try session storage first
        const sessionData = sessionStorage.getItem("currentAssessment");
        if (sessionData) {
          const data = JSON.parse(sessionData);
          setAttempt(data);
          setAnswers(buildInitialAnswers(data));
          setTimeLeft(Number(data.timeLeft || data.timeLimit * 60 || 3600));
          setLoading(false);
          return;
        }

        const res = await API.get(`/assessments/attempt/${attemptId}`);
        const data = res.data.attempt || res.data;
        setAttempt(data);
        setAnswers(buildInitialAnswers(data));
        setTimeLeft(Number(data.timeLeft || 3600));
      } catch (err) {
        setError("Protocol data mismatch. Please re-initialize assessment.");
      } finally {
        setLoading(false);
      }
    };

    loadAssessment();
  }, [attemptId]);

  // Timer & Auto-Sync
  useEffect(() => {
    if (!attempt || timeLeft <= 0) return;
    const timer = setInterval(() => setTimeLeft(prev => prev - 1), 1000);
    const sync = setInterval(() => {
      API.patch(`/assessments/${attemptId}/timeleft`, { timeLeft }).catch(() => {});
    }, 30000);
    return () => { clearInterval(timer); clearInterval(sync); };
  }, [attempt, timeLeft, attemptId]);

  // Anti-Cheat (Simple)
  useEffect(() => {
    const handleBlur = () => {
      setWarnings(w => {
        const next = w + 1;
        if (next >= 3) submitAssessment(true);
        return next;
      });
    };
    window.addEventListener("blur", handleBlur);
    return () => window.removeEventListener("blur", handleBlur);
  }, []);

  const handleAnswerChange = (qid, val) => {
    setAnswers(prev => ({ ...prev, [qid]: val }));
    
    // Auto-save logic
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(async () => {
      try {
        await API.post(`/assessments/${attemptId}/answer`, {
          questionId: qid,
          answer: val,
          timeLeft: timeLeft,
        });
      } catch (err) {
        console.error("Auto-save failed", err);
      }
    }, 1500); // 1.5s debounce
  };

  const submitAssessment = async (auto = false) => {
    if (loading) return;
    setLoading(true);
    try {
      const formattedAnswers = Object.entries(answers).map(([qid, val]) => ({
        questionId: qid,
        studentAnswer: val
      }));
      
      const res = await API.post(`/assessments/submit/${attemptId}`, { answers: formattedAnswers, timeLeft });
      
      if (res.data.success || res.data.attempt) {
        toast.success("Assessment submitted successfully!");
        // Best effort AI mark (runs in background on server usually, but we call it here to be sure)
        API.post(`/assessments/${attemptId}/ai-mark`).catch(() => {});
        
        navigate(`/assessment/results/${attemptId}`);
      } else {
        throw new Error(res.data.message || "Submission protocol failure");
      }
    } catch (err) {
      console.error("Submission failed", err);
      const msg = err.response?.data?.message || err.message || "Submission protocol failed. Retry requested.";
      toast.error(msg);
      setLoading(false);
    }
  };

  const formatTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  if (loading && !attempt) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="animate-pulse text-indigo-500 font-black tracking-widest uppercase italic">Loading Grid...</div>
      </div>
    );
  }

  const questions = attempt?.questions || [];
  const answeredCount = Object.values(answers).filter(v => v !== "").length;
  const progress = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col selection:bg-indigo-100 dark:selection:bg-indigo-900/50">
      
      {/* PROFESSIONAL HEADER */}
      <header className="h-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex-shrink-0 sticky top-0 z-[60] px-6 lg:px-12 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-6">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white font-black shadow-lg shadow-indigo-600/20">E</div>
          <div className="w-px h-10 bg-slate-200 dark:bg-slate-800 hidden sm:block"></div>
          <div>
            <h1 className="text-lg font-black text-slate-900 dark:text-white uppercase italic leading-none">{attempt?.subject} Examination</h1>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1.5">{attempt?.partName || 'Main Assessment'}</p>
          </div>
        </div>

        <div className="flex items-center gap-4 lg:gap-10">
          <div className="hidden md:flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-3 text-[10px] font-black uppercase tracking-widest text-slate-500">
              <span>Syncing Status</span>
              <div className="flex items-center gap-1 text-green-600">
                <Save className="w-3 h-3" />
                <span>Encrypted</span>
              </div>
            </div>
            <div className="w-32 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-indigo-600 transition-all duration-500" style={{ width: `${progress}%` }}></div>
            </div>
          </div>

          <div className={`flex items-center gap-3 px-6 py-3 rounded-2xl border transition-all ${timeLeft < 300 ? 'bg-rose-50 border-rose-200 animate-pulse' : 'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-800'}`}>
            <Clock className={`w-5 h-5 ${timeLeft < 300 ? 'text-rose-600' : 'text-indigo-600'}`} />
            <div className="leading-none">
              <p className={`text-xl font-black tabular-nums tracking-tighter ${timeLeft < 300 ? 'text-rose-600' : 'text-slate-900 dark:text-white'}`}>{formatTime(timeLeft)}</p>
              <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Remaining</p>
            </div>
          </div>

          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="lg:hidden w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center text-slate-600 dark:text-slate-400">
            {isSidebarOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        
        {/* MAIN AREA */}
        <main ref={mainScrollRef} className="flex-1 overflow-y-auto p-6 lg:p-12 bg-white dark:bg-slate-950 scroll-smooth">
          <div className="max-w-4xl mx-auto space-y-12">
            
            {/* SECURITY WARNINGS */}
            {warnings > 0 && (
              <div className="p-6 bg-rose-50 border-2 border-rose-200 rounded-3xl flex items-start gap-4 animate-bounce">
                <AlertTriangle className="w-8 h-8 text-rose-600 shrink-0" />
                <div>
                  <h4 className="font-black text-rose-800 uppercase tracking-widest text-sm">Security Breach Detected</h4>
                  <p className="text-rose-600 text-xs font-bold mt-1 uppercase italic">Warning {warnings}/3: Focus on exam tab only.</p>
                </div>
              </div>
            )}

            {/* CONTENT RENDERERS */}
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
              <ObjectiveRenderer 
                questions={questions} 
                answers={answers} 
                onAnswerChange={handleAnswerChange} 
              />
            </div>

            {/* NAV CONTROLS */}
            <div className="pt-12 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center pb-20">
              <button 
                onClick={() => navigate('/dashboard')}
                className="flex items-center gap-2 px-6 py-3 rounded-xl text-slate-400 font-bold hover:text-indigo-600 transition-all uppercase text-[10px] tracking-widest"
              >
                Abort Protocol
              </button>
              <button 
                onClick={() => setShowSubmitConfirm(true)}
                className="flex items-center gap-3 px-10 py-4 bg-green-600 text-white font-black uppercase tracking-[0.2em] text-xs rounded-2xl shadow-xl shadow-green-600/20 hover:bg-green-700 transition-all group"
              >
                Submit Assessment <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
        </main>

        {/* SIDEBAR NAV */}
        <aside className={`fixed inset-y-20 right-0 w-80 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 z-50 transform transition-transform lg:relative lg:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full'}`}>
          <div className="p-8 h-full flex flex-col">
            <h3 className="text-sm font-black uppercase tracking-[0.2em] text-slate-400 mb-8">Grid Overview</h3>
            <div className="grid grid-cols-5 gap-3 flex-1 overflow-y-auto pr-2 custom-scrollbar">
              {questions.map((q, i) => (
                <button
                  key={i}
                  className={`aspect-square rounded-xl text-xs font-black transition-all flex items-center justify-center ${answers[q.questionId] ? 'bg-indigo-50 text-indigo-600 border border-indigo-100 dark:bg-indigo-900/30 dark:border-indigo-800' : 'bg-slate-50 dark:bg-slate-800 text-slate-400'}`}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <button 
              onClick={() => setShowSubmitConfirm(true)}
              className="mt-8 w-full py-4 bg-indigo-600 text-white font-black uppercase tracking-[0.2em] text-[10px] rounded-xl shadow-lg shadow-indigo-600/20"
            >
              Terminate & Submit
            </button>
          </div>
        </aside>
      </div>

      {/* CONFIRM MODAL */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 rounded-[48px] p-12 max-w-xl w-full shadow-2xl text-center space-y-10 border border-white/10">
            <div className="w-24 h-24 bg-green-50 dark:bg-green-900/20 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-12 h-12 text-green-600" />
            </div>
            <div className="space-y-4">
              <h2 className="text-3xl font-black text-slate-900 dark:text-white uppercase italic tracking-tight">Final Submission</h2>
              <p className="text-slate-500 dark:text-slate-400 font-medium">You have completed <span className="text-indigo-600 font-black">{answeredCount} / {questions.length}</span> nodes. Are you ready to synchronize your results?</p>
            </div>
            <div className="flex flex-col gap-3">
              <button onClick={() => submitAssessment()} className="w-full py-5 bg-green-600 text-white font-black uppercase tracking-[0.2em] text-sm rounded-[24px] shadow-2xl shadow-green-600/30 hover:bg-green-700 transition-all">Yes, Submit Protocol</button>
              <button onClick={() => setShowSubmitConfirm(false)} className="w-full py-4 text-slate-400 hover:text-slate-900 dark:hover:text-white font-black uppercase tracking-widest text-[10px] transition-colors">Wait, I Need More Time</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
