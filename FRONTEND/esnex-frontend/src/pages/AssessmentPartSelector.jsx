import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Clock, Award, Play, ClipboardCheck } from "lucide-react";
import API from "../api/axios";

export default function AssessmentPartSelector() {
  const { assessmentId } = useParams();
  const navigate = useNavigate();
  const [assessment, setAssessment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await API.get(`/assessments/${assessmentId}`);
        setAssessment(res.data.data || res.data);
      } catch (err) {
        console.error("Failed to load assessment", err);
        setError("Failed to load assessment details.");
      } finally {
        setLoading(false);
      }
    };
    if (assessmentId) load();
  }, [assessmentId]);

  const startPart = (partName) => {
    const slug = String(partName).toLowerCase().replace(/\s+/g, "-");
    navigate(`/assessment/${assessmentId}/${encodeURIComponent(slug)}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center">
        <div className="w-9 h-9 border-4 border-[#082B59] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !assessment) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center gap-4">
        <p className="text-base font-semibold text-red-600">{error || "Assessment not found."}</p>
        <Link to="/assessments" className="btn-primary text-sm">
          Back to Assessments
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <Link
          to="/assessments"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#082B59] dark:text-[#08B7B0] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Assessments
        </Link>

        <div className="bg-[#082B59] text-white rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F5B82E] mb-2">
            <ClipboardCheck className="w-4 h-4" />
            <span>Select Assessment Part</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">{assessment.name}</h1>
          {assessment.description && (
            <p className="text-sm text-slate-200 mt-2">{assessment.description}</p>
          )}
        </div>

        <div className="space-y-4">
          {(assessment.parts || []).map((part) => (
            <div
              key={part.partName}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-[#082B59] dark:text-white capitalize">
                  {part.partName}
                </h2>
                <div className="flex items-center gap-4 text-xs font-semibold text-slate-500 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-[#08B7B0]" />
                    {part.totalMarks || 0} marks
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#08B7B0]" />
                    {part.duration || 60} mins
                  </span>
                </div>
                {part.instructions && (
                  <p className="text-sm text-slate-600 dark:text-slate-400 pt-1">
                    {part.instructions}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => startPart(part.partName)}
                className="btn-teal px-5 py-2.5 text-sm shrink-0"
              >
                <Play className="w-4 h-4" />
                Start Part
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
