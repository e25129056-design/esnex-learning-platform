import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import API from "../api/axios";
import { QRCodeSVG } from "qrcode.react";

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
      <div className="min-h-screen flex items-center justify-center bg-foundation text-text-primary">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          <p className="font-black uppercase tracking-widest text-xs italic">Verifying Authenticity...</p>
        </div>
      </div>
    );
  }

  if (error || !certificate) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-foundation px-4">
        <div className="max-w-md w-full card p-10 text-center space-y-6 border-error/20">
          <div className="w-20 h-20 bg-error/10 text-error rounded-full flex items-center justify-center text-4xl mx-auto">✕</div>
          <h1 className="text-3xl font-black italic uppercase tracking-tightest">Invalid Node</h1>
          <p className="text-text-secondary leading-relaxed font-medium">{error || "This certificate could not be verified in our global database."}</p>
          <Link to="/" className="btn-primary w-full py-4 text-xs font-black uppercase tracking-widest">Back to Hub</Link>
        </div>
      </div>
    );
  }

  const isRevoked = certificate.status === "Revoked";

  return (
    <div className="min-h-screen bg-foundation py-20 px-4">
      <div className="max-w-4xl mx-auto space-y-12">
        {/* Verification Status Banner */}
        <div className={`card p-8 flex flex-col md:flex-row items-center justify-between gap-6 border-l-8 ${isRevoked ? 'border-error bg-error/5' : 'border-success bg-success/5'}`}>
          <div className="flex items-center gap-6 text-center md:text-left">
            <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-3xl shadow-xl ${isRevoked ? 'bg-error text-white shadow-error/20' : 'bg-success text-white shadow-success/20'}`}>
              {isRevoked ? '⚠' : '✓'}
            </div>
            <div>
              <h2 className={`text-2xl font-black italic uppercase tracking-tightest ${isRevoked ? 'text-error' : 'text-success'}`}>
                {isRevoked ? 'Certificate Revoked' : 'Authenticity Verified'}
              </h2>
              <p className="text-[10px] font-black text-text-muted uppercase tracking-widest mt-1 italic">
                ESNex Node Integrity: {certificate.certificateId}
              </p>
            </div>
          </div>
          <div className="text-center md:text-right">
            <p className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-1 italic">Verified On</p>
            <p className="font-black text-sm uppercase">{new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</p>
          </div>
        </div>

        {/* Certificate Details */}
        <div className="grid md:grid-cols-[1fr,300px] gap-12">
          <div className="space-y-8">
            <div className="card p-10 space-y-10">
              <div className="border-b border-border pb-8 flex items-center justify-between">
                <div className="flex items-center gap-4">
                   <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center text-white font-black italic">E</div>
                   <h1 className="text-xl font-black italic uppercase text-primary tracking-tightest">ESNex Learning</h1>
                </div>
                <span className="px-4 py-2 bg-foundation border border-border rounded-lg text-[9px] font-black uppercase tracking-widest text-text-muted">Official Credential</span>
              </div>

              <div className="grid grid-cols-2 gap-10">
                <div className="space-y-2">
                  <p className="text-[10px] font-black text-text-muted uppercase tracking-widest italic">Credential Recipient</p>
                  <p className="text-2xl font-black italic uppercase tracking-tightest text-text-primary">{certificate.studentName}</p>
                </div>
                <div className="space-y-2">
                  <p className="text-[10px] font-black text-text-muted uppercase tracking-widest italic">Issue Date</p>
                  <p className="text-xl font-bold text-text-primary">{new Date(certificate.issuedDate).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</p>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-border">
                <p className="text-[10px] font-black text-text-muted uppercase tracking-widest italic">Subject / Course</p>
                <div className="p-8 rounded-3xl bg-foundation border border-border flex items-center gap-8 group">
                   <div className="w-16 h-16 rounded-2xl bg-surface border border-border flex items-center justify-center text-3xl group-hover:scale-110 transition-transform">📚</div>
                   <div>
                      <p className="text-2xl font-black italic uppercase tracking-tightest text-text-primary">{certificate.courseName}</p>
                      <p className="text-[10px] font-black text-text-muted uppercase tracking-widest mt-1">Verified Completion Record</p>
                   </div>
                </div>
              </div>

              <div className="pt-6 flex flex-wrap gap-4 items-center justify-between">
                 <div>
                    <p className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-1 italic">Issued By</p>
                    <p className="font-black text-sm uppercase italic">{certificate.issuedByName || "ESNex Administration"}</p>
                 </div>
                 <div className="flex gap-2">
                    <div className="w-12 h-1 px-1 bg-primary/20 rounded-full"></div>
                    <div className="w-8 h-1 px-1 bg-secondary/20 rounded-full"></div>
                    <div className="w-4 h-1 px-1 bg-warning/20 rounded-full"></div>
                 </div>
              </div>
            </div>
          </div>

          <div className="space-y-8">
            <div className="card p-8 text-center space-y-6">
              <div className="p-4 bg-foundation border border-border rounded-2xl inline-block mx-auto shadow-inner">
                <QRCodeSVG value={`${window.location.origin}/verify-certificate/${certificate.certificateId}`} size={160} />
              </div>
              <div>
                <p className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-2 italic">Node Signature</p>
                <p className="font-mono text-xs font-bold break-all bg-surface p-3 rounded-lg border border-border">{certificate.certificateId}</p>
              </div>
              <p className="text-[10px] font-black text-text-muted uppercase leading-relaxed">Scan with any standard protocol to trigger decentralized verification flow.</p>
            </div>

            <div className="card p-8 bg-primary text-white text-center space-y-4 shadow-xl shadow-primary/20">
               <h3 className="font-black italic uppercase tracking-widest text-xs">Want your own?</h3>
               <p className="text-[10px] font-bold opacity-80 leading-relaxed uppercase">Join ESNex Learning today and start earning globally recognized certifications.</p>
               <Link to="/register" className="btn bg-white text-primary w-full py-4 text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-transform">Start Learning</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
