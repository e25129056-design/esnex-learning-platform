import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import Navbar from "../components/Navbar";
import { Volume2, FileText, ArrowLeft, ArrowRight } from "lucide-react";

export default function OralSelection() {
  const navigate = useNavigate();
  const { assessmentId } = useParams();

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col">
      <Navbar />

      <div className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#082B59] dark:hover:text-white mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        <div className="card p-8 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#08B7B0] mb-1">
              Oral English Examination
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
              Select Oral Candidate Mode
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Choose the candidate format to begin your oral assessment. Answers are automatically saved as you progress.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-slate-800/50 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl bg-[#082B59] text-white flex items-center justify-center">
                  <Volume2 className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
                  Oral WASSCE (With Audio)
                </h2>
                <ul className="text-sm text-slate-600 dark:text-slate-300 list-disc list-inside space-y-1.5">
                  <li>Audio-guided oral examination</li>
                  <li>Recording plays automatically with seeking locked</li>
                  <li>40-minute timed duration</li>
                  <li>60 objective listening questions</li>
                </ul>
              </div>
              <button
                onClick={() => navigate(`/assessment/${assessmentId}/oral/wassce`)}
                className="btn-primary w-full py-2.5 justify-center"
              >
                Select Oral WASSCE <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-slate-800/50 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl bg-[#08B7B0] text-white flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
                  Oral Private (Without Audio)
                </h2>
                <ul className="text-sm text-slate-600 dark:text-slate-300 list-disc list-inside space-y-1.5">
                  <li>Text-based oral question format (no audio)</li>
                  <li>Questions displayed directly on screen</li>
                  <li>40-minute timed duration</li>
                  <li>Auto-saved responses throughout</li>
                </ul>
              </div>
              <button
                onClick={() => navigate(`/assessment/${assessmentId}/oral/private`)}
                className="btn-teal w-full py-2.5 justify-center"
              >
                Select Oral Private <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
