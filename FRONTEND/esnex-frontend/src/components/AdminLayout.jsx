import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { getName, logout } from "../utils/auth";
import messageAPI from "../api/messageAPI";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

const navGroups = [
  {
    title: "Intelligence",
    items: [
      { label: "Overview", section: "overview", to: "/admin", icon: "🏠" },
      { label: "Analytics", section: "analytics", to: "/admin/analytics", icon: "📊" },
      { label: "Notifications", section: "notifications", to: "/admin/notifications", icon: "🔔" },
    ]
  },
  {
    title: "Content",
    items: [
      { label: "Courses", section: "courses", to: "/admin/courses", icon: "📚" },
      { label: "Assessments", section: "assessments", to: "/admin/assessments", icon: "📝" },
      { label: "Section Quizzes", section: "section-quizzes", to: "/admin/section-quizzes", icon: "🧠" },
      { label: "Homepage CMS", section: "homepage", to: "/admin/homepage", icon: "🖥️" },
    ]
  },
  {
    title: "Governance",
    items: [
      { label: "Users", section: "users", to: "/admin/users", icon: "👥" },
      { label: "Lecturers", section: "lecturers", to: "/admin/lecturers", icon: "🎓" },
      { label: "Students", section: "students", to: "/admin/students", icon: "👨‍🎓" },
      { label: "Enrollments", section: "enroll", to: "/admin/enroll", icon: "➕" },
      { label: "Attempts", section: "attempts", to: "/admin/attempts", icon: "🎯" },
    ]
  },
  {
    title: "Operations",
    items: [
      { label: "Payments", section: "payments", to: "/admin/payments", icon: "💳" },
      { label: "Certificates", section: "certificates", to: "/admin/certificates", icon: "📜" },
      { label: "Roles & Perms", section: "roles", to: "/admin/roles", icon: "🛡️" },
    ]
  }
];

export default function AdminLayout() {
  const name = getName() || "Admin";
  const location = useLocation();
  const { user } = useAuth();
  const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
  const isAdmin = user && (adminRoles.includes(user.role) || adminRoles.includes(user.roleString));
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

  if (!user || !isAdmin) {
    return null;
  }

  const searchSuggestions = useMemo(() => {
    const items = [];
    navGroups.forEach(group => {
      group.items.forEach(item => {
        items.push({ label: item.label, to: item.to });
      });
    });
    return items;
  }, []);

  const filteredSuggestions = searchValue.trim()
    ? searchSuggestions.filter((item) => item.label.toLowerCase().includes(searchValue.trim().toLowerCase()))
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
    return 'Admin';
  }, [activeSection]);

  useEffect(() => {
    if (!isSidebarOpen) {
      document.body.style.overflow = '';
      return;
    }
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isSidebarOpen]);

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
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, [user]);

  const handleNotificationClick = () => {
    navigate("/admin/notifications");
  };

  return (
    <div className="h-screen bg-foundation flex transition-colors duration-500 overflow-hidden text-text-primary">
      {/* Sidebar Overlay */}
      <div 
        className={`fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] transition-opacity duration-500 lg:hidden ${isSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setIsSidebarOpen(false)}
      />

      {/* Sidebar */}
      <aside ref={sidebarRef} className={`fixed lg:sticky top-0 left-0 h-screen w-80 bg-surface border-r border-border z-[70] flex flex-col transition-all duration-500 lg:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:ml-0'}`}>
        <div className="p-8 border-b border-border flex flex-col gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-primary flex items-center justify-center text-white font-black text-2xl shadow-lg shadow-primary/20 transition-transform hover:rotate-12">E</div>
            <div className="flex flex-col">
              <span className="text-2xl font-black tracking-tightest text-primary italic leading-none">ESNex</span>
              <span className="text-[10px] font-black text-text-muted uppercase tracking-widest mt-1 italic">Learning</span>
            </div>
          </div>
          
          <div className="flex flex-col gap-2">
            <Link to="/" className="flex items-center gap-3 px-4 py-3 rounded-xl bg-foundation border border-border text-xs font-black uppercase tracking-widest hover:border-primary/50 transition-all group">
              <span className="group-hover:-translate-x-1 transition-transform">←</span>
              <span>Back to Website</span>
            </Link>
          </div>
        </div>

        <nav className="flex-1 p-6 space-y-8 overflow-y-auto custom-scrollbar">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-3">
              <h3 className="px-4 text-[10px] font-black uppercase tracking-[0.2em] text-text-muted italic">{group.title}</h3>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <Link
                    key={item.label}
                    to={item.to}
                    onClick={() => {
                      if (window.innerWidth < 1024) setIsSidebarOpen(false);
                    }}
                    className={`flex items-center gap-4 px-4 py-3.5 rounded-xl transition-all group ${activeSection === item.section ? 'bg-primary text-white shadow-xl shadow-primary/20' : 'text-text-secondary hover:bg-foundation hover:text-primary'}`}
                  >
                    <span className="text-xl transition-transform group-hover:scale-125 duration-500">{item.icon}</span>
                    <span className="text-[11px] font-black uppercase tracking-widest">{item.label}</span>
                    {activeSection === item.section && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-8 mt-auto border-t border-border bg-foundation/50">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-black">
              {name.charAt(0)}
            </div>
            <div className="flex flex-col min-w-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-text-muted truncate">Verified Operator</p>
              <p className="text-xs font-black tracking-tightest truncate italic uppercase">{name}</p>
            </div>
          </div>
          <button onClick={logout} className="flex items-center gap-4 w-full px-4 py-3.5 rounded-xl text-error bg-error/5 hover:bg-error/10 transition-all group">
            <span className="text-xl group-hover:rotate-12 transition-transform duration-500">🚪</span>
            <span className="text-[11px] font-black uppercase tracking-widest">Terminate Session</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main id="admin-main" className={`flex-1 transition-all duration-700 h-screen overflow-y-auto relative ${isSidebarOpen ? 'ml-80 lg:ml-0' : 'ml-0'}`}>
        {/* Header */}
        <header className="h-24 bg-surface/80 backdrop-blur-xl border-b border-border sticky top-0 z-40 px-6 lg:px-10 flex items-center justify-between">
          <div className="flex items-center gap-4 flex-1">
            <button className="lg:hidden w-12 h-12 rounded-xl bg-foundation border border-border flex items-center justify-center text-xl" onClick={() => setIsSidebarOpen(true)}>☰</button>
            
            <div className="hidden md:flex relative group flex-1 max-w-xl ml-4">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg opacity-30 group-focus-within:opacity-100 transition-opacity">🔍</span>
              <input 
                type="text" 
                placeholder="Universal command search..." 
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                className="pl-12 pr-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-black text-[11px] uppercase tracking-widest w-full text-text-primary"
              />
              {searchValue.trim() && (
                <div className="absolute top-full left-0 right-0 mt-4 bg-surface border border-border rounded-2xl shadow-2xl p-4 space-y-2 animate-in fade-in slide-in-from-top-2 z-[100]">
                  {filteredSuggestions.length > 0 ? filteredSuggestions.map((item) => (
                    <button
                      key={item.label}
                      onClick={() => {
                        setSearchValue("");
                        navigate(item.to);
                      }}
                      className="w-full text-left px-6 py-4 rounded-xl hover:bg-foundation flex items-center justify-between group"
                    >
                      <span className="text-xs font-black uppercase tracking-widest italic">{item.label}</span>
                      <span className="text-[10px] opacity-0 group-hover:opacity-100 transition-opacity uppercase font-black text-primary">Execute →</span>
                    </button>
                  )) : (
                    <div className="p-4 text-[10px] font-black uppercase tracking-widest text-text-muted italic text-center">No cognitive matches found</div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 lg:gap-6">
            <button onClick={toggleTheme} className="w-10 h-10 rounded-xl bg-foundation border border-border flex items-center justify-center text-lg hover:bg-primary/5 transition-colors">
              {isDark ? "☀️" : "🌙"}
            </button>
            <button onClick={handleNotificationClick} className="w-10 h-10 rounded-xl bg-foundation border border-border flex items-center justify-center text-lg hover:bg-primary/5 transition-colors relative">
              🔔
              {unreadCount > 0 && <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-error text-white text-[10px] flex items-center justify-center font-black border-2 border-surface animate-pulse">{unreadCount}</span>}
            </button>
            <div className="flex items-center gap-3 pl-3 border-l border-border">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-black tracking-tightest">{name}</p>
                <p className="text-[10px] font-black uppercase tracking-widest text-primary italic">Root Level Admin</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-black text-xl shadow-lg shadow-primary/5 transition-transform hover:rotate-6 cursor-pointer">
                {name.charAt(0)}
              </div>
            </div>
          </div>
        </header>

        {/* Content Area */}
        <section className="p-6 lg:p-12 max-w-7xl mx-auto space-y-12 animate-in fade-in slide-in-from-bottom-8 duration-1000 pb-32">
          <div className="border-b border-border pb-10">
            <div className="flex items-center gap-4 mb-4">
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary italic">Terminal / {activeSectionLabel}</span>
            </div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-black tracking-tightest italic leading-none uppercase text-text-primary">{activeSectionLabel}</h1>
            <p className="text-sm text-text-muted italic mt-4 max-w-2xl">Verified administrative environment. All operations are logged and monitored in the platform secure layer.</p>
          </div>
          <Outlet context={{ searchTerm: searchValue }} />
        </section>
      </main>
    </div>
  );
}
