import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  Mail,
  Phone,
  MapPin,
  Clock,
  MessageSquare,
  Send,
  ChevronDown,
  CheckCircle2,
} from "lucide-react";
import API from "../api/axios";
import Footer from "../components/Footer";
import { getSocialLinks, SocialPlatformIcon } from "../utils/socialLinks";

const DEFAULT_CONTACT = {
  heroTitle: "Get in Touch",
  heroSubtitle:
    "We'd love to hear from you! Whether you have a question about courses, WASSCE assessments, payments, or technical support, our team is here to help.",
  email: "esnexhelpdesk@gmail.com",
  phone: "+220 872228142",
  whatsapp: "+220 872228142",
  location: "Latrikunda Sabiji, Kanifing, The Gambia",
  supportHours: "Monday – Saturday, 8:00 AM – 8:00 PM",
  mapQuery: "Latrikunda Sabiji, Kanifing, The Gambia",
  faqs: [
    {
      question: "How do I enroll in a course?",
      answer:
        "Browse the course catalog, open your chosen subject, and click Enroll Now to unlock full lessons via Modem Pay or Wave.",
    },
    {
      question: "How do WASSCE assessments work?",
      answer:
        "Choose a subject assessment, complete any applicable access step, and take timed CBT, Essay, Practical, or Oral exams with instant objective grading.",
    },
    {
      question: "Are payments processed securely in Dalasi?",
      answer:
        "Yes. All course and assessment payments are calculated in Gambian Dalasi (D) and processed through verified Modem Pay and Wave checkout.",
    },
    {
      question: "How do I receive and verify my certificate?",
      answer:
        "Once you complete a course or verified assessment milestone, your certificate appears in your Student Dashboard with a scannable verification QR code.",
    },
  ],
};

export default function Contact() {
  const [homepage, setHomepage] = useState(null);
  const [activeFaq, setActiveFaq] = useState(0);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "",
    message: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState("");

  useEffect(() => {
    const loadHomepage = async () => {
      try {
        const res = await API.get("/homepage", {
          params: { _t: Date.now() },
          headers: { "Cache-Control": "no-cache" },
        });
        setHomepage(res.data?.homepage || null);
      } catch (err) {
        console.error("Failed to load contact content", err);
      }
    };
    loadHomepage();
  }, []);

  const content = {
    ...DEFAULT_CONTACT,
    ...(homepage?.contact || {}),
  };
  const faqItems = Array.isArray(content.faqs) && content.faqs.length ? content.faqs : DEFAULT_CONTACT.faqs;
  const whatsappClean = String(content.whatsapp || "").replace(/\D/g, "");

  const updateForm = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const submitForm = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setSubmittedNotice("");
    try {
      const { data } = await API.post("/messages/contact", form);
      const confirmation = data?.message || "Thank you! Your message has been received.";
      setSubmittedNotice(confirmation);
      toast.success(confirmation);
      setForm({ name: "", email: "", phone: "", subject: "", message: "" });
    } catch (error) {
      const errMsg = error?.response?.data?.message || "Unable to send your message right now.";
      toast.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-slate-950">
      {/* Header Banner */}
      <section className="bg-gradient-to-r from-[#082B59] to-[#0E3D7A] text-white py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="inline-block text-xs font-bold uppercase tracking-widest text-[#F5B82E] mb-2">
            Contact Support
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            {content.heroTitle || "Get in Touch"}
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-2xl mt-2.5 leading-relaxed">
            {content.heroSubtitle}
          </p>
        </div>
      </section>

      {/* Main Split Section (Matches Reference Get in Touch Layout) */}
      <section className="py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Contact Details */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-sm space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#082B59] dark:text-white">
                  Direct Contact Details
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Reach our academic and technical help desk directly.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-[#082B59]/10 dark:bg-[#08B7B0]/15 text-[#082B59] dark:text-[#08B7B0] flex items-center justify-center shrink-0">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Phone
                    </p>
                    <a
                      href={`tel:${String(content.phone || "").replace(/\s+/g, "")}`}
                      className="text-sm font-semibold text-[#082B59] dark:text-white hover:underline"
                    >
                      {content.phone}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-[#08B7B0]/10 text-[#08B7B0] flex items-center justify-center shrink-0">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Email
                    </p>
                    <a
                      href={`mailto:${content.email}`}
                      className="text-sm font-semibold text-[#082B59] dark:text-white hover:underline break-all"
                    >
                      {content.email}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-[#F5B82E]/15 text-[#B45309] dark:text-[#F5B82E] flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Location
                    </p>
                    <p className="text-sm font-semibold text-[#082B59] dark:text-white whitespace-pre-line">
                      {content.location}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Support Hours
                    </p>
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-pre-line">
                      {content.supportHours}
                    </p>
                  </div>
                </div>
              </div>

              {whatsappClean && (
                <a
                  href={`https://wa.me/${whatsappClean}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-outline w-full py-2.5 text-sm"
                >
                  <MessageSquare className="w-4 h-4 text-[#08B7B0]" />
                  Chat on WhatsApp
                </a>
              )}

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Follow ESNEX
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  {getSocialLinks(homepage).map((item) => (
                    <a
                      key={item.key}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Follow ESNEX Learning on ${item.label}`}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold border border-slate-200 dark:border-slate-700 bg-[#F4F7FB] dark:bg-slate-800 text-[#082B59] dark:text-white transition-all ${item.accent}`}
                    >
                      <SocialPlatformIcon platform={item.key} className="w-4 h-4" />
                      <span>{item.label}</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Map Embed */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
              <div className="rounded-xl overflow-hidden h-52 bg-slate-100 dark:bg-slate-800">
                <iframe
                  title="ESNEX location map"
                  className="w-full h-full border-0"
                  src={`https://www.google.com/maps?q=${encodeURIComponent(
                    content.mapQuery || "Banjul, The Gambia"
                  )}&output=embed`}
                  allowFullScreen
                  loading="lazy"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Send a Message Form */}
          <div className="lg:col-span-7">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
              <h2 className="text-xl font-bold text-[#082B59] dark:text-white mb-1">
                Send a Message
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
                Fill in the form below and our support team will get back to you promptly.
              </p>

              {submittedNotice && (
                <div className="mb-6 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 flex items-center gap-3 text-sm text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>{submittedNotice}</span>
                </div>
              )}

              <form onSubmit={submitForm} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Your Name
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      placeholder="Full name"
                      value={form.name}
                      onChange={(e) => updateForm("name", e.target.value)}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-email"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Your Email
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      placeholder="name@example.com"
                      value={form.email}
                      onChange={(e) => updateForm("email", e.target.value)}
                      className="input-field"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="contact-phone"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Phone Number (Optional)
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      placeholder="+220 ..."
                      value={form.phone}
                      onChange={(e) => updateForm("phone", e.target.value)}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-subject"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Subject
                    </label>
                    <input
                      id="contact-subject"
                      type="text"
                      required
                      placeholder="How can we help?"
                      value={form.subject}
                      onChange={(e) => updateForm("subject", e.target.value)}
                      className="input-field"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Your Message
                  </label>
                  <textarea
                    id="contact-message"
                    required
                    rows={5}
                    placeholder="Write your question or inquiry..."
                    value={form.message}
                    onChange={(e) => updateForm("message", e.target.value)}
                    className="input-field resize-y"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-teal w-full py-3 text-sm"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? "Sending Message..." : "Send Message"}
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Frequently Asked Questions */}
      <section className="py-12 lg:py-16 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <p className="text-xs font-bold uppercase tracking-widest text-[#08B7B0] mb-2">
              Frequently Asked Questions
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
              Quick answers about ESNEX Learning
            </h2>
          </div>

          <div className="space-y-3">
            {faqItems.map((item, idx) => {
              const isOpen = activeFaq === idx;
              return (
                <div
                  key={item.question}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-slate-950 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setActiveFaq(isOpen ? -1 : idx)}
                    className="w-full px-6 py-4 flex items-center justify-between text-left gap-4"
                  >
                    <span className="text-sm sm:text-base font-bold text-[#082B59] dark:text-white">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-[#08B7B0] shrink-0 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <Footer homepage={homepage} />
    </div>
  );
}
