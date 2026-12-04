import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import API from "../../api/axios";

export default function AdminEnrollUser() {
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const initialUserId = queryParams.get("userId") || "";

  const [form, setForm] = useState({ userId: initialUserId, productType: "assessment", productId: "" });
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialUserId) {
      setForm(prev => ({ ...prev, userId: initialUserId }));
    }
  }, [initialUserId]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      const response = await API.post(`/auth/users/${form.userId}/enroll`, {
        productType: form.productType,
        productId: form.productId,
      });
      setMessage({ type: "success", text: response.data.message || "Enrollment successful. Node activated." });
    } catch (error) {
      setMessage({ type: "error", text: error.response?.data?.message || "Enrollment protocol failed." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Page Header */}
      <div className="card p-8 bg-foundation/40 border-primary/20">
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
               <h2 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Enrollment Override</h2>
               <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2">Manual Granting of Institutional Access Nodes</p>
            </div>
            <div className="flex items-center gap-3">
               <div className="px-4 py-2 bg-surface border border-border rounded-lg">
                  <span className="text-[10px] font-black uppercase tracking-widest text-text-muted mr-3">Access Level:</span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-primary italic font-black">Authorized</span>
               </div>
            </div>
         </div>
      </div>

      {message && (
        <div className={`p-6 rounded-2xl border animate-in slide-in-from-top-2 ${message.type === 'success' ? 'bg-success/5 border-success/20 text-success' : 'bg-error/5 border-error/20 text-error'}`}>
           <p className="text-[10px] font-black uppercase tracking-widest flex items-center gap-3 italic">
              <span>{message.type === 'success' ? '✅' : '⚠️'}</span>
              {message.text}
           </p>
        </div>
      )}

      {/* Editor Terminal */}
      <div className="card p-12 space-y-10 max-w-2xl mx-auto">
         <div className="flex items-center justify-between border-b border-border pb-6">
            <h3 className="text-sm font-black italic uppercase text-text-primary tracking-widest">Enrollment Injection</h3>
            <span className="text-[9px] font-black text-text-muted uppercase tracking-[0.3em] italic">Manual Protocol</span>
         </div>

         <form onSubmit={handleSubmit} className="space-y-8">
            <div className="space-y-2">
               <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Target User Identity (UID)</label>
               <input value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })} placeholder="6a14599e48d9114de54e63b0..." className="w-full px-8 py-5 bg-foundation border border-border rounded-2xl focus:border-primary outline-none transition-all font-black text-[11px] uppercase tracking-[0.2em] italic" required />
            </div>

            <div className="space-y-2">
               <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Product Sector</label>
               <select value={form.productType} onChange={(e) => setForm({ ...form, productType: e.target.value })} className="w-full px-8 py-5 bg-foundation border border-border rounded-2xl focus:border-primary outline-none transition-all font-black text-[11px] uppercase tracking-widest italic">
                  <option value="assessment">Institutional Assessment</option>
                  <option value="course">System Course</option>
               </select>
            </div>

            <div className="space-y-2">
               <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Sector Identity (Product ID)</label>
               <input value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} placeholder="vwwo5yfu1..." className="w-full px-8 py-5 bg-foundation border border-border rounded-2xl focus:border-primary outline-none transition-all font-black text-[11px] uppercase tracking-[0.2em] italic" required />
            </div>

            <div className="pt-6">
               <button type="submit" disabled={loading} className="btn-primary w-full py-6 text-[12px] font-black uppercase tracking-[0.3em] shadow-2xl shadow-primary/30 italic disabled:opacity-30">
                  {loading ? 'Executing Protocol...' : 'Authorize Manual Enrollment'}
               </button>
            </div>
         </form>
      </div>

      <div className="max-w-2xl mx-auto pt-10">
         <div className="p-8 rounded-3xl bg-surface/30 border border-border/50 border-dashed">
            <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic mb-4">Operational Warning</h4>
            <p className="text-[9px] font-medium text-text-muted leading-relaxed uppercase tracking-widest italic">
               Manual enrollment bypasses the standard financial verification layer. Ensure the user's eligibility is pre-authenticated before executing this protocol. All manual injections are logged in the institutional audit grid.
            </p>
         </div>
      </div>
    </div>
  );
}
