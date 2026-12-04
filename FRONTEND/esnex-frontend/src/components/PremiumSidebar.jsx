import { Link, useLocation } from "react-router-dom";
import { useEffect, useRef } from "react";
import { getRole, getName, getProfileImage, logout } from "../utils/auth";
import "../styles/premium-sidebar.css";

export default function PremiumSidebar({ isOpen = false, onClose = () => {} }) {
  const role = getRole();
  const name = getName() || "User";
  const location = useLocation();

  const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
  const isAdmin = adminRoles.includes(role);

  const studentNavItems = [
    { label: "Home", to: "/", icon: "🏠" },
    { label: "Student View", to: "/dashboard", icon: "📊" },
    { label: "Courses", to: "/courses", icon: "📚" },
    { label: "Quizzes", to: "/quizzes", icon: "✏️" },
    { label: "Student Assessment", to: "/assessments", icon: "📋" },
    { label: "Progress", to: "/progress", icon: "📈" },
    { label: "AI Assistant", onClick: () => window.dispatchEvent(new CustomEvent('toggle-ai-assistant')), icon: "🤖" },
  ];

  const adminNavItems = [
    { label: "Admin Console", to: "/admin", icon: "📊" },
    { label: "Users", to: "/admin/users", icon: "👥" },
    { label: "Courses", to: "/admin/courses", icon: "📚" },
    { label: "Analytics", to: "/admin/analytics", icon: "📈" },
  ];

  const navItems = isAdmin ? adminNavItems : studentNavItems;

  const isActive = (path) => location.pathname === path;
  const sidebarRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !sidebarRef.current) return;

    const sidebar = sidebarRef.current;
    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusableElements = Array.from(document.querySelectorAll(focusableSelector)).filter(
      (el) => sidebar.contains(el) || el.classList.contains("sidebar-overlay")
    );
    const firstFocusable = focusableElements[0];
    const lastFocusable = focusableElements[focusableElements.length - 1];

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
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
  }, [isOpen, onClose]);

  return (
    <>
      {/* Sidebar */}
      <aside ref={sidebarRef} className={`premium-sidebar ${isOpen ? "open" : ""}`}>
        {/* Header */}
        <div className="sidebar-header">
          <Link to="/" className="sidebar-brand">
            <div className="sidebar-brand-icon">E</div>
            <div className="sidebar-brand-text">
              <span>ESNex Learning</span>
              <small>{role === "admin" ? "Admin" : "Learn"}</small>
            </div>
          </Link>
          <button 
            className="sidebar-close"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            ✕
          </button>
        </div>

        {/* Navigation */}
        <nav className="sidebar-nav">
          {navItems.map((item, idx) => (
            item.to ? (
              <Link
                key={item.to}
                to={item.to}
                className={`sidebar-link ${isActive(item.to) ? "active" : ""}`}
                onClick={onClose}
              >
                <span className="sidebar-link-icon">{item.icon}</span>
                <span className="sidebar-link-label">{item.label}</span>
              </Link>
            ) : (
              <button
                key={`btn-${idx}`}
                className="sidebar-link w-full text-left"
                onClick={() => {
                  item.onClick();
                  onClose();
                }}
              >
                <span className="sidebar-link-icon">{item.icon}</span>
                <span className="sidebar-link-label">{item.label}</span>
              </button>
            )
          ))}
        </nav>

        {/* Footer */}
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="user-avatar overflow-hidden">
              {getProfileImage() ? (
                <img src={getProfileImage()} alt={name} className="w-full h-full object-cover" />
              ) : (
                name.charAt(0).toUpperCase()
              )}
            </div>
            <div className="user-info">
              <p className="user-name">{name}</p>
              <p className="user-role">{role === "admin" ? "Administrator" : "Student"}</p>
            </div>
          </div>
          <button 
            className="sidebar-logout"
            onClick={() => {
              logout();
              onClose();
            }}
          >
            Logout
          </button>
        </div>
      </aside>

      {/* Overlay */}
      {isOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          onClick={onClose}
          aria-label="Close sidebar"
        />
      )}
    </>
  );
}
