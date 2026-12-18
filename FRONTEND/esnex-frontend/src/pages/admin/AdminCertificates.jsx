import { useEffect, useState, useMemo, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { Award, CheckCircle2, Download, Eye, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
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
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);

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
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const { searchTerm = "" } = useOutletContext() || {};

  const loadCertificates = async () => {
    setLoading(true);
    setError(null);
    try {
      const [certRes, eligibleRes, usersRes, coursesRes] = await Promise.all([
        API.get("/certificates"),
        API.get("/certificates/eligible"),
        API.get("/auth/users"),
        API.get("/courses"),
      ]);
      setCertificates(certRes.data?.certificates || []);
      setEligible(eligibleRes.data?.eligible || []);
      setUsers((usersRes.data?.users || []).filter((user) => user.roleString !== "admin"));
      setCourses(coursesRes.data?.courses || []);
    } catch (err) {
      console.error(err);
      setError({ text: err?.response?.data?.message || "Failed to load certificate data" });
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
    return eligible.filter(
      (item) =>
        item.studentName?.toLowerCase().includes(q) ||
        item.studentEmail?.toLowerCase().includes(q) ||
        item.courseName?.toLowerCase().includes(q)
    );
  }, [eligible, searchTerm]);

  const filteredCertificates = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return certificates;
    return certificates.filter(
      (item) =>
        item.certificateId?.toLowerCase().includes(q) ||
        item.studentName?.toLowerCase().includes(q) ||
        item.courseName?.toLowerCase().includes(q)
    );
  }, [certificates, searchTerm]);

  const selectedManualStudent = users.find(
    (user) => String(user._id) === String(selectedManualStudentId)
  );
  const selectedManualCourse = courses.find(
    (course) => String(course._id) === String(selectedManualCourseId)
  );
  const canCreateCertificate = Boolean(
    selectedCandidate || (selectedManualStudent && selectedManualCourse)
  );

  const issueCertificate = async (candidate, manualIssuance = false) => {
    if (!candidate) return;
    setMessage(null);
    setError(null);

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
      const msgText = `Certificate issued: ${res.data.certificate.certificateId}`;
      setMessage({ text: msgText });
      toast.success(msgText);
      await loadCertificates();
      setSelectedCandidate(null);
      setSelectedManualStudentId("");
      setSelectedManualCourseId("");
    } catch (err) {
      const errText = err?.response?.data?.message || "Failed to issue certificate";
      setError({ text: errText });
      toast.error(errText);
    }
  };

  const confirmRevokeCertificate = async () => {
    if (!revokeTarget?._id) return;
    setRevoking(true);
    try {
      await API.patch(`/certificates/${revokeTarget._id}/revoke`);
      toast.success("Certificate revoked");
      setMessage({ text: `Certificate ${revokeTarget.certificateId} revoked.` });
      setRevokeTarget(null);
      await loadCertificates();
    } catch (err) {
      const errText = err?.response?.data?.message || "Failed to revoke certificate";
      setError({ text: errText });
      toast.error(errText);
    } finally {
      setRevoking(false);
    }
  };

  const verificationUrl = `${window.location.origin}/verify-certificate/${
    selectedCertificate?.certificateId || "PROVISIONAL"
  }`;

  const previewData = {
    studentName: certificateForm.studentName,
    courseName: certificateForm.courseName,
    studentEmail: certificateForm.studentEmail,
    certificateId: selectedCertificate?.certificateId || "ESNEX-PREVIEW",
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
      issuedDate: source.issuedDate
        ? new Date(source.issuedDate).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10),
      studentEmail: source.studentEmail || "",
      qrDetails: source.verificationData?.qrDetails || "Scan the QR code to verify this certificate.",
    });
  }, [selectedCertificate, selectedCandidate]);

  const handleDownload = async () => {
    if (!certificateRef.current) return;
    setDownloading(true);
    try {
      const canvas = await html2canvas(certificateRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        allowTaint: true,
        onclone: (clonedDoc) => {
          const elements = clonedDoc.querySelectorAll('[style*="transform"]');
          elements.forEach((el) => {
            if (el.querySelector(".certificate-component")) {
              el.style.transform = "none";
              el.style.margin = "0";
              el.style.position = "relative";
              el.style.width = "1100px";
              el.style.marginTop = "0";
            }
          });
        },
      });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "px",
        format: [canvas.width, canvas.height],
      });
      pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);
      pdf.save(`ESNex-Certificate-${previewData.certificateId}.pdf`);
    } catch (err) {
      console.error(err);
      toast.error("Failed to generate preview PDF");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {(error || message) && (
        <div
          className={`p-4 rounded-xl border text-sm font-medium ${
            error
              ? "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300"
              : "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
          }`}
        >
          {error?.text || message?.text}
        </div>
      )}

      <div className="grid lg:grid-cols-[1fr_420px] gap-6 items-start">
        <div className="space-y-6">
          {/* Eligible Completions */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#082B59] dark:text-white">
                Eligible Completions
              </h2>
              <span className="px-3 py-1 rounded-lg bg-[#08B7B0]/15 text-[#08B7B0] text-xs font-bold tabular-nums">
                {eligible.length} pending
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F4F7FB] dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="px-6 py-3.5">Student</th>
                    <th className="px-6 py-3.5">Course</th>
                    <th className="px-6 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {loading ? (
                    <tr>
                      <td colSpan={3} className="px-6 py-10 text-center text-slate-500">
                        Loading eligible students...
                      </td>
                    </tr>
                  ) : filteredEligible.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-6 py-10 text-center text-slate-500">
                        No pending eligible completions.
                      </td>
                    </tr>
                  ) : (
                    filteredEligible.map((c) => (
                      <tr
                        key={`${c.studentId}-${c.courseId}`}
                        className="hover:bg-[#F4F7FB]/60 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-6 py-4">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {c.studentName}
                          </p>
                          <p className="text-xs text-slate-500">{c.studentEmail}</p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-medium text-slate-800 dark:text-slate-200">
                            {c.courseName}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            Completion: {c.progress}%
                            {c.examScore !== null && ` • Exam: ${Math.round(c.examScore)}%`}
                          </p>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCertificate(null);
                              setSelectedCandidate(c);
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-[#082B59] hover:bg-[#0E3D7A] text-white text-xs font-semibold transition-colors"
                          >
                            Select
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Issued Certificates */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#082B59] dark:text-white flex items-center gap-2">
                <Award className="w-5 h-5 text-[#F5B82E]" />
                Issued Certificates
              </h2>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {filteredCertificates.length} total
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F4F7FB] dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="px-6 py-3.5">Certificate ID</th>
                    <th className="px-6 py-3.5">Recipient & Course</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {loading ? (
                    <tr>
                      <td colSpan={3} className="px-6 py-10 text-center text-slate-500">
                        Loading certificates...
                      </td>
                    </tr>
                  ) : filteredCertificates.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-6 py-10 text-center text-slate-500">
                        No certificates issued yet.
                      </td>
                    </tr>
                  ) : (
                    filteredCertificates.map((cert) => (
                      <tr
                        key={cert._id}
                        className="hover:bg-[#F4F7FB]/60 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-6 py-4 font-mono text-xs font-bold text-[#082B59] dark:text-[#08B7B0]">
                          {cert.certificateId}
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {cert.studentName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {cert.courseName} •{" "}
                            <span
                              className={
                                cert.status === "Revoked" ? "text-rose-500 font-semibold" : "text-emerald-600 font-semibold"
                              }
                            >
                              {cert.status || "Valid"}
                            </span>
                          </p>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCandidate(null);
                                setSelectedCertificate(cert);
                              }}
                              className="p-2 rounded-lg bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#08B7B0] hover:text-[#08B7B0]"
                              title="Preview certificate"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRevokeTarget(cert)}
                              className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white"
                              title="Revoke certificate"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Configuration & Preview Sidebar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6 sticky top-24">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h3 className="text-base font-bold text-[#082B59] dark:text-white">
              Issue & Preview Certificate
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select an eligible candidate or pick a student and course manually
            </p>
          </div>

          <div className="space-y-4">
            {!selectedCandidate && !selectedCertificate && (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Select Student
                  </label>
                  <select
                    value={selectedManualStudentId}
                    onChange={(e) => {
                      const studentId = e.target.value;
                      setSelectedManualStudentId(studentId);
                      const user = users.find((u) => String(u._id) === String(studentId));
                      if (user) {
                        updateCertificateForm("studentName", user.name);
                        updateCertificateForm("studentEmail", user.email || "");
                      }
                    }}
                    className="w-full px-3.5 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    <option value="">Choose a student...</option>
                    {users.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Select Course
                  </label>
                  <select
                    value={selectedManualCourseId}
                    onChange={(e) => {
                      const courseId = e.target.value;
                      setSelectedManualCourseId(courseId);
                      const course = courses.find((c) => String(c._id) === String(courseId));
                      if (course) updateCertificateForm("courseName", course.title);
                    }}
                    className="w-full px-3.5 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    <option value="">Choose a course...</option>
                    {courses.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Recipient Name
              </label>
              <input
                value={certificateForm.studentName}
                onChange={(e) => updateCertificateForm("studentName", e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Course Title
              </label>
              <input
                value={certificateForm.courseName}
                onChange={(e) => updateCertificateForm("courseName", e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Issue Date
              </label>
              <input
                type="date"
                value={certificateForm.issuedDate}
                onChange={(e) => updateCertificateForm("issuedDate", e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Include QR Verification
              </span>
              <button
                type="button"
                onClick={() => setQrEnabled(!qrEnabled)}
                className={`w-11 h-6 rounded-full transition-colors relative ${
                  qrEnabled ? "bg-[#08B7B0]" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                    qrEnabled ? "right-1" : "left-1"
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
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
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#082B59] hover:bg-[#0E3D7A] text-white text-sm font-bold transition-colors disabled:opacity-40"
            >
              <CheckCircle2 className="w-4 h-4" />
              Issue Certificate
            </button>
          </div>

          {/* Live Preview */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Certificate Preview
              </h4>
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#08B7B0] hover:underline disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {downloading ? "Generating..." : "Download PDF"}
              </button>
            </div>
            <div
              className="relative w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-[#F4F7FB] flex items-start justify-center"
              style={{ minHeight: "320px" }}
            >
              <div
                ref={certificateRef}
                style={{
                  transform: "scale(0.32)",
                  transformOrigin: "top center",
                  width: "1100px",
                  marginTop: "16px",
                }}
              >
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
          </div>
        </div>
      </div>

      {/* Revoke Confirmation Modal */}
      {revokeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Revoke Certificate?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Are you sure you want to revoke certificate{" "}
              <span className="font-mono font-bold">{revokeTarget.certificateId}</span> for{" "}
              <span className="font-bold">{revokeTarget.studentName}</span>?
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                disabled={revoking}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRevokeCertificate}
                disabled={revoking}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {revoking ? "Revoking..." : "Revoke Certificate"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
