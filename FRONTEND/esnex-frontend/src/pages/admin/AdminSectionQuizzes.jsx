import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import API from "../../api/axios";

export default function AdminSectionQuizzes() {
  const [courses, setCourses] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [selectedSection, setSelectedSection] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [expandedCourses, setExpandedCourses] = useState(new Set());
  const [formState, setFormState] = useState({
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
  });
  const { searchTerm = "" } = useOutletContext() || {};

  const fetchCoursesAndQuizzes = async () => {
    setLoading(true);
    try {
      const [coursesRes, quizzesRes] = await Promise.all([
        API.get("/courses"),
        API.get("/quiz")
      ]);
      setCourses(coursesRes.data.courses || []);
      setQuizzes(quizzesRes.data.quizzes || []);
    } catch (err) {
      console.error(err);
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
    return courses.filter((course) =>
      course.title?.toLowerCase().includes(query) ||
      course._id?.toString().includes(query)
    );
  }, [searchTerm, courses]);

  const getSectionQuizzes = (courseId, sectionId) => {
    return quizzes.filter(quiz =>
      quiz.courseId === courseId &&
      quiz.courseSectionId === sectionId
    );
  };

  const handleCreateQuiz = async (event) => {
    event.preventDefault();
    if (!selectedCourse || !selectedSection) return;

    try {
      const quizData = {
        courseId: selectedCourse._id,
        sectionId: selectedSection._id,
        ...formState,
        duration: parseInt(formState.duration, 10),
        totalMarks: parseInt(formState.totalMarks, 10),
        passingScore: parseInt(formState.passingScore, 10),
        questionsCount: parseInt(formState.questionsCount, 10),
        availabilityDate: formState.availabilityDate ? new Date(formState.availabilityDate).toISOString() : null,
        closingDate: formState.closingDate ? new Date(formState.closingDate).toISOString() : null,
      };

      await API.post("/quiz/course-section", quizData);
      setShowCreateForm(false);
      setFormState({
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
      });
      fetchCoursesAndQuizzes();
    } catch (err) {
      console.error(err);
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
    setFormState({
      ...formState,
      title: `${section.title} Evaluation`,
    });
    setShowCreateForm(true);
  };

  return (
    <div className="space-y-8 pb-20 max-w-6xl mx-auto">
      {/* Page Header */}
      <div className="card p-8 bg-foundation/40 border-primary/20">
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
               <h2 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Section Evaluations</h2>
               <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2 italic">Managing Sequential Knowledge Validation Gates</p>
            </div>
            <div className="flex items-center gap-3">
               <div className="px-4 py-2 bg-surface border border-border rounded-lg">
                  <span className="text-[10px] font-black uppercase tracking-widest text-text-muted mr-3">Status:</span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-primary italic font-black">Authorized</span>
               </div>
            </div>
         </div>
      </div>

      {/* Main Grid */}
      <div className="grid lg:grid-cols-[1fr_350px] gap-8 items-start">
         <div className="space-y-6">
            {loading ? (
              <div className="card p-20 text-center space-y-4">
                 <div className="text-[10px] font-black uppercase tracking-widest text-text-muted animate-pulse italic">Scanning Sector Nodes...</div>
              </div>
            ) : filteredCourses.length === 0 ? (
              <div className="card p-20 text-center">
                 <div className="text-[10px] font-black uppercase tracking-widest text-text-muted italic">No Course Nodes Identified</div>
              </div>
            ) : (
              filteredCourses.map((course) => (
                <div key={course._id} className="card overflow-hidden group">
                   <div onClick={() => toggleCourseExpansion(course._id)} className="p-8 flex items-center justify-between cursor-pointer hover:bg-foundation/40 transition-all border-b border-border/40">
                      <div>
                         <h3 className="text-sm font-black italic uppercase text-text-primary tracking-tightest group-hover:text-primary transition-colors">{course.title}</h3>
                         <div className="text-[9px] font-black text-text-muted uppercase tracking-widest mt-1 italic">{course.sections?.length || 0} SECTOR MODULES</div>
                      </div>
                      <div className={`transform transition-transform duration-300 ${expandedCourses.has(course._id) ? 'rotate-180' : ''}`}>
                         <svg className="w-5 h-5 text-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                      </div>
                   </div>

                   {expandedCourses.has(course._id) && (
                     <div className="p-6 bg-surface/30 space-y-4">
                        {course.sections?.map((section) => {
                          const sectionQuizzes = getSectionQuizzes(course._id, section._id);
                          return (
                            <div key={section._id} className="p-6 bg-foundation border border-border rounded-2xl group/sec">
                               <div className="flex items-center justify-between mb-6">
                                  <div>
                                     <h4 className="text-[11px] font-black uppercase text-text-primary italic tracking-widest group-hover/sec:text-primary transition-colors">{section.title}</h4>
                                     <div className="text-[8px] font-black text-text-muted uppercase tracking-widest mt-1 italic">{section.lessons?.length || 0} Lessons • {sectionQuizzes.length} Evaluations</div>
                                  </div>
                                  <button onClick={() => openCreateForm(course, section)} className="px-4 py-2 bg-surface border border-border rounded-lg text-[9px] font-black uppercase text-text-primary hover:border-primary hover:text-primary transition-all shadow-sm">Inject Quiz</button>
                               </div>

                               <div className="space-y-2">
                                  {sectionQuizzes.length > 0 ? (
                                    sectionQuizzes.map((quiz) => (
                                      <div key={quiz._id} className="p-4 bg-surface border border-border/40 rounded-xl flex items-center justify-between group/quiz">
                                         <div className="flex items-center gap-4">
                                            <div className="w-1.5 h-1.5 rounded-full bg-primary/40"></div>
                                            <div>
                                               <div className="text-[10px] font-black uppercase text-text-primary italic tracking-tightest">{quiz.title}</div>
                                               <div className="text-[8px] font-black text-text-muted uppercase tracking-widest">{quiz.quizCategory} • {quiz.duration}M</div>
                                            </div>
                                         </div>
                                         <div className="flex items-center gap-4">
                                            <span className={`text-[8px] font-black uppercase tracking-widest ${quiz.status === 'published' ? 'text-success' : 'text-warning'}`}>{quiz.status}</span>
                                            <button className="p-2 text-text-muted hover:text-primary transition-colors opacity-0 group-quiz-hover:opacity-100">
                                               <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
                                            </button>
                                         </div>
                                      </div>
                                    ))
                                  ) : (
                                    <div className="text-[9px] font-black text-text-muted uppercase tracking-widest text-center py-4 italic border border-dashed border-border rounded-xl">Gate Unconfigured</div>
                                  )}
                               </div>
                            </div>
                          );
                        })}
                     </div>
                   )}
                </div>
              ))
            )}
         </div>

         {/* Logic Sidebar */}
         <div className="space-y-6 sticky top-8">
            <div className="card p-8 bg-surface/30 space-y-6">
               <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4">Evaluation Logic</h3>
               <div className="space-y-4">
                  {[
                    { title: 'Gate Protocol', desc: 'Section quizzes act as gates. Completion of all lessons is required before access.' },
                    { title: 'Question Source', desc: 'Questions are dynamically pulled from the configured bank path.' },
                    { title: 'Validation', desc: 'Automatic scoring and reporting upon submission.' }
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

      {/* Create Modal */}
      {showCreateForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-foundation/80 backdrop-blur-xl animate-in fade-in">
           <div className="card w-full max-w-2xl max-h-[90vh] overflow-y-auto p-12 space-y-10 relative border-primary/20">
              <div className="border-b border-border pb-8">
                 <h2 className="text-xl font-black italic uppercase text-text-primary tracking-tightest">Initialize Section Gate</h2>
                 <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2 italic">Target: {selectedSection?.title}</p>
              </div>

              <form onSubmit={handleCreateQuiz} className="space-y-8">
                 <div className="grid md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Evaluation Title</label>
                       <input value={formState.title} onChange={(e) => setFormState({ ...formState, title: e.target.value })} placeholder="e.g. MODULE 1 GATE" className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-black uppercase tracking-widest outline-none italic" required />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Quiz Sector</label>
                       <select value={formState.quizCategory} onChange={(e) => setFormState({ ...formState, quizCategory: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest outline-none italic">
                          <option value="quiz">Section Quiz</option>
                          <option value="mock-test">Mock Evaluation</option>
                          <option value="monthly-exam">Cycle Exam</option>
                       </select>
                    </div>
                 </div>

                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Protocol Brief</label>
                    <textarea value={formState.description} onChange={(e) => setFormState({ ...formState, description: e.target.value })} rows={3} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-xs font-medium outline-none focus:border-primary" />
                 </div>

                 <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Duration (m)</label>
                       <input type="number" value={formState.duration} onChange={(e) => setFormState({ ...formState, duration: e.target.value })} className="w-full px-4 py-4 bg-foundation border border-border rounded-xl text-xs font-black outline-none" required />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Total Marks</label>
                       <input type="number" value={formState.totalMarks} onChange={(e) => setFormState({ ...formState, totalMarks: e.target.value })} className="w-full px-4 py-4 bg-foundation border border-border rounded-xl text-xs font-black outline-none" required />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Pass %</label>
                       <input type="number" value={formState.passingScore} onChange={(e) => setFormState({ ...formState, passingScore: e.target.value })} className="w-full px-4 py-4 bg-foundation border border-border rounded-xl text-xs font-black outline-none" required />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Qty Qustns</label>
                       <input type="number" value={formState.questionsCount} onChange={(e) => setFormState({ ...formState, questionsCount: e.target.value })} className="w-full px-4 py-4 bg-foundation border border-border rounded-xl text-xs font-black outline-none" required />
                    </div>
                 </div>

                 <div className="grid md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Availability Uplink</label>
                       <input type="datetime-local" value={formState.availabilityDate} onChange={(e) => setFormState({ ...formState, availabilityDate: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black" />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Closing Deadline</label>
                       <input type="datetime-local" value={formState.closingDate} onChange={(e) => setFormState({ ...formState, closingDate: e.target.value })} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black" />
                    </div>
                 </div>

                 <div className="flex gap-4 pt-8 border-t border-border">
                    <button type="button" onClick={() => setShowCreateForm(false)} className="flex-1 py-5 bg-surface border border-border rounded-2xl text-[11px] font-black uppercase tracking-widest text-text-muted hover:text-text-primary transition-all italic">Abort</button>
                    <button type="submit" className="flex-1 btn-primary py-5 text-[11px] font-black uppercase tracking-[0.2em] italic shadow-2xl shadow-primary/30">Authorize Evaluation</button>
                 </div>
              </form>
           </div>
        </div>
      )}
    </div>
  );
}
