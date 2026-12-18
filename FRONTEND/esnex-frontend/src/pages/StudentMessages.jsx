import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Mail, MailOpen, Trash2, CheckCheck, Paperclip, Inbox } from "lucide-react";
import messageAPI from "../api/messageAPI";

export default function StudentMessages() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [filter, setFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchMessages = async () => {
    try {
      setLoading(true);
      const filterObj = {};
      if (filter === "unread") filterObj.isRead = "false";
      if (filter === "read") filterObj.isRead = "true";

      const { data } = await messageAPI.getMessages(currentPage, 20, filterObj);
      setMessages(data.data || []);
      setTotalPages(data.pagination?.pages || 1);
    } catch {
      toast.error("Failed to load messages");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMessages();
  }, [filter, currentPage]);

  const handleMarkAsRead = async (messageId) => {
    try {
      await messageAPI.markAsRead(messageId);
      setMessages((prev) =>
        prev.map((m) => (m._id === messageId ? { ...m, isRead: true } : m))
      );
      if (selectedMessage?._id === messageId) {
        setSelectedMessage((prev) => ({ ...prev, isRead: true }));
      }
      toast.success("Marked as read");
    } catch {
      toast.error("Failed to mark message as read");
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await messageAPI.markAllAsRead();
      fetchMessages();
      toast.success("All messages marked as read");
    } catch {
      toast.error("Failed to mark all as read");
    }
  };

  const handleDeleteMessage = async (messageId) => {
    try {
      await messageAPI.deleteMessage(messageId);
      setMessages((prev) => prev.filter((m) => m._id !== messageId));
      setSelectedMessage(null);
      toast.success("Message deleted");
    } catch {
      toast.error("Failed to delete message");
    }
  };

  const handleSelectMessage = (message) => {
    setSelectedMessage(message);
    if (!message.isRead) {
      handleMarkAsRead(message._id);
    }
  };

  const unreadCount = messages.filter((m) => !m.isRead).length;

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
              Messages Inbox
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Official announcements and communications from ESNEX Learning.
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllAsRead}
              className="btn-teal text-xs"
            >
              <CheckCheck className="w-4 h-4" />
              Mark All as Read ({unreadCount})
            </button>
          )}
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left Message List */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              {["all", "unread", "read"].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setFilter(tab);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                    filter === tab
                      ? "bg-[#082B59] text-white"
                      : "bg-[#F4F7FB] dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading messages...</div>
            ) : messages.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Inbox className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm text-slate-500">No messages found.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                {messages.map((message) => {
                  const isSelected = selectedMessage?._id === message._id;
                  return (
                    <button
                      key={message._id}
                      type="button"
                      onClick={() => handleSelectMessage(message)}
                      className={`w-full text-left p-4 transition-colors ${
                        isSelected
                          ? "bg-[#08B7B0]/10"
                          : !message.isRead
                          ? "bg-[#F4F7FB] dark:bg-slate-800/40"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/30"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-semibold text-[#08B7B0] flex items-center gap-1.5">
                          {message.isRead ? (
                            <MailOpen className="w-3.5 h-3.5" />
                          ) : (
                            <Mail className="w-3.5 h-3.5" />
                          )}
                          {message.sender?.name || "ESNEX Team"}
                        </span>
                        <span className="text-xs text-slate-400 tabular-nums">
                          {new Date(message.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[#082B59] dark:text-white truncate">
                        {message.subject}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {message.message}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            {totalPages > 1 && (
              <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="tabular-nums text-slate-500">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>

          {/* Right Message Detail */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8 min-h-[380px]">
            {selectedMessage ? (
              <div className="space-y-6">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-[#082B59] dark:text-white">
                      {selectedMessage.subject}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      From {selectedMessage.sender?.name || "ESNEX Support"} ·{" "}
                      {new Date(selectedMessage.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteMessage(selectedMessage._id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                    aria-label="Delete message"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {selectedMessage.message}
                </div>

                {Array.isArray(selectedMessage.attachments) &&
                  selectedMessage.attachments.length > 0 && (
                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Attachments
                      </p>
                      {selectedMessage.attachments.map((att, idx) => (
                        <a
                          key={idx}
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 text-xs font-semibold text-[#08B7B0] hover:underline mr-4"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          {att.filename}
                        </a>
                      ))}
                    </div>
                  )}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-2 text-slate-500">
                <MailOpen className="w-10 h-10 text-slate-300" />
                <p className="text-sm font-medium">Select a message from the inbox to read it.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
