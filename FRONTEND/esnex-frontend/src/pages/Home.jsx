import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  GraduationCap,
  ClipboardCheck,
  Award,
  Clock,
  ArrowRight,
  BookOpen,
  ShieldCheck,
  BarChart3,
  Laptop,
  CheckCircle2,
  UserCheck,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Quote,
  TrendingUp,
} from "lucide-react";
import API from "../api/axios";
import Footer from "../components/Footer";
import { useAuth } from "../context/AuthContext";
import {
  HERO_DEFAULT_IMAGE,
  getSubjectMeta,
  resolveMediaUrl,
  formatDalasi,
} from "../utils/subjectAssets";
import { getSocialLinks, SocialPlatformIcon } from "../utils/socialLinks";

const DEFAULT_HERO = {
  badge: "Online Courses & WASSCE Preparation in The Gambia",
  title: "Online Courses & WASSCE Prep",
  titleAccent: "Built for Learners in The Gambia.",
  subtitle:
    "ESNEX Learning provides flexible online courses and WASSCE-style examination preparation for secondary school students, private WASSCE candidates, resit students, and working adults across The Gambia.",
  primaryCtaText: "Explore Courses",
  primaryCtaLink: "/courses",
  secondaryCtaText: "Take WASSCE Assessment",
  secondaryCtaLink: "/assessments",
  imageUrl: "",
};

const HIGHLIGHTS = [
  {
    title: "Expert Courses",
    subtitle: "Learn from experienced educators",
    icon: GraduationCap,
    color: "text-[#082B59] bg-[#082B59]/10 dark:text-[#08B7B0] dark:bg-[#08B7B0]/15",
    getLink: () => "/courses",
  },
  {
    title: "WASSCE Assessments",
    subtitle: "Timed CBT, Essay & Oral prep",
    icon: ClipboardCheck,
    color: "text-[#08B7B0] bg-[#08B7B0]/10",
    getLink: () => "/assessments",
  },
  {
    title: "Professional Certificates",
    subtitle: "Verified digital credentials & transcripts",
    icon: Award,
    color: "text-[#B45309] bg-[#F5B82E]/20 dark:text-[#F5B82E]",
    getLink: (user) => (user ? "/progress" : "/about"),
  },
  {
    title: "24/7 Learning Access",
    subtitle: "Study smoothly on desktop or mobile",
    icon: Clock,
    color: "text-[#082B59] bg-[#082B59]/10 dark:text-[#08B7B0] dark:bg-[#08B7B0]/15",
    getLink: (user) => (user ? "/dashboard" : "/register"),
  },
];

const WHY_CHOOSE = [
  {
    title: "WASSCE-Aligned Curriculum",
    description:
      "Every subject and practice exam is organized around official West African senior secondary exam standards.",
    icon: BookOpen,
  },
  {
    title: "Realistic Exam Simulation",
    description:
      "Timed objective papers, structured essay prompts, practical images, and English oral audio exams.",
    icon: ShieldCheck,
  },
  {
    title: "Instant Score Analytics",
    description:
      "Review answers immediately after submission and track topic performance in your student portal.",
    icon: BarChart3,
  },
  {
    title: "Progress Tracking",
    description:
      "Follow completed lessons, revision streaks, and quiz growth across every subject so nothing gets left behind.",
    icon: TrendingUp,
  },
  {
    title: "Accessible Anywhere",
    description:
      "Resume lessons on mobile, tablet, or desktop with automatic progress synchronization.",
    icon: Laptop,
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Choose a Subject or Exam",
    description:
      "Browse courses across Sciences, Mathematics, English, Commerce, and Humanities or select a WASSCE mock paper.",
    ctaLabel: "Browse subjects",
    getLink: () => "/courses",
  },
  {
    step: "02",
    title: "Learn & Practice Under Exam Timing",
    description:
      "Watch structured video lessons, complete section mastery quizzes, and test readiness with timed CBT assessments.",
    ctaLabel: "Try assessments",
    getLink: () => "/assessments",
  },
  {
    step: "03",
    title: "Earn Verified Certificates",
    description:
      "Track your grades on your personal transcript and receive verifiable certificates upon course completion.",
    ctaLabel: "View progress",
    getLink: (user) => (user ? "/progress" : "/register"),
  },
];

const DEFAULT_PORTAL_SUBJECTS = [
  {
    title: "English Language",
    subject: "english",
    subtitle: "Objective, Essay & Oral",
  },
  {
    title: "Mathematics",
    subject: "mathematics",
    subtitle: "WASSCE Core Paper",
  },
  {
    title: "Physics",
    subject: "physics",
    subtitle: "CBT, Theory & Practical",
  },
];

const DEFAULT_FALLBACK_COURSES = [
  {
    _id: null,
    title: "English",
    shortDesc: "Grammar, Composition & Oral",
    price: 2000,
    category: "English",
  },
  {
    _id: null,
    title: "Mathematics",
    shortDesc: "Algebra, Geometry & Calculus",
    price: 2000,
    category: "Mathematics",
  },
  {
    _id: null,
    title: "Science",
    shortDesc: "Biology, Lab & General Science",
    price: 2000,
    category: "Science",
  },
  {
    _id: null,
    title: "Physics",
    shortDesc: "Mechanics, Waves & Energy",
    price: 2000,
    category: "Physics",
  },
];

const DEFAULT_TESTIMONIALS = [
  {
    quote:
      "ESNEX Learning helped me build real confidence before my WASSCE examinations. The timed practice tests feel just like the real hall.",
    name: "Fatou S.",
    role: "WASSCE Candidate",
  },
  {
    quote:
      "The structured modules and clear video explanations make revising complex Mathematics and Science topics much easier.",
    name: "Musa Sillah",
    role: "Science Student",
  },
  {
    quote:
      "Being able to review every question after an assessment and track progress in Dalasi without hidden steps makes ESNEX very practical.",
    name: "Hassan N.",
    role: "Senior Secondary Educator",
  },
];

function formatPriceDisplay(rawPrice) {
  if (rawPrice === undefined || rawPrice === null || rawPrice === "") return "D2,000";
  if (typeof rawPrice === "number") return formatDalasi(rawPrice);
  const s = String(rawPrice).trim();
  if (/^d\s?\d/i.test(s) || s.toLowerCase() === "free") return s;
  const parsed = Number(s.replace(/,/g, ""));
  return Number.isFinite(parsed) ? formatDalasi(parsed) : s;
}

export default function Home() {
  const { user } = useAuth();
  const [homepage, setHomepage] = useState(null);
  const [liveCourses, setLiveCourses] = useState([]);
  const [liveAssessments, setLiveAssessments] = useState([]);
  const [currentSlideIdx, setCurrentSlideIdx] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const [hpRes, coursesRes, assessRes] = await Promise.allSettled([
        API.get("/homepage", { params: { _t: Date.now() }, headers: { "Cache-Control": "no-cache" } }),
        API.get("/courses"),
        API.get("/assessments/public"),
      ]);
      if (!mounted) return;

      if (hpRes.status === "fulfilled" && hpRes.value.data?.homepage) {
        setHomepage(hpRes.value.data.homepage);
      }
      if (coursesRes.status === "fulfilled") {
        const list = coursesRes.value.data?.courses || coursesRes.value.data || [];
        if (Array.isArray(list)) setLiveCourses(list);
      }
      if (assessRes.status === "fulfilled") {
        const list = assessRes.value.data?.assessments || assessRes.value.data || [];
        if (Array.isArray(list)) setLiveAssessments(list);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const heroCfg = homepage?.hero || {};
  const heroTitle =
    heroCfg.title && !heroCfg.title.startsWith("ESNex Learning: Study smarter")
      ? heroCfg.title
      : DEFAULT_HERO.title;
  const heroSubtitle = heroCfg.subtitle || heroCfg.description || DEFAULT_HERO.subtitle;

  const rawSlides = Array.isArray(homepage?.heroSlides) ? homepage.heroSlides : [];
  const heroSlides = (() => {
    const filtered = rawSlides.filter((s, idx) => {
      if (!s || typeof s !== "object") return false;
      if (idx === 0) return true;
      return Boolean(
        String(s.imageUrl || "").trim() ||
        String(s.videoUrl || "").trim() ||
        String(s.title || "").trim()
      );
    });
    if (filtered.length > 0) {
      return filtered.map((s, idx) => ({
        imageUrl: resolveMediaUrl(
          s.imageUrl || (idx === 0 ? heroCfg.imageUrl : ""),
          HERO_DEFAULT_IMAGE
        ),
        videoUrl: String(s.videoUrl || "").trim(),
        title: String(s.title || "").trim(),
        tagline: String(s.tagline || "").trim(),
        description: String(s.description || "").trim(),
        durationSeconds: Number(s.durationSeconds) > 0 ? Number(s.durationSeconds) : 6,
      }));
    }
    return [
      {
        imageUrl: resolveMediaUrl(heroCfg.imageUrl, HERO_DEFAULT_IMAGE),
        videoUrl: heroCfg.backgroundType === "video" ? String(heroCfg.backgroundUrl || "").trim() : "",
        title: "",
        tagline: "",
        description: "",
        durationSeconds: 6,
      },
    ];
  })();

  const safeSlideIdx = currentSlideIdx < heroSlides.length ? currentSlideIdx : 0;
  const activeHeroSlide = heroSlides[safeSlideIdx] || heroSlides[0];
  const heroSlideCount = heroSlides.length;
  const activeSlideDurationMs = Math.max(
    2500,
    (Number(activeHeroSlide?.durationSeconds) || 6) * 1000
  );

  useEffect(() => {
    if (heroSlideCount <= 1 || isHeroPaused) return undefined;
    const timer = setTimeout(() => {
      setCurrentSlideIdx((prev) => (prev + 1) % heroSlideCount);
    }, activeSlideDurationMs);
    return () => clearTimeout(timer);
  }, [heroSlideCount, isHeroPaused, safeSlideIdx, activeSlideDurationMs]);

  const goToPrevSlide = () => {
    setCurrentSlideIdx((prev) => (prev - 1 + heroSlideCount) % heroSlideCount);
  };

  const goToNextSlide = () => {
    setCurrentSlideIdx((prev) => (prev + 1) % heroSlideCount);
  };

  // Use live DB courses first so homepage links go directly to real courses
  const popularCourses = (() => {
    if (liveCourses.length > 0) {
      return liveCourses.slice(0, 4).map((c) => {
        const meta = getSubjectMeta(`${c.category || ""} ${c.title || ""}`);
        return {
          key: c._id,
          id: c._id,
          title: c.title,
          category: c.category || "General",
          shortDesc: c.description
            ? c.description.slice(0, 70) + (c.description.length > 70 ? "..." : "")
            : meta.shortDesc,
          priceDisplay: c.isFree || Number(c.price) === 0 ? "Free" : formatDalasi(c.price),
          image: resolveMediaUrl(c.thumbnail || c.imageUrl, meta.image),
          gradient: meta.gradient,
          viewLink: `/courses/${c._id}`,
          enrollLink: `/courses/${c._id}`,
        };
      });
    }

    const cmsCourses =
      Array.isArray(homepage?.popularCourses) && homepage.popularCourses.length
        ? homepage.popularCourses
        : DEFAULT_FALLBACK_COURSES;

    return cmsCourses.slice(0, 4).map((c, idx) => {
      const meta = getSubjectMeta(`${c.category || ""} ${c.title || ""}`);
      return {
        key: c._id || `popular-${idx}`,
        id: c._id || null,
        title: c.title,
        category: c.category || c.title,
        shortDesc: c.shortDesc || c.description || meta.shortDesc,
        priceDisplay: formatPriceDisplay(c.price),
        image: resolveMediaUrl(c.imageUrl, meta.image),
        gradient: meta.gradient,
        viewLink: c.link || `/courses?q=${encodeURIComponent(c.title || "")}`,
        enrollLink: c.link || "/courses",
      };
    });
  })();

  const testimonials =
    Array.isArray(homepage?.testimonials) && homepage.testimonials.length
      ? homepage.testimonials.slice(0, 3)
      : DEFAULT_TESTIMONIALS;

  const featuresList = (() => {
    const cmsItems = Array.isArray(homepage?.features)
      ? homepage.features.filter((f) => f && String(f.title || "").trim())
      : [];
    const seen = new Set();
    const combined = [];

    const hasSimilarTopic = (title) => {
      const t = String(title || "").toLowerCase();
      if (seen.has(t)) return true;
      if ((t.includes("analytic") || t.includes("score")) && [...seen].some((s) => s.includes("analytic") || s.includes("score"))) {
        return true;
      }
      if ((t.includes("exam-focused") || t.includes("exam focused") || t.includes("curriculum")) && [...seen].some((s) => s.includes("exam-focused") || s.includes("exam focused") || s.includes("curriculum"))) {
        return true;
      }
      return false;
    };

    cmsItems.slice(0, 4).forEach((f, idx) => {
      const key = String(f.title || "").trim().toLowerCase();
      seen.add(key);
      combined.push({
        title: f.title,
        description: f.description,
        icon: WHY_CHOOSE[idx % WHY_CHOOSE.length].icon,
      });
    });

    for (const fallback of WHY_CHOOSE) {
      if (combined.length >= 4) break;
      if (hasSimilarTopic(fallback.title)) continue;
      seen.add(fallback.title.toLowerCase());
      combined.push(fallback);
    }

    return combined.slice(0, 4);
  })();

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-slate-950">
      {/* 1. HERO SECTION */}
      <section className="relative bg-gradient-to-br from-[#082B59] via-[#0B356D] to-[#082B59] text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-20 lg:pt-16 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs font-bold uppercase tracking-widest text-[#08B7B0]">
                {heroCfg.badge || DEFAULT_HERO.badge}
              </p>

              <h1 className="text-4xl sm:text-5xl lg:text-[3.35rem] font-extrabold leading-[1.1] tracking-tight text-white">
                {heroTitle}{" "}
                <span className="block text-[#F5B82E] mt-1">
                  {DEFAULT_HERO.titleAccent}
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
                {heroSubtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  to={heroCfg.secondaryCtaLink || "/courses"}
                  className="btn-teal px-6 py-3.5 text-sm shadow-lg shadow-[#08B7B0]/20"
                >
                  {heroCfg.primaryCtaText === "Start Free"
                    ? "Explore Courses"
                    : heroCfg.primaryCtaText || "Explore Courses"}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/assessments"
                  className="inline-flex items-center justify-center gap-2 rounded-lg px-6 py-3.5 text-sm font-semibold border border-white/30 bg-white/10 text-white hover:bg-white/20 transition-colors"
                >
                  Take WASSCE Assessment
                </Link>
              </div>
            </div>

            {/* Hero Visual Slideshow */}
            <div className="lg:col-span-5">
              <div
                className="relative rounded-2xl overflow-hidden border border-white/15 bg-[#061F42] shadow-2xl"
                onMouseEnter={() => setIsHeroPaused(true)}
                onMouseLeave={() => setIsHeroPaused(false)}
              >
                <div className="relative w-full h-72 sm:h-80 lg:h-[360px] overflow-hidden bg-[#061F42]">
                  {heroSlides.map((slide, idx) => {
                    const isActive = idx === safeSlideIdx;
                    return slide.videoUrl ? (
                      <video
                        key={`hero-slide-${idx}-${slide.videoUrl}`}
                        src={slide.videoUrl}
                        autoPlay={isActive}
                        muted
                        loop
                        playsInline
                        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-in-out ${
                          isActive ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
                        }`}
                      />
                    ) : (
                      <img
                        key={`hero-slide-${idx}-${slide.imageUrl}`}
                        src={slide.imageUrl}
                        alt={
                          slide.title ||
                          `ESNEX Learning online courses and WASSCE preparation in The Gambia`
                        }
                        loading={idx === 0 ? "eager" : "lazy"}
                        decoding="async"
                        fetchPriority={idx === 0 ? "high" : "low"}
                        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-in-out ${
                          isActive ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
                        }`}
                      />
                    );
                  })}

                  {heroSlideCount > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={goToPrevSlide}
                        aria-label="Previous hero slide"
                        className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-[#061F42]/70 hover:bg-[#08B7B0] text-white border border-white/20 flex items-center justify-center transition-colors backdrop-blur-sm"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={goToNextSlide}
                        aria-label="Next hero slide"
                        className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-[#061F42]/70 hover:bg-[#08B7B0] text-white border border-white/20 flex items-center justify-center transition-colors backdrop-blur-sm"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>

                      <div className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-md bg-[#061F42]/75 border border-white/15 text-[11px] font-bold text-white tabular-nums backdrop-blur-sm">
                        {safeSlideIdx + 1} / {heroSlideCount}
                      </div>

                      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#061F42]/65 backdrop-blur-sm border border-white/10">
                        {heroSlides.map((_, idx) => (
                          <button
                            key={`dot-${idx}`}
                            type="button"
                            onClick={() => setCurrentSlideIdx(idx)}
                            aria-label={`Go to slide ${idx + 1}`}
                            className={`h-2 rounded-full transition-all duration-300 ${
                              idx === safeSlideIdx
                                ? "w-6 bg-[#08B7B0]"
                                : "w-2 bg-white/45 hover:bg-white/80"
                            }`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <div className="p-4 sm:p-5 bg-[#061F42]/95 border-t border-white/10 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#08B7B0] flex items-center justify-center text-white shrink-0">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        {safeSlideIdx > 0 && activeHeroSlide?.title
                          ? activeHeroSlide.title
                          : "WASSCE & Career Ready"}
                      </p>
                      <p className="text-xs text-slate-300 truncate">
                        {safeSlideIdx > 0 && activeHeroSlide?.description
                          ? activeHeroSlide.description
                          : "Structured courses, timed mocks & certificates"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. PLATFORM HIGHLIGHTS (4 Interactive Overlapping Cards) */}
      <section className="relative z-10 -mt-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
          {HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                to={item.getLink(user)}
                className="group relative overflow-hidden bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-md flex items-center gap-4 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl hover:shadow-[#08B7B0]/15 hover:border-[#08B7B0]/60 dark:hover:border-[#08B7B0]/60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#08B7B0]"
              >
                <span className="absolute bottom-0 left-0 h-0.5 w-full bg-gradient-to-r from-[#08B7B0] to-[#F5B82E] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300" />
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 ${item.color}`}
                >
                  <Icon className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-bold text-[#082B59] dark:text-white group-hover:text-[#08B7B0] transition-colors">
                    {item.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {item.subtitle}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#08B7B0] shrink-0 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* 3. POPULAR COURSES */}
      {homepage?.popularCoursesVisible !== false && (
        <section className="py-14 lg:py-18 bg-white dark:bg-slate-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#08B7B0] mb-1.5">
                  Featured Curriculum
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
                  {homepage?.popularCoursesSubheading || "Popular Courses"}
                </h2>
              </div>
              <Link
                to="/courses"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#082B59] dark:text-[#08B7B0] hover:text-[#08B7B0] transition-colors"
              >
                View All Courses
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {popularCourses.map((course) => (
                <article
                  key={course.key}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col"
                >
                  <div className={`relative h-40 bg-gradient-to-br ${course.gradient} overflow-hidden`}>
                    <img
                      src={course.image}
                      alt={`${course.title} online course on ESNEX Learning`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover opacity-90"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-[#08B7B0] mb-1">
                        {course.category}
                      </p>
                      <h3 className="text-lg font-bold text-[#082B59] dark:text-white leading-snug line-clamp-2">
                        {course.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 line-clamp-2">
                        {course.shortDesc}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-base font-extrabold text-[#082B59] dark:text-white tabular-nums">
                          {course.priceDisplay}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Link
                          to={course.viewLink}
                          className="btn-outline py-2 px-3 text-xs"
                        >
                          View Course
                        </Link>
                        <Link
                          to={course.enrollLink}
                          className="btn-teal py-2 px-3 text-xs"
                        >
                          Enroll Now
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. WHY CHOOSE ESNEX */}
      {homepage?.featuresVisible !== false && (
        <section className="py-14 lg:py-18 bg-[#F4F7FB] dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-bold uppercase tracking-widest text-[#08B7B0] mb-1.5">
                Why Choose ESNEX
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
                Built for serious learners and WASSCE success
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {featuresList.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="group relative overflow-hidden bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl hover:shadow-[#08B7B0]/10 hover:border-[#08B7B0]/60 dark:hover:border-[#08B7B0]/60"
                  >
                    <span className="absolute top-0 left-0 h-1 w-full bg-gradient-to-r from-[#08B7B0] to-[#F5B82E] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300" />
                    <div className="w-11 h-11 rounded-xl bg-[#08B7B0]/10 text-[#08B7B0] flex items-center justify-center mb-4 transition-all duration-300 group-hover:bg-[#08B7B0] group-hover:text-white group-hover:scale-110 group-hover:rotate-3">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-[#082B59] dark:text-white mb-1.5 group-hover:text-[#08B7B0] transition-colors">
                      {feature.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 5. HOW IT WORKS */}
      <section className="py-14 lg:py-18 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-xs font-bold uppercase tracking-widest text-[#08B7B0] mb-1.5">
              How It Works
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
              Three clear steps from enrollment to certification
            </h2>
          </div>

          <div className="relative">
            {/* Animated step connector track (desktop) */}
            <div className="hidden md:block absolute top-11 left-[16%] right-[16%] h-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden pointer-events-none">
              <div
                className="h-full bg-gradient-to-r from-[#08B7B0] to-[#F5B82E] rounded-full transition-all duration-500 ease-out"
                style={{ width: `${(activeStep / (HOW_IT_WORKS.length - 1)) * 100}%` }}
              />
            </div>

            <div className="grid md:grid-cols-3 gap-6 relative z-10">
              {HOW_IT_WORKS.map((item, idx) => {
                const isActive = idx === activeStep;
                const isReached = idx <= activeStep;
                return (
                  <Link
                    key={item.step}
                    to={item.getLink(user)}
                    onMouseEnter={() => setActiveStep(idx)}
                    onFocus={() => setActiveStep(idx)}
                    className={`group relative rounded-xl border p-6 sm:p-7 flex flex-col justify-between transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#08B7B0] ${
                      isActive
                        ? "bg-white dark:bg-slate-900 border-[#08B7B0] -translate-y-2 shadow-xl shadow-[#08B7B0]/15"
                        : "bg-[#F4F7FB] dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 hover:-translate-y-1.5 hover:border-[#08B7B0]/60 hover:shadow-lg"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-5">
                        <span
                          className={`inline-flex items-center justify-center w-11 h-11 rounded-xl font-extrabold text-sm tabular-nums transition-all duration-300 ${
                            isActive
                              ? "bg-[#08B7B0] text-white scale-110 shadow-lg shadow-[#08B7B0]/35 ring-4 ring-[#08B7B0]/20"
                              : isReached
                              ? "bg-[#082B59] text-[#F5B82E] ring-2 ring-[#08B7B0]/40"
                              : "bg-[#082B59] text-[#F5B82E]"
                          }`}
                        >
                          {item.step}
                        </span>
                        {idx < HOW_IT_WORKS.length - 1 && (
                          <ChevronRight
                            className={`hidden md:block w-5 h-5 transition-all duration-300 ${
                              isActive
                                ? "text-[#08B7B0] translate-x-1"
                                : "text-slate-300 dark:text-slate-700"
                            }`}
                          />
                        )}
                      </div>
                      <h3
                        className={`text-lg font-bold mb-2 transition-colors ${
                          isActive
                            ? "text-[#08B7B0]"
                            : "text-[#082B59] dark:text-white group-hover:text-[#08B7B0]"
                        }`}
                      >
                        {item.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div
                      className={`mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800 inline-flex items-center gap-1.5 text-xs font-bold transition-colors ${
                        isActive
                          ? "text-[#08B7B0]"
                          : "text-[#082B59] dark:text-slate-300 group-hover:text-[#08B7B0]"
                      }`}
                    >
                      <span>{item.ctaLabel}</span>
                      <ArrowRight
                        className={`w-3.5 h-3.5 transition-transform duration-300 ${
                          isActive ? "translate-x-1" : "group-hover:translate-x-1"
                        }`}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 6. WASSCE ASSESSMENT PROMOTION */}
      <section className="py-14 lg:py-16 bg-[#F4F7FB] dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-gradient-to-r from-[#082B59] to-[#0E4A8A] text-white p-8 sm:p-10 lg:p-12 grid lg:grid-cols-12 gap-8 items-center shadow-lg">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#F5B82E]">
                <Sparkles className="w-4 h-4" />
                <span>WASSCE Examination Portal</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight text-white">
                Prepare for your exams with real WASSCE-style questions
              </h2>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
                Practice Objective CBT, Essay, Practical, and Oral English assessments with authentic timers, automatic grading, and review explanations.
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link to="/assessments" className="btn-teal px-6 py-3">
                  Start Assessment
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/courses"
                  className="inline-flex items-center justify-center rounded-lg px-5 py-3 text-sm font-semibold border border-white/30 text-white hover:bg-white/10 transition-colors"
                >
                  Browse Study Guides
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
              {(liveAssessments.length > 0
                ? liveAssessments.slice(0, 3)
                : DEFAULT_PORTAL_SUBJECTS
              ).map((item, idx) => {
                const targetUrl = item.subject
                  ? `/assessment/subject/${encodeURIComponent(item.subject)}`
                  : item._id
                  ? `/assessment/${item._id}`
                  : "/assessments";
                const displayTitle = item.name || item.title || item.subject || "WASSCE Assessment";
                const normalizedTitle = String(displayTitle).trim().toLowerCase();
                const normalizedSubject = String(item.subject || "").trim().toLowerCase();
                const displaySub =
                  item.subtitle ||
                  (normalizedSubject && normalizedSubject !== normalizedTitle
                    ? item.subject
                    : "WASSCE Assessment");
                return (
                  <Link
                    key={item._id || item.subject || idx}
                    to={targetUrl}
                    className="group flex items-center justify-between p-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 hover:border-[#F5B82E]/70 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/15"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-sm font-bold text-white group-hover:text-[#F5B82E] transition-colors truncate">
                        {displayTitle}
                      </p>
                      <p className="text-xs text-slate-300 truncate">{displaySub}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#F5B82E] shrink-0 transition-transform duration-300 group-hover:translate-x-1.5" />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 7. STUDENT TESTIMONIALS */}
      {homepage?.testimonialsVisible !== false && (
        <section className="py-14 lg:py-18 bg-white dark:bg-slate-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <p className="text-xs font-bold uppercase tracking-widest text-[#08B7B0] mb-1.5">
                Student Feedback
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
                {homepage?.testimonialsSubheading || "What our students say"}
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {testimonials.map((item, idx) => {
                const initials = String(item.name || "S")
                  .split(" ")
                  .filter(Boolean)
                  .map((w) => w[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase();
                const hasCustomAvatar =
                  item.photoUrl &&
                  !item.photoUrl.includes("images.unsplash.com") &&
                  !item.photoUrl.includes("res.cloudinary.com/demo");
                return (
                  <article
                    key={idx}
                    className="group relative overflow-hidden rounded-xl bg-[#F4F7FB] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-6 transition-all duration-300 hover:-translate-y-1.5 hover:bg-white dark:hover:bg-slate-800/80 hover:border-[#08B7B0]/60 dark:hover:border-[#08B7B0]/60 hover:shadow-xl hover:shadow-[#082B59]/10 dark:hover:shadow-[#08B7B0]/10"
                  >
                    <span className="absolute bottom-0 left-0 h-1 w-full bg-gradient-to-r from-[#08B7B0] to-[#F5B82E] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300" />
                    <div className="space-y-3">
                      <Quote className="w-6 h-6 text-[#08B7B0]/40 group-hover:text-[#08B7B0] group-hover:scale-110 transition-all duration-300" />
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        &ldquo;{item.quote}&rdquo;
                      </p>
                    </div>
                    <div className="flex items-center gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 group-hover:border-[#08B7B0]/30 transition-colors">
                      {hasCustomAvatar ? (
                        <img
                          src={resolveMediaUrl(item.photoUrl, HERO_DEFAULT_IMAGE)}
                          alt={`${item.name}, ESNEX Learning student`}
                          loading="lazy"
                          decoding="async"
                          className="w-10 h-10 rounded-full object-cover transition-all duration-300 group-hover:ring-2 group-hover:ring-[#08B7B0] group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-[#082B59] group-hover:bg-[#08B7B0] text-white flex items-center justify-center text-xs font-bold shrink-0 transition-all duration-300 group-hover:ring-2 group-hover:ring-[#08B7B0]/40 group-hover:scale-105">
                          {initials}
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-bold text-[#082B59] dark:text-white group-hover:text-[#08B7B0] transition-colors">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{item.role}</p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 8. FINAL CALL TO ACTION */}
      <section className="py-12 lg:py-16 bg-[#F4F7FB] dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-sm">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#08B7B0]">
                <UserCheck className="w-4 h-4" />
                <span>Start Today</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
                Ready to elevate your academic performance?
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Create a free student account or jump straight into our subject catalog and WASSCE assessments.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link to="/register" className="btn-primary px-6 py-3">
                Get Started
              </Link>
              <Link to="/courses" className="btn-outline px-6 py-3">
                Browse Courses
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8.5 FOLLOW ESNEX SOCIAL MEDIA SECTION */}
      <section className="py-12 lg:py-16 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-[#08B7B0]">
              Stay Connected
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
              Follow ESNEX
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Students, parents, and visitors — follow ESNEX Learning for free learning resources, platform announcements, WASSCE preparation tips, and new educational content.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {getSocialLinks(homepage).map((item) => (
              <a
                key={item.key}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Follow ESNEX Learning on ${item.label}`}
                className="group relative overflow-hidden rounded-xl bg-[#F4F7FB] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5 transition-all duration-300 hover:-translate-y-1.5 hover:bg-white dark:hover:bg-slate-800/80 hover:border-[#08B7B0]/60 hover:shadow-xl hover:shadow-[#082B59]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#08B7B0]"
              >
                <span className="absolute bottom-0 left-0 h-1 w-full bg-gradient-to-r from-[#08B7B0] to-[#F5B82E] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300" />
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-sm transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 ${item.badgeClass}`}
                    >
                      <SocialPlatformIcon platform={item.key} className="w-6 h-6" />
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#08B7B0] transition-transform duration-300 group-hover:translate-x-1" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-[#082B59] dark:text-white group-hover:text-[#08B7B0] transition-colors">
                      {item.label}
                    </h3>
                    <p className="text-xs font-semibold text-[#08B7B0] mt-0.5">
                      {item.handle}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#082B59] dark:text-slate-200 group-hover:text-[#08B7B0] transition-colors">
                  Visit {item.label} &rarr;
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <Footer homepage={homepage} />
    </div>
  );
}
