import { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { Mail, ArrowLeft, KeyRound, GraduationCap } from "lucide-react";
import API from "../api/axios";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const { data } = await API.post("/auth/forgot-password", { email });
      const info =
        data.message || "If an account exists for that email, a reset PIN has been sent.";
      setMessage(info);
      toast.success(info);
    } catch (error) {
      const errorMessage = error?.response?.data?.message || "Unable to send reset PIN.";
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
          <div className="w-12 h-12 rounded-xl bg-[#08B7B0]/10 text-[#08B7B0] flex items-center justify-center mx-auto mb-4">
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-[#082B59] dark:text-white">Forgot Password</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Enter your registered email address and we will send a reset PIN to your inbox.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="forgot-email"
              className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="forgot-email"
                type="email"
                name="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="name@example.com"
                className="input-field pl-10"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !email}
            className="w-full btn-primary py-3 text-sm"
          >
            {loading ? "Sending PIN..." : "Send Reset PIN"}
          </button>
        </form>

        {message && (
          <div className="mt-5 p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200">
            {message}
          </div>
        )}

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2.5 text-center text-sm">
          <Link
            to="/reset-password"
            className="font-semibold text-[#08B7B0] hover:underline"
          >
            Already received a reset PIN? Reset password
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
