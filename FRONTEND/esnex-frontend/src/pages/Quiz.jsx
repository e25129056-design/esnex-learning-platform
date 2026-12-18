import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import API from "../api/axios";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import AssessmentCard from "../components/AssessmentCard";
import { Search, ChevronLeft, ChevronRight, ClipboardCheck } from "lucide-react";

export default function Quiz() {
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedDuration, setSelectedDuration] = useState("all");
  const [sortBy, setSortBy] = useState("popular");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  const categories = ["all", "English", "Mathematics", "Science", "Physics", "Chemistry", "Biology", "ICT", "Programming"];
  const durations = ["all", "Under 30", "30 - 60", "60+"];

  useEffect(() => {
    const loadQuizzes = async () => {
      try {
        const res = await API.get("/quizzes");
        setQuizzes(res.data.quizzes || []);
      } catch (err) {
        setError(err.response?.data?.message || "Unable to load quizzes");
      } finally {
        setLoading(false);
      }
    };

    loadQuizzes();
  }, []);

  const enrichedQuizzes = quizzes.map((quiz) => ({
    ...quiz,
    category: quiz.category || quiz.subject || "General",
    duration: quiz.duration || 30,
  }));

  const filteredQuizzes = enrichedQuizzes
    .filter((quiz) => {
      const query = searchTerm.toLowerCase();
      const matchesSearch =
        (quiz.title || "").toLowerCase().includes(query) ||
        (quiz.description || "").toLowerCase().includes(query);
      const matchesCategory =
        selectedCategory === "all" ||
        String(quiz.category).toLowerCase() === selectedCategory.toLowerCase();
      const matchesDuration =
        selectedDuration === "all" ||
        (selectedDuration === "Under 30" && quiz.duration < 30) ||
        (selectedDuration === "30 - 60" && quiz.duration >= 30 && quiz.duration <= 60) ||
        (selectedDuration === "60+" && quiz.duration > 60);

      return matchesSearch && matchesCategory && matchesDuration;
    })
    .sort((a, b) => {
      if (sortBy === "popular") return (b.questions?.length || 0) - (a.questions?.length || 0);
      if (sortBy === "newest")
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      if (sortBy === "duration") return a.duration - b.duration;
      return 0;
    });

  const totalPages = Math.max(1, Math.ceil(filteredQuizzes.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedQuizzes = filteredQuizzes.slice(startIndex, startIndex + itemsPerPage);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-slate-950">
      <Navbar />

      <div className="bg-[#082B59] text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#08B7B0]">
              Course Quizzes
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold">
              Topic Quizzes & Practice Tests
            </h1>
            <p className="text-sm text-slate-300">
              Test your mastery across subjects by category or duration and track your progress.
            </p>
          </div>
          <div className="flex items-center gap-4 bg-white/10 px-5 py-3.5 rounded-xl">
            <ClipboardCheck className="w-7 h-7 text-[#08B7B0]" />
            <div className="tabular-nums">
              <p className="text-2xl font-extrabold">{filteredQuizzes.length}</p>
              <p className="text-xs text-slate-300">Available Quizzes</p>
            </div>
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Search & Filters */}
        <div className="card p-5 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="relative md:col-span-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search quizzes..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="input-field pl-10"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setCurrentPage(1);
            }}
            className="input-field"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "all" ? "All Categories" : cat}
              </option>
            ))}
          </select>

          <select
            value={selectedDuration}
            onChange={(e) => {
              setSelectedDuration(e.target.value);
              setCurrentPage(1);
            }}
            className="input-field"
          >
            {durations.map((d) => (
              <option key={d} value={d}>
                {d === "all" ? "All Durations" : `${d} mins`}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="input-field"
          >
            <option value="popular">Most Questions</option>
            <option value="newest">Newest</option>
            <option value="duration">Shortest Duration</option>
          </select>
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="card h-64 animate-pulse bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
        ) : error ? (
          <div className="card p-8 text-center text-red-600">{error}</div>
        ) : filteredQuizzes.length === 0 ? (
          <div className="card p-12 text-center space-y-3">
            <p className="text-base font-bold text-[#082B59] dark:text-white">
              No quizzes match your filters
            </p>
            <Link to="/assessments" className="btn-teal inline-flex text-xs">
              Explore WASSCE Assessments
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {paginatedQuizzes.map((quiz) => (
              <AssessmentCard key={quiz._id} assessment={quiz} />
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-4 tabular-nums">
            <button
              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
              <button
                key={page}
                onClick={() => setCurrentPage(page)}
                className={`w-9 h-9 rounded-lg text-xs font-bold ${
                  page === currentPage
                    ? "bg-[#082B59] text-white"
                    : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {page}
              </button>
            ))}
            <button
              onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
