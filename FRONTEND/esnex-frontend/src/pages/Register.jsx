import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { User, Mail, Lock, Eye, EyeOff, ArrowRight, GraduationCap, CheckCircle2 } from "lucide-react";
import API from "../api/axios";
import GoogleLoginButton, { isGoogleSignInConfigured } from "../components/GoogleLoginButton";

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

  const validatePassword = (password) => {
    if (!password) {
      setPasswordError("");
      return;
    }
    if (password.length < 8) {
      setPasswordError("Password must be at least 8 characters.");
      return;
    }
    if (!/(?=.*[a-z])/.test(password)) {
      setPasswordError("Include at least one lowercase letter.");
      return;
    }
    if (!/(?=.*[A-Z])/.test(password)) {
      setPasswordError("Include at least one uppercase letter.");
      return;
    }
    if (!/(?=.*\d)/.test(password)) {
      setPasswordError("Include at least one number.");
      return;
    }
    setPasswordError("");
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (name === "password") {
      validatePassword(value);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (passwordError) {
      toast.error(passwordError);
      return;
    }

    setLoading(true);
    try {
      await API.post("/auth/register", form);
      toast.success("Account created! Please sign in.");
      navigate("/login");
    } catch (err) {
      toast.error(err.response?.data?.message || "Registration failed");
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
                Build Your Future With ESNEX Learning
              </h1>
              <p className="text-sm text-slate-200 leading-relaxed">
                Create your free learner account to browse our course catalog, practice authentic WASSCE CBT exams, and track your academic progress.
              </p>
            </div>
          </div>

          <ul className="space-y-3 text-sm text-slate-100">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#08B7B0] shrink-0" />
              <span>Free access to preview lessons across core subjects</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#08B7B0] shrink-0" />
              <span>Pay locally in Gambian Dalasi (D) via Modem Pay &amp; Wave</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#08B7B0] shrink-0" />
              <span>Instant feedback and downloadable transcripts</span>
            </li>
          </ul>
        </div>

        {/* Right Register Form */}
        <div className="p-8 sm:p-10 lg:p-12 flex flex-col justify-center">
          <div className="mb-7">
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
              Create your account
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Get started in less than a minute.
            </p>
          </div>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label
                htmlFor="reg-name"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-name"
                  type="text"
                  name="name"
                  required
                  autoComplete="name"
                  placeholder="Enter your full name"
                  value={form.name}
                  onChange={handleChange}
                  className="input-field pl-10"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-email"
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
              <label
                htmlFor="reg-password"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  required
                  autoComplete="new-password"
                  placeholder="Create a strong password"
                  value={form.password}
                  onChange={handleChange}
                  className={`input-field pl-10 pr-11 ${passwordError ? "border-red-500 focus:border-red-500" : ""}`}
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
              {passwordError ? (
                <p className="text-xs text-red-600 mt-1">{passwordError}</p>
              ) : (
                <p className="text-xs text-slate-500 mt-1">
                  Minimum 8 characters with uppercase, lowercase, and a number.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-teal py-3 text-sm mt-2"
            >
              {loading ? "Creating account..." : "Create Account"}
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

          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
            Already have an account?{" "}
            <Link to="/login" className="font-semibold text-[#082B59] dark:text-[#08B7B0] hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
