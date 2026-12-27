import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Search,
  Menu,
  X,
  User,
  LogOut,
  ShieldCheck,
  LayoutDashboard,
  Sun,
  Moon,
  GraduationCap,
} from "lucide-react";
import { isLoggedIn, getRole, getName, getProfileImage, logout as authLogout } from "../utils/auth";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { resolveMediaUrl } from "../utils/subjectAssets";
import PWAInstallButton from "./PWAInstallButton";

export default function Navbar({ onUserClick }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout: authContextLogout } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const loggedIn = Boolean(user || isLoggedIn());
  const activeRole = user?.role || user?.roleString || getRole();
  const name = user?.name || getName() || "Student";
  const profileImg = getProfileImage();

  const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
  const isAdmin = adminRoles.includes(activeRole);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  if (location.pathname.startsWith("/admin")) return null;

  const navLinks = [
    { label: "Home", to: "/" },
    { label: "Subjects", to: "/courses" },
    { label: "Assessments", to: "/assessments" },
    { label: "About", to: "/about" },
    { label: "Contact", to: "/contact" },
  ];

  const handleLogout = () => {
    if (authContextLogout) authContextLogout();
    authLogout();
    setMobileMenuOpen(false);
    navigate("/");
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    setMobileMenuOpen(false);
    navigate(q ? `/courses?q=${encodeURIComponent(q)}` : "/courses");
  };

  const isActive = (to) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  return (
    <header
      className={`sticky top-0 z-50 w-full bg-[#082B59] text-white transition-shadow duration-200 print:hidden ${
        scrolled ? "shadow-lg shadow-[#082B59]/20" : "border-b border-white/10"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left: ESNEX Learning Logo */}
        <Link
          to="/"
          className="flex items-center gap-2.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#08B7B0] rounded-lg"
        >
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#08B7B0] to-[#069E98] flex items-center justify-center text-white shadow-sm">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="leading-none whitespace-nowrap">
            <span className="text-lg font-extrabold tracking-tight text-white">ESNEX</span>
            <span className="block text-[10px] font-semibold tracking-wider uppercase text-[#F5B82E]">
              Learning
            </span>
          </div>
        </Link>

        {/* Center: Primary Navigation */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
          {navLinks.map((link) => {
            const active = isActive(link.to);
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? "text-[#F5B82E] bg-white/10"
                    : "text-white/85 hover:text-white hover:bg-white/5"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Search, Theme & Account Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Expandable Search */}
          {searchOpen ? (
            <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search courses..."
                autoFocus
                className="w-44 lg:w-56 px-3 py-1.5 rounded-l-lg bg-white text-[#082B59] text-sm placeholder:text-slate-400 outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-[#08B7B0] hover:bg-[#069E98] text-white rounded-r-lg text-sm font-semibold"
                aria-label="Submit search"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="ml-1.5 p-1.5 text-white/75 hover:text-white rounded-lg"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden sm:inline-flex p-2 rounded-lg text-white/85 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Search courses"
              title="Search courses"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          <PWAInstallButton compact />

          <button
            type="button"
            onClick={toggleTheme}
            className="hidden sm:inline-flex p-2 rounded-lg text-white/85 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Toggle color theme"
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {isDark ? <Sun className="w-4 h-4 text-[#F5B82E]" /> : <Moon className="w-4 h-4" />}
          </button>

          <div className="hidden lg:flex items-center gap-2.5">
            {!loggedIn ? (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-white border border-white/25 hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#08B7B0] hover:bg-[#069E98] text-white shadow-sm transition-colors whitespace-nowrap"
                >
                  Get Started
                </Link>
              </>
            ) : (
              <>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => navigate("/admin")}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#08B7B0] hover:bg-[#069E98] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Admin Console</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => (onUserClick ? onUserClick() : navigate("/dashboard"))}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    {profileImg ? (
                      <img
                        src={resolveMediaUrl(profileImg, "")}
                        alt={name}
                        className="w-5 h-5 rounded-full object-cover border border-white/30"
                      />
                    ) : (
                      <LayoutDashboard className="w-4 h-4 text-[#08B7B0]" />
                    )}
                    <span>Dashboard</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg text-white hover:bg-white/10 transition-colors"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#061F42] border-t border-white/10 px-4 py-5 space-y-4">
          <form onSubmit={handleSearchSubmit} className="flex items-center">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search courses or subjects..."
              className="flex-1 px-3.5 py-2 rounded-l-lg bg-white text-[#082B59] text-sm outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-[#08B7B0] text-white rounded-r-lg text-sm font-semibold"
            >
              Search
            </button>
          </form>

          <nav className="flex flex-col space-y-1">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileMenuOpen(false)}
                className={`px-3.5 py-2.5 rounded-lg text-sm font-semibold ${
                  isActive(link.to)
                    ? "bg-white/10 text-[#F5B82E]"
                    : "text-white/90 hover:bg-white/5"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="pt-3 border-t border-white/10 flex flex-col gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-white/5 text-sm font-semibold text-white"
            >
              <span>{isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}</span>
              {isDark ? <Sun className="w-4 h-4 text-[#F5B82E]" /> : <Moon className="w-4 h-4" />}
            </button>

            {!loggedIn ? (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 text-center rounded-lg border border-white/25 text-white text-sm font-semibold"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 text-center rounded-lg bg-[#08B7B0] text-white text-sm font-semibold"
                >
                  Get Started
                </Link>
              </div>
            ) : (
              <>
                <Link
                  to={isAdmin ? "/admin" : "/dashboard"}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#08B7B0] text-white text-sm font-semibold"
                >
                  {isAdmin ? <ShieldCheck className="w-4 h-4" /> : <User className="w-4 h-4" />}
                  <span>{isAdmin ? "Admin Console" : "Student Dashboard"}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="py-2.5 rounded-lg bg-red-500/20 text-red-200 text-sm font-semibold"
                >
                  Sign Out
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
