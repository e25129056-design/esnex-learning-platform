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
  Layers,
} from "lucide-react";
import API from "../api/axios";
import Navbar from "../components/Navbar";

export default function NewAssessmentFlow() {
  const { subject } = useParams();
  const navigate = useNavigate();

  const [step, setStep] = useState("loading");
  const [assessment, setAssessment] = useState(null);
  const [selectedPart, setSelectedPart] = useState(null);
  const [essayTypes, setEssayTypes] = useState([]);
  const [selectedEssayType, setSelectedEssayType] = useState(null);
  const [essayQuestions, setEssayQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAssessment = async () => {
    try {
      setLoading(true);
      const res = await API.get(`/assessments/global/subject/${subject}/with-parts`);
      setAssessment(res.data.assessment || res.data);
      setStep("part-selection");
      setError("");
    } catch (err) {
      if (err.response?.status === 402) {
        setStep("enrollment");
        setError("Active WASSCE assessment access is required for this subject.");
      } else {
        setError(err.response?.data?.message || "Failed to load assessment.");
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
      } catch {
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
      const res = await API.get(
        `/assessments/global/subject/${subject}/essay-types/${essayType}/questions`
      );
      setEssayQuestions(res.data.questions || []);
      setStep("essay-question");
    } catch {
      setError("Failed to load essay topics.");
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

      sessionStorage.setItem(
        "currentAssessment",
        JSON.stringify({
          attemptId: data.attemptId,
          questions: data.questions,
          timeLimit: data.timeLimit,
          partName: data.partName,
          subject,
        })
      );

      navigate(`/assessment-exam/${data.attemptId}`);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to start assessment.");
    } finally {
      setLoading(false);
    }
  };

  if (loading && step === "loading") {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-[#08B7B0] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            Loading assessment parts...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col">
      <Navbar />

      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate("/assessments")}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#082B59] dark:hover:text-white"
          >
            <ChevronLeft className="w-4 h-4" />
            Return to Assessments
          </button>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {subject}
          </span>
        </div>

        {/* Stepper */}
        <div className="flex items-center gap-3">
          {["Part Selection", "Category", "Topic", "Start"].map((label, i) => {
            const steps = ["part-selection", "essay-type", "essay-question", "assessment"];
            const currentIdx = steps.indexOf(step);
            const isCompleted = i < currentIdx;
            const isCurrent = i === currentIdx;
            return (
              <div key={i} className="flex items-center gap-3 flex-1">
                <div
                  className={`flex items-center gap-2 ${
                    isCurrent
                      ? "text-[#082B59] dark:text-white"
                      : isCompleted
                      ? "text-[#08B7B0]"
                      : "text-slate-400"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg border-2 flex items-center justify-center text-xs font-bold ${
                      isCurrent
                        ? "border-[#082B59] bg-[#082B59] text-white"
                        : isCompleted
                        ? "border-[#08B7B0] bg-[#08B7B0]/15 text-[#08B7B0]"
                        : "border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
                  </div>
                  <span className="text-xs font-semibold hidden md:block">{label}</span>
                </div>
                {i < 3 && (
                  <div
                    className={`h-0.5 flex-1 ${
                      isCompleted ? "bg-[#08B7B0]" : "bg-slate-200 dark:bg-slate-800"
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {step === "part-selection" && (
          <div className="space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <h1 className="text-3xl sm:text-4xl font-extrabold text-[#082B59] dark:text-white">
                {assessment?.name}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {assessment?.description || "Select an examination part to begin."}
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {assessment?.parts?.map((part, idx) => (
                <button
                  key={idx}
                  onClick={() => handlePartSelect(part)}
                  className="card p-6 text-left hover:border-[#08B7B0] transition-all group space-y-5"
                >
                  <div className="flex justify-between items-start">
                    <div className="w-12 h-12 rounded-xl bg-[#082B59]/10 dark:bg-slate-800 text-[#082B59] dark:text-[#08B7B0] flex items-center justify-center group-hover:bg-[#082B59] group-hover:text-white transition-colors">
                      <Layers className="w-6 h-6" />
                    </div>
                    <span className="text-xs font-semibold text-[#08B7B0] bg-[#08B7B0]/10 px-2.5 py-1 rounded">
                      {part.partType}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                    {part.partName}
                  </h3>

                  <div className="grid grid-cols-2 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4 text-sm tabular-nums">
                    <div>
                      <p className="text-xs text-slate-400">Duration</p>
                      <p className="font-bold text-[#082B59] dark:text-slate-200 flex items-center gap-1.5 mt-0.5">
                        <Clock className="w-4 h-4 text-[#08B7B0]" />
                        {part.duration} min
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Questions</p>
                      <p className="font-bold text-[#082B59] dark:text-slate-200 flex items-center gap-1.5 mt-0.5">
                        <BookOpen className="w-4 h-4 text-[#08B7B0]" />
                        {part.totalQuestions}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-bold text-[#08B7B0]">
                    Start Part <ArrowRight className="w-4 h-4" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === "essay-type" && (
          <div className="max-w-4xl mx-auto space-y-8">
            <div className="text-center space-y-2">
              <h2 className="text-3xl font-extrabold text-[#082B59] dark:text-white">
                Select Essay Category
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Choose the writing style for your English Language Theory examination.
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              {essayTypes.map((type, idx) => (
                <button
                  key={idx}
                  onClick={() => handleEssayTypeSelect(type)}
                  className="card p-6 text-center hover:border-[#08B7B0] transition-all group space-y-3"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#082B59]/10 dark:bg-slate-800 text-[#082B59] dark:text-[#08B7B0] mx-auto flex items-center justify-center group-hover:bg-[#082B59] group-hover:text-white transition-colors">
                    <FileText className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-[#082B59] dark:text-white capitalize">
                    {type}
                  </h3>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === "essay-question" && (
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="text-center space-y-2">
              <h2 className="text-3xl font-extrabold text-[#082B59] dark:text-white">
                Select Essay Prompt
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 capitalize">
                Choose a prompt for your {selectedEssayType} response.
              </p>
            </div>

            <div className="space-y-4">
              {essayQuestions.map((q, idx) => (
                <button
                  key={q.id}
                  onClick={() => startAssessment(selectedPart, selectedEssayType, q.id)}
                  className="card w-full p-6 text-left hover:border-[#08B7B0] transition-all group"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-[#082B59]/10 dark:bg-slate-800 text-[#082B59] dark:text-[#08B7B0] flex-shrink-0 flex items-center justify-center text-sm font-bold group-hover:bg-[#082B59] group-hover:text-white">
                      {idx + 1}
                    </div>
                    <div className="flex-1 space-y-2">
                      <p className="text-base font-bold text-[#082B59] dark:text-white leading-relaxed">
                        {q.text || q.question}
                      </p>
                      {q.guidance && (
                        <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400 bg-[#F4F7FB] dark:bg-slate-800/60 p-3 rounded-lg">
                          <Info className="w-4 h-4 mt-0.5 flex-shrink-0 text-[#08B7B0]" />
                          <span>{q.guidance}</span>
                        </div>
                      )}
                    </div>
                    <ArrowRight className="w-5 h-5 text-[#08B7B0] self-center shrink-0" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-[#082B59]/75 backdrop-blur-sm">
          <div className="card p-8 max-w-md w-full text-center space-y-5">
            <div className="w-14 h-14 bg-red-50 dark:bg-red-900/20 text-red-600 rounded-2xl flex items-center justify-center mx-auto">
              <AlertCircle className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-[#082B59] dark:text-white">
                Assessment Unavailable
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">{error}</p>
            </div>
            <button
              onClick={() => navigate("/assessments")}
              className="btn-primary w-full py-3"
            >
              Return to Assessments
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
