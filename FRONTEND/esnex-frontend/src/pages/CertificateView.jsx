import { useEffect, useState, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import API from "../api/axios";
import CourseCertificate from "../components/CourseCertificate";
import Navbar from "../components/Navbar";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { getToken } from "../utils/auth";
import toast from "react-hot-toast";
import { ArrowLeft, Download, Printer, FileText, Award } from "lucide-react";

export default function CertificateView() {
  const { id } = useParams();
  const [certificate, setCertificate] = useState(null);
  const [transcript, setTranscript] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(null);
  const certificateRef = useRef(null);

  useEffect(() => {
    const fetchCertificate = async () => {
      try {
        const res = await API.get(`/certificates/${id}`);
        setCertificate(res.data.certificate);

        const token = getToken();
        if (token) {
          try {
            const trRes = await API.get("/certificates/transcript/my");
            setTranscript(trRes.data);
          } catch {
            // Transcript panel remains optional if unavailable
          }
        }
      } catch (err) {
        console.error("Certificate load error:", err);
        setError(err.response?.data?.message || "Certificate not found.");
      } finally {
        setLoading(false);
      }
    };

    if (id) {
      fetchCertificate();
    }
  }, [id]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = async () => {
    if (!certificateRef.current || !certificate) return;

    setDownloading(true);
    try {
      window.scrollTo(0, 0);

      const canvas = await html2canvas(certificateRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        allowTaint: true,
      });

      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "px",
        format: [canvas.width, canvas.height],
      });

      pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);
      pdf.save(`ESNex-Certificate-${certificate.certificateId}.pdf`);
      toast.success("Certificate downloaded successfully");
    } catch (err) {
      console.error("PDF generation error:", err);
      toast.error("Unable to generate PDF. Please try Print Credential instead.");
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FB] dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[#08B7B0] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            Loading credential...
          </p>
        </div>
      </div>
    );
  }

  if (error || !certificate) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center px-4">
          <div className="max-w-md w-full card p-8 text-center space-y-5">
            <div className="w-16 h-16 bg-red-50 dark:bg-red-900/20 text-red-600 rounded-full flex items-center justify-center mx-auto">
              <Award className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold text-[#082B59] dark:text-white">
              Credential Not Found
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {error || "This certificate could not be retrieved."}
            </p>
            <Link to="/dashboard" className="btn-primary w-full py-3">
              Return to Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const issuedDate = new Date(certificate.issuedDate).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const verificationUrl = `${window.location.origin}/verify-certificate/${certificate.certificateId}`;
  const transcriptRows = transcript?.records || [];

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col print:bg-white">
      <div className="print:hidden">
        <Navbar />
      </div>

      {/* Header Action Strip */}
      <div className="bg-[#082B59] text-white print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Portal
            </Link>
            <div>
              <h1 className="text-lg sm:text-xl font-bold leading-tight">
                {certificate.courseName}
              </h1>
              <p className="text-xs text-slate-300 font-mono tabular-nums">
                ID: {certificate.certificateId} • Issued {issuedDate}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="btn-teal text-xs px-5 py-2.5 disabled:opacity-50"
            >
              {downloading ? (
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Download PDF
            </button>
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white text-[#082B59] hover:bg-slate-100 font-semibold text-xs transition-colors"
            >
              <Printer className="w-4 h-4" />
              Print Credential
            </button>
          </div>
        </div>
      </div>

      {/* Main Content: Certificate + Academic Transcript */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 print:p-0 print:max-w-none">
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-8 items-start print:block">
          {/* Certificate Preview */}
          <div
            ref={certificateRef}
            className="w-full rounded-xl overflow-hidden shadow-xl bg-white print:shadow-none"
          >
            <CourseCertificate
              studentName={certificate.studentName}
              courseTitle={certificate.courseName}
              certificateId={certificate.certificateId}
              issuedDate={issuedDate}
              issuedBy={certificate.issuedByName || "Director, Academic Board"}
              verificationUrl={verificationUrl}
              isPrint={true}
            />
          </div>

          {/* Academic Transcript Card */}
          <aside className="card p-6 space-y-5 print:hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#082B59]/10 dark:bg-[#08B7B0]/15 flex items-center justify-center text-[#082B59] dark:text-[#08B7B0]">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#082B59] dark:text-white">
                    Academic Transcript
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Official ESNEX Record
                  </p>
                </div>
              </div>
              <Link
                to={`/verify-certificate/${certificate.certificateId}`}
                className="text-xs font-semibold text-[#08B7B0] hover:underline"
              >
                Public Verify
              </Link>
            </div>

            <div className="bg-[#F4F7FB] dark:bg-slate-800/60 rounded-xl p-4 space-y-1.5 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Student:
                </span>
                <span className="font-bold text-[#082B59] dark:text-white text-right">
                  {transcript?.student?.name || certificate.studentName}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Student ID:
                </span>
                <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                  {transcript?.student?.studentCode || certificate.certificateId}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-2.5 font-semibold">Subject / Course</th>
                    <th className="py-2.5 font-semibold text-center">Grade</th>
                    <th className="py-2.5 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {transcriptRows.length > 0 ? (
                    transcriptRows.slice(0, 8).map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 pr-2 font-semibold text-[#082B59] dark:text-slate-100">
                          {row.subject || row.title}
                        </td>
                        <td className="py-2.5 px-2 text-center font-bold text-[#082B59] dark:text-white tabular-nums">
                          {row.grade || "Pass"}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-medium text-emerald-600 dark:text-emerald-400">
                          {row.status || "Completed"}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="py-3 pr-2 font-semibold text-[#082B59] dark:text-slate-100">
                        {certificate.courseName}
                      </td>
                      <td className="py-3 px-2 text-center font-bold text-[#082B59] dark:text-white">
                        Verified
                      </td>
                      <td className="py-3 pl-2 text-right font-medium text-emerald-600 dark:text-emerald-400">
                        Completed
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <button
              onClick={handleDownload}
              disabled={downloading}
              className="btn-primary w-full py-3 text-xs disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {downloading ? "Generating PDF..." : "Download Transcript & Certificate"}
            </button>
          </aside>
        </div>
      </main>
    </div>
  );
}
