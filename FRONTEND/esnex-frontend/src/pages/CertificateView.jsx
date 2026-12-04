import { useEffect, useState, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import API from "../api/axios";
import CourseCertificate from "../components/CourseCertificate";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

export default function CertificateView() {
  const { id } = useParams();
  const [certificate, setCertificate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(null);
  const certificateRef = useRef(null);

  useEffect(() => {
    const fetchCertificate = async () => {
      try {
        const res = await API.get(`/certificates/${id}`);
        setCertificate(res.data.certificate);
      } catch (err) {
        console.error("Certificate load error:", err);
        setError("Certificate not found.");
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
    console.log("Starting PDF download process...");
    if (!certificateRef.current || !certificate) {
      console.error("Missing ref or certificate data");
      return;
    }
    
    setDownloading(true);
    try {
      // Ensure we are at the top to avoid offset issues with html2canvas
      window.scrollTo(0, 0);

      const canvas = await html2canvas(certificateRef.current, {
        scale: 2, 
        useCORS: true,
        logging: true, // Enable logging for debugging
        backgroundColor: "#ffffff",
        allowTaint: true,
      });
      
      console.log("Canvas captured successfully", { width: canvas.width, height: canvas.height });
      const imgData = canvas.toDataURL("image/png");
      
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "px",
        format: [canvas.width, canvas.height]
      });
      
      pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);
      pdf.save(`ESNex-Certificate-${certificate.certificateId}.pdf`);
      console.log("PDF saved successfully");
    } catch (err) {
      console.error("PDF generation error:", err);
      alert("Error generating PDF: " + err.message);
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-foundation">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          <p className="font-black uppercase tracking-widest text-xs italic">Loading Credential...</p>
        </div>
      </div>
    );
  }

  if (error || !certificate) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-foundation px-4">
        <div className="max-w-md w-full card p-10 text-center space-y-6">
          <div className="w-20 h-20 bg-error/10 text-error rounded-full flex items-center justify-center text-4xl mx-auto">✕</div>
          <h1 className="text-3xl font-black italic uppercase tracking-tightest">Not Found</h1>
          <Link to="/dashboard" className="btn-primary w-full py-4 text-xs font-black uppercase tracking-widest">Return to Portal</Link>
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

  return (
    <div className="min-h-screen bg-slate-900 py-12 px-4 flex flex-col items-center gap-8 print:p-0 print:bg-white">
      {/* Controls */}
      <div className="flex items-center gap-4 print:hidden">
        <Link to="/dashboard" className="px-6 py-3 bg-white/10 hover:bg-white/20 text-white border border-white/10 rounded-xl font-black uppercase tracking-widest text-[10px] transition-all">← Back to Portal</Link>
        
        <button 
          onClick={handleDownload} 
          disabled={downloading}
          className="px-8 py-3 bg-white hover:bg-slate-100 text-slate-900 rounded-xl font-black uppercase tracking-widest text-[10px] shadow-xl transition-all flex items-center gap-2 disabled:opacity-50"
        >
           {downloading ? (
             <div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin"></div>
           ) : (
             <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
           )}
           Download PDF
        </button>

        <button onClick={handlePrint} className="px-8 py-3 bg-primary hover:bg-primary-hover text-white rounded-xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/30 transition-all flex items-center gap-2">
           <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
           Print Credential
        </button>
      </div>

      {/* Certificate Display Wrapper */}
      <div ref={certificateRef} className="w-full max-w-[1100px] shadow-2xl">
        <CourseCertificate 
          studentName={certificate.studentName}
          courseTitle={certificate.courseName}
          certificateId={certificate.certificateId}
          issuedDate={issuedDate}
          issuedBy={certificate.issuedByName || "Academic Board"}
          verificationUrl={verificationUrl}
          isPrint={true}
        />
      </div>
    </div>
  );
}
