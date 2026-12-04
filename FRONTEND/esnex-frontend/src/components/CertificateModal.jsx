import { useState, useRef } from "react";
import CourseCertificate from "./CourseCertificate";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

/**
 * CertificateModal Component
 * 
 * A modal overlay that displays the full-fidelity CourseCertificate.
 * 
 * @param {Object} props
 * @param {boolean} props.isOpen - Whether the modal is visible
 * @param {Function} props.onClose - Function to close the modal
 * @param {Object} props.certificate - Certificate data object
 */
export default function CertificateModal({ isOpen, onClose, certificate }) {
  const [downloading, setDownloading] = useState(false);
  const certificateRef = useRef(null);

  if (!isOpen || !certificate) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = async () => {
    console.log("Starting modal PDF download...");
    if (!certificateRef.current || !certificate) return;
    
    setDownloading(true);
    try {
      const canvas = await html2canvas(certificateRef.current, {
        scale: 2,
        useCORS: true,
        logging: true,
        backgroundColor: "#ffffff",
        allowTaint: true,
      });
      
      console.log("Canvas captured in modal", { width: canvas.width, height: canvas.height });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "px",
        format: [canvas.width, canvas.height]
      });
      
      pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);
      pdf.save(`ESNex-Certificate-${certificate.certificateId || 'download'}.pdf`);
      console.log("Modal PDF saved");
    } catch (err) {
      console.error("PDF generation error:", err);
      alert("Error generating PDF: " + err.message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 lg:p-10 animate-in fade-in duration-300">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/80 backdrop-blur-md"
        onClick={onClose}
      />
      
      {/* Modal Content */}
      <div className="relative w-full max-w-6xl bg-foundation rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[95vh] border border-white/10">
        
        {/* Modal Header */}
        <div className="p-8 border-b border-border flex items-center justify-between bg-surface/50">
          <div className="space-y-1">
            <h3 className="text-xl font-black italic uppercase tracking-tightest">Credential Viewer</h3>
            <p className="text-[10px] font-black text-text-muted uppercase tracking-widest italic">Authenticity Verified Node: {certificate.certificateId}</p>
          </div>
          <div className="flex items-center gap-4">
            <button 
              onClick={handleDownload}
              disabled={downloading}
              className="px-6 py-3 bg-white hover:bg-slate-100 text-slate-900 rounded-xl font-black uppercase tracking-widest text-[10px] shadow-xl transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {downloading ? (
                <div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
              )}
              Download PDF
            </button>
            <button 
              onClick={handlePrint}
              className="px-6 py-3 bg-primary hover:bg-primary-hover text-white rounded-xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 transition-all flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              Print
            </button>
            <button 
              onClick={onClose}
              className="w-12 h-12 rounded-xl bg-foundation border border-border flex items-center justify-center text-xl hover:bg-error/5 hover:text-error transition-all"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Modal Body - Scrollable Certificate Container */}
        <div className="flex-1 overflow-y-auto p-10 lg:p-20 flex justify-center bg-slate-900/10 custom-scrollbar">
          <div ref={certificateRef} className="w-full shadow-[0_40px_100px_rgba(0,0,0,0.4)]">
            <CourseCertificate 
              studentName={certificate.studentName}
              courseTitle={certificate.courseName || certificate.title}
              certificateId={certificate.certificateId}
              issuedDate={new Date(certificate.issuedDate).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
              issuedBy={certificate.issuedByName || "Academic Board"}
              verificationUrl={`${window.location.origin}/verify-certificate/${certificate.certificateId}`}
              isPrint={true}
            />
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-8 border-t border-border bg-surface/50 text-center">
          <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] italic">
            This digital credential is cryptographically tied to the ESNex Learning Global Registry.
          </p>
        </div>
      </div>
    </div>
  );
}
