import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import API from "../api/axios";

const heroBadges = [
  { title: "WAEC Standard CBT Platform", icon: "🛡️" },
  { title: "Quality Learning Resources", icon: "📘" },
  { title: "Track. Improve. Succeed.", icon: "📈" },
];

const missionVision = [
  {
    title: "Our Mission",
    text: "To make quality education accessible and effective for every student through technology-driven learning and assessment solutions.",
    icon: "🎯",
  },
  {
    title: "Our Vision",
    text: "To become Africa’s leading digital education platform, setting the standard for online learning and examination preparation.",
    icon: "👁️",
  },
];

const features = [
  { title: "CBT Assessments", detail: "WAEC/WASSCE style assessments with real exam simulation.", icon: "📝" },
  { title: "Online Courses", detail: "Well-structured video lessons and resources for each subject.", icon: "🎓" },
  { title: "Mock Exams", detail: "Full-length mock exams that prepare you for the real thing.", icon: "⏱️" },
  { title: "Sectional Quizzes", detail: "Topic-based quizzes inside each course section.", icon: "📚" },
  { title: "Performance Analytics", detail: "Detailed reports and analytics to track your performance.", icon: "📊" },
  { title: "Certificates", detail: "Earn digital certificates for completed courses and achievements.", icon: "🏅" },
  { title: "Student Dashboard", detail: "Personalized dashboard to manage learning and assessments.", icon: "💠" },
  { title: "Instructor Support", detail: "Get support and guidance from subject specialists.", icon: "📞" },
];

const stats = [
  { value: "2,350+", label: "Students" },
  { value: "125+", label: "Courses" },
  { value: "5,800+", label: "Assessments" },
  { value: "1,200+", label: "Certificates Issued" },
];

const DEFAULT_ABOUT = {
  badge: "ABOUT ESNex Learning",
  title: "Empowering Students. Transforming Education.",
  subtitle: "ESNex Learning is a modern online learning and assessment platform built to help students prepare for WAEC/WASSCE and other examinations.",
  primaryCtaText: "Explore Courses",
  primaryCtaLink: "/courses",
  secondaryCtaText: "Start Assessment",
  secondaryCtaLink: "/assessments",
};

export default function About() {
  const [aboutData, setAboutData] = useState(null);

  useEffect(() => {
    const loadHomepage = async () => {
      try {
        const res = await API.get("/homepage", {
          params: { _t: Date.now() },
          headers: { "Cache-Control": "no-cache" },
        });
        setAboutData(res.data.homepage?.about || null);
      } catch (err) {
        console.error("Failed to load about content", err);
      }
    };

    loadHomepage();
  }, []);

  const content = aboutData || DEFAULT_ABOUT;
  const badges = content.badges || heroBadges;
  const missionSections = content.missionVision || missionVision;
  const featureItems = content.features || features;
  const statItems = content.stats || stats;

  return (
    <main className="about-page bg-foundation transition-colors duration-500">
      <section className="page-hero pt-32 pb-16">
        <div className="max-w-7xl mx-auto px-8 grid lg:grid-cols-2 gap-16 items-center">
          <div className="hero-copy">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-black uppercase tracking-widest mb-6">
              {content.badge}
            </span>
            <h1 className="text-4xl md:text-6xl lg:text-7xl font-black text-text-primary leading-tightest tracking-tightest mb-8">
              {content.title}
            </h1>
            <p className="text-lg text-text-secondary leading-relaxed mb-12 max-w-xl">
              {content.subtitle}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {badges.map((badge) => (
                <div key={badge.title} className="flex items-center gap-4 p-4 rounded-2xl bg-surface border border-border hover:border-primary/30 transition-all group">
                  <span className="text-2xl group-hover:scale-110 transition-transform">{badge.icon}</span>
                  <p className="text-xs font-bold text-text-primary uppercase tracking-wide leading-tight">{badge.title}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="hero-profile-card p-8 rounded-[2.5rem] bg-surface border border-border shadow-2xl shadow-primary/5 relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
            <div className="profile-ring w-64 h-64 rounded-full border-2 border-primary/20 p-4 mx-auto mb-8 relative z-10">
              <div className="w-full h-full rounded-full overflow-hidden border-4 border-surface shadow-xl">
                <img
                  src="https://res.cloudinary.com/dl2uffxyl/image/upload/v1778113664/eboy_bkjhmd.png"
                  alt="Ebrima Sowe"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="profile-copy text-center relative z-10">
              <span className="text-xs font-black uppercase tracking-widest text-primary mb-2 block">Founder & CEO — ESNex Learning</span>
              <h2 className="text-3xl font-black text-text-primary mb-4 italic">Ebrima Sowe</h2>
              <p className="text-text-secondary leading-relaxed">
                Ebrima Sowe is the founder of ESNex Learning, passionate about building innovative digital
                learning solutions that empower students across Africa to achieve academic excellence.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="py-24">
        <div className="max-w-7xl mx-auto px-8">
          <div className="mb-16">
            <p className="text-primary font-black uppercase tracking-widest text-xs mb-4">Our Mission & Vision</p>
            <h2 className="text-3xl md:text-5xl font-black text-text-primary tracking-tightest leading-tight max-w-3xl">Delivering accessible, high-impact education for every learner.</h2>
          </div>
          <div className="grid md:grid-cols-2 gap-8">
            {missionSections.map((item) => (
              <article key={item.title} className="p-10 rounded-[2.5rem] bg-surface border border-border hover:border-primary/30 transition-all group">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center text-3xl mb-8 group-hover:scale-110 transition-transform">{item.icon}</div>
                <h3 className="text-2xl font-black text-text-primary mb-4 italic tracking-tightest">{item.title}</h3>
                <p className="text-text-secondary leading-relaxed text-lg">{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="py-24 bg-surface/50 border-y border-border">
        <div className="max-w-7xl mx-auto px-8">
          <div className="mb-16">
            <p className="text-primary font-black uppercase tracking-widest text-xs mb-4">What ESNex Learning Offers</p>
            <h2 className="text-3xl md:text-5xl font-black text-text-primary tracking-tightest leading-tight">Smart learning tools for exam success.</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {featureItems.map((feature) => (
              <article key={feature.title} className="p-8 rounded-3xl bg-surface border border-border hover:border-primary/30 hover:shadow-xl hover:shadow-primary/5 transition-all group">
                <div className="w-12 h-12 rounded-xl bg-primary/5 flex items-center justify-center text-2xl mb-6 group-hover:bg-primary group-hover:text-white transition-all">{feature.icon}</div>
                <h3 className="text-lg font-black text-text-primary mb-3 italic tracking-tightest">{feature.title}</h3>
                <p className="text-text-secondary text-sm leading-relaxed">{feature.detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="py-24">
        <div className="max-w-7xl mx-auto px-8">
          <div className="mb-16 text-center">
            <p className="text-primary font-black uppercase tracking-widest text-xs mb-4">Our Impact In Numbers</p>
            <h2 className="text-3xl md:text-5xl font-black text-text-primary tracking-tightest leading-tight">Trusted by learners, teachers and schools.</h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
            {statItems.map((stat) => (
              <article key={stat.label} className="p-10 rounded-[2.5rem] bg-surface border border-border text-center hover:border-primary/30 transition-all">
                <strong className="block text-4xl md:text-5xl font-black text-primary mb-4 tracking-tightest italic">{stat.value}</strong>
                <p className="text-xs font-black uppercase tracking-widest text-text-secondary">{stat.label}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="py-24">
        <div className="max-w-7xl mx-auto px-8">
          <div className="p-12 md:p-20 rounded-[3rem] bg-primary relative overflow-hidden flex flex-col lg:flex-row items-center justify-between gap-12">
            <div className="absolute inset-0 opacity-10 pointer-events-none">
              <div className="absolute top-0 left-0 w-96 h-96 bg-white rounded-full blur-[120px] -translate-x-1/2 -translate-y-1/2"></div>
              <div className="absolute bottom-0 right-0 w-96 h-96 bg-white rounded-full blur-[120px] translate-x-1/2 translate-y-1/2"></div>
            </div>
            
            <div className="relative z-10 max-w-2xl">
              <p className="text-white/80 font-black uppercase tracking-widest text-xs mb-4">Start Your Learning Journey Today</p>
              <h2 className="text-3xl md:text-5xl font-black text-white tracking-tightest leading-tight">Join thousands of students preparing and excelling with ESNex Learning.</h2>
            </div>
            <div className="relative z-10 flex flex-col sm:flex-row gap-4 shrink-0">
              <Link to={content.primaryCtaLink || "/courses"} className="px-10 py-5 bg-white text-primary rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-foundation transition-all shadow-2xl shadow-black/20">
                {content.primaryCtaText || "Explore Courses"}
              </Link>
              <Link to={content.secondaryCtaLink || "/assessments"} className="px-10 py-5 bg-primary-hover border-2 border-white/20 text-white rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-white/10 transition-all">
                {content.secondaryCtaText || "Start Assessment"}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
