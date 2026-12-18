import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Mail, Lock, KeyRound, Eye, EyeOff, ArrowLeft, GraduationCap } from "lucide-react";
import API from "../api/axios";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    email: "",
    pin: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage("");

    if (form.newPassword !== form.confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const { data } = await API.post("/auth/reset-password", {
        email: form.email,
        pin: form.pin,
        newPassword: form.newPassword,
      });
      toast.success(data.message || "Password has been reset.");
      navigate("/login");
    } catch (error) {
      const errorMessage = error?.response?.data?.message || "Unable to reset password.";
      setMessage(errorMessage);
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg p-8 sm:p-10">
        <div className="mb-7 text-center">
          <Link to="/" className="inline-flex items-center gap-2 mb-5">
            <div className="w-9 h-9 rounded-lg bg-[#082B59] flex items-center justify-center text-white">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="text-lg font-extrabold text-[#082B59] dark:text-white">
              ESNEX Learning
            </span>
          </Link>
          <h1 className="text-2xl font-bold text-[#082B59] dark:text-white">Reset Password</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Enter the PIN sent to your email and choose a new password.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                required
                autoComplete="email"
                placeholder="name@example.com"
                className="input-field pl-10"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Reset PIN
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                name="pin"
                value={form.pin}
                onChange={handleChange}
                required
                autoComplete="one-time-code"
                placeholder="6-digit PIN"
                className="input-field pl-10 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              New Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? "text" : "password"}
                name="newPassword"
                value={form.newPassword}
                onChange={handleChange}
                required
                autoComplete="new-password"
                placeholder="Enter new password"
                className="input-field pl-10 pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? "text" : "password"}
                name="confirmPassword"
                value={form.confirmPassword}
                onChange={handleChange}
                required
                autoComplete="new-password"
                placeholder="Confirm new password"
                className="input-field pl-10"
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="w-full btn-primary py-3 text-sm mt-2">
            {loading ? "Resetting password..." : "Reset Password"}
          </button>
        </form>

        {message && (
          <div className="mt-4 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {message}
          </div>
        )}

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2.5 text-center text-sm">
          <Link to="/forgot-password" className="font-semibold text-[#08B7B0] hover:underline">
            Request another reset PIN
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center justify-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-[#082B59] dark:hover:text-white font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
