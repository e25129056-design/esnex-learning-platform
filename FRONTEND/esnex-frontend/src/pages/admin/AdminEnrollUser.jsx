import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { UserPlus } from "lucide-react";
import toast from "react-hot-toast";
import API from "../../api/axios";

export default function AdminEnrollUser() {
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const initialUserId = queryParams.get("userId") || "";

  const [form, setForm] = useState({
    userId: initialUserId,
    productType: "assessment",
    productId: "",
  });
  const [users, setUsers] = useState([]);
  const [courses, setCourses] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialUserId) {
      setForm((prev) => ({ ...prev, userId: initialUserId }));
    }
  }, [initialUserId]);

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const [usersRes, coursesRes, assessRes] = await Promise.all([
          API.get("/auth/users").catch(() => ({ data: { users: [] } })),
          API.get("/courses").catch(() => ({ data: { courses: [] } })),
          API.get("/assessments/global").catch(() => ({ data: { assessments: [] } })),
        ]);
        setUsers(usersRes.data?.users || []);
        setCourses(coursesRes.data?.courses || []);
        setAssessments(assessRes.data?.assessments || []);
      } catch {
        // non-blocking helper dropdowns
      }
    };
    loadOptions();
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      const response = await API.post(`/auth/users/${form.userId}/enroll`, {
        productType: form.productType,
        productId: form.productId,
      });
      const okMsg = response.data?.message || "User enrolled successfully.";
      setMessage({ type: "success", text: okMsg });
      toast.success(okMsg);
    } catch (error) {
      const errMsg = error.response?.data?.message || "Failed to enroll user.";
      setMessage({ type: "error", text: errMsg });
      toast.error(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const productOptions = form.productType === "course" ? courses : assessments;

  return (
    <div className="space-y-6 pb-16 max-w-2xl mx-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="w-10 h-10 rounded-xl bg-[#082B59]/10 text-[#082B59] dark:bg-[#08B7B0]/20 dark:text-[#08B7B0] flex items-center justify-center">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#082B59] dark:text-white">Manual Enrollment</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Grant a user direct access to a course or global assessment
            </p>
          </div>
        </div>

        {message && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-medium ${
              message.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
                : "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300"
            }`}
          >
            {message.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {users.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Select User
              </label>
              <select
                value={form.userId}
                onChange={(e) => setForm({ ...form, userId: e.target.value })}
                className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
              >
                <option value="">Choose a user or enter ID below...</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              User ID
            </label>
            <input
              value={form.userId}
              onChange={(e) => setForm({ ...form, userId: e.target.value })}
              placeholder="Enter User ID..."
              className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono focus:outline-none focus:border-[#08B7B0]"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Enrollment Type
            </label>
            <select
              value={form.productType}
              onChange={(e) =>
                setForm({ ...form, productType: e.target.value, productId: "" })
              }
              className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
            >
              <option value="assessment">WASSCE / Global Assessment</option>
              <option value="course">Course</option>
            </select>
          </div>

          {productOptions.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Select {form.productType === "course" ? "Course" : "Assessment"}
              </label>
              <select
                value={form.productId}
                onChange={(e) => setForm({ ...form, productId: e.target.value })}
                className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
              >
                <option value="">Choose an item or enter ID below...</option>
                {productOptions.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.title || item.name} {item.subject ? `(${item.subject})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {form.productType === "course" ? "Course ID" : "Assessment ID"}
            </label>
            <input
              value={form.productId}
              onChange={(e) => setForm({ ...form, productId: e.target.value })}
              placeholder="Enter ID..."
              className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono focus:outline-none focus:border-[#08B7B0]"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#082B59] hover:bg-[#0E3D7A] text-white text-sm font-bold transition-colors disabled:opacity-60"
          >
            {loading ? "Processing Enrollment..." : "Grant Access"}
          </button>
        </form>
      </div>

      <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
        <strong>Note:</strong> Manual enrollment grants immediate access without requiring a payment transaction. Verify student details before submitting.
      </div>
    </div>
  );
}
