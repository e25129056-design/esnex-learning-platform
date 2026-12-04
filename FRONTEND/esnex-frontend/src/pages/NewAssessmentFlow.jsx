import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { 
  ChevronLeft, 
  ArrowRight, 
  CheckCircle2, 
  Clock, 
  BookOpen, 
  Info, 
  AlertCircle,
  FileText,
  MessageSquare,
  Layout,
  Layers
} from "lucide-react";
import API from "../api/axios";

export default function NewAssessmentFlow() {
  const { subject } = useParams();
  const navigate = useNavigate();

  const [step, setStep] = useState("loading"); // loading, part-selection, essay-type, essay-question, enrollment
  const [assessment, setAssessment] = useState(null);
  const [selectedPart, setSelectedPart] = useState(null);
  const [essayTypes, setEssayTypes] = useState([]);
  const [selectedEssayType, setSelectedEssayType] = useState(null);
  const [essayQuestions, setEssayQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [enrollmentRequired, setEnrollmentRequired] = useState(false);

  const loadAssessment = async () => {
    try {
      setLoading(true);
      const res = await API.get(`/assessments/global/subject/${subject}/with-parts`);
      setAssessment(res.data.assessment || res.data);
      setStep("part-selection");
      setError("");
    } catch (err) {
      if (err.response?.status === 402) {
        setEnrollmentRequired(true);
        setStep("enrollment");
      } else {
        setError(err.response?.data?.message || "Failed to load assessment terminal.");
        setStep("error");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAssessment();
  }, [subject]);

  const handlePartSelect = async (part) => {
    setSelectedPart(part);
    const partType = part.partType || part.type;
    
    if (partType === "Theory" && subject.toLowerCase() === "english") {
      try {
        setLoading(true);
        const res = await API.get(`/assessments/global/subject/${subject}/essay-types`);
        setEssayTypes(res.data.types || res.data.essayTypes || []);
        setStep("essay-type");
      } catch (err) {
        setError("Failed to load essay categories.");
      } finally {
        setLoading(false);
      }
    } else {
      startAssessment(part);
    }
  };

  const handleEssayTypeSelect = async (essayType) => {
    setSelectedEssayType(essayType);
    try {
      setLoading(true);
      const res = await API.get(`/assessments/global/subject/${subject}/essay-types/${essayType}/questions`);
      setEssayQuestions(res.data.questions || []);
      setStep("essay-question");
    } catch (err) {
      setError("Failed to load specific essay topics.");
    } finally {
      setLoading(false);
    }
  };

  const startAssessment = async (part, essayType = null, essayQuestionId = null) => {
    try {
      setLoading(true);
      const payload = {
        subject,
        partName: part.partName || part.title,
        ...(essayType && { essayType }),
        ...(essayQuestionId && { essayQuestionId }),
      };

      const res = await API.post("/assessments/global/assessment/start-part", payload);
      const data = res.data;

      // Store in session for AssessmentExam interface
      sessionStorage.setItem("currentAssessment", JSON.stringify({
        attemptId: data.attemptId,
        questions: data.questions,
        timeLimit: data.timeLimit,
        partName: data.partName,
        subject: subject
      }));

      navigate(`/assessment-exam/${data.attemptId}`);
    } catch (err) {
      setError(err.response?.data?.message || "Protocol initialization failed.");
    } finally {
      setLoading(false);
    }
  };

  if (loading && step === "loading") {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-center space-y-6">
          <div className="relative w-24 h-24 mx-auto">
            <div className="absolute inset-0 border-4 border-indigo-200 dark:border-indigo-900 rounded-2xl rotate-45"></div>
            <div className="absolute inset-0 border-4 border-indigo-600 rounded-2xl rotate-45 border-t-transparent animate-spin"></div>
          </div>
          <p className="text-slate-500 dark:text-slate-400 font-bold uppercase tracking-[0.3em] text-xs animate-pulse">Synchronizing Grid...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-20">
      {/* Header */}
      <nav className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-50 px-6 h-20 flex items-center justify-between">
        <button onClick={() => navigate('/assessments')} className="flex items-center gap-2 text-slate-500 hover:text-indigo-600 transition-colors group">
          <ChevronLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
          <span className="font-bold uppercase tracking-widest text-[10px]">Return to Terminal</span>
        </button>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white font-black">E</div>
          <span className="font-black text-slate-900 dark:text-white uppercase italic tracking-tight">ESNex <span className="text-indigo-600">Learning</span></span>
        </div>
        <div className="w-20 lg:block hidden"></div>
      </nav>

      <div className="max-w-6xl mx-auto px-6 mt-12">
        
        {/* Step Indicator */}
        <div className="flex items-center gap-4 mb-12">
          {["Part Selection", "Category", "Topic", "Initialization"].map((s, i) => {
            const steps = ["part-selection", "essay-type", "essay-question", "assessment"];
            const currentIdx = steps.indexOf(step);
            const isCompleted = i < currentIdx;
            const isCurrent = i === currentIdx;
            
            return (
              <div key={i} className="flex items-center gap-4 flex-1">
                <div className={`flex items-center gap-2 ${isCurrent ? 'text-indigo-600' : isCompleted ? 'text-green-600' : 'text-slate-300'}`}>
                  <div className={`w-8 h-8 rounded-lg border-2 flex items-center justify-center text-xs font-black transition-all ${isCurrent ? 'border-indigo-600 bg-indigo-50 shadow-lg shadow-indigo-600/20' : isCompleted ? 'border-green-600 bg-green-50' : 'border-slate-200'}`}>
                    {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest hidden md:block">{s}</span>
                </div>
                {i < 3 && <div className={`h-0.5 flex-1 rounded-full ${isCompleted ? 'bg-green-600' : 'bg-slate-200'}`}></div>}
              </div>
            );
          })}
        </div>

        {/* Dynamic Step Content */}
        <div className="animate-in fade-in slide-in-from-bottom-6 duration-700">
          
          {step === "part-selection" && (
            <div className="space-y-12">
              <div className="text-center max-w-2xl mx-auto space-y-4">
                <h1 className="text-5xl font-black text-slate-900 dark:text-white tracking-tight italic uppercase">{assessment?.name}</h1>
                <p className="text-slate-500 dark:text-slate-400 font-medium leading-relaxed">{assessment?.description || "Select a module part to begin your examination protocol."}</p>
              </div>

              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                {assessment?.parts?.map((part, idx) => (
                  <button
                    key={idx}
                    onClick={() => handlePartSelect(part)}
                    className="bg-white dark:bg-slate-900 rounded-[40px] p-10 text-left border-2 border-slate-100 dark:border-slate-800 hover:border-indigo-600 transition-all group relative overflow-hidden shadow-sm hover:shadow-2xl hover:-translate-y-2"
                  >
                    <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
                      <Layout className="w-32 h-32 text-indigo-600" />
                    </div>
                    
                    <div className="flex justify-between items-start mb-10">
                      <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-3xl flex items-center justify-center group-hover:bg-indigo-600 transition-colors">
                        <Layers className="w-8 h-8 text-slate-400 group-hover:text-white transition-colors" />
                      </div>
                      <span className="bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border border-indigo-100 dark:border-indigo-800">
                        {part.partType}
                      </span>
                    </div>

                    <h3 className="text-2xl font-black text-slate-900 dark:text-white uppercase italic mb-6 leading-tight">{part.partName}</h3>

                    <div className="grid grid-cols-2 gap-y-6 gap-x-4 border-t border-slate-100 dark:border-slate-800 pt-8">
                      <div className="space-y-1">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Duration</p>
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-indigo-600" />
                          <span className="text-lg font-bold text-slate-700 dark:text-slate-300">{part.duration}m</span>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Target Qty</p>
                        <div className="flex items-center gap-2">
                          <BookOpen className="w-4 h-4 text-indigo-600" />
                          <span className="text-lg font-bold text-slate-700 dark:text-slate-300">{part.totalQuestions}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-10 flex items-center gap-2 text-indigo-600 font-black uppercase tracking-widest text-xs group-hover:gap-4 transition-all">
                      Initialize Part <ArrowRight className="w-4 h-4" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === "essay-type" && (
            <div className="max-w-4xl mx-auto space-y-12">
              <div className="text-center space-y-4">
                <h2 className="text-4xl font-black text-slate-900 dark:text-white uppercase italic tracking-tight">Essay Categorization</h2>
                <p className="text-slate-500 dark:text-slate-400">Select the literary domain for your writing evaluation.</p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                {essayTypes.map((type, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleEssayTypeSelect(type)}
                    className="bg-white dark:bg-slate-900 rounded-[32px] p-8 text-center border-2 border-slate-100 dark:border-slate-800 hover:border-indigo-600 transition-all shadow-sm hover:shadow-xl group"
                  >
                    <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-3xl mx-auto flex items-center justify-center mb-6 group-hover:bg-indigo-600 transition-colors">
                      <FileText className="w-8 h-8 text-slate-400 group-hover:text-white transition-colors" />
                    </div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase italic">{type}</h3>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-2">Writing Grid</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === "essay-question" && (
            <div className="max-w-3xl mx-auto space-y-12">
              <div className="text-center space-y-4">
                <h2 className="text-4xl font-black text-slate-900 dark:text-white uppercase italic tracking-tight">Select Essay Topic</h2>
                <p className="text-slate-500 dark:text-slate-400 capitalize">Available prompts for {selectedEssayType} writing protocol.</p>
              </div>

              <div className="space-y-4">
                {essayQuestions.map((q, idx) => (
                  <button
                    key={q.id}
                    onClick={() => startAssessment(selectedPart, selectedEssayType, q.id)}
                    className="w-full bg-white dark:bg-slate-900 rounded-3xl p-8 text-left border-2 border-slate-100 dark:border-slate-800 hover:border-indigo-600 transition-all shadow-sm hover:shadow-xl group"
                  >
                    <div className="flex items-start gap-6">
                      <div className="w-12 h-12 bg-slate-50 dark:bg-slate-800 rounded-2xl flex-shrink-0 flex items-center justify-center text-xs font-black text-slate-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">{idx + 1}</div>
                      <div className="flex-1 space-y-4">
                        <p className="text-xl font-bold text-slate-900 dark:text-white leading-relaxed">{q.text || q.question}</p>
                        {q.guidance && (
                          <div className="flex items-start gap-2 text-slate-500 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 text-sm">
                            <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
                            <span>{q.guidance}</span>
                          </div>
                        )}
                      </div>
                      <div className="self-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="w-12 h-12 bg-indigo-600 rounded-full flex items-center justify-center text-white">
                          <ArrowRight className="w-6 h-6" />
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Error & Overlays */}
      {error && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-[40px] p-12 max-w-md w-full shadow-2xl text-center space-y-8">
            <div className="w-20 h-20 bg-rose-50 dark:bg-rose-900/30 rounded-3xl flex items-center justify-center mx-auto">
              <AlertCircle className="w-10 h-10 text-rose-600" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-black text-slate-900 dark:text-white uppercase italic">Protocol Error</h2>
              <p className="text-slate-500 dark:text-slate-400 font-medium">{error}</p>
            </div>
            <button
              onClick={() => navigate("/assessments")}
              className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase tracking-widest text-xs rounded-2xl shadow-xl shadow-indigo-600/20 transition-all"
            >
              Return to Safe Grid
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
