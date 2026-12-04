import { Link, useLocation, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { isLoggedIn, getRole, getName, getProfileImage, logout as authLogout } from "../utils/auth";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export default function Navbar({ _onUserClick, sidebarOpen }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout: authContextLogout } = useAuth();
  const loggedIn = Boolean(user || isLoggedIn());
  const activeRole = user?.role || user?.roleString || getRole();
  const name = user?.name || getName();
  const { isDark, toggleTheme } = useTheme();

  const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
  const isAdmin = adminRoles.includes(activeRole);

  const handleLogout = () => {
    if (authContextLogout) authContextLogout();
    authLogout();
    navigate("/");
  };

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  if (location.pathname.startsWith("/admin")) return null;

  const closeMobileMenu = () => setMobileMenuOpen(false);

  return (
    <nav className={`fixed top-0 right-0 z-50 transition-all duration-500 ${scrolled ? "py-4 bg-surface/90 backdrop-blur-xl border-b border-border shadow-xl shadow-primary/5" : "py-6 bg-transparent"} ${sidebarOpen ? 'left-[260px]' : 'left-0'}`}>
      <div className="max-w-7xl mx-auto px-8 flex items-center justify-between">
        <Link to="/" className="text-4xl font-black tracking-tightest text-primary italic group flex items-center gap-1">
          ESNex<span className="text-text-primary group-hover:text-primary transition-colors italic">Learning</span>
        </Link>

        {/* Desktop Nav */}
        <div className="hidden lg:flex items-center gap-10 ml-[30px]">
          <div className="flex items-center gap-8">
            {['Home', 'Courses', 'Assessments', 'About', 'Contact'].map((item) => (
              <Link
                key={item}
                to={item === 'Home' ? '/' : `/${item.toLowerCase()}`}
                className={`text-base font-black uppercase tracking-widest transition-all relative group py-2 ${location.pathname === (item === 'Home' ? '/' : `/${item.toLowerCase()}`) ? 'text-primary' : 'text-text-secondary hover:text-primary'}`}
              >
                {item}
                <span className={`absolute bottom-0 left-0 w-full h-0.5 bg-primary transform origin-left transition-transform duration-300 ${location.pathname === (item === 'Home' ? '/' : `/${item.toLowerCase()}`) ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'}`}></span>
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-4 pl-8 border-l border-border">
            {!loggedIn ? (
              <div className="flex items-center gap-3">
                <Link to="/login" className="text-xs font-black uppercase tracking-widest text-text-primary hover:text-primary transition-colors px-3">Sign In</Link>
                <Link to="/register" className="btn-primary py-2.5 px-6 text-xs uppercase tracking-widest shadow-lg shadow-primary/20">Get Started</Link>
                <button
                  onClick={toggleTheme}
                  className="w-9 h-9 rounded-xl bg-foundation border border-border flex items-center justify-center text-lg hover:bg-primary/10 hover:border-primary/30 transition-all group"
                  title="Toggle Appearance"
                >
                  <span className="group-hover:rotate-12 transition-transform duration-500">
                    {isDark ? "☀️" : "🌙"}
                  </span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                {isAdmin ? (
                  <button
                    onClick={() => navigate("/admin")}
                    className={`px-4 py-2.5 rounded-xl font-black uppercase tracking-wider text-xs flex items-center gap-2 border transition-all ${location.pathname.startsWith('/admin') ? 'bg-primary text-white border-primary shadow-md' : 'bg-primary/10 text-primary border-primary/30 hover:bg-primary/20'}`}
                  >
                    <span>🛡️</span>
                    <span>Admin Console</span>
                  </button>
                ) : (
                  <button
                    onClick={() => navigate("/dashboard")}
                    className={`px-4 py-2.5 rounded-xl font-black uppercase tracking-wider text-xs flex items-center gap-2 border transition-all ${location.pathname.startsWith('/dashboard') ? 'bg-secondary text-white border-secondary shadow-md' : 'bg-surface text-text-primary border-border hover:bg-border/60'}`}
                  >
                    {getProfileImage() ? (
                      <img src={getProfileImage()} alt={name} className="w-5 h-5 rounded-lg object-cover border border-primary/20" />
                    ) : (
                      <span>👨‍🎓</span>
                    )}
                    <span>Student View</span>
                  </button>
                )}
                <button
                  onClick={handleLogout}
                  className="w-10 h-10 rounded-xl bg-error/10 text-error flex items-center justify-center text-xl hover:bg-error/20 transition-all border border-error/10"
                  title="Sign Out"
                >
                  🚪
                </button>
                <button
                  onClick={toggleTheme}
                  className="w-9 h-9 rounded-xl bg-foundation border border-border flex items-center justify-center text-lg hover:bg-primary/10 hover:border-primary/30 transition-all group"
                  title="Toggle Appearance"
                >
                  <span className="group-hover:rotate-12 transition-transform duration-500">
                    {isDark ? "☀️" : "🌙"}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile/Desktop menu button area */}
        <div className="flex items-center gap-4">
          <button
            className="p-3 bg-foundation border border-border rounded-xl text-text-primary"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            <div className="w-6 h-5 relative flex flex-col justify-between">
              <span className={`w-full h-0.5 bg-current rounded-full transition-all ${mobileMenuOpen ? 'rotate-45 translate-y-2' : ''}`}></span>
              <span className={`w-full h-0.5 bg-current rounded-full transition-all ${mobileMenuOpen ? 'opacity-0' : ''}`}></span>
              <span className={`w-full h-0.5 bg-current rounded-full transition-all ${mobileMenuOpen ? '-rotate-45 -translate-y-2' : ''}`}></span>
            </div>
          </button>
        </div>
      </div>


      {/* Mobile Menu */}
      <div className={`fixed inset-0 w-screen h-screen bg-foundation z-[90] lg:hidden transition-all duration-700 overflow-hidden ${mobileMenuOpen ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-full pointer-events-none'}`}>
        <div className="flex flex-col items-center justify-center h-full gap-8 p-8 relative">
          <div className="absolute top-8 left-8">
            <button
              onClick={toggleTheme}
              className="w-10 h-10 rounded-xl bg-foundation border border-border flex items-center justify-center text-xl hover:bg-primary/10 hover:border-primary/30 transition-all group"
              title="Toggle Appearance"
            >
              <span className="group-hover:rotate-12 transition-transform duration-500">
                {isDark ? "☀️" : "🌙"}
              </span>
            </button>
          </div>
          <button 
            onClick={closeMobileMenu}
            className="absolute top-8 right-8 w-12 h-12 rounded-xl bg-surface border border-border flex items-center justify-center text-2xl text-text-primary"
          >
            ✕
          </button>
          
          <div className="flex flex-col items-center gap-6">
            {['Home', 'Courses', 'Assessments', 'About', 'Contact'].map((item) => (
              <Link
                key={item}
                to={item === 'Home' ? '/' : `/${item.toLowerCase()}`}
                onClick={closeMobileMenu}
                className="text-3xl font-black tracking-tightest uppercase italic text-text-primary hover:text-primary transition-all hover:scale-105 active:scale-95"
              >
                {item}
              </Link>
            ))}
          </div>

          <div className="w-full max-w-xs space-y-3 pt-6 border-t border-border">
            {!loggedIn ? (
              <>
                <Link to="/login" onClick={closeMobileMenu} className="w-full py-4 bg-surface border border-border rounded-xl font-black uppercase tracking-widest text-center block text-text-primary text-xs">Sign In</Link>
                <Link to="/register" onClick={closeMobileMenu} className="w-full btn-primary py-4 text-xs uppercase tracking-widest shadow-xl shadow-primary/20 text-center block">Create account</Link>
              </>
            ) : (
              <>
                {isAdmin ? (
                  <Link
                    to="/admin"
                    onClick={closeMobileMenu}
                    className="w-full py-3.5 bg-primary/10 border border-primary/30 rounded-xl font-black uppercase tracking-wider text-center block text-primary text-xs"
                  >
                    🛡️ Admin Console
                  </Link>
                ) : (
                  <Link
                    to="/dashboard"
                    onClick={closeMobileMenu}
                    className="w-full py-3.5 bg-secondary/10 border border-secondary/30 rounded-xl font-black uppercase tracking-wider text-center block text-secondary text-xs"
                  >
                    👨‍🎓 Student View
                  </Link>
                )}
                <button
                  onClick={() => { handleLogout(); closeMobileMenu(); }}
                  className="w-full py-4 bg-error/10 border border-error/20 text-error rounded-xl font-black uppercase tracking-widest text-xs"
                >
                  Logout 🚪
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
