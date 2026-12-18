import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import toast from "react-hot-toast";
import { ChevronDown, Plus, Edit2, BookOpen, ShieldCheck, Layers, CheckCircle2 } from "lucide-react";
import API from "../../api/axios";

const EMPTY_FORM = {
  title: "",
  description: "",
  duration: "30",
  totalMarks: "20",
  passingScore: "50",
  quizCategory: "quiz",
  questionsCount: "10",
  bankPath: "",
  availabilityDate: "",
  closingDate: "",
};

export default function AdminSectionQuizzes() {
  const [courses, setCourses] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [selectedSection, setSelectedSection] = useState(null);
  const [editingQuizId, setEditingQuizId] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [expandedCourses, setExpandedCourses] = useState(new Set());
  const [formState, setFormState] = useState(EMPTY_FORM);
  const { searchTerm = "" } = useOutletContext() || {};

  const fetchCoursesAndQuizzes = async () => {
    setLoading(true);
    try {
      const [coursesRes, quizzesRes] = await Promise.all([
        API.get("/courses"),
        API.get("/quizzes"),
      ]);
      setCourses(coursesRes.data.courses || []);
      setQuizzes(quizzesRes.data.quizzes || []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load courses and section quizzes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCoursesAndQuizzes();
  }, []);

  const filteredCourses = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return courses;
    return courses.filter(
      (course) =>
        course.title?.toLowerCase().includes(query) ||
        course.subject?.toLowerCase().includes(query) ||
        course._id?.toString().includes(query)
    );
  }, [searchTerm, courses]);

  const getSectionQuizzes = (courseId, sectionId) => {
    return quizzes.filter(
      (quiz) =>
        String(quiz.courseId) === String(courseId) &&
        String(quiz.courseSectionId) === String(sectionId)
    );
  };

  const handleSaveQuiz = async (event) => {
    event.preventDefault();
    if (!selectedCourse || !selectedSection) return;

    setSaving(true);
    try {
      const quizData = {
        courseId: selectedCourse._id,
        sectionId: selectedSection._id,
        ...formState,
        duration: parseInt(formState.duration, 10) || 30,
        totalMarks: parseInt(formState.totalMarks, 10) || 20,
        passingScore: parseInt(formState.passingScore, 10) || 50,
        questionsCount: parseInt(formState.questionsCount, 10) || 10,
        availabilityDate: formState.availabilityDate
          ? new Date(formState.availabilityDate).toISOString()
          : null,
        closingDate: formState.closingDate
          ? new Date(formState.closingDate).toISOString()
          : null,
      };

      if (editingQuizId) {
        await API.put(`/quizzes/${editingQuizId}`, quizData);
        toast.success("Section quiz updated");
      } else {
        await API.post("/quizzes/course-section", quizData);
        toast.success("Section quiz created");
      }

      setShowCreateForm(false);
      setEditingQuizId(null);
      setFormState(EMPTY_FORM);
      fetchCoursesAndQuizzes();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || "Failed to save section quiz");
    } finally {
      setSaving(false);
    }
  };

  const toggleCourseExpansion = (courseId) => {
    setExpandedCourses((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(courseId)) newSet.delete(courseId);
      else newSet.add(courseId);
      return newSet;
    });
  };

  const openCreateForm = (course, section) => {
    setSelectedCourse(course);
    setSelectedSection(section);
    setEditingQuizId(null);
    setFormState({
      ...EMPTY_FORM,
      title: `${section.title} Quiz`,
    });
    setShowCreateForm(true);
  };

  const openEditForm = (course, section, quiz) => {
    setSelectedCourse(course);
    setSelectedSection(section);
    setEditingQuizId(quiz._id);
    setFormState({
      title: quiz.title || "",
      description: quiz.description || "",
      duration: String(quiz.duration || 30),
      totalMarks: String(quiz.totalMarks || 20),
      passingScore: String(quiz.passingScore || 50),
      quizCategory: quiz.quizCategory || "quiz",
      questionsCount: String(quiz.questionsCount || quiz.questions?.length || 10),
      bankPath: quiz.bankPath || "",
      availabilityDate: quiz.availabilityDate
        ? new Date(quiz.availabilityDate).toISOString().slice(0, 16)
        : "",
      closingDate: quiz.closingDate
        ? new Date(quiz.closingDate).toISOString().slice(0, 16)
        : "",
    });
    setShowCreateForm(true);
  };

  return (
    <div className="space-y-8 pb-20 max-w-6xl mx-auto">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white tracking-tight">
              Section Quizzes
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Assign and manage lesson-gate quizzes for each course module.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="px-3.5 py-2 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-[#082B59] dark:text-white">
              {courses.length} Courses • {quizzes.length} Quizzes
            </span>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
        <div className="space-y-4">
          {loading ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-16 text-center space-y-3">
              <div className="w-8 h-8 border-4 border-[#082B59] dark:border-[#08B7B0] border-t-transparent rounded-full animate-spin mx-auto" />
              <div className="text-xs font-semibold text-slate-500">Loading courses...</div>
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-16 text-center">
              <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <div className="text-sm font-bold text-[#082B59] dark:text-white">
                No matching courses found
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Try adjusting your search query or add a course first.
              </p>
            </div>
          ) : (
            filteredCourses.map((course) => {
              const isExpanded = expandedCourses.has(course._id);
              return (
                <div
                  key={course._id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => toggleCourseExpansion(course._id)}
                    className="w-full p-6 flex items-center justify-between text-left hover:bg-[#F4F7FB]/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div>
                      <h3 className="text-base font-bold text-[#082B59] dark:text-white">
                        {course.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                        {course.subject} • {course.sections?.length || 0} sections
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-5 h-5 text-slate-400 transition-transform duration-200 ${
                        isExpanded ? "rotate-180 text-[#08B7B0]" : ""
                      }`}
                    />
                  </button>

                  {isExpanded && (
                    <div className="p-6 pt-2 bg-[#F4F7FB]/60 dark:bg-slate-950/30 border-t border-slate-100 dark:border-slate-800 space-y-4">
                      {!course.sections || course.sections.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4 text-center">
                          No sections added to this course yet.
                        </p>
                      ) : (
                        course.sections.map((section) => {
                          const sectionQuizzes = getSectionQuizzes(course._id, section._id);
                          return (
                            <div
                              key={section._id}
                              className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                                <div>
                                  <h4 className="text-sm font-bold text-[#082B59] dark:text-white">
                                    {section.title}
                                  </h4>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                    {section.lessons?.length || 0} lessons • {sectionQuizzes.length}{" "}
                                    {sectionQuizzes.length === 1 ? "quiz" : "quizzes"}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openCreateForm(course, section)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#08B7B0]/10 text-[#067D78] dark:text-[#08B7B0] border border-[#08B7B0]/30 rounded-lg text-xs font-bold hover:bg-[#08B7B0] hover:text-white transition-colors"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Add Section Quiz
                                </button>
                              </div>

                              <div className="space-y-2">
                                {sectionQuizzes.length > 0 ? (
                                  sectionQuizzes.map((quiz) => (
                                    <div
                                      key={quiz._id}
                                      className="p-3.5 bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 rounded-xl flex items-center justify-between group/quiz"
                                    >
                                      <div>
                                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                                          {quiz.title}
                                        </div>
                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                          {quiz.quizCategory} • {quiz.duration} mins • Pass{" "}
                                          {quiz.passingScore || 50}%
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-3">
                                        <span
                                          className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-md ${
                                            quiz.status === "published"
                                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                              : "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                                          }`}
                                        >
                                          {quiz.status || "published"}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => openEditForm(course, section, quiz)}
                                          className="p-1.5 text-slate-400 hover:text-[#082B59] dark:hover:text-[#08B7B0] transition-colors opacity-80 group-hover/quiz:opacity-100"
                                          title="Edit quiz"
                                        >
                                          <Edit2 className="w-4 h-4" />
                                        </button>
                                      </div>
                                    </div>
                                  ))
                                ) : (
                                  <div className="text-xs text-slate-400 text-center py-4 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                                    No quiz configured for this section yet.
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Guidance Sidebar */}
        <div className="space-y-4 lg:sticky lg:top-8">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#082B59] dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">
              How Section Quizzes Work
            </h3>
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-[#08B7B0] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Lesson Progression Gate
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Students unlock section quizzes after completing the lessons in that section.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Layers className="w-4 h-4 text-[#08B7B0] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Dynamic Question Bank
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Questions are drawn automatically from the configured course subject bank.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-[#08B7B0] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Instant Grading
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Scores and pass thresholds are computed automatically upon submission.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {showCreateForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6 shadow-2xl">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
              <h2 className="text-xl font-extrabold text-[#082B59] dark:text-white">
                {editingQuizId ? "Edit Section Quiz" : "Create Section Quiz"}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {selectedCourse?.title} — {selectedSection?.title}
              </p>
            </div>

            <form onSubmit={handleSaveQuiz} className="space-y-5">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Quiz Title
                  </label>
                  <input
                    value={formState.title}
                    onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                    placeholder="e.g. Module 1 Quiz"
                    className="input-field"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Quiz Category
                  </label>
                  <select
                    value={formState.quizCategory}
                    onChange={(e) => setFormState({ ...formState, quizCategory: e.target.value })}
                    className="input-field"
                  >
                    <option value="quiz">Section Quiz</option>
                    <option value="mock-test">Mock Test</option>
                    <option value="monthly-exam">Monthly Exam</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Description / Instructions
                </label>
                <textarea
                  value={formState.description}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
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
                    value={formState.duration}
                    onChange={(e) => setFormState({ ...formState, duration: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Total Marks
                  </label>
                  <input
                    type="number"
                    value={formState.totalMarks}
                    onChange={(e) => setFormState({ ...formState, totalMarks: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Pass %
                  </label>
                  <input
                    type="number"
                    value={formState.passingScore}
                    onChange={(e) => setFormState({ ...formState, passingScore: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Questions
                  </label>
                  <input
                    type="number"
                    value={formState.questionsCount}
                    onChange={(e) => setFormState({ ...formState, questionsCount: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Opens At
                  </label>
                  <input
                    type="datetime-local"
                    value={formState.availabilityDate}
                    onChange={(e) =>
                      setFormState({ ...formState, availabilityDate: e.target.value })
                    }
                    className="input-field"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Closes At
                  </label>
                  <input
                    type="datetime-local"
                    value={formState.closingDate}
                    onChange={(e) => setFormState({ ...formState, closingDate: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateForm(false);
                    setEditingQuizId(null);
                  }}
                  className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 btn-primary py-3 text-sm font-bold"
                >
                  {saving ? "Saving..." : editingQuizId ? "Save Changes" : "Create Quiz"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
