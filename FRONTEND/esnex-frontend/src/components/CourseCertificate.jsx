import { QRCodeSVG } from "qrcode.react";
import { ShieldCheck, Calendar, Hash, GraduationCap } from "lucide-react";

export default function CourseCertificate({
  studentName = "Student Name",
  courseTitle = "Course Title",
  certificateId = "CERT-0000-0000",
  issuedDate = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }),
  issuedBy = "Director, Academic Board",
  verificationUrl = typeof window !== "undefined" ? window.location.origin : "",
  isPrint = false,
}) {
  return (
    <div
      className={`certificate-component relative w-full bg-[#FFFDF8] text-[#082B59] shadow-xl overflow-hidden border border-[#E5C97B] ${
        isPrint ? "print:shadow-none print:m-0 print:max-w-none" : ""
      }`}
      style={{ aspectRatio: "1.414 / 1", maxWidth: isPrint ? "none" : "1000px" }}
    >
      {/* Classic Gold & Navy Double Frame */}
      <div className="absolute inset-0 border-[14px] sm:border-[18px] border-[#082B59]" />
      <div className="absolute inset-[18px] sm:inset-[22px] border-[3px] border-[#D4AF37]" />
      <div className="absolute inset-[25px] sm:inset-[30px] border border-[#082B59]/25" />

      {/* Subtle Corner Filigree Squares */}
      <div className="absolute top-[22px] left-[22px] w-8 h-8 border-t-[4px] border-l-[4px] border-[#D4AF37]" />
      <div className="absolute top-[22px] right-[22px] w-8 h-8 border-t-[4px] border-r-[4px] border-[#D4AF37]" />
      <div className="absolute bottom-[22px] left-[22px] w-8 h-8 border-b-[4px] border-l-[4px] border-[#D4AF37]" />
      <div className="absolute bottom-[22px] right-[22px] w-8 h-8 border-b-[4px] border-r-[4px] border-[#D4AF37]" />

      {/* Main Certificate Content */}
      <div className="relative h-full flex flex-col items-center justify-between py-8 sm:py-12 px-10 sm:px-20 text-center">
        {/* Brand Header */}
        <div className="space-y-3">
          <div className="flex items-center justify-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#082B59] flex items-center justify-center text-[#F5B82E] shadow-sm">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div className="text-left">
              <p className="text-lg sm:text-xl font-extrabold tracking-tight text-[#082B59] leading-none">
                ESNEX <span className="text-[#08B7B0]">Learning</span>
              </p>
              <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-[0.22em] mt-1">
                Verified Academic Credential
              </p>
            </div>
          </div>
          <div className="h-0.5 w-44 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent mx-auto" />
        </div>

        {/* Central Recipient & Award */}
        <div className="space-y-4 sm:space-y-6 max-w-2xl">
          <h2
            className="text-3xl sm:text-5xl font-bold text-[#082B59] tracking-tight"
            style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
          >
            Certificate of Completion
          </h2>

          <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.22em] text-slate-500">
            This is to certify that
          </p>

          <div className="relative inline-block px-6">
            <h3
              className="text-3xl sm:text-5xl font-bold text-[#082B59] border-b-2 border-[#D4AF37]/60 pb-2"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              {studentName}
            </h3>
          </div>

          <div className="space-y-2">
            <p className="text-sm sm:text-base text-slate-600">
              has successfully completed the course requirements for
            </p>
            <h4 className="text-xl sm:text-3xl font-extrabold text-[#082B59] leading-snug">
              {courseTitle}
            </h4>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Issued on {issuedDate}
            </p>
          </div>
        </div>

        {/* Footer: Signatory, Gold Seal, QR Verification */}
        <div className="w-full grid grid-cols-3 gap-4 sm:gap-8 items-end pt-2">
          {/* Left: Authorized Signatory */}
          <div className="flex flex-col items-center">
            <div
              className="text-2xl sm:text-3xl text-[#082B59]/80 italic mb-1 select-none"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              ESNex Board
            </div>
            <div className="w-full max-w-[180px] h-px bg-slate-300 mb-2" />
            <p className="text-xs sm:text-sm font-bold text-[#082B59]">
              {issuedBy}
            </p>
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1 mt-0.5">
              <Calendar className="w-3 h-3 text-[#08B7B0]" /> {issuedDate}
            </p>
          </div>

          {/* Center: Gold Embossed Seal */}
          <div className="flex flex-col items-center justify-center">
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-[#F5B82E] via-[#D4AF37] to-[#B8891E] p-1 shadow-md flex items-center justify-center">
              <div className="w-full h-full rounded-full border-2 border-dashed border-[#FFFDF8]/80 flex flex-col items-center justify-center text-[#082B59]">
                <ShieldCheck className="w-6 h-6 sm:w-7 sm:h-7 mb-0.5" />
                <span className="text-[8px] sm:text-[9px] font-extrabold uppercase tracking-widest leading-tight">
                  Official
                </span>
                <span className="text-[8px] sm:text-[9px] font-extrabold uppercase tracking-widest leading-tight">
                  Seal
                </span>
              </div>
            </div>
          </div>

          {/* Right: QR Code & Credential ID */}
          <div className="flex flex-col items-center sm:items-end gap-2">
            <div className="p-1.5 bg-white border border-slate-200 rounded-lg shadow-sm">
              <QRCodeSVG
                value={verificationUrl}
                size={76}
                level="M"
                includeMargin={false}
                fgColor="#082B59"
              />
            </div>
            <div className="text-center sm:text-right">
              <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-center sm:justify-end gap-1">
                <Hash className="w-2.5 h-2.5" /> Credential ID
              </p>
              <p className="font-mono text-[10px] font-bold text-[#082B59] tabular-nums">
                {certificateId}
              </p>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .certificate-component {
          font-family: 'Manrope', 'Plus Jakarta Sans', sans-serif;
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
