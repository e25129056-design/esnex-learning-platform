import { useEffect, useState } from "react";
import { Bell, Inbox, Mail, Phone, RefreshCw, Send } from "lucide-react";
import toast from "react-hot-toast";
import API from "../../api/axios";

export default function AdminNotifications() {
  const [notificationForm, setNotificationForm] = useState({
    title: "",
    message: "",
    audience: "All users",
    priority: "Normal",
  });
  const [sending, setSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [inquiries, setInquiries] = useState([]);
  const [emailStatus, setEmailStatus] = useState(null);
  const [replyTargetId, setReplyTargetId] = useState(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [loadingInquiries, setLoadingInquiries] = useState(true);
  const [sentHistory, setSentHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("sent_notifications") || "[]");
    } catch {
      return [];
    }
  });

  const loadContactInquiries = async () => {
    setLoadingInquiries(true);
    try {
      const res = await API.get("/messages/admin/contact-inquiries");
      setInquiries(Array.isArray(res.data?.data) ? res.data.data : []);
      if (res.data?.emailStatus) {
        setEmailStatus(res.data.emailStatus);
      }
    } catch (err) {
      console.error("Failed to fetch contact inquiries:", err);
    } finally {
      setLoadingInquiries(false);
    }
  };

  useEffect(() => {
    loadContactInquiries();
  }, []);

  const submitReply = async (inquiryId) => {
    if (!replyDraft.trim()) {
      toast.error("Please enter a reply message.");
      return;
    }
    setSendingReply(true);
    try {
      const res = await API.post(`/messages/admin/contact-inquiries/${inquiryId}/reply`, {
        replyMessage: replyDraft.trim(),
      });
      toast.success(res.data?.message || "Reply sent.");
      if (res.data?.data) {
        setInquiries((prev) =>
          prev.map((item) => (item._id === inquiryId ? res.data.data : item))
        );
      }
      setReplyTargetId(null);
      setReplyDraft("");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send email reply.");
    } finally {
      setSendingReply(false);
    }
  };

  const sendNotification = async (e) => {
    e.preventDefault();
    setSending(true);
    setStatusMessage(null);
    try {
      const payload = {
        ...notificationForm,
        sentAt: new Date().toISOString(),
        isRead: false,
      };
      const response = await API.post("/messages/admin/send-notification", payload);

      const updatedHistory = [payload, ...sentHistory].slice(0, 50);
      setSentHistory(updatedHistory);
      try {
        localStorage.setItem("sent_notifications", JSON.stringify(updatedHistory));
      } catch {
        // ignore storage errors
      }

      const msgText = response.data?.message || "Announcement sent successfully.";
      setStatusMessage({ type: "success", text: msgText });
      toast.success(msgText);
      setNotificationForm({ title: "", message: "", audience: "All users", priority: "Normal" });
    } catch (err) {
      console.error(err);
      const errText = err.response?.data?.message || "Failed to send announcement.";
      setStatusMessage({ type: "error", text: errText });
      toast.error(errText);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* Broadcast Announcement Form */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="w-10 h-10 rounded-xl bg-[#082B59]/10 text-[#082B59] dark:bg-[#08B7B0]/20 dark:text-[#08B7B0] flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
                Send Announcement
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Broadcast updates to students, lecturers, or all users
              </p>
            </div>
          </div>

          {statusMessage && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-medium ${
                statusMessage.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
                  : "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300"
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          <form onSubmit={sendNotification} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Announcement Title
              </label>
              <input
                value={notificationForm.title}
                onChange={(e) =>
                  setNotificationForm({ ...notificationForm, title: e.target.value })
                }
                placeholder="e.g. WASSCE Mock Registration Open"
                className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Message Content
              </label>
              <textarea
                value={notificationForm.message}
                onChange={(e) =>
                  setNotificationForm({ ...notificationForm, message: e.target.value })
                }
                placeholder="Write the message to deliver to recipients..."
                rows={4}
                className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
                required
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Target Audience
                </label>
                <select
                  value={notificationForm.audience}
                  onChange={(e) =>
                    setNotificationForm({ ...notificationForm, audience: e.target.value })
                  }
                  className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
                >
                  <option value="All users">All Users</option>
                  <option value="Students">Students Only</option>
                  <option value="Lecturers">Lecturers Only</option>
                  <option value="Admins">Administrators Only</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Priority
                </label>
                <select
                  value={notificationForm.priority}
                  onChange={(e) =>
                    setNotificationForm({ ...notificationForm, priority: e.target.value })
                  }
                  className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
                >
                  <option value="Normal">Normal</option>
                  <option value="High">High Priority</option>
                  <option value="Critical">Urgent Alert</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#082B59] hover:bg-[#0E3D7A] text-white text-sm font-bold transition-colors disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              {sending ? "Sending..." : "Send Announcement"}
            </button>
          </form>
        </div>

        {/* Contact Us Inquiries Inbox */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#08B7B0]/15 text-[#08B7B0] flex items-center justify-center">
                <Inbox className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
                  Contact Form Inquiries
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {inquiries.length} submitted message(s) • Helpdesk: {emailStatus?.supportEmail || "esnexhelpdesk@gmail.com"}{" "}
                  {emailStatus && (
                    <span className={emailStatus.configured ? "text-emerald-600 font-semibold" : "text-amber-600 font-semibold"}>
                      ({emailStatus.configured ? "SMTP Ready" : "SMTP Password Not Set"})
                    </span>
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadContactInquiries}
              className="p-2 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#08B7B0]"
              title="Refresh inquiries"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
            {loadingInquiries ? (
              <p className="text-sm text-slate-500 py-10 text-center">Loading inquiries...</p>
            ) : inquiries.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Mail className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm text-slate-500">No contact inquiries submitted yet.</p>
              </div>
            ) : (
              inquiries.map((inq) => (
                <div
                  key={inq._id}
                  className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#082B59] dark:text-white">
                        {inq.subject || "General Inquiry"}
                      </p>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {inq.name} • {inq.email}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {inq.status === "resolved" && (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                          Replied
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                        {inq.createdAt ? new Date(inq.createdAt).toLocaleDateString() : ""}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {inq.message}
                  </p>
                  {inq.phone && (
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#08B7B0]" />
                      {inq.phone}
                    </p>
                  )}
                  {inq.adminReply && (
                    <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
                      <span className="font-bold">Sent Reply: </span>
                      {inq.adminReply}
                    </div>
                  )}
                  <div className="pt-1">
                    {replyTargetId === inq._id ? (
                      <div className="space-y-2 mt-2">
                        <textarea
                          value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value)}
                          rows={3}
                          placeholder={`Reply to ${inq.email} from esnexhelpdesk@gmail.com...`}
                          className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs focus:outline-none focus:border-[#08B7B0]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={sendingReply}
                            onClick={() => submitReply(inq._id)}
                            className="px-3 py-1.5 rounded-lg bg-[#082B59] text-white text-xs font-bold hover:bg-[#0E3D7A] disabled:opacity-60"
                          >
                            {sendingReply ? "Sending..." : "Send Email Reply"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTargetId(null);
                              setReplyDraft("");
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTargetId(inq._id);
                          setReplyDraft("");
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#082B59] dark:text-[#08B7B0] hover:underline"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Reply via Email
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Sent Announcements */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <h3 className="text-base font-bold text-[#082B59] dark:text-white">
          Recently Sent Announcements
        </h3>
        {sentHistory.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Announcements you broadcast will appear in this log.
          </p>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {sentHistory.slice(0, 6).map((item, idx) => (
              <div
                key={`${item.sentAt || idx}-${idx}`}
                className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#082B59] dark:text-white truncate">
                    {item.title}
                  </p>
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-[#08B7B0]">
                    {item.audience}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {item.message}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {item.sentAt ? new Date(item.sentAt).toLocaleString() : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
