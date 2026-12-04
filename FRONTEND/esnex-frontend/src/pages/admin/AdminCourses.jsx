import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import API from "../../api/axios";
import { useWindowSize } from "./adminUtils";
import CourseBuilder from "./CourseBuilder";

export default function AdminCourses() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showBuilder, setShowBuilder] = useState(false);
  const [activeCourse, setActiveCourse] = useState(null);
  const [filterSubject, setFilterSubject] = useState("All Subjects");
  const [filterStatus, setFilterStatus] = useState("All Status");
  const { searchTerm = "" } = useOutletContext() || {};

  const fetchCourses = async () => {
    setLoading(true);
    try {
      const res = await API.get("/courses");
      setCourses(res.data.courses || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCourses();
  }, []);

  const filteredCourses = useMemo(() => {
    let filtered = [...courses];
    
    const query = searchTerm.trim().toLowerCase();
    if (query) {
      filtered = filtered.filter((course) =>
        course.title?.toLowerCase().includes(query) ||
        course.category?.toLowerCase().includes(query) ||
        course.subject?.toLowerCase().includes(query)
      );
    }

    if (filterSubject !== "All Subjects") {
      filtered = filtered.filter(c => c.subject === filterSubject);
    }

    if (filterStatus !== "All Status") {
      filtered = filtered.filter(c => c.status === filterStatus.toLowerCase());
    }

    return filtered;
  }, [searchTerm, courses, filterSubject, filterStatus]);

  const handleSaveCourse = async (courseData, payload) => {
    try {
      if (courseData._id && !courseData._id.startsWith("temp")) {
        // Use payload (FormData) even for PUT to support file uploads
        await API.put(`/courses/${courseData._id}`, payload);
      } else {
        await API.post("/courses", payload);
      }
      setShowBuilder(false);
      setActiveCourse(null);
      fetchCourses();
    } catch (err) {
      console.error("Save error:", err);
      throw err;
    }
  };

  const [viewStudentsId, setViewStudentsId] = useState(null);
  const [enrolledStudents, setEnrolledStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  const fetchEnrolledStudents = async (courseId) => {
    setLoadingStudents(true);
    setViewStudentsId(courseId); // Open modal immediately with loading state
    setEnrolledStudents([]);
    try {
      console.log(`[FRONTEND] Fetching students for course: ${courseId}`);
      const res = await API.get(`/courses/${courseId}/students`);
      console.log(`[FRONTEND] Received students:`, res.data);
      setEnrolledStudents(res.data.students || []);
    } catch (err) {
      console.error("Fetch students error:", err);
      const msg = err.response?.data?.details || err.response?.data?.message || err.message;
      alert(`FAILED TO LOAD STUDENTS: ${msg}`);
      setViewStudentsId(null);
    } finally {
      setLoadingStudents(false);
    }
  };

  const handleDuplicate = async (courseId) => {
    if (!confirm("Initialize curriculum duplication protocol?")) return;
    try {
      await API.post(`/courses/${courseId}/duplicate`);
      alert("Course duplicated successfully.");
      fetchCourses();
    } catch (err) {
      console.error("Duplicate error:", err);
      const msg = err.response?.data?.message || "Failed to duplicate course.";
      alert(`ERROR: ${msg}`);
    }
  };

  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async (courseId) => {
    setIsDeleting(true);
    try {
      console.log("Sending DELETE request for:", courseId);
      const res = await API.delete(`/courses/${courseId}`);
      console.log("Delete response:", res.data);
      alert(res.data.message || "Course deleted successfully.");
      setDeleteConfirmId(null);
      fetchCourses();
    } catch (err) {
      console.error("Delete error:", err);
      const msg = err.response?.data?.message || err.message || "Failed to delete course.";
      alert(`ERROR: ${msg}`);
    } finally {
      setIsDeleting(false);
    }
  };

  const subjects = ["All Subjects", ...new Set(courses.map(c => c.subject).filter(Boolean))];
  const statuses = ["All Status", "Draft", "Published", "Archived"];

  return (
    <div className="space-y-12 pb-20">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
        <div className="flex items-center gap-6">
          <div className="w-16 h-16 bg-foundation border border-border rounded-2xl flex items-center justify-center shadow-xl">
            <span className="text-3xl">📚</span>
          </div>
          <div>
            <h2 className="text-3xl font-black tracking-tightest italic uppercase text-text-primary">Curriculum Command</h2>
            <p className="text-[10px] text-text-muted italic mt-1 uppercase tracking-[0.3em] font-black">{filteredCourses.length} Learning Modules Live</p>
          </div>
        </div>
        <button 
          onClick={() => { setActiveCourse(null); setShowBuilder(true); }}
          className="btn-primary py-5 px-10 text-[11px] font-black uppercase tracking-[0.2em] shadow-2xl shadow-primary/30"
        >
          Initialize New Module
        </button>
      </div>

      {/* Filters Terminal */}
      <div className="card p-8 bg-foundation/30 flex flex-wrap items-center gap-8 border-primary/10">
        <div className="flex-1 min-w-[200px]">
           <label className="text-[9px] font-black uppercase tracking-widest text-text-muted mb-3 block ml-1">Subject Vector</label>
           <select value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)} className="w-full bg-surface border border-border rounded-xl px-6 py-3 font-black text-[10px] uppercase tracking-widest outline-none focus:border-primary">
              {subjects.map(s => <option key={s} value={s}>{s}</option>)}
           </select>
        </div>
        <div className="flex-1 min-w-[200px]">
           <label className="text-[9px] font-black uppercase tracking-widest text-text-muted mb-3 block ml-1">Status Protocol</label>
           <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="w-full bg-surface border border-border rounded-xl px-6 py-3 font-black text-[10px] uppercase tracking-widest outline-none focus:border-primary">
              {statuses.map(s => <option key={s} value={s}>{s}</option>)}
           </select>
        </div>
        <div className="flex items-end h-full pt-6">
           <button onClick={() => { setFilterSubject("All Subjects"); setFilterStatus("All Status"); }} className="text-[9px] font-black uppercase tracking-widest text-text-muted hover:text-text-primary underline decoration-dotted underline-offset-4 transition-colors">Reset Grid Filters</button>
        </div>
      </div>

      {/* Grid Display */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card h-96 animate-pulse bg-foundation/50"></div>
          ))
        ) : filteredCourses.length === 0 ? (
          <div className="col-span-full py-32 text-center">
             <span className="text-6xl opacity-10 mb-6 block">📡</span>
             <p className="text-[11px] font-black uppercase tracking-[0.4em] text-text-muted italic">No matching curriculum nodes identified</p>
          </div>
        ) : (
          filteredCourses.map((course) => (
            <div key={course._id} className="card group overflow-hidden hover:border-primary/40 transition-all duration-500">
               <div className="relative aspect-video overflow-hidden">
                  <img src={course.thumbnail || "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80"} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" alt={course.title} />
                  <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/40 to-transparent"></div>
                  <div className="absolute top-6 left-6">
                    <span className={`px-4 py-1.5 rounded-full text-[8px] font-black uppercase tracking-widest shadow-xl ${course.status === 'published' ? 'bg-success/10 text-success border border-success/20' : 'bg-warning/10 text-warning border border-warning/20'}`}>
                      {course.status}
                    </span>
                  </div>
                  <div className="absolute bottom-6 left-6 right-6">
                     <p className="text-[9px] font-black uppercase tracking-widest text-primary italic mb-1">{course.subject}</p>
                     <h3 className="text-lg font-black italic uppercase text-text-primary tracking-tightest leading-tight group-hover:text-primary transition-colors">{course.title}</h3>
                  </div>
               </div>
               <div className="p-8 space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                     <button 
                        onClick={() => fetchEnrolledStudents(course._id)}
                        className="p-4 bg-foundation rounded-2xl border border-border hover:border-primary/40 transition-all text-left group/stat"
                     >
                        <span className="text-[8px] font-black uppercase text-text-muted block mb-1 group-hover/stat:text-primary transition-colors">Students</span>
                        <span className="text-sm font-black italic text-text-primary">{course.students?.length || 0}</span>
                     </button>
                     <div className="p-4 bg-foundation rounded-2xl border border-border">
                        <span className="text-[8px] font-black uppercase text-text-muted block mb-1">Lessons</span>
                        <span className="text-sm font-black italic text-text-primary">{course.lectures || 0}</span>
                     </div>
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-border">
                     <span className="text-xl font-black italic text-text-primary">D{course.price || "0"}</span>
                     <div className="flex items-center gap-2">
                        <button onClick={() => window.open(`/course/${course._id}`, '_blank')} className="w-10 h-10 rounded-xl bg-surface border border-border flex items-center justify-center text-text-muted hover:text-success hover:border-success/40 transition-all shadow-sm">👁️</button>
                        <button onClick={() => { setActiveCourse(course); setShowBuilder(true); }} className="w-10 h-10 rounded-xl bg-surface border border-border flex items-center justify-center text-text-muted hover:text-primary hover:border-primary/40 transition-all shadow-sm">⚙️</button>
                        <button onClick={() => handleDuplicate(course._id)} className="w-10 h-10 rounded-xl bg-surface border border-border flex items-center justify-center text-text-muted hover:text-secondary hover:border-secondary/40 transition-all shadow-sm">👯</button>
                        <button onClick={() => setDeleteConfirmId(course._id)} className="w-10 h-10 rounded-xl bg-surface border border-border flex items-center justify-center text-text-muted hover:text-error hover:border-error/40 transition-all shadow-sm">🗑️</button>
                     </div>
                  </div>
               </div>
            </div>
          ))
        )}
      </div>

      {showBuilder && (
        <CourseBuilder 
          course={activeCourse} 
          onSave={handleSaveCourse} 
          onCancel={() => setShowBuilder(false)} 
        />
      )}

      {viewStudentsId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
           <div className="absolute inset-0 bg-surface/80 backdrop-blur-xl" onClick={() => setViewStudentsId(null)}></div>
           <div className="relative w-full max-w-4xl bg-foundation border border-border rounded-[32px] shadow-2xl flex flex-col max-h-[80vh] overflow-hidden animate-in zoom-in-95 duration-300">
              <div className="p-8 border-b border-border flex items-center justify-between bg-surface/50">
                 <div>
                    <h3 className="text-xl font-black italic uppercase tracking-tightest text-text-primary">Enrolled Students</h3>
                    <p className="text-[10px] font-black text-text-muted uppercase tracking-widest mt-1">Course ID: {viewStudentsId}</p>
                 </div>
                 <button onClick={() => setViewStudentsId(null)} className="w-10 h-10 rounded-full hover:bg-surface border border-transparent hover:border-border flex items-center justify-center transition-all">✕</button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-8">
                 {loadingStudents ? (
                    <div className="py-20 text-center animate-pulse">
                       <p className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic">Accessing Student Matrix...</p>
                    </div>
                 ) : enrolledStudents.length === 0 ? (
                    <div className="py-20 text-center border-2 border-dashed border-border rounded-3xl">
                       <p className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic">No students currently enrolled</p>
                    </div>
                 ) : (
                    <div className="grid gap-4">
                       {enrolledStudents.map((student) => (
                          <div key={student._id} className="p-6 bg-surface border border-border rounded-2xl flex items-center justify-between hover:border-primary/40 transition-all group">
                             <div className="flex items-center gap-6">
                                <div className="w-12 h-12 rounded-2xl bg-foundation border border-border flex items-center justify-center text-text-primary font-black italic text-lg shadow-sm group-hover:text-primary transition-colors">
                                   {student.name?.charAt(0) || "S"}
                                </div>
                                <div>
                                   <div className="text-sm font-black italic uppercase text-text-primary tracking-tightest">{student.name}</div>
                                   <div className="text-[10px] text-text-muted font-medium mt-0.5">{student.email}</div>
                                   <div className="flex items-center gap-3 mt-2">
                                      <span className={`px-2 py-0.5 rounded-md text-[8px] font-black uppercase tracking-widest ${student.paymentStatus === 'paid' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>
                                         {student.paymentStatus}
                                      </span>
                                      <span className="text-[8px] font-black uppercase tracking-widest text-text-muted italic">
                                         Enrolled: {new Date(student.enrolledAt).toLocaleDateString()}
                                      </span>
                                   </div>
                                </div>
                             </div>
                             <div className="flex flex-col items-end gap-2">
                                <span className="text-[10px] font-black italic text-text-primary uppercase tracking-widest">{student.progress}% COMPLETED</span>
                                <div className="w-32 h-1 bg-foundation rounded-full overflow-hidden">
                                   <div className="h-full bg-primary" style={{ width: `${student.progress}%` }}></div>
                                </div>
                             </div>
                          </div>
                       ))}
                    </div>
                 )}
              </div>
              
              <div className="p-8 bg-surface/50 border-t border-border flex justify-end">
                 <button onClick={() => setViewStudentsId(null)} className="btn-primary py-4 px-10 text-[10px] font-black uppercase tracking-widest">Close Registry</button>
              </div>
           </div>
        </div>
      )}

      {deleteConfirmId && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-6">
           <div className="absolute inset-0 bg-surface/90 backdrop-blur-xl" onClick={() => !isDeleting && setDeleteConfirmId(null)}></div>
           <div className="relative w-full max-w-md bg-foundation border border-error/20 rounded-[40px] shadow-2xl p-10 space-y-8 animate-in zoom-in-95 duration-300">
              <div className="text-center space-y-4">
                 <div className="w-20 h-20 bg-error/10 rounded-full flex items-center justify-center mx-auto border border-error/20">
                    <span className="text-4xl">⚠️</span>
                 </div>
                 <h3 className="text-2xl font-black italic uppercase tracking-tightest text-text-primary">Confirm Deletion</h3>
                 <p className="text-xs text-text-muted leading-relaxed italic">This permanently deletes the course, student enrollments, progress, and course assessment attempts. Payment records are retained for audit purposes.</p>
              </div>
              <div className="flex flex-col gap-3">
                 <button 
                    disabled={isDeleting}
                    onClick={() => handleDelete(deleteConfirmId)} 
                    className="w-full py-5 bg-error text-white rounded-2xl font-black uppercase tracking-widest text-[11px] shadow-2xl shadow-error/30 hover:bg-error/90 active:scale-95 transition-all disabled:opacity-50"
                 >
                    {isDeleting ? 'Deleting Course...' : 'Confirm Permanent Delete'}
                 </button>
                 <button 
                    disabled={isDeleting}
                    onClick={() => setDeleteConfirmId(null)} 
                    className="w-full py-5 bg-surface border border-border rounded-2xl font-black uppercase tracking-widest text-[11px] hover:bg-foundation active:scale-95 transition-all disabled:opacity-50"
                 >
                    Cancel Action
                 </button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
}
