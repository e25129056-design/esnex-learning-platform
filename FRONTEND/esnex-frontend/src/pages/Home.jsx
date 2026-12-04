import { Link } from "react-router-dom";
import { useEffect, useState, useMemo } from "react";
import API from "../api/axios";
import HeroCarousel from "../components/HeroCarousel";
import "../styles/hero-carousel.css";
import courseImageScience from "../assets/images/science.png";
import courseImageMaths from "../assets/images/maths.png";
import courseImageEnglish from "../assets/images/english.png";
import courseImageAgric from "../assets/images/agric.png";
  const currentYear = new Date().getFullYear();
const DEFAULT_HOMEPAGE = {
  hero: {
    badge: "Professional exam preparation",
    title: "ESNex Learning: Study smarter. Pass stronger.",
    subtitle: "ESNex Learning helps students and institutions build confidence with secure practice tests, real exam-style questions, and smart analytics for WAEC and school assessments.",
    primaryCtaText: "Start Free",
    primaryCtaLink: "/register",
    secondaryCtaText: "Browse Courses",
    secondaryCtaLink: "/courses",
    imageUrl: "",
  },
  heroSlides: [
    {
      tagline: "Professional exam preparation",
      title: "ESNex Learning: Study smarter. Pass stronger.",
      titleHighlight: "",
      titleEnd: "",
      description: "ESNex Learning helps students and institutions build confidence with secure practice tests, real exam-style questions, and smart analytics for WAEC and school assessments.",
      buttonText: "Start Free",
      imageUrl: "",
      durationSeconds: 7,
    },
  ],
  stats: [
    { label: "Learners", value: "10K+" },
    { label: "Courses", value: "350+" },
    { label: "Assessments", value: "50K+" },
    { label: "Success Rate", value: "95%" },
  ],
  popularCourses: [
    { label: "Bestseller", title: "Mastering WAEC Science", teacher: "Mr. Bah", price: "D2,000", rating: "4.8", learners: "1.2k", lessons: "12", duration: "8h 45m", imageUrl: courseImageScience },
    { label: "Popular", title: "Mathematics Complete Guide", teacher: "Mr. Singhteh", price: "D2,000", rating: "4.7", learners: "1.8k", lessons: "18", duration: "12h 30m", imageUrl: courseImageMaths },
    { label: "New", title: "English Mock Exams", teacher: "Mrs. Jallow", price: "D2,000", rating: "4.8", learners: "1.1k", lessons: "10", duration: "5h 15m", imageUrl: courseImageEnglish },
    { label: "Popular", title: "Fundamentals WAEC Prep", teacher: "Mr. Drammeh", price: "D2,000", rating: "4.6", learners: "1.5k", lessons: "14", duration: "7h 20m", imageUrl: courseImageAgric },
  ],
  testimonials: [
    { quote: "ESNex Learning helped me improve my WAEC scores with confidence. The practice tests are exactly like the real exam!", name: "Fatou S.", role: "WAEC Student", photoUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80" },
    { quote: "The platform is intuitive, the content is top-notch, and the certificates helped my students.", name: "Musa Sillah", role: "Teacher", photoUrl: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=200&q=80" },
    { quote: "A reliable platform for exam readiness and assessments.", name: "Hassan N.", role: "School Owner", photoUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80" },
  ],
  spaceLevelUpItems: [
    { title: "Personalized Roadmap", description: "Get a tailored study plan based on your goals.", icon: "🚀", link: "/register" },
    { title: "Daily Challenges", description: "Stay sharp with quick, high-impact practice.", icon: "🎯", link: "/assessments" },
  ],
  studentStories: [
    { title: "Overcoming WASSCE Challenges", content: "ESNex provided the structure I needed to excel in my final exams.", author: "Fatou S.", photoUrl: "", videoUrl: "" },
  ],
  footer: {
    contactInfo: "Support Center",
    email: "esnextechnologies@gmail.com",
    phone: "+220 3165040",
    address: "Latrikunda, The Gambia",
    text: `© ${currentYear} ESNex Learning. All rights reserved.`,
  },
};

const categoryCards = [
  { title: "WAEC Prep", subtitle: "Prepare for WAEC exams.", link: "/courses?category=waec" },
  { title: "Science", subtitle: "Biology, Chemistry & Physics.", link: "/courses?category=science" },
  { title: "Mathematics", subtitle: "Build strong math skills.", link: "/courses?category=maths" },
  { title: "English", subtitle: "Grammar, literature & oral.", link: "/courses?category=english" },
  { title: "Mock Exams", subtitle: "Real exam-style practice.", link: "/assessments" },
  { title: "Oral Theory", subtitle: "Speaking and long-answer prep.", link: "/courses?category=oral-theory" },
  { title: "Certificates", subtitle: "Earn verified achievement badges.", link: "/courses?category=certificates" },
  { title: "Grade 7-9", subtitle: "Junior secondary essentials.", link: "/courses?category=grade-7-9" },
];

const latestAssessments = [
  { title: "WAEC Mock Exam", subject: "WAEC", questions: "80 Questions", duration: "120 mins", difficulty: "Hard", link: "/assessments" },
  { title: "Biology Practice Test", subject: "Biology", questions: "40 Questions", duration: "60 mins", difficulty: "Medium", link: "/assessments" },
  { title: "Mathematics Timed Quiz", subject: "Mathematics", questions: "30 Questions", duration: "45 mins", difficulty: "Medium", link: "/assessments" },
  { title: "English Oral Practice", subject: "English", questions: "20 Prompts", duration: "30 mins", difficulty: "Easy", link: "/assessments" },
];

const educatorProfiles = [
  { name: "Mr. Bah", subject: "Science Teacher", experience: "10+ years", rating: "4.8", reviews: "1.2k", photoUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80" },
  { name: "Mrs. Jallow", subject: "English Specialist", experience: "8+ years", rating: "4.7", reviews: "980", photoUrl: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80" },
  { name: "Mr. Singhteh", subject: "Maths Expert", experience: "12+ years", rating: "4.9", reviews: "1.5k", photoUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80" },
  { name: "Mr. Drammeh", subject: "ICT Instructor", experience: "7+ years", rating: "4.6", reviews: "760", photoUrl: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=400&q=80" },
];

const featureItems = [
  { title: "Exam-Focused", description: "Practice with questions modeled after real exams." },
  { title: "Smart Analytics", description: "Track progress, identify gaps, and revise with confidence." },
  { title: "Secure Assessments", description: "Build skills with reliable, fair testing." },
  { title: "Certificates", description: "Earn recognitions that showcase achievement." },
  { title: "Learn Anywhere", description: "Access lessons and tests from any device." },
  { title: "Trusted Support", description: "Get help from educators and exam coaches." },
];

const dashboardStats = [
  { icon: "📚", label: "Courses Enrolled", value: "12" },
  { icon: "📝", label: "Assessments Taken", value: "8" },
  { icon: "✅", label: "Courses Completed", value: "5" },
  { icon: "🏆", label: "Certificates Earned", value: "3" },
];

const continueLearning = {
  title: "Mathematics",
  subtitle: "WAEC Preparation",
  progress: 65,
  buttonText: "Continue",
};

const upcomingAssessment = {
  title: "WAEC Mock Test",
  details: "20 Questions • 30 mins",
  date: "Tomorrow, 10:00 AM",
  buttonText: "Start",
};

const courseCards = [
  { label: "Bestseller", title: "Mastering WAEC Science", teacher: "Mr. Bah", price: "D2,000", rating: "4.8", learners: "1.2k", lessons: "12", duration: "8h 45m", imageUrl: courseImageScience },
  { label: "Popular", title: "Mathematics Complete Guide", teacher: "Mr. Singhteh", price: "D2,000", rating: "4.7", learners: "1.8k", lessons: "18", duration: "12h 30m", imageUrl: courseImageMaths },
  { label: "New", title: "English Mock Exams", teacher: "Mrs. Jallow", price: "D2,000", rating: "4.8", learners: "1.1k", lessons: "10", duration: "5h 15m", imageUrl: courseImageEnglish },
  { label: "Popular", title: "Fundamentals WAEC Prep", teacher: "Mr. Drammeh", price: "D2,000", rating: "4.6", learners: "1.5k", lessons: "14", duration: "7h 20m", imageUrl: courseImageAgric },
];

export default function Home() {
  const [countdown, setCountdown] = useState({ days: "02", hours: "04", minutes: "12", seconds: "45" });
  const [homepage, setHomepage] = useState(DEFAULT_HOMEPAGE);
  const [loadingHomepage, setLoadingHomepage] = useState(true);

  const normalizeHomepage = (payload) => ({
    ...DEFAULT_HOMEPAGE,
    ...payload,
    hero: {
      ...DEFAULT_HOMEPAGE.hero,
      ...(payload?.hero || {}),
    },
    heroSlides: Array.isArray(payload?.heroSlides) && payload.heroSlides.length
      ? payload.heroSlides
      : (payload?.hero ? [{
          tagline: payload.hero.badge || DEFAULT_HOMEPAGE.hero.badge,
          title: payload.hero.title || DEFAULT_HOMEPAGE.hero.title,
          description: payload.hero.subtitle || payload.hero.description || DEFAULT_HOMEPAGE.hero.subtitle,
          buttonText: payload.hero.primaryCtaText || DEFAULT_HOMEPAGE.hero.primaryCtaText,
          imageUrl: payload.hero.imageUrl || DEFAULT_HOMEPAGE.hero.imageUrl,
          durationSeconds: 7,
        }] : DEFAULT_HOMEPAGE.heroSlides),
    statsVisible: payload?.statsVisible !== undefined ? payload.statsVisible : DEFAULT_HOMEPAGE.statsVisible,
    stats: Array.isArray(payload?.stats) ? payload.stats : DEFAULT_HOMEPAGE.stats,
    popularCoursesVisible: payload?.popularCoursesVisible !== undefined ? payload.popularCoursesVisible : DEFAULT_HOMEPAGE.popularCoursesVisible,
    popularCoursesHeading: payload?.popularCoursesHeading ?? DEFAULT_HOMEPAGE.popularCoursesHeading,
    popularCoursesSubheading: payload?.popularCoursesSubheading ?? DEFAULT_HOMEPAGE.popularCoursesSubheading,
    popularCourses: Array.isArray(payload?.popularCourses) ? payload.popularCourses : DEFAULT_HOMEPAGE.popularCourses,
    testimonialsVisible: payload?.testimonialsVisible !== undefined ? payload.testimonialsVisible : DEFAULT_HOMEPAGE.testimonialsVisible,
    testimonialsHeading: payload?.testimonialsHeading ?? DEFAULT_HOMEPAGE.testimonialsHeading,
    testimonialsSubheading: payload?.testimonialsSubheading ?? DEFAULT_HOMEPAGE.testimonialsSubheading,
    testimonials: Array.isArray(payload?.testimonials) ? payload.testimonials : DEFAULT_HOMEPAGE.testimonials,
    spaceLevelUpVisible: payload?.spaceLevelUpVisible !== undefined ? payload.spaceLevelUpVisible : DEFAULT_HOMEPAGE.spaceLevelUpVisible,
    spaceLevelUpHeading: payload?.spaceLevelUpHeading ?? DEFAULT_HOMEPAGE.spaceLevelUpHeading,
    spaceLevelUpSubheading: payload?.spaceLevelUpSubheading ?? DEFAULT_HOMEPAGE.spaceLevelUpSubheading,
    spaceLevelUpItems: Array.isArray(payload?.spaceLevelUpItems) ? payload.spaceLevelUpItems : DEFAULT_HOMEPAGE.spaceLevelUpItems,
    studentStoriesVisible: payload?.studentStoriesVisible !== undefined ? payload.studentStoriesVisible : DEFAULT_HOMEPAGE.studentStoriesVisible,
    studentStoriesHeading: payload?.studentStoriesHeading ?? DEFAULT_HOMEPAGE.studentStoriesHeading,
    studentStoriesSubheading: payload?.studentStoriesSubheading ?? DEFAULT_HOMEPAGE.studentStoriesSubheading,
    studentStories: Array.isArray(payload?.studentStories) ? payload.studentStories : DEFAULT_HOMEPAGE.studentStories,
    categoriesVisible: payload?.categoriesVisible !== undefined ? payload.categoriesVisible : true,
    categoriesHeading: payload?.categoriesHeading ?? "Categories",
    categoriesSubheading: payload?.categoriesSubheading ?? "Choose your path.",
    categories: Array.isArray(payload?.categories) ? payload.categories : categoryCards,
    featuresVisible: payload?.featuresVisible !== undefined ? payload.featuresVisible : true,
    featuresHeading: payload?.featuresHeading ?? "Smart Testing",
    featuresSubheading: payload?.featuresSubheading ?? "Real exam experience. Instantly.",
    featuresDescription: payload?.featuresDescription ?? "Our CBT engine mimics the actual WAEC environment, complete with timing, anti-cheat mechanisms, and immediate results.",
    features: Array.isArray(payload?.features) ? payload.features : featureItems.slice(0, 4),
    latestAssessmentsVisible: payload?.latestAssessmentsVisible !== undefined ? payload.latestAssessmentsVisible : true,
    latestAssessments: Array.isArray(payload?.latestAssessments) ? payload.latestAssessments : latestAssessments,
    footer: {
      ...DEFAULT_HOMEPAGE.footer,
      ...(payload?.footer || {}),
    },
  });

  useEffect(() => {
    const targetDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const updateCountdown = () => {
      const now = new Date();
      const diff = targetDate.getTime() - now.getTime();
      if (diff <= 0) {
        setCountdown({ days: "00", hours: "00", minutes: "00", seconds: "00" });
        return;
      }
      const days = String(Math.floor(diff / (1000 * 60 * 60 * 24))).padStart(2, "0");
      const hours = String(Math.floor((diff / (1000 * 60 * 60)) % 24)).padStart(2, "0");
      const minutes = String(Math.floor((diff / (1000 * 60)) % 60)).padStart(2, "0");
      const seconds = String(Math.floor((diff / 1000) % 60)).padStart(2, "0");
      setCountdown({ days, hours, minutes, seconds });
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const loadHomepage = async () => {
      setLoadingHomepage(true);
      try {
        const res = await API.get("/homepage", {
          params: { _t: Date.now() },
          headers: { "Cache-Control": "no-cache" },
        });
        if (res.data?.homepage) {
          setHomepage(normalizeHomepage(res.data.homepage));
        }
      } catch (err) {
        console.error("Homepage load error", err);
      } finally {
        setLoadingHomepage(false);
      }
    };

    loadHomepage();
  }, []);

  const hero = homepage.hero || DEFAULT_HOMEPAGE.hero;
  const heroSlides = useMemo(() => {
    const rawSlides = Array.isArray(homepage.heroSlides) && homepage.heroSlides.length
      ? homepage.heroSlides
      : DEFAULT_HOMEPAGE.heroSlides;
    return rawSlides.map((slide, index) => ({
      tagline: slide.tagline || (index === 0 ? hero.badge : "") || "Professional exam preparation",
      title: (index === 0 && hero.title ? hero.title : slide.title) || hero.title || "Learn. Assess. Succeed.",
      titleHighlight: slide.titleHighlight || "",
      titleEnd: slide.titleEnd || "",
      description: slide.description || slide.subtitle || (index === 0 ? hero.subtitle || hero.description : "") || "",
      buttonText: slide.buttonText || (index === 0 ? hero.primaryCtaText : "") || "Get Started Free",
      image: slide.imageUrl || slide.image || (index === 0 ? hero.imageUrl || hero.backgroundUrl : "") || "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=1400&q=80",
      videoUrl: slide.videoUrl || slide.video || (index === 0 && hero.backgroundType === "video" ? hero.backgroundUrl : "") || "",
      durationSeconds: Number(slide.durationSeconds) || 7,
      stats: slide.stats,
      assessmentCard: slide.assessmentCard,
    }));
  }, [homepage.heroSlides, hero]);
  const stats = homepage.stats || DEFAULT_HOMEPAGE.stats;
  const popularCourseCards = (Array.isArray(homepage.popularCourses) ? homepage.popularCourses : DEFAULT_HOMEPAGE.popularCourses).map((course, index) => ({
    label: course.label || "Popular",
    title: course.title || "Course title",
    teacher: course.teacher || course.instructor || "ESNex Learning Instructor",
    price: course.price !== undefined && course.price !== "" ? course.price : "D2,000",
    rating: course.rating || "4.8",
    learners: course.learners || "1.2k",
    lessons: course.lessons || "12",
    duration: course.duration || "8h 45m",
    imageUrl: course.imageUrl || course.backgroundUrl || course.heroImage || "",
    link: course.link || "/courses",
    key: course._id || `course-${index}`,
  }));
  const homepageTestimonials = homepage.testimonials || DEFAULT_HOMEPAGE.testimonials;
  const footerContent = homepage.footer || DEFAULT_HOMEPAGE.footer;

  return (
    <div className="bg-foundation min-h-screen">
      <HeroCarousel slides={heroSlides} />

      {/* Stats Bar */}
      {homepage.statsVisible && (
        <div className="max-w-7xl mx-auto px-4 mt-24 relative z-10">
          <div className="card grid grid-cols-2 md:grid-cols-4 p-8 bg-surface/80 backdrop-blur-xl shadow-2xl shadow-primary/5">
            {stats.map((stat, i) => (
              <div key={i} className="text-center space-y-1">
                <div className="text-3xl font-black font-mono text-primary tracking-tightest">{stat.value}</div>
                <div className="text-[10px] font-black text-text-muted uppercase tracking-widest">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Categories */}
      {homepage.categoriesVisible && (
        <section className="py-32 px-4 max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-16">
            <div className="space-y-4">
              <span className="text-primary font-mono text-sm font-bold tracking-widest uppercase">{homepage.categoriesHeading || "Categories"}</span>
              <h2 className="text-4xl md:text-6xl font-black tracking-tightest">
                {homepage.categoriesSubheading || "Choose your path."}
              </h2>
            </div>
            <Link to="/courses" className="text-sm font-bold text-primary hover:underline flex items-center gap-2">
              View all courses
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 8l4 4m0 0l-4 4m4-4H3" /></svg>
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {(homepage.categories || []).map((category, idx) => (
              <Link key={category.title || idx} to={category.link || "/courses"} className="card p-8 group hover:border-primary/50 hover:bg-primary/[0.02]">
                <div className="w-12 h-12 rounded-2xl bg-foundation flex items-center justify-center text-primary font-black text-xl mb-6 group-hover:scale-110 transition-transform">
                  {category.icon || category.title?.charAt(0) || "📚"}
                </div>
                <h3 className="text-xl font-bold mb-2">{category.title}</h3>
                <p className="text-xs text-text-secondary leading-relaxed font-medium">{category.subtitle || category.description}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Popular Courses */}
      {homepage.popularCoursesVisible && (
        <section className="py-32 bg-surface/30 px-4">
          <div className="max-w-7xl mx-auto">
            <div className="text-center max-w-2xl mx-auto space-y-4 mb-20">
              <span className="text-primary font-mono text-sm font-bold tracking-widest uppercase">{homepage.popularCoursesHeading || "Popular Content"}</span>
              <h2 className="text-4xl md:text-5xl font-black tracking-tightest">{homepage.popularCoursesSubheading || "Level up with Best-Sellers."}</h2>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {popularCourseCards.map((course) => (
                <Link key={course.key} to={course.link} className="card group hover:scale-[1.02] transition-all">
                  <div className="aspect-[4/3] bg-foundation overflow-hidden relative">
                    <img src={course.imageUrl || 'https://images.unsplash.com/photo-1434031215662-8a5842ad931d?auto=format&fit=crop&w=800&q=80'} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" alt={course.title} />
                    <div className="absolute top-4 left-4">
                      <span className="px-3 py-1 bg-surface/90 backdrop-blur-md border border-border/50 text-[10px] font-black uppercase tracking-widest rounded-lg">
                        {course.label}
                      </span>
                    </div>
                  </div>
                  <div className="p-6 space-y-4">
                    <h3 className="font-bold text-lg leading-tight group-hover:text-primary transition-colors">{course.title}</h3>
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-foundation border border-border"></div>
                      <span className="text-xs font-bold text-text-secondary">{course.teacher}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <div className="text-lg font-black font-mono text-primary">{course.price}</div>
                      <div className="text-[10px] font-black text-text-muted flex items-center gap-1">
                        <span className="text-warning text-sm">★</span> {course.rating}
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Space Level Up */}
      {homepage.spaceLevelUpVisible && (
        <section className="py-32 px-4 max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto space-y-4 mb-20">
            <span className="text-primary font-mono text-sm font-bold tracking-widest uppercase">{homepage.spaceLevelUpHeading || "Space Level Up"}</span>
            <h2 className="text-4xl md:text-5xl font-black tracking-tightest">{homepage.spaceLevelUpSubheading || "Propel your progress with these featured tools."}</h2>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {(homepage.spaceLevelUpItems || []).map((item, i) => (
              <Link key={i} to={item.link || "#"} className="card p-10 group hover:border-primary/50 hover:bg-primary/[0.02] transition-all">
                <div className="text-5xl mb-8 group-hover:scale-110 transition-transform">{item.icon || "🚀"}</div>
                <h3 className="text-2xl font-black mb-4">{item.title}</h3>
                <p className="text-sm text-text-secondary leading-relaxed font-medium">{item.description}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Assessments Section */}
      {(homepage.featuresVisible || homepage.latestAssessmentsVisible) && (
        <section className="py-32 px-4 max-w-7xl mx-auto">
          <div className="grid lg:grid-cols-[1fr,400px] gap-20 items-center">
            {homepage.featuresVisible && (
              <div className="space-y-8">
                <div className="space-y-4">
                  <span className="text-secondary font-mono text-sm font-bold tracking-widest uppercase">{homepage.featuresHeading || "Smart Testing"}</span>
                  <h2 className="text-4xl md:text-6xl font-black tracking-tightest leading-none">
                    {homepage.featuresSubheading || "Real exam experience. Instantly."}
                  </h2>
                  <p className="text-lg text-text-secondary max-w-xl">
                    {homepage.featuresDescription || "Our CBT engine mimics the actual WAEC environment, complete with timing, anti-cheat mechanisms, and immediate results."}
                  </p>
                </div>
                <div className="grid sm:grid-cols-2 gap-6">
                  {(homepage.features || []).slice(0, 4).map((f, i) => (
                    <div key={i} className="flex gap-4">
                      <div className="w-10 h-10 rounded-xl bg-secondary/10 flex items-center justify-center text-secondary shrink-0">
                        {f.icon ? <span className="text-xl">{f.icon}</span> : (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" /></svg>
                        )}
                      </div>
                      <div>
                        <div className="font-bold">{f.title}</div>
                        <div className="text-xs text-text-secondary leading-relaxed">{f.description}</div>
                      </div>
                    </div>
                  ))}
                </div>
                <Link to="/assessments" className="btn-primary bg-secondary hover:bg-secondary/90 px-10 py-4 inline-block">Explore Assessments</Link>
              </div>
            )}
            {homepage.latestAssessmentsVisible && (
              <div className="grid gap-4">
                {(homepage.latestAssessments || []).map((item, i) => (
                  <div key={i} className="card p-6 bg-surface relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                      <div className="text-6xl font-black">{item.subject?.charAt(0) || "A"}</div>
                    </div>
                    <div className="flex justify-between items-start mb-4">
                      <span className="px-2 py-1 bg-foundation border border-border text-[10px] font-black rounded-lg uppercase tracking-widest">{item.subject}</span>
                      <span className="text-[10px] font-black text-text-muted uppercase">{item.difficulty}</span>
                    </div>
                    <h4 className="text-lg font-bold mb-4">{item.title}</h4>
                    <div className="flex items-center gap-4 text-[10px] font-black text-text-muted uppercase tracking-widest mb-6">
                      <span>{item.questions}</span>
                      <span className="text-border">•</span>
                      <span>{item.duration}</span>
                    </div>
                    <Link to={item.link || "/assessments"} className="w-full py-3 bg-foundation border border-border rounded-xl font-bold text-center hover:bg-border transition-all block">Start Test</Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Testimonials */}
      {homepage.testimonialsVisible && (
        <section className="py-32 bg-foundation px-4">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-20 space-y-4">
              <span className="text-primary font-mono text-sm font-bold tracking-widest uppercase">{homepage.testimonialsHeading || "Success Stories"}</span>
              <h2 className="text-4xl md:text-5xl font-black tracking-tightest">{homepage.testimonialsSubheading || "What our students say."}</h2>
            </div>
            <div className="grid md:grid-cols-3 gap-8">
              {homepageTestimonials.map((item, i) => (
                <div key={i} className="card p-10 space-y-8 flex flex-col justify-between italic">
                  <div className="text-3xl text-primary font-serif">“</div>
                  <p className="text-lg text-text-secondary leading-relaxed">{item.quote}</p>
                  <div className="flex items-center gap-4 not-italic">
                    <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-primary/20">
                      <img src={item.photoUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'} alt={item.name} className="w-full h-full object-cover" />
                    </div>
                    <div>
                      <div className="font-bold">{item.name}</div>
                      <div className="text-[10px] font-black text-text-muted uppercase tracking-widest">{item.role}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Student Stories */}
      {homepage.studentStoriesVisible && (
        <section className="py-32 bg-surface/30 px-4">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-20 space-y-4">
              <span className="text-secondary font-mono text-sm font-bold tracking-widest uppercase">{homepage.studentStoriesHeading || "Student Stories"}</span>
              <h2 className="text-4xl md:text-5xl font-black tracking-tightest">{homepage.studentStoriesSubheading || "Real journeys from our community."}</h2>
            </div>
            <div className="grid lg:grid-cols-2 gap-12">
              {(homepage.studentStories || []).map((story, i) => (
                <div key={i} className="card overflow-hidden flex flex-col md:flex-row h-full">
                  <div className="md:w-1/2 aspect-video md:aspect-auto relative overflow-hidden bg-foundation">
                    <img src={story.photoUrl || 'https://images.unsplash.com/photo-1523240715634-9426f73950b5?auto=format&fit=crop&w=800&q=80'} className="w-full h-full object-cover" alt={story.author} />
                    {story.videoUrl && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/40 transition-all cursor-pointer">
                        <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white scale-90 hover:scale-100 transition-transform">
                          <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="md:w-1/2 p-10 flex flex-col justify-center space-y-6">
                    <h3 className="text-2xl font-black leading-tight">{story.title}</h3>
                    <p className="text-sm text-text-secondary leading-relaxed italic">"{story.content}"</p>
                    <div className="pt-4 border-t border-border">
                      <div className="font-black text-xs uppercase tracking-widest">{story.author}</div>
                      <div className="text-[10px] text-text-muted font-bold uppercase tracking-widest">Alumni / Success Story</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Final CTA */}
      <section className="py-32 px-4">
        <div className="max-w-5xl mx-auto card p-20 bg-primary text-white text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.2),transparent_70%)]"></div>
          <div className="relative z-10 space-y-8">
            <h2 className="text-4xl md:text-7xl font-black tracking-tightest leading-none">
              Start your journey <br /><span className="italic opacity-80">to success.</span>
            </h2>
            <p className="text-lg opacity-80 max-w-xl mx-auto">
              Join thousands of students who are already using ESNex Learning to prepare for their exams and advance their careers.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
              <Link to="/register" className="px-10 py-5 bg-white text-[#0F172A] font-black rounded-2xl hover:scale-105 active:scale-95 transition-all">Create Free Account</Link>
              <Link to="/courses" className="px-10 py-5 bg-white/10 backdrop-blur-md border border-white/20 font-black rounded-2xl hover:bg-white/20 transition-all">Explore catalog</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-32 bg-surface px-4 border-t border-border">
        <div className="max-w-7xl mx-auto grid md:grid-cols-2 lg:grid-cols-4 gap-16">
          <div className="space-y-6">
            <span className="text-2xl font-black tracking-tightest text-primary italic">ESNex Learning</span>
            <p className="text-sm text-text-secondary leading-relaxed font-medium">
              Empowering learners and organizations with the tools they need to succeed in the digital era.
            </p>
            <div className="space-y-2 text-sm font-bold">
              <div className="flex items-center gap-2 text-text-muted">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                {footerContent.email}
              </div>
              <div className="flex items-center gap-2 text-text-muted">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                {footerContent.phone}
              </div>
            </div>
          </div>
          <div>
            <h4 className="font-black text-sm uppercase tracking-widest mb-8">Platform</h4>
            <nav className="flex flex-col gap-4 text-sm font-bold text-text-secondary">
              <Link to="/courses" className="hover:text-primary transition-colors">Courses</Link>
              <Link to="/assessments" className="hover:text-primary transition-colors">Assessments</Link>
              <Link to="/certificates" className="hover:text-primary transition-colors">Certificates</Link>
              <Link to="/pricing" className="hover:text-primary transition-colors">Pricing</Link>
            </nav>
          </div>
          <div>
            <h4 className="font-black text-sm uppercase tracking-widest mb-8">Support</h4>
            <nav className="flex flex-col gap-4 text-sm font-bold text-text-secondary">
              <Link to="/about" className="hover:text-primary transition-colors">About Us</Link>
              <Link to="/contact" className="hover:text-primary transition-colors">Contact</Link>
              <a href="#" className="hover:text-primary transition-colors">Help Center</a>
              <a href="#" className="hover:text-primary transition-colors">FAQ</a>
            </nav>
          </div>
          <div>
            <h4 className="font-black text-sm uppercase tracking-widest mb-8">Legal</h4>
            <nav className="flex flex-col gap-4 text-sm font-bold text-text-secondary">
              <a href="#" className="hover:text-primary transition-colors">Privacy Policy</a>
              <a href="#" className="hover:text-primary transition-colors">Terms of Service</a>
              <a href="#" className="hover:text-primary transition-colors">Refund Policy</a>
            </nav>
          </div>
        </div>
        <div className="max-w-7xl mx-auto pt-16 mt-16 border-t border-border flex flex-col md:flex-row justify-between items-center gap-8">
          <p className="text-xs font-bold text-text-muted">
            {footerContent.text}
          </p>
          <div className="flex gap-6 text-text-muted">
            {['Twitter', 'Facebook', 'LinkedIn', 'Instagram'].map(s => (
              <a key={s} href="#" className="text-xs font-black uppercase tracking-widest hover:text-primary transition-colors">{s}</a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}

