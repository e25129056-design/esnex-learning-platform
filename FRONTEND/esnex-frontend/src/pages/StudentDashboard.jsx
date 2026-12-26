import { Suspense, lazy, useEffect, useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  LayoutDashboard,
  BookOpen,
  ClipboardCheck,
  Award,
  MessageSquare,
  User as UserIcon,
  LogOut,
  Search,
  Sun,
  Moon,
  Menu,
  X,
  GraduationCap,
  CheckCircle2,
  ArrowRight,
  Clock,
  FileText,
  Sparkles,
  ExternalLink,
  Printer,
} from "lucide-react";
import API from "../api/axios";
import messageAPI from "../api/messageAPI";
import { useAuth } from "../context/AuthContext";
import { getName, getProfileImage } from "../utils/auth";
import { useTheme } from "../context/ThemeContext";
const CertificateModal = lazy(() => import("../components/CertificateModal"));
import ImageInput from "../components/ImageInput";
import { getSubjectMeta, resolveMediaUrl } from "../utils/subjectAssets";
import { formatTimeUntilExpiry } from "../utils/subscriptionHelper";

const SIDEBAR_ITEMS = [
  { id: "home", label: "Dashboard", icon: LayoutDashboard },
  { id: "courses", label: "My Courses", icon: BookOpen },
  { id: "assessments", label: "My Assessments", icon: ClipboardCheck },
  { id: "certificates", label: "Certificates", icon: Award },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "settings", label: "Profile", icon: UserIcon },
];

export default function StudentDashboard() {
  const navigate = useNavigate();
  const { logout, user: authUser, updateUser } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const userName = getName() || authUser?.name || "Student";

  const [activeView, setActiveView] = useState("home");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [loading, setLoading] = useState(true);
  const [myCourses, setMyCourses] = useState([]);
  const [courseProgressMap, setCourseProgressMap] = useState({});
  const [enrolledAssessments, setEnrolledAssessments] = useState([]);
  const [availableAssessments, setAvailableAssessments] = useState([]);
  const [assessmentProgress, setAssessmentProgress] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [transcript, setTranscript] = useState([]);
  const [messages, setMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedCertificateModal, setSelectedCertificateModal] = useState(null);

  // Profile & Password Form States
  const [profileName, setProfileName] = useState(authUser?.name || "");
  const [profileImageUrl, setProfileImageUrl] = useState(authUser?.profileImage || "");
  const [profileFile, setProfileFile] = useState(null);
  const [profileUpdateLoading, setProfileUpdateLoading] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [passwordChangeLoading, setPasswordChangeLoading] = useState(false);

  useEffect(() => {
    if (authUser) {
      setProfileName(authUser.name || "");
      setProfileImageUrl(authUser.profileImage || "");
    }
  }, [authUser]);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [
        coursesRes,
        enrolledAssessRes,
        publicAssessRes,
        progressRes,
        certsRes,
        transcriptRes,
        msgRes,
        unreadRes,
      ] = await Promise.allSettled([
        API.get("/enrollments/my-courses"),
        API.get("/assessments/enrolled"),
        API.get("/assessments/public"),
        API.get("/assessments/student/progress"),
        API.get("/certificates/my"),
        API.get("/certificates/transcript/my"),
        messageAPI.getMessages(1, 20),
        messageAPI.getUnreadCount({ suppressNetworkLog: true }),
      ]);

      const courseList =
        coursesRes.status === "fulfilled" && Array.isArray(coursesRes.value.data)
          ? coursesRes.value.data
          : [];
      setMyCourses(courseList);

      // Fetch real completion percentage for each enrolled course
      if (courseList.length > 0) {
        const progResults = await Promise.allSettled(
          courseList.map(async (item) => {
            const cid = item?.course?._id || item?.courseId || item?.course;
            if (!cid) return [null, null];
            const res = await API.get(`/enrollments/progress/${cid}`);
            return [String(cid), res.data];
          })
        );
        const map = {};
        progResults.forEach((r) => {
          if (r.status === "fulfilled" && r.value[0]) {
            map[r.value[0]] = r.value[1];
          }
        });
        setCourseProgressMap(map);
      }

      if (enrolledAssessRes.status === "fulfilled") {
        setEnrolledAssessments(enrolledAssessRes.value.data?.assessments || []);
      }
      if (publicAssessRes.status === "fulfilled") {
        setAvailableAssessments(
          publicAssessRes.value.data?.assessments || publicAssessRes.value.data || []
        );
      }
      if (progressRes.status === "fulfilled") {
        setAssessmentProgress(
          Array.isArray(progressRes.value.data?.progress) ? progressRes.value.data.progress : []
        );
      }
      if (certsRes.status === "fulfilled") {
        setCertificates(certsRes.value.data?.certificates || []);
      }
      if (transcriptRes.status === "fulfilled") {
        setTranscript(transcriptRes.value.data?.transcript || []);
      }
      if (msgRes.status === "fulfilled") {
        setMessages(msgRes.value.data?.data || []);
      }
      if (unreadRes.status === "fulfilled") {
        setUnreadCount(unreadRes.value.data?.unreadCount || 0);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const getCourseId = (item) => String(item?.course?._id || item?.courseId || item?.course || "");

  const getCoursePercent = (item) => {
    const cid = getCourseId(item);
    const prog = courseProgressMap[cid];
    if (prog?.progress?.percentage !== undefined) return Math.round(Number(prog.progress.percentage));
    const total = Number(prog?.totalLessons || 0);
    const done = Number(prog?.progress?.completedLessons?.length || 0);
    if (total > 0) return Math.round((done / total) * 100);
    return Number(item?.progress?.percentage || 0);
  };

  const completedCoursesCount = useMemo(
    () => myCourses.filter((c) => getCoursePercent(c) >= 100 || c.completed).length,
    [myCourses, courseProgressMap]
  );

  const assessmentsTakenCount = useMemo(
    () =>
      assessmentProgress.filter((item) =>
        ["submitted", "pending-review", "marked", "completed"].includes(item.status)
      ).length,
    [assessmentProgress]
  );

  const overallProgress = useMemo(() => {
    if (myCourses.length === 0 && assessmentsTakenCount === 0) return 0;
    if (myCourses.length > 0) {
      const sum = myCourses.reduce((acc, c) => acc + getCoursePercent(c), 0);
      return Math.round(sum / myCourses.length);
    }
    const passed = assessmentProgress.filter((a) => Number(a.percentage || 0) >= 50).length;
    return assessmentProgress.length ? Math.round((passed / assessmentProgress.length) * 100) : 0;
  }, [myCourses, courseProgressMap, assessmentProgress, assessmentsTakenCount]);

  const handleProfileUpdate = async (e) => {
    e.preventDefault();
    setProfileUpdateLoading(true);
    const formData = new FormData();
    formData.append("name", profileName);
    if (profileFile) formData.append("profileImage", profileFile);
    else formData.append("profileImage", profileImageUrl);

    try {
      const { data } = await API.put("/auth/me", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      updateUser(data.user);
      toast.success("Profile updated successfully.");
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to update profile.");
    } finally {
      setProfileUpdateLoading(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmNewPassword) {
      toast.error("New passwords do not match.");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    setPasswordChangeLoading(true);
    try {
      const { data } = await API.put("/auth/change-password", {
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast.success(data.message || "Password updated.");
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to change password.");
    } finally {
      setPasswordChangeLoading(false);
    }
  };

  const handleMarkMessageRead = async (messageId) => {
    try {
      await messageAPI.markAsRead(messageId);
      setMessages((prev) =>
        prev.map((m) => (m._id === messageId ? { ...m, isRead: true } : m))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore silent mark-read failure
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return myCourses;
    return myCourses.filter((c) =>
      String(c.course?.title || c.title || "").toLowerCase().includes(q)
    );
  }, [myCourses, searchQuery]);

  const activeOrUpcomingAssessments =
    enrolledAssessments.length > 0 ? enrolledAssessments : availableAssessments;

  const avatar = getProfileImage();
  const firstName = userName.split(" ")[0] || "Student";

  return (
    <div className="min-h-screen flex bg-[#F4F7FB] dark:bg-slate-950 text-[#082B59] dark:text-slate-100">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Deep Navy Sidebar (Matches Reference Screen 4) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 h-screen w-64 bg-[#082B59] text-white z-50 flex flex-col shrink-0 transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#08B7B0] flex items-center justify-center text-white">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="leading-none">
              <span className="text-base font-extrabold tracking-tight text-white">ESNEX</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#F5B82E]">
                Student Portal
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  active
                    ? "bg-[#08B7B0] text-white shadow-sm"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === "messages" && unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#F5B82E] text-[#082B59] text-[10px] font-bold tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-white/10 space-y-1">
            <Link
              to="/courses"
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>Browse Catalog</span>
            </Link>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("toggle-ai-assistant"))}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors text-left"
            >
              <Sparkles className="w-4 h-4 shrink-0 text-[#F5B82E]" />
              <span>Study Assistant</span>
            </button>
          </div>
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold text-slate-200 hover:bg-red-600/80 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold text-[#082B59] dark:text-white">
              {SIDEBAR_ITEMS.find((i) => i.id === activeView)?.label || "Dashboard"}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:block relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search my courses..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-3 py-1.5 w-52 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F7FB] dark:bg-slate-800 text-sm focus:outline-none focus:border-[#08B7B0]"
              />
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setActiveView("settings")}
              className="flex items-center gap-2.5 pl-2 border-l border-slate-200 dark:border-slate-800"
            >
              <div className="w-9 h-9 rounded-full bg-[#082B59] text-white flex items-center justify-center font-bold text-sm overflow-hidden">
                {avatar ? (
                  <img
                    src={resolveMediaUrl(avatar)}
                    alt={userName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  userName.charAt(0).toUpperCase()
                )}
              </div>
              <span className="hidden md:inline text-sm font-semibold text-[#082B59] dark:text-white">
                {userName}
              </span>
            </button>
          </div>
        </header>

        {/* Scrollable Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <>
              {/* HOME / OVERVIEW */}
              {activeView === "home" && (
                <div className="space-y-6">
                  {/* Welcome Banner + Overall Progress Ring (Matches Screen 4) */}
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                    <div className="space-y-1.5">
                      <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
                        Welcome back, {firstName}!
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Continue your learning journey and track your exam readiness.
                      </p>
                      <div className="pt-2 flex flex-wrap gap-2.5">
                        <Link to="/courses" className="btn-teal py-2 px-4 text-xs">
                          Explore Courses
                        </Link>
                        <Link to="/assessments" className="btn-outline py-2 px-4 text-xs">
                          Take WASSCE Assessment
                        </Link>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 bg-[#F4F7FB] dark:bg-slate-800 px-5 py-4 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Overall Progress
                        </p>
                        <p className="text-3xl font-extrabold text-[#082B59] dark:text-white tabular-nums">
                          {overallProgress}%
                        </p>
                      </div>
                      <svg className="w-14 h-14 -rotate-90" viewBox="0 0 36 36">
                        <path
                          className="text-slate-200 dark:text-slate-700"
                          stroke="currentColor"
                          strokeWidth="3.5"
                          fill="none"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        />
                        <path
                          className="text-[#08B7B0]"
                          stroke="currentColor"
                          strokeWidth="3.5"
                          strokeDasharray={`${overallProgress}, 100`}
                          strokeLinecap="round"
                          fill="none"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        />
                      </svg>
                    </div>
                  </div>

                  {/* 4 Colored KPI Cards (Matches Screen 4) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl bg-[#082B59] text-white p-5 shadow-sm">
                      <p className="text-xs font-semibold text-slate-200">Enrolled Courses</p>
                      <p className="text-3xl font-extrabold mt-2 tabular-nums">
                        {myCourses.length}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#08B7B0] text-white p-5 shadow-sm">
                      <p className="text-xs font-semibold text-white/90">Completed Courses</p>
                      <p className="text-3xl font-extrabold mt-2 tabular-nums">
                        {completedCoursesCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#4338CA] text-white p-5 shadow-sm">
                      <p className="text-xs font-semibold text-indigo-100">Assessments Taken</p>
                      <p className="text-3xl font-extrabold mt-2 tabular-nums">
                        {assessmentsTakenCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F5B82E] text-[#082B59] p-5 shadow-sm">
                      <p className="text-xs font-semibold">Certificates</p>
                      <p className="text-3xl font-extrabold mt-2 tabular-nums">
                        {certificates.length}
                      </p>
                    </div>
                  </div>

                  {/* Split Row: My Courses + Upcoming Assessments */}
                  <div className="grid lg:grid-cols-12 gap-6 items-start">
                    {/* My Courses */}
                    <section className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                          My Courses
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveView("courses")}
                          className="text-xs font-semibold text-[#08B7B0] hover:underline inline-flex items-center gap-1"
                        >
                          View All
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {filteredCourses.length === 0 ? (
                        <div className="py-10 text-center space-y-3">
                          <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
                          <p className="text-sm text-slate-600 dark:text-slate-400">
                            You have not enrolled in any courses yet.
                          </p>
                          <Link to="/courses" className="btn-primary text-xs">
                            Browse Courses
                          </Link>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {filteredCourses.slice(0, 4).map((item, idx) => {
                            const c = item.course || item;
                            const cid = getCourseId(item);
                            const pct = getCoursePercent(item);
                            const meta = getSubjectMeta(`${c.category || ""} ${c.title || ""}`);
                            const thumb = resolveMediaUrl(c.thumbnail || c.imageUrl, meta.image);
                            const prog = courseProgressMap[cid];
                            const courseExpiry = formatTimeUntilExpiry(
                              item.accessExpiresAt ||
                                item.validUntil ||
                                prog?.accessExpiresAt ||
                                prog?.validUntil,
                              { includeMonths: true },
                            );

                            return (
                              <div
                                key={cid || idx}
                                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-slate-950 flex flex-col sm:flex-row sm:items-center gap-4"
                              >
                                <img
                                  src={thumb}
                                  alt={c.title}
                                  className="w-16 h-16 rounded-lg object-cover shrink-0"
                                />
                                <div className="flex-1 min-w-0 space-y-2">
                                  <div>
                                    <p className="text-sm font-bold text-[#082B59] dark:text-white truncate">
                                      {c.title || "Enrolled Course"}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                      {c.category || "Subject"}
                                    </p>
                                    <p
                                      className={`text-xs font-medium flex items-center gap-1 mt-0.5 tabular-nums ${
                                        courseExpiry.isExpired
                                          ? "text-rose-600 dark:text-rose-400"
                                          : courseExpiry.isExpiringSoon
                                          ? "text-amber-600 dark:text-amber-400"
                                          : "text-[#08B7B0]"
                                      }`}
                                    >
                                      <Clock className="w-3.5 h-3.5 shrink-0" />
                                      <span>{courseExpiry.label}</span>
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <div className="flex-1 h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                                      <div
                                        className="h-full bg-[#08B7B0]"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                    <span className="text-xs font-bold tabular-nums text-[#082B59] dark:text-white">
                                      {pct}%
                                    </span>
                                  </div>
                                </div>
                                <Link
                                  to={cid ? `/course/${cid}` : "/courses"}
                                  className="btn-primary py-2 px-3.5 text-xs shrink-0"
                                >
                                  Continue Learning
                                </Link>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* Active & Available Assessments */}
                    <section className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                          Assessments
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveView("assessments")}
                          className="text-xs font-semibold text-[#08B7B0] hover:underline inline-flex items-center gap-1"
                        >
                          View All
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {activeOrUpcomingAssessments.length === 0 ? (
                        <div className="py-10 text-center space-y-3">
                          <ClipboardCheck className="w-8 h-8 text-slate-400 mx-auto" />
                          <p className="text-sm text-slate-600 dark:text-slate-400">
                            No active assessments yet.
                          </p>
                          <Link to="/assessments" className="btn-teal text-xs">
                            Explore WASSCE Portal
                          </Link>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {activeOrUpcomingAssessments.slice(0, 3).map((a) => {
                            const hasEnrollmentInfo =
                              enrolledAssessments.length > 0 || Boolean(a.expiryDate);
                            const assessExpiry = hasEnrollmentInfo
                              ? formatTimeUntilExpiry(a.expiryDate, { includeMonths: false })
                              : null;

                            return (
                              <div
                                key={a._id}
                                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-[#082B59] dark:text-white truncate">
                                    {a.name || a.title}
                                  </p>
                                  <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5 tabular-nums">
                                    <Clock className="w-3.5 h-3.5 text-[#08B7B0]" />
                                    {a.duration || 60} mins
                                  </p>
                                  {assessExpiry && (
                                    <p
                                      className={`text-xs font-medium mt-0.5 tabular-nums ${
                                        assessExpiry.isExpired
                                          ? "text-rose-600 dark:text-rose-400"
                                          : assessExpiry.isExpiringSoon
                                          ? "text-amber-600 dark:text-amber-400"
                                          : "text-[#08B7B0]"
                                      }`}
                                    >
                                      {assessExpiry.label}
                                    </p>
                                  )}
                                </div>
                                <Link
                                  to={
                                    a.subject
                                      ? `/assessment/subject/${a.subject}`
                                      : `/assessment/${a._id}`
                                  }
                                  className="btn-teal py-2 px-3 text-xs shrink-0"
                                >
                                  Start
                                </Link>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {assessmentProgress.length > 0 && (
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                              Recent Results
                            </span>
                            <Link
                              to="/results"
                              className="text-xs font-semibold text-[#082B59] dark:text-[#08B7B0] hover:underline"
                            >
                              Full History
                            </Link>
                          </div>
                          <div className="space-y-2">
                            {assessmentProgress.slice(0, 3).map((att) => (
                              <Link
                                key={att._id}
                                to={`/assessment/results/${att._id}`}
                                className="flex items-center justify-between text-xs py-1.5 hover:text-[#08B7B0] transition-colors"
                              >
                                <span className="truncate font-medium">
                                  {att.assessmentName || "Assessment Attempt"}
                                </span>
                                <span className="font-bold tabular-nums">
                                  {Math.round(Number(att.percentage || 0))}%
                                </span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>
                  </div>
                </div>
              )}

              {/* MY COURSES VIEW */}
              {activeView === "courses" && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-2xl font-bold text-[#082B59] dark:text-white">
                        My Enrolled Courses
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Resume lessons, complete quizzes, and unlock certificates.
                      </p>
                    </div>
                    <Link to="/courses" className="btn-teal text-xs">
                      Browse More Courses
                    </Link>
                  </div>

                  {filteredCourses.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-4">
                      <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
                      <h3 className="text-lg font-bold">No Courses Found</h3>
                      <Link to="/courses" className="btn-primary text-xs">
                        Explore Courses
                      </Link>
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {filteredCourses.map((item, idx) => {
                        const c = item.course || item;
                        const cid = getCourseId(item);
                        const pct = getCoursePercent(item);
                        const meta = getSubjectMeta(`${c.category || ""} ${c.title || ""}`);
                        const thumb = resolveMediaUrl(c.thumbnail || c.imageUrl, meta.image);
                        const prog = courseProgressMap[cid];
                        const courseExpiry = formatTimeUntilExpiry(
                          item.accessExpiresAt ||
                            item.validUntil ||
                            prog?.accessExpiresAt ||
                            prog?.validUntil,
                          { includeMonths: true },
                        );

                        return (
                          <div
                            key={cid || idx}
                            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col"
                          >
                            <div className={`h-36 bg-gradient-to-br ${meta.gradient}`}>
                              <img
                                src={thumb}
                                alt={c.title}
                                className="w-full h-full object-cover opacity-90"
                              />
                            </div>
                            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                              <div>
                                <p className="text-xs font-semibold text-[#08B7B0]">
                                  {c.category || "Subject"}
                                </p>
                                <h3 className="text-lg font-bold text-[#082B59] dark:text-white mt-0.5 line-clamp-2">
                                  {c.title || "Course"}
                                </h3>
                                <p
                                  className={`text-xs font-medium flex items-center gap-1.5 mt-1.5 tabular-nums ${
                                    courseExpiry.isExpired
                                      ? "text-rose-600 dark:text-rose-400"
                                      : courseExpiry.isExpiringSoon
                                      ? "text-amber-600 dark:text-amber-400"
                                      : "text-[#08B7B0]"
                                  }`}
                                >
                                  <Clock className="w-3.5 h-3.5 shrink-0" />
                                  <span>{courseExpiry.label}</span>
                                </p>
                              </div>
                              <div className="space-y-3">
                                <div className="flex items-center justify-between text-xs font-semibold">
                                  <span className="text-slate-500">Completion</span>
                                  <span className="tabular-nums">{pct}%</span>
                                </div>
                                <div className="h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[#08B7B0]"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <Link
                                  to={cid ? `/course/${cid}` : "/courses"}
                                  className="btn-primary w-full py-2.5 text-xs"
                                >
                                  Continue Learning
                                </Link>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* MY ASSESSMENTS VIEW */}
              {activeView === "assessments" && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-2xl font-bold text-[#082B59] dark:text-white">
                        My Assessments &amp; Results
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Start active WASSCE modules or review completed exam attempts.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Link to="/results" className="btn-outline text-xs">
                        Full Result History
                      </Link>
                      <Link to="/assessments" className="btn-teal text-xs">
                        All WASSCE Exams
                      </Link>
                    </div>
                  </div>

                  {activeOrUpcomingAssessments.length > 0 && (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {activeOrUpcomingAssessments.map((a) => {
                        const hasEnrollmentInfo =
                          enrolledAssessments.length > 0 || Boolean(a.expiryDate);
                        const assessExpiry = hasEnrollmentInfo
                          ? formatTimeUntilExpiry(a.expiryDate, { includeMonths: false })
                          : null;

                        return (
                          <div
                            key={a._id}
                            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between gap-4"
                          >
                            <div>
                              <p className="text-xs font-semibold text-[#08B7B0]">
                                {a.subject || "WASSCE Assessment"}
                              </p>
                              <h3 className="text-lg font-bold text-[#082B59] dark:text-white mt-1">
                                {a.name || a.title}
                              </h3>
                              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                                Duration: {a.duration || 60} mins
                              </p>
                              {assessExpiry && (
                                <p
                                  className={`text-xs font-medium flex items-center gap-1.5 mt-1.5 tabular-nums ${
                                    assessExpiry.isExpired
                                      ? "text-rose-600 dark:text-rose-400"
                                      : assessExpiry.isExpiringSoon
                                      ? "text-amber-600 dark:text-amber-400"
                                      : "text-[#08B7B0]"
                                  }`}
                                >
                                  <Clock className="w-3.5 h-3.5 shrink-0" />
                                  <span>{assessExpiry.label}</span>
                                </p>
                              )}
                            </div>
                            <Link
                              to={
                                a.subject
                                  ? `/assessment/subject/${a.subject}`
                                  : `/assessment/${a._id}`
                              }
                              className="btn-primary w-full py-2.5 text-xs"
                            >
                              Start Assessment
                            </Link>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                    <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-base font-bold text-[#082B59] dark:text-white">
                        Recent Attempt History
                      </h3>
                    </div>
                    {assessmentProgress.length === 0 ? (
                      <p className="p-8 text-center text-sm text-slate-500">
                        You have not submitted any assessments yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-[#F4F7FB] dark:bg-slate-800 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-6 py-3">Assessment</th>
                              <th className="px-6 py-3">Score</th>
                              <th className="px-6 py-3">Date</th>
                              <th className="px-6 py-3">Status</th>
                              <th className="px-6 py-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {assessmentProgress.map((item) => (
                              <tr key={item._id}>
                                <td className="px-6 py-3.5 font-semibold">
                                  {item.assessmentName || "Assessment"}
                                </td>
                                <td className="px-6 py-3.5 font-bold tabular-nums">
                                  {Math.round(Number(item.percentage || 0))}%
                                </td>
                                <td className="px-6 py-3.5 text-slate-500 tabular-nums">
                                  {item.updatedAt
                                    ? new Date(item.updatedAt).toLocaleDateString()
                                    : "—"}
                                </td>
                                <td className="px-6 py-3.5 capitalize">{item.status}</td>
                                <td className="px-6 py-3.5 text-right">
                                  <Link
                                    to={`/assessment/results/${item._id}`}
                                    className="text-xs font-semibold text-[#08B7B0] hover:underline"
                                  >
                                    Review Results
                                  </Link>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* CERTIFICATES & ACADEMIC TRANSCRIPT VIEW */}
              {activeView === "certificates" && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-2xl font-bold text-[#082B59] dark:text-white">
                        Certificates &amp; Academic Transcript
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        View, download, and verify your earned ESNEX certificates and grades.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="btn-outline text-xs"
                    >
                      <Printer className="w-4 h-4" />
                      Print Record
                    </button>
                  </div>

                  {/* Certificates Grid */}
                  {certificates.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
                      <Award className="w-10 h-10 text-[#F5B82E] mx-auto" />
                      <h3 className="text-lg font-bold">No Certificates Earned Yet</h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Complete an enrolled course or qualifying assessment to earn an official certificate.
                      </p>
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {certificates.map((cert) => (
                        <div
                          key={cert._id || cert.certificateId}
                          className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4 flex flex-col justify-between"
                        >
                          <div className="space-y-2">
                            <div className="w-10 h-10 rounded-lg bg-[#F5B82E]/20 text-[#B45309] dark:text-[#F5B82E] flex items-center justify-center">
                              <Award className="w-5 h-5" />
                            </div>
                            <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                              {cert.courseName || cert.title}
                            </h3>
                            <p className="text-xs text-slate-500 tabular-nums">
                              Issued:{" "}
                              {cert.issuedDate
                                ? new Date(cert.issuedDate).toLocaleDateString()
                                : "—"}
                            </p>
                            <p className="text-xs font-mono text-slate-500">
                              ID: {cert.certificateId}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => setSelectedCertificateModal(cert)}
                              className="btn-primary py-2 text-xs"
                            >
                              Preview / PDF
                            </button>
                            <Link
                              to={`/certificate/${cert._id || cert.certificateId}`}
                              className="btn-outline py-2 text-xs"
                            >
                              Full View
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Academic Transcript Table (Matches Mockup Screen 9 Right Side) */}
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                    <div className="px-6 py-4 bg-[#082B59] text-white flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-white">Academic Transcript</h3>
                        <p className="text-xs text-slate-200">
                          Student: {userName}
                        </p>
                      </div>
                      <FileText className="w-5 h-5 text-[#F5B82E]" />
                    </div>
                    {transcript.length === 0 ? (
                      <p className="p-8 text-center text-sm text-slate-500">
                        Transcript entries will appear automatically as you complete courses and assessments.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-[#F4F7FB] dark:bg-slate-800 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-6 py-3">Subject / Course</th>
                              <th className="px-6 py-3">Type</th>
                              <th className="px-6 py-3">Grade</th>
                              <th className="px-6 py-3">Score</th>
                              <th className="px-6 py-3">Standing</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {transcript.map((row, idx) => (
                              <tr key={idx}>
                                <td className="px-6 py-3.5 font-semibold text-[#082B59] dark:text-white">
                                  {row.title}
                                </td>
                                <td className="px-6 py-3.5 capitalize text-slate-500">
                                  {row.type}
                                </td>
                                <td className="px-6 py-3.5 font-bold">{row.grade}</td>
                                <td className="px-6 py-3.5 tabular-nums">
                                  {row.scorePercent !== null ? `${row.scorePercent}%` : "—"}
                                </td>
                                <td className="px-6 py-3.5 font-medium text-[#08B7B0]">
                                  {row.status}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* MESSAGES VIEW */}
              {activeView === "messages" && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-2xl font-bold text-[#082B59] dark:text-white">
                        Messages &amp; Announcements
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Updates from ESNEX administrators and instructors.
                      </p>
                    </div>
                    <Link to="/messages" className="btn-outline text-xs">
                      Open Full Inbox
                    </Link>
                  </div>

                  {messages.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-2">
                      <MessageSquare className="w-9 h-9 text-slate-400 mx-auto" />
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        No messages right now.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {messages.map((msg) => (
                        <div
                          key={msg._id}
                          onClick={() => !msg.isRead && handleMarkMessageRead(msg._id)}
                          className={`p-5 rounded-xl border cursor-pointer transition-colors ${
                            msg.isRead
                              ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                              : "bg-white dark:bg-slate-900 border-[#08B7B0]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4 mb-1">
                            <h3 className="text-base font-bold text-[#082B59] dark:text-white">
                              {msg.subject}
                            </h3>
                            <span className="text-xs text-slate-500 tabular-nums shrink-0">
                              {msg.createdAt ? new Date(msg.createdAt).toLocaleDateString() : ""}
                            </span>
                          </div>
                          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {msg.message}
                          </p>
                          {!msg.isRead && (
                            <p className="text-xs font-semibold text-[#08B7B0] mt-2">
                              Unread · Click to mark read
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* PROFILE & ACCOUNT SETTINGS VIEW */}
              {activeView === "settings" && (
                <div className="grid lg:grid-cols-2 gap-6">
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
                    <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
                      Profile Information
                    </h2>
                    <form onSubmit={handleProfileUpdate} className="space-y-4">
                      <div>
                        <label className="block text-sm font-semibold mb-1.5">Full Name</label>
                        <input
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          className="input-field"
                          required
                        />
                      </div>
                      <ImageInput
                        label="Profile Photo"
                        value={profileImageUrl}
                        onChange={(val) => setProfileImageUrl(val)}
                        onFileChange={(file) => setProfileFile(file)}
                        placeholder="Photo URL or upload"
                      />
                      <button
                        type="submit"
                        disabled={profileUpdateLoading}
                        className="btn-primary w-full py-2.5 text-sm"
                      >
                        {profileUpdateLoading ? "Saving..." : "Save Profile"}
                      </button>
                    </form>
                  </div>

                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
                    <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
                      Security &amp; Password
                    </h2>
                    {authUser?.authProviders?.includes("local") !== false ? (
                      <form onSubmit={handlePasswordChange} className="space-y-4">
                        <div>
                          <label className="block text-sm font-semibold mb-1.5">
                            Current Password
                          </label>
                          <input
                            type="password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            className="input-field"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold mb-1.5">
                            New Password
                          </label>
                          <input
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="input-field"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold mb-1.5">
                            Confirm New Password
                          </label>
                          <input
                            type="password"
                            value={confirmNewPassword}
                            onChange={(e) => setConfirmNewPassword(e.target.value)}
                            className="input-field"
                            required
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={passwordChangeLoading}
                          className="btn-teal w-full py-2.5 text-sm"
                        >
                          {passwordChangeLoading ? "Updating..." : "Update Password"}
                        </button>
                      </form>
                    ) : (
                      <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 text-sm text-slate-600 dark:text-slate-300 flex items-center gap-3">
                        <CheckCircle2 className="w-5 h-5 text-[#08B7B0] shrink-0" />
                        <span>Your account signs in with Google. Password settings are managed through Google.</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {selectedCertificateModal && (
        <Suspense fallback={null}>
          <CertificateModal
            isOpen={Boolean(selectedCertificateModal)}
            onClose={() => setSelectedCertificateModal(null)}
            certificate={selectedCertificateModal}
          />
        </Suspense>
      )}
    </div>
  );
}
