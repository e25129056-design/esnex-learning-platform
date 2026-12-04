import { QRCodeSVG } from "qrcode.react";
import { ShieldCheck, Award, Calendar, Hash } from "lucide-react";

/**
 * CourseCertificate Component
 * 
 * A professional, reusable certificate component for ESNex Learning.
 * Supports printable layouts and high-fidelity design.
 * 
 * @param {Object} props
 * @param {string} props.studentName - Full name of the student
 * @param {string} props.courseTitle - Name of the completed course
 * @param {string} props.certificateId - Unique verification ID
 * @param {string} props.issuedDate - Date of issuance
 * @param {string} props.issuedBy - Name of the issuing authority
 * @param {string} props.verificationUrl - URL for scanning the QR code
 * @param {boolean} props.isPrint - Whether the component is in print mode
 */
export default function CourseCertificate({
  studentName = "Student Name",
  courseTitle = "Course Title",
  certificateId = "CERT-0000-0000",
  issuedDate = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
  issuedBy = "Academic Board",
  verificationUrl = typeof window !== "undefined" ? window.location.origin : "",
  isPrint = false
}) {
  return (
    <div 
      className={`certificate-component relative w-full bg-white rounded-sm shadow-2xl overflow-hidden border border-slate-100 ${isPrint ? 'print:shadow-none print:m-0 print:max-w-none' : ''}`}
      style={{ aspectRatio: '1.414 / 1', maxWidth: isPrint ? 'none' : '1100px' }}
    >
      {/* Structural Borders */}
      <div className="absolute inset-0 border-[24px] border-[#0B2E83] print:border-[16px]"></div>
      <div className="absolute inset-[12px] border-2 border-[#D4AF37] print:inset-[8px]"></div>
      
      {/* Corner Ornaments */}
      <div className="absolute top-0 left-0 w-32 h-32 border-l-[32px] border-t-[32px] border-[#0B2E83] -m-2"></div>
      <div className="absolute top-0 right-0 w-32 h-32 border-r-[32px] border-t-[32px] border-[#0B2E83] -m-2"></div>
      <div className="absolute bottom-0 left-0 w-32 h-32 border-l-[32px] border-b-[32px] border-[#0B2E83] -m-2"></div>
      <div className="absolute bottom-0 right-0 w-32 h-32 border-r-[32px] border-b-[32px] border-[#0B2E83] -m-2"></div>

      {/* Floating Design Accents */}
      <div className="absolute top-1/2 left-0 -translate-y-1/2 w-48 h-48 bg-[#0B2E83]/[0.02] rounded-full -ml-24"></div>
      <div className="absolute top-1/2 right-0 -translate-y-1/2 w-48 h-48 bg-[#0B2E83]/[0.02] rounded-full -mr-24"></div>

      {/* Main Content Container */}
      <div className="relative h-full flex flex-col items-center justify-between py-10 px-20 text-center">
        
        {/* Brand Header */}
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0B2E83] to-[#1E40AF] flex items-center justify-center text-white font-black text-2xl italic shadow-xl border border-white/20">
              E
            </div>
            <div className="text-left">
              <h2 className="text-2xl font-black italic uppercase text-[#0B2E83] tracking-tightest leading-none">ESNex Learning</h2>
              <p className="text-[9px] font-black text-slate-500 uppercase tracking-[0.3em] mt-1">Verified Academic Credential</p>
            </div>
          </div>
          <div className="h-0.5 w-48 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent mx-auto"></div>
        </div>

        {/* Certificate Body */}
        <div className="space-y-8">
          <div className="space-y-1">
            <p className="text-xs font-black text-slate-400 uppercase tracking-[0.5em]">This is to certify that</p>
          </div>

          <div className="relative inline-block">
            <h3 className="text-5xl font-black italic uppercase text-[#0B2E83] tracking-tightest px-12 py-2 relative z-10" style={{ fontFamily: "'Cormorant Garamond', serif" }}>
              {studentName}
            </h3>
            <div className="absolute bottom-1 inset-x-0 h-4 bg-[#D4AF37]/10 -z-0"></div>
          </div>

          <div className="space-y-3">
            <p className="text-base font-medium text-slate-500 italic">has successfully fulfilled all academic requirements for the completion of</p>
            <h4 className="text-4xl font-black italic uppercase text-primary tracking-tightest leading-tight max-w-2xl mx-auto">
              {courseTitle}
            </h4>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Global Standard Curriculum • Verified Record</p>
          </div>
        </div>

        {/* Validation & Signatures Footer */}
        <div className="w-full grid grid-cols-3 gap-8 items-end">
          
          {/* Official Seal Section */}
          <div className="text-left flex flex-col items-center lg:items-start gap-4">
            <div className="relative w-28 h-28">
              <div className="absolute inset-0 bg-[#D4AF37] rounded-full opacity-10 animate-pulse"></div>
              <div className="absolute inset-2 border-2 border-dashed border-[#D4AF37] rounded-full"></div>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <span className="block text-[7px] font-black uppercase text-[#0B2E83] leading-none">Official</span>
                  <span className="block text-[12px] font-black italic text-[#0B2E83] my-0.5 uppercase tracking-tighter">Seal</span>
                  <span className="block text-[7px] font-black uppercase text-[#0B2E83] leading-none tracking-widest">Security</span>
                </div>
              </div>
              <div className="absolute -top-1 -right-1 w-6 h-6 bg-white rounded-full shadow-lg border border-[#D4AF37] flex items-center justify-center text-[10px]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
              </div>
            </div>
            <div className="text-center lg:text-left space-y-1">
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 lg:justify-start justify-center">
                <Calendar className="w-2.5 h-2.5" /> Issued Date
              </p>
              <p className="text-xs font-black uppercase text-[#0B2E83]">{issuedDate}</p>
            </div>
          </div>

          {/* Signature Area */}
          <div className="space-y-4">
            <div className="h-16 flex items-end justify-center">
              <div className="text-3xl font-serif text-[#0B2E83]/80 italic opacity-40 select-none pointer-events-none">
                ESNex Admin
              </div>
            </div>
            <div className="h-px w-full bg-gradient-to-r from-transparent via-slate-300 to-transparent"></div>
            <div>
              <p className="text-sm font-black italic uppercase text-[#0B2E83] tracking-tighter flex items-center justify-center gap-2">
                <Award className="w-4 h-4 text-[#D4AF37]" /> {issuedBy}
              </p>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-0.5">Authorized Signatory</p>
            </div>
          </div>

          {/* QR Verification Section */}
          <div className="flex flex-col items-center lg:items-end gap-4">
            <div className="p-2 border border-slate-100 rounded-xl bg-white shadow-xl">
              <QRCodeSVG 
                value={verificationUrl} 
                size={90} 
                level="H" 
                includeMargin={false}
                fgColor="#0B2E83"
              />
            </div>
            <div className="text-center lg:text-right space-y-1">
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest italic flex items-center gap-1.5 lg:justify-end justify-center">
                <Hash className="w-2.5 h-2.5" /> Verification ID
              </p>
              <p className="font-mono text-[9px] font-bold text-slate-600 bg-slate-50 px-2 py-1 rounded border border-slate-100 uppercase tracking-tighter">
                {certificateId}
              </p>
            </div>
          </div>

        </div>
      </div>

      <style>{`
        .certificate-component {
          font-family: 'Inter', sans-serif;
        }
        @keyframes pulse {
          0%, 100% { opacity: 0.1; }
          50% { opacity: 0.2; }
        }
        .animate-pulse {
          animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
        }
        @media print {
          @page {
            size: landscape;
            margin: 0;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            height: 100% !important;
            overflow: visible !important;
            background: white !important;
          }
          body * {
            visibility: hidden !important;
          }
          .certificate-component, .certificate-component * {
            visibility: visible !important;
          }
          .certificate-component {
            visibility: visible !important;
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            height: auto !important;
            aspect-ratio: 1.414 / 1 !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
            z-index: 9999 !important;
          }
        }
      `}</style>
    </div>
  );
}
