import { useState, useRef } from "react";
import CourseCertificate from "./CourseCertificate";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import toast from "react-hot-toast";
import { Download, Printer, X } from "lucide-react";

export default function CertificateModal({ isOpen, onClose, certificate }) {
  const [downloading, setDownloading] = useState(false);
  const certificateRef = useRef(null);

  if (!isOpen || !certificate) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = async () => {
    if (!certificateRef.current || !certificate) return;

    setDownloading(true);
    try {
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
      pdf.save(`ESNex-Certificate-${certificate.certificateId || "download"}.pdf`);
      toast.success("Certificate downloaded successfully");
    } catch (err) {
      console.error("PDF generation error:", err);
      toast.error("Unable to generate PDF. Please try printing instead.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 lg:p-8">
      <div
        className="absolute inset-0 bg-[#082B59]/75 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative w-full max-w-5xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh] border border-slate-200 dark:border-slate-800">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-[#F4F7FB] dark:bg-slate-950">
          <div>
            <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
              Credential Viewer
            </h3>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Credential ID: {certificate.certificateId}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="btn-teal text-xs px-4 py-2.5 disabled:opacity-50"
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
              className="btn-primary text-xs px-4 py-2.5"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
            <button
              onClick={onClose}
              aria-label="Close modal"
              className="w-10 h-10 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Certificate Stage */}
        <div className="flex-1 overflow-y-auto p-6 lg:p-10 flex justify-center bg-slate-100 dark:bg-slate-950/60">
          <div ref={certificateRef} className="w-full max-w-4xl shadow-xl">
            <CourseCertificate
              studentName={certificate.studentName}
              courseTitle={certificate.courseName || certificate.title}
              certificateId={certificate.certificateId}
              issuedDate={new Date(certificate.issuedDate).toLocaleDateString(
                "en-US",
                {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                }
              )}
              issuedBy={certificate.issuedByName || "Academic Board"}
              verificationUrl={`${window.location.origin}/verify-certificate/${certificate.certificateId}`}
              isPrint={true}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-slate-950 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Verified digital credential issued by the ESNEX Learning Official Registry.
          </p>
        </div>
      </div>
    </div>
  );
}
