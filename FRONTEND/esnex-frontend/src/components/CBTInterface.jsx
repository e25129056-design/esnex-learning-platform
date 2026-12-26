import { useState, useEffect, useRef } from "react";
import { 
  ChevronLeft, 
  ChevronRight, 
  Clock, 
  CheckCircle2, 
  Flag, 
  Menu, 
  X, 
  Save, 
  AlertCircle,
  Maximize2,
  Minimize2,
  LogOut,
  Send,
  MoreVertical,
  WordCount,
  Layout
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import FormattedExamText from "./FormattedExamText";

/**
 * CBTInterface - A professional, modern examination interface
 * for WASSCE-style assessments.
 */
export default function CBTInterface({
  assessmentMeta,
  questions = [],
  answers = [],
  onAnswerChange,
  timeLeft = 0,
  onSubmit,
  saveStatus = "saved",
  connectionStatus = "online",
  selectedPart = "A",
  onExit,
  currentQuestionIndex = 0,
  onQuestionNavigate,
}) {
  const { isDark } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [fullscreen, setFullScreen] = useState(false);
  const [flaggedQuestions, setFlaggedQuestions] = useState(new Set());
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const currentQuestion = questions[currentQuestionIndex] || {};
  const totalQuestions = questions.length;
  const answeredCount = answers.filter(a => {
    if (Array.isArray(a)) return a.some(v => v !== "" && v !== null);
    return a !== "" && a !== null;
  }).length;

  const progressPercentage = (answeredCount / totalQuestions) * 100;

  // Formatting time
  const formatTime = (seconds) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs > 0 ? hrs + ":" : ""}${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const toggleFlag = (index) => {
    setFlaggedQuestions(prev => {
      const newSet = new Set(prev);
      if (newSet.has(index)) newSet.delete(index);
      else newSet.add(index);
      return newSet;
    });
  };

  const handleToggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(err => {
        console.warn(`Error attempting to enable full-screen mode: ${err.message}`);
      });
      setFullScreen(true);
    } else {
      document.exitFullscreen();
      setFullScreen(false);
    }
  };

  // Auto-scroll to current question in list if needed
  const navRef = useRef(null);
  useEffect(() => {
    if (navRef.current) {
      const activeBtn = navRef.current.querySelector(`[data-index="${currentQuestionIndex}"]`);
      if (activeBtn) activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [currentQuestionIndex]);

  // Derived question types
  const questionType = String(currentQuestion?.questionType || currentQuestion?.type || "").toLowerCase();
  const isObjective = questionType.includes("objective") || (currentQuestion?.options && currentQuestion.options.length > 0);
  const isTheory = questionType.includes("theory") || questionType.includes("essay");
  const isComprehension = questionType.includes("comprehension") || !!currentQuestion?.passage;

  // Helper for word count
  const getWordCount = (text) => {
    if (!text || typeof text !== "string") return 0;
    return text.trim().split(/\s+/).filter(Boolean).length;
  };

  return (
    <div className={`fixed inset-0 z-[100] flex flex-col font-sans transition-colors duration-300 ${isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'}`}>
      
      {/* PROFESSIONAL HEADER */}
      <header className={`sticky top-0 z-50 flex items-center justify-between px-6 py-4 border-b ${isDark ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'} backdrop-blur-md shadow-sm`}>
        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-2 pr-4 border-r border-slate-700/50">
             <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold">E</div>
             <span className="font-black text-sm tracking-tighter uppercase italic">ESNex Learning</span>
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-indigo-500">{assessmentMeta?.subject || "Assessment"}</span>
              <span className="w-1 h-1 rounded-full bg-slate-500"></span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{selectedPart ? `Part ${selectedPart}` : 'CBT Mode'}</span>
            </div>
            <h1 className="text-sm md:text-base font-black truncate max-w-[200px] md:max-w-md uppercase tracking-tightest italic">
              {assessmentMeta?.title || assessmentMeta?.name || "Unified Assessment"}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3 md:gap-8">
          {/* Timer & Status */}
          <div className="flex items-center gap-4">
            <div className={`flex flex-col items-end ${timeLeft < 300 ? 'animate-pulse' : ''}`}>
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-1">
                <Clock className="w-3 h-3" /> Time Remaining
              </span>
              <span className={`font-mono text-xl md:text-2xl font-black ${timeLeft < 300 ? 'text-rose-500' : 'text-indigo-500'}`}>
                {formatTime(timeLeft)}
              </span>
            </div>

            <div className="hidden lg:flex flex-col items-end">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                Connection Status
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <div className={`w-2 h-2 rounded-full ${connectionStatus === 'online' ? 'bg-emerald-500' : 'bg-rose-500'}`}></div>
                <span className="text-xs font-bold uppercase tracking-widest">{connectionStatus}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button 
              onClick={handleToggleFullScreen}
              className={`p-2 rounded-xl border transition-all ${isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'}`}
              title="Toggle Fullscreen"
            >
              {fullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
            </button>
            <button 
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className={`p-2 lg:hidden rounded-xl border transition-all ${isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'}`}
            >
              <Menu className="w-5 h-5" />
            </button>
            <button 
              onClick={() => setConfirmSubmitOpen(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-[0.2em] shadow-lg shadow-indigo-600/20 transition-all flex items-center gap-2"
            >
              <Send className="w-4 h-4" /> Submit
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex overflow-hidden relative">
        
        {/* PROGRESS BAR (UNDER HEADER) */}
        <div className="absolute top-0 left-0 right-0 h-1 z-40 bg-slate-800/20 overflow-hidden">
          <div 
            className="h-full bg-gradient-to-r from-indigo-600 to-cyan-500 transition-all duration-500 ease-out shadow-[0_0_10px_rgba(99,102,241,0.5)]"
            style={{ width: `${progressPercentage}%` }}
          ></div>
        </div>

        {/* QUESTION CONTENT */}
        <main className="flex-1 overflow-y-auto p-4 md:p-10 scroll-smooth custom-scrollbar">
          <div className="max-w-5xl mx-auto space-y-10 pb-24">
            
            {/* Question Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="px-4 py-1.5 rounded-lg bg-indigo-600/10 border border-indigo-500/20 text-indigo-500 text-[10px] font-black uppercase tracking-widest italic">
                  Question {currentQuestionIndex + 1} of {totalQuestions}
                </div>
                <div className={`px-4 py-1.5 rounded-lg border text-[10px] font-black uppercase tracking-widest italic ${isDark ? 'bg-slate-800 border-slate-700 text-slate-400' : 'bg-white border-slate-200 text-slate-500'}`}>
                  {questionType || 'Objective'}
                </div>
              </div>
              <button 
                onClick={() => toggleFlag(currentQuestionIndex)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${flaggedQuestions.has(currentQuestionIndex) ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20' : 'bg-slate-800/50 text-slate-500 hover:text-orange-500'}`}
              >
                <Flag className={`w-3.5 h-3.5 ${flaggedQuestions.has(currentQuestionIndex) ? 'fill-current' : ''}`} />
                {flaggedQuestions.has(currentQuestionIndex) ? 'Flagged' : 'Flag'}
              </button>
            </div>

            {/* Question Container */}
            <div className={`group relative p-8 md:p-12 rounded-[2.5rem] border transition-all duration-500 ${isDark ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 shadow-xl shadow-slate-200/50'}`}>
              
              {/* Question Text */}
              <div className="space-y-8">
                {isComprehension && currentQuestion.passage && (
                  <div className={`p-8 rounded-3xl border mb-10 overflow-hidden relative ${isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="absolute top-0 left-0 w-1.5 h-full bg-indigo-600/50"></div>
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-indigo-500 mb-4 italic">
                      {currentQuestion.passageTitle || "Reference Passage"}
                    </h3>
                    <div className="prose dark:prose-invert max-w-none text-base md:text-lg leading-relaxed italic opacity-90 whitespace-pre-wrap">
                      <FormattedExamText text={currentQuestion.passage} />
                    </div>
                  </div>
                )}

                <div className="text-xl md:text-3xl font-black tracking-tightest leading-tight">
                  <FormattedExamText
                    text={
                      currentQuestion.text ||
                      currentQuestion.prompt ||
                      currentQuestion.question
                    }
                  />
                </div>

                {currentQuestion.image && (
                  <div className="rounded-3xl overflow-hidden border border-slate-800 shadow-2xl max-w-2xl mx-auto group-hover:scale-[1.01] transition-transform duration-500">
                    <img src={currentQuestion.image} alt="Question Graphic" className="w-full h-auto object-cover" />
                  </div>
                )}

                {/* ANSWER AREA */}
                <div className="pt-6">
                  
                  {/* OBJECTIVE OPTIONS */}
                  {isObjective && currentQuestion.options && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {currentQuestion.options.map((option, idx) => {
                        const letter = String.fromCharCode(65 + idx);
                        const isSelected = answers[currentQuestionIndex] === option || answers[currentQuestionIndex] === letter;
                        
                        return (
                          <button
                            key={idx}
                            onClick={() => onAnswerChange(currentQuestionIndex, option)}
                            className={`group flex items-center gap-6 p-6 rounded-[1.5rem] border text-left transition-all duration-300 relative overflow-hidden ${
                              isSelected 
                              ? 'bg-indigo-600 border-indigo-500 text-white shadow-xl shadow-indigo-600/30 ring-4 ring-indigo-500/10' 
                              : isDark ? 'bg-slate-800/40 border-slate-700 hover:border-slate-500' : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-lg'
                            }`}
                          >
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-sm shrink-0 border-2 transition-all ${
                              isSelected 
                              ? 'bg-white text-indigo-600 border-white' 
                              : isDark ? 'bg-slate-900 border-slate-700 text-slate-400 group-hover:border-slate-500' : 'bg-slate-50 border-slate-200 text-slate-500 group-hover:border-indigo-200'
                            }`}>
                              {letter}
                            </div>
                            <span className={`text-base font-bold transition-all ${isSelected ? 'translate-x-1' : 'group-hover:translate-x-1'}`}>
                              <FormattedExamText text={option} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* THEORY EDITOR */}
                  {isTheory && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between px-2">
                        <div className="flex items-center gap-4">
                          <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Writing Response</span>
                          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-500 flex items-center gap-1.5">
                            <WordCount className="w-3.5 h-3.5" /> 
                            Words: {getWordCount(answers[currentQuestionIndex])}
                          </span>
                        </div>
                        <div className="text-[9px] font-black uppercase tracking-widest text-slate-500 italic">Auto-saving in background...</div>
                      </div>
                      <textarea
                        value={answers[currentQuestionIndex] || ""}
                        onChange={(e) => onAnswerChange(currentQuestionIndex, e.target.value)}
                        placeholder="Structure your response here using professional academic language..."
                        className={`w-full min-h-[400px] p-8 rounded-[2rem] border text-lg leading-relaxed outline-none focus:ring-8 focus:ring-indigo-600/5 focus:border-indigo-600/50 transition-all font-medium ${
                          isDark ? 'bg-slate-950 border-slate-800 text-slate-200 placeholder:text-slate-700' : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-300'
                        }`}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* BOTTOM NAVIGATION BAR */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pt-4">
               <div className="flex items-center gap-3 order-2 md:order-1">
                  <button 
                    disabled={currentQuestionIndex === 0}
                    onClick={() => onQuestionNavigate(currentQuestionIndex - 1)}
                    className="flex-1 md:flex-none flex items-center justify-center gap-3 px-8 py-4 rounded-2xl bg-slate-800 border border-slate-700 text-white font-black text-[10px] uppercase tracking-widest hover:bg-slate-700 disabled:opacity-20 disabled:cursor-not-allowed transition-all"
                  >
                    <ChevronLeft className="w-4 h-4" /> Previous
                  </button>
                  <button 
                    disabled={currentQuestionIndex === totalQuestions - 1}
                    onClick={() => onQuestionNavigate(currentQuestionIndex + 1)}
                    className="flex-1 md:flex-none flex items-center justify-center gap-3 px-8 py-4 rounded-2xl bg-slate-800 border border-slate-700 text-white font-black text-[10px] uppercase tracking-widest hover:bg-slate-700 disabled:opacity-20 transition-all"
                  >
                    Next <ChevronRight className="w-4 h-4" />
                  </button>
               </div>

               <div className="flex items-center gap-3 order-1 md:order-2">
                  <div className="hidden sm:flex items-center gap-3 px-6 py-4 rounded-2xl border border-dashed border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-500">
                    <Save className={`w-3.5 h-3.5 ${saveStatus === 'saving' ? 'animate-spin' : ''}`} />
                    {saveStatus === 'saving' ? 'Uplinking Data...' : 'Protocol Synced'}
                  </div>
                  <button 
                    onClick={() => onQuestionNavigate(currentQuestionIndex + 1)}
                    disabled={currentQuestionIndex === totalQuestions - 1}
                    className="flex-1 md:flex-none flex items-center justify-center gap-3 px-10 py-4 rounded-2xl bg-indigo-600 text-white font-black text-[10px] uppercase tracking-[0.2em] hover:bg-indigo-700 shadow-xl shadow-indigo-600/20 transition-all active:scale-95"
                  >
                    Save & Continue
                  </button>
               </div>
            </div>
          </div>
        </main>

        {/* SIDEBAR NAVIGATOR (DESKTOP) */}
        <aside className={`hidden lg:flex flex-col w-[320px] border-l ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'} p-8`}>
          <div className="flex-1 flex flex-col gap-8 overflow-hidden">
            <div>
              <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-500 mb-6 flex items-center gap-2 italic">
                <Layout className="w-3.5 h-3.5" /> Question Terminal
              </h3>
              <div ref={navRef} className="grid grid-cols-5 gap-3 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
                {questions.map((_, idx) => {
                  const isAnswered = Array.isArray(answers[idx]) ? answers[idx].some(v => v !== "" && v !== null) : (answers[idx] !== "" && answers[idx] !== null);
                  const isCurrent = currentQuestionIndex === idx;
                  const isFlagged = flaggedQuestions.has(idx);

                  return (
                    <button
                      key={idx}
                      data-index={idx}
                      onClick={() => onQuestionNavigate(idx)}
                      className={`relative w-full aspect-square rounded-xl flex items-center justify-center font-black text-[11px] transition-all border-2 ${
                        isCurrent 
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/20 scale-110 z-10' 
                        : isAnswered 
                        ? (isDark ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/20' : 'bg-emerald-50 border-emerald-100 text-emerald-600 hover:bg-emerald-100')
                        : (isDark ? 'bg-slate-800/40 border-slate-800 text-slate-500 hover:border-slate-600' : 'bg-slate-50 border-slate-100 text-slate-400 hover:border-slate-200')
                      }`}
                    >
                      {idx + 1}
                      {isFlagged && (
                        <div className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-orange-500 border-2 border-slate-900 flex items-center justify-center shadow-md animate-bounce">
                          <Flag className="w-2 h-2 text-white fill-current" />
                        </div>
                      )}
                      {isAnswered && !isCurrent && (
                        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.8)]"></div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Stats Legend */}
            <div className={`mt-auto p-6 rounded-3xl border border-dashed ${isDark ? 'border-slate-800' : 'border-slate-200'} space-y-4`}>
              <h4 className="text-[9px] font-black uppercase tracking-widest text-slate-500 italic">Signal Metrics</h4>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Answered
                  </span>
                  <span className="text-xs font-black">{answeredCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <div className="w-3.5 h-3.5 rounded bg-slate-800 border border-slate-700"></div> Pending
                  </span>
                  <span className="text-xs font-black">{totalQuestions - answeredCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <Flag className="w-3.5 h-3.5 text-orange-500" /> High Priority
                  </span>
                  <span className="text-xs font-black">{flaggedQuestions.size}</span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* MOBILE OVERLAY DRAWER */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-[110] lg:hidden animate-in fade-in">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setSidebarOpen(false)}></div>
            <div className={`absolute right-0 top-0 bottom-0 w-[280px] transition-transform duration-300 ${isDark ? 'bg-slate-900 shadow-2xl shadow-black/50' : 'bg-white shadow-xl shadow-slate-900/10'}`}>
              <div className="p-6 flex flex-col h-full">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-500">Navigator</h3>
                  <button onClick={() => setSidebarOpen(false)} className="text-slate-500 hover:text-rose-500 transition-colors"><X className="w-6 h-6" /></button>
                </div>
                <div className="grid grid-cols-4 gap-2 overflow-y-auto flex-1 pr-2 custom-scrollbar">
                  {questions.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => { onQuestionNavigate(idx); setSidebarOpen(false); }}
                      className={`aspect-square rounded-xl flex items-center justify-center font-black text-[11px] border-2 transition-all ${
                        currentQuestionIndex === idx 
                        ? 'bg-indigo-600 border-indigo-500 text-white' 
                        : answers[idx] 
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' 
                        : 'bg-slate-800/50 border-slate-800 text-slate-500'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* CONFIRM SUBMISSION MODAL */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-slate-950/90 backdrop-blur-2xl animate-in zoom-in-95">
          <div className={`w-full max-w-lg p-10 rounded-[2.5rem] border shadow-2xl relative overflow-hidden ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
            <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-indigo-600 via-cyan-500 to-indigo-600"></div>
            
            <div className="text-center space-y-6">
              <div className="w-20 h-20 rounded-3xl bg-indigo-600/10 flex items-center justify-center mx-auto mb-2 border border-indigo-500/20">
                <AlertCircle className="w-10 h-10 text-indigo-500" />
              </div>
              
              <div className="space-y-2">
                <h2 className="text-3xl font-black italic uppercase text-text-primary tracking-tightest">Final Transmission?</h2>
                <p className="text-sm font-bold text-slate-500 italic">Validation required before assessment synchronization.</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="p-6 rounded-[1.5rem] bg-slate-800/30 border border-slate-800">
                  <span className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">Answered</span>
                  <span className="text-2xl font-black text-emerald-500 italic">{answeredCount} <small className="text-[10px] text-slate-500 not-italic uppercase tracking-widest">/ {totalQuestions}</small></span>
                </div>
                <div className="p-6 rounded-[1.5rem] bg-slate-800/30 border border-slate-800">
                  <span className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">Unresolved</span>
                  <span className="text-2xl font-black text-rose-500 italic">{totalQuestions - answeredCount}</span>
                </div>
              </div>

              <p className="text-sm font-medium text-slate-400 italic leading-relaxed">
                Confirming submission will finalize your responses and initiate the evaluation protocol. This action is irreversible.
              </p>

              <div className="flex gap-4 pt-4">
                <button 
                  onClick={() => setConfirmSubmitOpen(false)}
                  className="flex-1 py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all italic border border-slate-700"
                >
                  Return to Exam
                </button>
                <button 
                  onClick={() => { setConfirmSubmitOpen(false); onSubmit(); }}
                  className="flex-1 py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl shadow-indigo-600/30 transition-all active:scale-95 italic"
                >
                  Execute Submission
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(99, 102, 241, 0.2);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(99, 102, 241, 0.4);
        }
        @keyframes float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
      `}</style>
    </div>
  );
}
