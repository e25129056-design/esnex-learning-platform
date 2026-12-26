import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, CheckCircle2, Award, ClipboardCheck, BarChart3, Clock } from "lucide-react";
import API from "../api/axios";
import { formatTimeUntilExpiry } from "../utils/subscriptionHelper";

const getCourseId = (course) => course?.courseId || course?.course?._id || course?.course || null;

export default function UserProgress({ compact = false, certificates = [], onViewCertificate }) {
  const [courseProgress, setCourseProgress] = useState([]);
  const [assessmentProgress, setAssessmentProgress] = useState([]);
  const [assessmentSummary, setAssessmentSummary] = useState({
    totalAttempts: 0,
    inProgressCount: 0,
    completedCount: 0,
    averageScore: 0,
  });
  const [loading, setLoading] = useState(true);

  const getCourseCertificate = (courseId) =>
    certificates.find(
      (c) => String(c.course) === String(courseId) || String(c.course?._id) === String(courseId)
    );

  useEffect(() => {
    let cancelled = false;
    const loadProgress = async () => {
      try {
        setLoading(true);
        const [coursesRes, assessmentRes] = await Promise.all([
          API.get("/enrollments/my-courses").catch(() => ({ data: [] })),
          API.get("/assessments/student/progress").catch(() => ({
            data: { success: true, progress: [], summary: {} },
          })),
        ]);
        if (cancelled) return;

        const courseList = Array.isArray(coursesRes.data) ? coursesRes.data : [];
        const resolvedCourseProgress = await Promise.all(
          courseList.map(async (course) => {
            const courseId = getCourseId(course);
            if (!courseId) {
              return {
                courseId: null,
                title: course?.course?.title || "Course",
                progress: { completedLessons: [], percentage: 0 },
                totalLessons: 0,
                completedCount: 0,
                completed: false,
              };
            }
            try {
              const { data } = await API.get(`/enrollments/progress/${courseId}`);
              return {
                ...data,
                courseId,
                validUntil: data?.validUntil || course?.validUntil || null,
                accessExpiresAt:
                  data?.accessExpiresAt || course?.accessExpiresAt || data?.validUntil || course?.validUntil || null,
                title: course?.course?.title || data?.courseTitle || "Course",
              };
            } catch {
              return {
                enrolled: false,
                courseId,
                validUntil: course?.validUntil || null,
                accessExpiresAt: course?.accessExpiresAt || course?.validUntil || null,
                title: course?.course?.title || "Course",
                progress: { completedLessons: [], percentage: 0 },
                totalLessons: 0,
                completedCount: 0,
                completed: false,
              };
            }
          })
        );

        setCourseProgress(resolvedCourseProgress);
        setAssessmentProgress(
          Array.isArray(assessmentRes.data?.progress) ? assessmentRes.data.progress : []
        );
        setAssessmentSummary(
          assessmentRes.data?.summary || {
            totalAttempts: 0,
            inProgressCount: 0,
            completedCount: 0,
            averageScore: 0,
          }
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadProgress();
    return () => {
      cancelled = true;
    };
  }, []);

  const courseStats = useMemo(() => {
    const activeEntries = courseProgress;
    const averageCourseProgress = activeEntries.length
      ? Math.round(
          activeEntries.reduce(
            (total, item) => total + Number(item.progress?.percentage ?? item.percentage ?? 0),
            0
          ) / activeEntries.length
        )
      : 0;
    const completedCourses = activeEntries.filter(
      (item) =>
        item.completed ||
        (Number(item.totalLessons || 0) > 0 &&
          Number(item.completedCount || item.progress?.completedLessons?.length || 0) >=
            Number(item.totalLessons || 0))
    ).length;

    return {
      averageCourseProgress,
      completedCourses,
      totalCourses: activeEntries.length,
    };
  }, [courseProgress]);

  const assessmentStats = useMemo(() => {
    const avg =
      typeof assessmentSummary?.averageScore === "number" &&
      !Number.isNaN(assessmentSummary.averageScore)
        ? Math.round(assessmentSummary.averageScore)
        : assessmentProgress.length
        ? Math.round(
            assessmentProgress.reduce((sum, item) => sum + Number(item.percentage || 0), 0) /
              assessmentProgress.length
          )
        : 0;

    return {
      totalTaken: Number(assessmentSummary?.totalAttempts ?? assessmentProgress.length ?? 0),
      inProgress: Number(
        assessmentSummary?.inProgressCount ??
          assessmentProgress.filter((item) => item.status === "in-progress").length ??
          0
      ),
      completed: Number(
        assessmentSummary?.completedCount ??
          assessmentProgress.filter((item) =>
            ["submitted", "pending-review", "marked", "completed"].includes(item.status)
          ).length ??
          0
      ),
      averageScore: avg,
    };
  }, [assessmentProgress, assessmentSummary]);

  if (loading) {
    return (
      <div className="min-h-[300px] flex items-center justify-center bg-[#F4F7FB] dark:bg-slate-950">
        <div className="w-8 h-8 border-4 border-[#082B59] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div
      className={
        compact
          ? "space-y-6"
          : "min-h-screen bg-[#F4F7FB] dark:bg-slate-950 py-8 px-4 sm:px-6 lg:px-8"
      }
    >
      <div className={compact ? "space-y-6" : "max-w-6xl mx-auto space-y-6"}>
        {!compact && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
                Academic Progress
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Track lesson completion and assessment scores across all subjects.
              </p>
            </div>
            <Link to="/dashboard" className="btn-outline text-xs">
              Back to Dashboard
            </Link>
          </div>
        )}

        {/* Stats Row */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: "Active Courses", value: courseStats.totalCourses, icon: BookOpen },
            { label: "Course Completion", value: `${courseStats.averageCourseProgress}%`, icon: CheckCircle2 },
            { label: "Completed", value: courseStats.completedCourses, icon: Award },
            { label: "Assessments Taken", value: assessmentStats.totalTaken, icon: ClipboardCheck },
            { label: "Average Score", value: `${assessmentStats.averageScore}%`, icon: BarChart3 },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>{stat.label}</span>
                  <Icon className="w-4 h-4 text-[#08B7B0]" />
                </div>
                <p className="text-2xl font-extrabold text-[#082B59] dark:text-white mt-2 tabular-nums">
                  {stat.value}
                </p>
              </div>
            );
          })}
        </div>

        {/* Course Progress */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#082B59] dark:text-white">Course Progress</h2>
            <Link to="/courses" className="text-xs font-semibold text-[#08B7B0] hover:underline">
              Browse Courses
            </Link>
          </div>

          {courseProgress.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">No enrolled course progress yet.</p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {courseProgress.map((item, idx) => {
                const percent = Math.round(
                  Number(item.progress?.percentage ?? item.percentage ?? 0)
                );
                const totalLessons = Number(item.totalLessons || 0);
                const completedCount = Number(
                  item.completedCount || item.progress?.completedLessons?.length || 0
                );
                const cert = getCourseCertificate(item.courseId);
                const courseExpiry = formatTimeUntilExpiry(
                  item.accessExpiresAt || item.validUntil,
                  { includeMonths: true },
                );

                return (
                  <div
                    key={item.courseId || idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-slate-950 space-y-3"
                  >
                    <h3 className="text-sm font-bold text-[#082B59] dark:text-white truncate">
                      {item.title || `Course ${idx + 1}`}
                    </h3>
                    <p
                      className={`text-xs font-medium flex items-center gap-1.5 tabular-nums ${
                        courseExpiry.isExpired
                          ? "text-rose-600 dark:text-rose-400"
                          : courseExpiry.isExpiringSoon
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-[#08B7B0]"
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>{courseExpiry.label}</span>
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {totalLessons
                        ? `${completedCount} of ${totalLessons} lessons completed`
                        : "Progress tracking active"}
                    </p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-[#08B7B0]" style={{ width: `${percent}%` }} />
                      </div>
                      <span className="text-xs font-bold tabular-nums">{percent}%</span>
                    </div>
                    <div className="flex gap-2">
                      <Link
                        to={item.courseId ? `/course/${item.courseId}` : "/courses"}
                        className="btn-primary flex-1 py-1.5 text-xs"
                      >
                        Continue
                      </Link>
                      {cert && onViewCertificate && (
                        <button
                          type="button"
                          onClick={() => onViewCertificate(cert)}
                          className="btn-outline py-1.5 px-3 text-xs"
                        >
                          Certificate
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Assessment Progress */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
              Assessment Activity
            </h2>
            <Link
              to="/assessments"
              className="text-xs font-semibold text-[#08B7B0] hover:underline"
            >
              Take Assessment
            </Link>
          </div>

          {assessmentProgress.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">No assessment attempts recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {assessmentProgress.slice(0, 8).map((item, idx) => (
                <div
                  key={item._id || idx}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-bold text-[#082B59] dark:text-white">
                      {item.assessmentName || "Assessment"}
                    </p>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5 capitalize">
                      <Clock className="w-3.5 h-3.5 text-[#08B7B0]" />
                      {item.status}
                      {item.updatedAt ? ` · ${new Date(item.updatedAt).toLocaleDateString()}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-extrabold text-[#082B59] dark:text-white tabular-nums">
                      {Math.round(Number(item.percentage || 0))}%
                    </p>
                    <Link
                      to={`/assessment/results/${item._id}`}
                      className="text-xs font-semibold text-[#08B7B0] hover:underline"
                    >
                      Details
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
