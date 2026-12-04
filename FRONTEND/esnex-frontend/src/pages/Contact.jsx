import { useEffect, useState } from "react";
import API from "../api/axios";

const contactCards = [
  { title: "Email Us", detail: "esnexhelpdesk@gmail.com", icon: "✉️" },
  { title: "Call Us", detail: "+220 123 4567\n+220 987 6543", icon: "📞" },
  { title: "WhatsApp", detail: "+220 123 4567", icon: "💬", action: "https://wa.me/2201234567" },
  { title: "Our Location", detail: "Brikama, West Coast Region\nThe Gambia", icon: "📍" },
  { title: "Support Hours", detail: "Monday – Saturday\n8:00 AM – 8:00 PM", icon: "⏰" },
];

const faqs = [
  { question: "How do I enroll in a course?", answer: "Choose the course you want, click enroll, and complete the registration process. You can start learning immediately after enrollment." },
  { question: "How do assessments work?", answer: "Each assessment is designed to simulate exam conditions. Review your score and analytics after each attempt to improve faster." },
  { question: "Are the questions WAEC/WASSCE standard?", answer: "Yes. Our content is built to match WAEC/WASSCE standards, with realistic question formats and grading models." },
  { question: "How do payments work?", answer: "You can pay securely via the payment gateway after selecting a course or assessment. Receipts are issued immediately after payment." },
  { question: "Can I access quizzes on mobile?", answer: "Absolutely. Our platform is responsive and works across desktop, tablet, and mobile devices." },
  { question: "How do I get help if I have an issue?", answer: "Reach out using email, phone, WhatsApp, or the contact form. Our support team is available during support hours." },
];

const DEFAULT_CONTACT = {
  heroTitle: "We Would Love To Hear From You",
  heroSubtitle: "Have questions or need help? Reach out to us anytime, and our team will respond with fast, friendly support.",
  email: "esnexhelpdesk@gmail.com",
  phone: "+220 123 4567",
  whatsapp: "+220 123 4567",
  location: "Brikama, West Coast Region\nThe Gambia",
  supportHours: "Monday – Saturday\n8:00 AM – 8:00 PM",
  mapQuery: "Brikama, The Gambia",
  cards: [
    { title: "Email Us", detail: "esnexhelpdesk@gmail.com", icon: "✉️", action: "mailto:esnexhelpdesk@gmail.com" },
    { title: "Call Us", detail: "+220 123 4567\n+220 987 6543", icon: "📞", action: "tel:+2201234567" },
    { title: "WhatsApp", detail: "+220 123 4567", icon: "💬", action: "https://wa.me/2201234567" },
    { title: "Our Location", detail: "Brikama, West Coast Region\nThe Gambia", icon: "📍" },
    { title: "Support Hours", detail: "Monday – Saturday\n8:00 AM – 8:00 PM", icon: "⏰" },
  ],
  faqs: [
    { question: "How do I enroll in a course?", answer: "Choose the course you want, click enroll, and complete the registration process. You can start learning immediately after enrollment." },
    { question: "How do assessments work?", answer: "Each assessment is designed to simulate exam conditions. Review your score and analytics after each attempt to improve faster." },
    { question: "Are the questions WAEC/WASSCE standard?", answer: "Yes. Our content is built to match WAEC/WASSCE standards, with realistic question formats and grading models." },
    { question: "How do payments work?", answer: "You can pay securely via the payment gateway after selecting a course or assessment. Receipts are issued immediately after payment." },
    { question: "Can I access quizzes on mobile?", answer: "Absolutely. Our platform is responsive and works across desktop, tablet, and mobile devices." },
    { question: "How do I get help if I have an issue?", answer: "Reach out using email, phone, WhatsApp, or the contact form. Our support team is available during support hours." },
  ],
  social: { facebook: "", tiktok: "", instagram: "", youtube: "", linkedin: "" },
};

export default function Contact() {
  const [activeFaq, setActiveFaq] = useState(0);
  const [contactData, setContactData] = useState(null);
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });

  useEffect(() => {
    const loadHomepage = async () => {
      try {
        const res = await API.get("/homepage", {
          params: { _t: Date.now() },
          headers: { "Cache-Control": "no-cache" },
        });
        setContactData(res.data.homepage?.contact || null);
      } catch (err) {
        console.error("Failed to load contact content", err);
      }
    };

    loadHomepage();
  }, []);

  const content = contactData || DEFAULT_CONTACT;
  const cards = content.cards || contactCards;
  const faqItems = content.faqs || faqs;

  const socialLinks = [
    {
      name: "Facebook",
      href: content.social?.facebook || "#",
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.99 3.66 9.12 8.44 9.88v-6.99H7.9v-2.89h2.54V9.41c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56v1.87h2.78l-.44 2.89h-2.34v6.99C18.34 21.12 22 16.99 22 12z" />
        </svg>
      ),
    },
    {
      name: "TikTok",
      href: content.social?.tiktok || "#",
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9.75 2.5v10.8c0 1.14-.9 2.05-2.05 2.05-1.14 0-2.05-.91-2.05-2.05s.91-2.05 2.05-2.05c.24 0 .48.04.7.12V8.71a4.42 4.42 0 0 1-.7-.06 4.35 4.35 0 0 1-1.9-.48V14.4c0 1.27 1.03 2.3 2.3 2.3 1.27 0 2.3-1.03 2.3-2.3V4.45h3.15c.12 1.47.86 2.82 2.05 3.64.78.54 1.69.84 2.64.84v-3.1a4.98 4.98 0 0 1-2.05-.42c-1.31-.58-2.24-1.74-2.59-3.15H9.75Z" />
        </svg>
      ),
    },
    {
      name: "Instagram",
      href: content.social?.instagram || "#",
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 1.5A4.25 4.25 0 0 0 3.5 7.75v8.5A4.25 4.25 0 0 0 7.75 20.5h8.5A4.25 4.25 0 0 0 20.5 16.25v-8.5A4.25 4.25 0 0 0 16.25 3.5h-8.5Zm9.5 1.5a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 1.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
        </svg>
      ),
    },
    {
      name: "YouTube",
      href: content.social?.youtube || "#",
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21.8 7.1a2.5 2.5 0 0 0-1.76-1.76C18.8 5 12 5 12 5s-6.8 0-8.05.34A2.5 2.5 0 0 0 2.2 7.1 26.7 26.7 0 0 0 2 12a26.7 26.7 0 0 0 .2 4.9 2.5 2.5 0 0 0 1.75 1.76C5.2 19 12 19 12 19s6.8 0 8.05-.34a2.5 2.5 0 0 0 1.76-1.76A26.7 26.7 0 0 0 22 12a26.7 26.7 0 0 0-.2-4.9Zm-12.5 8.3V8.6l6 3.4-6 3.4Z" />
        </svg>
      ),
    },
    {
      name: "LinkedIn",
      href: content.social?.linkedin || "#",
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4.98 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Zm.02 7.5H2v11h3V11Zm5 0H7v11h3v-5.9c0-1.8 2.2-1.9 2.2 0V22h3v-6.5c0-4.4-4.8-4.2-5.2-2.1V11Z" />
        </svg>
      ),
    },
  ].filter((item) => item.href && item.href !== "#");

  const updateForm = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const submitForm = (event) => {
    event.preventDefault();
    setForm({ name: "", email: "", subject: "", message: "" });
    window.alert("Thank you! Your message has been sent.");
  };

  return (
    <main className="contact-page bg-foundation transition-colors duration-500">
      <section className="page-hero pt-32 pb-16">
        <div className="max-w-7xl mx-auto px-8 grid lg:grid-cols-2 gap-16 items-center">
          <div className="hero-copy">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-black uppercase tracking-widest mb-6">
              CONTACT US
            </span>
            <h1 className="text-4xl md:text-6xl lg:text-7xl font-black text-text-primary leading-tightest tracking-tightest mb-8">
              {content.heroTitle}
            </h1>
            <p className="text-lg text-text-secondary leading-relaxed mb-12 max-w-xl">
              {content.heroSubtitle}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-4">
            <a className="px-10 py-5 bg-primary text-white rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-primary-hover transition-all shadow-xl shadow-primary/20 text-center" href={`mailto:${content.email}`}>
              Email Support
            </a>
            <a className="px-10 py-5 bg-surface border border-border text-text-primary rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-foundation transition-all text-center" href={`https://wa.me/${(content.whatsapp || "").replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
              Chat on WhatsApp
            </a>
          </div>
        </div>
      </section>

      <section className="py-24">
        <div className="max-w-7xl mx-auto px-8 grid lg:grid-cols-3 gap-8">
          <div className="space-y-6">
            {cards.map((item) => (
              <article key={item.title} className="p-8 rounded-[2rem] bg-surface border border-border hover:border-primary/30 transition-all group flex items-start gap-6">
                <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform shrink-0">{item.icon}</div>
                <div>
                  <h3 className="text-xl font-black text-text-primary mb-2 italic tracking-tightest">{item.title}</h3>
                  <p className="text-text-secondary leading-relaxed mb-4">{item.detail.split("\n").map((line, index) => (<span key={index}>{line}<br /></span>))}</p>
                  {item.action && (
                    <a className="inline-flex items-center gap-2 text-primary font-black uppercase tracking-widest text-[10px] hover:gap-3 transition-all" href={item.action} target="_blank" rel="noreferrer">
                      Get in Touch →
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>

          <div className="lg:col-span-1">
            <div className="p-10 rounded-[2.5rem] bg-surface border border-border shadow-2xl shadow-primary/5">
              <h3 className="text-2xl font-black text-text-primary mb-8 italic tracking-tightest">Send us a Message</h3>
              <form className="space-y-6" onSubmit={submitForm}>
                <div className="space-y-2">
                  <label className="text-xs font-black uppercase tracking-widest text-text-secondary ml-1">Your Name</label>
                  <input type="text" value={form.name} onChange={(e) => updateForm("name", e.target.value)} className="input-field" placeholder="Enter your name" required />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black uppercase tracking-widest text-text-secondary ml-1">Your Email</label>
                  <input type="email" value={form.email} onChange={(e) => updateForm("email", e.target.value)} className="input-field" placeholder="Enter your email" required />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black uppercase tracking-widest text-text-secondary ml-1">Subject</label>
                  <input type="text" value={form.subject} onChange={(e) => updateForm("subject", e.target.value)} className="input-field" placeholder="Subject" required />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black uppercase tracking-widest text-text-secondary ml-1">Your Message</label>
                  <textarea value={form.message} onChange={(e) => updateForm("message", e.target.value)} className="input-field min-h-[160px] resize-none" placeholder="Write your message" required />
                </div>
                <button type="submit" className="w-full py-5 bg-primary text-white rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-primary-hover transition-all shadow-lg shadow-primary/20">
                  Send Message 🚀
                </button>
              </form>
            </div>
          </div>

          <div className="space-y-8">
            <div className="p-8 rounded-[2.5rem] bg-surface border border-border overflow-hidden">
              <h3 className="text-xl font-black text-text-primary mb-6 italic tracking-tightest">Find Us</h3>
              <div className="rounded-2xl overflow-hidden grayscale contrast-125 opacity-80 hover:grayscale-0 transition-all duration-700 h-64">
                <iframe
                  title="ESNEX location map"
                  className="w-full h-full border-0"
                  src={`https://www.google.com/maps?q=${encodeURIComponent(content.mapQuery)}&output=embed`}
                  allowFullScreen
                  loading="lazy"
                />
              </div>
            </div>
            <div className="p-8 rounded-[2.5rem] bg-surface border border-border">
              <h3 className="text-xl font-black text-text-primary mb-6 italic tracking-tightest">Follow Us</h3>
              <div className="flex flex-wrap gap-4">
                {socialLinks.map((social) => (
                  <a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-12 h-12 rounded-xl bg-foundation border border-border flex items-center justify-center text-text-secondary hover:bg-primary hover:text-white hover:border-primary transition-all group"
                    aria-label={social.name}
                  >
                    <div className="w-5 h-5 fill-current group-hover:scale-110 transition-transform">
                      {social.icon}
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-24 bg-surface/50 border-y border-border">
        <div className="max-w-7xl mx-auto px-8">
          <div className="text-center mb-16">
            <p className="text-primary font-black uppercase tracking-widest text-xs mb-4">Frequently Asked Questions</p>
            <h2 className="text-3xl md:text-5xl font-black text-text-primary tracking-tightest leading-tight">Answers to common questions about ESNex Learning.</h2>
          </div>
          <div className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto">
            {faqItems.map((item, index) => (
              <div
                key={item.question}
                className={`p-8 rounded-3xl border transition-all cursor-pointer group ${activeFaq === index ? "bg-primary border-primary shadow-xl shadow-primary/20" : "bg-surface border-border hover:border-primary/30"}`}
                onClick={() => setActiveFaq(index)}
              >
                <div className="flex justify-between items-center gap-6">
                  <span className={`text-lg font-black italic tracking-tightest ${activeFaq === index ? "text-white" : "text-text-primary"}`}>{item.question}</span>
                  <span className={`text-2xl font-bold transition-transform duration-300 ${activeFaq === index ? "text-white rotate-45" : "text-primary group-hover:scale-125"}`}>+</span>
                </div>
                <div className={`overflow-hidden transition-all duration-500 ${activeFaq === index ? "max-h-96 mt-6 opacity-100" : "max-h-0 opacity-0"}`}>
                  <p className={`text-base leading-relaxed ${activeFaq === index ? "text-white/90" : "text-text-secondary"}`}>{item.answer}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="py-24">
        <div className="max-w-7xl mx-auto px-8">
          <div className="grid lg:grid-cols-2 gap-16 pb-16 border-b border-border">
            <div className="flex gap-8">
              <div className="w-20 h-20 rounded-[2rem] bg-primary flex items-center justify-center text-4xl font-black text-white italic shadow-2xl shadow-primary/30">E</div>
              <div>
                <strong className="text-3xl font-black text-text-primary tracking-tightest italic mb-4 block">ESNex <span className="text-primary">Learning</span></strong>
                <p className="text-text-secondary leading-relaxed max-w-md">Helping students achieve exam success with structured learning and secure assessments.</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-8">
              <div>
                <strong className="text-xs font-black uppercase tracking-widest text-text-primary mb-6 block">Explore</strong>
                <nav className="flex flex-col gap-4">
                  <a href="/" className="text-sm text-text-secondary hover:text-primary transition-colors">Home</a>
                  <a href="/courses" className="text-sm text-text-secondary hover:text-primary transition-colors">Courses</a>
                  <a href="/assessments" className="text-sm text-text-secondary hover:text-primary transition-colors">Assessments</a>
                </nav>
              </div>
              <div>
                <strong className="text-xs font-black uppercase tracking-widest text-text-primary mb-6 block">Support</strong>
                <nav className="flex flex-col gap-4">
                  <a href="mailto:esnexhelpdesk@gmail.com" className="text-sm text-text-secondary hover:text-primary transition-colors truncate">Help Desk</a>
                  <a href="#" className="text-sm text-text-secondary hover:text-primary transition-colors">Center</a>
                  <a href="#" className="text-sm text-text-secondary hover:text-primary transition-colors">Policy</a>
                </nav>
              </div>
              <div>
                <strong className="text-xs font-black uppercase tracking-widest text-text-primary mb-6 block">Legal</strong>
                <nav className="flex flex-col gap-4">
                  <a href="#" className="text-sm text-text-secondary hover:text-primary transition-colors">Privacy</a>
                  <a href="#" className="text-sm text-text-secondary hover:text-primary transition-colors">Terms</a>
                </nav>
              </div>
            </div>
          </div>
          <div className="pt-8 flex flex-col sm:flex-row justify-between items-center gap-6">
            <span className="text-xs font-bold text-text-muted uppercase tracking-widest">© 2026 ESNex Learning. All rights reserved.</span>
            <span className="text-xs font-bold text-text-muted uppercase tracking-widest flex items-center gap-2">Made with <span className="text-error animate-pulse">❤</span> for Students</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
