import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import API from "../../api/axios";
import ImageInput from "../../components/ImageInput";

const DEFAULT_LECTURURER = {
  name: "",
  photoUrl: "",
  bio: "",
  qualification: "",
  specialization: "",
  socialLinks: { linkedin: "", twitter: "", website: "" },
  cvUrl: "",
  permissions: {
    uploadCourse: true,
    editOwnCourse: true,
    viewStudents: false,
    createQuizzes: false,
    gradeTheory: false,
    messageStudents: false,
  },
  status: "active",
};

export default function AdminLecturers() {
  const [lecturers, setLecturers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formState, setFormState] = useState(DEFAULT_LECTURURER);
  const [photoFile, setPhotoFile] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const { searchTerm = "" } = useOutletContext() || {};

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await API.get("/lecturers");
        if (res.data?.lecturers) setLecturers(res.data.lecturers);
      } catch (err) {
        console.warn("Lecturers API not available", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const filteredLecturers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return lecturers;
    return lecturers.filter((lecturer) =>
      lecturer.name?.toLowerCase().includes(query) ||
      lecturer.specialization?.toLowerCase().includes(query) ||
      lecturer.qualification?.toLowerCase().includes(query)
    );
  }, [lecturers, searchTerm]);

  const handleEdit = (lecturer) => {
    setEditingId(lecturer._id);
    setFormState({
      name: lecturer.name,
      photoUrl: lecturer.photoUrl || "",
      bio: lecturer.bio || "",
      qualification: lecturer.qualification || "",
      specialization: lecturer.specialization || "",
      socialLinks: lecturer.socialLinks || { linkedin: "", twitter: "", website: "" },
      cvUrl: lecturer.cvUrl || "",
      permissions: lecturer.permissions || DEFAULT_LECTURURER.permissions,
      status: lecturer.status || "active",
    });
  };

  const handleRemove = async (id) => {
    if (confirm("Terminate lecturer node from the grid?")) {
      try {
        const res = await API.delete(`/lecturers/${id}`);
        if (res.data?.success) {
          setLecturers((current) => current.filter((item) => item._id !== id));
        }
      } catch (err) {
        console.error("Unable to remove lecturer", err);
        alert(err.response?.data?.message || "Critical Failure: Unable to remove record from Faculty repository.");
      }
    }
  };

  const saveLecturer = async (event) => {
    event.preventDefault();
    
    const payload = new FormData();
    payload.append("lecturerData", JSON.stringify(formState));
    if (photoFile) {
      payload.append("photo", photoFile);
    }

    try {
      setLoading(true);
      if (editingId) {
        const res = await API.put(`/lecturers/${editingId}`, payload);
        if (res.data?.success) {
          setLecturers((current) => current.map((item) => (item._id === editingId ? res.data.lecturer : item)));
        }
      } else {
        const res = await API.post(`/lecturers`, payload);
        if (res.data?.success) {
          setLecturers((current) => [res.data.lecturer, ...current]);
        }
      }
      setEditingId(null);
      setFormState(DEFAULT_LECTURURER);
      setPhotoFile(null);
      alert("Faculty record updated successfully.");
    } catch (err) {
      console.error("Unable to save lecturer", err);
      alert(err.response?.data?.message || "Critical Failure: Unable to commit record to Faculty repository.");
    } finally {
      setLoading(false);
    }
  };

  const togglePermission = (key) => {
    setFormState((current) => ({
      ...current,
      permissions: {
        ...current.permissions,
        [key]: !current.permissions[key],
      },
    }));
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Page Header */}
      <div className="card p-8 bg-foundation/40 border-primary/20">
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
               <h2 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Lecturer Faculty</h2>
               <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2">Managing Institutional Intellectual Authority</p>
            </div>
            <div className="flex items-center gap-3">
               <div className="px-4 py-2 bg-surface border border-border rounded-lg">
                  <span className="text-[10px] font-black uppercase tracking-widest text-text-muted mr-3">Faculty Status:</span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-primary italic">Operational</span>
               </div>
            </div>
         </div>
      </div>

      {/* Editor Terminal */}
      <div className="card p-10 space-y-10">
         <div className="flex items-center justify-between border-b border-border pb-6">
            <h3 className="text-sm font-black italic uppercase text-text-primary tracking-widest">
               {editingId ? 'Modify Faculty Record' : 'Initialize New Faculty Node'}
            </h3>
            {editingId && (
               <button onClick={() => { setEditingId(null); setFormState(DEFAULT_LECTURURER); }} className="text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-primary">Cancel Update</button>
            )}
         </div>

         <form onSubmit={saveLecturer} className="space-y-10">
            <div className="grid md:grid-cols-3 gap-8">
               <div className="space-y-2">
                  <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Academic Name</label>
                  <input value={formState.name} onChange={(e) => setFormState({ ...formState, name: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" required />
               </div>
               <div className="space-y-2">
                  <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Attainment (Qualification)</label>
                  <input value={formState.qualification} onChange={(e) => setFormState({ ...formState, qualification: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-bold text-xs uppercase" required />
               </div>
               <div className="space-y-2">
                  <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Domain (Specialization)</label>
                  <input value={formState.specialization} onChange={(e) => setFormState({ ...formState, specialization: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-bold text-xs uppercase" required />
               </div>
            </div>

            <div className="space-y-2">
               <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Institutional Bio / Portfolio</label>
               <textarea value={formState.bio} onChange={(e) => setFormState({ ...formState, bio: e.target.value })} rows={3} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-bold text-xs leading-relaxed" />
            </div>

            <div className="grid md:grid-cols-2 gap-8">
               <ImageInput
                  label="Identity Frame (Photo)"
                  value={formState.photoUrl}
                  onChange={(val) => setFormState({ ...formState, photoUrl: val })}
                  onFileChange={(file) => setPhotoFile(file)}
                  placeholder="Photo URL (Cloudinary, etc.)"
               />
               <div className="space-y-2">
                  <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Documented Merit (CV URL)</label>
                  <input value={formState.cvUrl} onChange={(e) => setFormState({ ...formState, cvUrl: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-bold text-[10px]" />
               </div>
            </div>

            <div className="space-y-6">
               <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4">Operational Privileges</h4>
               <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {Object.keys(formState.permissions).map((key) => (
                    <label key={key} className="flex items-center gap-4 p-4 rounded-xl bg-foundation border border-border cursor-pointer hover:border-primary/50 transition-all group">
                       <input type="checkbox" checked={formState.permissions[key]} onChange={() => togglePermission(key)} className="w-4 h-4 rounded border-border text-primary bg-surface" />
                       <span className="text-[9px] font-black uppercase tracking-widest text-text-primary group-hover:text-primary transition-colors">{key.replace(/([A-Z])/g, " $1")}</span>
                    </label>
                  ))}
               </div>
            </div>

            <div className="flex flex-col md:flex-row items-center justify-between gap-8 pt-8 border-t border-border">
               <div className="w-full md:w-64 space-y-2">
                  <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">System Status</label>
                  <select value={formState.status} onChange={(e) => setFormState({ ...formState, status: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-[10px] uppercase tracking-widest">
                     <option value="active">Active System Node</option>
                     <option value="suspended">Suspended Grid</option>
                     <option value="disabled">System Lock</option>
                  </select>
               </div>
               <button type="submit" className="btn-primary w-full md:w-auto py-5 px-12 text-[11px] font-black uppercase tracking-widest shadow-2xl shadow-primary/30">
                  {editingId ? 'Apply Faculty Override' : 'Initialize Faculty Node'}
               </button>
            </div>
         </form>
      </div>

      {/* Grid List */}
      <div className="card overflow-hidden">
         <div className="overflow-x-auto">
            <table className="w-full border-collapse">
               <thead>
                  <tr className="bg-surface border-b border-border">
                     <th className="px-8 py-6 text-left text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Faculty Node</th>
                     <th className="px-8 py-6 text-left text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Domain</th>
                     <th className="px-8 py-6 text-left text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Status</th>
                     <th className="px-8 py-6 text-right text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Terminal Actions</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-border/40">
                  {loading ? (
                    <tr><td colSpan={4} className="px-8 py-12 text-center text-[10px] font-black uppercase tracking-widest text-text-muted animate-pulse italic">Connecting to Faculty Repository...</td></tr>
                  ) : filteredLecturers.length === 0 ? (
                    <tr><td colSpan={4} className="px-8 py-12 text-center text-[10px] font-black uppercase tracking-widest text-text-muted italic">No Faculty Records identified in current sector</td></tr>
                  ) : (
                    filteredLecturers.map((lecturer) => (
                      <tr key={lecturer._id} className="group hover:bg-foundation/40 transition-all">
                        <td className="px-8 py-6">
                           <div className="flex items-center gap-4">
                              <div className="w-12 h-12 rounded-xl bg-surface border border-border overflow-hidden p-1">
                                 {lecturer.photoUrl ? (
                                    <img src={lecturer.photoUrl} alt="" className="w-full h-full object-cover rounded-lg grayscale group-hover:grayscale-0 transition-all duration-500" />
                                 ) : (
                                    <div className="w-full h-full flex items-center justify-center font-black italic text-primary bg-primary/5 rounded-lg text-lg uppercase tracking-tightest">{lecturer.name?.charAt(0) || "L"}</div>
                                 )}
                              </div>
                              <div>
                                 <div className="text-sm font-black italic uppercase tracking-tightest text-text-primary group-hover:text-primary transition-colors">{lecturer.name}</div>
                                 <div className="text-[9px] font-black text-text-muted uppercase tracking-widest mt-1 italic">{lecturer.qualification}</div>
                              </div>
                           </div>
                        </td>
                        <td className="px-8 py-6">
                           <div className="text-[10px] font-black uppercase tracking-widest text-text-primary italic">{lecturer.specialization}</div>
                        </td>
                        <td className="px-8 py-6">
                           <span className={`px-4 py-1 rounded-full text-[8px] font-black uppercase tracking-widest border ${lecturer.status === 'active' ? 'bg-success/5 border-success/20 text-success' : 'bg-error/5 border-error/20 text-error'}`}>
                              {lecturer.status}
                           </span>
                        </td>
                        <td className="px-8 py-6">
                           <div className="flex items-center justify-end gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => handleEdit(lecturer)} className="p-2 bg-surface border border-border rounded-lg text-text-primary hover:border-primary hover:text-primary transition-all shadow-sm">
                                 <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
                              </button>
                              <button onClick={() => handleRemove(lecturer._id)} className="p-2 bg-surface border border-border rounded-lg text-text-muted hover:border-error hover:text-error transition-all shadow-sm">
                                 <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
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
  );
}
