import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  Award,
  Lightbulb,
  Globe2,
  ShieldCheck,
  Target,
  Eye,
  BookOpen,
  ClipboardCheck,
  BarChart3,
  Clock,
  GraduationCap,
  Headphones,
  ArrowRight,
  Layers,
  CheckCircle2,
} from "lucide-react";
import API from "../api/axios";
import Footer from "../components/Footer";
import { FOUNDER_DEFAULT_IMAGE, resolveMediaUrl } from "../utils/subjectAssets";

const CORE_VALUES = [
  {
    title: "Excellence",
    description: "We strive for the highest academic and technical standards in every course and assessment.",
    icon: Award,
    color: "text-[#082B59] bg-[#082B59]/10 dark:text-[#08B7B0] dark:bg-[#08B7B0]/15",
  },
  {
    title: "Innovation",
    description: "We apply modern digital testing, oral audio simulations, and responsive learning tools.",
    icon: Lightbulb,
    color: "text-[#08B7B0] bg-[#08B7B0]/10",
  },
  {
    title: "Accessibility",
    description: "Designed for students across The Gambia and West Africa on desktop, tablet, and mobile.",
    icon: Globe2,
    color: "text-[#D97706] bg-[#F5B82E]/15",
  },
  {
    title: "Integrity",
    description: "Fair, secure assessments with verified grading and authentic certificates.",
    icon: ShieldCheck,
    color: "text-[#082B59] bg-[#082B59]/10 dark:text-[#08B7B0] dark:bg-[#08B7B0]/15",
  },
];

const PLATFORM_OFFERINGS = [
  {
    title: "WASSCE CBT Assessments",
    detail: "Authentic WASSCE-style objective, essay, practical, and oral simulations.",
    icon: ClipboardCheck,
  },
  {
    title: "Structured Online Courses",
    detail: "Organized subject modules with video lessons, reading guides, and section quizzes.",
    icon: BookOpen,
  },
  {
    title: "Timed Exam Mode",
    detail: "Real countdown timing and automatic submission to prepare for exam conditions.",
    icon: Clock,
  },
  {
    title: "Sectional Mastery Quizzes",
    detail: "Topic checkpoints inside course modules to reinforce retention before moving ahead.",
    icon: Layers,
  },
  {
    title: "Performance Analytics",
    detail: "Detailed result reviews and subject breakdowns so learners focus on weak areas.",
    icon: BarChart3,
  },
  {
    title: "Verified Certificates",
    detail: "Shareable certificates and academic transcripts with QR code verification.",
    icon: Award,
  },
  {
    title: "Personal Student Portal",
    detail: "Track enrolled courses, completed lessons, active assessments, and messages in one hub.",
    icon: GraduationCap,
  },
  {
    title: "Dedicated Support",
    detail: "Reach ESNEX instructors and support staff directly through messaging or email.",
    icon: Headphones,
  },
];

const DEFAULT_ABOUT = {
  badge: "About ESNEX Learning",
  title: "Empowering Learners, Building a Better Future",
  subtitle:
    "ESNEX Learning is a modern online education platform built to deliver structured courses, WASSCE-standard assessments, and verified certification to students across The Gambia and beyond.",
  primaryCtaText: "Explore Courses",
  primaryCtaLink: "/courses",
  secondaryCtaText: "Start Assessment",
  secondaryCtaLink: "/assessments",
};

export default function About() {
  const [homepage, setHomepage] = useState(null);
  const [liveCounts, setLiveCounts] = useState({ courses: null, assessments: null });
  const [lecturers, setLecturers] = useState([]);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        const [hpRes, coursesRes, assessRes, lectRes] = await Promise.allSettled([
          API.get("/homepage", { params: { _t: Date.now() }, headers: { "Cache-Control": "no-cache" } }),
          API.get("/courses"),
          API.get("/assessments/public"),
          API.get("/lecturers"),
        ]);
        if (!active) return;
        if (hpRes.status === "fulfilled") {
          setHomepage(hpRes.value.data?.homepage || null);
        }
        const courseList =
          coursesRes.status === "fulfilled"
            ? coursesRes.value.data?.courses || coursesRes.value.data || []
            : [];
        const assessList =
          assessRes.status === "fulfilled"
            ? assessRes.value.data?.assessments || assessRes.value.data || []
            : [];
        const lectList =
          lectRes.status === "fulfilled"
            ? lectRes.value.data?.lecturers || lectRes.value.data || []
            : [];
        setLiveCounts({
          courses: Array.isArray(courseList) ? courseList.length : null,
          assessments: Array.isArray(assessList) ? assessList.length : null,
        });
        if (Array.isArray(lectList)) {
          setLecturers(lectList);
        }
      } catch (err) {
        console.error("Failed to load about content", err);
      }
    };
    loadData();
    return () => {
      active = false;
    };
  }, []);

  const about = homepage?.about || DEFAULT_ABOUT;
  const missionVision = about.missionVision || [
    {
      title: "Our Mission",
      text: "To make quality education accessible and effective for every student through technology-driven learning and assessment solutions.",
    },
    {
      title: "Our Vision",
      text: "To become West Africa's trusted digital learning institution, setting a high standard for online education and exam readiness.",
    },
  ];
  const founderPhoto = resolveMediaUrl(about.founderImageUrl, FOUNDER_DEFAULT_IMAGE);

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-slate-950">
      {/* Top Navy / Light Split Hero */}
      <section className="bg-gradient-to-br from-[#082B59] to-[#0D3C7A] text-white py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-block text-xs font-bold uppercase tracking-widest text-[#F5B82E]">
              {about.badge || DEFAULT_ABOUT.badge}
            </span>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight tracking-tight text-white">
              {about.title || DEFAULT_ABOUT.title}
            </h1>
            <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
              {about.subtitle || DEFAULT_ABOUT.subtitle}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to={about.primaryCtaLink || "/courses"} className="btn-teal px-6 py-3">
                {about.primaryCtaText || "Explore Courses"}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to={about.secondaryCtaLink || "/assessments"}
                className="inline-flex items-center justify-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold border border-white/30 text-white hover:bg-white/10 transition-colors"
              >
                {about.secondaryCtaText || "Start Assessment"}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden border border-white/15 bg-white/5 shadow-2xl">
              <img
                src={founderPhoto}
                alt={`${about.founderName || "Ebrima Sowe"}, Founder and Director of ESNEX Learning`}
                decoding="async"
                className="w-full h-64 sm:h-72 object-cover"
              />
              <div className="p-5 bg-[#061F42]/90 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#F5B82E]">
                    Leadership
                  </p>
                  <p className="text-base font-bold text-white mt-0.5">
                    {about.founderName || "Ebrima Sowe"}
                  </p>
                  <p className="text-xs text-slate-300">
                    {about.founderRole || "Founder & Director — ESNEX Learning"}
                  </p>
                </div>
                <CheckCircle2 className="w-6 h-6 text-[#08B7B0] shrink-0" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Our Core Values (4-Card Row matching Reference Concept) */}
      <section className="py-14 lg:py-18 bg-[#F4F7FB] dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
              Our Core Values
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              The principles guiding how we design courses, assessments, and student support.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {CORE_VALUES.map((val) => {
              const Icon = val.icon;
              return (
                <article
                  key={val.title}
                  className="bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-4 ${val.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-[#082B59] dark:text-white mb-2">
                    {val.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {val.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Mission & Vision */}
      <section id="mission" className="py-14 lg:py-18 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-bold uppercase tracking-widest text-[#08B7B0] mb-2">
              Purpose &amp; Direction
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
              Delivering accessible, high-impact education for every learner
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {missionVision.map((item, idx) => {
              const Icon = idx === 0 ? Target : Eye;
              return (
                <article
                  key={item.title}
                  className="rounded-xl bg-[#F4F7FB] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#082B59] text-white flex items-center justify-center mb-5">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-xl font-bold text-[#082B59] dark:text-white mb-2.5">
                    {item.title}
                  </h3>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.text}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Platform Offerings */}
      <section className="py-14 lg:py-18 bg-[#F4F7FB] dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#08B7B0] mb-2">
                What ESNEX Learning Offers
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
                Complete learning and assessment capabilities
              </h2>
            </div>
            {(liveCounts.courses !== null || liveCounts.assessments !== null) && (
              <div className="flex items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                {liveCounts.courses !== null && <span>{liveCounts.courses} Active Courses</span>}
                {liveCounts.courses !== null && liveCounts.assessments !== null && (
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                )}
                {liveCounts.assessments !== null && (
                  <span>{liveCounts.assessments} Published Assessments</span>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PLATFORM_OFFERINGS.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className="bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#08B7B0]/10 text-[#08B7B0] flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#082B59] dark:text-white mb-1.5">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {feature.detail}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Educators & Lecturers */}
      {lecturers.length > 0 && (
        <section className="py-14 lg:py-18 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-bold uppercase tracking-widest text-[#08B7B0] mb-2">
                Our Educators
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
                Meet the lecturers supporting your learning
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {lecturers.map((lecturer) => {
                const avatar = resolveMediaUrl(lecturer.photoUrl, "");
                const initials = String(lecturer.name || "E")
                  .split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join("")
                  .toUpperCase();
                return (
                  <article
                    key={lecturer._id || lecturer.name}
                    className="rounded-xl bg-[#F4F7FB] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col gap-4 shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-center gap-4">
                      {avatar ? (
                        <img
                          src={avatar}
                          alt={`${lecturer.name}, ESNEX Learning lecturer`}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 rounded-full object-cover border-2 border-[#08B7B0]/40 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-[#082B59] text-white flex items-center justify-center text-lg font-extrabold shrink-0">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#082B59] dark:text-white truncate">
                          {lecturer.name}
                        </h3>
                        {lecturer.qualification && (
                          <p className="text-xs font-semibold text-[#08B7B0] mt-0.5">
                            {lecturer.qualification}
                          </p>
                        )}
                      </div>
                    </div>
                    {lecturer.bio && (
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {lecturer.bio}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Call to Action */}
      <section className="py-14 lg:py-18 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-[#082B59] text-white p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-widest text-[#F5B82E]">
                Start Your Learning Journey
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight text-white">
                Ready to prepare for your WASSCE exams or master a new subject?
              </h2>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link to="/courses" className="btn-teal px-6 py-3 text-white">
                Browse Courses
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center justify-center rounded-lg px-6 py-3 text-sm font-semibold bg-white text-[#082B59] hover:bg-slate-100 transition-colors"
              >
                Contact Our Team
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer homepage={homepage} />
    </div>
  );
}
