import { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { BookOpen, Copy, Eye, Plus, Settings, Trash2, Users, X } from "lucide-react";
import toast from "react-hot-toast";
import API from "../../api/axios";
import CourseBuilder from "./CourseBuilder";
import { getSubjectMeta, resolveMediaUrl } from "../../utils/subjectAssets";

export default function AdminCourses() {
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showBuilder, setShowBuilder] = useState(false);
  const [activeCourse, setActiveCourse] = useState(null);
  const [filterSubject, setFilterSubject] = useState("All Subjects");
  const [filterStatus, setFilterStatus] = useState("All Status");
  const { searchTerm = "" } = useOutletContext() || {};

  const [viewStudentsId, setViewStudentsId] = useState(null);
  const [enrolledStudents, setEnrolledStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  const [duplicateTarget, setDuplicateTarget] = useState(null);
  const [duplicating, setDuplicating] = useState(false);

  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchCourses = async () => {
    setLoading(true);
    try {
      const res = await API.get("/courses");
      setCourses(res.data?.courses || []);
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
      filtered = filtered.filter(
        (course) =>
          course.title?.toLowerCase().includes(query) ||
          course.category?.toLowerCase().includes(query) ||
          course.subject?.toLowerCase().includes(query)
      );
    }

    if (filterSubject !== "All Subjects") {
      filtered = filtered.filter((c) => c.subject === filterSubject);
    }

    if (filterStatus !== "All Status") {
      filtered = filtered.filter((c) => c.status === filterStatus.toLowerCase());
    }

    return filtered;
  }, [searchTerm, courses, filterSubject, filterStatus]);

  const handleSaveCourse = async (courseData, payload) => {
    if (courseData._id && !courseData._id.startsWith("temp")) {
      await API.put(`/courses/${courseData._id}`, payload);
      toast.success("Course updated successfully");
    } else {
      await API.post("/courses", payload);
      toast.success("Course created successfully");
    }
    setShowBuilder(false);
    setActiveCourse(null);
    fetchCourses();
  };

  const fetchEnrolledStudents = async (courseId) => {
    setLoadingStudents(true);
    setViewStudentsId(courseId);
    setEnrolledStudents([]);
    try {
      const res = await API.get(`/courses/${courseId}/students`);
      setEnrolledStudents(res.data?.students || []);
    } catch (err) {
      console.error("Fetch students error:", err);
      const msg = err.response?.data?.details || err.response?.data?.message || err.message;
      toast.error(`Failed to load enrolled students: ${msg}`);
      setViewStudentsId(null);
    } finally {
      setLoadingStudents(false);
    }
  };

  const confirmDuplicate = async () => {
    if (!duplicateTarget?._id) return;
    setDuplicating(true);
    try {
      await API.post(`/courses/${duplicateTarget._id}/duplicate`);
      toast.success("Course duplicated successfully");
      setDuplicateTarget(null);
      fetchCourses();
    } catch (err) {
      console.error("Duplicate error:", err);
      toast.error(err.response?.data?.message || "Failed to duplicate course");
    } finally {
      setDuplicating(false);
    }
  };

  const handleDelete = async (courseId) => {
    setIsDeleting(true);
    try {
      const res = await API.delete(`/courses/${courseId}`);
      toast.success(res.data?.message || "Course deleted successfully");
      setDeleteConfirmId(null);
      fetchCourses();
    } catch (err) {
      console.error("Delete error:", err);
      toast.error(err.response?.data?.message || err.message || "Failed to delete course");
    } finally {
      setIsDeleting(false);
    }
  };

  const subjects = ["All Subjects", ...new Set(courses.map((c) => c.subject).filter(Boolean))];
  const statuses = ["All Status", "Draft", "Published", "Archived"];

  return (
    <div className="space-y-6 pb-16">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#082B59]/10 text-[#082B59] dark:bg-[#08B7B0]/20 dark:text-[#08B7B0] flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#082B59] dark:text-white">Course Catalog</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {filteredCourses.length} course(s) available
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setActiveCourse(null);
            setShowBuilder(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#082B59] hover:bg-[#0E3D7A] text-white text-sm font-bold transition-colors"
        >
          <Plus className="w-4 h-4" />
          Create Course
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[200px] space-y-1.5">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Subject
          </label>
          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
          >
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1 min-w-[200px] space-y-1.5">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Status
          </label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => {
            setFilterSubject("All Subjects");
            setFilterStatus("All Status");
          }}
          className="px-4 py-2.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-[#08B7B0]"
        >
          Reset Filters
        </button>
      </div>

      {/* Course Grid */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))
        ) : filteredCourses.length === 0 ? (
          <div className="col-span-full py-20 text-center bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-500">No courses match your filters.</p>
          </div>
        ) : (
          filteredCourses.map((course) => {
            const subjectMeta = getSubjectMeta(course.subject || course.title);
            const coverImage = resolveMediaUrl(course.thumbnail, subjectMeta.image);
            return (
              <div
                key={course._id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:border-[#08B7B0] transition-all flex flex-col"
              >
                <div className="relative h-44 bg-[#082B59] overflow-hidden">
                  <img
                    src={coverImage}
                    className="w-full h-full object-cover"
                    alt={course.title}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#082B59]/90 via-[#082B59]/25 to-transparent" />
                  <span
                    className={`absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize ${
                      course.status === "published"
                        ? "bg-emerald-500 text-white"
                        : "bg-[#F5B82E] text-[#082B59]"
                    }`}
                  >
                    {course.status || "draft"}
                  </span>
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <p className="text-xs font-semibold text-[#08B7B0]">{course.subject}</p>
                    <h3 className="text-base font-bold leading-snug line-clamp-1">
                      {course.title}
                    </h3>
                  </div>
                </div>

                <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => fetchEnrolledStudents(course._id)}
                      className="p-3 bg-[#F4F7FB] dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#08B7B0] text-left transition-colors"
                    >
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#08B7B0]" />
                        Students
                      </span>
                      <span className="text-base font-bold text-[#082B59] dark:text-white tabular-nums">
                        {course.students?.length || 0}
                      </span>
                    </button>
                    <div className="p-3 bg-[#F4F7FB] dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                      <span className="text-xs text-slate-500 block">Lessons</span>
                      <span className="text-base font-bold text-[#082B59] dark:text-white tabular-nums">
                        {course.lectures || 0}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-lg font-extrabold text-[#082B59] dark:text-white tabular-nums">
                      {course.isFree || Number(course.price || 0) === 0
                        ? "Free"
                        : `D${Number(course.price).toLocaleString("en-US")}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => navigate(`/course/${course._id}`)}
                        className="p-2 rounded-lg bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#08B7B0]"
                        title="View course"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCourse(course);
                          setShowBuilder(true);
                        }}
                        className="p-2 rounded-lg bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#082B59]"
                        title="Edit course"
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDuplicateTarget(course)}
                        className="p-2 rounded-lg bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#08B7B0]"
                        title="Duplicate course"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(course._id)}
                        className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white"
                        title="Delete course"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {showBuilder && (
        <CourseBuilder
          course={activeCourse}
          onSave={handleSaveCourse}
          onCancel={() => setShowBuilder(false)}
        />
      )}

      {/* Enrolled Students Modal */}
      {viewStudentsId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[82vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                  Enrolled Students
                </h3>
                <p className="text-xs text-slate-500">Course ID: {viewStudentsId}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewStudentsId(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingStudents ? (
                <p className="py-12 text-center text-sm text-slate-500">
                  Loading enrolled students...
                </p>
              ) : enrolledStudents.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                  <p className="text-sm text-slate-500">No students currently enrolled.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {enrolledStudents.map((student) => (
                    <div
                      key={student._id}
                      className="p-4 bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#082B59]/10 text-[#082B59] dark:bg-[#08B7B0]/20 dark:text-[#08B7B0] font-bold flex items-center justify-center">
                          {student.name?.charAt(0)?.toUpperCase() || "S"}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            {student.name}
                          </p>
                          <p className="text-xs text-slate-500">{student.email}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                            {student.paymentStatus} • Enrolled{" "}
                            {new Date(student.enrolledAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold text-[#082B59] dark:text-[#08B7B0] tabular-nums">
                          {student.progress}% completed
                        </p>
                        <div className="w-28 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden mt-1.5">
                          <div
                            className="h-full bg-[#08B7B0]"
                            style={{ width: `${student.progress}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Confirmation Modal */}
      {duplicateTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#082B59] dark:text-white">Duplicate Course?</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Create a duplicate draft copy of <span className="font-bold">{duplicateTarget.title}</span>?
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDuplicateTarget(null)}
                disabled={duplicating}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDuplicate}
                disabled={duplicating}
                className="flex-1 py-2.5 rounded-xl bg-[#082B59] hover:bg-[#0E3D7A] text-white text-sm font-semibold disabled:opacity-60"
              >
                {duplicating ? "Duplicating..." : "Duplicate"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Delete Course?</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              This permanently deletes the course, student enrollments, and course progress. Payment records are retained for accounting audit purposes.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => handleDelete(deleteConfirmId)}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {isDeleting ? "Deleting..." : "Delete Course"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
