import { Link, useLocation } from "react-router-dom";
import { useEffect, useRef } from "react";
import {
  Home,
  LayoutDashboard,
  BookOpen,
  ClipboardCheck,
  TrendingUp,
  Sparkles,
  LogOut,
  X,
  GraduationCap,
  Shield,
  Users,
  BarChart3,
  MessageSquare,
} from "lucide-react";
import { getRole, getName, getProfileImage, logout } from "../utils/auth";
import { resolveMediaUrl } from "../utils/subjectAssets";

export default function PremiumSidebar({ isOpen = false, onClose = () => {} }) {
  const role = getRole();
  const name = getName() || "User";
  const location = useLocation();
  const avatar = getProfileImage();

  const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
  const isAdmin = adminRoles.includes(role);

  const studentNavItems = [
    { label: "Home", to: "/", icon: Home },
    { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
    { label: "Courses", to: "/courses", icon: BookOpen },
    { label: "Assessments", to: "/assessments", icon: ClipboardCheck },
    { label: "Progress", to: "/progress", icon: TrendingUp },
    { label: "Messages", to: "/messages", icon: MessageSquare },
    {
      label: "Study Help",
      onClick: () => window.dispatchEvent(new CustomEvent("toggle-ai-assistant")),
      icon: Sparkles,
    },
  ];

  const adminNavItems = [
    { label: "Admin Dashboard", to: "/admin", icon: Shield },
    { label: "Users", to: "/admin/users", icon: Users },
    { label: "Courses", to: "/admin/courses", icon: BookOpen },
    { label: "Analytics", to: "/admin/analytics", icon: BarChart3 },
  ];

  const navItems = isAdmin ? adminNavItems : studentNavItems;
  const isActive = (path) => location.pathname === path;
  const sidebarRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <div className="print:hidden">
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-40"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        ref={sidebarRef}
        className={`fixed top-0 left-0 h-screen w-72 bg-[#082B59] text-white z-50 flex flex-col border-r border-white/10 shadow-2xl transition-transform duration-300 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-5 border-b border-white/10 flex items-center justify-between">
          <Link to="/" onClick={onClose} className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#08B7B0] flex items-center justify-center text-white">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="leading-none">
              <span className="text-lg font-extrabold text-white">ESNEX</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#F5B82E]">
                {isAdmin ? "Admin" : "Learning"}
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            if (item.to) {
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                    active
                      ? "bg-[#08B7B0] text-white"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            }
            return (
              <button
                key={`btn-${idx}`}
                type="button"
                onClick={() => {
                  item.onClick();
                  onClose();
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition-colors text-left"
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#08B7B0]/20 border border-[#08B7B0]/40 flex items-center justify-center font-bold text-sm overflow-hidden shrink-0">
              {avatar ? (
                <img src={resolveMediaUrl(avatar)} alt={name} className="w-full h-full object-cover" />
              ) : (
                name.charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{name}</p>
              <p className="text-xs text-slate-300">{isAdmin ? "Administrator" : "Student"}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              logout();
              onClose();
            }}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-white/10 hover:bg-red-600/80 text-sm font-semibold text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>
    </div>
  );
}
