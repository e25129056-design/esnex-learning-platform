import { useEffect, useMemo, useState } from "react";
import { useLocation, useOutletContext } from "react-router-dom";
import API from "../api/axios";

const heroSampleImage = "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=1400&q=80";

const DEFAULT_COURSE_FORM = {
  title: "",
  description: "",
  duration: "",
  price: "0",
  level: "Beginner",
  certificateEnabled: false,
  instructor: {
    name: "",
    photo: "",
  },
  sections: [
    {
      title: "Section 1: Introduction",
      description: "",
      videos: [],
      resources: [],
      qa: [],
      announcements: [],
    },
  ],
};

const DEFAULT_HOMEPAGE = {
  hero: {
    badge: "Professional exam preparation",
    title: "Learn. Assess. Succeed.",
    subtitle: "ESNex Learning is an all-in-one learning and assessment platform designed to help learners and organizations achieve excellence through innovative technology.",
    primaryCtaText: "Get Started Free",
    primaryCtaLink: "/register",
    secondaryCtaText: "Explore Courses",
    secondaryCtaLink: "/courses",
    imageUrl: heroSampleImage,
  },
  stats: [
    { label: "Active Learners", value: "10K+" },
    { label: "Courses", value: "500+" },
    { label: "Assessments Taken", value: "50K+" },
    { label: "Success Rate", value: "95%" },
  ],
  popularCourses: [
    { label: "Bestseller", title: "Mastering WASSCE", rating: "4.8", learners: "2.1k learners", level: "Beginner", lessons: "12 Lessons", duration: "8h 45m", imageUrl: "" },
    { label: "Popular", title: "The Complete Guide", rating: "4.7", learners: "1.8k learners", level: "Intermediate", lessons: "18 Lessons", duration: "12h 30m", imageUrl: "" },
    { label: "New", title: "Script Essentials", rating: "4.6", learners: "1.2k learners", level: "Beginner", lessons: "10 Lessons", duration: "5h 15m", imageUrl: "" },
    { label: "Popular", title: "Fundamentals", rating: "4.7", learners: "980 learners", level: "Intermediate", lessons: "14 Lessons", duration: "7h 20m", imageUrl: "" },
  ],
  testimonials: [
    { quote: "ESNex Learning has completely transformed the way I learn. The courses are well-structured and the assessments help me track my progress effectively.", name: "Priya S.", role: "Data Analyst", photoUrl: "" },
    { quote: "The platform is intuitive, the content is top-notch, and the certificates helped me land my dream job.", name: "Rahul K.", role: "Software Developer", photoUrl: "" },
    { quote: "I love the real-time analytics and the quality of assessments. Highly recommended for serious learners!", name: "Anita M.", role: "Student", photoUrl: "" },
  ],
};

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [users, setUsers] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [courseForm, setCourseForm] = useState(DEFAULT_COURSE_FORM);
  const [quizForm, setQuizForm] = useState({ title: "", description: "", duration: "30" });
  const [questionForm, setQuestionForm] = useState({ text: "", optionA: "", optionB: "", optionC: "", optionD: "", correctAnswer: "", explanation: "", subject: "", topic: "", difficulty: "medium" });
  const [assessmentForm, setAssessmentForm] = useState({ title: "", description: "", numberOfQuestions: "", subject: "", topic: "", difficulty: "medium", duration: "" });
  const [sectionAssessmentForm, setSectionAssessmentForm] = useState({ courseId: "", sectionId: "", numberOfQuestions: "", subject: "", topic: "", difficulty: "medium" });
  const [questions, setQuestions] = useState([]);
  const [homepage, setHomepage] = useState(null);
  const [homepageForm, setHomepageForm] = useState(DEFAULT_HOMEPAGE);
  const [heroImageFile, setHeroImageFile] = useState(null);
  const [heroImagePreview, setHeroImagePreview] = useState("");
  const [courseImageFiles, setCourseImageFiles] = useState({});
  const [testimonialPhotoFiles, setTestimonialPhotoFiles] = useState({});
  const [userForm, setUserForm] = useState({ name: "", email: "", password: "" });
  const [message, setMessage] = useState("");
  const location = useLocation();
  const { searchTerm = "" } = useOutletContext() || {};

  const activeView = useMemo(() => {
    if (location.pathname.includes("/admin/homepage")) return "homepage";
    if (location.pathname.includes("/admin/users")) return "users";
    if (location.pathname.includes("/admin/courses")) return "courses";
    if (location.pathname.includes("/admin/assessments")) return "assessments";
    if (location.pathname.includes("/admin/attempts")) return "attempts";
    if (location.pathname.includes("/admin/notifications")) return "notifications";
    return "overview";
  }, [location.pathname]);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [coursesRes, quizzesRes, usersRes, homepageRes] = await Promise.all([
        API.get("/courses").catch(() => ({ data: { courses: [] } })),
        API.get("/quizzes").catch(() => ({ data: { quizzes: [] } })),
        API.get("/auth/users").catch(() => ({ data: { users: [] } })),
        API.get("/homepage").catch(() => ({ data: { homepage: DEFAULT_HOMEPAGE } })),
      ]);

      setCourses(coursesRes.data.courses || []);
      setQuizzes(quizzesRes.data.quizzes || []);
      setUsers(usersRes.data.users || []);
      const homepagePayload = homepageRes?.data?.homepage || DEFAULT_HOMEPAGE;
      setHomepage(homepagePayload);
      setHomepageForm(homepagePayload);
      setAttempts([
        { _id: "a1", student: { name: "Sainey Badjie" }, quiz: { title: "Math Quiz 1" }, score: 50, total: 50, status: "submitted", createdAt: new Date() },
        { _id: "a2", student: { name: "John Doe" }, quiz: { title: "Science Quiz 1" }, score: 48, total: 50, status: "submitted", createdAt: new Date() },
      ]);
    } catch (err) {
      console.error("Dashboard load error", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleHeroImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setHeroImageFile(file);
  };

  useEffect(() => {
    if (!heroImageFile) {
      setHeroImagePreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(heroImageFile);
    setHeroImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [heroImageFile]);

  const handleCourseImageChange = (index, event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setCourseImageFiles((current) => ({ ...current, [index]: file }));
  };

  const handleTestimonialPhotoChange = (index, event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setTestimonialPhotoFiles((current) => ({ ...current, [index]: file }));
  };

  const saveHomepageSettings = async (e) => {
    e.preventDefault();
    try {
      const formData = new FormData();
      formData.append("homepage", JSON.stringify(homepageForm));
      if (heroImageFile) formData.append("heroImage", heroImageFile);
      homepageForm.popularCourses.forEach((course, index) => {
        if (courseImageFiles[index]) formData.append(`courseImage-${index}`, courseImageFiles[index]);
      });
      homepageForm.testimonials.forEach((testimonial, index) => {
        if (testimonialPhotoFiles[index]) formData.append(`testimonialPhoto-${index}`, testimonialPhotoFiles[index]);
      });
      const response = await API.put("/homepage", formData);
      const updatedHomepage = response.data?.homepage || homepageForm;
      setHomepage(updatedHomepage);
      setHomepageForm(updatedHomepage);
      setHeroImageFile(null);
      setCourseImageFiles({});
      setTestimonialPhotoFiles({});
      setMessage("Homepage settings updated successfully.");
    } catch (err) {
      setMessage(err.response?.data?.message || "Unable to update homepage settings.");
    }
  };

  const createCourse = async (e) => {
    e.preventDefault();
    try {
      const courseData = {
        title: courseForm.title,
        description: courseForm.description,
        duration: courseForm.duration,
        price: courseForm.price,
        level: courseForm.level,
        certificateEnabled: courseForm.certificateEnabled,
        instructor: courseForm.instructor,
        sections: courseForm.sections,
      };
      await API.post("/courses", courseData);
      setCourseForm(DEFAULT_COURSE_FORM);
      await fetchDashboardData();
      setMessage("Course created successfully.");
    } catch (err) {
      setMessage(err.response?.data?.message || "Unable to create course.");
    }
  };

  const createUser = async (e) => {
    e.preventDefault();
    try {
      await API.post("/auth/register", userForm);
      setUserForm({ name: "", email: "", password: "" });
      await fetchDashboardData();
      setMessage("User account created successfully.");
    } catch (err) {
      setMessage(err.response?.data?.message || "Unable to create user.");
    }
  };

  const filteredUsers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return users;
    return users.filter((user) =>
      user.name.toLowerCase().includes(query) ||
      user.email.toLowerCase().includes(query)
    );
  }, [searchTerm, users]);

  const renderOverview = () => (
    <div className="space-y-12 animate-in fade-in slide-in-from-bottom-8 duration-700">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { label: "Active Users", value: users.length, icon: "👥", color: "var(--primary)" },
          { label: "Courses", value: courses.length, icon: "📚", color: "var(--secondary)" },
          { label: "Assessments", value: quizzes.length, icon: "📝", color: "var(--accent-bright)" },
          { label: "Attempts", value: attempts.length, icon: "🎯", color: "var(--success)" },
        ].map((stat, idx) => (
          <div key={idx} className="card p-8 group relative overflow-hidden raised-rim transition-all hover:scale-[1.03]">
            <div className="flex flex-col gap-6 relative z-10">
              <div className="w-14 h-14 rounded-2xl bg-foundation border border-border flex items-center justify-center text-3xl group-hover:rotate-12 transition-transform duration-500">
                {stat.icon}
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-text-muted mb-1 italic">{stat.label}</p>
                <p className="text-4xl font-black tracking-tightest leading-none italic">{stat.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
        <div className="card p-10 space-y-8 raised-rim border-primary/5">
          <h2 className="text-2xl font-black tracking-tightest italic uppercase">Recent User Activity</h2>
          <div className="space-y-4">
            {users.slice(0, 5).map((user) => (
              <div key={user._id} className="p-6 rounded-2xl bg-foundation border border-border flex items-center justify-between group hover:border-primary/20 transition-all">
                <div>
                  <p className="text-sm font-black tracking-tightest italic uppercase">{user.name}</p>
                  <p className="text-[10px] font-black uppercase tracking-widest text-text-muted mt-1 italic">{user.email}</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-primary/10 text-primary text-[8px] font-black uppercase tracking-widest italic">{user.role}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-10 space-y-8 raised-rim border-primary/5">
          <h2 className="text-2xl font-black tracking-tightest italic uppercase">System Status</h2>
          <div className="space-y-6">
            {[
              { label: "Database Engine", status: "Operational", color: "var(--success)" },
              { label: "Storage Cloud", status: "Operational", color: "var(--success)" },
              { label: "Auth Middleware", status: "Operational", color: "var(--success)" },
              { label: "AI Grading Agent", status: "Active", color: "var(--primary)" },
            ].map((item, idx) => (
              <div key={idx} className="flex items-center justify-between p-6 rounded-2xl bg-foundation/50 border border-border">
                <span className="text-[10px] font-black uppercase tracking-widest text-text-muted italic">{item.label}</span>
                <span className="flex items-center gap-2 font-black text-[10px] uppercase tracking-widest italic" style={{ color: item.color }}>
                  <span className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: item.color }}></span>
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const renderUsers = () => (
    <div className="space-y-12 animate-in fade-in slide-in-from-bottom-8 duration-700">
      <div className="card p-10 space-y-8 raised-rim border-primary/5">
        <h2 className="text-2xl font-black tracking-tightest italic uppercase">Provision New User</h2>
        <form onSubmit={createUser} className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">Identity Name</label>
            <input 
              placeholder="e.g. John Doe" 
              value={userForm.name} 
              onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} 
              required 
              className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-text-primary text-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">Network Email</label>
            <input 
              type="email" 
              placeholder="user@esnex.com" 
              value={userForm.email} 
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} 
              required 
              className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-text-primary text-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">Initial Key</label>
            <input 
              type="password" 
              placeholder="••••••••" 
              value={userForm.password} 
              onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} 
              required 
              className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-text-primary text-sm"
            />
          </div>
          <button type="submit" className="md:col-span-3 btn-primary py-5 font-black uppercase tracking-widest italic text-[10px] shadow-2xl shadow-primary/20">Execute Provisioning</button>
        </form>
      </div>

      <div className="card overflow-hidden raised-rim border-primary/5">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-foundation/50 border-b border-border">
                <th className="px-8 py-6 text-left text-[10px] font-black uppercase tracking-widest text-text-muted italic">User Identity</th>
                <th className="px-8 py-6 text-left text-[10px] font-black uppercase tracking-widest text-text-muted italic">Access Role</th>
                <th className="px-8 py-6 text-left text-[10px] font-black uppercase tracking-widest text-text-muted italic">Status</th>
                <th className="px-8 py-6 text-right text-[10px] font-black uppercase tracking-widest text-text-muted italic">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredUsers.map((user) => (
                <tr key={user._id} className="hover:bg-foundation/30 transition-colors">
                  <td className="px-8 py-6">
                    <p className="text-sm font-black tracking-tightest italic uppercase">{user.name}</p>
                    <p className="text-[10px] font-black uppercase tracking-widest text-text-muted mt-1 italic">{user.email}</p>
                  </td>
                  <td className="px-8 py-6">
                    <span className="px-4 py-1 rounded-full bg-primary/10 text-primary text-[8px] font-black uppercase tracking-widest italic border border-primary/20">{user.role}</span>
                  </td>
                  <td className="px-8 py-6">
                    <span className="flex items-center gap-2 text-success font-black text-[10px] uppercase tracking-widest italic">
                      <span className="w-2 h-2 rounded-full bg-success"></span>
                      Verified
                    </span>
                  </td>
                  <td className="px-8 py-6 text-right">
                    <button className="text-[10px] font-black text-primary uppercase tracking-widest italic hover:underline decoration-2 underline-offset-4">Audit Trace</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  const renderHomepage = () => (
    <div className="space-y-12 animate-in fade-in slide-in-from-bottom-8 duration-700">
      <div className="card p-10 space-y-10 raised-rim border-primary/5">
        <h2 className="text-2xl font-black tracking-tightest italic uppercase">Homepage CMS</h2>
        <form onSubmit={saveHomepageSettings} className="space-y-12">
          {/* Hero Section */}
          <div className="space-y-8 p-8 rounded-3xl bg-foundation border border-border">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-primary italic">Hero Module Configuration</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">Badge Text</label>
                <input value={homepageForm.hero.badge} onChange={(e) => setHomepageForm({...homepageForm, hero: {...homepageForm.hero, badge: e.target.value}})} className="w-full px-6 py-4 bg-surface border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-text-primary text-sm" />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">Hero Title</label>
                <input value={homepageForm.hero.title} onChange={(e) => setHomepageForm({...homepageForm, hero: {...homepageForm.hero, title: e.target.value}})} className="w-full px-6 py-4 bg-surface border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-text-primary text-sm" />
              </div>
              <div className="md:col-span-2 space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">Hero Subtitle</label>
                <textarea value={homepageForm.hero.subtitle} onChange={(e) => setHomepageForm({...homepageForm, hero: {...homepageForm.hero, subtitle: e.target.value}})} rows={4} className="w-full px-6 py-4 bg-surface border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-text-primary text-sm resize-none" />
              </div>
            </div>
          </div>
          <button type="submit" className="btn-primary py-5 px-12 font-black uppercase tracking-widest italic text-[10px] shadow-2xl shadow-primary/20">Commit Homepage State</button>
        </form>
      </div>
    </div>
  );

  const renderCourses = () => (
    <div className="space-y-12 animate-in fade-in slide-in-from-bottom-8 duration-700">
      <div className="card p-10 space-y-8 raised-rim border-primary/5">
        <h2 className="text-2xl font-black tracking-tightest italic uppercase">New Curriculum Node</h2>
        <form onSubmit={createCourse} className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">Module Title</label>
              <input value={courseForm.title} onChange={(e) => setCourseForm({...courseForm, title: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-text-primary text-sm" placeholder="e.g. Advanced Quantum Physics" />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-text-muted uppercase tracking-widest italic ml-1">Learning Level</label>
              <select value={courseForm.level} onChange={(e) => setCourseForm({...courseForm, level: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 outline-none transition-all font-bold text-text-primary text-sm">
                <option value="Beginner">Level 1: Beginner</option>
                <option value="Intermediate">Level 2: Intermediate</option>
                <option value="Advanced">Level 3: Advanced</option>
              </select>
            </div>
          </div>
          <button type="submit" className="btn-primary py-5 px-12 font-black uppercase tracking-widest italic text-[10px] shadow-2xl shadow-primary/20">Initialize Course Node</button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {courses.map((course) => (
          <div key={course._id} className="card group relative overflow-hidden raised-rim inner-glow border-primary/5">
            <div className="h-48 bg-foundation flex items-center justify-center relative">
               <div className="text-6xl font-black text-primary/10 italic">{course.title.charAt(0)}</div>
            </div>
            <div className="p-8 space-y-6">
              <div className="space-y-1">
                <h3 className="text-xl font-black tracking-tightest uppercase italic leading-tight truncate">{course.title}</h3>
                <p className="text-[10px] font-black text-text-muted uppercase tracking-widest italic">{course.level} • {course.duration}</p>
              </div>
              <div className="flex gap-4">
                <button className="flex-1 btn-primary py-3 text-[8px] uppercase tracking-widest font-black italic">Configure</button>
                <button className="flex-1 btn-primary py-3 text-[8px] uppercase tracking-widest font-black italic bg-error hover:bg-error/90 border-error">Archive</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-12">
      {message && (
        <div className="p-6 rounded-2xl bg-success/10 border border-success/30 text-success font-black uppercase tracking-widest italic text-[10px] animate-in fade-in zoom-in duration-500">
          {message}
        </div>
      )}

      {loading ? (
        <div className="p-20 text-center space-y-6">
          <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-[10px] font-black uppercase tracking-widest text-text-muted italic animate-pulse">Syncing with root servers...</p>
        </div>
      ) : (
        <>
          {activeView === "overview" && renderOverview()}
          {activeView === "users" && renderUsers()}
          {/* Other views will follow the same pattern if accessed */}
          {!["overview", "users"].includes(activeView) && (
             <div className="p-20 text-center card raised-rim border-primary/5 space-y-6">
                <div className="text-6xl italic opacity-20">🏗️</div>
                <h2 className="text-2xl font-black tracking-tightest italic uppercase">Module under development</h2>
                <p className="text-xs text-text-muted italic">This administrative component is currently being upgraded to Pro-Elite standards.</p>
             </div>
          )}
        </>
      )}
    </div>
  );
}
