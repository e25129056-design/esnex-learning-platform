import React, { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Navbar from "../components/Navbar";
import API from "../api/axios";
import { ArrowLeft, ArrowRight, FileText } from "lucide-react";

export default function OralPrivate() {
  const navigate = useNavigate();
  const { assessmentId } = useParams();
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleStart = async () => {
    setStarting(true);
    setErrorMsg("");
    try {
      const res = await API.post(`/assessments/${assessmentId}/oral/start`, {
        oralType: "private",
      });
      const attemptId = res.data?.attemptId || res.data?.id;
      if (!attemptId) {
        setErrorMsg("Unable to start an authorized oral attempt. Please try again.");
        return;
      }
      navigate(`/assessment/${assessmentId}/oral/run`, {
        state: {
          attemptId,
          oralType: "private",
          timeLeft: res.data?.timeLeft,
          fullAudio: res.data?.fullAudio || null,
          questions: Array.isArray(res.data?.questions) ? res.data.questions : [],
        },
      });
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401) {
        navigate("/login", { state: { from: `/assessment/${assessmentId}/oral/private` } });
        return;
      }
      if (status === 402) {
        navigate(`/assessment-payment/${assessmentId}`);
        return;
      }
      setErrorMsg(
        err?.response?.data?.message ||
          "Enrollment or authorization is required to start this oral exam."
      );
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col">
      <Navbar />

      <div className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="card p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#08B7B0] text-white flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#082B59] dark:text-white">
                Private Candidate Oral Preview
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Displays questions directly without audio. Standard 40-minute countdown and automatic saving apply.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 p-5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm tabular-nums">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Duration</p>
              <strong className="text-[#082B59] dark:text-white">40 minutes</strong>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Questions</p>
              <strong className="text-[#082B59] dark:text-white">60 questions</strong>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Audio</p>
              <strong className="text-[#082B59] dark:text-white">Not Required</strong>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <button onClick={() => navigate(-1)} className="btn-outline px-5 py-2.5 text-sm">
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={handleStart}
              disabled={starting}
              className="btn-teal px-6 py-2.5 text-sm disabled:opacity-50"
            >
              {starting ? "Starting..." : "Start Private Oral"} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
