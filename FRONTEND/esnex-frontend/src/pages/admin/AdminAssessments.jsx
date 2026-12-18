import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Plus,
  Edit2,
  Trash2,
  Eye,
  Copy,
  Archive,
  Clock,
  BookOpen,
  LayoutGrid,
  List,
  AlertCircle,
  ShieldAlert,
  RotateCcw,
} from "lucide-react";
import API from "../../api/axios";
import { formatDalasi } from "../../utils/subjectAssets";

export default function AdminAssessments() {
  const navigate = useNavigate();
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("published");
  const [viewMode, setViewMode] = useState("table");
  const [expandedRow, setExpandedRow] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState({
    isOpen: false,
    id: null,
    name: "",
    mode: "delete", // "delete" | "force" | "archivePrompt"
    message: "",
    loading: false,
  });
  const [archiveConfirm, setArchiveConfirm] = useState({
    isOpen: false,
    assessment: null,
    loading: false,
  });

  const { searchTerm = "" } = useOutletContext() || {};

  async function fetchAssessments() {
    setLoading(true);
    try {
      const res = await API.get("/assessments");
      setAssessments(res.data.assessments || []);
    } catch (err) {
      console.error("Failed to fetch assessments", err);
      toast.error("Failed to load assessments");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchAssessments();
  }, []);

  const filteredAssessments = useMemo(() => {
    let filtered = assessments;

    if (activeTab === "published") {
      filtered = filtered.filter((a) => a.status === "published");
    } else if (activeTab === "draft") {
      filtered = filtered.filter((a) => a.status === "draft" || !a.status);
    } else if (activeTab === "archived") {
      filtered = filtered.filter((a) => a.status === "archived");
    }

    const query = searchTerm.trim().toLowerCase();
    if (query) {
      filtered = filtered.filter(
        (a) =>
          a.name?.toLowerCase().includes(query) ||
          a.subject?.toLowerCase().includes(query) ||
          a._id?.toString().includes(query)
      );
    }

    return filtered;
  }, [assessments, activeTab, searchTerm]);

  const handleToggleStatus = async (assessment) => {
    const newStatus = assessment.status === "published" ? "draft" : "published";
    try {
      await API.put(`/assessments/${assessment._id}`, { status: newStatus });
      setAssessments((prev) =>
        prev.map((a) => (a._id === assessment._id ? { ...a, status: newStatus } : a))
      );
      toast.success(
        newStatus === "published" ? "Assessment published" : "Assessment moved to draft"
      );
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update assessment status");
    }
  };

  const executeArchive = async (assessment) => {
    if (!assessment) return;
    const isArchived = assessment.status === "archived";
    const newStatus = isArchived ? "draft" : "archived";

    setArchiveConfirm((prev) => ({ ...prev, loading: true }));
    try {
      await API.put(`/assessments/${assessment._id}`, { status: newStatus });
      setAssessments((prev) =>
        prev.map((a) => (a._id === assessment._id ? { ...a, status: newStatus } : a))
      );
      toast.success(isArchived ? "Assessment restored to draft" : "Assessment archived");
      setArchiveConfirm({ isOpen: false, assessment: null, loading: false });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update archive status");
      setArchiveConfirm((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleArchiveClick = (assessment) => {
    if (assessment.status === "archived") {
      executeArchive(assessment);
      return;
    }
    setArchiveConfirm({ isOpen: true, assessment, loading: false });
  };

  const handleDuplicate = async (id) => {
    try {
      const res = await API.post(`/assessments/${id}/duplicate`);
      setAssessments((prev) => [res.data.assessment, ...prev]);
      toast.success("Assessment duplicated");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to duplicate assessment");
    }
  };

  const handleDelete = async (id, force = false) => {
    if (!id) return;

    setDeleteConfirm((prev) => ({ ...prev, loading: true }));
    try {
      const targetId = id.toString();
      await API.delete(`/assessments/${targetId}${force ? "?force=true" : ""}`);

      setAssessments((prev) => prev.filter((a) => a._id.toString() !== targetId));
      setDeleteConfirm({
        isOpen: false,
        id: null,
        name: "",
        mode: "delete",
        message: "",
        loading: false,
      });
      toast.success("Assessment deleted");
    } catch (err) {
      const data = err.response?.data || {};
      const msg = data.message || "Failed to delete assessment";

      if (data.canForce) {
        setDeleteConfirm((prev) => ({
          ...prev,
          mode: "force",
          message: msg,
          loading: false,
        }));
      } else if (data.canArchive) {
        setDeleteConfirm((prev) => ({
          ...prev,
          mode: "archivePrompt",
          message: msg,
          loading: false,
        }));
      } else {
        setDeleteConfirm((prev) => ({ ...prev, loading: false }));
        toast.error(msg);
      }
    }
  };

  const openDeleteConfirm = (assessment) => {
    setDeleteConfirm({
      isOpen: true,
      id: assessment._id,
      name: assessment.name,
      mode: "delete",
      message: "",
      loading: false,
    });
  };

  return (
    <div className="space-y-8 pb-20 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white tracking-tight">
            Assessment Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Configure, publish, and manage WASSCE and subject assessments.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label="Table view"
              className={`p-2 rounded-lg transition-all ${
                viewMode === "table"
                  ? "bg-white dark:bg-slate-700 shadow-sm text-[#082B59] dark:text-[#08B7B0]"
                  : "text-slate-400 hover:text-slate-600"
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              className={`p-2 rounded-lg transition-all ${
                viewMode === "grid"
                  ? "bg-white dark:bg-slate-700 shadow-sm text-[#082B59] dark:text-[#08B7B0]"
                  : "text-slate-400 hover:text-slate-600"
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate("/admin/assessments/create")}
            className="btn-primary flex items-center gap-2 px-5 py-2.5 text-sm font-bold"
          >
            <Plus className="w-4 h-4" />
            Create Assessment
          </button>
        </div>
      </div>

      {/* Tabs & Summary */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex gap-1.5">
          {["published", "draft", "archived"].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-2 rounded-xl text-xs font-bold capitalize transition-all ${
                activeTab === tab
                  ? "bg-[#082B59] text-white shadow-sm dark:bg-[#08B7B0] dark:text-slate-950"
                  : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
          <span>Total: {assessments.length}</span>
          <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />
          <span>
            Showing {filteredAssessments.length} {activeTab}
          </span>
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex flex-col items-center gap-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="w-10 h-10 border-4 border-[#082B59] dark:border-[#08B7B0] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Loading assessments...</p>
        </div>
      ) : filteredAssessments.length === 0 ? (
        <div className="py-24 flex flex-col items-center justify-center text-center bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 px-6">
          <div className="w-16 h-16 bg-[#F4F7FB] dark:bg-slate-800 rounded-2xl flex items-center justify-center mb-4">
            <BookOpen className="w-8 h-8 text-[#082B59]/50 dark:text-slate-400" />
          </div>
          <h3 className="text-lg font-bold text-[#082B59] dark:text-white">No assessments found</h3>
          <p className="text-sm text-slate-500 max-w-sm mt-1">
            There are no {activeTab} assessments matching your current filter.
          </p>
          <button
            type="button"
            onClick={() => navigate("/admin/assessments/create")}
            className="mt-6 text-sm font-bold text-[#08B7B0] hover:underline inline-flex items-center gap-1.5"
          >
            Create your first assessment <Plus className="w-4 h-4" />
          </button>
        </div>
      ) : viewMode === "table" ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-[#F4F7FB] dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Assessment Name
                  </th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Subject
                  </th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">
                    Parts
                  </th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">
                    Duration
                  </th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAssessments.map((item) => (
                  <React.Fragment key={item._id}>
                    <tr
                      className="group hover:bg-[#F4F7FB]/70 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
                      onClick={() =>
                        setExpandedRow(expandedRow === item._id ? null : item._id)
                      }
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              item.status === "published"
                                ? "bg-emerald-500"
                                : item.status === "archived"
                                ? "bg-slate-400"
                                : "bg-amber-500"
                            }`}
                          />
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white group-hover:text-[#082B59] dark:group-hover:text-[#08B7B0] transition-colors">
                              {item.name}
                            </p>
                            <p className="text-xs font-mono text-slate-400 mt-0.5">
                              ID: {item._id?.slice(-8).toUpperCase()}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-block px-2.5 py-1 bg-[#F4F7FB] dark:bg-slate-800 text-[#082B59] dark:text-slate-200 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700">
                          {item.subject}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center tabular-nums">
                        <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                          {(item.parts || []).length}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center tabular-nums">
                        <div className="inline-flex items-center justify-center gap-1.5 text-slate-600 dark:text-slate-300">
                          <Clock className="w-3.5 h-3.5 text-[#08B7B0]" />
                          <span className="text-sm font-semibold">{item.duration}m</span>
                        </div>
                      </td>
                      <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/assessment/${item._id}`)}
                            className="p-2 text-slate-400 hover:text-[#082B59] dark:hover:text-[#08B7B0] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Preview assessment"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/assessments/edit/${item._id}`)}
                            className="p-2 text-slate-400 hover:text-[#082B59] dark:hover:text-[#08B7B0] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Edit assessment"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(item._id)}
                            className="p-2 text-slate-400 hover:text-[#082B59] dark:hover:text-[#08B7B0] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Duplicate assessment"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchiveClick(item)}
                            className="p-2 text-slate-400 hover:text-amber-600 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
                            title={item.status === "archived" ? "Restore to draft" : "Archive assessment"}
                          >
                            {item.status === "archived" ? (
                              <RotateCcw className="w-4 h-4" />
                            ) : (
                              <Archive className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteConfirm(item)}
                            className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                            title="Delete assessment"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {expandedRow === item._id && (
                      <tr className="bg-[#F4F7FB]/50 dark:bg-slate-950/30">
                        <td colSpan={5} className="px-6 py-6">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div className="space-y-3">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                Assessment Parts
                              </h4>
                              <div className="space-y-2">
                                {(item.parts || []).length === 0 ? (
                                  <p className="text-xs text-slate-400">No parts configured.</p>
                                ) : (
                                  (item.parts || []).map((part, pidx) => (
                                    <div
                                      key={pidx}
                                      className="flex items-center justify-between p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700"
                                    >
                                      <div className="flex items-center gap-2.5">
                                        <span className="w-6 h-6 bg-[#F4F7FB] dark:bg-slate-700 rounded-lg flex items-center justify-center text-xs font-bold text-[#082B59] dark:text-white tabular-nums">
                                          {pidx + 1}
                                        </span>
                                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                          {part.partName}
                                        </span>
                                      </div>
                                      <span className="text-[11px] font-semibold text-slate-500 uppercase">
                                        {part.partType}
                                      </span>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>

                            <div className="space-y-3">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                Settings & Access
                              </h4>
                              <div className="grid grid-cols-2 gap-3">
                                <div className="p-3.5 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                                  <p className="text-[11px] font-semibold text-slate-400 uppercase">
                                    Visibility
                                  </p>
                                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                                    {item.visibility ? "Public" : "Private"}
                                  </p>
                                </div>
                                <div className="p-3.5 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                                  <p className="text-[11px] font-semibold text-slate-400 uppercase">
                                    Access Fee
                                  </p>
                                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                                    {item.isFree ? "Free" : formatDalasi(item.price || 0)}
                                  </p>
                                </div>
                              </div>
                            </div>

                            <div className="space-y-3">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                Quick Actions
                              </h4>
                              <div className="flex flex-col gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(item)}
                                  className={`w-full py-2.5 rounded-xl text-xs font-bold transition-colors ${
                                    item.status === "published"
                                      ? "bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-950/40 dark:text-amber-200"
                                      : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200"
                                  }`}
                                >
                                  {item.status === "published"
                                    ? "Unpublish Assessment"
                                    : "Publish Assessment"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => navigate(`/admin/assessments/edit/${item._id}`)}
                                  className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                                >
                                  Edit Configuration
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openDeleteConfirm(item)}
                                  className="w-full py-2.5 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 rounded-xl text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors"
                                >
                                  Delete Assessment
                                </button>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredAssessments.map((item) => (
            <div
              key={item._id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        item.status === "published"
                          ? "bg-emerald-500"
                          : item.status === "archived"
                          ? "bg-slate-400"
                          : "bg-amber-500"
                      }`}
                    />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {item.status || "draft"}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => navigate(`/admin/assessments/edit/${item._id}`)}
                      className="p-2 text-slate-400 hover:text-[#082B59] dark:hover:text-[#08B7B0] rounded-lg"
                      title="Edit"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDeleteConfirm(item)}
                      className="p-2 text-slate-400 hover:text-rose-600 rounded-lg"
                      title="Delete Assessment"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <h3 className="text-lg font-bold text-[#082B59] dark:text-white leading-snug">
                  {item.name}
                </h3>
                <p className="text-xs font-semibold text-[#08B7B0] uppercase tracking-wider mt-1">
                  {item.subject}
                </p>

                <div className="grid grid-cols-2 gap-4 mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 tabular-nums">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-400 uppercase">Duration</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                      {item.duration} mins
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-slate-400 uppercase">Fee</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                      {item.isFree ? "Free" : formatDalasi(item.price || 0)}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/assessment/${item._id}`)}
                className="w-full mt-6 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 text-[#082B59] dark:text-white rounded-xl text-xs font-bold hover:bg-[#082B59] hover:text-white dark:hover:bg-[#08B7B0] dark:hover:text-slate-950 transition-colors"
              >
                Preview Assessment
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Safety Notice */}
      <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 p-5 rounded-2xl flex items-start gap-4">
        <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <h4 className="text-sm font-bold text-amber-900 dark:text-amber-200">
            Assessment Lifecycle Guidance
          </h4>
          <p className="text-xs text-amber-800 dark:text-amber-300 mt-1 leading-relaxed">
            Archiving an assessment hides it from new students while preserving historical attempts and grades.
            Permanent deletion should only be used for unused drafts. Edits to a published assessment immediately affect active exams.
          </p>
        </div>
      </div>

      {/* Archive Confirmation Modal */}
      {archiveConfirm.isOpen && archiveConfirm.assessment && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 p-6">
            <div className="w-12 h-12 bg-amber-50 dark:bg-amber-950/40 rounded-xl flex items-center justify-center text-amber-600 mb-4">
              <Archive className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-[#082B59] dark:text-white">
              Archive Assessment?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              Archive <span className="font-bold">"{archiveConfirm.assessment.name}"</span>? It will be hidden from students while all historical attempts and scores remain preserved.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setArchiveConfirm({ isOpen: false, assessment: null, loading: false })}
                disabled={archiveConfirm.loading}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm rounded-xl hover:bg-slate-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeArchive(archiveConfirm.assessment)}
                disabled={archiveConfirm.loading}
                className="flex-1 py-2.5 bg-amber-600 text-white font-bold text-sm rounded-xl hover:bg-amber-700 transition-colors"
              >
                {archiveConfirm.loading ? "Archiving..." : "Archive"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="p-6">
              <div className="w-12 h-12 bg-rose-50 dark:bg-rose-950/40 rounded-xl flex items-center justify-center text-rose-600 mb-4">
                <ShieldAlert className="w-6 h-6" />
              </div>

              {deleteConfirm.mode === "delete" && (
                <>
                  <h3 className="text-lg font-extrabold text-[#082B59] dark:text-white">
                    Delete Assessment?
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                    Are you sure you want to delete{" "}
                    <span className="font-bold text-slate-900 dark:text-white">
                      "{deleteConfirm.name}"
                    </span>
                    ? This will permanently remove the assessment configuration.
                  </p>
                </>
              )}

              {deleteConfirm.mode === "force" && (
                <>
                  <h3 className="text-lg font-extrabold text-rose-600">
                    Force Delete Required
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                    {deleteConfirm.message}. Force deleting will permanently erase all student records for this assessment.
                  </p>
                </>
              )}

              {deleteConfirm.mode === "archivePrompt" && (
                <>
                  <h3 className="text-lg font-extrabold text-[#082B59] dark:text-white">
                    Cannot Delete Active Records
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                    {deleteConfirm.message}. Would you like to archive this assessment instead?
                  </p>
                </>
              )}

              <div className="mt-6 flex gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setDeleteConfirm({
                      isOpen: false,
                      id: null,
                      name: "",
                      mode: "delete",
                      message: "",
                      loading: false,
                    })
                  }
                  disabled={deleteConfirm.loading}
                  className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>

                {deleteConfirm.mode === "archivePrompt" ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = assessments.find((x) => x._id === deleteConfirm.id);
                      setDeleteConfirm({
                        isOpen: false,
                        id: null,
                        name: "",
                        mode: "delete",
                        message: "",
                        loading: false,
                      });
                      if (target) executeArchive(target);
                    }}
                    className="flex-1 py-2.5 bg-amber-600 text-white font-bold text-sm rounded-xl hover:bg-amber-700 transition-colors"
                  >
                    Archive Instead
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      handleDelete(deleteConfirm.id, deleteConfirm.mode === "force")
                    }
                    disabled={deleteConfirm.loading}
                    className="flex-1 py-2.5 bg-rose-600 text-white font-bold text-sm rounded-xl hover:bg-rose-700 transition-colors flex items-center justify-center gap-2"
                  >
                    {deleteConfirm.loading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Deleting...
                      </>
                    ) : deleteConfirm.mode === "force" ? (
                      "Force Delete"
                    ) : (
                      "Delete Assessment"
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="bg-[#F4F7FB] dark:bg-slate-800/60 px-6 py-4 flex items-start gap-2.5 border-t border-slate-100 dark:border-slate-800">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                Historical student attempts and enrollments are checked before deletion.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
