import { useEffect, useMemo, useState, useContext, useRef } from "react";
import { useLocation, useNavigate, useParams, Link } from "react-router-dom";
import API from "../api/axios";
import toast from "react-hot-toast";
import { AuthContext } from "../context/AuthContext";
import { isLoggedIn } from "../utils/auth";

const isYouTubeUrl = (url) => {
  if (!url) return false;
  return /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/))([A-Za-z0-9_-]{11})/.test(url);
};

const getYouTubeEmbedUrl = (url) => {
  if (!isYouTubeUrl(url)) return "";
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/))([A-Za-z0-9_-]{11})/);
  const videoId = match?.[1];
  if (!videoId) return "";
  const params = new URLSearchParams({
    rel: "0",
    modestbranding: "1",
    controls: "1",
    fs: "1",
    origin: typeof window !== "undefined" ? window.location.origin : "",
  });
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
};

const isVimeoUrl = (url) => {
  if (!url) return false;
  return /(?:vimeo\.com\/(?:channels\/[\w]+\/|groups\/[\w]+\/videos\/|video\/)?)(\d+)/.test(url);
};

const getVimeoEmbedUrl = (url) => {
  if (!isVimeoUrl(url)) return "";
  const match = url.match(/(?:vimeo\.com\/(?:channels\/[\w]+\/|groups\/[\w]+\/videos\/|video\/)?)(\d+)/);
  const videoId = match?.[1];
  if (!videoId) return "";
  return `https://player.vimeo.com/video/${videoId}`;
};

const getStreamableVideoUrl = (url) => {
  if (!url) return "";
  if (isYouTubeUrl(url) || isVimeoUrl(url)) return "";
  return url;
};

export default function CourseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useContext(AuthContext);

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [progressData, setProgressData] = useState({ enrolled: false, progress: { completedLessons: [] } });
  const [selectedSection, setSelectedSection] = useState(0);
  const [selectedLesson, setSelectedLesson] = useState(0);
  const [activeTab, setActiveTab] = useState("overview"); // overview, resources, instructor
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const videoRef = useRef(null);

  const courseSections = useMemo(() => {
    if (course?.sections?.length > 0) return course.sections;
    if (course?.videos?.length > 0) return [{ title: "Lessons", lessons: course.videos }];
    return [];
  }, [course]);

  const selectedVideo = useMemo(() => {
    const section = courseSections[selectedSection];
    if (!section) return null;
    const lessons = section.lessons ?? section.videos ?? [];
    return lessons[selectedLesson] || null;
  }, [courseSections, selectedSection, selectedLesson]);

  const completedMap = useMemo(() => {
    const map = {};
    progressData.progress?.completedLessons?.forEach((item) => {
      map[`${item.sectionIndex}:${item.lessonIndex}`] = true;
    });
    return map;
  }, [progressData.progress]);

  const currentLessonKey = `${selectedSection}:${selectedLesson}`;
  const isCurrentLessonCompleted = completedMap[currentLessonKey];

  const fetchCourse = async (enrolled = false) => {
    try {
      const userRole = user?.roleString || user?.role || JSON.parse(localStorage.getItem("user") || "{}")?.roleString || JSON.parse(localStorage.getItem("user") || "{}")?.role;
      const isAdmin = userRole === 'admin' || userRole === 'super-admin' || userRole === 'lecturer';
      
      const endpoint = (enrolled || isAdmin) ? `/courses/${id}/content` : `/courses/${id}`;
      console.log(`[DEBUG-FETCH] enrolled=${enrolled}, isAdmin=${isAdmin}, userRole=${userRole}, endpoint=${endpoint}`);
      const res = await API.get(endpoint);
      // Backend returns { course: ... } for /content and just the course object for public /:id
      setCourse(res.data.course || res.data);
    } catch (err) {
      console.error("Course fetch error", err);
      if (enrolled) {
        // Fallback to public if /content fails
        try {
          const publicRes = await API.get(`/courses/${id}`);
          setCourse(publicRes.data);
        } catch (e) {
          toast.error("Unable to load course details.");
        }
      } else {
        toast.error("Unable to load course details.");
      }
    }
  };

  const fetchProgress = async () => {
    if (!isLoggedIn()) return null;
    try {
      const res = await API.get(`/enrollments/progress/${id}`);
      setProgressData(res.data);
      return res.data;
    } catch (err) {
      console.error("Progress fetch error", err);
      return null;
    }
  };

  useEffect(() => {
    const load = async () => {
      setSelectedSection(0);
      setSelectedLesson(0);
      setLoading(true);
      
      let prog = null;
      if (isLoggedIn()) {
        prog = await fetchProgress();
      }
      
      await fetchCourse(prog?.enrolled);
      setLoading(false);
    };
    load();
  }, [id]);

  // Intelligent selection: If current section is empty, jump to first valid content
  useEffect(() => {
    if (course && courseSections.length > 0) {
      const section = courseSections[selectedSection];
      if (!section) return;

      const lessons = section.lessons ?? section.videos ?? [];
      const hasLessons = lessons.length > 0;
      const hasQuiz = section.quizzes?.some(q => q.isActive);

      // If current view is empty (no lesson at selected index and no quiz view triggered)
      if (!lessons[selectedLesson] && !(!hasLessons && hasQuiz)) {
        // Find first section with ANY content
        const firstValidIdx = courseSections.findIndex(s => 
          (s.lessons?.length > 0 || s.videos?.length > 0) || s.quizzes?.some(q => q.isActive)
        );
        
        if (firstValidIdx !== -1 && firstValidIdx !== selectedSection) {
          setSelectedSection(firstValidIdx);
          setSelectedLesson(0);
        }
      }
    }
  }, [course, courseSections, selectedSection, selectedLesson]);

  // Share context with AI Assistant
  useEffect(() => {
    if (course) {
      window.dispatchEvent(new CustomEvent('update-ai-assistant-context', {
        detail: { courseId: id, sectionIndex: selectedSection, lessonIndex: selectedLesson }
      }));
    }
  }, [id, selectedSection, selectedLesson, course]);

  const isExpired = progressData.accessStatus === "expired" || (progressData.validUntil && new Date(progressData.validUntil) < new Date());
  const hasFullAccess = progressData.enrolled && progressData.accessType === "full" && !isExpired;
  const isCourseFree = course?.isFree || !course?.price || Number(course.price) === 0;
  const isFreeSection = selectedSection === 0;
  
  const userRole = user?.roleString || user?.role || JSON.parse(localStorage.getItem("user") || "{}")?.roleString || JSON.parse(localStorage.getItem("user") || "{}")?.role;
  const isAdmin = userRole === 'admin' || userRole === 'super-admin' || userRole === 'lecturer';
  
  const canWatchCurrent = hasFullAccess || isFreeSection || isCourseFree || isAdmin;

  const currentVideo = selectedVideo;
  const currentSection = courseSections[selectedSection];
  const sectionHasQuiz = currentSection?.quizzes?.some(q => q.isActive);
  const sectionHasLessons = (currentSection?.lessons?.length > 0) || (currentSection?.videos?.length > 0);

  const youtubeUrl = getYouTubeEmbedUrl(currentVideo?.videoUrl || currentVideo?.url);
  const nativeUrl = getStreamableVideoUrl(currentVideo?.videoUrl || currentVideo?.url);

  useEffect(() => {
    // Media player state is updated via standard react state flow
  }, [course, currentVideo, youtubeUrl, nativeUrl, canWatchCurrent, sectionHasLessons, sectionHasQuiz]);

  const markLessonCompleted = async (completed = true) => {
    if (!isLoggedIn()) {
        navigate("/login");
        return;
    }
    // For free courses, we can auto-enroll on progress update in the backend.
    // So we just need to ensure they are logged in.
    try {
      const res = await API.put(`/enrollments/progress/${id}`, {
        sectionIndex: selectedSection,
        lessonIndex: selectedLesson,
        completed,
      });
      setProgressData(res.data);
      if (completed) toast.success("Progress saved.");
    } catch (err) {
      toast.error("Failed to save progress.");
    }
  };

  const goToNextLesson = () => {
    const section = courseSections[selectedSection];
    const lessons = section?.lessons ?? section?.videos ?? [];
    
    if (selectedLesson + 1 < lessons.length) {
      handleSelectLesson(selectedSection, selectedLesson + 1);
    } else {
      // Find the next section that has lessons
      let nextSectionIdx = selectedSection + 1;
      while (nextSectionIdx < courseSections.length) {
        const nextLessons = courseSections[nextSectionIdx].lessons ?? courseSections[nextSectionIdx].videos ?? [];
        if (nextLessons.length > 0) {
          handleSelectLesson(nextSectionIdx, 0);
          return;
        }
        // If it's an empty section but has a quiz, we can still navigate to it
        if (courseSections[nextSectionIdx].quizzes?.some(q => q.isActive)) {
          setSelectedSection(nextSectionIdx);
          setSelectedLesson(0);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        nextSectionIdx++;
      }
      toast.success("Course lessons completed!");
    }
  };

  const goToPreviousLesson = () => {
    if (selectedLesson > 0) {
      handleSelectLesson(selectedSection, selectedLesson - 1);
    } else if (selectedSection > 0) {
      // Find the previous section that has lessons
      let prevSectionIdx = selectedSection - 1;
      while (prevSectionIdx >= 0) {
        const prevLessons = courseSections[prevSectionIdx].lessons ?? courseSections[prevSectionIdx].videos ?? [];
        if (prevLessons.length > 0) {
          handleSelectLesson(prevSectionIdx, prevLessons.length - 1);
          return;
        }
        if (courseSections[prevSectionIdx].quizzes?.some(q => q.isActive)) {
          setSelectedSection(prevSectionIdx);
          setSelectedLesson(0);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        prevSectionIdx--;
      }
    }
  };

  const startSectionQuiz = async () => {
    const section = courseSections[selectedSection];
    if (!section || !section.quizzes || section.quizzes.length === 0) {
      toast.error("No quiz available for this section.");
      return;
    }

    const sectionQuiz = section.quizzes.find(sq => sq.isActive);
    if (!sectionQuiz || !sectionQuiz.quizId) {
      toast.error("Quiz data is not available.");
      return;
    }

    if (!progressData.enrolled) {
      toast.error("You must enroll to start this quiz.");
      return;
    }
    
    const lessons = section.lessons ?? section.videos ?? [];
    const sectionCompleted = lessons.length > 0 && lessons.every((_, lIdx) => completedMap[`${selectedSection}:${lIdx}`]);
    
    if (!sectionCompleted) {
      toast.error("Complete all units in this section to unlock the quiz.");
      return;
    }

    try {
      toast.loading("Starting evaluation...");
      const res = await API.post(`/quiz/course-section/start/${sectionQuiz.quizId}`);

      const { attemptId, questions, timeLimit } = res.data;
      const assessmentMeta = {
        questions,
        timeLimit,
        title: `${section.title} Quiz`,
        course: { title: course.title, _id: course._id },
        section: { title: section.title, _id: section._id },
      };
      sessionStorage.setItem("currentAssessment", JSON.stringify(assessmentMeta));
      toast.dismiss();
      navigate(`/assessment/${attemptId}`);
    } catch (err) {
      toast.dismiss();
      toast.error(err.response?.data?.message || "Unable to start quiz.");
    }
  };

  const handleSelectLesson = (sIdx, lIdx) => {
    const isFree = sIdx === 0 || isCourseFree;
    if (!hasFullAccess && !isFree && !isAdmin) {
      toast.error(`Enroll to unlock full course content.`);
      return;
    }
    setSelectedSection(sIdx);
    setSelectedLesson(lIdx);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEnroll = async () => {
    if (!isLoggedIn()) {
      navigate("/login");
      return;
    }
    if (isCourseFree) {
        try {
            await API.post("/enrollments/enroll", {
                courseId: id,
                paymentStatus: "paid",
                paymentMethod: "Free",
                paymentAmount: 0,
                accessType: "full"
            });
            toast.success("Successfully enrolled!");
            const prog = await fetchProgress();
            await fetchCourse(prog?.enrolled);
        } catch (err) {
            toast.error("Enrollment failed.");
        }
    } else {
        navigate(`/payment/${id}`, { state: { course, accessType: "full" } });
    }
  };

  const totalLessons = courseSections.reduce((acc, s) => acc + (s.lessons?.length || s.videos?.length || 0), 0);
  const completedCount = Object.keys(completedMap).length;
  const overallProgress = totalLessons ? Math.round((completedCount / totalLessons) * 100) : 0;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!course) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">Course not found.</div>;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header / Nav */}
      <header className="h-16 border-b border-white/5 bg-slate-900/80 backdrop-blur-md sticky top-0 z-50 flex items-center justify-between px-6">
        <div className="flex items-center gap-4">
          <Link to="/courses" className="text-slate-400 hover:text-white transition-colors">
            ← <span className="hidden md:inline">Back to Dashboard</span>
          </Link>
          <div className="w-px h-6 bg-white/10 hidden md:block"></div>
          <h1 className="text-sm font-black uppercase tracking-widest truncate max-w-[200px] md:max-w-md">
            {course.title}
          </h1>
          {isCourseFree && (
            <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-500 text-[8px] font-black uppercase tracking-widest rounded border border-emerald-500/20 italic">
              FREE
            </span>
          )}
        </div>
        
        <div className="flex items-center gap-6">
          <button 
            onClick={() => window.dispatchEvent(new CustomEvent('toggle-ai-assistant'))}
            className="hidden lg:flex items-center gap-2 px-4 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 hover:bg-emerald-500/20 transition-all group"
          >
            <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse group-hover:scale-125 transition-transform"></span>
            <span className="text-[10px] font-black uppercase tracking-widest italic">AI Study Help</span>
          </button>
          {isLoggedIn() && (
            <div className="hidden md:flex flex-col items-end">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Progress</span>
              <div className="flex items-center gap-3">
                <div className="w-32 bg-slate-800 h-1.5 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-500" style={{ width: `${overallProgress}%` }}></div>
                </div>
                <span className="text-xs font-black italic">{overallProgress}%</span>
              </div>
            </div>
          )}
          <button 
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors"
          >
            {sidebarOpen ? '✕' : '☰'}
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Main Content Area */}
        <main className={`flex-1 overflow-y-auto transition-all duration-300 ${sidebarOpen ? 'mr-0' : 'mr-0'}`}>
          <div className="max-w-6xl mx-auto p-0 md:p-8">
            {/* Media Player Section */}
            <div className="aspect-video bg-black rounded-none md:rounded-[40px] overflow-hidden shadow-2xl relative group border border-white/5">
              {!canWatchCurrent ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 backdrop-blur-sm p-8 text-center">
                  <div className="w-20 h-20 bg-rose-500/20 rounded-full flex items-center justify-center mb-6 border border-rose-500/30">
                    <span className="text-4xl text-rose-500">🔒</span>
                  </div>
                  <h2 className="text-3xl font-black uppercase italic tracking-tightest mb-4">Content Restricted</h2>
                  <p className="text-slate-400 max-w-md mb-8 italic">
                    This module is exclusive to enrolled members. Unlock full access to track your growth.
                  </p>
                  <button 
                    onClick={handleEnroll}
                    className="bg-indigo-600 text-white px-10 py-4 rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl shadow-indigo-600/20 active:scale-95 transition-all"
                  >
                    Enroll for D{course.price || 0}
                  </button>
                </div>
              ) : currentVideo?.mediaType === "image" ? (
                <div className="w-full h-full flex items-center justify-center bg-slate-900">
                  <img 
                    src={currentVideo.imageUrl || currentVideo.videoUrl || currentVideo.url} 
                    className="w-full h-full object-contain" 
                    alt={currentVideo.title} 
                  />
                </div>
              ) : youtubeUrl ? (
                <iframe
                  src={youtubeUrl}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : nativeUrl ? (
                <video
                  ref={videoRef}
                  src={nativeUrl}
                  controls
                  className="w-full h-full"
                  onEnded={() => markLessonCompleted(true)}
                />
              ) : !sectionHasLessons && sectionHasQuiz ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900 p-8 text-center">
                  <div className="w-20 h-20 bg-indigo-500/20 rounded-full flex items-center justify-center mb-6 border border-indigo-500/30">
                    <span className="text-4xl">🧠</span>
                  </div>
                  <h2 className="text-2xl font-black uppercase italic tracking-tightest mb-4">Knowledge Assessment</h2>
                  <p className="text-slate-400 max-w-md mb-8 italic text-sm">
                    This module is dedicated to evaluating your understanding of the curriculum.
                  </p>
                  <button 
                    onClick={startSectionQuiz}
                    className="bg-indigo-600 text-white px-10 py-4 rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl shadow-indigo-600/20 active:scale-95 transition-all"
                  >
                    Start Section Quiz
                  </button>
                </div>
              ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-900 text-center p-8">
                  <div>
                    <p className="text-slate-500 italic uppercase tracking-widest text-xs font-black mb-2">No visual data available for this unit</p>
                    <p className="text-slate-600 text-[10px] uppercase tracking-widest">Select a valid unit from the syllabus to continue</p>
                  </div>
                </div>
              )}
            </div>

            {/* Lesson Info */}
            <div className="mt-8 px-6 md:px-0">
              <div className="flex flex-col md:flex-row justify-between items-start gap-6 mb-10">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-3">
                    <span className="text-[10px] font-black text-indigo-500 uppercase tracking-widest px-3 py-1 bg-indigo-500/10 rounded-full border border-indigo-500/20">
                      Module {selectedSection + 1} • Slide {selectedLesson + 1}
                    </span>
                    {isCurrentLessonCompleted && (
                       <span className="text-[10px] font-black text-emerald-500 uppercase tracking-widest px-3 py-1 bg-emerald-500/10 rounded-full border border-emerald-500/20">
                        ✓ Completed
                      </span>
                    )}
                  </div>
                  <h2 className="text-3xl md:text-4xl font-black text-white uppercase italic tracking-tightest leading-tight">
                    {currentVideo?.title || "Welcome to the Slide"}
                  </h2>
                </div>
                
                <div className="flex items-center gap-3 w-full md:w-auto">
                   <button 
                    onClick={goToPreviousLesson}
                    disabled={selectedSection === 0 && selectedLesson === 0}
                    className="flex-1 md:flex-none px-6 py-3 bg-slate-900 border border-white/5 rounded-xl hover:bg-slate-800 disabled:opacity-30 transition-all text-xs font-black uppercase tracking-widest"
                   >
                     Previous
                   </button>
                   <button 
                    onClick={() => {
                        if (currentVideo?.mediaType === "image") markLessonCompleted(true);
                        goToNextLesson();
                    }}
                    className="flex-1 md:flex-none px-6 py-3 bg-indigo-600 rounded-xl hover:bg-indigo-700 transition-all text-xs font-black uppercase tracking-widest shadow-lg shadow-indigo-600/20"
                   >
                     {overallProgress === 0 ? 'Start Course' : 'Next Slide'}
                   </button>
                </div>
              </div>

              {/* Tabs */}
              <div className="flex gap-8 border-b border-white/5 mb-10 overflow-x-auto no-scrollbar">
                {["overview", "resources", "instructor"].map(tab => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`pb-4 text-[10px] font-black uppercase tracking-widest transition-all relative whitespace-nowrap ${
                      activeTab === tab ? "text-indigo-400" : "text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    {tab}
                    {activeTab === tab && (
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-indigo-500 rounded-t-full shadow-[0_0_12px_rgba(99,102,241,0.5)]"></div>
                    )}
                  </button>
                ))}
              </div>

              {/* Tab Content */}
              <div className="min-h-[400px]">
                {activeTab === "overview" && (
                  <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <p className="text-slate-400 leading-relaxed italic mb-8">
                      {currentVideo?.description || course.description || "In this unit, we explore advanced concepts designed to build technical proficiency and theoretical understanding."}
                    </p>
                    
                    <div className="grid md:grid-cols-2 gap-8">
                      <div className="bg-slate-900/50 p-8 rounded-[32px] border border-white/5">
                        <h4 className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-6">Learning Objectives</h4>
                        <ul className="space-y-4">
                          {["Master core syntax and patterns", "Identify common optimization errors", "Implement modular design structures"].map((obj, i) => (
                            <li key={i} className="text-xs text-slate-300 flex gap-3">
                              <span className="text-indigo-500">✦</span> {obj}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="bg-slate-900/50 p-8 rounded-[32px] border border-white/5">
                        <h4 className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-6">Unit Requirements</h4>
                        <p className="text-xs text-slate-400 italic leading-relaxed">
                          Previous completion of basic modules is recommended. Ensure your local environment is configured for the exercise.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "resources" && (
                  <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-4">
                    <div className="p-6 bg-slate-900 border border-white/5 rounded-3xl flex items-center justify-between group hover:border-indigo-500/30 transition-all cursor-pointer">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-indigo-600/10 rounded-xl flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                          PDF
                        </div>
                        <div>
                          <p className="text-sm font-black text-white italic">Lecture Notes - {course.title}</p>
                          <p className="text-[10px] text-slate-500 uppercase font-black">2.4 MB • PDF Document</p>
                        </div>
                      </div>
                      <button className="text-[10px] font-black uppercase text-indigo-400 tracking-widest">Download</button>
                    </div>
                    
                    <div className="p-6 bg-slate-900 border border-white/5 rounded-3xl flex items-center justify-between group hover:border-indigo-500/30 transition-all cursor-pointer">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-indigo-600/10 rounded-xl flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                          ZIP
                        </div>
                        <div>
                          <p className="text-sm font-black text-white italic">Practice Exercises</p>
                          <p className="text-[10px] text-slate-500 uppercase font-black">15.8 MB • Archive</p>
                        </div>
                      </div>
                      <button className="text-[10px] font-black uppercase text-indigo-400 tracking-widest">Download</button>
                    </div>
                  </div>
                )}

                {activeTab === "instructor" && (
                  <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="bg-slate-900/50 p-10 rounded-[40px] border border-white/5">
                      <div className="flex flex-col md:flex-row gap-10 items-center md:items-start">
                        <div className="w-32 h-32 rounded-[32px] overflow-hidden border border-indigo-500/30 shadow-2xl">
                          <img 
                            src={course.instructor?.avatar || `https://ui-avatars.com/api/?name=${course.instructor?.name || "Educator"}&background=6366f1&color=fff`} 
                            className="w-full h-full object-cover"
                            alt="Instructor"
                          />
                        </div>
                        <div className="flex-1 text-center md:text-left">
                          <p className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.3em] mb-2">Subject Matter Expert</p>
                          <h3 className="text-3xl font-black text-white uppercase italic tracking-tightest mb-4">
                            {course.instructor?.name || "ESNex Learning Head Educator"}
                          </h3>
                          <p className="text-slate-400 italic leading-relaxed mb-6">
                            {course.instructor?.bio || "Expert instructor specializing in professional certification and vocational training with over 10 years of industry experience."}
                          </p>
                          <div className="flex flex-wrap justify-center md:justify-start gap-4">
                             <div className="bg-slate-950 px-6 py-3 rounded-xl border border-white/5">
                               <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Rating</p>
                               <p className="text-sm font-black text-white italic">⭐ 4.9 / 5.0</p>
                             </div>
                             <div className="bg-slate-950 px-6 py-3 rounded-xl border border-white/5">
                               <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Students</p>
                               <p className="text-sm font-black text-white italic">12.5k+</p>
                             </div>
                             <div className="bg-slate-950 px-6 py-3 rounded-xl border border-white/5">
                               <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Courses</p>
                               <p className="text-sm font-black text-white italic">24 Total</p>
                             </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>

        {/* Sidebar: Course Content */}
        <aside className={`${sidebarOpen ? 'w-[400px]' : 'w-0'} bg-slate-900 border-l border-white/5 flex flex-col transition-all duration-300 overflow-hidden relative`}>
          <div className="p-8 border-b border-white/5">
            <h3 className="text-sm font-black text-white uppercase tracking-[0.3em] mb-6 italic">Course Syllabus</h3>
            <div className="bg-slate-950 p-6 rounded-3xl border border-white/5">
               <div className="flex justify-between items-baseline mb-3">
                 <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Growth Progress</span>
                 <span className="text-xs font-black text-indigo-400 italic">{completedCount} / {totalLessons} Units</span>
               </div>
               <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden">
                 <div className="h-full bg-indigo-500" style={{ width: `${overallProgress}%` }}></div>
               </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-6">
            {courseSections.map((section, sIdx) => {
              const lessons = section.lessons ?? section.videos ?? [];
              const sectionCompleted = lessons.length > 0 && lessons.every((_, lIdx) => completedMap[`${sIdx}:${lIdx}`]);
              const isSectionFree = sIdx === 0 || isCourseFree;

              return (
                <div key={sIdx} className="space-y-3">
                   <div className="flex items-center gap-3 mb-4">
                      <div className="w-1 h-4 bg-indigo-500 rounded-full"></div>
                      <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        {section.title || `Section ${sIdx + 1}`}
                      </h4>
                      {sectionCompleted && <span className="text-emerald-500 text-[10px]">✓</span>}
                   </div>
                   
                   <div className="space-y-2">
                     {lessons.map((lesson, lIdx) => {
                       const isActive = sIdx === selectedSection && lIdx === selectedLesson;
                       const isComp = completedMap[`${sIdx}:${lIdx}`];
                       const isLocked = !hasFullAccess && !isSectionFree && !isCourseFree;

                       return (
                         <button
                           key={lIdx}
                           onClick={() => handleSelectLesson(sIdx, lIdx)}
                           disabled={isLocked}
                           className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between group ${
                             isActive ? "bg-indigo-600 border-indigo-400 text-white shadow-lg shadow-indigo-600/20" : 
                             isLocked ? "bg-slate-950/40 border-white/5 opacity-40 cursor-not-allowed" :
                             "bg-slate-950 border-white/5 hover:bg-slate-800 hover:border-white/10"
                           }`}
                         >
                           <div className="flex items-center gap-4 overflow-hidden">
                             <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-[10px] font-black border ${
                               isActive ? "bg-white/20 border-white/20" : 
                               isComp ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500" :
                               "bg-slate-900 border-white/5 text-slate-500"
                             }`}>
                               {isComp ? "✓" : lIdx + 1}
                             </div>
                             <div className="truncate">
                               <p className={`text-xs font-black italic truncate ${isActive ? "text-white" : "text-slate-300"}`}>
                                 {lesson.title || `Unit ${lIdx + 1}`}
                               </p>
                               <p className={`text-[9px] uppercase font-black tracking-widest ${isActive ? "text-white/60" : "text-slate-600"}`}>
                                 {lesson.duration || "Video Unit"}
                               </p>
                             </div>
                           </div>
                           
                           {isLocked && <span className="text-slate-600">🔒</span>}
                         </button>
                       );
                     })}

                     {/* Section Quiz */}
                     {section.quizzes?.some(sq => sq.isActive) && (
                        <button
                          onClick={() => {
                            if (sectionCompleted) {
                              setSelectedSection(sIdx);
                              startSectionQuiz();
                            } else {
                              toast.error("Complete all units to unlock.");
                            }
                          }}
                          className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between group bg-slate-950 ${
                            sectionCompleted ? "border-indigo-500/30 hover:bg-slate-800" : (isSectionFree || isCourseFree || hasFullAccess) ? "border-white/5 opacity-60 hover:bg-slate-900" : "border-white/5 opacity-40 grayscale"
                          }`}
                        >
                           <div className="flex items-center gap-4">
                              <div className="w-8 h-8 rounded-lg bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-xs">
                                🧠
                              </div>
                              <div>
                                <p className="text-xs font-black text-white italic">Section Quiz</p>
                                <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Knowledge Check</p>
                              </div>
                           </div>
                           {!sectionCompleted && !(isSectionFree || isCourseFree || hasFullAccess) && <span>🔒</span>}
                        </button>
                     )}
                   </div>
                </div>
              );
            })}
          </div>
          
          <div className="p-8 border-t border-white/5">
             <button className="w-full py-4 bg-white/5 border border-white/10 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all active:scale-95">
               Download Resources
             </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
