import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import API from "../api/axios";
import GoogleLoginButton from "../components/GoogleLoginButton";

export default function Register() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [loading, setLoading] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm({ ...form, [name]: value });

    // Real-time password validation
    if (name === "password") {
      validatePassword(value);
    }
  };

  const validatePassword = (password) => {
    if (!password) {
      setPasswordError("");
      return;
    }

    if (password.length < 8) {
      setPasswordError("Password must be at least 8 characters");
      return;
    }

    if (!/(?=.*[a-z])/.test(password)) {
      setPasswordError("Password must contain at least one lowercase letter");
      return;
    }

    if (!/(?=.*[A-Z])/.test(password)) {
      setPasswordError("Password must contain at least one uppercase letter");
      return;
    }

    if (!/(?=.*\d)/.test(password)) {
      setPasswordError("Password must contain at least one number");
      return;
    }

    setPasswordError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Final validation before submit
    if (passwordError) {
      toast.error(passwordError);
      return;
    }

    setLoading(true);

    try {
      await API.post("/auth/register", form);
      toast.success("Registration successful. Please login.");
      navigate("/login");
    } catch (err) {
      toast.error(err.response?.data?.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-foundation flex items-center justify-center px-4 py-20 relative overflow-hidden">
      {/* Background Grains/Glows */}
      <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-primary/5 rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2"></div>
      <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-secondary/5 rounded-full blur-[100px] translate-y-1/3 -translate-x-1/3"></div>

      <div className="max-w-md w-full space-y-12 animate-in fade-in slide-in-from-bottom-12 duration-1000 relative z-10">
        <div className="text-center space-y-6">
          <Link to="/" className="text-5xl font-black tracking-tightest text-primary italic mb-10 inline-block group">
            ESNex<span className="text-text-primary group-hover:text-primary transition-colors">Learning</span>
          </Link>
          <div className="space-y-3">
            <h2 className="text-4xl font-black tracking-tightest text-text-primary leading-none italic uppercase">Create Account</h2>
            <p className="text-lg text-text-secondary font-medium italic">Join the elite excellence engine.</p>
          </div>
        </div>
        
        <form className="card p-12 space-y-10 bg-surface/40 backdrop-blur-3xl shadow-2xl shadow-primary/5 border-primary/10 raised-rim inner-glow" onSubmit={handleSubmit}>
          <div className="space-y-3">
            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Full Name</label>
            <div className="relative group">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg opacity-30 group-focus-within:opacity-100 transition-opacity">👤</span>
              <input
                type="text"
                name="name"
                required
                className="w-full pl-12 pr-6 py-4 bg-foundation/30 border border-border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold placeholder:font-medium"
                placeholder="John Doe"
                value={form.name}
                onChange={handleChange}
              />
            </div>
          </div>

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
            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Password</label>
            <div className="relative group">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg opacity-30 group-focus-within:opacity-100 transition-opacity">🔐</span>
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                required
                className={`w-full pl-12 pr-14 py-4 bg-foundation/30 border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold placeholder:font-medium ${passwordError ? 'border-red-500' : 'border-border'}`}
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
            {passwordError && (
              <p className="text-[10px] font-bold text-red-500 italic ml-1">{passwordError}</p>
            )}
            <p className="text-[9px] font-bold text-text-muted italic ml-1">
              8+ chars: Upper, lower, numbers
            </p>
          </div>

          <div className="space-y-6 pt-4">
            <button
              type="submit"
              disabled={loading}
              className="w-full btn-primary py-5 text-xs font-black uppercase tracking-widest shadow-2xl shadow-primary/30 hover:scale-[1.03] active:scale-[0.97] transition-all bg-gradient-to-br from-primary to-primary-hover"
            >
              {loading ? 'Registering...' : 'Create Account'}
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
            Already Member?{' '}
            <Link to="/login" className="text-primary hover:underline ml-1 uppercase tracking-widest decoration-2 underline-offset-4">
              Login here
            </Link>
          </p>
          <div className="flex items-center justify-center gap-6 opacity-30 grayscale hover:grayscale-0 hover:opacity-100 transition-all duration-500">
            <span className="text-[10px] font-black uppercase tracking-widest">WASSCE CERTIFIED</span>
            <span className="text-[10px] font-black uppercase tracking-widest">ISO 27001</span>
          </div>
        </div>
      </div>
    </div>
  );
}
