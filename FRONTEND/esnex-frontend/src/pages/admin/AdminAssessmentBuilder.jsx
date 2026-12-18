import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Eye,
  Plus,
  Edit2,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Layers,
  FileText,
  X,
} from "lucide-react";
import API from "../../api/axios";

const AdminAssessmentBuilder = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isNew = !id;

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

  // Part modal state
  const [addPartModalOpen, setAddPartModalOpen] = useState(false);
  const [editingPartIndex, setEditingPartIndex] = useState(null);
  const [partFormData, setPartFormData] = useState({
    partName: "",
    partType: "Objective",
    duration: "60",
    totalQuestions: "0",
    totalMarks: "50",
    instructions: "",
  });
  const [deletePartIndex, setDeletePartIndex] = useState(null);

  // Section modal state
  const [sectionsModalOpen, setSectionsModalOpen] = useState(false);
  const [currentPartIndex, setCurrentPartIndex] = useState(null);
  const [sections, setSections] = useState([]);
  const [editingSectionIndex, setEditingSectionIndex] = useState(null);
  const [sectionFormData, setSectionFormData] = useState({
    name: "",
    questionCount: "0",
    instructions: "",
  });

  // Questions modal state
  const [questionsModalOpen, setQuestionsModalOpen] = useState(false);
  const [questionsPartIndex, setQuestionsPartIndex] = useState(null);
  const [partQuestions, setPartQuestions] = useState([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [questionForm, setQuestionForm] = useState({
    type: "theory",
    sectionName: "Section 1",
    totalMarks: "10",
    text: "",
    answerPlaceholder: "",
    sampleAnswer: "",
    markingCriteria: "",
    apparatus: "",
    procedureText: "",
    optionA: "",
    optionB: "",
    optionC: "",
    optionD: "",
    correctAnswer: "A",
    explanation: "",
  });

  async function loadAssessment() {
    setLoading(true);
    try {
      const res = await API.get(`/assessments/${id}`);
      const assessment = res.data.assessment;
      const resolvedPrice =
        assessment.isFree === true
          ? 0
          : assessment.price !== undefined && assessment.price !== null
          ? Number(assessment.price)
          : assessment.type === "global"
          ? 10
          : 0;
      const resolvedIsFree = assessment.isFree === true || resolvedPrice === 0;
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
        price: String(Number.isFinite(resolvedPrice) ? resolvedPrice : 10),
        subscription: assessment.subscription || "monthly",
        isFree: resolvedIsFree,
        visibility: assessment.visibility !== false,
        status: assessment.status || "draft",
      });
      setParts(assessment.parts || []);
    } catch (err) {
      console.error(err);
      setError("Failed to load assessment.");
      toast.error("Failed to load assessment");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isNew) {
      loadAssessment();
    }
  }, [id]);

  const handleAssessmentChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const openAddPartModal = () => {
    setEditingPartIndex(null);
    setPartFormData({
      partName: "",
      partType: "Objective",
      duration: "60",
      totalQuestions: "0",
      totalMarks: "50",
      instructions: "",
    });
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
      totalMarks: part.totalMarks !== undefined && part.totalMarks !== null ? String(part.totalMarks) : "",
      instructions: part.instructions || "",
    });
    setAddPartModalOpen(true);
  };

  const savePart = () => {
    if (!partFormData.partName.trim()) {
      setError("Part name is required.");
      return;
    }

    const parsedMarks = Number(partFormData.totalMarks);
    const existingPart = editingPartIndex !== null ? parts[editingPartIndex] : {};
    const newPart = {
      ...existingPart,
      partName: partFormData.partName.trim(),
      partType: partFormData.partType,
      duration: parseInt(partFormData.duration, 10) || 0,
      totalQuestions: parseInt(partFormData.totalQuestions, 10) || 0,
      ...(Number.isFinite(parsedMarks) && parsedMarks >= 0 && partFormData.totalMarks !== ""
        ? { totalMarks: parsedMarks }
        : {}),
      instructions: partFormData.instructions || "",
      sections: editingPartIndex !== null ? existingPart.sections || [] : [],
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

  const confirmDeletePart = () => {
    if (deletePartIndex === null) return;
    setParts(parts.filter((_, i) => i !== deletePartIndex));
    setDeletePartIndex(null);
    toast.success("Part removed");
  };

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
      setError("Section name is required.");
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
      setError("Section name is required.");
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
      setError(
        `Section question count (${totalSectionQuestions}) must match part total (${partTotalQuestions}).`
      );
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
    setSuccess("Sections updated.");
    toast.success("Part sections updated");
  };

  const getDefaultQuestionTypeForPart = (part) => {
    const pt = String(part?.partType || "").trim().toLowerCase();
    if (pt === "practical") return "practical";
    if (pt === "theory") return "theory";
    if (pt === "oral") return "oral";
    return "mcq";
  };

  const resetQuestionForm = (part) => {
    const defaultType = getDefaultQuestionTypeForPart(part);
    const defaultSection = part?.sections?.[0]?.name || "Section 1";
    const subjectLower = String(formData.subject || "").trim().toLowerCase();
    const defaultPlaceholder =
      defaultType === "practical"
        ? "Record your observations, readings/table, calculations, graph slope, and precautions here..."
        : defaultType === "theory" && subjectLower.includes("physics")
        ? "Write formulas, step-by-step substitutions, final calculation, and SI units..."
        : defaultType === "theory"
        ? "Write your answer clearly — include key points, definitions, and workings..."
        : "";
    setEditingQuestionId(null);
    setQuestionForm({
      type: defaultType,
      sectionName: defaultSection,
      totalMarks: defaultType === "mcq" ? "1" : "10",
      text: "",
      answerPlaceholder: defaultPlaceholder,
      sampleAnswer: "",
      markingCriteria: "",
      apparatus: "",
      procedureText: "",
      optionA: "",
      optionB: "",
      optionC: "",
      optionD: "",
      correctAnswer: "A",
      explanation: "",
    });
  };

  const openQuestionsModal = async (partIndex) => {
    if (isNew || !id) {
      toast.error("Save the assessment first before adding or editing custom questions.");
      return;
    }
    const targetPart = parts[partIndex];
    if (!targetPart) return;
    setQuestionsPartIndex(partIndex);
    resetQuestionForm(targetPart);
    setQuestionsModalOpen(true);
    setQuestionsLoading(true);
    try {
      const res = await API.get("/assessments/questions", {
        params: { assessmentId: id, partName: targetPart.partName },
      });
      setPartQuestions(res.data?.questions || []);
    } catch (err) {
      console.error("Failed to fetch part questions", err);
      toast.error("Failed to load questions for this part");
      setPartQuestions([]);
    } finally {
      setQuestionsLoading(false);
    }
  };

  const startEditQuestion = (q) => {
    const opts = Array.isArray(q.options) ? q.options : [];
    setEditingQuestionId(q._id);
    setQuestionForm({
      type: q.type || getDefaultQuestionTypeForPart(parts[questionsPartIndex]),
      sectionName: q.sectionName || parts[questionsPartIndex]?.sections?.[0]?.name || "Section 1",
      totalMarks: String(q.totalMarks ?? q.marks ?? 10),
      text: q.text || q.prompt || q.question || "",
      answerPlaceholder: q.answerPlaceholder || "",
      sampleAnswer: q.sampleAnswer || q.modelAnswer || q.expectedAnswer || "",
      markingCriteria: q.markingCriteria || q.markingScheme || "",
      apparatus: q.apparatus || "",
      procedureText: Array.isArray(q.procedure) ? q.procedure.join("\n") : q.procedure || "",
      optionA: opts[0] || "",
      optionB: opts[1] || "",
      optionC: opts[2] || "",
      optionD: opts[3] || "",
      correctAnswer: q.correctAnswer || q.answer || "A",
      explanation: q.explanation || "",
    });
  };

  const handleSaveQuestion = async () => {
    const targetPart = parts[questionsPartIndex];
    if (!targetPart || !id) return;
    if (!questionForm.text.trim()) {
      toast.error("Question text is required.");
      return;
    }
    const qType = String(questionForm.type || "theory").trim().toLowerCase();
    const isChoiceType = qType === "mcq";
    const optionsList = [
      questionForm.optionA.trim(),
      questionForm.optionB.trim(),
      questionForm.optionC.trim(),
      questionForm.optionD.trim(),
    ].filter(Boolean);

    if (isChoiceType && optionsList.length < 2) {
      toast.error("Please enter at least 2 options for an Objective MCQ question.");
      return;
    }

    const parsedMarks = Number(questionForm.totalMarks);
    const marksValue = Number.isFinite(parsedMarks) && parsedMarks > 0 ? parsedMarks : 1;
    const procedureSteps = questionForm.procedureText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const payload = {
      assessmentId: id,
      partName: targetPart.partName,
      sectionName: questionForm.sectionName.trim() || "Section 1",
      subject: formData.subject || "General",
      type: qType,
      text: questionForm.text.trim(),
      prompt: questionForm.text.trim(),
      marks: marksValue,
      totalMarks: marksValue,
      ...(isChoiceType
        ? {
            options: optionsList,
            correctAnswer: questionForm.correctAnswer,
            explanation: questionForm.explanation.trim(),
          }
        : {
            answerPlaceholder: questionForm.answerPlaceholder.trim(),
            sampleAnswer: questionForm.sampleAnswer.trim(),
            modelAnswer: questionForm.sampleAnswer.trim(),
            markingCriteria: questionForm.markingCriteria.trim(),
            markingScheme: questionForm.markingCriteria.trim(),
            ...(qType === "practical"
              ? {
                  apparatus: questionForm.apparatus.trim(),
                  procedure: procedureSteps,
                }
              : {}),
          }),
    };

    setSavingQuestion(true);
    try {
      if (editingQuestionId) {
        const res = await API.put(`/assessments/questions/${editingQuestionId}`, payload);
        const updated = res.data?.question;
        setPartQuestions((prev) =>
          prev.map((item) => (item._id === editingQuestionId ? updated || item : item))
        );
        toast.success("Question updated");
      } else {
        const res = await API.post("/assessments/questions", payload);
        if (res.data?.question) {
          setPartQuestions((prev) => [...prev, res.data.question]);
        }
        toast.success("Question added");
      }
      resetQuestionForm(targetPart);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save question");
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleDeleteQuestion = async (questionId) => {
    try {
      await API.delete(`/assessments/questions/${questionId}`);
      setPartQuestions((prev) => prev.filter((q) => q._id !== questionId));
      if (editingQuestionId === questionId) {
        resetQuestionForm(parts[questionsPartIndex]);
      }
      toast.success("Question deleted");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete question");
    }
  };

  const handleSaveAssessment = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      if (!formData.name.trim()) throw new Error("Assessment name is required.");
      if (parts.length === 0) throw new Error("Add at least one assessment part.");

      const { courseId, ...restFormData } = formData;
      const parsedDuration = parseInt(formData.duration, 10);
      const parsedTotalMarks = parseInt(formData.totalMarks, 10);
      const parsedPassingScore = parseInt(formData.passingScore, 10);
      const parsedPrice = Number(formData.price);
      if (!formData.isFree && (!Number.isFinite(parsedPrice) || parsedPrice < 10)) {
        throw new Error(
          "Paid assessments must be priced at least D10 (Modem Pay minimum), or select Free Access."
        );
      }
      const payload = {
        ...restFormData,
        ...(formData.type === "course" && courseId ? { courseId } : {}),
        duration: Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : 60,
        totalMarks: Number.isFinite(parsedTotalMarks) && parsedTotalMarks > 0 ? parsedTotalMarks : 100,
        passingScore: Number.isFinite(parsedPassingScore) ? parsedPassingScore : 50,
        isFree: Boolean(formData.isFree),
        price: formData.isFree ? 0 : parsedPrice,
        parts,
      };

      if (isNew) {
        const res = await API.post("/assessments", payload);
        setSuccess("Assessment created.");
        toast.success("Assessment created");
        navigate(`/admin/assessments/edit/${res.data.assessment._id}`);
      } else {
        await API.put(`/assessments/${id}`, payload);
        setSuccess("Assessment changes saved.");
        toast.success("Assessment saved");
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        "Failed to save assessment.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const currentPart =
    currentPartIndex !== null && parts[currentPartIndex] ? parts[currentPartIndex] : null;
  const currentSectionTotal = sections.reduce((sum, s) => sum + Number(s.questionCount || 0), 0);
  const isSectionTotalMismatch =
    currentPart && currentSectionTotal !== Number(currentPart.totalQuestions || 0);

  return (
    <div className="space-y-8 pb-20 max-w-6xl mx-auto">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white tracking-tight">
              {isNew ? "Create Assessment" : "Edit Assessment"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Configure WASSCE exam details, passing marks, parts, and section structure.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {!isNew && id && (
              <button
                type="button"
                onClick={() => navigate(`/assessment/${id}`)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#08B7B0] text-white hover:bg-[#069E98] transition-colors"
              >
                <Eye className="w-4 h-4" />
                Preview
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate("/admin/assessments")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#082B59] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Assessments
            </button>
          </div>
        </div>
      </div>

      {/* Status Alert */}
      {(error || success) && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-3 text-sm font-semibold ${
            error
              ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300"
              : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {error ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{error || success}</span>
        </div>
      )}

      {/* Main Layout */}
      <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="space-y-6">
          <form
            onSubmit={handleSaveAssessment}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6 shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <h2 className="text-base font-bold text-[#082B59] dark:text-white">
                Assessment Details
              </h2>
              <span
                className={`px-2.5 py-1 rounded-md text-xs font-bold uppercase ${
                  formData.status === "published"
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : formData.status === "archived"
                    ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    : "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                }`}
              >
                {formData.status}
              </span>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Assessment Name
                </label>
                <input
                  value={formData.name}
                  onChange={(e) => handleAssessmentChange("name", e.target.value)}
                  placeholder="e.g. WASSCE English Language"
                  className="input-field"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Subject
                </label>
                <input
                  value={formData.subject}
                  onChange={(e) => handleAssessmentChange("subject", e.target.value)}
                  placeholder="e.g. English"
                  className="input-field"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => handleAssessmentChange("description", e.target.value)}
                rows={3}
                className="input-field"
              />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 tabular-nums">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Duration (min)
                </label>
                <input
                  type="number"
                  value={formData.duration}
                  onChange={(e) => handleAssessmentChange("duration", e.target.value)}
                  className="input-field"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Total Marks
                </label>
                <input
                  type="number"
                  value={formData.totalMarks}
                  onChange={(e) => handleAssessmentChange("totalMarks", e.target.value)}
                  className="input-field"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Pass Mark (%)
                </label>
                <input
                  type="number"
                  value={formData.passingScore}
                  onChange={(e) => handleAssessmentChange("passingScore", e.target.value)}
                  className="input-field"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Status
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => handleAssessmentChange("status", e.target.value)}
                  className="input-field"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            {/* Access & Pricing */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-100 dark:border-slate-800 pt-6">
              <div className="space-y-3">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  Access & Pricing
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      handleAssessmentChange("isFree", true);
                      handleAssessmentChange("price", "0");
                    }}
                    className={`p-4 rounded-xl border-2 transition-all text-left ${
                      formData.isFree
                        ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30"
                        : "border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100"
                    }`}
                  >
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      Free Access
                    </span>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">Open access</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleAssessmentChange("isFree", false);
                      if (!Number(formData.price) || Number(formData.price) < 10) {
                        handleAssessmentChange("price", "10");
                      }
                    }}
                    className={`p-4 rounded-xl border-2 transition-all text-left ${
                      !formData.isFree
                        ? "border-[#082B59] bg-[#F4F7FB] dark:bg-slate-800"
                        : "border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100"
                    }`}
                  >
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      Paid Access
                    </span>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">
                      Requires payment
                    </span>
                  </button>
                </div>
              </div>

              {!formData.isFree ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Price (D)
                      </label>
                      <input
                        type="number"
                        min="10"
                        step="1"
                        value={formData.price}
                        onChange={(e) => handleAssessmentChange("price", e.target.value)}
                        className="input-field"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Billing Period
                      </label>
                      <select
                        value={formData.subscription}
                        onChange={(e) => handleAssessmentChange("subscription", e.target.value)}
                        className="input-field"
                      >
                        <option value="monthly">Monthly Access</option>
                        <option value="quarterly">Quarterly Access</option>
                        <option value="yearly">Yearly Access</option>
                        <option value="lifetime">Lifetime Access</option>
                      </select>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Minimum D10 for paid checkout, or choose Free Access for D0.
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-center p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 rounded-xl">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 text-center">
                    Students can start this assessment without payment.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-between items-center gap-4">
              <div className="flex flex-wrap items-center gap-6">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.visibility}
                    onChange={(e) => handleAssessmentChange("visibility", e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#082B59]"
                  />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Visible in Catalog
                  </span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isEligibilityExam}
                    onChange={(e) =>
                      handleAssessmentChange("isEligibilityExam", e.target.checked)
                    }
                    className="w-4 h-4 rounded border-slate-300 text-[#082B59]"
                  />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Eligibility Exam
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary py-3 px-8 text-sm font-bold"
              >
                {loading ? "Saving..." : isNew ? "Create Assessment" : "Save Changes"}
              </button>
            </div>
          </form>

          {/* Assessment Parts */}
          <div className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Assessment Parts ({parts.length})
              </h2>
              <button
                type="button"
                onClick={openAddPartModal}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#08B7B0] hover:text-[#069E98]"
              >
                <Plus className="w-4 h-4" />
                Add Assessment Part
              </button>
            </div>

            <div className="grid gap-4">
              {parts.length === 0 ? (
                <div className="p-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-center bg-white dark:bg-slate-900">
                  <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-500">
                    No parts configured yet. Add an Objective, Theory, Practical, or Oral part to continue.
                  </p>
                </div>
              ) : (
                parts.map((part, idx) => {
                  const sectionTotal = (part.sections || []).reduce(
                    (sum, s) => sum + (Number(s.questionCount) || 0),
                    0
                  );
                  const isValid = sectionTotal === Number(part.totalQuestions || 0);

                  return (
                    <div
                      key={idx}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex items-center gap-3">
                            <h4 className="text-base font-bold text-[#082B59] dark:text-white">
                              {part.partName}
                            </h4>
                            <span className="px-2.5 py-0.5 rounded-md bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300">
                              {part.partType}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-6 text-xs text-slate-500 tabular-nums">
                            <span>
                              Duration: <strong className="text-slate-800 dark:text-slate-200">{part.duration}m</strong>
                            </span>
                            <span>
                              Questions: <strong className="text-slate-800 dark:text-slate-200">{part.totalQuestions}</strong>
                            </span>
                            {part.totalMarks !== undefined && part.totalMarks !== null && part.totalMarks !== "" && (
                              <span>
                                Marks: <strong className="text-slate-800 dark:text-slate-200">{part.totalMarks}</strong>
                              </span>
                            )}
                            <span>
                              Sections: <strong className="text-slate-800 dark:text-slate-200">{(part.sections || []).length}</strong>
                            </span>
                          </div>
                          {part.instructions && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                              {part.instructions}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditPartModal(idx)}
                            className="p-2 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 hover:text-[#082B59]"
                            title="Edit part"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openSectionsModal(idx)}
                            className="px-3 py-2 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-[#082B59] dark:text-white hover:border-[#08B7B0]"
                          >
                            Sections
                          </button>
                          <button
                            type="button"
                            onClick={() => openQuestionsModal(idx)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#08B7B0]/10 border border-[#08B7B0]/30 rounded-lg text-xs font-bold text-[#082B59] dark:text-[#08B7B0] hover:bg-[#08B7B0]/20"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Questions
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletePartIndex(idx)}
                            className="p-2 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500 hover:text-rose-600"
                            title="Remove part"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3">
                        <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${isValid ? "bg-emerald-500" : "bg-amber-500"}`}
                            style={{
                              width: `${Math.min(
                                100,
                                (sectionTotal / (Number(part.totalQuestions) || 1)) * 100
                              )}%`,
                            }}
                          />
                        </div>
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            isValid ? "text-emerald-600" : "text-amber-600"
                          }`}
                        >
                          {sectionTotal} / {part.totalQuestions} assigned
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="space-y-4 lg:sticky lg:top-8">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#082B59] dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">
              Structure Guidelines
            </h3>
            {[
              {
                title: "Assessment Parts",
                desc: "Define exam papers such as Objective, Theory, Practical, or Oral Listening.",
              },
              {
                title: "Part Sections",
                desc: "Divide each part into instruction blocks with specific question quotas.",
              },
              {
                title: "Question Totals",
                desc: "The sum of section questions must equal the part's total questions.",
              },
            ].map((item, i) => (
              <div key={i} className="space-y-1">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {item.title}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add/Edit Part Modal */}
      {addPartModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg p-6 sm:p-8 space-y-6 shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#082B59] dark:text-white border-b border-slate-100 dark:border-slate-800 pb-4">
              {editingPartIndex !== null ? "Edit Assessment Part" : "Add Assessment Part"}
            </h3>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Part Name
                </label>
                <input
                  value={partFormData.partName}
                  onChange={(e) => setPartFormData({ ...partFormData, partName: e.target.value })}
                  placeholder="e.g. Paper 1: Objective"
                  className="input-field"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Part Type
                  </label>
                  <select
                    value={partFormData.partType}
                    onChange={(e) => setPartFormData({ ...partFormData, partType: e.target.value })}
                    className="input-field"
                  >
                    <option value="Objective">Objective</option>
                    <option value="Theory">Theory</option>
                    <option value="Oral">Oral</option>
                    <option value="Practical">Practical</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    value={partFormData.duration}
                    onChange={(e) => setPartFormData({ ...partFormData, duration: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Total Questions
                  </label>
                  <input
                    type="number"
                    value={partFormData.totalQuestions}
                    onChange={(e) =>
                      setPartFormData({ ...partFormData, totalQuestions: e.target.value })
                    }
                    className="input-field"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Part Marks
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={partFormData.totalMarks}
                    onChange={(e) =>
                      setPartFormData({ ...partFormData, totalMarks: e.target.value })
                    }
                    placeholder="e.g. 50"
                    className="input-field"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Part Instructions
                </label>
                <textarea
                  value={partFormData.instructions}
                  onChange={(e) =>
                    setPartFormData({ ...partFormData, instructions: e.target.value })
                  }
                  rows={3}
                  placeholder="Instructions displayed to students before starting this part (apparatus/rules/format)..."
                  className="input-field"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setAddPartModalOpen(false)}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={savePart}
                className="flex-1 btn-primary py-2.5 text-sm font-bold"
              >
                Save Part
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Part Modal */}
      {deletePartIndex !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-sm p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#082B59] dark:text-white">Remove Part?</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Remove "{parts[deletePartIndex]?.partName}" and its sections from this assessment?
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletePartIndex(null)}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeletePart}
                className="flex-1 py-2.5 bg-rose-600 text-white rounded-xl text-sm font-bold hover:bg-rose-700"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sections Modal */}
      {sectionsModalOpen && currentPart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[85vh] p-6 sm:p-8 flex flex-col gap-6 shadow-2xl">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#082B59] dark:text-white">
                Configure Sections — {currentPart.partName}
              </h3>
              <span className="px-3 py-1 rounded-lg bg-[#F4F7FB] dark:bg-slate-800 text-xs font-bold text-[#082B59] dark:text-white tabular-nums">
                Target: {currentPart.totalQuestions} Questions
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {sections.map((section, idx) => (
                <div
                  key={idx}
                  className="p-4 bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl group"
                >
                  {editingSectionIndex === idx ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-[1fr_100px] gap-3">
                        <input
                          value={sectionFormData.name}
                          onChange={(e) =>
                            setSectionFormData({ ...sectionFormData, name: e.target.value })
                          }
                          className="input-field"
                        />
                        <input
                          type="number"
                          value={sectionFormData.questionCount}
                          onChange={(e) =>
                            setSectionFormData({
                              ...sectionFormData,
                              questionCount: e.target.value,
                            })
                          }
                          className="input-field text-center"
                        />
                      </div>
                      <textarea
                        value={sectionFormData.instructions}
                        onChange={(e) =>
                          setSectionFormData({
                            ...sectionFormData,
                            instructions: e.target.value,
                          })
                        }
                        className="input-field"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => updateSection(idx)}
                          className="px-4 py-1.5 bg-[#082B59] text-white rounded-lg text-xs font-bold"
                        >
                          Update
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSectionIndex(null)}
                          className="px-4 py-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-xs font-bold"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-sm font-bold text-[#082B59] dark:text-white">
                          {section.name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {section.questionCount} Questions
                        </div>
                        {section.instructions && (
                          <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                            {section.instructions}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => editSection(idx)}
                          className="p-1.5 text-slate-400 hover:text-[#082B59]"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSection(idx)}
                          className="p-1.5 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {editingSectionIndex === null && (
                <div className="p-5 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Add New Section
                  </h4>
                  <div className="grid md:grid-cols-[1fr_110px] gap-3">
                    <input
                      value={sectionFormData.name}
                      onChange={(e) =>
                        setSectionFormData({ ...sectionFormData, name: e.target.value })
                      }
                      placeholder="Section Name"
                      className="input-field"
                    />
                    <input
                      type="number"
                      value={sectionFormData.questionCount}
                      onChange={(e) =>
                        setSectionFormData({ ...sectionFormData, questionCount: e.target.value })
                      }
                      placeholder="Qty"
                      className="input-field text-center"
                    />
                  </div>
                  <textarea
                    value={sectionFormData.instructions}
                    onChange={(e) =>
                      setSectionFormData({ ...sectionFormData, instructions: e.target.value })
                    }
                    placeholder="Section instructions..."
                    className="input-field"
                  />
                  <button
                    type="button"
                    onClick={addSection}
                    className="btn-teal py-2 px-5 text-xs font-bold"
                  >
                    Add Section
                  </button>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-[#082B59] dark:text-white tabular-nums">
                  Assigned: {currentSectionTotal} / {currentPart.totalQuestions}
                </div>
                {isSectionTotalMismatch && (
                  <div className="text-xs font-semibold text-rose-600 mt-0.5">
                    Section question total must equal {currentPart.totalQuestions}.
                  </div>
                )}
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setSectionsModalOpen(false)}
                  className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveSections}
                  disabled={isSectionTotalMismatch}
                  className="btn-primary px-6 py-2.5 text-sm font-bold disabled:opacity-40"
                >
                  Save Sections
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manage Questions Modal */}
      {questionsModalOpen && questionsPartIndex !== null && parts[questionsPartIndex] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl max-h-[90vh] p-6 sm:p-8 flex flex-col gap-5 shadow-2xl">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-extrabold text-[#082B59] dark:text-white">
                  Manage Questions — {parts[questionsPartIndex].partName} ({parts[questionsPartIndex].partType})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure questions, expected model answers, marking schemes, answer placeholders, and marks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuestionsModalOpen(false)}
                className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                aria-label="Close questions modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto grid lg:grid-cols-[1.05fr_1fr] gap-6 pr-1">
              {/* Saved Questions List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Saved Questions ({partQuestions.length})
                  </h4>
                  {editingQuestionId && (
                    <button
                      type="button"
                      onClick={() => resetQuestionForm(parts[questionsPartIndex])}
                      className="text-xs font-bold text-[#08B7B0] hover:underline"
                    >
                      + New Question
                    </button>
                  )}
                </div>

                {questionsLoading ? (
                  <div className="p-8 text-center text-xs text-slate-500">Loading questions...</div>
                ) : partQuestions.length === 0 ? (
                  <div className="p-6 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-center text-xs text-slate-500">
                    No custom database questions saved for this part yet. Use the form to add one.
                  </div>
                ) : (
                  partQuestions.map((q, qIdx) => (
                    <div
                      key={q._id || qIdx}
                      className={`p-4 rounded-xl border space-y-2 ${
                        editingQuestionId === q._id
                          ? "border-[#08B7B0] bg-[#08B7B0]/5"
                          : "border-slate-200 dark:border-slate-700 bg-[#F4F7FB] dark:bg-slate-800/60"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          <span className="px-2 py-0.5 rounded bg-[#082B59] text-white">
                            Q{qIdx + 1}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 uppercase text-slate-600 dark:text-slate-300">
                            {q.type || "theory"}
                          </span>
                          <span className="text-[#08B7B0] tabular-nums">
                            {q.totalMarks ?? q.marks ?? 1} marks
                          </span>
                          {q.sectionName && (
                            <span className="text-slate-500">{q.sectionName}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditQuestion(q)}
                            className="p-1.5 text-slate-500 hover:text-[#082B59] dark:hover:text-white"
                            title="Edit question"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteQuestion(q._id)}
                            className="p-1.5 text-slate-500 hover:text-rose-600"
                            title="Delete question"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs font-semibold text-[#082B59] dark:text-white whitespace-pre-line line-clamp-3">
                        {q.text || q.prompt || q.question}
                      </p>
                      {(q.answerPlaceholder || q.sampleAnswer || q.modelAnswer) && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                          {q.answerPlaceholder && (
                            <p className="truncate">
                              <strong>Placeholder:</strong> {q.answerPlaceholder}
                            </p>
                          )}
                          {(q.sampleAnswer || q.modelAnswer) && (
                            <p className="truncate">
                              <strong>Expected Answer:</strong> {q.sampleAnswer || q.modelAnswer}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Add / Edit Question Form */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FB]/60 dark:bg-slate-800/40 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#082B59] dark:text-white">
                  {editingQuestionId ? "Edit Question" : "Add Question"}
                </h4>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Type
                    </label>
                    <select
                      value={questionForm.type}
                      onChange={(e) => setQuestionForm({ ...questionForm, type: e.target.value })}
                      className="input-field text-xs"
                    >
                      <option value="mcq">Objective (MCQ)</option>
                      <option value="theory">Theory</option>
                      <option value="practical">Practical</option>
                      <option value="oral">Oral</option>
                      <option value="essay">Essay</option>
                      <option value="comprehension">Comprehension</option>
                      <option value="summary">Summary</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Section
                    </label>
                    <input
                      value={questionForm.sectionName}
                      onChange={(e) =>
                        setQuestionForm({ ...questionForm, sectionName: e.target.value })
                      }
                      placeholder="Section 1"
                      className="input-field text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Marks
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={questionForm.totalMarks}
                      onChange={(e) =>
                        setQuestionForm({ ...questionForm, totalMarks: e.target.value })
                      }
                      className="input-field text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Question Text / Prompt
                  </label>
                  <textarea
                    rows={3}
                    value={questionForm.text}
                    onChange={(e) => setQuestionForm({ ...questionForm, text: e.target.value })}
                    placeholder="Enter question statement and any sub-parts (e.g., (a) Define... (b) Calculate...)..."
                    className="input-field text-xs"
                  />
                </div>

                {questionForm.type === "mcq" ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      {["A", "B", "C", "D"].map((letter) => (
                        <input
                          key={letter}
                          value={questionForm[`option${letter}`]}
                          onChange={(e) =>
                            setQuestionForm({
                              ...questionForm,
                              [`option${letter}`]: e.target.value,
                            })
                          }
                          placeholder={`Option ${letter}`}
                          className="input-field text-xs"
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          Correct Option
                        </label>
                        <select
                          value={questionForm.correctAnswer}
                          onChange={(e) =>
                            setQuestionForm({ ...questionForm, correctAnswer: e.target.value })
                          }
                          className="input-field text-xs"
                        >
                          <option value="A">A</option>
                          <option value="B">B</option>
                          <option value="C">C</option>
                          <option value="D">D</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          Explanation (Optional)
                        </label>
                        <input
                          value={questionForm.explanation}
                          onChange={(e) =>
                            setQuestionForm({ ...questionForm, explanation: e.target.value })
                          }
                          className="input-field text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {questionForm.type === "practical" && (
                      <>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            Apparatus &amp; Materials
                          </label>
                          <input
                            value={questionForm.apparatus}
                            onChange={(e) =>
                              setQuestionForm({ ...questionForm, apparatus: e.target.value })
                            }
                            placeholder="e.g. Pendulum bob, retort stand, stopwatch, metre rule..."
                            className="input-field text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            Experimental Procedure (one step per line)
                          </label>
                          <textarea
                            rows={2}
                            value={questionForm.procedureText}
                            onChange={(e) =>
                              setQuestionForm({ ...questionForm, procedureText: e.target.value })
                            }
                            placeholder="1. Suspend the pendulum bob...\n2. Measure time for 20 oscillations..."
                            className="input-field text-xs"
                          />
                        </div>
                      </>
                    )}

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Student Answer Field Placeholder
                      </label>
                      <input
                        value={questionForm.answerPlaceholder}
                        onChange={(e) =>
                          setQuestionForm({
                            ...questionForm,
                            answerPlaceholder: e.target.value,
                          })
                        }
                        placeholder="Placeholder shown in student answer box..."
                        className="input-field text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Expected / Model Answer
                      </label>
                      <textarea
                        rows={3}
                        value={questionForm.sampleAnswer}
                        onChange={(e) =>
                          setQuestionForm({ ...questionForm, sampleAnswer: e.target.value })
                        }
                        placeholder="Enter model solution, key equations, and final numerical answer with units..."
                        className="input-field text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Marking Scheme / Criteria
                      </label>
                      <textarea
                        rows={2}
                        value={questionForm.markingCriteria}
                        onChange={(e) =>
                          setQuestionForm({ ...questionForm, markingCriteria: e.target.value })
                        }
                        placeholder="Mark allocation breakdown (e.g. Formula: 2 marks, Substitution: 3 marks, Unit: 1 mark)..."
                        className="input-field text-xs"
                      />
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  {editingQuestionId && (
                    <button
                      type="button"
                      onClick={() => resetQuestionForm(parts[questionsPartIndex])}
                      className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={savingQuestion}
                    onClick={handleSaveQuestion}
                    className="flex-1 btn-teal py-2.5 text-xs font-bold justify-center"
                  >
                    {savingQuestion
                      ? "Saving..."
                      : editingQuestionId
                      ? "Update Question"
                      : "Add Question"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminAssessmentBuilder;
