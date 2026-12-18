import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import { Mail, Lock, Eye, EyeOff, ArrowRight, GraduationCap, CheckCircle2 } from "lucide-react";
import API from "../api/axios";
import { useAuth } from "../context/AuthContext";
import GoogleLoginButton, { isGoogleSignInConfigured } from "../components/GoogleLoginButton";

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
      toast.error(error?.response?.data?.message || "Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-5xl grid lg:grid-cols-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
        {/* Left Brand Panel */}
        <div className="hidden lg:flex flex-col justify-between p-10 bg-gradient-to-br from-[#082B59] to-[#0B3975] text-white">
          <div className="space-y-6">
            <Link to="/" className="inline-flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#08B7B0] flex items-center justify-center text-white">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="leading-none">
                <span className="text-xl font-extrabold tracking-tight text-white">ESNEX</span>
                <span className="block text-[11px] font-semibold tracking-wider uppercase text-[#F5B82E]">
                  Learning
                </span>
              </div>
            </Link>

            <div className="pt-4 space-y-4">
              <h1 className="text-3xl font-extrabold leading-tight text-white">
                Continue Your Learning &amp; Exam Preparation
              </h1>
              <p className="text-sm text-slate-200 leading-relaxed">
                Access structured video courses, WASSCE CBT practice assessments, oral exams, and official certificates from anywhere.
              </p>
            </div>
          </div>

          <ul className="space-y-3 text-sm text-slate-100">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#08B7B0] shrink-0" />
              <span>Expert-led subjects aligned to WASSCE curricula</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#08B7B0] shrink-0" />
              <span>Real-time exam timer and instant analytics</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#08B7B0] shrink-0" />
              <span>Verifiable certificates &amp; academic transcripts</span>
            </li>
          </ul>
        </div>

        {/* Right Login Form */}
        <div className="p-8 sm:p-10 lg:p-12 flex flex-col justify-center">
          <div className="mb-8">
            <div className="lg:hidden mb-6">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#082B59] flex items-center justify-center text-white">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <span className="text-lg font-extrabold text-[#082B59] dark:text-white">
                  ESNEX Learning
                </span>
              </Link>
            </div>
            <h2 className="text-2xl font-bold text-[#082B59] dark:text-white">
              Sign in to your account
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Enter your email and password to access your portal.
            </p>
          </div>

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={form.email}
                  onChange={handleChange}
                  className="input-field pl-10"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-[#08B7B0] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={form.password}
                  onChange={handleChange}
                  className="input-field pl-10 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-primary py-3 text-sm"
            >
              {loading ? "Signing in..." : "Sign In"}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>

            {isGoogleSignInConfigured && (
              <>
                <div className="relative flex items-center py-1">
                  <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                  <span className="px-3 text-xs font-medium text-slate-400 uppercase">or</span>
                  <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                </div>

                <GoogleLoginButton />
              </>
            )}
          </form>

          <p className="mt-7 text-center text-sm text-slate-600 dark:text-slate-400">
            Don&apos;t have an account?{" "}
            <Link to="/register" className="font-semibold text-[#082B59] dark:text-[#08B7B0] hover:underline">
              Create free account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
