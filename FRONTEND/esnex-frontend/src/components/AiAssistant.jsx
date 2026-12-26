import { useState, useEffect, useRef, useContext } from "react";
import { useLocation } from "react-router-dom";
import { Send, Bot, User, X, Maximize2, Minimize2, Trash2, Sparkles, MessageSquare } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import API from "../api/axios";
import { AuthContext } from "../context/AuthContext";

/**
 * Utility for Tailwind class merging
 */
function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export default function AiAssistant() {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isDismissed, setIsDismissed] = useState(() => {
    try {
      return sessionStorage.getItem("esnex_ai_dismissed") === "1";
    } catch {
      return false;
    }
  });
  const [pageContext, setPageContext] = useState({});
  const [messages, setMessages] = useState(() => {
    const saved = localStorage.getItem("esnex_ai_messages");
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem("esnex_ai_messages", JSON.stringify(messages));
  }, [messages]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  
  const scrollRef = useRef(null);

  // External toggle event listener
  useEffect(() => {
    const handleToggle = () => {
      setIsDismissed(false);
      try {
        sessionStorage.removeItem("esnex_ai_dismissed");
      } catch {
        // ignore storage errors
      }
      setIsOpen(true);
      setIsMinimized(false);
    };
    const handleUpdateContext = (e) => {
      setPageContext(prev => ({ ...prev, ...e.detail }));
    };
    window.addEventListener('toggle-ai-assistant', handleToggle);
    window.addEventListener('update-ai-assistant-context', handleUpdateContext);
    return () => {
      window.removeEventListener('toggle-ai-assistant', handleToggle);
      window.removeEventListener('update-ai-assistant-context', handleUpdateContext);
    };
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  // Initial welcome message
  useEffect(() => {
    if (messages.length === 0 && user) {
      setMessages([
        {
          role: "assistant",
          isWelcome: true,
          content: `Hello ${user.name || "Student"}! 👋 I'm your **ESNex Learning AI Assistant**. \n\nI can help you explain lessons, prepare for WASSCE, understand your assessment results, or give you practice questions. \n\nHow can I support your learning today?`,
          timestamp: new Date(),
        },
      ]);
    }
  }, [user, messages.length]);

  // Context Detection via pathname (AiAssistant mounts outside <Routes>)
  const getContext = () => {
    const context = { ...pageContext };
    const path = location.pathname || "";

    const courseMatch = path.match(/\/course\/([^/]+)/);
    if (courseMatch?.[1]) {
      context.courseId = courseMatch[1];
    }

    const resultMatch = path.match(/\/assessment\/results\/([^/]+)/);
    const examMatch = path.match(/\/assessment-exam\/([^/]+)/);
    const attemptMatch = path.match(/\/(?:assessment|attempt|quiz)\/([^/]+)/);
    if (resultMatch?.[1]) {
      context.attemptId = resultMatch[1];
    } else if (examMatch?.[1]) {
      context.attemptId = examMatch[1];
    } else if (attemptMatch?.[1] && !["public", "standard", "results"].includes(attemptMatch[1])) {
      context.attemptId = attemptMatch[1];
    }

    return context;
  };

  const handleSend = async (customText = null) => {
    const textToSend = customText || input;
    if (!textToSend.trim() || isLoading) return;

    const userMessage = {
      role: "user",
      content: textToSend,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);
    setError(null);

    try {
      const context = getContext();
      // Exclude synthetic welcome greeting so conversation turns start cleanly from student's prompts
      const apiMessages = [...messages.filter((m) => !m.isWelcome), userMessage].map(
        ({ role, content }) => ({
          role,
          content,
        }),
      );

      const response = await API.post(
        "/ai-assistant/chat",
        {
          messages: apiMessages,
          context,
        },
        { timeout: 45000 },
      );
      console.log("[AI-DEBUG] Received response", response.data);

      const assistantMessage = {
        role: "assistant",
        content: response.data.content,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      console.error("AI Assistant Error:", err);
      const rawBackendMsg =
        err.response?.data?.message || err.response?.data?.error || "";
      const lower = String(rawBackendMsg).toLowerCase();
      let friendlyError = rawBackendMsg;

      if (
        lower.includes("free tier is not available") ||
        lower.includes("aistudio.google.com/billing") ||
        lower.includes("gemini_api_key") ||
        lower.includes("groq_api_key") ||
        lower.includes("openai_api_key") ||
        lower.includes("settings > secrets")
      ) {
        friendlyError =
          "The AI Assistant is temporarily unavailable. Please try again later or contact support if the issue continues.";
      } else if (!friendlyError) {
        if (
          err.code === "ECONNABORTED" ||
          String(err.message || "").toLowerCase().includes("timeout")
        ) {
          friendlyError =
            "The AI Assistant took too long to respond. Please try again.";
        } else if (!err.response) {
          friendlyError =
            "Unable to reach the AI Assistant server. Please check your connection and try again.";
        } else if (err.response.status === 429) {
          friendlyError =
            "The free AI assistant has reached its temporary usage limit. Please wait a moment and try again later.";
        } else if (err.response.status === 401) {
          friendlyError =
            "Your session expired. Please sign in again to use the AI Assistant.";
        } else if (err.response.status >= 500) {
          friendlyError =
            "The AI Assistant is currently unavailable on the server. Please try again later.";
        } else {
          friendlyError = "Unable to get a response right now. Please try again.";
        }
      }

      setError(friendlyError);
      const details = err.response?.data?.details;
      if (details) console.error("Error details:", details);
    } finally {
      setIsLoading(false);
    }
  };

  const clearConversation = () => {
    setMessages([]);
    localStorage.removeItem("esnex_ai_messages");
    setError(null);
  };

  const quickActions = [
    { label: "Explain Lesson", action: "Can you explain the key concepts of this lesson in simple terms?" },
    { label: "Summarize Topic", action: "Summarize this topic into 5 key bullet points." },
    { label: "Practice Questions", action: "Give me 5 practice questions based on this topic." },
    { label: "WASSCE Prep", action: "Give me some study tips and likely WASSCE topics for this subject." },
    { label: "Explain My Score", action: "Why did I get this score? Please analyze my mistakes and tell me what to improve." },
    { label: "Test Me", action: "Ask me 3 challenging questions one by one to test my understanding." },
  ];

  const handleDismiss = () => {
    setIsOpen(false);
    setIsMinimized(false);
    setIsDismissed(true);
    try {
      sessionStorage.setItem("esnex_ai_dismissed", "1");
    } catch {
      // ignore storage errors
    }
  };

  if (!user || isDismissed) return null; // Don't show for non-logged-in or dismissed users

  return (
    <div className="fixed bottom-6 right-6 z-[9999] flex flex-col items-end">
      {/* Chat Window */}
      {isOpen && !isMinimized && (
        <div className="mb-4 w-[380px] sm:w-[450px] h-[600px] max-h-[80vh] bg-slate-950 border border-white/10 rounded-[32px] shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-300">
          {/* Header */}
          <div className="p-6 bg-slate-900 border-b border-white/5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-indigo-600/20">
                <Bot size={20} />
              </div>
              <div>
                <h3 className="text-sm font-black text-white uppercase tracking-widest italic">ESNex AI Assistant</h3>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Neural Link Active</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setIsMinimized(true)}
                className="p-2 text-slate-400 hover:text-white transition-colors"
                title="Minimize"
              >
                <Minimize2 size={18} />
              </button>
              <button 
                onClick={clearConversation}
                className="p-2 text-slate-400 hover:text-rose-400 transition-colors"
                title="Clear Chat"
              >
                <Trash2 size={18} />
              </button>
              <button 
                onClick={() => setIsOpen(false)}
                className="p-2 text-slate-400 hover:text-white transition-colors"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div 
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent"
          >
            {messages.map((msg, i) => (
              <div 
                key={i} 
                className={cn(
                  "flex gap-3 animate-in fade-in slide-in-from-bottom-2 duration-300",
                  msg.role === "user" ? "flex-row-reverse" : "flex-row"
                )}
              >
                <div className={cn(
                  "w-8 h-8 rounded-xl flex items-center justify-center shrink-0",
                  msg.role === "user" ? "bg-slate-800 text-slate-400" : "bg-indigo-600 text-white"
                )}>
                  {msg.role === "user" ? <User size={14} /> : <Bot size={14} />}
                </div>
                <div className={cn(
                  "max-w-[80%] p-4 rounded-2xl text-sm leading-relaxed",
                  msg.role === "user" 
                    ? "bg-slate-800 text-slate-100 rounded-tr-none" 
                    : "bg-slate-900 border border-white/5 text-slate-200 rounded-tl-none"
                )}>
                  <div className="prose prose-invert prose-sm max-w-none">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                </div>
              </div>
            ))}
            
            {isLoading && (
              <div className="flex gap-3">
                <div className="w-8 h-8 bg-indigo-600 rounded-xl flex items-center justify-center text-white animate-pulse">
                  <Bot size={14} />
                </div>
                <div className="bg-slate-900 border border-white/5 p-4 rounded-2xl rounded-tl-none">
                  <div className="flex gap-1.5">
                    <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce"></span>
                  </div>
                </div>
              </div>
            )}
            
            {error && (
              <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-400 text-xs text-center italic">
                {error}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-6 bg-slate-950 border-t border-white/5 space-y-4">
            {/* Quick Actions */}
            {messages.length < 5 && (
              <div className="flex flex-wrap gap-2">
                {quickActions.map((qa, i) => (
                  <button
                    key={i}
                    onClick={() => handleSend(qa.action)}
                    className="px-3 py-1.5 bg-slate-900 border border-white/5 rounded-full text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-white hover:border-indigo-500/50 hover:bg-indigo-500/5 transition-all"
                  >
                    {qa.label}
                  </button>
                ))}
              </div>
            )}

            <form 
              onSubmit={(e) => { e.preventDefault(); handleSend(); }}
              className="relative flex items-center gap-2"
            >
              <input 
                type="text" 
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask your learning assistant..."
                className="flex-1 bg-slate-900 border border-white/10 rounded-2xl px-5 py-4 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-all font-medium italic"
                disabled={isLoading}
              />
              <button 
                type="submit"
                disabled={!input.trim() || isLoading}
                className="w-12 h-12 bg-indigo-600 text-white rounded-2xl flex items-center justify-center hover:bg-indigo-700 disabled:opacity-50 disabled:grayscale transition-all shadow-xl shadow-indigo-600/20 active:scale-95"
              >
                <Send size={20} />
              </button>
            </form>
            
            <p className="text-[8px] text-center text-slate-700 font-black uppercase tracking-widest italic">
              AI-Generated content • Verify critical information
            </p>
          </div>
        </div>
      )}

      {/* Launcher Button */}
      <div className="flex flex-col items-end gap-1.5">
        {(!isOpen || isMinimized) && (
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close AI Assistant"
            title="Close AI Assistant"
            className="w-6 h-6 rounded-full bg-slate-900 border border-white/15 text-slate-300 hover:text-white hover:bg-rose-600 hover:border-rose-500 shadow-md flex items-center justify-center transition-colors mr-1"
          >
            <X size={12} />
          </button>
        )}
        <div className="flex items-center gap-3">
          {(!isOpen || isMinimized) && (
            <div className="bg-slate-950 border border-white/10 px-4 py-3 rounded-2xl shadow-xl animate-in slide-in-from-right-4 duration-500">
              <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest italic">Need study help?</p>
            </div>
          )}
          <button
            onClick={() => {
              setIsOpen(true);
              setIsMinimized(false);
            }}
            className={cn(
              "w-16 h-16 rounded-[24px] flex items-center justify-center text-white shadow-2xl transition-all duration-300 hover:scale-110 active:scale-95",
              isOpen && !isMinimized ? "bg-slate-900 border border-white/10" : "bg-indigo-600 shadow-indigo-600/30"
            )}
          >
            {isOpen && !isMinimized ? (
              <Bot size={32} />
            ) : (
              <div className="relative">
                <MessageSquare size={32} />
                <div className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 rounded-full border-2 border-slate-950 animate-bounce"></div>
              </div>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
