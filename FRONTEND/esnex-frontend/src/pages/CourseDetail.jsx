import { useEffect, useMemo, useState, useContext, useRef } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  PlayCircle,
  Lock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Award,
  Clock,
  Monitor,
  FileText,
  Sparkles,
  BookOpen,
  ClipboardCheck,
  User,
  Download,
  Printer,
  ExternalLink,
  Trash2,
  WifiOff,
  HardDrive,
  ShieldCheck,
} from "lucide-react";
import API from "../api/axios";
import { resolveApiBase } from "../api/apiBase";
import { AuthContext } from "../context/AuthContext";
import { isLoggedIn } from "../utils/auth";
import Footer from "../components/Footer";
import { getSubjectMeta, resolveMediaUrl, formatDalasi } from "../utils/subjectAssets";
import { formatTimeUntilExpiry } from "../utils/subscriptionHelper";
import {
  applyPageSeo,
  buildBreadcrumbJsonLd,
  clearDynamicJsonLd,
  setDynamicJsonLd,
} from "../components/SeoManager";
import { buildCourseSeoMeta } from "../utils/subjectSeo";
import OfflineWatermark from "../components/OfflineWatermark";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import {
  attachOfflinePlaybackToVideo,
  deleteOfflineLecture,
  formatBytes,
  formatRemainingDays,
  listOfflineLecturesForCourse,
  saveLectureOffline,
  syncAndRenewOfflineLicenses,
} from "../utils/offlineLectureStore";

const isYouTubeUrl = (url) => {
  if (!url) return false;
  return /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/))([A-Za-z0-9_-]{11})/.test(url);
};

const getYouTubeEmbedUrl = (url) => {
  if (!isYouTubeUrl(url)) return "";
  const match = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/))([A-Za-z0-9_-]{11})/
  );
  const videoId = match?.[1];
  if (!videoId) return "";
  const params = new URLSearchParams({
    rel: "0",
    modestbranding: "1",
    controls: "1",
    fs: "1",
    origin: typeof window !== "undefined" ? window.location.origin : "",
  });
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
};

const isVimeoUrl = (url) => {
  if (!url) return false;
  return /(?:vimeo\.com\/(?:channels\/[\w]+\/|groups\/[\w]+\/videos\/|video\/)?)(\d+)/.test(url);
};

const getStreamableVideoUrl = (url) => {
  if (!url) return "";
  if (isYouTubeUrl(url) || isVimeoUrl(url)) return "";
  return url;
};

const sanitizeNoteHref = (rawUrl) => {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";
  if (/^\/uploads\//i.test(trimmed)) return resolveMediaUrl(trimmed, "");
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return "";
};

const parseLectureNoteLink = (rawUrl, title = "") => {
  const cleanUrl = sanitizeNoteHref(rawUrl);
  if (!cleanUrl) return null;

  const docMatch = cleanUrl.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/i);
  if (docMatch) {
    const id = docMatch[1];
    return {
      title: title || "Google Docs Lecture Notes",
      badge: "Google Doc",
      kind: "google-doc",
      openUrl: cleanUrl,
      embedUrl: `https://docs.google.com/document/d/${id}/preview`,
      downloadUrl: `https://docs.google.com/document/d/${id}/export?format=pdf`,
    };
  }

  const slidesMatch = cleanUrl.match(/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/i);
  if (slidesMatch) {
    const id = slidesMatch[1];
    return {
      title: title || "Google Slides Lecture Notes",
      badge: "Google Slides",
      kind: "google-slides",
      openUrl: cleanUrl,
      embedUrl: `https://docs.google.com/presentation/d/${id}/preview`,
      downloadUrl: `https://docs.google.com/presentation/d/${id}/export/pdf`,
    };
  }

  const driveMatch =
    cleanUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    cleanUrl.match(/drive\.google\.com\/open\?[^#]*id=([a-zA-Z0-9_-]+)/i);
  if (driveMatch) {
    const id = driveMatch[1];
    return {
      title: title || "Google Drive Lecture Notes",
      badge: "Google Drive",
      kind: "google-drive",
      openUrl: cleanUrl,
      embedUrl: `https://drive.google.com/file/d/${id}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${id}`,
    };
  }

  if (/\.pdf(?:$|[?#])/i.test(cleanUrl)) {
    return {
      title: title || "PDF Lecture Notes",
      badge: "PDF",
      kind: "pdf",
      openUrl: cleanUrl,
      embedUrl: cleanUrl,
      downloadUrl: cleanUrl,
    };
  }

  return {
    title: title || "Lecture Notes Link",
    badge: "External Link",
    kind: "link",
    openUrl: cleanUrl,
    embedUrl: null,
    downloadUrl: cleanUrl,
  };
};

const downloadNotesAsTextFile = ({ courseTitle, moduleLabel, lessonTitle, notesText, links = [] }) => {
  const parts = [
    courseTitle ? `Course: ${courseTitle}` : "",
    moduleLabel ? `Module: ${moduleLabel}` : "",
    lessonTitle ? `Lesson: ${lessonTitle}` : "",
    "",
    notesText ? notesText.trim() : "",
  ];
  if (links.length > 0) {
    parts.push("", "Reference Links:");
    links.forEach((l, idx) => {
      parts.push(`${idx + 1}. ${l.title}: ${l.openUrl}`);
    });
  }
  const content = parts.filter((line, idx) => line !== "" || idx > 2).join("\n");
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = String(lessonTitle || "lecture-notes")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  a.href = blobUrl;
  a.download = `${safeName || "lecture-notes"}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(blobUrl);
};

export default function CourseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [progressData, setProgressData] = useState({
    enrolled: false,
    progress: { completedLessons: [] },
  });
  const [selectedSection, setSelectedSection] = useState(0);
  const [selectedLesson, setSelectedLesson] = useState(0);
  const [expandedSections, setExpandedSections] = useState({ 0: true });
  const [activeLessonTab, setActiveLessonTab] = useState("overview");
  const [offlineMap, setOfflineMap] = useState({});
  const [savingLessonId, setSavingLessonId] = useState("");
  const [saveProgress, setSaveProgress] = useState({ percent: 0, label: "" });
  const [offlinePlaybackError, setOfflinePlaybackError] = useState("");
  const [isPlayingOffline, setIsPlayingOffline] = useState(false);

  const isOnline = useOnlineStatus();
  const videoRef = useRef(null);
  const offlineCleanupRef = useRef(null);

  const courseSections = useMemo(() => {
    if (course?.sections?.length > 0) return course.sections;
    if (course?.videos?.length > 0) return [{ title: "Course Lessons", lessons: course.videos }];
    return [];
  }, [course]);

  const selectedVideo = useMemo(() => {
    const section = courseSections[selectedSection];
    if (!section) return null;
    const lessons = section.lessons ?? section.videos ?? [];
    return lessons[selectedLesson] || null;
  }, [courseSections, selectedSection, selectedLesson]);

  const completedMap = useMemo(() => {
    const map = {};
    progressData.progress?.completedLessons?.forEach((item) => {
      map[`${item.sectionIndex}:${item.lessonIndex}`] = true;
    });
    return map;
  }, [progressData.progress]);

  const currentLessonKey = `${selectedSection}:${selectedLesson}`;
  const isCurrentLessonCompleted = Boolean(completedMap[currentLessonKey]);

  const fetchCourse = async (enrolled = false) => {
    try {
      const stored = JSON.parse(localStorage.getItem("user") || "{}");
      const userRole = user?.roleString || user?.role || stored?.roleString || stored?.role;
      const isStaff = ["admin", "super-admin", "lecturer"].includes(userRole);
      const endpoint = enrolled || isStaff ? `/courses/${id}/content` : `/courses/${id}`;
      const res = await API.get(endpoint);
      setCourse(res.data.course || res.data);
    } catch (err) {
      console.error("Course fetch error", err);
      const stored = JSON.parse(localStorage.getItem("user") || "{}");
      const userRole = user?.roleString || user?.role || stored?.roleString || stored?.role;
      const isStaff = ["admin", "super-admin", "lecturer"].includes(userRole);
      if (enrolled || isStaff) {
        try {
          const publicRes = await API.get(`/courses/${id}`);
          setCourse(publicRes.data);
          return;
        } catch {
          // Fall through to offline fallback below
        }
      }

      // Offline fallback: reconstruct playable shell from locally saved encrypted lectures.
      const savedList = await listOfflineLecturesForCourse(id);
      if (savedList.length > 0) {
        setCourse({
          _id: id,
          title: savedList[0].courseTitle || "Saved Offline Course",
          description: "Viewing saved offline lectures. Reconnect to load full course details and notes.",
          sections: [
            {
              title: "Saved Offline Lectures",
              lessons: savedList.map((pkg) => ({
                _id: pkg.lessonId,
                title: pkg.lessonTitle,
                duration: pkg.duration || "Saved",
                mediaType: "video",
                sourceType: "MP4",
                hostedVideo: true,
                offlineSupported: true,
              })),
            },
          ],
        });
        toast("Offline mode: showing your saved lectures.");
      } else {
        toast.error("Unable to load course details.");
      }
    }
  };

  const fetchProgress = async () => {
    if (!isLoggedIn()) return null;
    try {
      const res = await API.get(`/enrollments/progress/${id}`);
      setProgressData(res.data);
      return res.data;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    const load = async () => {
      setSelectedSection(0);
      setSelectedLesson(0);
      setExpandedSections({ 0: true });
      setLoading(true);
      let prog = null;
      if (isLoggedIn()) {
        prog = await fetchProgress();
      }
      await fetchCourse(prog?.enrolled);
      setLoading(false);
    };
    load();
  }, [id]);

  // Jump to first populated section if section 0 is empty
  useEffect(() => {
    if (course && courseSections.length > 0) {
      const section = courseSections[selectedSection];
      if (!section) return;
      const lessons = section.lessons ?? section.videos ?? [];
      const hasLessons = lessons.length > 0;
      const hasQuiz = section.quizzes?.some((q) => q.isActive);
      if (!lessons[selectedLesson] && !(!hasLessons && hasQuiz)) {
        const firstValidIdx = courseSections.findIndex(
          (s) =>
            s.lessons?.length > 0 || s.videos?.length > 0 || s.quizzes?.some((q) => q.isActive)
        );
        if (firstValidIdx !== -1 && firstValidIdx !== selectedSection) {
          setSelectedSection(firstValidIdx);
          setSelectedLesson(0);
          setExpandedSections((prev) => ({ ...prev, [firstValidIdx]: true }));
        }
      }
    }
  }, [course, courseSections, selectedSection, selectedLesson]);

  // Share context with AI study helper if present
  useEffect(() => {
    if (course) {
      window.dispatchEvent(
        new CustomEvent("update-ai-assistant-context", {
          detail: { courseId: id, sectionIndex: selectedSection, lessonIndex: selectedLesson },
        })
      );
    }
  }, [id, selectedSection, selectedLesson, course]);

  // Keep course detail SEO metadata and Course/BreadcrumbList JSON-LD aligned with the loaded course.
  useEffect(() => {
    if (!course) return;
    const courseId = String(course._id || id);
    const { title, description, subjectLabel } = buildCourseSeoMeta(course);
    const ogImg =
      typeof course.thumbnail === "string" && /^https:\/\//i.test(course.thumbnail)
        ? course.thumbnail
        : undefined;
    const canonicalPath = `/courses/${courseId}`;
    const courseUrl = `https://esnexlearning.netlify.app${canonicalPath}`;
    const isFreeCourseMeta = Boolean(course.isFree) || !course.price || Number(course.price) === 0;
    const priceValue = isFreeCourseMeta ? "0" : String(Number(course.price));

    applyPageSeo({
      title,
      description,
      canonicalPath,
      noindex: false,
      ...(ogImg ? { ogImage: ogImg } : {}),
    });

    setDynamicJsonLd(
      "breadcrumb",
      buildBreadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Courses", path: "/courses" },
        { name: course.title || subjectLabel || "Course", path: canonicalPath },
      ])
    );

    setDynamicJsonLd("course", {
      "@context": "https://schema.org",
      "@type": "Course",
      name: course.title || subjectLabel || "ESNEX Learning Course",
      description,
      url: courseUrl,
      provider: {
        "@type": "EducationalOrganization",
        name: "ESNEX Learning",
        url: "https://esnexlearning.netlify.app/",
        parentOrganization: {
          "@type": "Organization",
          name: "ESNEX Technologies",
        },
      },
      ...(ogImg ? { image: ogImg } : {}),
      inLanguage: "en",
      offers: {
        "@type": "Offer",
        category: isFreeCourseMeta ? "Free" : "Paid",
        price: priceValue,
        priceCurrency: "GMD",
        url: courseUrl,
        availability: "https://schema.org/InStock",
      },
    });

    return () => {
      clearDynamicJsonLd("course");
    };
  }, [course, id]);

  const isExpired =
    progressData.accessStatus === "expired" ||
    (progressData.validUntil && new Date(progressData.validUntil) < new Date());
  const hasFullAccess = progressData.enrolled && progressData.accessType === "full" && !isExpired;
  const isCourseFree = course?.isFree || !course?.price || Number(course.price) === 0;

  const stored = JSON.parse(localStorage.getItem("user") || "{}");
  const userRole = user?.roleString || user?.role || stored?.roleString || stored?.role;
  const isStaff = ["admin", "super-admin", "lecturer"].includes(userRole);

  const currentVideo = selectedVideo;
  const currentLessonId = String(
    currentVideo?._id || currentVideo?.id || `${selectedSection}:${selectedLesson}`
  );
  const currentOfflinePkg = offlineMap[currentLessonId] || null;
  const savedOfflineList = useMemo(() => Object.values(offlineMap), [offlineMap]);

  // Strict freePreview gating (matches backend redactCourseForPublic — no automatic Section 0 bypass).
  const canWatchCurrent =
    hasFullAccess ||
    isCourseFree ||
    Boolean(currentVideo?.freePreview) ||
    Boolean(currentOfflinePkg) ||
    isStaff;

  const currentSection = courseSections[selectedSection];
  const sectionHasQuiz = currentSection?.quizzes?.some((q) => q.isActive);
  const sectionHasLessons =
    currentSection?.lessons?.length > 0 || currentSection?.videos?.length > 0;

  const youtubeUrl = getYouTubeEmbedUrl(currentVideo?.videoUrl || currentVideo?.url);
  const signedStreamPath = currentVideo?.playbackUrl || "";
  const apiBaseOrigin = resolveApiBase(
    String(import.meta.env.VITE_API_URL || "").trim(),
    import.meta.env.PROD
  ).replace(/\/api\/?$/, "");
  const resolvedSignedStreamUrl = signedStreamPath
    ? signedStreamPath.startsWith("http")
      ? signedStreamPath
      : `${apiBaseOrigin}${signedStreamPath}`
    : "";
  const nativeUrl =
    resolvedSignedStreamUrl || getStreamableVideoUrl(currentVideo?.videoUrl || currentVideo?.url);

  const isLessonOfflineEligible = Boolean(
    currentVideo?.offlineSupported &&
      !youtubeUrl &&
      (hasFullAccess || isCourseFree || isStaff)
  );
  const offlineWatermarkLabel = useMemo(() => {
    const rawId = String(user?._id || user?.id || stored?._id || stored?.id || "");
    const shortTag = rawId ? rawId.slice(-6).toUpperCase() : "STUDENT";
    const namePart = String(user?.name || stored?.name || "ESNEX Learner").split(" ")[0];
    return `${namePart} • ID-${shortTag}`;
  }, [user, stored]);

  const refreshOfflinePackages = async () => {
    const list = await listOfflineLecturesForCourse(id);
    const map = {};
    list.forEach((pkg) => {
      map[String(pkg.lessonId)] = pkg;
    });
    setOfflineMap(map);
  };

  useEffect(() => {
    refreshOfflinePackages();
    if (isOnline && isLoggedIn()) {
      syncAndRenewOfflineLicenses()
        .then((res) => {
          if (res.removed?.length > 0) {
            toast.error("Some offline lectures were removed because course access changed.");
          }
          refreshOfflinePackages();
        })
        .catch(() => {});
    }
  }, [id, isOnline]);

  // Attach encrypted offline playback when offline (or when no online stream URL is available).
  useEffect(() => {
    let active = true;
    const cleanupPrevious = () => {
      if (offlineCleanupRef.current) {
        offlineCleanupRef.current();
        offlineCleanupRef.current = null;
      }
      setIsPlayingOffline(false);
    };

    cleanupPrevious();
    setOfflinePlaybackError("");

    const shouldPlayOffline =
      Boolean(currentOfflinePkg) &&
      (!isOnline || !nativeUrl);

    if (!shouldPlayOffline || !videoRef.current) {
      return cleanupPrevious;
    }

    attachOfflinePlaybackToVideo({
      videoEl: videoRef.current,
      pkg: currentOfflinePkg,
    })
      .then((handle) => {
        if (!active) {
          handle?.cleanup?.();
          return;
        }
        offlineCleanupRef.current = handle.cleanup;
        setIsPlayingOffline(true);
      })
      .catch((err) => {
        if (!active) return;
        setOfflinePlaybackError(
          err?.message || "Unable to play this offline lecture. Reconnect to renew access."
        );
      });

    return () => {
      active = false;
      cleanupPrevious();
    };
  }, [currentOfflinePkg, isOnline, nativeUrl, currentLessonId]);

  const handleSaveOffline = async () => {
    if (!currentVideo || savingLessonId) return;
    if (!isOnline) {
      toast.error("Connect to the internet to save lectures offline.");
      return;
    }
    setSavingLessonId(currentLessonId);
    setSaveProgress({ percent: 1, label: "Starting..." });
    try {
      const pkg = await saveLectureOffline({
        courseId: id,
        courseTitle: course?.title || "",
        lesson: currentVideo,
        lessonId: currentLessonId,
        onProgress: (p) => setSaveProgress(p),
      });
      setOfflineMap((prev) => ({ ...prev, [currentLessonId]: pkg }));
      toast.success("Lecture saved securely for offline viewing (7-day license).");
    } catch (err) {
      toast.error(
        err?.response?.data?.message || err?.message || "Unable to save lecture offline."
      );
    } finally {
      setSavingLessonId("");
      setSaveProgress({ percent: 0, label: "" });
    }
  };

  const handleDeleteOffline = async (licenseId, lessonIdKey) => {
    try {
      await deleteOfflineLecture(licenseId, { notifyServer: true });
      setOfflineMap((prev) => {
        const next = { ...prev };
        delete next[String(lessonIdKey)];
        return next;
      });
      toast.success("Offline lecture deleted from this device.");
    } catch {
      toast.error("Unable to delete offline copy.");
    }
  };

  const currentNotesLinks = useMemo(() => {
    if (!currentVideo) return [];
    const list = [];
    if (currentVideo.lectureNotesUrl) {
      const parsed = parseLectureNoteLink(
        currentVideo.lectureNotesUrl,
        currentVideo.lectureNotesTitle || "Lecture Notes",
      );
      if (parsed) list.push(parsed);
    }
    if (Array.isArray(currentVideo.attachments)) {
      currentVideo.attachments.forEach((att, idx) => {
        const parsed = parseLectureNoteLink(
          att?.url || att?.fileUrl,
          att?.title || `Attachment ${idx + 1}`,
        );
        if (parsed && !list.some((item) => item.openUrl === parsed.openUrl)) {
          list.push(parsed);
        }
      });
    }
    return list;
  }, [currentVideo]);

  const primaryNoteLink = currentNotesLinks[0] || null;
  const currentNotesText = String(currentVideo?.notes || "").trim();
  const hasCurrentLectureNotes = Boolean(
    currentNotesText ||
      currentNotesLinks.length > 0 ||
      currentVideo?.hasLectureNotes ||
      currentVideo?.notesLocked,
  );

  // When switching onto a reading-only lesson, open Lecture Notes tab automatically
  useEffect(() => {
    if (currentVideo?.mediaType === "notes") {
      setActiveLessonTab("notes");
    } else if (currentVideo) {
      setActiveLessonTab("overview");
    }
  }, [selectedSection, selectedLesson, currentVideo?.mediaType]);

  const handlePrintLectureNotes = () => {
    setActiveLessonTab("notes");
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const markLessonCompleted = async (completed = true) => {
    if (!isLoggedIn()) {
      navigate("/login");
      return;
    }
    try {
      const res = await API.put(`/enrollments/progress/${id}`, {
        sectionIndex: selectedSection,
        lessonIndex: selectedLesson,
        completed,
      });
      setProgressData(res.data);
      if (completed) toast.success("Lesson marked as completed.");
    } catch {
      toast.error("Failed to save progress.");
    }
  };

  const handleSelectLesson = (sIdx, lIdx) => {
    const targetLessons =
      courseSections[sIdx]?.lessons ?? courseSections[sIdx]?.videos ?? [];
    const targetLesson = targetLessons[lIdx];
    const isFree =
      sIdx === 0 || isCourseFree || Boolean(targetLesson?.freePreview);
    if (!hasFullAccess && !isFree && !isStaff) {
      toast.error("Enroll in this course to unlock full lessons.");
      return;
    }
    setSelectedSection(sIdx);
    setSelectedLesson(lIdx);
    setExpandedSections((prev) => ({ ...prev, [sIdx]: true }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToNextLesson = () => {
    const section = courseSections[selectedSection];
    const lessons = section?.lessons ?? section?.videos ?? [];
    if (selectedLesson + 1 < lessons.length) {
      handleSelectLesson(selectedSection, selectedLesson + 1);
      return;
    }
    let nextSectionIdx = selectedSection + 1;
    while (nextSectionIdx < courseSections.length) {
      const nextLessons =
        courseSections[nextSectionIdx].lessons ?? courseSections[nextSectionIdx].videos ?? [];
      if (nextLessons.length > 0) {
        handleSelectLesson(nextSectionIdx, 0);
        return;
      }
      if (courseSections[nextSectionIdx].quizzes?.some((q) => q.isActive)) {
        setSelectedSection(nextSectionIdx);
        setSelectedLesson(0);
        setExpandedSections((prev) => ({ ...prev, [nextSectionIdx]: true }));
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      nextSectionIdx++;
    }
    toast.success("You have reached the end of this course.");
  };

  const goToPreviousLesson = () => {
    if (selectedLesson > 0) {
      handleSelectLesson(selectedSection, selectedLesson - 1);
    } else if (selectedSection > 0) {
      let prevSectionIdx = selectedSection - 1;
      while (prevSectionIdx >= 0) {
        const prevLessons =
          courseSections[prevSectionIdx].lessons ?? courseSections[prevSectionIdx].videos ?? [];
        if (prevLessons.length > 0) {
          handleSelectLesson(prevSectionIdx, prevLessons.length - 1);
          return;
        }
        if (courseSections[prevSectionIdx].quizzes?.some((q) => q.isActive)) {
          setSelectedSection(prevSectionIdx);
          setSelectedLesson(0);
          return;
        }
        prevSectionIdx--;
      }
    }
  };

  const startSectionQuiz = async (targetSectionIdx = selectedSection) => {
    const section = courseSections[targetSectionIdx];
    const sectionQuiz = section?.quizzes?.find((sq) => sq.isActive);
    if (!sectionQuiz?.quizId) {
      toast.error("No active quiz available for this section.");
      return;
    }
    if (!progressData.enrolled && !isStaff) {
      toast.error("Please enroll in the course to take this section quiz.");
      return;
    }
    const lessons = section.lessons ?? section.videos ?? [];
    const sectionCompleted =
      lessons.length === 0 ||
      lessons.every((_, lIdx) => completedMap[`${targetSectionIdx}:${lIdx}`]);

    if (!sectionCompleted && !isStaff) {
      toast.error("Complete all lessons in this module to unlock the quiz.");
      return;
    }

    try {
      toast.loading("Preparing quiz...");
      const res = await API.post(`/quiz/course-section/start/${sectionQuiz.quizId}`);
      const { attemptId, questions, timeLimit } = res.data;
      sessionStorage.setItem(
        "currentAssessment",
        JSON.stringify({
          questions,
          timeLimit,
          title: `${section.title} Quiz`,
          course: { title: course.title, _id: course._id },
          section: { title: section.title, _id: section._id },
        })
      );
      toast.dismiss();
      navigate(`/assessment/${attemptId}`);
    } catch (err) {
      toast.dismiss();
      toast.error(err.response?.data?.message || "Unable to start section quiz.");
    }
  };

  const handleEnroll = async () => {
    if (!isLoggedIn()) {
      navigate("/login", { state: { from: `/course/${id}` } });
      return;
    }
    if (isCourseFree) {
      try {
        await API.post("/enrollments/enroll", {
          courseId: id,
          paymentStatus: "paid",
          paymentMethod: "Free",
          paymentAmount: 0,
          accessType: "full",
        });
        toast.success("Enrolled successfully!");
        const prog = await fetchProgress();
        await fetchCourse(prog?.enrolled);
      } catch {
        toast.error("Enrollment failed.");
      }
    } else {
      navigate(`/payment/${id}`, { state: { course, accessType: "full" } });
    }
  };

  const totalLessons = courseSections.reduce(
    (acc, s) => acc + (s.lessons?.length || s.videos?.length || 0),
    0
  );
  const completedCount = Object.keys(completedMap).length;
  const overallProgress = totalLessons ? Math.round((completedCount / totalLessons) * 100) : 0;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-[#082B59] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center gap-4">
        <h1 className="text-2xl font-bold text-[#082B59] dark:text-white">Course Not Found</h1>
        <Link to="/courses" className="btn-primary">
          Back to Courses
        </Link>
      </div>
    );
  }

  const subjectMeta = getSubjectMeta(`${course.category || ""} ${course.title || ""}`);
  const instructorName =
    typeof course.instructor === "string"
      ? course.instructor
      : course.instructor?.name || "ESNEX Instructor";
  const instructorInitials = instructorName
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const resources = [
    ...(Array.isArray(course.resources) ? course.resources : []),
    ...(Array.isArray(currentVideo?.resources) ? currentVideo.resources : []),
  ];

  const objectives =
    Array.isArray(course.learningObjectives) && course.learningObjectives.length > 0
      ? course.learningObjectives
      : Array.isArray(course.objectives) && course.objectives.length > 0
      ? course.objectives
      : [];

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-slate-950">
      {/* Top Breadcrumb Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm">
            <Link
              to="/courses"
              className="inline-flex items-center gap-1.5 font-semibold text-[#082B59] dark:text-[#08B7B0] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              All Courses
            </Link>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="text-slate-600 dark:text-slate-300 font-medium truncate max-w-[220px] sm:max-w-md">
              {course.title}
            </span>
          </div>

          <div className="flex items-center gap-4">
            {isLoggedIn() && totalLessons > 0 && (
              <div className="flex items-center gap-2.5">
                <div className="w-28 bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#08B7B0] transition-all"
                    style={{ width: `${overallProgress}%` }}
                  />
                </div>
                <span className="text-xs font-bold text-[#082B59] dark:text-white tabular-nums">
                  {overallProgress}%
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("toggle-ai-assistant"))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#08B7B0]/10 text-[#08B7B0] hover:bg-[#08B7B0]/20 text-xs font-semibold transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Study Help
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Course Layout matching Reference Mockup */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Left 8 Columns: Player / Reader Stage + Lesson Controls & Tabs + Syllabus + Resources */}
          <div className="lg:col-span-8 space-y-6">
            {/* Media Player or Reading-Only Lecture Notes Stage */}
            {canWatchCurrent && currentVideo?.mediaType === "notes" ? (
              <div className="rounded-2xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 print:hidden">
                <div className="bg-[#082B59] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5 text-[#F5B82E]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#08B7B0]">
                        Reading Lesson · Lecture Notes
                      </p>
                      <h2 className="text-lg sm:text-xl font-bold text-white truncate">
                        {currentVideo.lectureNotesTitle || currentVideo.title}
                      </h2>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {primaryNoteLink?.downloadUrl ? (
                      <a
                        href={primaryNoteLink.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-teal px-3.5 py-2 text-xs"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download PDF
                      </a>
                    ) : currentNotesText ? (
                      <button
                        type="button"
                        onClick={() =>
                          downloadNotesAsTextFile({
                            courseTitle: course.title,
                            moduleLabel: currentSection?.title || `Module ${selectedSection + 1}`,
                            lessonTitle: currentVideo.title,
                            notesText: currentNotesText,
                            links: currentNotesLinks,
                          })
                        }
                        className="btn-teal px-3.5 py-2 text-xs"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Notes
                      </button>
                    ) : null}
                    {primaryNoteLink?.openUrl && (
                      <a
                        href={primaryNoteLink.openUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open Document
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handlePrintLectureNotes}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print
                    </button>
                  </div>
                </div>

                {primaryNoteLink?.embedUrl ? (
                  <div>
                    <div className="px-4 py-2 bg-[#F4F7FB] dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span>Reading embedded {primaryNoteLink.badge}</span>
                      <a
                        href={primaryNoteLink.openUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#082B59] dark:text-[#08B7B0] hover:underline inline-flex items-center gap-1"
                      >
                        Open full screen <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <iframe
                      src={primaryNoteLink.embedUrl}
                      title={primaryNoteLink.title}
                      className="w-full h-[460px] sm:h-[540px] bg-white"
                      allowFullScreen
                    />
                  </div>
                ) : currentNotesText ? (
                  <div className="p-6 sm:p-8 max-h-[500px] overflow-y-auto custom-scrollbar">
                    <div className="whitespace-pre-wrap text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-7">
                      {currentNotesText}
                    </div>
                  </div>
                ) : primaryNoteLink ? (
                  <div className="p-8 text-center space-y-4">
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Open or download the linked document to read this lesson&apos;s lecture notes.
                    </p>
                    <a
                      href={primaryNoteLink.openUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary px-5 py-2.5 text-sm"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Open Lecture Notes
                    </a>
                  </div>
                ) : (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Lecture notes for this lesson have not been added yet.
                  </div>
                )}
              </div>
            ) : (
              <div className="aspect-video bg-[#061F42] rounded-2xl overflow-hidden shadow-lg relative border border-slate-200 dark:border-slate-800 print:hidden">
                {!canWatchCurrent ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#082B59]/95 p-6 text-center text-white">
                    <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center mb-4">
                      <Lock className="w-7 h-7 text-[#F5B82E]" />
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold mb-2 text-white">
                      Enroll to Unlock This Lesson
                    </h2>
                    <p className="text-sm text-slate-200 max-w-md mb-6">
                      Enroll in {course.title} for full access to all video modules, lecture notes, section quizzes, and your certificate. Lessons marked Free Preview remain open to sample.
                    </p>
                    <button type="button" onClick={handleEnroll} className="btn-teal px-6 py-3">
                      {isCourseFree
                        ? "Enroll Free"
                        : `Enroll Now — ${formatDalasi(course.price)}`}
                    </button>
                  </div>
                ) : !isOnline && !currentOfflinePkg ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#082B59] p-6 text-center text-white">
                    <WifiOff className="w-11 h-11 text-[#F5B82E] mb-3" />
                    <h2 className="text-xl font-bold mb-1.5 text-white">
                      You&apos;re Offline
                    </h2>
                    <p className="text-sm text-slate-200 max-w-md">
                      This lecture is not saved for offline viewing on this device. Connect to the internet to watch it online
                      {youtubeUrl ? " (YouTube lessons are online-only)." : " or save it for offline playback."}
                    </p>
                    {savedOfflineList.length > 0 && (
                      <p className="text-xs text-[#08B7B0] mt-3 font-semibold">
                        You have {savedOfflineList.length} saved lecture(s) available in Course Content below.
                      </p>
                    )}
                  </div>
                ) : offlinePlaybackError ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#082B59] p-6 text-center text-white">
                    <Lock className="w-10 h-10 text-[#F5B82E] mb-3" />
                    <h2 className="text-lg font-bold mb-1.5 text-white">
                      Offline Playback Locked
                    </h2>
                    <p className="text-sm text-slate-200 max-w-md">
                      {offlinePlaybackError}
                    </p>
                  </div>
                ) : currentOfflinePkg && (!isOnline || !nativeUrl) ? (
                  <div className="relative w-full h-full bg-black">
                    <video
                      ref={videoRef}
                      controls
                      controlsList="nodownload"
                      playsInline
                      className="w-full h-full"
                      onContextMenu={(e) => e.preventDefault()}
                      onEnded={() => markLessonCompleted(true)}
                    />
                    <OfflineWatermark label={offlineWatermarkLabel} />
                    {isPlayingOffline && (
                      <div className="pointer-events-none absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-md bg-[#082B59]/85 border border-[#08B7B0]/50 px-2 py-1 text-[10px] font-semibold text-white">
                        <ShieldCheck className="w-3 h-3 text-[#08B7B0]" />
                        Encrypted Offline · {formatRemainingDays(currentOfflinePkg.expiresAt, currentOfflinePkg.serverClockOffsetMs)}
                      </div>
                    )}
                  </div>
                ) : currentVideo?.mediaType === "image" ? (
                  <img
                    src={resolveMediaUrl(
                      currentVideo.imageUrl || currentVideo.videoUrl || currentVideo.url,
                      subjectMeta.image
                    )}
                    alt={currentVideo.title}
                    className="w-full h-full object-contain bg-slate-900"
                  />
                ) : youtubeUrl ? (
                  <iframe
                    src={youtubeUrl}
                    title={currentVideo?.title || course.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : nativeUrl ? (
                  <div className="relative w-full h-full bg-black">
                    <video
                      ref={videoRef}
                      src={nativeUrl}
                      controls
                      controlsList="nodownload"
                      playsInline
                      className="w-full h-full"
                      onContextMenu={(e) => e.preventDefault()}
                      onEnded={() => markLessonCompleted(true)}
                    />
                    <OfflineWatermark label={offlineWatermarkLabel} />
                  </div>
                ) : !sectionHasLessons && sectionHasQuiz ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#082B59] text-white p-6 text-center">
                    <ClipboardCheck className="w-12 h-12 text-[#08B7B0] mb-4" />
                    <h2 className="text-2xl font-bold mb-2">Section Quiz Ready</h2>
                    <p className="text-sm text-slate-200 max-w-md mb-5">
                      Test your understanding of {currentSection?.title || "this module"}.
                    </p>
                    <button
                      type="button"
                      onClick={() => startSectionQuiz(selectedSection)}
                      className="btn-teal px-6 py-3"
                    >
                      Start Section Quiz
                    </button>
                  </div>
                ) : (
                  <div className="relative w-full h-full">
                    <img
                      src={resolveMediaUrl(course.thumbnail || course.imageUrl, subjectMeta.image)}
                      alt={`${course.title} online course cover on ESNEX Learning`}
                      decoding="async"
                      className="w-full h-full object-cover opacity-80"
                    />
                    <div className="absolute inset-0 bg-[#082B59]/55 flex flex-col items-center justify-center text-white text-center p-6">
                      <BookOpen className="w-10 h-10 text-[#F5B82E] mb-3" />
                      <p className="text-base font-bold">
                        {currentVideo?.title || course.title}
                      </p>
                      <p className="text-xs text-slate-200 mt-1">
                        Select a lesson from Course Content below to start studying.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Active Lesson Controls, Title & Overview / Lecture Notes Tabs */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5 print:border-none print:shadow-none print:p-0">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 print:hidden">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#08B7B0]">
                    {course.category || "Subject"} · Module {selectedSection + 1}
                    {currentVideo ? ` · Lesson ${selectedLesson + 1}` : ""}
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-[#082B59] dark:text-white">
                    {currentVideo?.title || course.title}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={goToPreviousLesson}
                    disabled={selectedSection === 0 && selectedLesson === 0}
                    className="btn-outline px-3 py-2 text-xs disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </button>
                  {canWatchCurrent && currentVideo && (
                    <button
                      type="button"
                      onClick={() => markLessonCompleted(!isCurrentLessonCompleted)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold border transition-colors ${
                        isCurrentLessonCompleted
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-900/30 dark:border-emerald-800 dark:text-emerald-300"
                          : "border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {isCurrentLessonCompleted ? "Completed" : "Mark Complete"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        (currentVideo?.mediaType === "image" ||
                          currentVideo?.mediaType === "notes") &&
                        canWatchCurrent
                      ) {
                        markLessonCompleted(true);
                      }
                      goToNextLesson();
                    }}
                    className="btn-primary px-4 py-2 text-xs"
                  >
                    Next Lesson
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Offline Lecture Saving Controls */}
              {canWatchCurrent && currentVideo && currentVideo.mediaType !== "notes" && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FB] dark:bg-slate-800/50 px-4 py-3 print:hidden">
                  {savingLessonId === currentLessonId ? (
                    <div className="flex-1 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#082B59] dark:text-white">
                        <span>{saveProgress.label || "Saving offline..."}</span>
                        <span className="tabular-nums">{saveProgress.percent}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-[#08B7B0] transition-all duration-200"
                          style={{ width: `${saveProgress.percent}%` }}
                        />
                      </div>
                    </div>
                  ) : currentOfflinePkg ? (
                    <>
                      <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200">
                        <ShieldCheck className="w-4 h-4 text-[#08B7B0] shrink-0" />
                        <span>
                          <strong>Saved for Offline Viewing</strong> ·{" "}
                          {formatBytes(currentOfflinePkg.totalBytes)} ·{" "}
                          {formatRemainingDays(
                            currentOfflinePkg.expiresAt,
                            currentOfflinePkg.serverClockOffsetMs
                          )}{" "}
                          (renews automatically online)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteOffline(currentOfflinePkg.licenseId, currentLessonId)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/50 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Offline Copy
                      </button>
                    </>
                  ) : isLessonOfflineEligible ? (
                    <>
                      <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                        <HardDrive className="w-4 h-4 text-[#082B59] dark:text-[#08B7B0] shrink-0" />
                        <span>
                          Save encrypted segments to watch offline for up to 7 days on this device.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleSaveOffline}
                        disabled={!isOnline}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#082B59] hover:bg-[#0B3975] disabled:opacity-50 text-white px-3.5 py-2 text-xs font-semibold transition-colors shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Save for Offline Viewing
                      </button>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <WifiOff className="w-4 h-4 shrink-0" />
                      <span>
                        {youtubeUrl
                          ? "Online only — YouTube lectures cannot be saved for offline viewing."
                          : currentVideo?.offlineReason ||
                            "Online only — this lecture format does not support offline saving."}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Lesson Tabs: Overview vs Lecture Notes */}
              <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 print:hidden">
                <button
                  type="button"
                  onClick={() => setActiveLessonTab("overview")}
                  className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
                    activeLessonTab === "overview"
                      ? "border-[#082B59] dark:border-[#08B7B0] text-[#082B59] dark:text-white"
                      : "border-transparent text-slate-500 hover:text-[#082B59] dark:hover:text-slate-200"
                  }`}
                >
                  Overview
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLessonTab("notes")}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
                    activeLessonTab === "notes"
                      ? "border-[#08B7B0] text-[#082B59] dark:text-white"
                      : "border-transparent text-slate-500 hover:text-[#082B59] dark:hover:text-slate-200"
                  }`}
                >
                  <FileText className="w-4 h-4 text-[#08B7B0]" />
                  Lecture Notes
                  {hasCurrentLectureNotes && (
                    <span className="w-2 h-2 rounded-full bg-[#08B7B0]" aria-hidden="true" />
                  )}
                </button>
              </div>

              {activeLessonTab === "overview" ? (
                <div className="space-y-5 print:hidden">
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                    {currentVideo?.description ||
                      course.description ||
                      "Structured subject lessons and exam practice aligned with the ESNEX curriculum."}
                  </p>

                  {hasCurrentLectureNotes && (
                    <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <FileText className="w-5 h-5 text-[#08B7B0] shrink-0" />
                        <div>
                          <p className="text-sm font-bold text-[#082B59] dark:text-white">
                            Lecture notes available for this lesson
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {canWatchCurrent
                              ? "Read online, download PDF, or print study notes."
                              : "Enroll in this course to unlock full lecture notes."}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveLessonTab("notes")}
                        className="btn-teal px-4 py-2 text-xs"
                      >
                        {canWatchCurrent ? "Read Lecture Notes" : "View Access Options"}
                      </button>
                    </div>
                  )}

                  {objectives.length > 0 && (
                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                      <h2 className="text-sm font-bold text-[#082B59] dark:text-white mb-2.5">
                        What You Will Learn
                      </h2>
                      <ul className="grid sm:grid-cols-2 gap-2">
                        {objectives.map((obj, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300"
                          >
                            <CheckCircle2 className="w-4 h-4 text-[#08B7B0] shrink-0 mt-0.5" />
                            <span>{obj}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : !canWatchCurrent ? (
                <div className="p-6 sm:p-8 rounded-2xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-[#082B59]/10 dark:bg-white/10 mx-auto flex items-center justify-center">
                    <Lock className="w-6 h-6 text-[#082B59] dark:text-[#F5B82E]" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                      Enroll to Unlock Lecture Notes
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                      Module 1 previews are open. Enroll in {course.title} to read, download, and print lecture notes for all lessons.
                    </p>
                  </div>
                  <button type="button" onClick={handleEnroll} className="btn-teal px-6 py-2.5 text-sm">
                    {isCourseFree
                      ? "Enroll Free"
                      : `Enroll Now — ${formatDalasi(course.price)}`}
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Printable Header shown when printing */}
                  <div className="hidden print:block pb-4 border-b border-slate-300">
                    <p className="text-xs font-semibold text-slate-500">
                      ESNEX Learning · {course.title}
                    </p>
                    <h2 className="text-2xl font-bold text-[#082B59] mt-1">
                      {currentVideo?.title || "Lecture Notes"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Module {selectedSection + 1}: {currentSection?.title || ""}
                    </p>
                  </div>

                  {/* Reader Action Toolbar */}
                  {(currentNotesText || currentNotesLinks.length > 0) && (
                    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                      <div>
                        <h3 className="text-base font-bold text-[#082B59] dark:text-white">
                          {currentVideo?.lectureNotesTitle || "Lesson Lecture Notes"}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Read online, download a copy, or print for offline revision.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {primaryNoteLink?.downloadUrl ? (
                          <a
                            href={primaryNoteLink.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-teal px-3.5 py-2 text-xs"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download PDF / File
                          </a>
                        ) : currentNotesText ? (
                          <button
                            type="button"
                            onClick={() =>
                              downloadNotesAsTextFile({
                                courseTitle: course.title,
                                moduleLabel: currentSection?.title || `Module ${selectedSection + 1}`,
                                lessonTitle: currentVideo?.title || "Lecture Notes",
                                notesText: currentNotesText,
                                links: currentNotesLinks,
                              })
                            }
                            className="btn-teal px-3.5 py-2 text-xs"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download Notes
                          </button>
                        ) : null}

                        {primaryNoteLink?.openUrl && (
                          <a
                            href={primaryNoteLink.openUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-outline px-3.5 py-2 text-xs"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Open Original
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={handlePrintLectureNotes}
                          className="btn-outline px-3.5 py-2 text-xs"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Print Notes
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Embedded Google Docs / PDF Reader on Video/Image lessons (reading-only already embeds above) */}
                  {currentVideo?.mediaType !== "notes" && primaryNoteLink?.embedUrl && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden print:hidden">
                      <div className="px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-medium">
                          Document Preview ({primaryNoteLink.badge})
                        </span>
                        <a
                          href={primaryNoteLink.openUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#082B59] dark:text-[#08B7B0] hover:underline inline-flex items-center gap-1"
                        >
                          Open in New Tab <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <iframe
                        src={primaryNoteLink.embedUrl}
                        title={primaryNoteLink.title}
                        className="w-full h-[500px] bg-white"
                        allowFullScreen
                      />
                    </div>
                  )}

                  {/* Inline Written Study Notes */}
                  {currentNotesText && (
                    <div className="p-5 sm:p-6 rounded-xl bg-[#F8FAFC] dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 print:border-slate-300 print:bg-white">
                      <div className="whitespace-pre-wrap text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-7">
                        {currentNotesText}
                      </div>
                    </div>
                  )}

                  {/* External Google Docs / PDF Links & Attachments */}
                  {currentNotesLinks.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Lecture Note Documents &amp; Links
                      </h4>
                      <div className="space-y-2">
                        {currentNotesLinks.map((linkItem, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <FileText className="w-4 h-4 text-[#08B7B0] shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#082B59] dark:text-white truncate">
                                  {linkItem.title}
                                </p>
                                <p className="text-xs text-slate-500 truncate max-w-md">
                                  {linkItem.badge}
                                  <span className="hidden print:inline"> · {linkItem.openUrl}</span>
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 print:hidden">
                              <a
                                href={linkItem.openUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#082B59] dark:text-slate-200 hover:border-[#08B7B0]"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Open
                              </a>
                              {linkItem.downloadUrl && (
                                <a
                                  href={linkItem.downloadUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#08B7B0]/10 text-[#067D78] dark:text-[#08B7B0] text-xs font-semibold hover:bg-[#08B7B0] hover:text-white transition-colors"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Download
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {!currentNotesText && currentNotesLinks.length === 0 && (
                    <div className="p-8 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2 print:hidden">
                      <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                        No lecture notes or reading documents are attached to this lesson yet.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Course Content Accordion */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4 print:hidden">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-[#082B59] dark:text-white">
                  Course Content
                </h2>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {courseSections.length} Modules · {totalLessons} Lessons
                </span>
              </div>

              {courseSections.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  Lessons for this course are being published.
                </p>
              ) : (
                <div className="space-y-3">
                  {courseSections.map((section, sIdx) => {
                    const lessons = section.lessons ?? section.videos ?? [];
                    const isOpen = expandedSections[sIdx] !== false;
                    const isSectionFree = isCourseFree;
                    const sectionCompleted =
                      lessons.length > 0 &&
                      lessons.every((_, lIdx) => completedMap[`${sIdx}:${lIdx}`]);

                    return (
                      <div
                        key={sIdx}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSections((prev) => ({ ...prev, [sIdx]: !isOpen }))
                          }
                          className="w-full px-5 py-4 bg-[#F4F7FB] dark:bg-slate-800/60 flex items-center justify-between gap-4 text-left"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <PlayCircle className="w-5 h-5 text-[#082B59] dark:text-[#08B7B0] shrink-0" />
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#082B59] dark:text-white truncate">
                                Module {sIdx + 1}: {section.title || `Section ${sIdx + 1}`}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {lessons.length} {lessons.length === 1 ? "lesson" : "lessons"}
                                {isSectionFree ? " · Free Preview" : ""}
                                {sectionCompleted ? " · Completed" : ""}
                              </p>
                            </div>
                          </div>
                          <ChevronDown
                            className={`w-4 h-4 text-slate-500 transition-transform ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {isOpen && (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                            {lessons.map((lesson, lIdx) => {
                              const isActive = sIdx === selectedSection && lIdx === selectedLesson;
                              const isComp = Boolean(completedMap[`${sIdx}:${lIdx}`]);
                              const isLocked =
                                !hasFullAccess &&
                                !isSectionFree &&
                                !lesson.freePreview &&
                                !isStaff;
                              const isNotesLesson = lesson.mediaType === "notes";
                              const lessonHasNotes = Boolean(
                                lesson.hasLectureNotes ||
                                  lesson.notesLocked ||
                                  String(lesson.notes || "").trim() ||
                                  String(lesson.lectureNotesUrl || "").trim() ||
                                  (Array.isArray(lesson.attachments) && lesson.attachments.length > 0),
                              );

                              return (
                                <button
                                  key={lIdx}
                                  type="button"
                                  onClick={() => handleSelectLesson(sIdx, lIdx)}
                                  className={`w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left transition-colors ${
                                    isActive
                                      ? "bg-[#08B7B0]/10 text-[#082B59] dark:text-white"
                                      : isLocked
                                      ? "opacity-60 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                      : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                  }`}
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    {isLocked ? (
                                      <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                                    ) : isComp ? (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                    ) : isNotesLesson ? (
                                      <FileText
                                        className={`w-4 h-4 shrink-0 ${
                                          isActive ? "text-[#08B7B0]" : "text-[#082B59] dark:text-slate-400"
                                        }`}
                                      />
                                    ) : (
                                      <PlayCircle
                                        className={`w-4 h-4 shrink-0 ${
                                          isActive ? "text-[#08B7B0]" : "text-[#082B59] dark:text-slate-400"
                                        }`}
                                      />
                                    )}
                                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                                      {lesson.title || `Lesson ${lIdx + 1}`}
                                    </span>
                                  </div>
                                  <span className="inline-flex items-center gap-2 text-xs text-slate-500 tabular-nums shrink-0">
                                    {Boolean(
                                      offlineMap[String(lesson._id || lesson.id || `${sIdx}:${lIdx}`)]
                                    ) && (
                                      <span className="inline-flex items-center gap-1 rounded bg-[#08B7B0]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#067D78] dark:text-[#08B7B0]">
                                        <ShieldCheck className="w-3 h-3" />
                                        Offline
                                      </span>
                                    )}
                                    {!isNotesLesson && lessonHasNotes && (
                                      <span className="text-[11px] font-semibold text-[#067D78] dark:text-[#08B7B0]">
                                        Notes
                                      </span>
                                    )}
                                    <span>
                                      {lesson.duration && lesson.duration !== "00:00"
                                        ? lesson.duration
                                        : isNotesLesson
                                          ? "Notes"
                                          : "Video"}
                                    </span>
                                  </span>
                                </button>
                              );
                            })}

                            {section.quizzes?.some((sq) => sq.isActive) && (
                              <button
                                type="button"
                                onClick={() => startSectionQuiz(sIdx)}
                                className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left bg-[#F4F7FB]/70 dark:bg-slate-800/30 hover:bg-[#08B7B0]/10 transition-colors"
                              >
                                <div className="flex items-center gap-3">
                                  <ClipboardCheck className="w-4 h-4 text-[#08B7B0] shrink-0" />
                                  <span className="text-sm font-semibold text-[#082B59] dark:text-white">
                                    Module {sIdx + 1} Section Quiz
                                  </span>
                                </div>
                                <span className="text-xs font-semibold text-[#08B7B0]">
                                  Start Quiz
                                </span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Downloadable Resources (Only real attachments if any exist) */}
            {resources.length > 0 && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-3 print:hidden">
                <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
                  Downloadable Resources
                </h2>
                <div className="space-y-2">
                  {resources.map((resItem, idx) => (
                    <a
                      key={idx}
                      href={resolveMediaUrl(resItem.url || resItem.fileUrl, "#")}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#08B7B0] transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <FileText className="w-4 h-4 text-[#08B7B0]" />
                        <span className="text-sm font-medium text-[#082B59] dark:text-white">
                          {resItem.title || resItem.name || `Resource ${idx + 1}`}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[#08B7B0]">Download</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right 4 Columns: Sticky Navy Course Info Card + Instructor */}
          <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24 print:hidden">
            {/* Deep Navy Course Info Card (Matches Screen 3) */}
            <div className="rounded-2xl bg-[#082B59] text-white p-6 sm:p-7 shadow-lg space-y-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#F5B82E]">
                  Course Info
                </p>
                <div className="text-3xl font-extrabold mt-2 tabular-nums">
                  {isCourseFree ? "Free" : formatDalasi(course.price)}
                </div>
                {progressData.enrolled && (() => {
                  const courseExpiry = formatTimeUntilExpiry(
                    progressData.accessExpiresAt || progressData.validUntil,
                    { includeMonths: true },
                  );
                  return (
                    <div className="mt-1 space-y-0.5">
                      <p className="text-xs text-[#08B7B0] font-semibold">
                        {hasFullAccess
                          ? "Full access active"
                          : isExpired
                          ? "Access expired"
                          : "Enrolled"}
                      </p>
                      <p
                        className={`text-xs font-medium flex items-center gap-1.5 tabular-nums ${
                          courseExpiry.isExpired
                            ? "text-rose-300"
                            : courseExpiry.isExpiringSoon
                            ? "text-[#F5B82E]"
                            : "text-slate-200"
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{courseExpiry.label}</span>
                      </p>
                    </div>
                  );
                })()}
              </div>

              {hasFullAccess ? (
                <button
                  type="button"
                  onClick={() => handleSelectLesson(selectedSection, selectedLesson)}
                  className="btn-teal w-full py-3.5 text-sm"
                >
                  Continue Learning
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleEnroll}
                  className="btn-teal w-full py-3.5 text-sm"
                >
                  {isCourseFree ? "Enroll for Free" : "Enroll Now"}
                </button>
              )}

              <ul className="space-y-3 pt-4 border-t border-white/15 text-sm text-slate-200">
                <li className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-[#08B7B0] shrink-0" />
                  <span>
                    {course.durationMonths
                      ? `${course.durationMonths}-month access`
                      : course.duration || "Full curriculum access"}
                  </span>
                </li>
                <li className="flex items-center gap-3">
                  <Award className="w-4 h-4 text-[#08B7B0] shrink-0" />
                  <span>Certificate Included</span>
                </li>
                <li className="flex items-center gap-3">
                  <Monitor className="w-4 h-4 text-[#08B7B0] shrink-0" />
                  <span>Access on All Devices</span>
                </li>
                <li className="flex items-center gap-3">
                  <BookOpen className="w-4 h-4 text-[#08B7B0] shrink-0" />
                  <span className="tabular-nums">
                    {courseSections.length} Modules · {totalLessons} Lessons
                  </span>
                </li>
              </ul>
            </div>

            {/* Instructor Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                Instructor
              </h2>
              <div className="flex items-center gap-3.5">
                {course.instructor?.avatar ? (
                  <img
                    src={resolveMediaUrl(course.instructor.avatar, subjectMeta.image)}
                    alt={`${instructorName}, instructor for ${course.title}`}
                    loading="lazy"
                    decoding="async"
                    className="w-12 h-12 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#082B59] text-white flex items-center justify-center font-bold text-sm shrink-0">
                    {instructorInitials || <User className="w-5 h-5" />}
                  </div>
                )}
                <div>
                  <p className="text-base font-bold text-[#082B59] dark:text-white">
                    {instructorName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {course.category ? `${course.category} Educator` : "ESNEX Subject Specialist"}
                  </p>
                </div>
              </div>
              {course.instructor?.bio && (
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {course.instructor.bio}
                </p>
              )}
            </div>
          </aside>
        </div>
      </div>

      <div className="print:hidden">
        <Footer />
      </div>
    </div>
  );
}
