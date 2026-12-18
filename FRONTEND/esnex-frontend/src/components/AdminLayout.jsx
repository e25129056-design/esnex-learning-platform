import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  FileCheck2,
  GraduationCap,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  Moon,
  Search,
  Shield,
  Sun,
  Target,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { getName, logout } from "../utils/auth";
import messageAPI from "../api/messageAPI";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

const navGroups = [
  {
    title: "Overview",
    items: [
      { label: "Dashboard", section: "overview", to: "/admin", icon: LayoutDashboard },
      { label: "Analytics", section: "analytics", to: "/admin/analytics", icon: BarChart3 },
      { label: "Notifications & Inbox", section: "notifications", to: "/admin/notifications", icon: Bell },
    ],
  },
  {
    title: "Academics",
    items: [
      { label: "Courses", section: "courses", to: "/admin/courses", icon: BookOpen },
      { label: "Assessments", section: "assessments", to: "/admin/assessments", icon: ClipboardCheck },
      { label: "Section Quizzes", section: "section-quizzes", to: "/admin/section-quizzes", icon: FileCheck2 },
      { label: "Homepage CMS", section: "homepage", to: "/admin/homepage", icon: LayoutTemplate },
    ],
  },
  {
    title: "People",
    items: [
      { label: "Users", section: "users", to: "/admin/users", icon: Users },
      { label: "Lecturers", section: "lecturers", to: "/admin/lecturers", icon: UserCheck },
      { label: "Students", section: "students", to: "/admin/students", icon: GraduationCap },
      { label: "Enrollments", section: "enroll", to: "/admin/enroll", icon: UserPlus },
      { label: "Attempts", section: "attempts", to: "/admin/attempts", icon: Target },
    ],
  },
  {
    title: "Operations",
    items: [
      { label: "Payments", section: "payments", to: "/admin/payments", icon: CreditCard },
      { label: "Certificates", section: "certificates", to: "/admin/certificates", icon: Award },
      { label: "Roles & Permissions", section: "roles", to: "/admin/roles", icon: Shield },
    ],
  },
];

export default function AdminLayout() {
  const name = getName() || "Admin";
  const location = useLocation();
  const { user, logout: authContextLogout } = useAuth();
  const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
  const isAdmin = Boolean(
    user && (adminRoles.includes(user.role) || adminRoles.includes(user.roleString))
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);

  const navigate = useNavigate();
  const sidebarRef = useRef(null);
  const { isDark, toggleTheme } = useTheme();

  useEffect(() => {
    if (!user) {
      navigate("/login", { replace: true });
    } else if (!isAdmin) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, isAdmin, navigate]);

  const searchSuggestions = useMemo(() => {
    const items = [];
    navGroups.forEach((group) => {
      group.items.forEach((item) => {
        items.push({ label: item.label, to: item.to });
      });
    });
    return items;
  }, []);

  const filteredSuggestions = searchValue.trim()
    ? searchSuggestions.filter((item) =>
        item.label.toLowerCase().includes(searchValue.trim().toLowerCase())
      )
    : [];

  const activeSection = useMemo(() => {
    const path = location.pathname;
    if (path.includes("/admin/homepage")) return "homepage";
    if (path.includes("/admin/users")) return "users";
    if (path.includes("/admin/enroll")) return "enroll";
    if (path.includes("/admin/courses")) return "courses";
    if (path.includes("/admin/lecturers")) return "lecturers";
    if (path.includes("/admin/students")) return "students";
    if (path.includes("/admin/assessments")) return "assessments";
    if (path.includes("/admin/section-quizzes")) return "section-quizzes";
    if (path.includes("/admin/attempts")) return "attempts";
    if (path.includes("/admin/notifications")) return "notifications";
    if (path.includes("/admin/payments")) return "payments";
    if (path.includes("/admin/certificates")) return "certificates";
    if (path.includes("/admin/roles")) return "roles";
    if (path.includes("/admin/analytics")) return "analytics";
    return "overview";
  }, [location.pathname]);

  const activeSectionLabel = useMemo(() => {
    for (const group of navGroups) {
      const found = group.items.find((n) => n.section === activeSection);
      if (found) return found.label;
    }
    return "Admin Dashboard";
  }, [activeSection]);

  useEffect(() => {
    if (!isSidebarOpen) {
      document.body.style.overflow = "";
      return;
    }
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isSidebarOpen]);

  useEffect(() => {
    if (!user || !isAdmin) return undefined;
    let active = true;
    const fetchUnreadCount = async () => {
      if (
        (typeof document !== "undefined" && document.visibilityState === "hidden") ||
        (typeof navigator !== "undefined" && navigator.onLine === false)
      ) {
        return;
      }
      try {
        const { data } = await messageAPI.getUnreadCount({
          suppressNetworkLog: true,
        });
        if (active) {
          setUnreadCount(data.unreadCount || 0);
        }
      } catch (error) {
        const status = error?.response?.status;
        const isTransientNetworkError =
          !error?.response ||
          error?.code === "ERR_NETWORK" ||
          error?.code === "ERR_CANCELED";
        if (status !== 401 && !isTransientNetworkError) {
          console.error("Error fetching unread messages:", error);
        }
      }
    };
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [user, isAdmin]);

  // All hooks run unconditionally above before early return
  if (!user || !isAdmin) {
    return null;
  }

  const handleNotificationClick = () => {
    navigate("/admin/notifications");
  };

  const handleLogout = () => {
    if (authContextLogout) authContextLogout();
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[60] lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Deep Navy Sidebar */}
      <aside
        ref={sidebarRef}
        className={`fixed lg:sticky top-0 left-0 h-screen w-72 bg-[#082B59] text-white z-[70] flex flex-col border-r border-white/10 transition-transform duration-300 lg:translate-x-0 ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
          <Link to="/admin" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#08B7B0] to-[#069E98] flex items-center justify-center text-white shadow-sm">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="leading-none">
              <span className="text-lg font-extrabold tracking-tight text-white">ESNEX</span>
              <span className="block text-[10px] font-semibold tracking-wider uppercase text-[#F5B82E]">
                Admin Portal
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 pt-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white/90 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#08B7B0]" />
            <span>Back to Public Website</span>
          </Link>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-6 overflow-y-auto custom-scrollbar" aria-label="Admin navigation">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1.5">
              <h3 className="px-3 text-[11px] font-bold uppercase tracking-wider text-white/45">
                {group.title}
              </h3>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.section;
                  return (
                    <Link
                      key={item.label}
                      to={item.to}
                      onClick={() => {
                        if (window.innerWidth < 1024) setIsSidebarOpen(false);
                      }}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                        active
                          ? "bg-[#08B7B0] text-white shadow-md shadow-[#08B7B0]/25"
                          : "text-white/75 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 bg-black/15 space-y-3">
          <div className="flex items-center gap-3 px-2">
            <div className="w-9 h-9 rounded-xl bg-[#08B7B0]/20 border border-[#08B7B0]/40 flex items-center justify-center text-[#08B7B0] font-bold text-sm shrink-0">
              {name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{name}</p>
              <p className="text-xs text-white/60 truncate">Administrator</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 w-full px-3.5 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-xs font-semibold transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-40 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              className="lg:hidden p-2 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1 max-w-md hidden sm:block">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search admin sections or filter lists..."
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#08B7B0]"
              />
              {searchValue.trim() && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2 space-y-1 z-[100]">
                  {filteredSuggestions.length > 0 ? (
                    filteredSuggestions.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setSearchValue("");
                          navigate(item.to);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#F4F7FB] dark:hover:bg-slate-800 flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200"
                      >
                        <span>{item.label}</span>
                        <span className="text-xs font-semibold text-[#08B7B0]">Open</span>
                      </button>
                    ))
                  ) : (
                    <div className="p-3 text-xs text-slate-500 text-center">
                      Filtering current page for "{searchValue}"
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#08B7B0] transition-colors"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4 text-[#F5B82E]" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleNotificationClick}
              className="p-2.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#08B7B0] transition-colors relative"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200 dark:border-slate-700">
              <div className="text-right hidden md:block">
                <p className="text-sm font-bold text-slate-900 dark:text-white leading-tight">{name}</p>
                <p className="text-xs text-[#08B7B0] font-semibold">Admin</p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#082B59] text-white font-bold text-sm flex items-center justify-center">
                {name.charAt(0).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#08B7B0]">
                Admin / {activeSectionLabel}
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white tracking-tight mt-0.5">
                {activeSectionLabel}
              </h1>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage platform courses, assessments, learners, and operations
            </p>
          </div>

          <Outlet context={{ searchTerm: searchValue }} />
        </main>
      </div>
    </div>
  );
}
