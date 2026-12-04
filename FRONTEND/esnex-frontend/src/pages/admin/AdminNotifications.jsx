import { useState } from "react";
import API from "../../api/axios";

export default function AdminNotifications() {
  const [notificationForm, setNotificationForm] = useState({ title: "", message: "", audience: "All users", priority: "Normal" });
  const [message, setMessage] = useState("");

  const sendNotification = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...notificationForm, sentAt: new Date().toISOString(), isRead: false };
      
      const response = await API.post('/messages/admin/send-notification', payload);
      
      try {
        const existing = JSON.parse(localStorage.getItem('sent_notifications') || '[]');
        existing.unshift(payload);
        localStorage.setItem('sent_notifications', JSON.stringify(existing.slice(0, 200)));
      } catch (e) {
        // ignore storage failures
      }

      setMessage({ type: 'success', text: response.data.message || 'Broadcast successfully propagated to the grid.' });
      setNotificationForm({ title: "", message: "", audience: "All users", priority: "Normal" });
    } catch (err) {
      console.error(err);
      setMessage({ type: 'error', text: err.response?.data?.message || "Signal transmission failed." });
    }
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Page Header */}
      <div className="card p-8 bg-foundation/40 border-primary/20">
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
               <h2 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Broadcast Terminal</h2>
               <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2">Managing Institutional Signal Distribution</p>
            </div>
            <div className="flex items-center gap-3">
               <div className="px-4 py-2 bg-surface border border-border rounded-lg">
                  <span className="text-[10px] font-black uppercase tracking-widest text-text-muted mr-3">System Link:</span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-primary italic">Live Uplink</span>
               </div>
            </div>
         </div>
      </div>

      {/* Editor Terminal */}
      <div className="card p-12 space-y-10 max-w-4xl mx-auto">
         <div className="flex items-center justify-between border-b border-border pb-6">
            <h3 className="text-sm font-black italic uppercase text-text-primary tracking-widest">Inject Signal (Broadcast)</h3>
            <span className="text-[9px] font-black text-text-muted uppercase tracking-[0.3em] italic">Encryption Standard: AES-256-NODE</span>
         </div>

         {message && (
            <div className={`p-6 rounded-2xl border animate-in slide-in-from-top-2 duration-500 ${message.type === 'success' ? 'bg-success/5 border-success/20 text-success' : message.type === 'info' ? 'bg-primary/5 border-primary/20 text-primary' : 'bg-error/5 border-error/20 text-error'}`}>
               <p className="text-[10px] font-black uppercase tracking-widest flex items-center gap-3 italic">
                  <span>{message.type === 'success' ? '✅' : message.type === 'info' ? '📡' : '⚠️'}</span>
                  {message.text}
               </p>
            </div>
         )}

         <form onSubmit={sendNotification} className="space-y-8">
            <div className="space-y-2">
               <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Signal Header (Title)</label>
               <input value={notificationForm.title} onChange={(e) => setNotificationForm({ ...notificationForm, title: e.target.value })} placeholder="Enter broadcast title..." className="w-full px-8 py-5 bg-foundation border border-border rounded-2xl focus:border-primary outline-none transition-all font-black text-sm uppercase tracking-widest italic" required />
            </div>

            <div className="space-y-2">
               <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Signal Payload (Message Content)</label>
               <textarea value={notificationForm.message} onChange={(e) => setNotificationForm({ ...notificationForm, message: e.target.value })} placeholder="Construct institutional message..." rows={6} className="w-full px-8 py-6 bg-foundation border border-border rounded-2xl focus:border-primary outline-none transition-all font-bold text-sm leading-relaxed" required />
            </div>

            <div className="grid md:grid-cols-2 gap-8">
               <div className="space-y-2">
                  <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Target Audience Vector</label>
                  <select value={notificationForm.audience} onChange={(e) => setNotificationForm({ ...notificationForm, audience: e.target.value })} className="w-full px-8 py-5 bg-foundation border border-border rounded-2xl focus:border-primary outline-none transition-all font-black text-[11px] uppercase tracking-widest">
                     <option value="All users">Global Distribution (All Users)</option>
                     <option value="Students">Student Grid Only</option>
                     <option value="Lecturers">Faculty Node Only</option>
                     <option value="Admins">Administrative Sector</option>
                  </select>
               </div>
               <div className="space-y-2">
                  <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 italic">Priority Protocol</label>
                  <select value={notificationForm.priority} onChange={(e) => setNotificationForm({ ...notificationForm, priority: e.target.value })} className="w-full px-8 py-5 bg-foundation border border-border rounded-2xl focus:border-primary outline-none transition-all font-black text-[11px] uppercase tracking-widest">
                     <option value="Normal">Routine Broadcast</option>
                     <option value="High">Urgent Transmission</option>
                     <option value="Critical">System Alert (Critical)</option>
                  </select>
               </div>
            </div>

            <div className="pt-6">
               <button type="submit" className="btn-primary w-full py-6 text-[12px] font-black uppercase tracking-[0.3em] shadow-2xl shadow-primary/30 italic">Initialize Global Broadcast</button>
            </div>
         </form>
      </div>

      {/* Recent Activity Mini Grid */}
      <div className="max-w-4xl mx-auto pt-10">
         <h4 className="text-[10px] font-black uppercase tracking-[0.4em] text-text-muted italic border-b border-border pb-4 mb-6 ml-2">Recent Transmission Logs</h4>
         <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="p-6 rounded-2xl bg-surface border border-border flex items-center justify-between opacity-40 hover:opacity-100 transition-opacity cursor-not-allowed group">
                 <div className="flex items-center gap-6">
                    <div className="w-2 h-2 rounded-full bg-primary/40"></div>
                    <div>
                       <div className="text-[10px] font-black uppercase tracking-widest text-text-primary group-hover:text-primary transition-colors italic">Legacy Signal Node #{i}492</div>
                       <div className="text-[8px] font-medium text-text-muted mt-1 uppercase tracking-widest italic">Broadcast completed 12:00:00</div>
                    </div>
                 </div>
                 <div className="text-[9px] font-black text-text-muted uppercase tracking-widest italic">Archive Stable</div>
              </div>
            ))}
         </div>
      </div>
    </div>
  );
}
