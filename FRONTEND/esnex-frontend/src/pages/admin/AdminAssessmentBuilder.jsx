import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import API from "../../api/axios";

const AdminAssessmentBuilder = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isNew = !id;

  // Assessment form state
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    type: "global",
    courseId: "",
    subject: "",
    duration: "60",
    totalMarks: "100",
    passingScore: "50",
    isEligibilityExam: false,
    price: "10",
    subscription: "monthly",
    isFree: false,
    visibility: true,
    status: "draft",
  });

  const [parts, setParts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Modal states
  const [addPartModalOpen, setAddPartModalOpen] = useState(false);
  const [editingPartIndex, setEditingPartIndex] = useState(null);
  const [partFormData, setPartFormData] = useState({
    partName: "",
    partType: "Objective",
    duration: "60",
    totalQuestions: "0",
  });

  const [sectionsModalOpen, setSectionsModalOpen] = useState(false);
  const [currentPartIndex, setCurrentPartIndex] = useState(null);
  const [sections, setSections] = useState([]);
  const [editingSectionIndex, setEditingSectionIndex] = useState(null);
  const [sectionFormData, setSectionFormData] = useState({
    name: "",
    questionCount: "0",
    instructions: "",
  });

  async function loadAssessment() {
    setLoading(true);
    try {
      const res = await API.get(`/assessments/${id}`);
      const assessment = res.data.assessment;
      setFormData({
        name: assessment.name || "",
        description: assessment.description || "",
        type: assessment.type || "global",
        courseId: assessment.courseId || "",
        subject: assessment.subject || "",
        duration: assessment.duration?.toString() || "60",
        totalMarks: assessment.totalMarks?.toString() || "100",
        passingScore: (assessment.passmark || assessment.passingScore)?.toString() || "50",
        isEligibilityExam: assessment.isEligibilityExam || false,
        price: assessment.type === "global" ? "10" : assessment.price?.toString() || "0",
        subscription: assessment.subscription || "monthly",
        isFree: assessment.type === "global" ? false : assessment.price === 0 || assessment.isFree === true,
        visibility: assessment.visibility !== false,
        status: assessment.status || "draft",
      });
      setParts(assessment.parts || []);
    } catch (err) {
      console.error(err);
      setError("Failed to load assessment terminal.");
    } finally {
      setLoading(false);
    }
  }

  // Load assessment if editing
  useEffect(() => {
    if (!isNew) {
      loadAssessment();
    }
  }, [id]);

  const handleAssessmentChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  // Part Management
  const openAddPartModal = () => {
    setEditingPartIndex(null);
    setPartFormData({ partName: "", partType: "Objective", duration: "60", totalQuestions: "0" });
    setAddPartModalOpen(true);
  };

  const openEditPartModal = (index) => {
    setEditingPartIndex(index);
    const part = parts[index];
    setPartFormData({
      partName: part.partName || "",
      partType: part.partType || "Objective",
      duration: part.duration?.toString() || "60",
      totalQuestions: part.totalQuestions?.toString() || "0",
    });
    setAddPartModalOpen(true);
  };

  const savePart = () => {
    if (!partFormData.partName.trim()) {
      setError("Part identity name required.");
      return;
    }

    const newPart = {
      partName: partFormData.partName,
      partType: partFormData.partType,
      duration: parseInt(partFormData.duration) || 0,
      totalQuestions: parseInt(partFormData.totalQuestions) || 0,
      sections: editingPartIndex !== null ? parts[editingPartIndex].sections || [] : [],
    };

    if (editingPartIndex !== null) {
      const updated = [...parts];
      updated[editingPartIndex] = newPart;
      setParts(updated);
    } else {
      setParts([...parts, newPart]);
    }

    setAddPartModalOpen(false);
    setError("");
  };

  const deletePart = (index) => {
    if (window.confirm("Purge this part node?")) {
      setParts(parts.filter((_, i) => i !== index));
    }
  };

  // Section Management
  const openSectionsModal = (partIndex) => {
    setCurrentPartIndex(partIndex);
    const partSections = parts[partIndex]?.sections || [];
    setSections(
      partSections.map((section) => ({
        ...section,
        questionCount: Number(section.questionCount || 0),
      }))
    );
    setEditingSectionIndex(null);
    setSectionFormData({ name: "", questionCount: "0", instructions: "" });
    setSectionsModalOpen(true);
  };

  const addSection = () => {
    if (!sectionFormData.name.trim()) {
      setError("Section identity name required.");
      return;
    }

    const newSection = {
      name: sectionFormData.name.trim(),
      questionCount: Number(sectionFormData.questionCount) || 0,
      instructions: sectionFormData.instructions.trim(),
    };

    setSections([...sections, newSection]);
    setSectionFormData({ name: "", questionCount: "0", instructions: "" });
    setError("");
  };

  const updateSection = (index) => {
    if (!sectionFormData.name.trim()) {
      setError("Section identity name required.");
      return;
    }

    const updated = [...sections];
    updated[index] = {
      name: sectionFormData.name.trim(),
      questionCount: Number(sectionFormData.questionCount) || 0,
      instructions: sectionFormData.instructions.trim(),
    };
    setSections(updated);
    setEditingSectionIndex(null);
    setSectionFormData({ name: "", questionCount: "0", instructions: "" });
    setError("");
  };

  const editSection = (index) => {
    const section = sections[index];
    setSectionFormData({
      name: section.name || "",
      questionCount: String(section.questionCount || "0"),
      instructions: section.instructions || "",
    });
    setEditingSectionIndex(index);
  };

  const deleteSection = (index) => {
    setSections(sections.filter((_, i) => i !== index));
  };

  const saveSections = () => {
    if (currentPartIndex === null) return;

    const totalSectionQuestions = sections.reduce(
      (sum, s) => sum + Number(s.questionCount || 0),
      0
    );
    const partTotalQuestions = Number(parts[currentPartIndex].totalQuestions || 0);

    if (totalSectionQuestions !== partTotalQuestions) {
      setError(`Vector Mismatch: Sections total (${totalSectionQuestions}) must align with part total (${partTotalQuestions})`);
      return;
    }

    const updated = [...parts];
    updated[currentPartIndex] = {
      ...updated[currentPartIndex],
      sections: sections.map((section) => ({
        ...section,
        questionCount: Number(section.questionCount || 0),
      })),
    };
    setParts(updated);
    setSectionsModalOpen(false);
    setCurrentPartIndex(null);
    setSections([]);
    setError("");
    setSuccess("Sections synchronized successfully.");
  };

  const handleSaveAssessment = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      if (!formData.name.trim()) throw new Error("Assessment identity required.");
      if (parts.length === 0) throw new Error("Initialize at least one part node.");

      const payload = {
        ...formData,
        duration: parseInt(formData.duration) || 60,
        totalMarks: parseInt(formData.totalMarks) || 100,
        passmark: parseInt(formData.passingScore) || 50,
        parts,
      };

      if (isNew) {
        const res = await API.post("/assessments", payload);
        setSuccess("Assessment node initialized.");
        navigate(`/admin/assessments/edit/${res.data.assessment._id}`);
      } else {
        await API.put(`/assessments/${id}`, payload);
        setSuccess("Assessment parameters synchronized.");
      }
    } catch (err) {
      setError(err.message || err.response?.data?.message || "Protocol execution failed.");
    } finally {
      setLoading(false);
    }
  };

  const currentPart = currentPartIndex !== null && parts[currentPartIndex] ? parts[currentPartIndex] : null;
  const currentSectionTotal = sections.reduce((sum, s) => sum + Number(s.questionCount || 0), 0);
  const isSectionTotalMismatch = currentPart && currentSectionTotal !== Number(currentPart.totalQuestions || 0);

  return (
    <div className="space-y-8 pb-20 max-w-6xl mx-auto">
      {/* Header */}
      <div className="card p-8 bg-foundation/40 border-primary/20">
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
               <h2 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">{isNew ? 'Construct Protocol' : 'Modify Assessment Node'}</h2>
               <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2 italic">Institutional Evaluation Framework Designer</p>
            </div>
            <div className="flex items-center gap-3">
              {!isNew && id && (
                <button
                  type="button"
                  onClick={() => navigate(`/assessment/${id}`)}
                  className="btn-primary py-3 px-6 text-[9px] font-black uppercase tracking-widest bg-indigo-600 hover:bg-indigo-700 text-white shadow-none"
                >
                  👁️ Preview Assessment
                </button>
              )}
              <button onClick={() => navigate("/admin/assessments")} className="btn-primary py-3 px-8 text-[9px] font-black uppercase tracking-widest bg-surface border border-border text-text-primary hover:border-primary/50 shadow-none">Exit Terminal</button>
            </div>
         </div>
      </div>

      {/* Messages */}
      {(error || success) && (
        <div className={`p-6 rounded-2xl border animate-in slide-in-from-top-2 ${error ? 'bg-error/5 border-error/20 text-error' : 'bg-success/5 border-success/20 text-success'}`}>
           <p className="text-[10px] font-black uppercase tracking-widest flex items-center gap-3 italic">
              <span>{error ? '⚠️' : '✅'}</span>
              {error || success}
           </p>
        </div>
      )}

      {/* Main Form Grid */}
      <div className="grid lg:grid-cols-[1fr_400px] gap-8 items-start">
         <div className="space-y-8">
            {/* Base Settings */}
            <form onSubmit={handleSaveAssessment} className="card p-10 space-y-8">
               <div className="flex items-center justify-between border-b border-border pb-6">
                  <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic ml-1">Identity Parameters</h3>
                  <div className="flex gap-2">
                     <span className={`w-2 h-2 rounded-full ${formData.status === 'published' ? 'bg-success animate-pulse' : 'bg-warning'}`}></span>
                     <span className="text-[8px] font-black uppercase tracking-widest text-text-muted">{formData.status}</span>
                  </div>
               </div>

               <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Protocol Name</label>
                     <input value={formData.name} onChange={(e) => handleAssessmentChange("name", e.target.value)} placeholder="e.g. CORE-SYSTEM-X" className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-black uppercase tracking-widest focus:border-primary outline-none transition-all italic" required />
                  </div>
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Knowledge Domain (Subject)</label>
                     <input value={formData.subject} onChange={(e) => handleAssessmentChange("subject", e.target.value)} placeholder="e.g. LOGISTICS" className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-black uppercase tracking-widest focus:border-primary outline-none transition-all italic" required />
                  </div>
               </div>

               <div className="space-y-2">
                  <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Protocol Brief (Description)</label>
                  <textarea value={formData.description} onChange={(e) => handleAssessmentChange("description", e.target.value)} rows={3} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-bold text-text-primary leading-relaxed outline-none focus:border-primary" />
               </div>

               <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Uplink Duration (Min)</label>
                     <input type="number" value={formData.duration} onChange={(e) => handleAssessmentChange("duration", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-black uppercase outline-none focus:border-primary" />
                  </div>
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Total Marks</label>
                     <input type="number" value={formData.totalMarks} onChange={(e) => handleAssessmentChange("totalMarks", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-black uppercase outline-none focus:border-primary" />
                  </div>
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Pass Threshold</label>
                     <input type="number" value={formData.passingScore} onChange={(e) => handleAssessmentChange("passingScore", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-black uppercase outline-none focus:border-primary" />
                  </div>
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Sector Visibility</label>
                     <select value={formData.status} onChange={(e) => handleAssessmentChange("status", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest outline-none focus:border-primary italic">
                        <option value="draft">Internal Draft</option>
                        <option value="published">Global Published</option>
                        <option value="archived">System Archive</option>
                     </select>
                  </div>
               </div>

               <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-t border-border pt-8">
                  <div className="space-y-4">
                     <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] italic ml-1">Access Protocol</label>
                     {formData.type === "global" ? (
                       <div className="p-6 rounded-2xl border-2 border-primary bg-primary/5">
                         <span className="text-[10px] font-black uppercase tracking-widest text-text-primary">Fixed Global Access Fee</span>
                         <p className="text-sm font-bold text-primary mt-2">D10 / 30 days</p>
                         <p className="text-[8px] text-text-muted uppercase italic mt-1">Global assessment pricing is fixed by the platform.</p>
                       </div>
                     ) : (
                       <div className="grid grid-cols-2 gap-4">
                          <button
                            type="button"
                            onClick={() => {
                              handleAssessmentChange("isFree", true);
                              handleAssessmentChange("price", "0");
                            }}
                            className={`p-6 rounded-2xl border-2 transition-all text-left ${formData.isFree ? 'border-success bg-success/5 shadow-lg shadow-success/10' : 'border-border bg-foundation/50 opacity-60 hover:opacity-100'}`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black uppercase tracking-widest text-text-primary">Free Access</span>
                              {formData.isFree && <div className="w-2 h-2 rounded-full bg-success animate-pulse"></div>}
                            </div>
                            <p className="text-[8px] text-text-muted uppercase italic mt-1">Open Terminal</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAssessmentChange("isFree", false)}
                            className={`p-6 rounded-2xl border-2 transition-all text-left ${!formData.isFree ? 'border-primary bg-primary/5 shadow-lg shadow-primary/10' : 'border-border bg-foundation/50 opacity-60 hover:opacity-100'}`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black uppercase tracking-widest text-text-primary">Paid Enrollment</span>
                              {!formData.isFree && <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>}
                            </div>
                            <p className="text-[8px] text-text-muted uppercase italic mt-1">Gated Access</p>
                          </button>
                       </div>
                     )}
                  </div>

                  {formData.type === "global" ? (
                    <div className="space-y-2">
                      <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Assessment Access</label>
                      <div className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-black uppercase">D10 for 30 days</div>
                    </div>
                  ) : !formData.isFree && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
                       <div className="grid grid-cols-2 gap-6">
                          <div className="space-y-2">
                             <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Valuation (D)</label>
                             <input type="number" value={formData.price} onChange={(e) => handleAssessmentChange("price", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-black uppercase outline-none focus:border-primary" />
                          </div>
                          <div className="space-y-2">
                             <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Billing Cycle</label>
                             <select value={formData.subscription} onChange={(e) => handleAssessmentChange("subscription", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest outline-none focus:border-primary italic">
                                <option value="monthly">Monthly Access</option>
                                <option value="quarterly">Quarterly Access</option>
                                <option value="yearly">Yearly Access</option>
                                <option value="lifetime">Lifetime Access</option>
                             </select>
                          </div>
                       </div>
                    </div>
                  )}

                  {formData.type !== "global" && formData.isFree && (
                    <div className="flex items-center justify-center p-8 bg-success/5 border-2 border-dashed border-success/20 rounded-3xl animate-in fade-in zoom-in-95">
                       <div className="text-center space-y-2">
                          <div className="text-2xl">🌍</div>
                          <p className="text-[9px] font-black text-success uppercase tracking-[0.2em] italic">Unrestricted Global Access Enabled</p>
                          <p className="text-[8px] text-text-muted uppercase font-medium">No financial transaction required for student uplink.</p>
                       </div>
                    </div>
                  )}
               </div>

               <div className="pt-6 border-t border-border flex justify-between items-center">
                  <label className="flex items-center gap-3 cursor-pointer group">
                     <input type="checkbox" checked={formData.visibility} onChange={(e) => handleAssessmentChange("visibility", e.target.checked)} className="w-5 h-5 rounded-lg bg-foundation border-border text-primary" />
                     <span className="text-[10px] font-black uppercase tracking-widest text-text-muted group-hover:text-primary transition-colors italic">Broadcast to Global Grid</span>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer group ml-6">
                     <input type="checkbox" checked={formData.isEligibilityExam} onChange={(e) => handleAssessmentChange("isEligibilityExam", e.target.checked)} className="w-5 h-5 rounded-lg bg-foundation border-border text-primary" />
                     <span className="text-[10px] font-black uppercase tracking-widest text-text-muted group-hover:text-primary transition-colors italic">Eligibility Protocol</span>
                  </label>
                  <button type="submit" disabled={loading} className="btn-primary py-4 px-12 text-[11px] font-black uppercase tracking-[0.2em] shadow-xl shadow-primary/30 italic">
                     {loading ? 'Executing...' : (isNew ? 'Initialize Protocol' : 'Synchronize Node')}
                  </button>
               </div>
            </form>

            {/* Parts Grid */}
            <div className="space-y-6">
               <div className="flex items-center justify-between px-2">
                  <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-text-muted italic">Module Parts ({parts.length})</h3>
                  <button onClick={openAddPartModal} className="text-[9px] font-black uppercase tracking-widest text-primary hover:text-text-primary transition-colors flex items-center gap-2">
                     <span className="text-xl">+</span> Inject New Part Node
                  </button>
               </div>

               <div className="grid gap-4">
                  {parts.length === 0 ? (
                    <div className="p-16 border-2 border-dashed border-border rounded-3xl text-center space-y-4">
                       <div className="text-3xl opacity-20">🧊</div>
                       <p className="text-[10px] font-black uppercase tracking-widest text-text-muted italic tracking-widest">Grid currently empty. Initialize a part node to begin.</p>
                    </div>
                  ) : (
                    parts.map((part, idx) => {
                      const sectionTotal = (part.sections || []).reduce((sum, s) => sum + (Number(s.questionCount) || 0), 0);
                      const isValid = sectionTotal === Number(part.totalQuestions || 0);

                      return (
                        <div key={idx} className={`card p-8 group transition-all hover:translate-x-2 border-l-4 ${isValid ? 'border-l-success border-success/10' : 'border-l-error border-error/10'}`}>
                           <div className="flex items-start justify-between">
                              <div className="space-y-3">
                                 <div className="flex items-center gap-4">
                                    <h4 className="text-sm font-black italic uppercase text-text-primary tracking-tightest group-hover:text-primary transition-colors">{part.partName}</h4>
                                    <span className="px-3 py-0.5 rounded bg-foundation border border-border text-[8px] font-black uppercase tracking-widest text-text-muted">{part.partType}</span>
                                 </div>
                                 <div className="grid grid-cols-3 gap-6 text-[9px] font-black uppercase tracking-widest text-text-muted italic">
                                    <div>Duration: <span className="text-text-primary">{part.duration}m</span></div>
                                    <div>Questions: <span className="text-text-primary">{part.totalQuestions}</span></div>
                                    <div>Sections: <span className="text-text-primary">{(part.sections || []).length}</span></div>
                                 </div>
                              </div>
                              <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                 <button onClick={() => openEditPartModal(idx)} className="p-2 bg-foundation border border-border rounded-lg text-text-primary hover:border-primary hover:text-primary transition-all">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
                                 </button>
                                 <button onClick={() => openSectionsModal(idx)} className="p-2 bg-foundation border border-border rounded-lg text-text-primary hover:border-primary hover:text-primary transition-all font-black text-[9px] px-3">SECTIONS</button>
                                 <button onClick={() => deletePart(idx)} className="p-2 bg-foundation border border-border rounded-lg text-text-muted hover:border-error hover:text-error transition-all">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                 </button>
                              </div>
                           </div>
                           <div className="mt-6 pt-4 border-t border-border/40">
                              <div className="flex items-center gap-3">
                                 <div className="flex-1 h-1 bg-border/20 rounded-full overflow-hidden">
                                    <div className={`h-full ${isValid ? 'bg-success' : 'bg-error'}`} style={{ width: `${Math.min(100, (sectionTotal / (Number(part.totalQuestions) || 1)) * 100)}%` }}></div>
                                 </div>
                                 <span className={`text-[8px] font-black uppercase tracking-widest ${isValid ? 'text-success' : 'text-error'}`}>
                                    {sectionTotal} / {part.totalQuestions} Assigned
                                 </span>
                              </div>
                           </div>
                        </div>
                      );
                    })
                  )}
               </div>
            </div>
         </div>

         {/* Right Sidebar - Logic Brief */}
         <div className="space-y-8 sticky top-8">
            <div className="card p-8 space-y-6 bg-surface/30">
               <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4">Architectural Guidelines</h3>
               <div className="space-y-4">
                  {[
                    { title: 'Part Nodes', desc: 'Define high-level assessment segments (e.g. Written, Oral).' },
                    { title: 'Section Vectors', desc: 'Subdivide parts into specific instruction blocks.' },
                    { title: 'Question Weight', desc: 'Total questions across sections must align with part parameters.' }
                  ].map((item, i) => (
                    <div key={i} className="space-y-1">
                       <div className="text-[10px] font-black uppercase tracking-widest text-text-primary italic">{item.title}</div>
                       <p className="text-[9px] font-medium text-text-muted leading-relaxed italic">{item.desc}</p>
                    </div>
                  ))}
               </div>
            </div>
         </div>
      </div>

      {/* Part Modal */}
      {addPartModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-foundation/80 backdrop-blur-xl animate-in fade-in">
           <div className="card w-full max-w-lg p-10 space-y-8 shadow-2xl relative border-primary/20">
              <div className="border-b border-border pb-6">
                 <h3 className="text-sm font-black italic uppercase text-text-primary tracking-widest">{editingPartIndex !== null ? 'Modify Part Node' : 'Initialize Part Node'}</h3>
              </div>

              <div className="space-y-6">
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Part Identity</label>
                    <input value={partFormData.partName} onChange={(e) => setPartFormData({ ...partFormData, partName: e.target.value })} placeholder="e.g. PART A" className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-black uppercase tracking-widest outline-none italic" />
                 </div>

                 <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Delivery Protocol</label>
                       <select value={partFormData.partType} onChange={(e) => setPartFormData({ ...partFormData, partType: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest outline-none italic">
                          <option value="Objective">Objective</option>
                          <option value="Theory">Theory</option>
                          <option value="Oral">Oral</option>
                       </select>
                    </div>
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Duration (Min)</label>
                       <input type="number" value={partFormData.duration} onChange={(e) => setPartFormData({ ...partFormData, duration: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-black uppercase outline-none" />
                    </div>
                 </div>

                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Total Question Target</label>
                    <input type="number" value={partFormData.totalQuestions} onChange={(e) => setPartFormData({ ...partFormData, totalQuestions: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-black uppercase outline-none" />
                 </div>
              </div>

              <div className="flex gap-4 pt-6 border-t border-border">
                 <button onClick={() => setAddPartModalOpen(false)} className="flex-1 py-4 bg-surface border border-border rounded-xl text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-primary transition-all italic">Cancel Node</button>
                 <button onClick={savePart} className="flex-1 btn-primary py-4 text-[10px] font-black uppercase tracking-widest italic shadow-xl shadow-primary/20">Authorize Part</button>
              </div>
           </div>
        </div>
      )}

      {/* Sections Modal */}
      {sectionsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-foundation/80 backdrop-blur-xl animate-in fade-in">
           <div className="card w-full max-w-2xl max-h-[85vh] p-10 space-y-10 flex flex-col relative border-primary/20">
              <div className="border-b border-border pb-6 flex items-center justify-between">
                 <h3 className="text-sm font-black italic uppercase text-text-primary tracking-widest">Section Orchestration</h3>
                 <div className="px-4 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-[10px] font-black text-primary uppercase italic tracking-widest">Target: {parts[currentPartIndex].totalQuestions} Questions</div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-8 pr-4 custom-scrollbar">
                 {/* Existing Sections */}
                 <div className="space-y-3">
                    {sections.map((section, idx) => (
                      <div key={idx} className="p-6 bg-foundation border border-border rounded-2xl group relative hover:border-primary/40 transition-all">
                         {editingSectionIndex === idx ? (
                           <div className="space-y-4">
                              <div className="grid grid-cols-[1fr_100px] gap-4">
                                 <input value={sectionFormData.name} onChange={(e) => setSectionFormData({ ...sectionFormData, name: e.target.value })} className="px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-black uppercase" />
                                 <input type="number" value={sectionFormData.questionCount} onChange={(e) => setSectionFormData({ ...sectionFormData, questionCount: e.target.value })} className="px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-black uppercase text-center" />
                              </div>
                              <textarea value={sectionFormData.instructions} onChange={(e) => setSectionFormData({ ...sectionFormData, instructions: e.target.value })} className="w-full px-4 py-3 bg-surface border border-border rounded-lg text-[10px] font-medium" />
                              <div className="flex gap-2">
                                 <button onClick={() => updateSection(idx)} className="px-4 py-1.5 bg-primary text-white rounded text-[8px] font-black uppercase tracking-widest shadow-lg shadow-primary/20">Update</button>
                                 <button onClick={() => setEditingSectionIndex(null)} className="px-4 py-1.5 bg-surface border border-border text-text-muted rounded text-[8px] font-black uppercase tracking-widest">Cancel</button>
                              </div>
                           </div>
                         ) : (
                           <div className="flex items-start justify-between">
                              <div className="space-y-1">
                                 <div className="text-[11px] font-black uppercase text-text-primary italic tracking-tightest group-hover:text-primary transition-colors">{section.name}</div>
                                 <div className="text-[9px] font-black text-text-muted uppercase tracking-widest italic">{section.questionCount} Question Grid</div>
                                 {section.instructions && <p className="text-[8px] font-medium text-text-muted mt-2 line-clamp-1 italic">{section.instructions}</p>}
                              </div>
                              <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                 <button onClick={() => editSection(idx)} className="p-2 text-text-primary hover:text-primary transition-colors"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" /></svg></button>
                                 <button onClick={() => deleteSection(idx)} className="p-2 text-text-muted hover:text-error transition-colors"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg></button>
                              </div>
                           </div>
                         )}
                      </div>
                    ))}
                 </div>

                 {/* Add Section Form */}
                 {editingSectionIndex === null && (
                   <div className="p-8 border-2 border-dashed border-border rounded-3xl space-y-6">
                      <h4 className="text-[9px] font-black uppercase tracking-[0.4em] text-text-muted italic ml-1">+ Define New Section Vector</h4>
                      <div className="grid md:grid-cols-[1fr_120px] gap-4">
                         <input value={sectionFormData.name} onChange={(e) => setSectionFormData({ ...sectionFormData, name: e.target.value })} placeholder="Section Name..." className="px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest outline-none" />
                         <input type="number" value={sectionFormData.questionCount} onChange={(e) => setSectionFormData({ ...sectionFormData, questionCount: e.target.value })} placeholder="Qty" className="px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase outline-none text-center" />
                      </div>
                      <textarea value={sectionFormData.instructions} onChange={(e) => setSectionFormData({ ...sectionFormData, instructions: e.target.value })} placeholder="Procedural Instructions..." className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-medium outline-none" />
                      <button onClick={addSection} className="btn-primary py-3 px-8 text-[9px] font-black uppercase tracking-widest italic shadow-lg shadow-primary/20">Inject Vector</button>
                   </div>
                 )}
              </div>

              <div className="pt-8 border-t border-border flex items-center justify-between">
                 <div className="space-y-1">
                    <div className="text-[10px] font-black uppercase tracking-widest italic text-text-primary">Current Distribution: {currentSectionTotal} / {parts[currentPartIndex].totalQuestions}</div>
                    {isSectionTotalMismatch && <div className="text-[8px] font-black uppercase tracking-widest text-error italic animate-pulse">Critical: Target Mismatch. Cannot Synchronize.</div>}
                 </div>
                 <div className="flex gap-4">
                    <button onClick={() => setSectionsModalOpen(false)} className="px-8 py-4 bg-surface border border-border rounded-xl text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-primary transition-all italic">Abort</button>
                    <button onClick={saveSections} disabled={isSectionTotalMismatch} className="btn-primary py-4 px-10 text-[10px] font-black uppercase tracking-widest shadow-xl shadow-primary/20 italic disabled:opacity-30">Synchronize Vectors</button>
                 </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

export default AdminAssessmentBuilder;
