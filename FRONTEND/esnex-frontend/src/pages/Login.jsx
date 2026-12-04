import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import API from "../api/axios";
import { useAuth } from "../context/AuthContext";
import GoogleLoginButton from "../components/GoogleLoginButton";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [form, setForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const fromPath = location.state?.from;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleAuthSuccess = (data) => {
    login(data);
    toast.success(`Welcome back, ${data.name || "User"}!`);
    const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
    const isAdmin = adminRoles.includes(data.role) || adminRoles.includes(data.roleString);

    if (fromPath && (fromPath.startsWith("/admin") ? isAdmin : true)) {
      navigate(fromPath, { replace: true });
    } else {
      navigate(isAdmin ? "/admin" : "/dashboard", { replace: true });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data } = await API.post("/auth/login", form);
      handleAuthSuccess(data);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-foundation flex items-center justify-center px-4 py-20 relative overflow-hidden">
      {/* Background Grains/Glows */}
      <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-primary/5 rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2"></div>
      <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-secondary/5 rounded-full blur-[100px] translate-y-1/3 -translate-x-1/3"></div>

      <div className="max-w-md w-full space-y-10 animate-in fade-in slide-in-from-bottom-12 duration-1000 relative z-10">
        <div className="text-center space-y-4">
          <Link to="/" className="text-5xl font-black tracking-tightest text-primary italic mb-6 inline-block group">
            ESNex<span className="text-text-primary group-hover:text-primary transition-colors">Learning</span>
          </Link>
          <div className="space-y-2">
            <h2 className="text-3xl font-black tracking-tightest text-text-primary leading-none italic uppercase">Account Login</h2>
            <p className="text-sm text-text-secondary font-medium">Please enter your verified email and password to sign in.</p>
          </div>
        </div>
        
        <form className="card p-10 space-y-8 bg-surface/40 backdrop-blur-3xl shadow-2xl shadow-primary/5 border-primary/10 raised-rim inner-glow" onSubmit={handleSubmit}>
          <div className="space-y-3">
            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Email</label>
            <div className="relative group">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg opacity-30 group-focus-within:opacity-100 transition-opacity">📧</span>
              <input
                type="email"
                name="email"
                required
                className="w-full pl-12 pr-6 py-4 bg-foundation/30 border border-border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold placeholder:font-medium"
                placeholder="name@institution.com"
                value={form.email}
                onChange={handleChange}
              />
            </div>
          </div>
          
          <div className="space-y-3">
            <div className="flex justify-between items-center px-1">
              <label className="text-[10px] font-black text-text-muted uppercase tracking-widest">Password</label>
              <Link to="/forgot-password" size="sm" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline decoration-2 underline-offset-4 italic">Recovery?</Link>
            </div>
            <div className="relative group">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg opacity-30 group-focus-within:opacity-100 transition-opacity">🔐</span>
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                required
                className="w-full pl-12 pr-14 py-4 bg-foundation/30 border border-border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold placeholder:font-medium"
                placeholder="••••••••"
                value={form.password}
                onChange={handleChange}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg hover:bg-primary/10 text-text-muted hover:text-primary transition-all"
              >
                {showPassword ? "👁️" : "👁️‍🗨️"}
              </button>
            </div>
          </div>

          <div className="space-y-5 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full btn-primary py-4 text-xs font-black uppercase tracking-widest shadow-2xl shadow-primary/30 hover:scale-[1.02] active:scale-[0.98] transition-all bg-gradient-to-br from-primary to-primary-hover"
            >
              {loading ? 'Authenticating...' : 'Sign In'}
            </button>
            <div className="flex items-center gap-4">
              <div className="h-[1px] flex-1 bg-border"></div>
              <span className="text-[8px] font-black text-text-muted uppercase tracking-widest italic">OR</span>
              <div className="h-[1px] flex-1 bg-border"></div>
            </div>
            <GoogleLoginButton />
          </div>
        </form>

        <div className="text-center space-y-4">
          <p className="text-text-secondary font-bold text-xs italic">
            New Prospect?{' '}
            <Link to="/register" className="text-primary hover:underline ml-1 uppercase tracking-widest decoration-2 underline-offset-4">
              Create account
            </Link>
          </p>
          <div className="flex items-center justify-center gap-6 opacity-40 grayscale hover:grayscale-0 hover:opacity-100 transition-all duration-500">
            <span className="text-[10px] font-black uppercase tracking-widest">WASSCE CERTIFIED</span>
            <span className="text-[10px] font-black uppercase tracking-widest">ISO 27001</span>
          </div>
        </div>
      </div>
    </div>
  );
}

