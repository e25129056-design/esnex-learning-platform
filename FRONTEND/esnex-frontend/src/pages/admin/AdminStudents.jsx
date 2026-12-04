import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import API from "../../api/axios";

export default function AdminStudents() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [formState, setFormState] = useState({ name: "", email: "", phone: "", status: "active" });
  const { searchTerm = "" } = useOutletContext() || {};

  useEffect(() => {
    const loadStudents = async () => {
      setLoading(true);
      try {
        const res = await API.get("/auth/users", { params: { role: "student" } });
        if (res.data?.users) {
          // Filter on frontend just in case backend doesn't support the param
          const onlyStudents = res.data.users.filter(u => 
            (u.roleString || u.role || "").toLowerCase() === "student"
          );
          setStudents(onlyStudents);
        }
      } catch (err) {
        console.warn("Auth users API failure", err);
      } finally {
        setLoading(false);
      }
    };
    loadStudents();
  }, []);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return students;
    return students.filter((student) =>
      student.name?.toLowerCase().includes(q) ||
      student.email?.toLowerCase().includes(q) ||
      student.phone?.includes(q)
    );
  }, [students, searchTerm]);

  const selectStudent = (student) => {
    setSelectedStudent(student);
    setFormState({ name: student.name, email: student.email, phone: student.phone || "", status: student.status || "active" });
  };

  const saveStudent = async (event) => {
    event.preventDefault();
    try {
      if (selectedStudent?._id) {
        await API.put(`/auth/users/${selectedStudent._id}`, formState);
        setStudents((current) => current.map((item) => (item._id === selectedStudent._id ? { ...item, ...formState } : item)));
      } else {
        const res = await API.post(`/auth/register`, { ...formState, password: "StudentPassword123!" });
        if (res.data?.userId) {
           const newStudent = { _id: res.data.userId, ...formState, enrolledCourses: 0, completedAssessments: 0, progress: "0%" };
           setStudents((current) => [newStudent, ...current]);
        }
      }
      setSelectedStudent(null);
      setFormState({ name: "", email: "", phone: "", status: "active" });
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to save student node.");
    }
  };

  const deleteStudent = async (id) => {
    if (confirm("Purge student record from the grid?")) {
       try {
         await API.delete(`/auth/users/${id}`);
         setStudents((current) => current.filter((student) => student._id !== id));
       } catch (err) {
         console.error(err);
         alert("Failed to purge student node.");
       }
    }
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Page Header */}
      <div className="card p-8 bg-foundation/40 border-primary/20">
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
               <h2 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Student Registry</h2>
               <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2">Managing Institutional Intellectual Capital</p>
            </div>
            <div className="flex items-center gap-3">
               <div className="px-4 py-2 bg-surface border border-border rounded-lg">
                  <span className="text-[10px] font-black uppercase tracking-widest text-text-muted mr-3">Active Terminal:</span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-primary italic">Lungi Central</span>
               </div>
            </div>
         </div>
      </div>

      {selectedStudent && (
        <div className="card p-10 space-y-8 animate-in fade-in slide-in-from-top-4">
           <div className="flex items-center justify-between border-b border-border pb-6">
              <h3 className="text-sm font-black italic uppercase text-text-primary tracking-widest">Override Student Record</h3>
              <button onClick={() => setSelectedStudent(null)} className="text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-primary">Cancel Node Update</button>
           </div>
           
           <form onSubmit={saveStudent} className="grid md:grid-cols-2 gap-8">
              <div className="space-y-2">
                 <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Identity Name</label>
                 <input value={formState.name} onChange={(e) => setFormState({ ...formState, name: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" required />
              </div>
              <div className="space-y-2">
                 <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Communication Grid (Email)</label>
                 <input value={formState.email} onChange={(e) => setFormState({ ...formState, email: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-bold text-xs" required />
              </div>
              <div className="space-y-2">
                 <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Terminal Link (Phone)</label>
                 <input value={formState.phone} onChange={(e) => setFormState({ ...formState, phone: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-bold text-xs" />
              </div>
              <div className="space-y-2">
                 <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Access Protocol (Status)</label>
                 <select value={formState.status} onChange={(e) => setFormState({ ...formState, status: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-[10px] uppercase tracking-widest">
                    <option value="active">Active System Node</option>
                    <option value="suspended">Locked Grid</option>
                    <option value="deleted">Purge Scheduled</option>
                 </select>
              </div>
              <div className="md:col-span-2 flex justify-end gap-4 pt-4">
                 <button type="submit" className="btn-primary py-4 px-10 text-[10px] font-black uppercase tracking-widest shadow-xl shadow-primary/20">Commit Node Update</button>
              </div>
           </form>
        </div>
      )}

      {/* Grid List */}
      <div className="card overflow-hidden">
         <div className="overflow-x-auto">
            <table className="w-full border-collapse">
               <thead>
                  <tr className="bg-surface border-b border-border">
                     <th className="px-8 py-6 text-left text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Student Identity</th>
                     <th className="px-8 py-6 text-left text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Operational Status</th>
                     <th className="px-8 py-6 text-left text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">System Progress</th>
                     <th className="px-8 py-6 text-right text-[9px] font-black uppercase tracking-[0.2em] text-text-muted italic">Terminal Actions</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-border/40">
                  {loading ? (
                    <tr><td colSpan={4} className="px-8 py-12 text-center text-[10px] font-black uppercase tracking-widest text-text-muted animate-pulse italic">Accessing Grid Databases...</td></tr>
                  ) : filteredStudents.length === 0 ? (
                    <tr><td colSpan={4} className="px-8 py-12 text-center text-[10px] font-black uppercase tracking-widest text-text-muted italic">No System Nodes Found matching query</td></tr>
                  ) : (
                    filteredStudents.map((student) => (
                      <tr key={student._id} className="group hover:bg-foundation/40 transition-all">
                        <td className="px-8 py-6">
                           <div className="flex items-center gap-4">
                              <div className="w-10 h-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-black text-xs italic">
                                 {student.name.charAt(0)}
                              </div>
                              <div>
                                 <div className="text-xs font-black italic uppercase tracking-tightest text-text-primary group-hover:text-primary transition-colors">{student.name}</div>
                                 <div className="text-[9px] font-medium text-text-muted mt-1">{student.email}</div>
                              </div>
                           </div>
                        </td>
                        <td className="px-8 py-6">
                           <span className={`px-4 py-1 rounded-full text-[8px] font-black uppercase tracking-widest border ${student.status === 'active' ? 'bg-success/5 border-success/20 text-success' : 'bg-error/5 border-error/20 text-error'}`}>
                              {student.status}
                           </span>
                        </td>
                        <td className="px-8 py-6">
                           <div className="flex items-center gap-4">
                              <div className="flex-1 h-1 bg-border/20 rounded-full overflow-hidden min-w-[80px]">
                                 <div className="h-full bg-primary" style={{ width: student.progress }}></div>
                              </div>
                              <span className="text-[10px] font-black italic text-text-primary">{student.progress}</span>
                           </div>
                        </td>
                        <td className="px-8 py-6">
                           <div className="flex items-center justify-end gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => selectStudent(student)} className="p-2 bg-surface border border-border rounded-lg text-text-primary hover:border-primary hover:text-primary transition-all">
                                 <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
                              </button>
                              <button onClick={() => deleteStudent(student._id)} className="p-2 bg-surface border border-border rounded-lg text-text-muted hover:border-error hover:text-error transition-all">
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
