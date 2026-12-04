import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { 
  Plus, 
  Search, 
  Filter, 
  MoreVertical, 
  Edit2, 
  Trash2, 
  Eye, 
  Copy, 
  Archive, 
  CheckCircle, 
  XCircle,
  Clock,
  BookOpen,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  List,
  AlertCircle
} from "lucide-react";
import API from "../../api/axios";

export default function AdminAssessments() {
  const navigate = useNavigate();
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("published"); // published, draft, archived
  const [viewMode, setViewMode] = useState("table"); // table, grid
  const [expandedRow, setExpandedRow] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, id: null, name: "", force: false, loading: false });
  const { searchTerm = "" } = useOutletContext() || {};

  async function fetchAssessments() {
    setLoading(true);
    try {
      const res = await API.get("/assessments");
      setAssessments(res.data.assessments || []);
    } catch (err) {
      console.error("Failed to fetch assessments", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchAssessments();
  }, []);

  const filteredAssessments = useMemo(() => {
    let filtered = assessments;
    
    // Filter by tab status
    if (activeTab === "published") {
      filtered = filtered.filter(a => a.status === "published");
    } else if (activeTab === "draft") {
      filtered = filtered.filter(a => a.status === "draft" || !a.status);
    } else if (activeTab === "archived") {
      filtered = filtered.filter(a => a.status === "archived");
    }

    // Filter by search term
    const query = searchTerm.toLowerCase();
    if (query) {
      filtered = filtered.filter(a => 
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
      setAssessments(prev => prev.map(a => a._id === assessment._id ? { ...a, status: newStatus } : a));
    } catch (err) {
      alert("Failed to update status");
    }
  };

  const handleArchive = async (assessment) => {
    const isArchived = assessment.status === "archived";
    const newStatus = isArchived ? "draft" : "archived";
    if (!isArchived && !window.confirm("Archive this assessment? It will be hidden from students but historical data will be preserved.")) return;
    
    try {
      await API.put(`/assessments/${assessment._id}`, { status: newStatus });
      setAssessments(prev => prev.map(a => a._id === assessment._id ? { ...a, status: newStatus } : a));
    } catch (err) {
      alert("Failed to archive assessment");
    }
  };

  const handleDuplicate = async (id) => {
    try {
      const res = await API.post(`/assessments/${id}/duplicate`);
      setAssessments(prev => [res.data.assessment, ...prev]);
      alert("Assessment duplicated successfully");
    } catch (err) {
      alert("Failed to duplicate assessment");
    }
  };

  const handleDelete = async (id, force = false) => {
    if (!id) return;
    
    setDeleteConfirm(prev => ({ ...prev, loading: true }));
    try {
      const targetId = id.toString();
      const response = await API.delete(`/assessments/${targetId}${force ? "?force=true" : ""}`);
      
      console.log("[DELETE] Assessment deleted:", response.data);
      
      setAssessments(prev => prev.filter(a => a._id.toString() !== targetId));
      setDeleteConfirm({ isOpen: false, id: null, name: "", force: false, loading: false });
      alert("Assessment deleted successfully");
    } catch (err) {
      console.error("[DELETE] Error deleting assessment:", err);
      const data = err.response?.data || {};
      const msg = data.message || "Failed to delete assessment";
      const canForce = data.canForce;
      const canArchive = data.canArchive;

      setDeleteConfirm(prev => ({ ...prev, loading: false }));

      if (canForce) {
        if (window.confirm(`${msg}\n\nDo you want to FORCE DELETE it anyway? (Warning: This will delete all student records for this assessment)`)) {
          handleDelete(id, true);
        }
      } else if (canArchive) {
        if (window.confirm(`${msg}\n\nWould you like to archive it instead?`)) {
          const a = assessments.find(x => x._id === id);
          if (a) handleArchive(a);
          setDeleteConfirm({ isOpen: false, id: null, name: "", force: false, loading: false });
        }
      } else {
        alert(msg);
      }
    }
  };

  const openDeleteConfirm = (assessment) => {
    setDeleteConfirm({
      isOpen: true,
      id: assessment._id,
      name: assessment.name,
      force: false,
      loading: false
    });
  };

  return (
    <div className="space-y-8 pb-20 max-w-7xl mx-auto">
      {/* Header & Stats */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight uppercase italic">Assessment Management</h1>
          <p className="text-slate-500 dark:text-slate-400 font-medium mt-1">Configure, publish, and manage academic evaluation protocols.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button 
              onClick={() => setViewMode("table")}
              className={`p-2 rounded-lg transition-all ${viewMode === "table" ? "bg-white dark:bg-slate-700 shadow-sm text-indigo-600" : "text-slate-400"}`}
            >
              <List className="w-5 h-5" />
            </button>
            <button 
              onClick={() => setViewMode("grid")}
              className={`p-2 rounded-lg transition-all ${viewMode === "grid" ? "bg-white dark:bg-slate-700 shadow-sm text-indigo-600" : "text-slate-400"}`}
            >
              <LayoutGrid className="w-5 h-5" />
            </button>
          </div>
          <button 
            onClick={() => navigate("/admin/assessments/create")}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-xl font-bold transition-all shadow-lg shadow-indigo-600/20"
          >
            <Plus className="w-5 h-5" />
            Create Assessment
          </button>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-1">
          {["published", "draft", "archived"].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${activeTab === tab ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20" : "text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
            >
              {tab}
            </button>
          ))}
        </div>
        
        <div className="flex items-center gap-4 text-xs font-bold text-slate-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
            Total: {assessments.length}
          </div>
          <div className="w-px h-4 bg-slate-200 dark:bg-slate-800"></div>
          <span>Showing {filteredAssessments.length} {activeTab} assessments</span>
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex flex-col items-center gap-4 animate-pulse">
          <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs font-black uppercase tracking-widest text-slate-400 italic">Syncing Assessment Grid...</p>
        </div>
      ) : filteredAssessments.length === 0 ? (
        <div className="py-32 flex flex-col items-center justify-center text-center bg-white dark:bg-slate-900 rounded-[32px] border-2 border-dashed border-slate-200 dark:border-slate-800">
          <div className="w-20 h-20 bg-slate-50 dark:bg-slate-800 rounded-3xl flex items-center justify-center mb-6">
            <BookOpen className="w-10 h-10 text-slate-300" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-white">No Assessments Found</h3>
          <p className="text-slate-500 max-w-sm mt-2">There are no {activeTab} assessments matching your current criteria.</p>
          <button 
            onClick={() => navigate("/admin/assessments/create")}
            className="mt-8 text-indigo-600 font-bold flex items-center gap-2 hover:underline"
          >
            Create your first assessment <Plus className="w-4 h-4" />
          </button>
        </div>
      ) : viewMode === "table" ? (
        <div className="bg-white dark:bg-slate-900 rounded-[32px] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800">
                  <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Assessment Name</th>
                  <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Subject</th>
                  <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 text-center">Parts</th>
                  <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 text-center">Duration</th>
                  <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                {filteredAssessments.map((item) => (
                  <React.Fragment key={item._id}>
                    <tr className="group hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-all cursor-pointer" onClick={() => setExpandedRow(expandedRow === item._id ? null : item._id)}>
                      <td className="px-8 py-6">
                        <div className="flex items-center gap-3">
                          <div className={`w-2 h-2 rounded-full ${item.status === 'published' ? 'bg-green-500 shadow-lg shadow-green-500/20' : item.status === 'archived' ? 'bg-slate-400' : 'bg-amber-500'}`}></div>
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 transition-colors">{item.name}</p>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">ID: {item._id?.slice(-8).toUpperCase()}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-8 py-6">
                        <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-black uppercase tracking-widest rounded-lg border border-slate-200 dark:border-slate-700">
                          {item.subject}
                        </span>
                      </td>
                      <td className="px-8 py-6 text-center">
                        <span className="text-sm font-bold text-slate-700 dark:text-slate-300">{(item.parts || []).length}</span>
                      </td>
                      <td className="px-8 py-6 text-center">
                        <div className="flex items-center justify-center gap-2 text-slate-500">
                          <Clock className="w-3.5 h-3.5" />
                          <span className="text-sm font-bold text-slate-700 dark:text-slate-300">{item.duration}m</span>
                        </div>
                      </td>
                      <td className="px-8 py-6" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => navigate(`/assessment/${item._id}`)} className="p-2 text-slate-400 hover:text-indigo-600 transition-all" title="Preview"><Eye className="w-5 h-5" /></button>
                          <button onClick={() => navigate(`/admin/assessments/edit/${item._id}`)} className="p-2 text-slate-400 hover:text-indigo-600 transition-all" title="Edit"><Edit2 className="w-5 h-5" /></button>
                          <button onClick={() => handleDuplicate(item._id)} className="p-2 text-slate-400 hover:text-indigo-600 transition-all" title="Duplicate"><Copy className="w-5 h-5" /></button>
                          <button onClick={() => handleArchive(item)} className="p-2 text-slate-400 hover:text-amber-500 transition-all" title="Archive"><Archive className="w-5 h-5" /></button>
                          <button onClick={() => openDeleteConfirm(item)} className="p-2 text-slate-400 hover:text-rose-600 transition-all" title="Delete Assessment"><Trash2 className="w-5 h-5" /></button>
                        </div>
                      </td>
                    </tr>
                    {expandedRow === item._id && (
                      <tr className="bg-slate-50/30 dark:bg-slate-900/40">
                        <td colSpan={5} className="px-12 py-8">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                            <div className="space-y-4">
                              <h4 className="text-xs font-black uppercase tracking-widest text-slate-400">Parts Detail</h4>
                              <div className="space-y-2">
                                {(item.parts || []).map((part, pidx) => (
                                  <div key={pidx} className="flex items-center justify-between p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700">
                                    <div className="flex items-center gap-3">
                                      <span className="w-6 h-6 bg-slate-100 dark:bg-slate-700 rounded-lg flex items-center justify-center text-[10px] font-bold">{pidx+1}</span>
                                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{part.partName}</span>
                                    </div>
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{part.partType}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                            <div className="space-y-4">
                              <h4 className="text-xs font-black uppercase tracking-widest text-slate-400">Settings & Rules</h4>
                              <div className="grid grid-cols-2 gap-4">
                                <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700">
                                  <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Visibility</p>
                                  <p className="text-[10px] font-bold text-slate-900 dark:text-white mt-1">{item.visibility ? 'Public' : 'Private'}</p>
                                </div>
                                <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700">
                                  <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Enrollment</p>
                                  <p className="text-[10px] font-bold text-slate-900 dark:text-white mt-1">D{item.price?.toLocaleString()}</p>
                                </div>
                              </div>
                            </div>
                            <div className="space-y-4">
                              <h4 className="text-xs font-black uppercase tracking-widest text-slate-400">Operational Actions</h4>
                              <div className="flex flex-col gap-2">
                                <button onClick={() => handleToggleStatus(item)} className={`w-full py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${item.status === 'published' ? 'bg-amber-100 text-amber-700 hover:bg-amber-200' : 'bg-green-100 text-green-700 hover:bg-green-200'}`}>
                                  {item.status === 'published' ? 'Unpublish Assessment' : 'Publish Assessment'}
                                </button>
                                <button onClick={() => navigate(`/admin/assessments/edit/${item._id}`)} className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-200 dark:hover:bg-slate-700">
                                  Modify Configuration
                                </button>
                                <button onClick={() => openDeleteConfirm(item)} className="w-full py-2.5 bg-rose-100 text-rose-700 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-rose-200 transition-all">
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
            <div key={item._id} className="bg-white dark:bg-slate-900 rounded-[32px] border border-slate-200 dark:border-slate-800 p-8 hover:shadow-xl hover:-translate-y-1 transition-all group">
              <div className="flex items-start justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className={`w-2 h-2 rounded-full ${item.status === 'published' ? 'bg-green-500 shadow-lg shadow-green-500/20' : item.status === 'archived' ? 'bg-slate-400' : 'bg-amber-500'}`}></div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">{item.status}</span>
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => navigate(`/admin/assessments/edit/${item._id}`)} className="p-2 text-slate-400 hover:text-indigo-600 transition-all"><Edit2 className="w-4 h-4" /></button>
                  <button onClick={() => openDeleteConfirm(item)} className="p-2 text-slate-400 hover:text-rose-600 transition-all" title="Delete Assessment"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
              
              <h3 className="text-xl font-bold text-slate-900 dark:text-white leading-tight group-hover:text-indigo-600 transition-colors">{item.name}</h3>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-2">{item.subject}</p>
              
              <div className="grid grid-cols-2 gap-4 mt-8 pt-8 border-t border-slate-50 dark:border-slate-800">
                <div>
                  <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Duration</p>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300 mt-1">{item.duration} Minutes</p>
                </div>
                <div>
                  <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Valuation</p>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300 mt-1">D{item.price?.toLocaleString()}</p>
                </div>
              </div>
              
              <button 
                onClick={() => navigate(`/assessment/${item._id}`)}
                className="w-full mt-8 py-3.5 bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
              >
                Preview Cycle
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Safety Notice */}
      <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/50 p-6 rounded-3xl flex items-start gap-4">
        <AlertCircle className="w-6 h-6 text-amber-600 mt-0.5" />
        <div>
          <h4 className="text-sm font-bold text-amber-800 dark:text-amber-200">Management Safety Protocol</h4>
          <p className="text-xs text-amber-700 dark:text-amber-300 mt-1 leading-relaxed">
            Archiving an assessment is the recommended way to phase out old exams without losing historical student data. 
            Permanent deletion should only be used for drafts or erroneously created cycles. 
            Modifying a published assessment will affect all live students currently taking the exam.
          </p>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirm.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-[32px] w-full max-w-md overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-200">
            <div className="p-8">
              <div className="w-16 h-16 bg-rose-50 dark:bg-rose-950/30 rounded-2xl flex items-center justify-center text-rose-600 mb-6">
                <AlertCircle className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white uppercase italic tracking-tightest">Delete Assessment?</h3>
              <p className="text-slate-500 dark:text-slate-400 mt-4 leading-relaxed italic">
                Are you sure you want to delete <span className="font-bold text-slate-900 dark:text-white">"{deleteConfirm.name}"</span>? 
                This action will permanently remove the assessment module from the system.
              </p>

              <div className="mt-8 flex gap-3">
                <button 
                  onClick={() => setDeleteConfirm({ isOpen: false, id: null, name: "", force: false, loading: false })}
                  disabled={deleteConfirm.loading}
                  className="flex-1 py-4 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-black uppercase tracking-widest text-[10px] rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-all disabled:opacity-50"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => handleDelete(deleteConfirm.id)}
                  disabled={deleteConfirm.loading}
                  className="flex-1 py-4 bg-rose-600 text-white font-black uppercase tracking-widest text-[10px] rounded-2xl hover:bg-rose-700 shadow-lg shadow-rose-600/20 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {deleteConfirm.loading ? (
                    <>
                      <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Deleting...
                    </>
                  ) : (
                    "Delete Assessment"
                  )}
                </button>
              </div>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/50 p-6 flex items-start gap-3">
              <ShieldCircle className="w-5 h-5 text-amber-500 flex-shrink-0" />
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                Historical student attempts and enrollments will be checked. If present, deletion will be blocked unless you choose to force delete.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ShieldCircle(props) {
  return (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
