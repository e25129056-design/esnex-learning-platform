import { useState, useEffect, useContext, useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Search,
  BookOpen,
  CheckCircle2,
  SlidersHorizontal,
  ArrowRight,
  Layers,
  GraduationCap,
} from "lucide-react";
import axios from "../api/axios";
import { isLoggedIn } from "../utils/auth";
import { AuthContext } from "../context/AuthContext";
import Footer from "../components/Footer";
import {
  SUBJECT_CATEGORIES,
  HERO_DEFAULT_IMAGE,
  getSubjectMeta,
  resolveMediaUrl,
  formatDalasi,
} from "../utils/subjectAssets";
import { applyPageSeo } from "../components/SeoManager";
import { buildCatalogCategoryMeta } from "../utils/subjectSeo";
import { formatTimeUntilExpiry } from "../utils/subscriptionHelper";

export default function Courses() {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [courses, setCourses] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState(searchParams.get("q") || "");
  const [selectedCategory, setSelectedCategory] = useState(
    searchParams.get("category") || "all"
  );
  const [selectedLevel, setSelectedLevel] = useState("all");
  const [selectedPrice, setSelectedPrice] = useState("all");
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  useEffect(() => {
    const qParam = searchParams.get("q") || "";
    const catParam = searchParams.get("category") || "all";
    setSearchTerm(qParam);
    setSelectedCategory(catParam);
    setCurrentPage(1);
  }, [searchParams]);

  // Reflect active category in title/description while keeping /courses canonical.
  useEffect(() => {
    const meta = buildCatalogCategoryMeta(
      selectedCategory !== "all" ? selectedCategory : ""
    );
    applyPageSeo({
      title: meta.title,
      description: meta.description,
      canonicalPath: "/courses",
      noindex: false,
    });
  }, [selectedCategory]);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await axios.get("/courses");
        if (!active) return;
        const list = res.data?.courses || res.data || [];
        setCourses(Array.isArray(list) ? list : []);
      } catch (err) {
        if (!active) return;
        setError(err.response?.data?.message || "Unable to load courses right now.");
      } finally {
        if (active) setLoading(false);
      }

      if (user || isLoggedIn()) {
        try {
          const enr = await axios.get("/enrollments/my-courses");
          if (active && Array.isArray(enr.data)) {
            setEnrollments(enr.data);
          }
        } catch (err) {
          console.error("Failed to load enrollments", err);
        }
      }
    };
    loadData();
    return () => {
      active = false;
    };
  }, [user]);

  const handleCategorySelect = (cat) => {
    setSelectedCategory(cat);
    setCurrentPage(1);
    const next = new URLSearchParams(searchParams);
    if (cat === "all") next.delete("category");
    else next.set("category", cat);
    setSearchParams(next, { replace: true });
  };

  const handleSearchChange = (value) => {
    setSearchTerm(value);
    setCurrentPage(1);
    const next = new URLSearchParams(searchParams);
    if (!value.trim()) next.delete("q");
    else next.set("q", value);
    setSearchParams(next, { replace: true });
  };

  // Merge standard 19 ESNEX subjects with any additional categories present on DB courses
  const availableCategories = useMemo(() => {
    const set = new Set(SUBJECT_CATEGORIES);
    courses.forEach((c) => {
      if (c.category && String(c.category).trim()) {
        set.add(String(c.category).trim());
      }
    });
    return Array.from(set);
  }, [courses]);

  const visibleSidebarCategories = showAllCategories
    ? availableCategories
    : availableCategories.slice(0, 10);

  const filteredCourses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const catNorm = selectedCategory.toLowerCase();

    return courses
      .filter((course) => {
        const title = String(course.title || "").toLowerCase();
        const desc = String(course.description || "").toLowerCase();
        const cat = String(course.category || "").toLowerCase();
        const instructor =
          typeof course.instructor === "string"
            ? course.instructor.toLowerCase()
            : String(course.instructor?.name || "").toLowerCase();

        const matchesSearch =
          !q || title.includes(q) || desc.includes(q) || cat.includes(q) || instructor.includes(q);

        const matchesCategory =
          selectedCategory === "all" ||
          cat === catNorm ||
          cat.includes(catNorm) ||
          title.includes(catNorm);

        const level = String(course.level || "Beginner");
        const matchesLevel =
          selectedLevel === "all" || level.toLowerCase() === selectedLevel.toLowerCase();

        const price = Number(course.price || 0);
        let matchesPrice = true;
        if (selectedPrice === "free") matchesPrice = Boolean(course.isFree) || price === 0;
        else if (selectedPrice === "under1500") matchesPrice = !course.isFree && price > 0 && price < 1500;
        else if (selectedPrice === "1500to2500") matchesPrice = price >= 1500 && price <= 2500;
        else if (selectedPrice === "above2500") matchesPrice = price > 2500;

        return matchesSearch && matchesCategory && matchesLevel && matchesPrice;
      })
      .sort((a, b) => Number(b.enrollmentCount || 0) - Number(a.enrollmentCount || 0));
  }, [courses, searchTerm, selectedCategory, selectedLevel, selectedPrice]);

  const totalPages = Math.max(1, Math.ceil(filteredCourses.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentCourses = filteredCourses.slice(startIndex, startIndex + itemsPerPage);

  const enroll = (course) => {
    if (!isLoggedIn()) {
      navigate("/login", { state: { from: `/course/${course._id}` } });
      return;
    }
    navigate(`/payment/${course._id}`, {
      state: { course, accessType: "full", email: user?.email },
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-slate-950">
      {/* Header Banner */}
      <section className="bg-gradient-to-r from-[#082B59] to-[#0E3E7B] text-white py-10 lg:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#F5B82E]">
              <GraduationCap className="w-4 h-4" />
              <span>Course Catalog</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">Our Courses</h1>
            <p className="text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed">
              Explore structured WASSCE &amp; professional courses across Sciences, Mathematics, English, Commerce, and Humanities.
            </p>
          </div>
          <div className="lg:col-span-4 hidden lg:block">
            <div className="h-36 rounded-xl overflow-hidden border border-white/15 bg-white/10">
              <img
                src={HERO_DEFAULT_IMAGE}
                alt="Students studying online courses and preparing for WASSCE with ESNEX Learning in The Gambia"
                decoding="async"
                className="w-full h-full object-cover opacity-90"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Layout: Left Categories Sidebar + Right Catalog */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 flex-1">
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Left Sidebar Filters */}
          <aside className="lg:col-span-3 space-y-5">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-[#082B59] dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#08B7B0]" />
                  Categories
                </h2>
                {selectedCategory !== "all" && (
                  <button
                    type="button"
                    onClick={() => handleCategorySelect("all")}
                    className="text-xs font-semibold text-[#08B7B0] hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => handleCategorySelect("all")}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-between ${
                    selectedCategory === "all"
                      ? "bg-[#082B59] text-white"
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <span>All Subjects</span>
                  <span className="text-xs opacity-75 tabular-nums">{courses.length}</span>
                </button>

                {visibleSidebarCategories.map((cat) => {
                  const isActive = selectedCategory.toLowerCase() === cat.toLowerCase();
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleCategorySelect(cat)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
                        isActive
                          ? "bg-[#082B59] text-white"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      <span className="truncate">{cat}</span>
                    </button>
                  );
                })}
              </div>

              {availableCategories.length > 10 && (
                <button
                  type="button"
                  onClick={() => setShowAllCategories((prev) => !prev)}
                  className="mt-3 text-xs font-semibold text-[#082B59] dark:text-[#08B7B0] hover:underline inline-flex items-center gap-1"
                >
                  {showAllCategories ? "Show fewer subjects" : `View all ${availableCategories.length} subjects`}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Level & Price Filters */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <h2 className="text-sm font-bold text-[#082B59] dark:text-white flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#08B7B0]" />
                Filters
              </h2>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                  Level
                </label>
                <select
                  value={selectedLevel}
                  onChange={(e) => {
                    setSelectedLevel(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="input-field py-2 text-sm"
                >
                  <option value="all">All Levels</option>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                  Price (Gambian Dalasi)
                </label>
                <select
                  value={selectedPrice}
                  onChange={(e) => {
                    setSelectedPrice(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="input-field py-2 text-sm"
                >
                  <option value="all">All Prices</option>
                  <option value="free">Free Courses</option>
                  <option value="under1500">Under D1,500</option>
                  <option value="1500to2500">D1,500 – D2,500</option>
                  <option value="above2500">Above D2,500</option>
                </select>
              </div>
            </div>
          </aside>

          {/* Right Main Grid */}
          <div className="lg:col-span-9 space-y-6">
            {/* Search Bar */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search courses by subject, title, or instructor..."
                  value={searchTerm}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="input-field pl-10"
                />
              </div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 tabular-nums shrink-0">
                {filteredCourses.length} {filteredCourses.length === 1 ? "course" : "courses"}
              </div>
            </div>

            {loading ? (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
                  />
                ))}
              </div>
            ) : error ? (
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-red-200 dark:border-red-900 p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-red-600">{error}</p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="btn-primary text-xs"
                >
                  Try Again
                </button>
              </div>
            ) : currentCourses.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-4">
                <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
                <div>
                  <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                    No matching courses found
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Try clearing your filters or searching another subject.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setSelectedLevel("all");
                    setSelectedPrice("all");
                    handleCategorySelect("all");
                  }}
                  className="btn-primary text-sm"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-6">
                  {currentCourses.map((course) => {
                    const meta = getSubjectMeta(`${course.category || ""} ${course.title || ""}`);
                    const imageSrc = resolveMediaUrl(course.thumbnail || course.imageUrl, meta.image);
                    const instructorName =
                      typeof course.instructor === "string"
                        ? course.instructor
                        : course.instructor?.name || "ESNEX Instructor";
                    const matchingEnrollment = enrollments.find(
                      (e) => String(e.course?._id || e.course) === String(course._id)
                    );
                    const isEnrolled = Boolean(matchingEnrollment);
                    const courseExpiry = isEnrolled
                      ? formatTimeUntilExpiry(
                          matchingEnrollment?.accessExpiresAt || matchingEnrollment?.validUntil,
                          { includeMonths: true },
                        )
                      : null;
                    const isFreeCourse = Boolean(course.isFree) || Number(course.price || 0) === 0;
                    const priceText = isFreeCourse ? "Free" : formatDalasi(course.price);

                    return (
                      <article
                        key={course._id}
                        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col"
                      >
                        <Link
                          to={`/courses/${course._id}`}
                          className={`block relative h-40 bg-gradient-to-br ${meta.gradient} overflow-hidden`}
                        >
                          <img
                            src={imageSrc}
                            alt={`${course.title} online course on ESNEX Learning`}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover opacity-90 hover:scale-105 transition-transform duration-300"
                          />
                        </Link>

                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div>
                            <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                              <span className="font-semibold text-[#08B7B0] truncate">
                                {course.category || "Subject"}
                              </span>
                              <span>{course.level || "All Levels"}</span>
                            </div>
                            <Link to={`/courses/${course._id}`}>
                              <h3 className="text-lg font-bold text-[#082B59] dark:text-white leading-snug line-clamp-2 hover:text-[#08B7B0] transition-colors">
                                {course.title}
                              </h3>
                            </Link>
                            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 line-clamp-2">
                              {course.description || meta.shortDesc}
                            </p>
                          </div>

                          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                              <span className="truncate font-medium">{instructorName}</span>
                              {isEnrolled && (
                                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Enrolled
                                </span>
                              )}
                            </div>
                            {courseExpiry && (
                              <p
                                className={`text-xs font-medium tabular-nums ${
                                  courseExpiry.isExpired
                                    ? "text-rose-600 dark:text-rose-400"
                                    : courseExpiry.isExpiringSoon
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-[#08B7B0]"
                                }`}
                              >
                                {courseExpiry.label}
                              </p>
                            )}

                            <div className="flex items-center justify-between gap-3">
                              <span className="text-lg font-extrabold text-[#082B59] dark:text-white tabular-nums">
                                {priceText}
                              </span>
                              <div className="flex items-center gap-2">
                                <Link
                                  to={`/courses/${course._id}`}
                                  className="btn-outline py-2 px-3 text-xs"
                                >
                                  View Course
                                </Link>
                                {!isEnrolled && !isFreeCourse && (
                                  <button
                                    type="button"
                                    onClick={() => enroll(course)}
                                    className="btn-teal py-2 px-3 text-xs"
                                  >
                                    Enroll
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-200 dark:border-slate-800">
                    <p className="text-xs font-medium text-slate-500 tabular-nums">
                      Showing {startIndex + 1}–{Math.min(startIndex + itemsPerPage, filteredCourses.length)} of{" "}
                      {filteredCourses.length} courses
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-40"
                      >
                        Prev
                      </button>
                      {Array.from({ length: totalPages }).map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setCurrentPage(idx + 1)}
                          className={`w-8 h-8 rounded-lg text-xs font-semibold tabular-nums ${
                            currentPage === idx + 1
                              ? "bg-[#082B59] text-white"
                              : "bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {idx + 1}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
