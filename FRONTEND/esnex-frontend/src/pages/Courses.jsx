import React, { useState, useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import axios from "../api/axios";
import { isLoggedIn } from "../utils/auth";
import { AuthContext } from "../context/AuthContext";
import "../styles/courses-page.css";

const PLACEHOLDER_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='200' viewBox='0 0 400 200'%3E%3Crect width='400' height='200' fill='%23e5e7eb'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23737475' font-family='Arial, sans-serif' font-size='24'%3ECourse Image%3C/text%3E%3C/svg%3E";

const Courses = () => {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [enrolling, setEnrolling] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedLevel, setSelectedLevel] = useState("all");
  const [selectedPrice, setSelectedPrice] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(12);

  // Quick stats data
  const stats = [
    {
      icon: "📚",
      value: courses.length,
      label: "Total Courses"
    },
    {
      icon: "👥",
      value: "2,500+",
      label: "Students"
    },
    {
      icon: "⭐",
      value: "4.8",
      label: "Avg Rating"
    },
    {
      icon: "🎓",
      value: "95%",
      label: "Completion"
    }
  ];

  const loadCourses = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await axios.get("/courses");
      setCourses(response.data.courses || response.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load courses");
      console.error("Error loading courses:", err);
    } finally {
      setLoading(false);
    }
  };

  const loadEnrollments = async () => {
    if (!user) return;

    try {
      const response = await axios.get("/enrollments/my-courses");
      setEnrollments(response.data || []);
    } catch (err) {
      console.error("Failed to load enrollments", err);
    }
  };

  const filterCourses = () => {
    // This will be handled in the filteredCourses computation below
  };

  useEffect(() => {
    loadCourses();
    loadEnrollments();
  }, [user]);

  useEffect(() => {
    filterCourses();
  }, [courses, searchTerm, selectedCategory, selectedLevel, selectedPrice]);

  const enroll = (course, accessType = "full") => {
    if (!isLoggedIn()) {
      navigate("/login");
      return;
    }

    navigate(`/payment/${course._id}`, { state: { course, accessType, email: user?.email } });
  };

  const getProgressBadge = (course) => {
    // Simulate progress based on enrollment or random for demo
    const progress = course.progress || Math.floor(Math.random() * 100);
    if (progress >= 80) return { text: "Complete", type: "complete" };
    if (progress > 0) return { text: `${progress}% Complete`, type: "in-progress" };
    if (course.enrollmentCount > 50) return { text: "Best Seller", type: "bestseller" };
    if (course.rating > 4.5) return { text: "Popular", type: "popular" };
    return { text: "New Course", type: "new" };
  };

  const getCourseIcon = (title, category) => {
    const lowerTitle = title.toLowerCase();
    const lowerCategory = category.toLowerCase();

    if (lowerTitle.includes('math') || lowerCategory.includes('math')) return '🧮';
    if (lowerTitle.includes('english') || lowerTitle.includes('language') || lowerCategory.includes('english')) return '📚';
    if (lowerTitle.includes('science') || lowerCategory.includes('science')) return '🧪';
    if (lowerTitle.includes('computer') || lowerTitle.includes('it') || lowerCategory.includes('it')) return '💻';
    if (lowerTitle.includes('business') || lowerCategory.includes('commerce')) return '💼';
    if (lowerTitle.includes('art') || lowerCategory.includes('arts')) return '🎨';
    return '📖'; // default book icon
  };

  const getCourseClass = (category) => {
    const lowerCategory = category.toLowerCase();
    if (lowerCategory.includes('math')) return 'course-math';
    if (lowerCategory.includes('english')) return 'course-english';
    if (lowerCategory.includes('science')) return 'course-science';
    if (lowerCategory.includes('it')) return 'course-it';
    return 'course-default';
  };

  const getInstructorInitials = (name) => {
    if (!name) return "IN";
    return name
      .split(" ")
      .filter((word) => word)
      .map((word) => word[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };

  const getBadgeType = (course, index) => {
    if (course.enrollment > 100 || course.enrollmentCount > 100) return "bestseller";
    if (course.rating > 4.5) return "popular";
    if (course.createdAt && new Date(course.createdAt) > new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)) return "new";
    return "certified";
  };

  const getBadgeText = (type) => {
    switch (type) {
      case "bestseller": return "Bestseller";
      case "popular": return "Popular";
      case "new": return "New";
      case "certified": return "Certified";
      default: return "Premium";
    }
  };

  // Filter and sort courses
  const filteredCourses = courses
    .filter((course) => {
      const title = course.title || "";
      const matchesSearch = title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (course.description || "").toLowerCase().includes(searchTerm.toLowerCase());
      const category = course.category || "IT";
      const level = course.level || "Beginner";
      const matchesCategory = selectedCategory === "all" || category === selectedCategory;
      const matchesLevel = selectedLevel === "all" || level === selectedLevel;
      const coursePrice = Number(course.price || 0);

      let matchesPrice = true;
      if (selectedPrice === "Under D1000") matchesPrice = coursePrice < 1000;
      else if (selectedPrice === "D1000 - D2000") matchesPrice = coursePrice >= 1000 && coursePrice <= 2000;
      else if (selectedPrice === "D2000+") matchesPrice = coursePrice > 2000;

      return matchesSearch && matchesCategory && matchesLevel && matchesPrice;
    })
    .sort((a, b) => (b.enrollment || 0) - (a.enrollment || 0)); // Sort by popularity

  // Pagination
  const totalPages = Math.ceil(filteredCourses.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentCourses = filteredCourses.slice(startIndex, startIndex + itemsPerPage);

  if (loading) {
    return (
      <div className="courses-page">
        <div className="courses-container">
          <div className="courses-loading">Loading premium courses...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="courses-page">
        <div className="courses-container">
          <div className="courses-error">{error}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-foundation py-24 px-8">
      <div className="max-w-7xl mx-auto space-y-16">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-12 border-b border-border pb-16">
          <div className="space-y-6 max-w-2xl">
            <div className="inline-flex items-center gap-3 px-4 py-2 bg-primary/10 rounded-full border border-primary/20">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
              <span className="text-[10px] font-black uppercase tracking-widest text-primary">Academic Excellence</span>
            </div>
            <h1 className="text-6xl font-black tracking-tightest leading-none">
              Explore Our <span className="text-primary italic">Knowledge</span> Base
            </h1>
            <p className="text-xl text-text-secondary font-medium leading-relaxed">
              Curated professional courses designed to empower the next generation of West African innovators.
            </p>
          </div>
          
          <div className="flex flex-wrap gap-4">
            {stats.map((stat, i) => (
              <div key={i} className="px-8 py-4 bg-surface border border-border rounded-2xl flex flex-col items-center gap-1 group hover:border-primary/50 transition-all">
                <div className="text-2xl font-black font-mono tracking-tightest">{stat.value}</div>
                <div className="text-[8px] font-black text-text-muted uppercase tracking-widest">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Controls Section */}
        <div className="flex flex-col lg:flex-row gap-6 sticky top-24 z-30 bg-foundation/80 backdrop-blur-xl p-4 rounded-2xl border border-border">
          <div className="flex-1 relative group">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl opacity-50 group-focus-within:opacity-100 transition-opacity">🔍</span>
            <input
              type="text"
              placeholder="Search by subject, level or instructor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-6 py-4 bg-surface border border-border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold"
            />
          </div>
          
          <div className="flex flex-wrap gap-4">
            {[
              { id: 'filter-category', value: selectedCategory, setter: setSelectedCategory, options: ['All Categories', 'IT', 'Science', 'Commerce', 'Arts', 'Language'] },
              { id: 'filter-level', value: selectedLevel, setter: setSelectedLevel, options: ['All Levels', 'Beginner', 'Intermediate', 'Advanced'] },
            ].map((filter, i) => (
              <select
                key={i}
                value={filter.value}
                onChange={(e) => { filter.setter(e.target.value); setCurrentPage(1); }}
                className="px-6 py-4 bg-surface border border-border rounded-xl font-black uppercase tracking-widest text-[10px] focus:ring-4 focus:ring-primary/10 outline-none cursor-pointer hover:border-primary/30 transition-all"
              >
                {filter.options.map(opt => <option key={opt} value={opt === 'All Categories' || opt === 'All Levels' ? 'all' : opt}>{opt}</option>)}
              </select>
            ))}
          </div>
        </div>

        {/* Grid Section */}
        {currentCourses.length === 0 ? (
          <div className="h-96 flex flex-col items-center justify-center text-center space-y-6 bg-surface/30 rounded-3xl border border-dashed border-border">
            <div className="text-6xl grayscale">🔎</div>
            <div className="space-y-2">
              <h3 className="text-2xl font-black tracking-tightest">No matches found</h3>
              <p className="text-text-muted font-medium">Try adjusting your filters to find what you're looking for.</p>
            </div>
            <button onClick={() => { setSearchTerm(''); setSelectedCategory('all'); setSelectedLevel('all'); }} className="btn-primary">Clear Filters</button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
            {currentCourses.map((course, i) => {
              const instructorName = typeof course.instructor === "string" ? course.instructor : course.instructor?.name || "Course Instructor";
              const isEnrolled = enrollments.some(e => (e.course?._id || e.course)?.toString() === course._id);
              const progressBadge = getProgressBadge(course);
              const courseIcon = getCourseIcon(course.title, course.category || "IT");

              return (
                <div 
                  key={course._id} 
                  className="card group hover:scale-[1.02]"
                  onClick={() => navigate(`/course/${course._id}`)}
                >
                  <div className="aspect-[16/10] bg-foundation relative overflow-hidden flex items-center justify-center text-8xl font-black text-primary/5 transition-colors group-hover:bg-primary/5">
                    {courseIcon}
                    <div className="absolute top-4 left-4 flex flex-col gap-2">
                      <div className="px-3 py-1 bg-surface/90 backdrop-blur shadow-sm rounded-lg text-[8px] font-black uppercase tracking-widest text-primary border border-primary/10">
                        {course.category || 'Professional'}
                      </div>
                      {progressBadge.type === 'complete' && (
                        <div className="px-3 py-1 bg-success text-white rounded-lg text-[8px] font-black uppercase tracking-widest">
                          Completed
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-8 space-y-6">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-[8px] font-black text-text-muted uppercase tracking-widest">
                        <span>{course.level || 'Beginner'}</span>
                        <span className="text-border">•</span>
                        <span>{course.duration || '12h'} Content</span>
                      </div>
                      <h3 className="text-xl font-black tracking-tightest leading-tight group-hover:text-primary transition-colors line-clamp-2 min-h-[3.5rem]">
                        {course.title}
                      </h3>
                    </div>

                    <div className="flex items-center justify-between pt-6 border-t border-border">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-foundation border border-border flex items-center justify-center text-[10px] font-black text-primary uppercase">
                          {getInstructorInitials(instructorName)}
                        </div>
                        <span className="text-[10px] font-black text-text-secondary uppercase tracking-widest truncate max-w-[100px]">{instructorName}</span>
                      </div>
                      <div className="text-right">
                        {course.isFree ? (
                          <div className="text-lg font-black font-mono tracking-tightest text-emerald-500 uppercase">FREE</div>
                        ) : (
                          <>
                            <div className="text-lg font-black font-mono tracking-tightest text-primary">D{course.price?.toLocaleString() || '0'}</div>
                            <div className="text-[8px] font-black text-text-muted line-through uppercase tracking-widest">D{((course.price || 0) * 1.3).toLocaleString()}</div>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isEnrolled || course.isFree) navigate(`/course/${course._id}`);
                        else enroll(course, "full");
                      }}
                      className={`w-full py-4 rounded-xl font-black uppercase tracking-widest text-[10px] transition-all ${isEnrolled || course.isFree ? 'bg-foundation border border-border text-primary hover:bg-border' : 'bg-primary text-white shadow-lg shadow-primary/20 hover:scale-105 active:scale-95'}`}
                    >
                      {isEnrolled ? 'Continue Course' : course.isFree ? 'Start Course' : 'Enroll Now'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Section */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-16 border-t border-border">
            <p className="text-[10px] font-black text-text-muted uppercase tracking-widest">
              Showing {startIndex + 1}-{Math.min(startIndex + itemsPerPage, filteredCourses.length)} of {filteredCourses.length}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="w-12 h-12 bg-surface border border-border rounded-xl flex items-center justify-center disabled:opacity-30 hover:border-primary/50 transition-all font-black"
              >
                ←
              </button>
              {Array.from({ length: totalPages }).map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrentPage(i + 1)}
                  className={`w-12 h-12 rounded-xl text-[10px] font-black transition-all ${currentPage === i + 1 ? 'bg-primary text-white shadow-lg shadow-primary/20 scale-110' : 'bg-surface border border-border hover:border-primary/30'}`}
                >
                  {i + 1}
                </button>
              ))}
              <button
                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                className="w-12 h-12 bg-surface border border-border rounded-xl flex items-center justify-center disabled:opacity-30 hover:border-primary/50 transition-all font-black"
              >
                →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Courses;
