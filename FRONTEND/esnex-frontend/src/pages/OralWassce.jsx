import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import OralAudioPlayer from "../components/OralAudioPlayer";
import Navbar from "../components/Navbar";
import API from "../api/axios";
import { ArrowLeft, ArrowRight, Volume2 } from "lucide-react";

export default function OralWassce() {
  const navigate = useNavigate();
  const { assessmentId } = useParams();

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col">
      <Navbar />

      <div className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="card p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#082B59] text-white flex items-center justify-center">
              <Volume2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#082B59] dark:text-white">
                WASSCE Oral Preview
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Official WASSCE audio track with 60 questions over 40 minutes. Audio seeking is locked during the test.
              </p>
            </div>
          </div>

          <div className="p-5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <OralAudioPlayer
              audioSrc={`/audio/english/oral/wassce/audio.mp3`}
              autoPlay={true}
              onBlocked={() => console.warn("Autoplay blocked")}
              onEnded={() => console.log("Audio ended")}
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button onClick={() => navigate(-1)} className="btn-outline px-5 py-2.5 text-sm">
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={async () => {
                try {
                  const res = await API.post(`/assessments/${assessmentId}/oral/start`, {
                    oralType: "wassce",
                  });
                  const attemptId = res.data?.attemptId || res.data?.id;
                  navigate(`/assessment/${assessmentId}/oral/run`, {
                    state: { attemptId, oralType: "wassce" },
                  });
                } catch {
                  navigate(`/assessment/${assessmentId}/oral/run`, {
                    state: { attemptId: null, oralType: "wassce" },
                  });
                }
              }}
              className="btn-primary px-6 py-2.5 text-sm"
            >
              Enter Oral Test Interface <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
