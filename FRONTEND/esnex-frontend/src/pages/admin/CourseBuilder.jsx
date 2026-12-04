import { useState, useEffect } from "react";
import API from "../../api/axios";
import QuizCreator from "./QuizCreator";
import ImageInput from "../../components/ImageInput";

const SUBJECTS = [
  "English", "Mathematics", "Physics", "Chemistry", "Biology", "Science",
  "History", "Government", "Civic", "Gambian History", "Gambian Government",
  "Gambian Civic", "Gambian Agriculture", "Economics", "Financial Accounting",
  "Cost Accounting", "Business Management", "Other"
];

const LEVELS = ["Beginner", "Intermediate", "Advanced", "All Levels"];
const STATUSES = ["draft", "published", "archived"];
const VIDEO_TYPES = ["YouTube", "Vimeo", "Cloudinary", "MP4", "External", "None"];

const STEPS = [
  { id: "basic", label: "Basic Info", icon: "📝" },
  { id: "pricing", label: "Pricing", icon: "💰" },
  { id: "media", label: "Media", icon: "🖼️" },
  { id: "instructor", label: "Instructor", icon: "👨‍🏫" },
  { id: "curriculum", label: "Curriculum", icon: "📚" },
  { id: "requirements", label: "Requirements", icon: "📋" },
  { id: "certificate", label: "Certificate", icon: "🏅" },
  { id: "publish", label: "Publish", icon: "🚀" },
];

export default function CourseBuilder({ course, onSave, onCancel }) {
  const [activeStep, setActiveStep] = useState("basic");

  const normalizeInitialData = (input) => {
    const data = {
      title: "",
      shortTitle: "",
      description: "",
      fullDescription: "",
      subject: "Mathematics",
      category: "Academic",
      level: "Beginner",
      academicClass: "",
      language: "English",
      status: "draft",
      price: 0,
      discountPrice: 0,
      isFree: false,
      enrollmentFee: 0,
      currency: "D",
      thumbnail: "",
      banner: "",
      instructor: { name: "", avatar: "", bio: "", userId: "" },
      sections: [],
      prerequisites: [],
      learningObjectives: [],
      targetStudents: [],
      requirements: [],
      certificateEnabled: false,
      certificateConfig: {
        title: "",
        description: "",
        minCompletion: 80,
        minScore: 50,
        template: "standard",
      },
      ...input,
    };

    // Legacy migration: Move top-level videos to a default section if sections are empty
    if ((!data.sections || data.sections.length === 0) && data.videos?.length > 0) {
      data.sections = [{
        _id: `migrated-${Date.now()}`,
        title: "Legacy Content",
        description: "Content migrated from previous version",
        lessons: data.videos,
        order: 1,
        quizzes: [],
        objectives: []
      }];
    }

    return data;
  };

  const [formData, setFormData] = useState(() => normalizeInitialData(course));

  const [lecturers, setLecturers] = useState([]);
  const [loadingLecturers, setLoadingLecturers] = useState(false);
  const [validationErrors, setValidationErrors] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [activeQuizEditor, setActiveQuizEditor] = useState(null); // { sectionIndex, quizIndex, quizData }

  // Files to upload
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [bannerFile, setBannerFile] = useState(null);
  const [lessonFiles, setLessonFiles] = useState({}); // { "S-L-image": File, "S-L-video": File }

  useEffect(() => {
    setFormData(normalizeInitialData(course));
  }, [course]);

  useEffect(() => {
    const fetchLecturers = async () => {
      setLoadingLecturers(true);
      try {
        const res = await API.get("/lecturers");
        setLecturers(res.data.lecturers || []);
      } catch (err) {
        console.error("Error fetching lecturers:", err);
      } finally {
        setLoadingLecturers(false);
      }
    };
    fetchLecturers();
  }, []);

  const updateField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const updateNestedField = (parent, field, value) => {
    setFormData((prev) => ({
      ...prev,
      [parent]: { ...prev[parent], [field]: value },
    }));
  };

  const handleArrayUpdate = (field, index, value) => {
    const newArr = [...formData[field]];
    newArr[index] = value;
    updateField(field, newArr);
  };

  const addArrayItem = (field) => {
    updateField(field, [...formData[field], ""]);
  };

  const removeArrayItem = (field, index) => {
    updateField(field, formData[field].filter((_, i) => i !== index));
  };

  // Curriculum Helpers
  const addSection = () => {
    const newSection = {
      _id: `temp-section-${Date.now()}`,
      title: "New Section",
      description: "",
      order: formData.sections.length + 1,
      lessons: [],
      quizzes: [],
      objectives: [],
    };
    updateField("sections", [...formData.sections, newSection]);
  };

  const updateSection = (sectionIndex, field, value) => {
    const sections = [...formData.sections];
    sections[sectionIndex] = { ...sections[sectionIndex], [field]: value };
    updateField("sections", sections);
  };

  const removeSection = (sectionIndex) => {
    updateField("sections", formData.sections.filter((_, i) => i !== sectionIndex));
  };

  const addLesson = (sectionIndex) => {
    const sections = [...formData.sections];
    const lessons = [...(sections[sectionIndex].lessons || [])];
    lessons.push({
      _id: `temp-lesson-${Date.now()}`,
      title: "New Slide",
      videoUrl: "",
      imageUrl: "",
      mediaType: "video",
      sourceType: "YouTube",
      duration: "00:00",
      freePreview: false,
      isPublished: true,
      order: lessons.length + 1,
    });
    sections[sectionIndex].lessons = lessons;
    updateField("sections", sections);
  };

  const updateLesson = (sectionIndex, lessonIndex, field, value) => {
    const sections = [...formData.sections];
    const lessons = [...sections[sectionIndex].lessons];
    lessons[lessonIndex] = { ...lessons[lessonIndex], [field]: value };
    sections[sectionIndex].lessons = lessons;
    updateField("sections", sections);
  };

  const removeLesson = (sectionIndex, lessonIndex) => {
    const sections = [...formData.sections];
    sections[sectionIndex].lessons = sections[sectionIndex].lessons.filter((_, i) => i !== lessonIndex);
    updateField("sections", sections);
  };

  const moveLesson = (sectionIndex, lessonIndex, direction) => {
    const sections = [...formData.sections];
    const lessons = [...(sections[sectionIndex].lessons || [])];
    const targetIndex = direction === "up" ? lessonIndex - 1 : lessonIndex + 1;

    if (targetIndex >= 0 && targetIndex < lessons.length) {
      const temp = lessons[lessonIndex];
      lessons[lessonIndex] = lessons[targetIndex];
      lessons[targetIndex] = temp;

      // Update order field
      lessons.forEach((l, idx) => {
        l.order = idx + 1;
      });

      sections[sectionIndex].lessons = lessons;
      updateField("sections", sections);
    }
  };

  const moveSection = (sectionIndex, direction) => {
    const sections = [...formData.sections];
    const targetIndex = direction === "up" ? sectionIndex - 1 : sectionIndex + 1;

    if (targetIndex >= 0 && targetIndex < sections.length) {
      const temp = sections[sectionIndex];
      sections[sectionIndex] = sections[targetIndex];
      sections[targetIndex] = temp;

      // Update order field
      sections.forEach((s, idx) => {
        s.order = idx + 1;
      });

      updateField("sections", sections);
    }
  };

  const handleQuizSave = (quizData) => {
    const { sectionIndex, quizIndex } = activeQuizEditor;
    const sections = [...formData.sections];
    const quizzes = [...(sections[sectionIndex].quizzes || [])];

    if (quizIndex !== undefined) {
      quizzes[quizIndex] = quizData;
    } else {
      quizzes.push(quizData);
    }

    sections[sectionIndex].quizzes = quizzes;
    updateField("sections", sections);
    setActiveQuizEditor(null);
  };

  const removeQuiz = (sectionIndex, quizIndex) => {
    const sections = [...formData.sections];
    sections[sectionIndex].quizzes = sections[sectionIndex].quizzes.filter((_, i) => i !== quizIndex);
    updateField("sections", sections);
  };

  const validate = () => {
    const errors = [];
    if (!formData.title) errors.push("Course title is required");
    if (!formData.description) errors.push("Description is required");
    if (!formData.subject) errors.push("Subject is required");
    if (!formData.instructor?.name) errors.push("Instructor is required");
    if (formData.sections.length === 0) errors.push("At least one section is required");
    
    formData.sections.forEach((sec, sIdx) => {
      if (!sec.title) errors.push(`Section ${sIdx + 1} title is required`);
      if (sec.lessons.length === 0 && (!sec.quizzes || sec.quizzes.length === 0)) {
        errors.push(`Section ${sIdx + 1} must have at least one lesson or quiz`);
      }
      sec.lessons.forEach((les, lIdx) => {
        if (!les.title) errors.push(`Lesson ${lIdx + 1} in section ${sIdx + 1} title is required`);
      });
    });

    setValidationErrors(errors);
    return errors.length === 0;
  };

  const handleSave = async (statusOverride) => {
    const finalData = { ...formData };
    if (statusOverride) finalData.status = statusOverride;

    if (finalData.status === "published" && !validate()) {
      setActiveStep("publish");
      return;
    }

    setIsSaving(true);
    try {
      const payload = new FormData();
      payload.append("courseData", JSON.stringify(finalData));
      if (thumbnailFile) payload.append("thumbnail", thumbnailFile);
      if (bannerFile) payload.append("banner", bannerFile);

      // Add lesson files
      Object.keys(lessonFiles).forEach(key => {
        const [sIdx, lIdx, type] = key.split("-");
        const fieldName = type === "image" ? `lessonImage-${sIdx}-${lIdx}` : `lessonVideo-${sIdx}-${lIdx}`;
        payload.append(fieldName, lessonFiles[key]);
      });

      await onSave(finalData, payload);
    } catch (err) {
      console.error("Save error:", err);
      alert("Failed to save course. Check console for details.");
    } finally {
      setIsSaving(false);
    }
  };

  const renderStepContent = () => {
    switch (activeStep) {
      case "basic":
        return (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="grid md:grid-cols-2 gap-8">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Full Course Title</label>
                <input value={formData.title} onChange={(e) => updateField("title", e.target.value)} placeholder="e.g. Advanced Mathematics for SSS 3" className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Short Title / Slug</label>
                <input value={formData.shortTitle} onChange={(e) => updateField("shortTitle", e.target.value)} placeholder="e.g. Adv Math SSS3" className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Academic Subject</label>
                <select value={formData.subject} onChange={(e) => updateField("subject", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest">
                  {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Category</label>
                <input value={formData.category} onChange={(e) => updateField("category", e.target.value)} placeholder="e.g. Academic, IT, Professional" className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Difficulty Level</label>
                <select value={formData.level} onChange={(e) => updateField("level", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest">
                  {LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Academic Class / Grade</label>
                <input value={formData.academicClass} onChange={(e) => updateField("academicClass", e.target.value)} placeholder="e.g. SSS 3" className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Short Description (Brief)</label>
              <textarea value={formData.description} onChange={(e) => updateField("description", e.target.value)} rows={3} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-bold text-xs" />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Full Course Description (Detailed)</label>
              <textarea value={formData.fullDescription} onChange={(e) => updateField("fullDescription", e.target.value)} rows={6} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-bold text-xs leading-relaxed" />
            </div>
          </div>
        );
      case "pricing":
        return (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="grid md:grid-cols-2 gap-8">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Standard Price (D)</label>
                <input type="number" value={formData.price} onChange={(e) => updateField("price", Number(e.target.value))} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs tracking-widest" />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Discount Price (D)</label>
                <input type="number" value={formData.discountPrice} onChange={(e) => updateField("discountPrice", Number(e.target.value))} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs tracking-widest" />
              </div>
            </div>
            <div className="flex items-center gap-4 p-6 bg-foundation/30 border border-border rounded-2xl">
              <input type="checkbox" id="isFree" checked={formData.isFree} onChange={(e) => updateField("isFree", e.target.checked)} className="w-6 h-6 rounded-lg border-border bg-foundation text-primary" />
              <div>
                <label htmlFor="isFree" className="text-xs font-black uppercase tracking-widest text-text-primary">Mark as Free Course</label>
                <p className="text-[10px] text-text-muted uppercase italic">Students can enroll without payment</p>
              </div>
            </div>
            <div className="p-8 bg-primary/5 border border-primary/20 rounded-3xl">
              <h4 className="text-[10px] font-black uppercase tracking-widest text-primary mb-4">Pricing Preview</h4>
              <div className="flex items-baseline gap-4">
                {formData.isFree ? (
                  <span className="text-2xl font-black italic uppercase text-success">Free</span>
                ) : (
                  <>
                    <span className="text-2xl font-black italic text-text-primary">D{formData.discountPrice || formData.price}</span>
                    {formData.discountPrice > 0 && formData.discountPrice < formData.price && (
                      <span className="text-sm font-bold text-text-muted line-through">D{formData.price}</span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        );
      case "media":
        return (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="grid md:grid-cols-2 gap-12">
              <ImageInput
                label="Course Thumbnail (Square/Card)"
                value={formData.thumbnail}
                onChange={(val) => updateField("thumbnail", val)}
                onFileChange={(file) => setThumbnailFile(file)}
                placeholder="Thumbnail URL (Cloudinary, etc.)"
              />
              <ImageInput
                label="Course Banner (Widescreen)"
                value={formData.banner}
                onChange={(val) => updateField("banner", val)}
                onFileChange={(file) => setBannerFile(file)}
                placeholder="Banner URL (Cloudinary, etc.)"
              />
            </div>
          </div>
        );
      case "instructor":
        return (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="grid md:grid-cols-2 gap-8">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Select Existing Lecturer</label>
                <select 
                  value={formData.instructor?.userId || ""} 
                  onChange={(e) => {
                    const lecturer = lecturers.find(l => l._id === e.target.value);
                    if (lecturer) {
                      updateField("instructor", {
                        name: lecturer.name,
                        avatar: lecturer.photoUrl || lecturer.profileImage || "",
                        bio: lecturer.bio || "",
                        userId: lecturer._id
                      });
                    }
                  }}
                  className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest"
                >
                  <option value="">Select an instructor...</option>
                  {lecturers.map(l => <option key={l._id} value={l._id}>{l.name} - {l.specialization}</option>)}
                </select>
              </div>
            </div>
            {formData.instructor?.name && (
              <div className="p-8 bg-foundation border border-border rounded-3xl flex items-center gap-8">
                <div className="w-24 h-24 rounded-2xl border-4 border-surface overflow-hidden shadow-xl">
                  <img src={formData.instructor.avatar || "https://ui-avatars.com/api/?name=" + formData.instructor.name} className="w-full h-full object-cover" alt="" />
                </div>
                <div className="flex-1">
                  <h4 className="text-lg font-black italic uppercase text-text-primary tracking-tightest">{formData.instructor.name}</h4>
                  <p className="text-xs text-text-muted mt-2 leading-relaxed italic">{formData.instructor.bio || "No bio available for this instructor."}</p>
                </div>
              </div>
            )}
            <div className="p-6 bg-warning/5 border border-warning/20 rounded-2xl">
               <p className="text-[10px] font-black uppercase tracking-widest text-warning italic flex items-center gap-2">
                  <span>ℹ️</span>
                  Lecturers must be registered in the Faculty section before they can be assigned here.
               </p>
            </div>
          </div>
        );
      case "curriculum":
        return (
          <div className="space-y-12 animate-in fade-in slide-in-from-right-4 duration-300 pb-12">
            <div className="flex items-center justify-between border-b border-border pb-6">
              <h3 className="text-sm font-black italic uppercase text-text-primary tracking-widest">Structural Assembly</h3>
              <button onClick={addSection} className="text-[10px] font-black uppercase tracking-widest px-6 py-2 bg-primary/10 text-primary border border-primary/20 rounded-xl hover:bg-primary hover:text-white transition-all">+ New Section</button>
            </div>

            <div className="space-y-12">
              {formData.sections.map((section, sIdx) => (
                <div key={section._id || sIdx} className="p-10 bg-foundation border border-border rounded-[40px] space-y-10 group/section">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4 flex-1">
                      <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center font-black text-sm italic shadow-lg shadow-primary/20">{sIdx + 1}</div>
                      <input value={section.title} onChange={(e) => updateSection(sIdx, "title", e.target.value)} placeholder="Section Title" className="bg-transparent border-none focus:ring-0 font-black italic uppercase tracking-tightest text-xl text-text-primary p-0 w-full" />
                    </div>
                    <div className="flex items-center gap-2 opacity-0 group-section:hover:opacity-100 transition-all">
                      <button onClick={() => moveSection(sIdx, "up")} disabled={sIdx === 0} className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-text-muted hover:text-primary disabled:opacity-30">↑</button>
                      <button onClick={() => moveSection(sIdx, "down")} disabled={sIdx === formData.sections.length - 1} className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-text-muted hover:text-primary disabled:opacity-30">↓</button>
                      <button onClick={() => removeSection(sIdx)} className="w-8 h-8 rounded-lg bg-error/5 text-error flex items-center justify-center hover:bg-error hover:text-white transition-all">✕</button>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Section Intent / Description</label>
                    <textarea value={section.description} onChange={(e) => updateSection(sIdx, "description", e.target.value)} rows={2} className="w-full px-6 py-4 bg-surface border border-border rounded-xl focus:border-primary outline-none transition-all font-bold text-xs" />
                  </div>

                  <div className="space-y-6">
                    <div className="flex items-center justify-between border-l-2 border-secondary pl-4">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-secondary italic">Visual Slides / Units</h4>
                      <button onClick={() => addLesson(sIdx)} className="text-[9px] font-black uppercase tracking-widest px-4 py-2 bg-secondary/10 text-secondary border border-secondary/20 rounded-lg hover:bg-secondary hover:text-white transition-all">+ Add Slide</button>
                    </div>
                    
                    <div className="grid gap-6">
                      {section.lessons?.map((lesson, lIdx) => (
                        <div key={lesson._id || lIdx} className="p-8 bg-surface border border-border rounded-3xl space-y-6 hover:border-secondary/40 transition-all group/lesson relative">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4 flex-1">
                               <span className="text-[10px] font-black text-text-muted italic">Slide {lIdx + 1}</span>
                               <input value={lesson.title} onChange={(e) => updateLesson(sIdx, lIdx, "title", e.target.value)} className="bg-transparent border-none focus:ring-0 font-bold text-sm text-text-primary p-0 w-full" placeholder="Slide Title" />
                            </div>
                            <div className="flex items-center gap-2 opacity-0 group-lesson:hover:opacity-100 transition-opacity">
                               <button onClick={() => moveLesson(sIdx, lIdx, "up")} disabled={lIdx === 0} className="text-text-muted hover:text-secondary disabled:opacity-30">↑</button>
                               <button onClick={() => moveLesson(sIdx, lIdx, "down")} disabled={lIdx === section.lessons.length - 1} className="text-text-muted hover:text-secondary disabled:opacity-30">↓</button>
                               <button onClick={() => removeLesson(sIdx, lIdx)} className="text-error">✕</button>
                            </div>
                          </div>

                          <div className="grid md:grid-cols-2 gap-8">
                             <div className="space-y-4">
                                <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Media Format</label>
                                <div className="flex gap-4">
                                   <button 
                                      type="button"
                                      onClick={() => updateLesson(sIdx, lIdx, "mediaType", "image")}
                                      className={`flex-1 py-3 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all ${lesson.mediaType === "image" ? "bg-secondary text-white border-secondary shadow-lg shadow-secondary/20" : "bg-foundation border-border text-text-muted hover:border-secondary/40"}`}
                                   >
                                      ○ Image
                                   </button>
                                   <button 
                                      type="button"
                                      onClick={() => updateLesson(sIdx, lIdx, "mediaType", "video")}
                                      className={`flex-1 py-3 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all ${lesson.mediaType === "video" || !lesson.mediaType ? "bg-secondary text-white border-secondary shadow-lg shadow-secondary/20" : "bg-foundation border-border text-text-muted hover:border-secondary/40"}`}
                                   >
                                      ○ Video
                                   </button>
                                </div>
                             </div>

                             <div className="space-y-4">
                                {lesson.mediaType === "image" ? (
                                   <ImageInput
                                      label="Slide Image"
                                      value={lesson.imageUrl}
                                      onChange={(val) => updateLesson(sIdx, lIdx, "imageUrl", val)}
                                      onFileChange={(file) => setLessonFiles(prev => ({ ...prev, [`${sIdx}-${lIdx}-image`]: file }))}
                                      placeholder="Image URL (Cloudinary, etc.)"
                                   />
                                ) : (
                                   <>
                                      <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Upload Video File</label>
                                      <div className="relative h-24 rounded-xl border-2 border-dashed border-border flex items-center justify-center overflow-hidden hover:border-secondary/40 transition-all bg-foundation/30">
                                         {lessonFiles[`${sIdx}-${lIdx}-video`] || (lesson.videoUrl && lesson.sourceType === "MP4") ? (
                                            <div className="text-[9px] font-black text-secondary uppercase text-center px-4">
                                               {lessonFiles[`${sIdx}-${lIdx}-video`]?.name || "Video selected"}
                                            </div>
                                         ) : (
                                            <span className="text-[9px] font-black text-text-muted uppercase italic">Select MP4 file</span>
                                         )}
                                         <input 
                                            type="file" 
                                            accept="video/*" 
                                            className="absolute inset-0 opacity-0 cursor-pointer" 
                                            onChange={(e) => {
                                               const file = e.target.files[0];
                                               if (file) {
                                                  setLessonFiles(prev => ({ ...prev, [`${sIdx}-${lIdx}-video`]: file }));
                                                  updateLesson(sIdx, lIdx, "sourceType", "MP4");
                                               }
                                            }}
                                         />
                                      </div>
                                   </>
                                )}
                             </div>
                          </div>

                          {lesson.mediaType === "video" && (
                             <div className="grid md:grid-cols-3 gap-6">
                                <div className="space-y-2">
                                   <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Video Platform</label>
                                   <select value={lesson.sourceType} onChange={(e) => updateLesson(sIdx, lIdx, "sourceType", e.target.value)} className="w-full px-4 py-3 bg-foundation border border-border rounded-xl font-black text-[10px] uppercase tracking-widest">
                                     {VIDEO_TYPES.map(vt => <option key={vt} value={vt}>{vt}</option>)}
                                   </select>
                                </div>
                                <div className="md:col-span-2 space-y-2">
                                   <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">External Video URL / ID</label>
                                   <input value={lesson.videoUrl} onChange={(e) => updateLesson(sIdx, lIdx, "videoUrl", e.target.value)} className="w-full px-4 py-3 bg-foundation border border-border rounded-xl font-bold text-[10px]" placeholder="e.g. YouTube ID or External Link" />
                                </div>
                             </div>
                          )}

                          <div className="flex items-center gap-8">
                             <div className="flex items-center gap-3">
                                <input type="checkbox" id={`free-${sIdx}-${lIdx}`} checked={lesson.freePreview} onChange={(e) => updateLesson(sIdx, lIdx, "freePreview", e.target.checked)} className="w-4 h-4 rounded border-border" />
                                <label htmlFor={`free-${sIdx}-${lIdx}`} className="text-[10px] font-black uppercase tracking-widest text-text-muted italic">Free Preview Access</label>
                             </div>
                             <div className="flex items-center gap-3">
                                <input type="checkbox" id={`pub-${sIdx}-${lIdx}`} checked={lesson.isPublished} onChange={(e) => updateLesson(sIdx, lIdx, "isPublished", e.target.checked)} className="w-4 h-4 rounded border-border" />
                                <label htmlFor={`pub-${sIdx}-${lIdx}`} className="text-[10px] font-black uppercase tracking-widest text-text-muted italic">Published</label>
                             </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div className="flex items-center justify-between border-l-2 border-primary pl-4">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-primary italic">Assessment Nodes (Quizzes)</h4>
                      <button 
                        onClick={() => {
                          if (!formData._id) return alert("Please save the course as a draft first to enable quiz association.");
                          setActiveQuizEditor({ sectionIndex: sIdx });
                        }} 
                        className="text-[9px] font-black uppercase tracking-widest px-4 py-2 bg-primary/10 text-primary border border-primary/20 rounded-lg hover:bg-primary hover:text-white transition-all"
                      >
                        + Add Quiz
                      </button>
                    </div>
                    
                    <div className="grid gap-6">
                      {section.quizzes?.map((quiz, qIdx) => (
                        <div key={quiz._id || qIdx} className="p-8 bg-surface border border-border rounded-3xl flex items-center justify-between hover:border-primary/40 transition-all group/quiz">
                           <div className="flex items-center gap-6">
                              <div className="w-10 h-10 rounded-xl bg-primary/5 text-primary flex items-center justify-center text-xl">📝</div>
                              <div>
                                 <h5 className="text-sm font-black italic uppercase text-text-primary tracking-tightest">{quiz.title}</h5>
                                 <p className="text-[10px] font-black text-text-muted uppercase tracking-widest mt-1 italic">{quiz.questions?.length || 0} Questions • {quiz.duration} Mins</p>
                              </div>
                           </div>
                           <div className="flex items-center gap-3 opacity-0 group-quiz:hover:opacity-100 transition-opacity">
                              <button onClick={() => setActiveQuizEditor({ sectionIndex: sIdx, quizIndex: qIdx, quizData: quiz })} className="text-[9px] font-black uppercase tracking-widest px-3 py-1 border border-border rounded-lg hover:border-primary hover:text-primary transition-all">Edit</button>
                              <button onClick={() => removeQuiz(sIdx, qIdx)} className="text-[9px] font-black uppercase tracking-widest px-3 py-1 border border-border rounded-lg hover:border-error hover:text-error transition-all">Remove</button>
                           </div>
                        </div>
                      ))}
                      {(!section.quizzes || section.quizzes.length === 0) && (
                        <div className="p-10 border-2 border-dashed border-border rounded-3xl text-center">
                           <p className="text-[10px] font-black uppercase tracking-widest text-text-muted italic">No assessments defined for this section</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {(section.lessons?.length === 0 && (!section.quizzes || section.quizzes.length === 0)) && (
                    <div className="p-10 border-2 border-dashed border-warning/20 rounded-[32px] text-center bg-warning/5">
                       <p className="text-[11px] font-black uppercase tracking-[0.2em] text-warning italic mb-2">Section Deployment Blocked</p>
                       <p className="text-[9px] font-bold text-warning/60 uppercase">This section contains no visual units or assessment nodes. Add slides or quizzes to initialize this module.</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      case "requirements":
        return (
          <div className="space-y-12 animate-in fade-in slide-in-from-right-4 duration-300">
            {[
              { id: "learningObjectives", label: "Learning Objectives (What students will learn)", icon: "🎯" },
              { id: "prerequisites", label: "Prerequisites", icon: "🔑" },
              { id: "requirements", label: "Course Requirements", icon: "📦" },
              { id: "targetStudents", label: "Target Audience", icon: "👥" },
            ].map(sec => (
              <div key={sec.id} className="space-y-6">
                <div className="flex items-center justify-between border-l-2 border-primary pl-4">
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-primary italic">{sec.label}</h4>
                  <button onClick={() => addArrayItem(sec.id)} className="text-[8px] font-black uppercase tracking-widest px-3 py-1 bg-primary/10 text-primary border border-primary/20 rounded-lg hover:bg-primary hover:text-white transition-all">+ Add Entry</button>
                </div>
                <div className="grid gap-3">
                  {formData[sec.id].map((item, idx) => (
                    <div key={idx} className="flex items-center gap-4">
                      <input value={item} onChange={(e) => handleArrayUpdate(sec.id, idx, e.target.value)} className="flex-1 px-6 py-4 bg-foundation border border-border rounded-xl font-bold text-xs" />
                      <button onClick={() => removeArrayItem(sec.id, idx)} className="text-error p-2 hover:bg-error/5 rounded-lg transition-colors">✕</button>
                    </div>
                  ))}
                  {formData[sec.id].length === 0 && <p className="text-[10px] text-text-muted italic ml-1 uppercase tracking-widest">No entries defined</p>}
                </div>
              </div>
            ))}
          </div>
        );
      case "certificate":
        return (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="flex items-center gap-4 p-8 bg-foundation/30 border border-border rounded-3xl">
              <input type="checkbox" id="cert-enable" checked={formData.certificateEnabled} onChange={(e) => updateField("certificateEnabled", e.target.checked)} className="w-8 h-8 rounded-xl border-border bg-foundation text-primary" />
              <div>
                <label htmlFor="cert-enable" className="text-sm font-black uppercase tracking-widest text-text-primary">Enable Academic Certification</label>
                <p className="text-[10px] text-text-muted uppercase italic mt-1">Issue digital certificate upon completion</p>
              </div>
            </div>

            {formData.certificateEnabled && (
              <div className="p-10 bg-foundation border border-border rounded-[40px] space-y-8 animate-in zoom-in-95 duration-500">
                <div className="grid md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Certificate Title</label>
                    <input value={formData.certificateConfig.title} onChange={(e) => updateNestedField("certificateConfig", "title", e.target.value)} className="w-full px-6 py-4 bg-surface border border-border rounded-xl font-black text-xs uppercase" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Min. Completion (%)</label>
                    <input type="number" value={formData.certificateConfig.minCompletion} onChange={(e) => updateNestedField("certificateConfig", "minCompletion", Number(e.target.value))} className="w-full px-6 py-4 bg-surface border border-border rounded-xl font-black text-xs" />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Certification Description (On Certificate)</label>
                  <textarea value={formData.certificateConfig.description} onChange={(e) => updateNestedField("certificateConfig", "description", e.target.value)} rows={3} className="w-full px-6 py-4 bg-surface border border-border rounded-xl font-bold text-xs" />
                </div>
              </div>
            )}
          </div>
        );
      case "publish":
        return (
          <div className="space-y-12 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="p-10 bg-primary/5 border border-primary/20 rounded-[40px] space-y-6">
              <h4 className="text-xl font-black italic uppercase text-primary tracking-tightest">Terminal Review</h4>
              <p className="text-xs text-text-muted leading-relaxed italic">Verify all module configurations before committing to the curriculum grid. Drafts are only visible to the faculty, while published modules are accessible to all enrolled students.</p>
              
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-6">
                <div className="p-6 bg-surface rounded-3xl border border-border">
                  <span className="text-[9px] font-black uppercase tracking-widest text-text-muted block mb-2">Sections</span>
                  <span className="text-xl font-black italic text-text-primary">{formData.sections.length}</span>
                </div>
                <div className="p-6 bg-surface rounded-3xl border border-border">
                  <span className="text-[9px] font-black uppercase tracking-widest text-text-muted block mb-2">Lectures</span>
                  <span className="text-xl font-black italic text-text-primary">{formData.sections.reduce((acc, s) => acc + (s.lessons?.length || 0), 0)}</span>
                </div>
                <div className="p-6 bg-surface rounded-3xl border border-border">
                  <span className="text-[9px] font-black uppercase tracking-widest text-text-muted block mb-2">Certificate</span>
                  <span className={`text-xl font-black italic ${formData.certificateEnabled ? 'text-success' : 'text-text-muted'}`}>{formData.certificateEnabled ? 'Enabled' : 'Disabled'}</span>
                </div>
                <div className="p-6 bg-surface rounded-3xl border border-border">
                  <span className="text-[9px] font-black uppercase tracking-widest text-text-muted block mb-2">Valuation</span>
                  <span className="text-xl font-black italic text-text-primary">D{formData.isFree ? '0' : (formData.discountPrice || formData.price)}</span>
                </div>
              </div>
            </div>

            {validationErrors.length > 0 && (
              <div className="p-8 bg-error/5 border border-error/20 rounded-3xl space-y-4">
                <h5 className="text-[10px] font-black uppercase tracking-widest text-error italic flex items-center gap-2">
                  <span>⚠️</span>
                  System Validation Failures
                </h5>
                <ul className="grid md:grid-cols-2 gap-x-12 gap-y-2">
                  {validationErrors.map((err, i) => <li key={i} className="text-[10px] font-bold text-error/80 uppercase tracking-wide list-disc ml-4">{err}</li>)}
                </ul>
              </div>
            )}

            <div className="flex flex-col md:flex-row items-center justify-center gap-6 pt-6">
              <button onClick={() => handleSave("draft")} disabled={isSaving} className="w-full md:w-auto px-12 py-5 rounded-2xl bg-surface border border-border text-[11px] font-black uppercase tracking-[0.2em] hover:bg-foundation transition-all">Save as Structural Draft</button>
              <button onClick={() => handleSave("published")} disabled={isSaving} className="btn-primary w-full md:w-auto px-12 py-5 text-[11px] font-black uppercase tracking-[0.2em] shadow-2xl shadow-primary/30">Commit & Publish Live</button>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-foundation/90 backdrop-blur-3xl p-4 md:p-8">
      <div className="w-full max-w-6xl h-full max-h-[90vh] bg-surface border border-border rounded-[48px] shadow-[0_0_100px_rgba(0,0,0,0.4)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-10 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-8 bg-foundation/30">
          <div>
            <h2 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Course Assembly Terminal</h2>
            <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2 italic">Module ID: {formData._id || "New Node"}</p>
          </div>
          <button onClick={onCancel} className="w-12 h-12 rounded-2xl bg-surface border border-border flex items-center justify-center text-text-muted hover:text-error transition-all">✕</button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Stepper Sidebar */}
          <div className="w-24 md:w-72 border-r border-border bg-foundation/10 overflow-y-auto hidden md:block">
            <div className="p-8 space-y-4">
              {STEPS.map((step) => (
                <button
                  key={step.id}
                  onClick={() => setActiveStep(step.id)}
                  className={`w-full flex items-center gap-5 p-5 rounded-2xl transition-all group ${activeStep === step.id ? 'bg-primary text-white shadow-xl shadow-primary/20' : 'text-text-muted hover:bg-foundation'}`}
                >
                  <span className="text-xl">{step.icon}</span>
                  <span className={`text-[10px] font-black uppercase tracking-widest text-left ${activeStep === step.id ? 'text-white' : 'text-text-muted group-hover:text-text-primary'}`}>{step.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Step Content */}
          <div className="flex-1 overflow-y-auto p-10 md:p-16 custom-scrollbar">
            <div className="max-w-4xl mx-auto">
              <div className="mb-12">
                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary italic border-l-2 border-primary pl-4">{STEPS.find(s => s.id === activeStep)?.label}</h3>
                <p className="text-sm font-black text-text-muted mt-2 italic">Configure {STEPS.find(s => s.id === activeStep)?.label.toLowerCase()} for the curriculum node.</p>
              </div>
              
              {renderStepContent()}
            </div>
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="p-8 border-t border-border bg-foundation/30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => {
                const idx = STEPS.findIndex(s => s.id === activeStep);
                if (idx > 0) setActiveStep(STEPS[idx-1].id);
              }}
              disabled={activeStep === STEPS[0].id}
              className="px-8 py-4 rounded-xl text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-primary disabled:opacity-30 disabled:pointer-events-none transition-all"
            >
              Back
            </button>
            <div className="hidden md:flex gap-2">
               {STEPS.map((step, idx) => (
                 <div key={step.id} className={`w-1.5 h-1.5 rounded-full ${activeStep === step.id ? 'bg-primary w-6' : 'bg-border'} transition-all duration-300`}></div>
               ))}
            </div>
          </div>
          
          {activeStep !== "publish" ? (
            <button 
              onClick={() => {
                const idx = STEPS.findIndex(s => s.id === activeStep);
                if (idx < STEPS.length - 1) setActiveStep(STEPS[idx+1].id);
              }}
              className="px-12 py-4 bg-foundation border border-border rounded-xl text-[10px] font-black uppercase tracking-widest text-text-primary hover:border-primary/50 transition-all"
            >
              Next Step
            </button>
          ) : (
            <div className="flex items-center gap-4">
               <button onClick={() => handleSave("draft")} disabled={isSaving} className="text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-primary mr-4">Preview as Draft</button>
               <button onClick={() => handleSave("published")} disabled={isSaving} className="btn-primary px-12 py-4 text-[10px] font-black uppercase tracking-widest shadow-xl shadow-primary/20">Final Commit</button>
            </div>
          )}
        </div>
      </div>

      {activeQuizEditor && (
        <QuizCreator 
          courseId={formData._id}
          sectionId={formData.sections[activeQuizEditor.sectionIndex]?._id}
          quiz={activeQuizEditor.quizData}
          onSave={handleQuizSave}
          onCancel={() => setActiveQuizEditor(null)}
        />
      )}
    </div>
  );
}
