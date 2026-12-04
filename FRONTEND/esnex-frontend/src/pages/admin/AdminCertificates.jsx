import { useEffect, useState, useMemo, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import API from "../../api/axios";
import CourseCertificate from "../../components/CourseCertificate";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
};

export default function AdminCertificates() {
  const [eligible, setEligible] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [users, setUsers] = useState([]);
  const [courses, setCourses] = useState([]);
  const [selectedCertificate, setSelectedCertificate] = useState(null);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [selectedManualStudentId, setSelectedManualStudentId] = useState("");
  const [selectedManualCourseId, setSelectedManualCourseId] = useState("");
  const [certificateForm, setCertificateForm] = useState({
    studentName: "Student Name",
    courseName: "Course Name",
    issuedDate: new Date().toISOString().slice(0, 10),
    studentEmail: "",
    qrDetails: "Scan the QR code to verify this certificate.",
  });

  const updateCertificateForm = (field, value) => {
    setCertificateForm((prev) => ({ ...prev, [field]: value }));
  };
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [qrEnabled, setQrEnabled] = useState(true);
  const certificateRef = useRef(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { searchTerm = "" } = useOutletContext() || {};

  const loadCertificates = async () => {
    setLoading(true);
    setError("");
    try {
      const [certRes, eligibleRes, usersRes, coursesRes] = await Promise.all([
        API.get("/certificates"),
        API.get("/certificates/eligible"),
        API.get("/auth/users"),
        API.get("/courses"),
      ]);
      setCertificates(certRes.data.certificates || []);
      setEligible(eligibleRes.data.eligible || []);
      setUsers((usersRes.data.users || []).filter((user) => user.roleString !== "admin"));
      setCourses(coursesRes.data.courses || []);
    } catch (err) {
      console.error(err);
      setError({ type: 'error', text: err?.response?.data?.message || "Failed to load certificate data" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCertificates();
  }, []);

  const filteredEligible = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return eligible;
    return eligible.filter((item) =>
      item.studentName.toLowerCase().includes(q) ||
      item.studentEmail.toLowerCase().includes(q) ||
      item.courseName.toLowerCase().includes(q)
    );
  }, [eligible, searchTerm]);

  const filteredCertificates = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return certificates;
    return certificates.filter((item) =>
      item.certificateId?.toLowerCase().includes(q) ||
      item.studentName?.toLowerCase().includes(q) ||
      item.courseName?.toLowerCase().includes(q)
    );
  }, [certificates, searchTerm]);

  const selectedManualStudent = users.find((user) => String(user._id) === String(selectedManualStudentId));
  const selectedManualCourse = courses.find((course) => String(course._id) === String(selectedManualCourseId));
  const canCreateCertificate = Boolean(selectedCandidate || (selectedManualStudent && selectedManualCourse));

  const issueCertificate = async (candidate, manualIssuance = false) => {
    if (!candidate) return;
    setMessage("");
    setError("");

    const payload = {
      studentId: String(candidate.studentId || candidate._id || ""),
      courseId: String(candidate.courseId || candidate._id || ""),
      qrDetails: certificateForm.qrDetails,
      qrEnabled,
      studentName: certificateForm.studentName,
      courseName: certificateForm.courseName,
      studentEmail: certificateForm.studentEmail,
      issuedDate: certificateForm.issuedDate,
      manualIssuance: Boolean(manualIssuance),
    };

    try {
      const res = await API.post("/certificates", payload);
      setSelectedCertificate(res.data.certificate);
      setMessage({ type: 'success', text: `Certificate issued: ${res.data.certificate.certificateId}. Node synchronized.` });
      await loadCertificates();
      setSelectedCandidate(null);
      setSelectedManualStudentId("");
      setSelectedManualCourseId("");
    } catch (err) {
      setError({ type: 'error', text: err?.response?.data?.message || "Failed to issue certificate" });
    }
  };

  const revokeCertificate = async (certificateId) => {
    if (!confirm("Revoke this merit node from the grid?")) return;
    try {
      await API.patch(`/certificates/${certificateId}/revoke`);
      setMessage({ type: 'success', text: "Certificate revoked. Node purged." });
      await loadCertificates();
    } catch (err) {
      setError({ type: 'error', text: err?.response?.data?.message || "Failed to revoke certificate" });
    }
  };

  const verificationUrl = `${window.location.origin}/verify-certificate/${selectedCertificate?.certificateId || "CERT-NODE-X"}`;

  const previewData = {
    studentName: certificateForm.studentName,
    courseName: certificateForm.courseName,
    studentEmail: certificateForm.studentEmail,
    certificateId: selectedCertificate?.certificateId || "CERT-PROVISIONAL",
    issuedDate: certificateForm.issuedDate || new Date().toISOString(),
    status: selectedCertificate?.status || "Valid",
    qrDetails: certificateForm.qrDetails,
    verificationUrl,
  };

  useEffect(() => {
    const source = selectedCertificate || selectedCandidate;
    if (!source) return;
    setCertificateForm({
      studentName: source.studentName || "Student Name",
      courseName: source.courseName || "Course Name",
      issuedDate: source.issuedDate ? new Date(source.issuedDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      studentEmail: source.studentEmail || "",
      qrDetails: source.verificationData?.qrDetails || "Scan the QR code to verify this certificate.",
    });
  }, [selectedCertificate, selectedCandidate]);

  const handleDownload = async () => {
    if (!certificateRef.current) return;
    setDownloading(true);
    try {
      // For Admin preview, we need to handle the CSS transform
      // We'll use onclone to remove the scale for capture
      const canvas = await html2canvas(certificateRef.current, {
        scale: 2,
        useCORS: true,
        logging: true,
        backgroundColor: "#ffffff",
        allowTaint: true,
        onclone: (clonedDoc) => {
          // Reset the scale transform on the cloned element so capture is full resolution
          const elements = clonedDoc.querySelectorAll('[style*="transform"]');
          elements.forEach(el => {
            if (el.querySelector('.certificate-component')) {
               el.style.transform = 'none';
               el.style.margin = '0';
               el.style.position = 'relative';
               el.style.width = '1100px';
               el.style.marginTop = '0';
            }
          });
        }
      });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "landscape", unit: "px", format: [canvas.width, canvas.height]
      });
      pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);
      pdf.save(`ESNex-Preview-${previewData.certificateId}.pdf`);
    } catch (err) {
      console.error(err);
      setError({ type: 'error', text: "Failed to generate preview PDF: " + err.message });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Page Header */}
      <div className="card p-8 bg-foundation/40 border-primary/20">
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
               <h2 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Merit Registry</h2>
               <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2">Managing Institutional Intellectual Validation</p>
            </div>
            <div className="flex items-center gap-3">
               <div className="px-4 py-2 bg-surface border border-border rounded-lg">
                  <span className="text-[10px] font-black uppercase tracking-widest text-text-muted mr-3">System Key:</span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-primary italic font-black">Authorized</span>
               </div>
            </div>
         </div>
      </div>

      {(error || message) && (
        <div className={`p-6 rounded-2xl border animate-in slide-in-from-top-2 ${error ? 'bg-error/5 border-error/20 text-error' : 'bg-success/5 border-success/20 text-success'}`}>
           <p className="text-[10px] font-black uppercase tracking-widest flex items-center gap-3">
              <span>{error ? '⚠️' : '✅'}</span>
              {error?.text || message?.text}
           </p>
        </div>
      )}

      <div className="grid lg:grid-cols-[1fr_450px] gap-8 items-start">
         <div className="space-y-8">
            {/* Candidate List */}
            <div className="card p-8 space-y-8">
               <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black italic uppercase text-text-primary tracking-widest">Eligible Completions</h3>
                  <div className="px-4 py-1.5 bg-foundation border border-border rounded-lg text-[9px] font-black text-primary uppercase tracking-widest">{eligible.length} Pending Nodes</div>
               </div>
               
               <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                     <thead>
                        <tr className="bg-surface/50 border-b border-border">
                           <th className="px-6 py-4 text-left text-[9px] font-black uppercase tracking-widest text-text-muted">Student</th>
                           <th className="px-6 py-4 text-left text-[9px] font-black uppercase tracking-widest text-text-muted">Subject</th>
                           <th className="px-6 py-4 text-right text-[9px] font-black uppercase tracking-widest text-text-muted">Action</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-border/40">
                        {loading ? (
                           <tr><td colSpan={3} className="px-6 py-8 text-center text-[10px] font-black uppercase text-text-muted italic animate-pulse">Syncing completions...</td></tr>
                        ) : filteredEligible.length === 0 ? (
                           <tr><td colSpan={3} className="px-6 py-8 text-center text-[10px] font-black uppercase text-text-muted italic">No Pending Merits Identified</td></tr>
                        ) : (
                           filteredEligible.map((c) => (
                             <tr key={`${c.studentId}-${c.courseId}`} className="group hover:bg-foundation/40 transition-all">
                                <td className="px-6 py-5">
                                   <div className="text-[11px] font-black uppercase text-text-primary italic tracking-tightest">{c.studentName}</div>
                                   <div className="text-[8px] font-medium text-text-muted mt-0.5">{c.studentEmail}</div>
                                   <div className="flex items-center gap-2 mt-2">
                                      <div className="flex-1 h-1 bg-foundation rounded-full overflow-hidden border border-border/20">
                                         <div className="h-full bg-primary" style={{ width: `${c.progress}%` }}></div>
                                      </div>
                                      <span className="text-[7px] font-black text-text-muted uppercase">{c.progress}%</span>
                                   </div>
                                </td>
                                <td className="px-6 py-5">
                                   <div className="text-[10px] font-black text-text-primary uppercase tracking-widest italic">{c.courseName}</div>
                                   {c.examScore !== null && (
                                      <div className="mt-1 text-[8px] font-black uppercase tracking-widest">
                                         <span className="text-text-muted">Exam Score:</span>
                                         <span className={c.examScore >= c.minRequiredScore ? 'text-success ml-1' : 'text-error ml-1'}>{Math.round(c.examScore)}%</span>
                                         <span className="text-[7px] text-text-muted lowercase ml-1">(min: {c.minRequiredScore}%)</span>
                                      </div>
                                   )}
                                </td>
                                <td className="px-6 py-5 text-right">
                                   <button onClick={() => setSelectedCandidate(c)} className="px-4 py-2 bg-surface border border-border rounded-lg text-[9px] font-black uppercase text-text-primary hover:border-primary hover:text-primary transition-all">Select Node</button>
                                </td>
                             </tr>
                           ))
                        )}
                     </tbody>
                  </table>
               </div>
            </div>

            {/* Issued List */}
            <div className="card p-8 space-y-8">
               <h3 className="text-sm font-black italic uppercase text-text-primary tracking-widest">Synchronized Merit Nodes</h3>
               <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                     <thead>
                        <tr className="bg-surface/50 border-b border-border">
                           <th className="px-6 py-4 text-left text-[9px] font-black uppercase tracking-widest text-text-muted">Node ID</th>
                           <th className="px-6 py-4 text-left text-[9px] font-black uppercase tracking-widest text-text-muted">Identity</th>
                           <th className="px-6 py-4 text-right text-[9px] font-black uppercase tracking-widest text-text-muted">Action</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-border/40">
                        {loading ? (
                          <tr><td colSpan={3} className="px-6 py-8 text-center text-[10px] font-black uppercase text-text-muted italic animate-pulse">Syncing certificates...</td></tr>
                        ) : filteredCertificates.length === 0 ? (
                          <tr><td colSpan={3} className="px-6 py-8 text-center text-[10px] font-black uppercase text-text-muted italic">No Synchronized Merits Identified</td></tr>
                        ) : (
                          filteredCertificates.map((cert) => (
                            <tr key={cert._id} className="group hover:bg-foundation/40 transition-all">
                               <td className="px-6 py-5 text-[10px] font-black text-text-muted uppercase tracking-widest italic">{cert.certificateId}</td>
                               <td className="px-6 py-5">
                                  <div className="text-[11px] font-black uppercase text-text-primary italic tracking-tightest">{cert.studentName}</div>
                                  <div className="text-[8px] font-black text-text-muted mt-0.5 uppercase tracking-widest">{cert.status}</div>
                               </td>
                               <td className="px-6 py-5 text-right flex items-center justify-end gap-2">
                                  <button onClick={() => setSelectedCertificate(cert)} className="p-2 bg-surface border border-border rounded-lg text-text-primary hover:border-primary hover:text-primary transition-all shadow-sm">
                                     <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                                  </button>
                                  <button onClick={() => revokeCertificate(cert._id)} className="p-2 bg-surface border border-border rounded-lg text-text-muted hover:border-error hover:text-error transition-all shadow-sm">
                                     <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                  </button>
                               </td>
                            </tr>
                          ))
                        )}
                     </tbody>
                  </table>
               </div>
            </div>
         </div>

         {/* Editor / Preview Sidebar */}
         <div className="card p-8 space-y-10 sticky top-8">
            <div className="border-b border-border pb-6">
               <h3 className="text-sm font-black italic uppercase text-text-primary tracking-widest">Merit Configuration</h3>
               <p className="text-[9px] font-black text-text-muted uppercase tracking-[0.2em] mt-1 italic">Pre-Issue Parameter Check</p>
            </div>

            <div className="space-y-6">
               {!selectedCandidate && !selectedCertificate && (
                  <>
                     <div className="space-y-2">
                        <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Manual Identity Match</label>
                        <select 
                           value={selectedManualStudentId} 
                           onChange={(e) => {
                              const studentId = e.target.value;
                              setSelectedManualStudentId(studentId);
                              const user = users.find(u => String(u._id) === String(studentId));
                              if (user) updateCertificateForm('studentName', user.name);
                           }} 
                           className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest outline-none focus:border-primary"
                        >
                           <option value="">Select Student...</option>
                           {users.map(u => <option key={u._id} value={u._id}>{u.name} ({u.email})</option>)}
                        </select>
                     </div>
                     <div className="space-y-2">
                        <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Manual Course Link</label>
                        <select 
                           value={selectedManualCourseId} 
                           onChange={(e) => {
                              const courseId = e.target.value;
                              setSelectedManualCourseId(courseId);
                              const course = courses.find(c => String(c._id) === String(courseId));
                              if (course) updateCertificateForm('courseName', course.title);
                           }} 
                           className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest outline-none focus:border-primary"
                        >
                           <option value="">Select Course...</option>
                           {courses.map(c => <option key={c._id} value={c._id}>{c.title}</option>)}
                        </select>
                     </div>
                  </>
               )}

               <div className="space-y-2">
                  <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Recipient Node</label>
                  <input value={certificateForm.studentName} onChange={(e) => updateCertificateForm('studentName', e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest italic" />
               </div>
               <div className="space-y-2">
                  <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Subject Vector</label>
                  <input value={certificateForm.courseName} onChange={(e) => updateCertificateForm('courseName', e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest italic" />
               </div>
               <div className="space-y-2">
                  <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Validation Date</label>
                  <input type="date" value={certificateForm.issuedDate} onChange={(e) => updateCertificateForm('issuedDate', e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest" />
               </div>
               <div className="flex items-center justify-between p-4 bg-foundation border border-border rounded-xl">
                  <span className="text-[9px] font-black uppercase tracking-widest text-text-primary italic">Inject QR Protocol</span>
                  <button onClick={() => setQrEnabled(!qrEnabled)} className={`w-12 h-6 rounded-full transition-all relative ${qrEnabled ? 'bg-primary' : 'bg-surface'}`}>
                     <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${qrEnabled ? 'right-1' : 'left-1'}`}></div>
                  </button>
               </div>
            </div>

            <div className="pt-6 border-t border-border">
               <button 
                  onClick={() => {
                     const payload = selectedCandidate || {
                        studentId: selectedManualStudentId,
                        courseId: selectedManualCourseId,
                        studentName: certificateForm.studentName,
                        courseName: certificateForm.courseName,
                        studentEmail: certificateForm.studentEmail,
                     };
                     issueCertificate(payload, !selectedCandidate);
                  }} 
                  disabled={!canCreateCertificate} 
                  className="btn-primary w-full py-5 text-[11px] font-black uppercase tracking-[0.2em] shadow-xl shadow-primary/30 italic disabled:opacity-30"
               >
                  Authorize Merit Node
               </button>
            </div>

            {/* Visual Preview */}
            <div className="pt-8 space-y-4">
               <div className="flex items-center justify-between border-b border-border pb-3 ml-1">
                  <h4 className="text-[9px] font-black uppercase tracking-[0.4em] text-text-muted italic">Visual Preview</h4>
                  <button 
                    onClick={handleDownload}
                    disabled={downloading}
                    className="text-[8px] font-black uppercase tracking-widest text-primary hover:underline flex items-center gap-1 disabled:opacity-50"
                  >
                    {downloading ? "Processing..." : "Download Preview"}
                  </button>
               </div>
               <div className="relative w-full rounded-2xl overflow-hidden shadow-2xl border border-border bg-foundation flex items-start justify-center" style={{ minHeight: '400px' }}>
                  <div ref={certificateRef} style={{ 
                    transform: 'scale(0.36)', 
                    transformOrigin: 'top center', 
                    width: '1100px',
                    marginTop: '20px'
                  }}>
                     <CourseCertificate 
                        studentName={previewData.studentName}
                        courseTitle={previewData.courseName}
                        certificateId={previewData.certificateId}
                        issuedDate={formatDate(previewData.issuedDate)}
                        issuedBy={selectedCertificate?.issuedByName || "Academic Board"}
                        verificationUrl={previewData.verificationUrl}
                     />
                  </div>
               </div>
               <p className="text-[8px] font-black text-text-muted italic text-center px-4 uppercase tracking-[0.2em] leading-relaxed">
                  Real-time visualization of the generated merit node. Node parameters are updated dynamically during configuration.
               </p>
            </div>
         </div>
      </div>
    </div>
  );
}
