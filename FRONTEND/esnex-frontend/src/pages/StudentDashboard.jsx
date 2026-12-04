import { useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import API from "../api/axios";
import messageAPI from "../api/messageAPI";
import heroLogo from "../assets/hero.png";
import { useAuth } from "../context/AuthContext";
import { getName, getProfileImage } from "../utils/auth";
import { useTheme } from "../context/ThemeContext";
import UserProgress from "./UserProgress";
import CertificateModal from "../components/CertificateModal";
import ImageInput from "../components/ImageInput";

const useWindowSize = () => {
  const [size, setSize] = useState({ width: typeof window !== "undefined" ? window.innerWidth : 1024 });
  useEffect(() => {
    const handleResize = () => setSize({ width: window.innerWidth });
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);
  return size;
};

const sidebarItems = [
  { label: "Dashboard", section: "home", icon: "🏠" },
  { label: "My Courses", section: "courses", icon: "📚" },
  { label: "Student Assessment", section: "assessments", icon: "📝" },
  { label: "Practice Quiz", section: "quiz", icon: "❓" },
  { label: "AI Tutor", section: "ai", icon: "🤖" },
  { label: "Progress", section: "progress", icon: "📊" },
  { label: "Certificates", section: "certificates", icon: "🏆" },
  { label: "Results", section: "results", icon: "📈" },
  { label: "Messages", section: "messages", icon: "💬" },
  { label: "Settings", section: "settings", icon: "⚙️" },
];

const DEFAULT_ASSESSMENTS = [
  { slug: "english", name: "English", icon: "📖", questions: 120, duration: 60, description: "WASSCE Objective, Theory & Oral" },
  { slug: "maths", name: "Mathematics", icon: "📐", questions: 80, duration: 90, description: "Objective Mathematics sections" },
  { slug: "biology", name: "Biology", icon: "🔬", questions: 100, duration: 60, description: "Coming soon, stay tuned" },
  { slug: "chemistry", name: "Chemistry", icon: "⚗️", questions: 100, duration: 60, description: "Practical-based questions" },
];

export default function StudentDashboard() {
  const { width: windowWidth } = useWindowSize();
  const navigate = useNavigate();
  const { logout, user: authUser, updateUser } = useAuth();
  const userName = getName();

  const [activeView, setActiveView] = useState("home");
  // ... existing state ...
  const [profileName, setProfileName] = useState(authUser?.name || "");
  const [profileImageUrl, setProfileImageUrl] = useState(authUser?.profileImage || "");
  const [profileFile, setProfileFile] = useState(null);
  const [profileUpdateLoading, setProfileUpdateLoading] = useState(false);
  const [profileUpdateMessage, setProfileUpdateMessage] = useState("");
  
  useEffect(() => {
    if (authUser) {
      setProfileName(authUser.name || "");
      setProfileImageUrl(authUser.profileImage || "");
    }
  }, [authUser]);

  const handleProfileUpdate = async (e) => {
    e.preventDefault();
    setProfileUpdateMessage("");
    setProfileUpdateLoading(true);

    const formData = new FormData();
    formData.append("name", profileName);
    if (profileFile) {
      formData.append("profileImage", profileFile);
    } else {
      formData.append("profileImage", profileImageUrl);
    }

    try {
      const { data } = await API.put("/auth/me", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      updateUser(data.user);
      setProfileUpdateMessage("Profile updated successfully.");
      toast.success("Profile updated successfully");
    } catch (error) {
      setProfileUpdateMessage(error?.response?.data?.message || "Unable to update profile.");
      toast.error(error?.response?.data?.message || "Unable to update profile.");
    } finally {
      setProfileUpdateLoading(false);
    }
  };
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    if (typeof window !== "undefined") {
      return window.innerWidth >= 768;
    }
    return true;
  });
  const [myCourses, setMyCourses] = useState([]);
  const [results, setResults] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [enrolledAssessments, setEnrolledAssessments] = useState([]);
  const [assessmentProgress, setAssessmentProgress] = useState([]);
  const [assessmentSummaries, setAssessmentSummaries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notificationsList, setNotificationsList] = useState([]);
  const { isDark, toggleTheme } = useTheme();
  const [streak, setStreak] = useState(7);
  const [pendingAssessments, setPendingAssessments] = useState(2);
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedCertificateModal, setSelectedCertificateModal] = useState(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [passwordChangeLoading, setPasswordChangeLoading] = useState(false);
  const [passwordChangeMessage, setPasswordChangeMessage] = useState("");
  const sidebarRef = useRef(null);

  const isMobile = windowWidth < 768;

  const markNotificationRead = (index) => {
    setNotificationsList((prevList) => {
      const updated = prevList.map((item, idx) =>
        idx === index ? { ...item, isRead: true, readAt: item.readAt || new Date().toISOString() } : item
      );
      try {
        localStorage.setItem('sent_notifications', JSON.stringify(updated));
      } catch (e) {
        // ignore storage failures
      }
      return updated;
    });
  };

  useEffect(() => {
    setSidebarOpen(!isMobile);
  }, [isMobile]);

  useEffect(() => {
    if (!sidebarOpen || !isMobile || !sidebarRef.current) return;

    const sidebar = sidebarRef.current;
    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusableElements = Array.from(document.querySelectorAll(focusableSelector)).filter(
      (el) => sidebar.contains(el) || el.classList.contains("dashboard-sidebar-overlay")
    );
    const firstFocusable = focusableElements[0];
    const lastFocusable = focusableElements[focusableElements.length - 1];

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setSidebarOpen(false);
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      if (focusableElements.length === 0) {
        event.preventDefault();
        return;
      }

      const activeIndex = focusableElements.indexOf(document.activeElement);
      if (event.shiftKey) {
        if (activeIndex === 0 || document.activeElement === sidebar) {
          event.preventDefault();
          lastFocusable?.focus();
        }
      } else {
        if (activeIndex === focusableElements.length - 1) {
          event.preventDefault();
          firstFocusable?.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    firstFocusable?.focus();

    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [sidebarOpen, isMobile]);

  const userEmail = typeof window !== "undefined" ? sessionStorage.getItem("email") || "" : "";

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setPasswordChangeMessage("");

    if (!currentPassword || !newPassword || !confirmNewPassword) {
      setPasswordChangeMessage("Please complete all password fields.");
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordChangeMessage("New passwords do not match.");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordChangeMessage("New password must be at least 8 characters.");
      return;
    }

    setPasswordChangeLoading(true);

    try {
      const { data } = await API.put("/auth/change-password", {
        currentPassword,
        newPassword,
      });
      setPasswordChangeMessage(data.message || "Password changed successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast.success(data.message || "Password changed successfully");
    } catch (error) {
      setPasswordChangeMessage(error?.response?.data?.message || "Unable to change password.");
      toast.error(error?.response?.data?.message || "Unable to change password.");
    } finally {
      setPasswordChangeLoading(false);
    }
  };

  useEffect(() => {
    if (activeView !== 'messages') return;
    try {
      const stored = JSON.parse(localStorage.getItem('sent_notifications') || '[]');
      setNotificationsList(
        (stored || []).map((item) => ({
          ...item,
          isRead: item.isRead ?? false,
        }))
      );
    } catch (e) {
      setNotificationsList([]);
    }
  }, [activeView]);

  // Fetch unread message count
  useEffect(() => {
    const fetchUnreadCount = async () => {
      try {
        const { data } = await messageAPI.getUnreadCount();
        setUnreadCount(data.unreadCount || 0);
      } catch (error) {
        console.error("Error fetching unread messages:", error);
      }
    };

    fetchUnreadCount();
    // Refresh count every 30 seconds
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, []);

  async function fetchDashboardData() {
    setLoading(true);
    try {
      const [coursesRes, resultsRes, quizzesRes, assessmentsRes, certificatesRes, progressRes] = await Promise.all([
        API.get("/enrollments/my-courses").catch(() => ({ data: [] })),
        API.get("/quizzes/results").catch(() => ({ data: [] })),
        API.get("/quizzes").catch(() => ({ data: [] })),
        API.get("/assessments/enrolled").catch(() => ({ data: { assessments: [] } })),
        API.get("/certificates/my").catch(() => ({ data: { certificates: [] } })),
        API.get("/assessments/student/progress").catch(() => ({ data: { success: true, summary: {}, progress: [] } })),
      ]);

      setMyCourses(coursesRes.data || []);
      setResults(resultsRes.data || []);
      setQuizzes(quizzesRes.data || []);
      setCertificates(certificatesRes.data?.certificates || []);

      const enrolledAssessments = (assessmentsRes.data?.assessments || []).map((assessment) => ({
        _id: assessment._id,
        name: assessment.name,
        slug: assessment.subject,
        icon: "📝",
        questions: assessment.totalQuestions || 0,
        duration: assessment.duration,
      }));

      setEnrolledAssessments(enrolledAssessments);
      const progress = Array.isArray(progressRes.data?.progress) ? progressRes.data.progress : [];
      const summaries = Array.isArray(progressRes.data?.assessmentSummaries) ? progressRes.data.assessmentSummaries : [];
      setAssessmentProgress(progress);
      setAssessmentSummaries(summaries);
      setPendingAssessments((progress.filter((item) => item.status === "in-progress").length || 2));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const toggleSidebar = () => {
    setSidebarOpen((prevOpen) => !prevOpen);
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const getCoursePath = (course) => {
    const courseId = course?.courseId || course?.course?._id || course?.course;
    return courseId ? `/course/${courseId}` : "/courses";
  };

  const handleContinueLearning = (course) => {
    const path = getCoursePath(course);
    navigate(path);
  };

  const handleContinueToFirstCourse = () => {
    if (myCourses.length > 0) {
      handleContinueLearning(myCourses[0]);
    } else {
      navigate("/courses");
    }
  };

  const viewCertificate = (cert) => {
    setSelectedCertificateModal(cert);
  };

  const dashboardStats = [
    { icon: "📚", label: "Courses Enrolled", value: myCourses.length, color: "#38bdf8" },
    { icon: "📝", label: "Assessments Taken", value: assessmentProgress.filter((item) => ["submitted", "pending-review", "marked", "completed"].includes(item.status)).length, color: "#ec4899" },
    { icon: "✅", label: "In Progress", value: assessmentProgress.filter((item) => item.status === "in-progress").length, color: "#10b981" },
    { icon: "🏆", label: "Certificates Earned", value: certificates.length, color: "#f59e0b" },
  ];

  const getAssessmentDisplayName = (item, fallbackIndex = 1) => {
    if (item?.assessmentName) return item.assessmentName;
    const match = enrolledAssessments.find((assessment) => String(assessment._id) === String(item?.assessmentId));
    if (match?.name) return match.name;
    return item?.selectedPart ? `Assessment - ${item.selectedPart}` : `Assessment ${fallbackIndex}`;
  };

  const upcomingTasks = [
    { title: "Math Assessment", due: "Tomorrow, 10:00 AM", icon: "📐", subject: "Mathematics" },
    { title: "Chemistry Quiz", due: "Friday, 2:00 PM", icon: "🧪", subject: "Chemistry" },
    { title: "Certificate Exam", due: "Next Week", icon: "🎓", subject: "General" },
  ];

  const analyticsData = {
    weeklyStudyTime: [12, 18, 14, 22, 19, 15, 20],
    assessmentsTaken: [2, 3, 2, 4, 3, 5, 4],
    averageScore: 78.5,
    completionPercentage: 65,
  };

  const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
  const isAdmin = authUser && (adminRoles.includes(authUser?.role) || adminRoles.includes(authUser?.roleString));

  return (
    <div className="h-screen bg-foundation flex transition-colors duration-500 overflow-hidden text-text-primary">
      {/* Sidebar Overlay for Mobile */}
      <div 
        className={`fixed inset-0 bg-black/60 backdrop-blur-sm z-50 transition-opacity duration-500 lg:hidden ${sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Sidebar */}
      <aside ref={sidebarRef} className={`fixed lg:sticky top-0 left-0 h-screen w-80 bg-surface border-r border-border z-50 flex flex-col transition-transform duration-500 lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:ml-0'}`}>
        <div className="p-8 pb-4 flex flex-col gap-3">
          <Link to="/" className="flex items-center gap-4 group">
            <div className="w-12 h-12 rounded-2xl bg-primary flex items-center justify-center text-white font-black text-2xl shadow-lg shadow-primary/20 transition-transform group-hover:rotate-12">E</div>
            <div className="flex flex-col">
              <span className="text-2xl font-black tracking-tightest text-primary italic leading-none">ESNex</span>
              <span className="text-[10px] font-black text-text-muted uppercase tracking-widest mt-1 italic">Learning</span>
            </div>
          </Link>
        </div>

        <nav className="flex-1 px-6 space-y-2 overflow-y-auto custom-scrollbar text-text-primary">
          {sidebarItems.map((item) => (
            <button
              key={item.section}
              onClick={() => {
                if (item.section === 'ai') {
                  window.dispatchEvent(new CustomEvent('toggle-ai-assistant'));
                } else {
                  setActiveView(item.section);
                }
                if (isMobile) setSidebarOpen(false);
              }}
              className={`admin-sidebar-item ${activeView === item.section ? 'admin-sidebar-item-active' : 'admin-sidebar-item-inactive'}`}
            >
              <span className="text-2xl transition-transform group-hover:scale-125 duration-500">{item.icon}</span>
              <span className="text-xs">{item.label}</span>
              {item.section === 'messages' && unreadCount > 0 && (
                <span className="ml-auto w-5 h-5 rounded-full bg-error text-white text-[10px] flex items-center justify-center font-black animate-pulse">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="p-10 mt-auto border-t border-border">
          <button onClick={handleLogout} className="admin-sidebar-item admin-sidebar-item-inactive text-error hover:bg-error/5 group">
            <span className="text-2xl group-hover:rotate-12 transition-transform duration-500">🚪</span>
            <span className="text-xs">End Session</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className={`flex-1 transition-all duration-700 h-screen overflow-y-auto relative text-text-primary`}>
        {/* Topbar */}
        <header className="h-24 bg-surface/80 backdrop-blur-xl border-b border-border sticky top-0 z-40 px-6 lg:px-10 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button className="lg:hidden w-12 h-12 rounded-xl bg-foundation flex items-center justify-center text-xl" onClick={() => setSidebarOpen(true)}>☰</button>
            <div className="hidden lg:block space-y-0.5">
              <h2 className="text-xs font-black tracking-widest uppercase text-text-muted italic">ESNex Learning Platform</h2>
              <h1 className="text-2xl font-black tracking-tightest capitalize italic">{activeView}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 lg:gap-6">
            <div className="hidden md:flex relative group">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg opacity-30 group-focus-within:opacity-100 transition-opacity">🔍</span>
              <input 
                type="text" 
                placeholder="Search resources..." 
                className="pl-12 pr-6 py-3 bg-foundation/50 border border-border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold text-xs w-56 text-text-primary"
              />
            </div>
            <button onClick={toggleTheme} className="w-10 h-10 rounded-xl bg-foundation border border-border flex items-center justify-center text-lg hover:bg-primary/5 transition-colors">
              {isDark ? "☀️" : "🌙"}
            </button>
            <div className="flex items-center gap-3 pl-3 border-l border-border">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-black tracking-tightest">{userName}</p>
                <p className="text-[10px] font-black uppercase tracking-widest text-primary italic">Elite Member</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-black text-xl shadow-lg shadow-primary/5 transition-transform hover:rotate-6 cursor-pointer overflow-hidden">
                {getProfileImage() ? (
                  <img src={getProfileImage()} alt={userName} className="w-full h-full object-cover" />
                ) : (
                  userName?.charAt(0) || "U"
                )}
              </div>
            </div>
          </div>
        </header>

        <div className="p-6 lg:p-10 max-w-7xl mx-auto space-y-12 animate-in fade-in slide-in-from-bottom-8 duration-1000 pb-32 lg:pb-10">
          {activeView === "home" && (
            <div className="space-y-12">
              {/* Hero Banner */}
              <div className="relative group overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-primary via-primary-hover to-primary p-12 lg:p-20 text-white raised-rim shadow-2xl shadow-primary/30">
                <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-white/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2"></div>
                <div className="relative z-10 space-y-8 max-w-2xl text-center lg:text-left">
                  <div className="inline-flex px-6 py-2 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-[10px] font-black uppercase tracking-widest italic mx-auto lg:mx-0">Personalized Excellence Path</div>
                  <h1 className="text-5xl lg:text-7xl font-black tracking-tightest leading-none italic">Welcome back,<br/> {userName ? userName.split(' ')[0] : 'Learner'}!</h1>
                  <p className="text-lg lg:text-xl text-white/80 font-medium leading-relaxed italic">Your cognitive journey continues. You have <span className="font-black text-white underline decoration-white/30">{pendingAssessments} assessments</span> awaiting completion this cycle.</p>
                  <div className="flex flex-wrap gap-4 pt-4 justify-center lg:justify-start">
                    <button className="btn-primary py-5 px-10 bg-white text-primary hover:bg-foundation shadow-2xl shadow-white/10 scale-110 active:scale-100 transition-all font-black uppercase tracking-widest italic text-[10px]" onClick={handleContinueToFirstCourse}>Resume Module</button>
                    <div className="flex items-center gap-6 px-8 py-5 rounded-2xl bg-black/10 backdrop-blur-md border border-white/10">
                      <div className="text-center">
                        <p className="text-2xl font-black italic leading-none">🔥 {streak}</p>
                        <p className="text-[8px] font-black uppercase tracking-widest opacity-60 mt-1 text-white">Streak</p>
                      </div>
                      <div className="w-[1px] h-8 bg-white/10"></div>
                      <div className="text-center">
                        <p className="text-2xl font-black italic leading-none">🏆 {certificates.length}</p>
                        <p className="text-[8px] font-black uppercase tracking-widest opacity-60 mt-1 text-white">Certs</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* ... existing stats ... */}
              </div>

              {/* AI Insights Card */}
              <div className="bg-slate-900 border border-indigo-500/20 rounded-[2.5rem] p-8 lg:p-12 flex flex-col lg:flex-row items-center gap-10 group hover:border-indigo-500/40 transition-all duration-500">
                <div className="w-24 h-24 bg-indigo-600 rounded-[32px] flex items-center justify-center text-white shadow-2xl shadow-indigo-600/20 group-hover:rotate-6 transition-transform">
                  <span className="text-5xl">🤖</span>
                </div>
                <div className="flex-1 text-center lg:text-left space-y-3">
                  <div className="text-[10px] font-black text-indigo-400 uppercase tracking-widest px-3 py-1 bg-indigo-500/10 rounded-full border border-indigo-500/20 inline-block">Neural Insights Engine</div>
                  <h3 className="text-3xl font-black text-white italic tracking-tightest uppercase">Optimize Your Learning Path</h3>
                  <p className="text-slate-400 italic">I've analyzed your recent performance. You're doing great in Commerce, but we should reinforce your Physics electricity concepts. Want some practice questions?</p>
                </div>
                <button 
                  onClick={() => window.dispatchEvent(new CustomEvent('toggle-ai-assistant'))}
                  className="px-10 py-5 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest text-[10px] italic shadow-xl shadow-indigo-600/20 hover:scale-105 active:scale-95 transition-all"
                >
                  Consult AI Tutor
                </button>
              </div>

              {/* Layout Split */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                <div className="lg:col-span-2 space-y-12">
                  <section className="space-y-8">
                    <div className="flex items-center justify-between border-b border-border pb-6">
                      <div className="space-y-1">
                        <h2 className="text-3xl font-black tracking-tightest italic leading-none uppercase">Curriculum Hub</h2>
                        <p className="text-sm text-text-muted italic">Your active learning pipelines.</p>
                      </div>
                      <button onClick={() => setActiveView("courses")} className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline italic decoration-2 underline-offset-4">Explore More →</button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      {myCourses.slice(0, 4).map((course, idx) => (
                        <div key={idx} className="card group relative overflow-hidden raised-rim inner-glow border-primary/5">
                          <div className="h-48 bg-foundation flex items-center justify-center overflow-hidden relative">
                            <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent group-hover:opacity-0 transition-opacity"></div>
                            <div className="text-6xl font-black text-primary/10 transition-transform group-hover:scale-125 duration-700 italic">
                              {course.course?.title?.charAt(0) || "E"}
                            </div>
                            <div className="absolute top-4 left-4 inline-flex px-3 py-1 rounded-lg bg-surface/80 backdrop-blur-md border border-border text-[8px] font-black uppercase tracking-widest italic">Core Module</div>
                          </div>
                          <div className="p-8 space-y-6">
                            <div className="space-y-2">
                              <h3 className="text-xl font-black tracking-tightest leading-tight group-hover:text-primary transition-colors italic uppercase line-clamp-1">{course.course?.title || `Module ${idx + 1}`}</h3>
                              <p className="text-xs text-text-muted font-medium italic">Faculty of Excellence • Studio Certified</p>
                            </div>
                            <div className="space-y-3">
                              <div className="flex justify-between text-[10px] font-black uppercase tracking-widest italic">
                                <span>Mastery Progress</span>
                                <span className="text-primary">{40 + idx * 15}%</span>
                              </div>
                              <div className="h-2 w-full bg-foundation rounded-full overflow-hidden border border-border">
                                <div className="h-full bg-primary rounded-full" style={{ width: `${40 + idx * 15}%` }}></div>
                              </div>
                            </div>
                            <button onClick={() => handleContinueLearning(course)} className="w-full btn-primary py-4 hover:scale-[1.02] active:scale-[0.98] transition-all italic text-[10px] font-black uppercase tracking-widest">Launch Environment</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                <div className="space-y-12">
                  <section className="space-y-8">
                    <div className="border-b border-border pb-6">
                      <h2 className="text-2xl font-black tracking-tightest italic leading-none uppercase">Pipeline Feed</h2>
                      <p className="text-xs text-text-muted italic mt-1">Real-time academic signals.</p>
                    </div>
                    <div className="space-y-4">
                      {assessmentSummaries.length > 0 ? assessmentSummaries.slice(0, 5).map((item, idx) => (
                        <div key={idx} className="card p-6 flex items-center gap-6 group hover:border-primary/20 transition-all raised-rim border-primary/5">
                          <div className="w-14 h-14 rounded-2xl bg-foundation border border-border flex items-center justify-center text-2xl group-hover:scale-110 transition-transform italic">📝</div>
                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm font-black tracking-tightest leading-none truncate italic uppercase">{item.assessmentName || "Global Exam"}</h4>
                            <p className="text-[10px] font-black uppercase tracking-widest text-text-muted mt-2 italic">{item.attemptCount} Attempt Cycles</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xl font-black tracking-tightest text-primary italic leading-none">{Math.round(Number(item.averageScore || 0))}%</p>
                            <p className="text-[8px] font-black uppercase tracking-widest text-success mt-1 italic font-bold">Verified</p>
                          </div>
                        </div>
                      )) : assessmentProgress.slice(0, 5).map((item, idx) => (
                        <div key={idx} className="card p-6 flex items-center gap-6 group hover:border-primary/20 transition-all raised-rim border-primary/5">
                          <div className="w-14 h-14 rounded-2xl bg-foundation border border-border flex items-center justify-center text-2xl group-hover:scale-110 transition-transform italic">📝</div>
                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm font-black tracking-tightest leading-none truncate italic uppercase">{getAssessmentDisplayName(item, idx + 1)}</h4>
                            <p className="text-[10px] font-black uppercase tracking-widest text-text-muted mt-2 italic">{item.status}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xl font-black tracking-tightest text-primary italic leading-none">{Math.round(Number(item.percentage || 0))}%</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            </div>
          )}

          {activeView === "courses" && (
            <div className="space-y-12">
              <div className="flex items-center justify-between border-b border-border pb-10">
                <div className="space-y-2">
                  <h1 className="text-4xl font-black tracking-tightest italic leading-none uppercase">Curriculum Library</h1>
                  <p className="text-sm text-text-muted italic">Manage and resume your active learning pipelines.</p>
                </div>
                <button onClick={() => navigate("/courses")} className="btn-primary py-4 px-8 italic uppercase tracking-widest text-[10px] font-black">Enroll in Modules</button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {myCourses.map((course, idx) => (
                  <div key={idx} className="card group relative overflow-hidden raised-rim inner-glow border-primary/5">
                    <div className="h-56 bg-foundation flex items-center justify-center relative overflow-hidden">
                      <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-transparent"></div>
                      <div className="text-8xl font-black text-primary/10 italic">{course.course?.title?.charAt(0) || "E"}</div>
                    </div>
                    <div className="p-10 space-y-8">
                      <div className="space-y-2">
                        <h3 className="text-2xl font-black tracking-tightest uppercase italic leading-tight">{course.course?.title}</h3>
                        <p className="text-sm text-text-muted italic">Elite Level Curriculum • Studio Certified</p>
                      </div>
                      <div className="space-y-4">
                        <div className="flex justify-between text-[10px] font-black uppercase tracking-widest italic">
                          <span>Module Mastery</span>
                          <span className="text-primary">{Math.floor(Math.random() * 50 + 30)}%</span>
                        </div>
                        <div className="h-2 w-full bg-foundation rounded-full overflow-hidden border border-border">
                          <div className="h-full bg-primary rounded-full" style={{ width: `${Math.floor(Math.random() * 50 + 30)}%` }}></div>
                        </div>
                      </div>
                      <button onClick={() => handleContinueLearning(course)} className="w-full btn-primary py-5 hover:scale-[1.02] transition-all italic uppercase text-[10px] tracking-[0.2em] font-black">Resume Pipeline</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeView === "assessments" && (
            <div className="space-y-12">
              <div className="flex items-center justify-between border-b border-border pb-10">
                <div className="space-y-2">
                  <h1 className="text-4xl font-black tracking-tightest italic leading-none uppercase">Assigned Assessments</h1>
                  <p className="text-sm text-text-muted italic mt-2">Active cognitive verification cycles awaiting execution.</p>
                </div>
                <button onClick={() => navigate("/assessments")} className="btn-primary py-4 px-8 italic uppercase tracking-widest text-[10px] font-black">Explore Assessments</button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {enrolledAssessments.map((assessment, idx) => (
                  <div key={idx} className="card p-10 flex flex-col gap-10 raised-rim inner-glow group hover:border-primary/20 transition-all border-primary/5">
                    <div className="flex items-start justify-between">
                      <div className="w-20 h-20 rounded-3xl bg-foundation border border-border flex items-center justify-center text-4xl shadow-sm group-hover:rotate-6 transition-transform italic">
                        {assessment.icon}
                      </div>
                      <div className="text-right space-y-1">
                        <span className="px-4 py-1.5 rounded-full bg-primary/10 text-primary text-[8px] font-black uppercase tracking-widest italic border border-primary/20">WASSCE Standard</span>
                        <p className="text-[10px] font-black text-text-muted italic mt-2">{assessment.duration} Minute Limit</p>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <h3 className="text-3xl font-black tracking-tightest italic leading-tight uppercase">{assessment.name}</h3>
                      <p className="text-sm text-text-muted italic leading-relaxed">Full scope verification containing {assessment.questions} cognitive stimuli units. Strict integrity protocols enforced.</p>
                    </div>
                    <Link to={`/assessment/${assessment._id}`} className="w-full btn-primary py-5 text-[10px] tracking-[0.2em] uppercase italic bg-gradient-to-r from-primary to-primary-hover shadow-2xl shadow-primary/20 font-black">Initialize Assessment Cycle</Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeView === "certificates" && (
            <div className="space-y-12">
              <div className="border-b border-border pb-10">
                <h1 className="text-4xl font-black tracking-tightest italic leading-none uppercase">Credential Repository</h1>
                <p className="text-sm text-text-muted italic mt-2">Verified proof of academic excellence and module mastery.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {certificates.map((cert, idx) => (
                  <div key={idx} className="card relative overflow-hidden raised-rim inner-glow border-primary/5 p-10 flex flex-col gap-8 group">
                    <div className="absolute top-0 right-0 w-40 h-40 bg-secondary/5 rounded-full blur-3xl translate-x-1/2 -translate-y-1/2 group-hover:bg-secondary/10 transition-colors"></div>
                    <div className="relative group/cert h-40 bg-foundation border border-border rounded-2xl overflow-hidden mb-6 flex items-center justify-center">
                       <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent"></div>
                       <div className="text-5xl opacity-20 group-hover/cert:scale-110 transition-transform duration-700">📜</div>
                       <button 
                         onClick={() => viewCertificate(cert)}
                         className="absolute inset-0 bg-primary/40 backdrop-blur-sm opacity-0 group-hover/cert:opacity-100 transition-all duration-300 flex items-center justify-center"
                       >
                          <div className="px-6 py-3 bg-white text-primary rounded-xl font-black uppercase tracking-widest text-[10px] shadow-2xl scale-90 group-hover/cert:scale-100 transition-transform">
                             Visual Preview
                          </div>
                       </button>
                    </div>
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-secondary italic">Mastery Certified</p>
                        <h3 className="text-2xl font-black tracking-tightest italic leading-tight uppercase line-clamp-2">{cert.courseName || cert.title}</h3>
                      </div>
                      <div className="space-y-2 py-4 border-y border-border">
                        <div className="flex justify-between text-[10px] font-black uppercase tracking-widest italic">
                          <span className="text-text-muted">Issued</span>
                          <span className="text-text-primary">{cert.issuedDate ? new Date(cert.issuedDate).toLocaleDateString() : 'N/A'}</span>
                        </div>
                        <div className="flex justify-between text-[10px] font-black uppercase tracking-widest italic">
                          <span className="text-text-muted">Session ID</span>
                          <span className="text-text-primary truncate ml-4">#{cert.certificateId?.slice(-8)}</span>
                        </div>
                      </div>
                    </div>
                      <div className="flex gap-4 mt-auto">
                        <button 
                          onClick={() => viewCertificate(cert)} 
                          className="flex-1 btn-primary py-4 text-[8px] tracking-widest bg-secondary hover:bg-secondary/90 shadow-secondary/20 font-black italic uppercase flex items-center justify-center gap-2 group/btn"
                        >
                          <svg className="w-3 h-3 group-hover/btn:scale-125 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                          Visual Preview
                        </button>
                        <button 
                          onClick={() => navigate(`/verify-certificate/${cert.certificateId}`)} 
                          className="flex-1 btn-primary py-4 text-[8px] tracking-widest bg-foundation !text-text-primary border border-border shadow-none font-black italic uppercase hover:bg-foundation/80 transition-colors"
                        >
                          Verify Node
                        </button>
                      </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeView === "results" && (
            <div className="space-y-12">
              <div className="border-b border-border pb-10">
                <h1 className="text-4xl font-black tracking-tightest italic leading-none uppercase">Performance Logs</h1>
                <p className="text-sm text-text-muted italic mt-2">Granular data trace of your cognitive verification attempts.</p>
              </div>
              <div className="card overflow-hidden raised-rim border-primary/5">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-foundation/50 border-b border-border">
                        <th className="px-8 py-6 text-left text-[10px] font-black uppercase tracking-widest text-text-muted italic">Module Unit</th>
                        <th className="px-8 py-6 text-left text-[10px] font-black uppercase tracking-widest text-text-muted italic">Efficiency %</th>
                        <th className="px-8 py-6 text-left text-[10px] font-black uppercase tracking-widest text-text-muted italic">Cycle Date</th>
                        <th className="px-8 py-6 text-left text-[10px] font-black uppercase tracking-widest text-text-muted italic">Status</th>
                        <th className="px-8 py-6 text-right text-[10px] font-black uppercase tracking-widest text-text-muted italic">Trace</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {assessmentProgress.map((item, idx) => (
                        <tr key={idx} className="hover:bg-foundation/30 transition-colors">
                          <td className="px-8 py-6">
                            <p className="text-sm font-black tracking-tightest italic uppercase">{getAssessmentDisplayName(item, idx + 1)}</p>
                            <p className="text-[8px] font-black uppercase tracking-widest text-text-muted mt-1">Core Unit</p>
                          </td>
                          <td className="px-8 py-6">
                            <span className="text-lg font-black italic text-primary">{Math.round(Number(item.percentage || 0))}%</span>
                          </td>
                          <td className="px-8 py-6 text-[10px] font-black uppercase tracking-widest italic text-text-secondary">
                            {item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : 'N/A'}
                          </td>
                          <td className="px-8 py-6">
                            <span className={`px-4 py-1 rounded-full text-[8px] font-black uppercase tracking-widest italic ${item.status === 'completed' || item.status === 'marked' ? 'bg-success/10 text-success border border-success/20' : 'bg-primary/10 text-primary border border-primary/20'}`}>
                              {item.status}
                            </span>
                          </td>
                          <td className="px-8 py-6 text-right">
                            <button onClick={() => navigate(`/assessment/result/${item._id}`)} className="text-[10px] font-black text-primary uppercase tracking-widest italic hover:underline decoration-2 underline-offset-4">Review Log →</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeView === "messages" && (
            <div className="space-y-12">
              <div className="border-b border-border pb-10">
                <h1 className="text-4xl font-black tracking-tightest italic leading-none uppercase">Secure Comms</h1>
                <p className="text-sm text-text-muted italic mt-2">Inbound signals from the academic command center.</p>
              </div>
              <div className="space-y-4">
                {notificationsList.length > 0 ? notificationsList.map((n, i) => (
                  <div 
                    key={i} 
                    className={`card p-10 cursor-pointer transition-all raised-rim border-primary/5 group ${n.isRead ? 'opacity-80' : 'bg-primary/5 border-primary/20 scale-[1.01]'}`}
                    onClick={() => markNotificationRead(i)}
                  >
                    <div className="flex items-start gap-8">
                      <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-2xl italic transition-transform group-hover:rotate-12 ${n.priority === 'High' ? 'bg-error/10 text-error border border-error/20 shadow-lg shadow-error/10 animate-pulse' : 'bg-foundation border border-border'}`}>
                        {n.priority === 'High' ? '🚨' : '📩'}
                      </div>
                      <div className="flex-1 space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-2xl font-black tracking-tightest italic leading-none uppercase">{n.title || 'Inbound Signal'}</h3>
                          <span className="text-[8px] font-black uppercase tracking-widest text-text-muted italic">{n.sentAt ? new Date(n.sentAt).toLocaleString() : ''}</span>
                        </div>
                        <p className="text-base text-text-secondary font-medium leading-relaxed italic">{n.message}</p>
                        <div className="flex items-center gap-4 pt-4">
                          <span className={`px-4 py-1.5 rounded-lg text-[8px] font-black uppercase tracking-widest italic border ${n.priority === 'High' ? 'bg-error/10 text-error border-error/20' : 'bg-foundation text-text-muted border-border'}`}>
                            {n.priority === 'High' ? 'CRITICAL SIGNAL' : 'ROUTINE SIGNAL'}
                          </span>
                          {!n.isRead && <span className="text-[8px] font-black text-primary uppercase tracking-widest italic">New Entry</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                )) : (
                  <div className="card p-20 text-center space-y-6 raised-rim border-primary/5">
                    <div className="text-6xl italic opacity-20">📭</div>
                    <p className="text-sm font-black uppercase tracking-widest text-text-muted italic">Signal silent. No inbound comms found.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeView === "settings" && (
            <div className="space-y-12">
              <div className="border-b border-border pb-10">
                <h1 className="text-4xl font-black tracking-tightest italic leading-none uppercase">Manage Account</h1>
                <p className="text-sm text-text-muted italic mt-2">Manage your core identity and security parameters.</p>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                <div className="space-y-12">
                  <div className="card p-10 space-y-8 raised-rim border-primary/5">
                    <div className="space-y-1">
                      <h3 className="text-2xl font-black tracking-tightest italic leading-none uppercase">Credential Rotation</h3>
                      <p className="text-xs text-text-muted italic">Rotate your access keys periodically for maximum security.</p>
                    </div>
                    {authUser?.authProviders?.includes("local") ? (
                      <form onSubmit={handlePasswordChange} className="space-y-6">
                        <div className="space-y-3">
                          <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">Current Key</label>
                          <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold placeholder:font-medium text-text-primary" placeholder="••••••••" />
                        </div>
                        <div className="space-y-3">
                          <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">New Secure Key</label>
                          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold placeholder:font-medium text-text-primary" placeholder="••••••••" />
                        </div>
                        <div className="space-y-3">
                          <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">Confirm New Key</label>
                          <input type="password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold placeholder:font-medium text-text-primary" placeholder="••••••••" />
                        </div>
                        <button disabled={passwordChangeLoading} className="w-full btn-primary py-5 uppercase tracking-widest italic text-[10px] shadow-2xl shadow-primary/20 font-black">
                          {passwordChangeLoading ? 'Rotating Keys...' : 'Execute Rotation'}
                        </button>
                        {passwordChangeMessage && <p className="text-center text-[10px] font-black uppercase tracking-widest text-primary italic mt-4 font-bold">{passwordChangeMessage}</p>}
                      </form>
                    ) : (
                      <div className="p-8 rounded-2xl bg-primary/5 border border-primary/20 space-y-4">
                        <p className="text-sm font-medium italic text-text-secondary leading-relaxed">
                          Your account is authenticated via <span className="font-black text-primary italic">Google Identity</span>.
                        </p>
                        <p className="text-xs text-text-muted italic">
                          Password management is handled by your Google account settings.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-12">
                  <div className="card p-10 space-y-8 raised-rim border-primary/5">
                    <div className="space-y-1">
                      <h3 className="text-2xl font-black tracking-tightest italic leading-none uppercase">Identity Node</h3>
                      <p className="text-xs text-text-muted italic">Verified credentials linked to this terminal.</p>
                    </div>
                    <form onSubmit={handleProfileUpdate} className="space-y-6">
                      <div className="space-y-3">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">Academic Name</label>
                        <input value={profileName} onChange={(e) => setProfileName(e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-text-primary" placeholder="Enter your name" />
                      </div>
                      <ImageInput
                        label="Identity Frame (Photo)"
                        value={profileImageUrl}
                        onChange={(val) => setProfileImageUrl(val)}
                        onFileChange={(file) => setProfileFile(file)}
                        placeholder="Photo URL (Cloudinary, etc.)"
                      />
                      <button disabled={profileUpdateLoading} className="w-full btn-primary py-5 uppercase tracking-widest italic text-[10px] shadow-2xl shadow-primary/30 font-black">
                        {profileUpdateLoading ? 'Committing Changes...' : 'Update Identity Node'}
                      </button>
                      {profileUpdateMessage && <p className="text-center text-[10px] font-black uppercase tracking-widest text-primary italic mt-4 font-bold">{profileUpdateMessage}</p>}
                    </form>
                    
                    <div className="space-y-4 pt-6 border-t border-border">
                      <div className="flex items-center justify-between p-6 rounded-xl bg-foundation/50 border border-border">
                        <span className="text-[10px] font-black uppercase tracking-widest text-text-muted italic">System Status</span>
                        <span className="flex items-center gap-2 text-success font-black text-[10px] uppercase tracking-widest italic font-bold">
                          <span className="w-2 h-2 rounded-full bg-success animate-pulse"></span>
                          Operational
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeView === "progress" && (
            <UserProgress 
              compact 
              certificates={certificates} 
              onViewCertificate={viewCertificate} 
            />
          )}
          
          {activeView === "quiz" && (
            <div className="space-y-12">
              <div className="border-b border-border pb-10">
                <h1 className="text-4xl font-black tracking-tightest italic leading-none uppercase">Practice Simulations</h1>
                <p className="text-sm text-text-muted italic mt-2">Zero-risk cognitive stress tests for module validation.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {quizzes.map((quiz, idx) => (
                  <div key={idx} className="card p-10 flex flex-col gap-10 raised-rim inner-glow group hover:border-primary/20 transition-all border-primary/5 cursor-pointer" onClick={() => navigate(`/quiz/${quiz._id}`)}>
                    <div className="flex items-start justify-between">
                      <div className="w-16 h-16 rounded-2xl bg-foundation border border-border flex items-center justify-center text-3xl italic group-hover:scale-110 transition-transform duration-500">❓</div>
                      <span className="px-4 py-1.5 rounded-full bg-foundation text-text-muted text-[8px] font-black uppercase tracking-widest italic border border-border">{quiz.quizCategory}</span>
                    </div>
                    <div className="space-y-4">
                      <h3 className="text-2xl font-black tracking-tightest italic leading-tight uppercase group-hover:text-primary transition-colors">{quiz.title}</h3>
                      <p className="text-sm text-text-muted italic leading-relaxed line-clamp-2">{quiz.description}</p>
                    </div>
                    <div className="flex items-center justify-between py-6 border-y border-border">
                      <div className="text-center flex-1 border-r border-border">
                        <p className="text-xl font-black italic text-primary leading-none">{quiz.duration}</p>
                        <p className="text-[8px] font-black text-text-muted uppercase tracking-widest mt-1">Min</p>
                      </div>
                      <div className="text-center flex-1 border-r border-border">
                        <p className="text-xl font-black italic text-primary leading-none">{quiz.questionsCount}</p>
                        <p className="text-[8px] font-black text-text-muted uppercase tracking-widest mt-1">Units</p>
                      </div>
                      <div className="text-center flex-1">
                        <p className="text-xl font-black italic text-primary leading-none">{quiz.totalMarks}</p>
                        <p className="text-[8px] font-black text-text-muted uppercase tracking-widest mt-1">Marks</p>
                      </div>
                    </div>
                    <button className="w-full btn-primary py-4 text-[10px] tracking-widest uppercase italic bg-foundation !text-text-primary border border-border shadow-none group-hover:bg-primary group-hover:!text-white group-hover:border-primary transition-all font-black">Initialize Simulation</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className={`lg:hidden fixed bottom-0 left-0 right-0 h-24 bg-surface/80 backdrop-blur-3xl border-t border-border px-6 flex items-center justify-around z-50 transition-transform duration-500 ${sidebarOpen ? 'translate-y-full' : 'translate-y-0'}`}>
        {[
          { id: 'home', icon: '🏠', label: 'Home' },
          { id: 'courses', icon: '📚', label: 'Courses' },
          { id: 'assessments', icon: '📝', label: 'Assessment' },
          { id: 'certificates', icon: '🏆', label: 'Certificate' },
          { id: 'settings', icon: '⚙️', label: 'Settings' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveView(item.id)}
            className={`flex flex-col items-center gap-1.5 px-4 transition-all ${activeView === item.id ? 'text-primary scale-110' : 'text-text-muted'}`}
          >
            <span className="text-2xl">{item.icon}</span>
            <span className="text-[8px] font-black uppercase tracking-widest italic">{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Certificate Viewer Modal */}
      <CertificateModal 
        isOpen={Boolean(selectedCertificateModal)}
        onClose={() => setSelectedCertificateModal(null)}
        certificate={selectedCertificateModal}
      />
    </div>
  );
}
