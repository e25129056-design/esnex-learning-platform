import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import API from "../api/axios";
import { QRCodeSVG } from "qrcode.react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import {
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  Calendar,
  Award,
  ArrowRight,
} from "lucide-react";

export default function VerifyCertificate() {
  const { certificateId } = useParams();
  const [certificate, setCertificate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchCertificate = async () => {
      try {
        const res = await API.get(`/certificates/verify/${certificateId}`);
        setCertificate(res.data.certificate);
      } catch (err) {
        console.error("Verification error:", err);
        setError("Certificate not found or invalid.");
      } finally {
        setLoading(false);
      }
    };

    if (certificateId) {
      fetchCertificate();
    }
  }, [certificateId]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-slate-950">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-4 border-[#08B7B0] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Verifying credential authenticity...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !certificate) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-slate-950">
        <Navbar />
        <div className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="max-w-md w-full card p-8 text-center space-y-5">
            <div className="w-16 h-16 bg-red-50 dark:bg-red-900/20 text-red-600 rounded-full flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold text-[#082B59] dark:text-white">
              Credential Not Found
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {error || "This certificate could not be verified in our official academic registry."}
            </p>
            <Link to="/" className="btn-primary w-full py-3">
              Return Home
            </Link>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  const isRevoked = certificate.status === "Revoked";
  const issuedFormatted = new Date(certificate.issuedDate).toLocaleDateString(
    "en-US",
    { month: "long", day: "numeric", year: "numeric" }
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-slate-950">
      <Navbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        {/* Status Banner */}
        <div
          className={`card p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 border ${
            isRevoked
              ? "border-red-200 dark:border-red-900/40 bg-red-50/70 dark:bg-red-950/20"
              : "border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/70 dark:bg-emerald-950/20"
          }`}
        >
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white shrink-0 ${
                isRevoked ? "bg-red-600" : "bg-emerald-600"
              }`}
            >
              {isRevoked ? (
                <AlertTriangle className="w-7 h-7" />
              ) : (
                <CheckCircle2 className="w-7 h-7" />
              )}
            </div>
            <div>
              <h1
                className={`text-xl sm:text-2xl font-bold ${
                  isRevoked
                    ? "text-red-700 dark:text-red-400"
                    : "text-emerald-800 dark:text-emerald-400"
                }`}
              >
                {isRevoked ? "Certificate Revoked" : "Authenticity Verified"}
              </h1>
              <p className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                Credential ID: {certificate.certificateId}
              </p>
            </div>
          </div>

          <div className="text-center sm:text-right">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Verified On
            </p>
            <p className="text-sm font-bold text-[#082B59] dark:text-white">
              {new Date().toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </p>
          </div>
        </div>

        {/* Details Grid */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_300px] gap-8">
          <div className="card p-8 space-y-8">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#082B59] flex items-center justify-center text-[#F5B82E] font-bold">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
                    ESNEX Learning
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Official Academic Credential
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#F4F7FB] dark:bg-slate-800 text-[#082B59] dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                {certificate.status || "Valid"}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  Recipient
                </p>
                <p className="text-xl font-bold text-[#082B59] dark:text-white">
                  {certificate.studentName}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  Issue Date
                </p>
                <p className="text-base font-semibold text-[#082B59] dark:text-slate-100 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#08B7B0]" />
                  {issuedFormatted}
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                Subject / Course Completed
              </p>
              <div className="p-5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#082B59] text-white flex items-center justify-center shrink-0">
                  <BookOpen className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-lg font-bold text-[#082B59] dark:text-white">
                    {certificate.courseName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Verified Completion Record
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between text-sm">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Issued By
                </p>
                <p className="font-bold text-[#082B59] dark:text-white mt-0.5">
                  {certificate.issuedByName || "ESNEX Academic Administration"}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="card p-6 text-center space-y-4">
              <div className="p-3 bg-white border border-slate-200 rounded-xl inline-block mx-auto">
                <QRCodeSVG
                  value={`${window.location.origin}/verify-certificate/${certificate.certificateId}`}
                  size={152}
                  fgColor="#082B59"
                />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Certificate ID
                </p>
                <p className="font-mono text-xs font-bold break-all bg-[#F4F7FB] dark:bg-slate-800 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[#082B59] dark:text-white tabular-nums">
                  {certificate.certificateId}
                </p>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Scan this QR code with any camera or reader to verify this credential online.
              </p>
            </div>

            <div className="card p-6 bg-[#082B59] text-white text-center space-y-4 border-0">
              <h3 className="font-bold text-base">Start Learning With ESNEX</h3>
              <p className="text-xs text-slate-200 leading-relaxed">
                Explore WASSCE preparation courses and earn verified certificates.
              </p>
              <Link
                to="/courses"
                className="btn-teal w-full py-2.5 text-xs justify-center"
              >
                Explore Courses <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
