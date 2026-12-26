import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Search,
  BookOpen,
  Clock,
  Layers,
  ArrowRight,
  ClipboardCheck,
  Award,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import API from "../api/axios";
import Footer from "../components/Footer";
import { getAssessmentPrice, isFreeAssessment } from "../utils/assessmentPricing";
import { getSubjectMeta } from "../utils/subjectAssets";
import { formatTimeUntilExpiry } from "../utils/subscriptionHelper";

export default function GlobalAssessments() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [assessments, setAssessments] = useState([]);
  const [enrolledIds, setEnrolledIds] = useState(new Set());
  const [enrolledMap, setEnrolledMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterTab, setFilterTab] = useState("all"); // all, free, enrolled

  useEffect(() => {
    let active = true;
    const fetchAssessments = async () => {
      setLoading(true);
      try {
        const [globalRes, enrolledRes] = await Promise.allSettled([
          API.get("/assessments/global"),
          user ? API.get("/assessments/enrolled") : Promise.resolve({ data: { assessments: [] } }),
        ]);
        if (!active) return;

        if (globalRes.status === "fulfilled") {
          const data = globalRes.value?.data || {};
          setAssessments(data.assessments || []);
        }
        if (enrolledRes.status === "fulfilled") {
          const list = enrolledRes.value?.data?.assessments || [];
          setEnrolledIds(new Set(list.map((a) => String(a._id))));
          const map = {};
          list.forEach((a) => {
            map[String(a._id)] = a;
          });
          setEnrolledMap(map);
        }
      } catch (err) {
        console.error("Failed to fetch assessments", err);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchAssessments();
    return () => {
      active = false;
    };
  }, [user]);

  const filteredAssessments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return assessments.filter((a) => {
      const name = String(a.name || "").toLowerCase();
      const subject = String(a.subject || "").toLowerCase();
      const desc = String(a.description || "").toLowerCase();
      const matchesSearch = !q || name.includes(q) || subject.includes(q) || desc.includes(q);
      if (!matchesSearch) return false;
      if (filterTab === "free") return isFreeAssessment(a);
      if (filterTab === "enrolled") return enrolledIds.has(String(a._id));
      return true;
    });
  }, [assessments, searchTerm, filterTab, enrolledIds]);

  const currentYear = new Date().getFullYear();

  const openAssessment = (a) => {
    if (a.subject) {
      navigate(`/assessment/subject/${a.subject}`);
    } else {
      navigate(`/assessment/${a._id}`);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-slate-950">
      {/* Header + WASSCE Portal Hero Banner (Matches Mockup Screen 5) */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-8 lg:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
                WASSCE &amp; Practice Assessments
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Timed CBT objectives, theory essays, practicals, and Oral English prep for school, private, and resit candidates in The Gambia.{" "}
                <Link to="/courses" className="font-semibold text-[#08B7B0] hover:underline">
                  Explore online courses
                </Link>
              </p>
            </div>

            <div className="flex items-center gap-2">
              {[
                { id: "all", label: "Available" },
                { id: "free", label: "Free Exams" },
                ...(user ? [{ id: "enrolled", label: "My Enrolled" }] : []),
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    filterTab === tab.id
                      ? "bg-[#082B59] text-white"
                      : "bg-[#F4F7FB] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* WASSCE Assessment Portal Featured Card */}
          <div className="rounded-2xl bg-gradient-to-r from-[#082B59] via-[#0E4A8A] to-[#08B7B0] text-white p-6 sm:p-8 lg:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-lg">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#F5B82E]">
                <Sparkles className="w-4 h-4" />
                <span>WASSCE Examination Prep</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight text-white">
                WASSCE {currentYear} Assessment Portal
              </h2>
              <p className="text-sm sm:text-base text-slate-100">
                Prepare for your exams with authentic WASSCE-style questions, realistic countdown timing, and instant performance analytics.
              </p>
              {assessments.length > 0 && (
                <button
                  type="button"
                  onClick={() => openAssessment(assessments[0])}
                  className="btn-gold px-5 py-2.5 text-sm mt-1"
                >
                  Start Assessment
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="hidden sm:flex w-28 h-28 rounded-2xl bg-white/15 border border-white/20 items-center justify-center shrink-0">
              <ClipboardCheck className="w-14 h-14 text-[#F5B82E]" />
            </div>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search assessments by subject (English, Mathematics, Biology, Physics...)"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-field pl-10"
            />
          </div>
        </div>
      </section>

      {/* Assessment Cards Grid */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 flex-1">
        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : filteredAssessments.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
            <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
              No matching assessments found
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Try adjusting your search or switching tabs.
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredAssessments.map((a) => {
              const meta = getSubjectMeta(`${a.subject || ""} ${a.name || ""}`);
              const partsCount = (a.parts || []).length;
              const isFree = isFreeAssessment(a);
              const price = getAssessmentPrice(a);
              const isEnrolled = enrolledIds.has(String(a._id));
              const enrollmentInfo = isEnrolled ? enrolledMap[String(a._id)] : null;
              const assessExpiry =
                isEnrolled && !isFree
                  ? formatTimeUntilExpiry(enrollmentInfo?.expiryDate, { includeMonths: false })
                  : null;
              const isDraft = a.status === "draft" || !a.status;
              const isAdmin = user?.role === "admin" || user?.role === "super-admin";

              return (
                <article
                  key={a._id}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`w-11 h-11 rounded-xl bg-gradient-to-br ${meta.gradient} text-white flex items-center justify-center shrink-0`}
                      >
                        <Award className="w-5 h-5" />
                      </div>
                      <div className="text-right text-xs font-semibold tabular-nums">
                        {isDraft && isAdmin && (
                          <span className="block text-amber-600">Draft</span>
                        )}
                        {isFree ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                            Free Access
                          </span>
                        ) : isEnrolled ? (
                          <>
                            <span className="block text-[#08B7B0] font-bold">Enrolled</span>
                            {assessExpiry && (
                              <span
                                className={`block font-medium mt-0.5 ${
                                  assessExpiry.isExpired
                                    ? "text-rose-600 dark:text-rose-400"
                                    : assessExpiry.isExpiringSoon
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-slate-500 dark:text-slate-400"
                                }`}
                              >
                                {assessExpiry.label}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[#082B59] dark:text-white font-bold">
                            D{price} /{" "}
                            {a.subscription === "lifetime"
                              ? "Lifetime"
                              : a.subscription === "yearly"
                              ? "year"
                              : a.subscription === "quarterly"
                              ? "quarter"
                              : "30 days"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-[#08B7B0]">
                        {a.subject || "WASSCE Subject"}
                        {a.isEligibilityExam ? " · Qualifying Exam" : ""}
                      </p>
                      <h3 className="text-lg font-bold text-[#082B59] dark:text-white mt-0.5">
                        {a.name}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 line-clamp-2">
                        {a.description ||
                          `Timed WASSCE practice and evaluation for ${a.subject || "core curriculum"}.`}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#08B7B0]" />
                        {partsCount || 1} {partsCount === 1 ? "Part" : "Parts"}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#08B7B0]" />
                        {a.duration || 60} mins
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openAssessment(a)}
                      className={`w-full py-2.5 text-xs ${
                        isFree || isEnrolled ? "btn-teal" : "btn-primary"
                      }`}
                    >
                      {isFree || isEnrolled ? "Start Assessment" : `Enroll for Assessment (D${price})`}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <Footer />
    </div>
  );
}
