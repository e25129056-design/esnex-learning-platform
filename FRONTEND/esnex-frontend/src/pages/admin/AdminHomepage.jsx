import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import API from "../../api/axios";
import HeroCarousel from "../../components/HeroCarousel";
import ImageInput from "../../components/ImageInput";
import "../../styles/hero-carousel.css";
import { HERO_DEFAULT_IMAGE } from "../../utils/subjectAssets";
import { DEFAULT_SOCIAL_LINKS, isSafeExternalUrl } from "../../utils/socialLinks";

const heroSampleImage = HERO_DEFAULT_IMAGE;

const DEFAULT_HERO_SLIDE = {
  tagline: "Professional exam preparation",
  title: "Learn. Assess. Succeed.",
  titleHighlight: "",
  titleEnd: "",
  description: "ESNEX Learning is an all-in-one learning and assessment platform designed to help learners and organizations achieve excellence through innovative technology.",
  buttonText: "Get Started Free",
  imageUrl: heroSampleImage,
  videoUrl: "",
  durationSeconds: 7,
};

const DEFAULT_HOMEPAGE = {
  hero: {
    visible: true,
    badge: "Professional exam preparation",
    title: "Learn. Assess. Succeed.",
    subtitle: "ESNex Learning is an all-in-one learning and assessment platform designed to help learners and organizations achieve excellence through innovative technology.",
    description: "Build confidence, practice exams, and track progress across courses and assessments.",
    primaryCtaText: "Get Started Free",
    primaryCtaLink: "/register",
    secondaryCtaText: "Explore Courses",
    secondaryCtaLink: "/courses",
    imageUrl: heroSampleImage,
    backgroundType: "image",
    backgroundUrl: heroSampleImage,
    videoUrl: "",
  },
  heroSlides: [
    {
      tagline: "Professional exam preparation",
      title: "Learn. Assess. Succeed.",
      titleHighlight: "",
      titleEnd: "",
      description: "ESNex Learning is an all-in-one learning and assessment platform designed to help learners and organizations achieve excellence through innovative technology.",
      buttonText: "Get Started Free",
      imageUrl: heroSampleImage,
      videoUrl: "",
      durationSeconds: 7,
    },
  ],
  statsVisible: true,
  stats: [
    { label: "Total courses", value: "24", icon: "📚" },
    { label: "Total students", value: "3.2K", icon: "👥" },
    { label: "Rating", value: "4.8/5", icon: "⭐" },
    { label: "Completion", value: "92%", icon: "✅" },
  ],
  popularCoursesVisible: true,
  popularCoursesHeading: "Popular Content",
  popularCoursesSubheading: "Level up with Best-Sellers.",
  popularCourses: [
    { label: "Bestseller", title: "Mastering WASSCE", teacher: "Mr. Bah", description: "Comprehensive training for exam success.", rating: "4.8", learners: "2.1k", level: "Beginner", duration: "8h 45m", price: "D2,000", discount: "20%", featured: true, imageUrl: "", link: "/courses" },
    { label: "Popular", title: "The Complete Guide", teacher: "Mr. Singhteh", description: "Step-by-step course to master your subject.", rating: "4.7", learners: "1.8k", level: "Intermediate", duration: "12h 30m", price: "D2,000", discount: "15%", featured: false, imageUrl: "", link: "/courses" },
  ],
  testimonialsVisible: true,
  testimonialsHeading: "Success Stories",
  testimonialsSubheading: "What our students say.",
  testimonials: [
    { quote: "ESNex Learning has completely transformed the way I learn.", name: "Priya S.", role: "Data Analyst", photoUrl: "", approved: true, visible: true },
    { quote: "The platform is intuitive and the content is top-notch.", name: "Rahul K.", role: "Software Developer", photoUrl: "", approved: true, visible: true },
  ],
  spaceLevelUpVisible: true,
  spaceLevelUpHeading: "Space Level Up",
  spaceLevelUpSubheading: "Propel your progress with these featured tools.",
  spaceLevelUpItems: [
    { title: "Personalized Roadmap", description: "Get a tailored study plan based on your goals.", icon: "🚀", link: "/register" },
    { title: "Daily Challenges", description: "Stay sharp with quick, high-impact practice.", icon: "🎯", link: "/assessments" },
  ],
  studentStoriesVisible: true,
  studentStoriesHeading: "Student Stories",
  studentStoriesSubheading: "Real journeys from our community.",
  studentStories: [
    { title: "Overcoming WASSCE Challenges", content: "ESNex provided the structure I needed to excel in my final exams.", author: "Fatou S.", photoUrl: "", videoUrl: "" },
  ],
  faqVisible: true,
  faq: [
    { question: "How do I enroll in a course?", answer: "Click signup, choose a course, and complete your registration.", visible: true },
    { question: "Can I reset my progress?", answer: "Progress resets require admin action through your account settings.", visible: true },
  ],
  categoriesVisible: true,
  categoriesHeading: "Categories",
  categoriesSubheading: "Choose your path.",
  categories: [
    { title: "WAEC Prep", subtitle: "Prepare for WAEC exams.", link: "/courses?category=waec", icon: "📚" },
    { title: "Science", subtitle: "Biology, Chemistry & Physics.", link: "/courses?category=science", icon: "🧬" },
  ],
  featuresVisible: true,
  featuresHeading: "Smart Testing",
  featuresSubheading: "Real exam experience. Instantly.",
  featuresDescription: "Our CBT engine mimics the actual WAEC environment, complete with timing, anti-cheat mechanisms, and immediate results.",
  features: [
    { title: "Exam-Focused", description: "Practice with questions modeled after real exams.", icon: "🎯" },
    { title: "Smart Analytics", description: "Track progress, identify gaps, and revise with confidence.", icon: "📈" },
  ],
  latestAssessmentsVisible: true,
  latestAssessments: [
    { title: "WAEC Mock Exam", subject: "WAEC", questions: "80 Questions", duration: "120 mins", difficulty: "Hard", link: "/assessments" },
  ],
  about: {
    badge: "ABOUT ESNex Learning",
    title: "Empowering Students. Transforming Education.",
    subtitle: "ESNex Learning is a modern online learning and assessment platform built to help students prepare for WAEC/WASSCE and other examinations.",
    founderName: "Ebrima Sowe",
    founderRole: "Founder & Director — ESNEX Learning",
    founderImageUrl: "https://res.cloudinary.com/dl2uffxyl/image/upload/v1778113664/eboy_bkjhmd.png",
    primaryCtaText: "Explore Courses",
    primaryCtaLink: "/courses",
    secondaryCtaText: "Start Assessment",
    secondaryCtaLink: "/assessments",
    badges: [
      { title: "WAEC Standard CBT Platform", icon: "🛡️" },
      { title: "Quality Learning Resources", icon: "📘" },
      { title: "Track. Improve. Succeed.", icon: "📈" },
    ],
    missionVision: [
      { title: "Our Mission", text: "To make quality education accessible and effective for every student through technology-driven learning and assessment solutions.", icon: "🎯" },
      { title: "Our Vision", text: "To become Africa’s leading digital education platform, setting the standard for online learning and examination preparation.", icon: "👁️" },
    ],
    features: [
      { title: "CBT Assessments", detail: "WAEC/WASSCE style assessments with real exam simulation.", icon: "📝" },
      { title: "Online Courses", detail: "Well-structured video lessons and resources for each subject.", icon: "🎓" },
      { title: "Mock Exams", detail: "Full-length mock exams that prepare you for the real thing.", icon: "⏱️" },
      { title: "Sectional Quizzes", detail: "Topic-based quizzes inside each course section.", icon: "📚" },
      { title: "Performance Analytics", detail: "Detailed reports and analytics to track your performance.", icon: "📊" },
      { title: "Certificates", detail: "Earn digital certificates for completed courses and achievements.", icon: "🏅" },
    ],
    stats: [
      { value: "2,350+", label: "Students" },
      { value: "125+", label: "Courses" },
      { value: "5,800+", label: "Assessments" },
      { value: "1,200+", label: "Certificates Issued" },
    ],
  },
  contact: {
    heroTitle: "We Would Love To Hear From You",
    heroSubtitle: "Have questions or need help? Reach out to us anytime, and our team will respond with fast, friendly support.",
    email: "esnexhelpdesk@gmail.com",
    phone: "+220 872228142",
    whatsapp: "+220 872228142",
    location: "Latrikunda Sabiji, Kanifing\nThe Gambia",
    supportHours: "Monday – Saturday\n8:00 AM – 8:00 PM",
    mapQuery: "Latrikunda Sabiji, Kanifing, The Gambia",
    cards: [
      { title: "Email Us", detail: "esnexhelpdesk@gmail.com", icon: "✉️", action: "mailto:esnexhelpdesk@gmail.com" },
      { title: "Call Us", detail: "+220 872228142", icon: "📞", action: "tel:+220872228142" },
      { title: "WhatsApp", detail: "+220 872228142", icon: "💬", action: "https://wa.me/220872228142" },
      { title: "Our Location", detail: "Latrikunda Sabiji, Kanifing\nThe Gambia", icon: "📍" },
      { title: "Support Hours", detail: "Monday – Saturday\n8:00 AM – 8:00 PM", icon: "⏰" },
    ],
    faqs: [
      { question: "How do I enroll in a course?", answer: "Choose the course you want, click enroll, and complete the registration process. You can start learning immediately after enrollment.", visible: true },
      { question: "How do assessments work?", answer: "Each assessment is designed to simulate exam conditions. Review your score and analytics after each attempt to improve faster.", visible: true },
      { question: "Are the questions WAEC/WASSCE standard?", answer: "Yes. Our content is built to match WAEC/WASSCE standards, with realistic question formats and grading models.", visible: true },
      { question: "How do payments work?", answer: "You can pay securely via the payment gateway after selecting a course or assessment. Receipts are issued immediately after payment.", visible: true },
      { question: "Can I access quizzes on mobile?", answer: "Absolutely. Our platform is responsive and works across desktop, tablet, and mobile devices.", visible: true },
      { question: "How do I get help if I have an issue?", answer: "Reach out using email, phone, WhatsApp, or the contact form. Our support team is available during support hours.", visible: true },
    ],
    social: {
      facebook: "",
      twitter: "",
      tiktok: "",
      instagram: "",
      youtube: "",
      linkedin: "",
    },
  },
  footer: {
    contactInfo: "Support Center",
    email: "esnexhelpdesk@gmail.com",
    phone: "+220 872228142",
    address: "Latrikunda Sabiji, Kanifing, The Gambia",
    social: {
      facebook: DEFAULT_SOCIAL_LINKS.facebook,
      twitter: "",
      tiktok: DEFAULT_SOCIAL_LINKS.tiktok,
      instagram: "",
      youtube: DEFAULT_SOCIAL_LINKS.youtube,
      linkedin: "",
    },
    text: `© ${new Date().getFullYear()} ESNEX Learning. All rights reserved.`,
    logoUrl: "",
  },
};

export default function AdminHomepage() {
  const [homepageForm, setHomepageForm] = useState(DEFAULT_HOMEPAGE);
  const [heroImageFile, setHeroImageFile] = useState(null);
  const [founderImageFile, setFounderImageFile] = useState(null);
  const [heroSlideImageFiles, setHeroSlideImageFiles] = useState({});
  const [heroSlidePreviewUrls, setHeroSlidePreviewUrls] = useState({});
  const [courseImageFiles, setCourseImageFiles] = useState({});
  const [testimonialPhotoFiles, setTestimonialPhotoFiles] = useState({});
  const [studentStoryPhotoFiles, setStudentStoryPhotoFiles] = useState({});
  const [selectedPreviewSlideIndex, setSelectedPreviewSlideIndex] = useState(0);
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(true);

  const updateHeroField = (field, value) => {
    setHomepageForm((current) => ({
      ...current,
      hero: {
        ...current.hero,
        [field]: value,
      },
    }));
  };

  const updateStatsField = (index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      stats: current.stats.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    }));
  };

  const updatePopularCourseField = (index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      popularCourses: current.popularCourses.map((course, idx) =>
        idx === index ? { ...course, [field]: value } : course
      ),
    }));
  };

  const updateTestimonialField = (index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      testimonials: current.testimonials.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item
      ),
    }));
  };

  const updateFaqField = (index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      faq: current.faq.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    }));
  };

  const updateCategoryField = (index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      categories: current.categories.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    }));
  };

  const updateFeatureField = (index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      features: current.features.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    }));
  };

  const updateLatestAssessmentField = (index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      latestAssessments: current.latestAssessments.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    }));
  };

  const updateFooterField = (field, value) => {
    setHomepageForm((current) => ({
      ...current,
      footer: {
        ...current.footer,
        [field]: value,
      },
    }));
  };

  const updateFooterSocialField = (field, value) => {
    setHomepageForm((current) => ({
      ...current,
      footer: {
        ...current.footer,
        social: {
          ...current.footer.social,
          [field]: value,
        },
      },
    }));
  };

  const updateAboutField = (field, value) => {
    setHomepageForm((current) => ({
      ...current,
      about: {
        ...current.about,
        [field]: value,
      },
    }));
  };

  const updateAboutArrayField = (section, index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      about: {
        ...current.about,
        [section]: current.about[section].map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
      },
    }));
  };

  const addAboutArrayItem = (section, item) => {
    setHomepageForm((current) => ({
      ...current,
      about: {
        ...current.about,
        [section]: [...(current.about[section] || []), item],
      },
    }));
  };

  const removeAboutArrayItem = (section, index) => {
    setHomepageForm((current) => ({
      ...current,
      about: {
        ...current.about,
        [section]: current.about[section].filter((_, idx) => idx !== index),
      },
    }));
  };

  const updateContactField = (field, value) => {
    setHomepageForm((current) => ({
      ...current,
      contact: {
        ...current.contact,
        [field]: value,
      },
    }));
  };

  const updateContactCardField = (index, field, value) => {
    setHomepageForm((current) => {
      const updatedCards = current.contact.cards.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item
      );
      const nextCard = updatedCards[index];
      const nextContact = { ...current.contact, cards: updatedCards };
      const nextFooter = { ...current.footer };

      if (field === "detail" && nextCard) {
        const title = String(nextCard.title || "").toLowerCase();
        const firstLine = String(value || "")
          .split(/\r?\n/)
          .map((line) => line.trim())
          .find(Boolean) || "";
        const normalizedPhone = firstLine.replace(/^\++/, "+");
        const phoneDigits = normalizedPhone.replace(/\D/g, "");

        if (title.includes("call") || title.includes("phone")) {
          if (normalizedPhone) {
            nextContact.phone = normalizedPhone;
            nextFooter.phone = normalizedPhone;
            if (phoneDigits) updatedCards[index] = { ...nextCard, action: `tel:+${phoneDigits}` };
          }
        } else if (title.includes("whatsapp")) {
          if (normalizedPhone) {
            nextContact.whatsapp = normalizedPhone;
            if (phoneDigits) updatedCards[index] = { ...nextCard, action: `https://wa.me/${phoneDigits}` };
          }
        } else if (title.includes("location") || title.includes("address")) {
          const singleLine = String(value || "").replace(/\r?\n+/g, ", ").trim();
          if (singleLine) {
            nextContact.location = value;
            nextFooter.address = singleLine;
          }
        } else if (title.includes("email")) {
          if (firstLine) {
            nextContact.email = firstLine;
            nextFooter.email = firstLine;
            updatedCards[index] = { ...nextCard, action: `mailto:${firstLine}` };
          }
        }
      }

      return {
        ...current,
        contact: nextContact,
        footer: nextFooter,
      };
    });
  };

  const updateContactFaqField = (index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      contact: {
        ...current.contact,
        faqs: current.contact.faqs.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
      },
    }));
  };

  const updateContactSocialField = (field, value) => {
    setHomepageForm((current) => ({
      ...current,
      contact: {
        ...current.contact,
        social: {
          ...current.contact.social,
          [field]: value,
        },
      },
    }));
  };

  const addContactCard = () => {
    setHomepageForm((current) => ({
      ...current,
      contact: {
        ...current.contact,
        cards: [...(current.contact.cards || []), { title: "New card", detail: "", icon: "📌", action: "" }],
      },
    }));
  };

  const removeContactCard = (index) => {
    setHomepageForm((current) => ({
      ...current,
      contact: {
        ...current.contact,
        cards: current.contact.cards.filter((_, idx) => idx !== index),
      },
    }));
  };

  const addContactFaq = () => {
    setHomepageForm((current) => ({
      ...current,
      contact: {
        ...current.contact,
        faqs: [...(current.contact.faqs || []), { question: "", answer: "", visible: true }],
      },
    }));
  };

  const removeContactFaq = (index) => {
    setHomepageForm((current) => ({
      ...current,
      contact: {
        ...current.contact,
        faqs: current.contact.faqs.filter((_, idx) => idx !== index),
      },
    }));
  };

  const updateHeroSlideField = (index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      heroSlides: current.heroSlides.map((slide, idx) =>
        idx === index ? { ...slide, [field]: value } : slide
      ),
    }));
  };

  const addHeroSlide = () => {
    const nextSlides = [...(homepageForm.heroSlides || []), { ...DEFAULT_HERO_SLIDE }];
    setHomepageForm((current) => ({
      ...current,
      heroSlides: nextSlides,
    }));
    setSelectedPreviewSlideIndex(nextSlides.length - 1);
  };

  const removeHeroSlide = (index) => {
    setHomepageForm((current) => {
      const nextSlides = (current.heroSlides || []).filter((_, idx) => idx !== index);
      const safeSlides = nextSlides.length ? nextSlides : [{ ...DEFAULT_HERO_SLIDE }];
      setSelectedPreviewSlideIndex(Math.max(0, Math.min(index, safeSlides.length - 1)));
      return {
        ...current,
        heroSlides: safeSlides,
      };
    });
  };

  const selectPreviewSlide = (index) => {
    setSelectedPreviewSlideIndex(Math.max(0, Math.min(index, (homepageForm.heroSlides?.length || 1) - 1)));
  };

  const handleHeroSlideImageChange = (index, event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setHeroSlideImageFiles((current) => ({ ...current, [index]: file }));
    updateHeroSlideField(index, "imageUrl", previewUrl);
  };

  const handleHeroImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setHeroImageFile(file);
  };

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

  const addStat = () => {
    setHomepageForm((current) => ({
      ...current,
      stats: [...current.stats, { label: "New stat", value: "0", icon: "📈" }],
    }));
  };

  const removeStat = (index) => {
    setHomepageForm((current) => ({
      ...current,
      stats: current.stats.filter((_, idx) => idx !== index),
    }));
  };

  const addPopularCourse = () => {
    setHomepageForm((current) => ({
      ...current,
      popularCourses: [
        ...current.popularCourses,
        {
          label: "Popular",
          title: "",
          description: "",
          rating: "0",
          learners: "",
          level: "Beginner",
          duration: "",
          price: "",
          discount: "0%",
          featured: false,
          imageUrl: "",
        },
      ],
    }));
  };

  const removePopularCourse = (index) => {
    setHomepageForm((current) => ({
      ...current,
      popularCourses: current.popularCourses.filter((_, idx) => idx !== index),
    }));
  };

  const addTestimonial = () => {
    setHomepageForm((current) => ({
      ...current,
      testimonials: [...current.testimonials, { quote: "", name: "", role: "", photoUrl: "", approved: false, visible: true }],
    }));
  };

  const removeTestimonial = (index) => {
    setHomepageForm((current) => ({
      ...current,
      testimonials: current.testimonials.filter((_, idx) => idx !== index),
    }));
  };

  const addFaq = () => {
    setHomepageForm((current) => ({
      ...current,
      faq: [...current.faq, { question: "", answer: "", visible: true }],
    }));
  };

  const removeFaq = (index) => {
    setHomepageForm((current) => ({
      ...current,
      faq: current.faq.filter((_, idx) => idx !== index),
    }));
  };

  const addCategory = () => {
    setHomepageForm((current) => ({
      ...current,
      categories: [...(current.categories || []), { title: "New Category", subtitle: "", link: "/courses", icon: "📚" }],
    }));
  };

  const removeCategory = (index) => {
    setHomepageForm((current) => ({
      ...current,
      categories: current.categories.filter((_, idx) => idx !== index),
    }));
  };

  const addFeature = () => {
    setHomepageForm((current) => ({
      ...current,
      features: [...(current.features || []), { title: "New Feature", description: "", icon: "📝" }],
    }));
  };

  const removeFeature = (index) => {
    setHomepageForm((current) => ({
      ...current,
      features: current.features.filter((_, idx) => idx !== index),
    }));
  };

  const addLatestAssessment = () => {
    setHomepageForm((current) => ({
      ...current,
      latestAssessments: [...(current.latestAssessments || []), { title: "New Assessment", subject: "General", questions: "50", duration: "60", difficulty: "Medium", link: "/assessments" }],
    }));
  };

  const removeLatestAssessment = (index) => {
    setHomepageForm((current) => ({
      ...current,
      latestAssessments: current.latestAssessments.filter((_, idx) => idx !== index),
    }));
  };

  const updateSpaceLevelUpItemField = (index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      spaceLevelUpItems: current.spaceLevelUpItems.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    }));
  };

  const addSpaceLevelUpItem = () => {
    setHomepageForm((current) => ({
      ...current,
      spaceLevelUpItems: [...(current.spaceLevelUpItems || []), { title: "New Item", description: "", icon: "🚀", link: "" }],
    }));
  };

  const removeSpaceLevelUpItem = (index) => {
    setHomepageForm((current) => ({
      ...current,
      spaceLevelUpItems: current.spaceLevelUpItems.filter((_, idx) => idx !== index),
    }));
  };

  const updateStudentStoryField = (index, field, value) => {
    setHomepageForm((current) => ({
      ...current,
      studentStories: current.studentStories.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    }));
  };

  const addStudentStory = () => {
    setHomepageForm((current) => ({
      ...current,
      studentStories: [...(current.studentStories || []), { title: "", content: "", author: "", photoUrl: "", videoUrl: "" }],
    }));
  };

  const removeStudentStory = (index) => {
    setHomepageForm((current) => ({
      ...current,
      studentStories: current.studentStories.filter((_, idx) => idx !== index),
    }));
  };

  const handleStudentStoryPhotoChange = (index, event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setStudentStoryPhotoFiles((current) => ({ ...current, [index]: file }));
  };

  const moveFaq = (index, direction) => {
    setHomepageForm((current) => {
      const next = [...current.faq];
      const [item] = next.splice(index, 1);
      next.splice(index + direction, 0, item);
      return { ...current, faq: next };
    });
  };

  const normalizeHomepagePayload = (payload) => {
    if (!payload || typeof payload !== "object") return DEFAULT_HOMEPAGE;

    return {
      ...DEFAULT_HOMEPAGE,
      ...payload,
      hero: {
        ...DEFAULT_HOMEPAGE.hero,
        ...(payload.hero || {}),
      },
      stats: Array.isArray(payload.stats) ? payload.stats : DEFAULT_HOMEPAGE.stats,
      heroSlides: Array.isArray(payload.heroSlides) && payload.heroSlides.length
        ? payload.heroSlides
        : (payload.hero ? [{
            tagline: payload.hero.badge || DEFAULT_HERO_SLIDE.tagline,
            title: payload.hero.title || DEFAULT_HERO_SLIDE.title,
            titleHighlight: "",
            titleEnd: "",
            description: payload.hero.subtitle || payload.hero.description || DEFAULT_HERO_SLIDE.description,
            buttonText: payload.hero.primaryCtaText || DEFAULT_HERO_SLIDE.buttonText,
            imageUrl: payload.hero.imageUrl || DEFAULT_HERO_SLIDE.imageUrl,
            videoUrl: payload.hero.videoUrl || "",
            durationSeconds: 7,
          }] : [DEFAULT_HERO_SLIDE]),
      popularCourses: Array.isArray(payload.popularCourses) ? payload.popularCourses : DEFAULT_HOMEPAGE.popularCourses,
      testimonials: Array.isArray(payload.testimonials) ? payload.testimonials : DEFAULT_HOMEPAGE.testimonials,
      spaceLevelUpItems: Array.isArray(payload.spaceLevelUpItems) ? payload.spaceLevelUpItems : DEFAULT_HOMEPAGE.spaceLevelUpItems,
      studentStories: Array.isArray(payload.studentStories) ? payload.studentStories : DEFAULT_HOMEPAGE.studentStories,
      faq: Array.isArray(payload.faq) ? payload.faq : DEFAULT_HOMEPAGE.faq,
      categories: Array.isArray(payload.categories) ? payload.categories : DEFAULT_HOMEPAGE.categories,
      features: Array.isArray(payload.features) ? payload.features : DEFAULT_HOMEPAGE.features,
      latestAssessments: Array.isArray(payload.latestAssessments) ? payload.latestAssessments : DEFAULT_HOMEPAGE.latestAssessments,
      about: {
        ...DEFAULT_HOMEPAGE.about,
        ...(payload.about || {}),
      },
      contact: {
        ...DEFAULT_HOMEPAGE.contact,
        ...(payload.contact || {}),
      },
      footer: {
        ...DEFAULT_HOMEPAGE.footer,
        ...(payload.footer || {}),
        social: {
          ...DEFAULT_HOMEPAGE.footer.social,
          ...(payload.footer?.social || {}),
          tiktok: payload.footer?.social?.tiktok || payload.contact?.social?.tiktok || DEFAULT_SOCIAL_LINKS.tiktok,
          facebook: payload.footer?.social?.facebook || payload.contact?.social?.facebook || DEFAULT_SOCIAL_LINKS.facebook,
          youtube: payload.footer?.social?.youtube || payload.contact?.social?.youtube || DEFAULT_SOCIAL_LINKS.youtube,
        },
      },
    };
  };

  const loadHomepage = async () => {
    setLoading(true);
    try {
      const res = await API.get("/homepage", {
        params: { _t: Date.now() },
        headers: { "Cache-Control": "no-cache" },
      });
      if (res.data?.homepage) {
        setHomepageForm(normalizeHomepagePayload(res.data.homepage));
      }
    } catch (err) {
      console.error("Failed to load homepage settings:", err);
      setMessage({ type: "error", text: "Warning: Unable to load latest homepage settings from server. Check connection or retry." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHomepage();
  }, []);

  useEffect(() => {
    const nextUrls = {};
    Object.entries(heroSlideImageFiles).forEach(([idx, file]) => {
      if (file instanceof File || file instanceof Blob) {
        nextUrls[idx] = URL.createObjectURL(file);
      }
    });
    setHeroSlidePreviewUrls(nextUrls);
    return () => {
      Object.values(nextUrls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [heroSlideImageFiles]);

  const previewSlides = (Array.isArray(homepageForm.heroSlides) && homepageForm.heroSlides.length ? homepageForm.heroSlides : [
    {
      tagline: homepageForm.hero.badge || "Professional preview",
      title: homepageForm.hero.title || "Live preview title",
      titleHighlight: "",
      titleEnd: "",
      description: homepageForm.hero.subtitle || homepageForm.hero.description || "Edit text and image fields to update this preview instantly.",
      buttonText: homepageForm.hero.primaryCtaText || "Preview CTA",
      image: homepageForm.hero.imageUrl || homepageForm.hero.backgroundUrl || heroSampleImage,
      videoUrl: homepageForm.hero.backgroundType === "video" ? homepageForm.hero.backgroundUrl || "" : "",
      durationSeconds: 7,
    },
  ]).map((slide, idx) => ({
    tagline: slide.tagline || "Professional preview",
    title: slide.title || "Live preview title",
    titleHighlight: slide.titleHighlight || "",
    titleEnd: slide.titleEnd || "",
    description: slide.description || "Edit text and image fields to update this preview instantly.",
    buttonText: slide.buttonText || "Preview CTA",
    image:
      heroSlidePreviewUrls[idx] ||
      slide.imageUrl ||
      (idx === 0 ? homepageForm.hero?.imageUrl : "") ||
      heroSampleImage,
    videoUrl: slide.videoUrl || "",
    durationSeconds: Number(slide.durationSeconds) || 7,
    stats: (homepageForm.stats || []).slice(0, 4).map((item) => ({
      icon: item.icon || "📌",
      value: item.value || "0",
      label: item.label || "Stat",
      change: "Updated live",
    })),
    assessmentCard: {
      title: slide.title || "Live preview card",
      dueTime: slide.description || "Preview text updates here instantly",
      questions: `${slide.buttonText || "Preview"} • ${homepageForm.hero.secondaryCtaText || "Live"}`,
      timeLeft: { hours: 12, mins: 30, secs: 45 },
    },
  }));

  const saveHomepageSettings = async (event) => {
    event.preventDefault();
    try {
      const payloadToSave = {
        ...homepageForm,
        hero: { ...(homepageForm.hero || {}) },
      };
      if (payloadToSave.hero) {
        if (!Array.isArray(payloadToSave.heroSlides) || payloadToSave.heroSlides.length === 0) {
          payloadToSave.heroSlides = [{
            tagline: payloadToSave.hero.badge || "Professional exam preparation",
            title: payloadToSave.hero.title || "Learn. Assess. Succeed.",
            titleHighlight: "",
            titleEnd: "",
            description: payloadToSave.hero.subtitle || "",
            buttonText: payloadToSave.hero.primaryCtaText || "Get Started Free",
            imageUrl: payloadToSave.hero.imageUrl || "",
            videoUrl: payloadToSave.hero.videoUrl || "",
            durationSeconds: 7,
          }];
        } else {
          const slide0ImageUrl =
            payloadToSave.heroSlides[0]?.imageUrl !== undefined
              ? payloadToSave.heroSlides[0].imageUrl
              : (payloadToSave.hero.imageUrl || "");
          payloadToSave.hero.imageUrl = slide0ImageUrl;
          payloadToSave.heroSlides = payloadToSave.heroSlides.map((slide, idx) => {
            if (idx === 0) {
              return {
                ...slide,
                title: payloadToSave.hero.title || slide.title,
                tagline: payloadToSave.hero.badge || slide.tagline,
                description: payloadToSave.hero.subtitle || slide.description,
                imageUrl: slide0ImageUrl,
              };
            }
            return slide;
          });
        }
      }

      const formData = new FormData();
      formData.append("homepage", JSON.stringify(payloadToSave));
      if (heroImageFile) {
        formData.append("heroImage", heroImageFile);
      }
      if (founderImageFile) {
        formData.append("founderImage", founderImageFile);
      }
      (payloadToSave.heroSlides || []).forEach((slide, index) => {
        if (heroSlideImageFiles[index]) {
          formData.append(`heroSlideImage-${index}`, heroSlideImageFiles[index]);
        }
      });
      (payloadToSave.popularCourses || []).forEach((course, index) => {
        if (courseImageFiles[index]) {
          formData.append(`courseImage-${index}`, courseImageFiles[index]);
        }
      });
      (payloadToSave.testimonials || []).forEach((testimonial, index) => {
        if (testimonialPhotoFiles[index]) {
          formData.append(`testimonialPhoto-${index}`, testimonialPhotoFiles[index]);
        }
      });
      (payloadToSave.studentStories || []).forEach((story, index) => {
        if (studentStoryPhotoFiles[index]) {
          formData.append(`studentStoryPhoto-${index}`, studentStoryPhotoFiles[index]);
        }
      });
      const response = await API.put("/homepage", formData);
      const canonicalData = response.data?.homepage || payloadToSave;
      setHomepageForm(normalizeHomepagePayload(canonicalData));
      setHeroImageFile(null);
      setFounderImageFile(null);
      setHeroSlideImageFiles({});
      setCourseImageFiles({});
      setTestimonialPhotoFiles({});
      setStudentStoryPhotoFiles({});
      setMessage({ type: "success", text: "Homepage settings saved." });
      toast.success("Homepage settings saved");
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        "Failed to save homepage settings. Your edits are preserved — please retry.";
      setMessage({
        type: "error",
        text: msg,
      });
      toast.error(msg);
    }
  };

  const sections = [
    { id: "hero", label: "Hero Banner", icon: "🏛️" },
    { id: "stats", label: "Platform Stats", icon: "📊" },
    { id: "popular", label: "Popular Courses", icon: "🔥" },
    { id: "space", label: "Featured Tools", icon: "🚀" },
    { id: "categories", label: "Subject Categories", icon: "🗂️" },
    { id: "about", label: "About Section", icon: "🎓" },
    { id: "features", label: "Platform Features", icon: "⚙️" },
    { id: "latest", label: "Latest Assessments", icon: "📝" },
    { id: "testimonials", label: "Testimonials", icon: "💬" },
    { id: "stories", label: "Student Stories", icon: "📖" },
    { id: "contact", label: "Contact Info", icon: "📡" },
    { id: "footer", label: "Footer", icon: "🧱" },
  ];

  return (
    <div className="space-y-10 pb-20 max-w-6xl mx-auto">
      {/* Live Preview */}
      <div className="card p-6 sm:p-8">
        <div className="flex items-center justify-between mb-6">
           <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#082B59] dark:text-white">Live Hero Preview</h2>
           </div>
           <div className="flex p-1 bg-[#F4F7FB] dark:bg-slate-800 rounded-lg gap-1">
              {homepageForm.heroSlides.map((_, idx) => (
                <button type="button" key={idx} onClick={() => selectPreviewSlide(idx)} className={`w-8 h-8 rounded flex items-center justify-center text-xs font-bold tabular-nums ${selectedPreviewSlideIndex === idx ? 'bg-[#082B59] text-white' : 'text-slate-500 hover:bg-white dark:hover:bg-slate-700'}`}>{idx + 1}</button>
              ))}
           </div>
        </div>
        <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-lg">
          <HeroCarousel compact minimal slides={previewSlides} activeIndex={selectedPreviewSlideIndex} />
        </div>
      </div>

      <form onSubmit={saveHomepageSettings} className="space-y-10">
        {/* Section Quick Links */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
           {sections.map((sec) => (
             <a key={sec.id} href={`#${sec.id}-section`} className="card p-4 flex items-center gap-3 hover:border-[#08B7B0] transition-all group">
                <span className="text-xl">{sec.icon}</span>
                <span className="text-xs font-bold text-[#082B59] dark:text-slate-200">{sec.label}</span>
             </a>
           ))}
        </div>

        {/* Hero Section */}
        <div id="hero-section" className="space-y-4 scroll-mt-24">
           <h3 className="text-xl font-extrabold text-[#082B59] dark:text-white">Hero Banner</h3>

           <div className="card p-6 sm:p-8 space-y-8">
              <div className="flex items-center gap-3">
                 <input type="checkbox" id="hero-visible" checked={homepageForm.hero.visible} onChange={(e) => updateHeroField("visible", e.target.checked)} className="w-4 h-4 rounded border-slate-300 text-[#082B59]" />
                 <label htmlFor="hero-visible" className="text-xs font-bold text-slate-700 dark:text-slate-200">Show Hero Section on Homepage</label>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                 <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Hero Badge</label>
                    <input value={homepageForm.hero.badge} onChange={(e) => updateHeroField("badge", e.target.value)} className="input-field" />
                 </div>
                 <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Main Headline</label>
                    <input value={homepageForm.hero.title} onChange={(e) => updateHeroField("title", e.target.value)} className="input-field" />
                 </div>
              </div>

              <div className="space-y-1.5">
                 <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Hero Subtitle</label>
                 <textarea value={homepageForm.hero.subtitle} onChange={(e) => updateHeroField("subtitle", e.target.value)} rows={3} className="input-field" />
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                 <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Primary Button Text</label>
                    <input value={homepageForm.hero.primaryCtaText} onChange={(e) => updateHeroField("primaryCtaText", e.target.value)} className="input-field" />
                 </div>
                 <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Primary Button Link</label>
                    <input value={homepageForm.hero.primaryCtaLink} onChange={(e) => updateHeroField("primaryCtaLink", e.target.value)} className="input-field" />
                 </div>
              </div>

              <div className="space-y-4">
                 <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-3">Hero Slides</h4>
                 <div className="grid gap-6">
                    {homepageForm.heroSlides.map((slide, index) => (
                      <div key={index} className="p-6 rounded-2xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 group/slide relative">
                        <div className="flex items-center justify-between mb-6">
                           <div className="flex items-center gap-3 flex-1">
                              <span className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center font-bold text-xs tabular-nums">{index + 1}</span>
                              <input value={slide.title} onChange={(e) => updateHeroSlideField(index, "title", e.target.value)} className="bg-transparent border-none focus:ring-0 font-bold text-base text-[#082B59] dark:text-white p-0 w-full max-w-sm" />
                           </div>
                           <button type="button" onClick={() => removeHeroSlide(index)} className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center hover:bg-rose-600 hover:text-white transition-all text-xs opacity-70 group-hover/slide:opacity-100">✕</button>
                        </div>
                        <div className="grid lg:grid-cols-2 gap-6">
                           <div className="space-y-4">
                              <ImageInput
                                 label="Slide Image"
                                 value={slide.imageUrl}
                                 onChange={(val) => {
                                   updateHeroSlideField(index, "imageUrl", val);
                                   if (index === 0) {
                                     updateHeroField("imageUrl", val);
                                   }
                                 }}
                                 onFileChange={(file) => {
                                   setHeroSlideImageFiles((current) => {
                                     const next = { ...current };
                                     if (file) next[index] = file;
                                     else delete next[index];
                                     return next;
                                   });
                                 }}
                                 placeholder="Hero Image URL (Cloudinary, etc.)"
                              />
                              <div className="space-y-1.5">
                                 <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Video URL (Optional)</label>
                                 <input value={slide.videoUrl || ""} onChange={(e) => updateHeroSlideField(index, "videoUrl", e.target.value)} className="input-field" />
                              </div>
                           </div>
                           <div className="space-y-4">
                              <div className="space-y-1.5">
                                 <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Slide Description</label>
                                 <textarea value={slide.description} onChange={(e) => updateHeroSlideField(index, "description", e.target.value)} rows={4} className="input-field" />
                              </div>
                              <div className="space-y-1.5">
                                 <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Slide Duration (seconds)</label>
                                 <input type="number" min={2} max={30} value={slide.durationSeconds ?? 7} onChange={(e) => updateHeroSlideField(index, "durationSeconds", Number(e.target.value) || 7)} className="input-field" />
                              </div>
                           </div>
                        </div>
                      </div>
                    ))}
                    <button type="button" onClick={addHeroSlide} className="w-full py-4 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl text-xs font-bold text-slate-500 hover:border-[#08B7B0] hover:text-[#08B7B0] transition-all">+ Add Hero Slide</button>
                 </div>
              </div>
           </div>
        </div>

         {/* Popular Courses Section */}
         <div id="popular-section" className="space-y-8 scroll-mt-32">
            <div className="flex items-center gap-4 border-l-4 border-primary pl-6 py-2">
               <h3 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Best-Sellers (Popular Content)</h3>
            </div>
            
            <div className="card p-10 space-y-10">
               <div className="flex items-center gap-4">
                  <input type="checkbox" id="popular-visible" checked={homepageForm.popularCoursesVisible} onChange={(e) => setHomepageForm({...homepageForm, popularCoursesVisible: e.target.checked})} className="w-5 h-5 rounded-lg border-border bg-foundation text-primary" />
                  <label htmlFor="popular-visible" className="text-[10px] font-black uppercase tracking-widest text-text-primary">Activate Popular Section</label>
               </div>

               <div className="grid md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Section Heading</label>
                     <input value={homepageForm.popularCoursesHeading} onChange={(e) => setHomepageForm({...homepageForm, popularCoursesHeading: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                  </div>
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Section Subheading (Level Up Text)</label>
                     <input value={homepageForm.popularCoursesSubheading} onChange={(e) => setHomepageForm({...homepageForm, popularCoursesSubheading: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                  </div>
               </div>

               <div className="space-y-6">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4">Best-Seller Course Nodes</h4>
                  <div className="grid md:grid-cols-2 gap-6">
                     {homepageForm.popularCourses.map((course, index) => (
                       <div key={index} className="p-8 rounded-3xl bg-foundation border border-border space-y-6 group/course relative">
                          <div className="flex items-center justify-between">
                             <div className="flex items-center gap-3">
                                <span className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center font-black text-xs italic">{index + 1}</span>
                                <input value={course.title} onChange={(e) => updatePopularCourseField(index, "title", e.target.value)} className="bg-transparent border-none focus:ring-0 font-black italic uppercase tracking-tightest text-sm p-0 w-full" placeholder="Course Title" />
                             </div>
                             <button type="button" onClick={() => removePopularCourse(index)} className="text-error text-[10px] font-black uppercase opacity-0 group-hover/course:opacity-100 transition-opacity">Purge Node</button>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-4">
                             <div className="space-y-1">
                                <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Badge Label</label>
                                <input value={course.label} onChange={(e) => updatePopularCourseField(index, "label", e.target.value)} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-black uppercase" />
                             </div>
                             <div className="space-y-1">
                                <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Teacher Identity</label>
                                <input value={course.teacher} onChange={(e) => updatePopularCourseField(index, "teacher", e.target.value)} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-black uppercase" />
                             </div>
                          </div>

                          <div className="grid grid-cols-3 gap-4">
                             <div className="space-y-1">
                                <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Valuation (Price)</label>
                                <input value={course.price} onChange={(e) => updatePopularCourseField(index, "price", e.target.value)} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-black uppercase" />
                             </div>
                             <div className="space-y-1">
                                <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Rating</label>
                                <input value={course.rating} onChange={(e) => updatePopularCourseField(index, "rating", e.target.value)} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-black uppercase" />
                             </div>
                             <div className="space-y-1">
                                <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Learners</label>
                                <input value={course.learners} onChange={(e) => updatePopularCourseField(index, "learners", e.target.value)} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-black uppercase" />
                             </div>
                          </div>

                          <div className="space-y-2">
                             <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Uplink Course Reference (Link)</label>
                             <input value={course.link} onChange={(e) => updatePopularCourseField(index, "link", e.target.value)} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-bold" />
                          </div>

                          <div className="space-y-2">
                             <ImageInput
                                label="Visual Frame (Image)"
                                value={course.imageUrl}
                                onChange={(val) => updatePopularCourseField(index, "imageUrl", val)}
                                onFileChange={(file) => setCourseImageFiles((current) => ({ ...current, [index]: file }))}
                                placeholder="Image URL (Cloudinary, etc.)"
                             />
                          </div>
                       </div>
                     ))}
                     <button type="button" onClick={addPopularCourse} className="p-10 border-2 border-dashed border-border rounded-3xl text-[10px] font-black uppercase tracking-[0.2em] text-text-muted hover:border-primary/40 hover:text-primary transition-all">+ Inject Best-Seller Node</button>
                  </div>
               </div>
            </div>
         </div>

         {/* Space Level Up Section */}
         <div id="space-section" className="space-y-8 scroll-mt-32">
            <div className="flex items-center gap-4 border-l-4 border-primary pl-6 py-2">
               <h3 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Space Level Up</h3>
            </div>
            
            <div className="card p-10 space-y-10">
               <div className="flex items-center gap-4">
                  <input type="checkbox" id="space-visible" checked={homepageForm.spaceLevelUpVisible} onChange={(e) => setHomepageForm({...homepageForm, spaceLevelUpVisible: e.target.checked})} className="w-5 h-5 rounded-lg border-border bg-foundation text-primary" />
                  <label htmlFor="space-visible" className="text-[10px] font-black uppercase tracking-widest text-text-primary">Activate Space Section</label>
               </div>

               <div className="grid md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Section Heading</label>
                     <input value={homepageForm.spaceLevelUpHeading} onChange={(e) => setHomepageForm({...homepageForm, spaceLevelUpHeading: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                  </div>
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Section Subheading</label>
                     <input value={homepageForm.spaceLevelUpSubheading} onChange={(e) => setHomepageForm({...homepageForm, spaceLevelUpSubheading: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                  </div>
               </div>

               <div className="space-y-6">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4">Space Tool Nodes</h4>
                  <div className="grid md:grid-cols-2 gap-6">
                     {homepageForm.spaceLevelUpItems.map((item, index) => (
                       <div key={index} className="p-8 rounded-3xl bg-foundation border border-border space-y-6 group/item relative">
                          <div className="flex items-center justify-between">
                             <div className="flex items-center gap-3">
                                <span className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center font-black text-xs italic">{index + 1}</span>
                                <input value={item.title} onChange={(e) => updateSpaceLevelUpItemField(index, "title", e.target.value)} className="bg-transparent border-none focus:ring-0 font-black italic uppercase tracking-tightest text-sm p-0 w-full" placeholder="Item Title" />
                             </div>
                             <button type="button" onClick={() => removeSpaceLevelUpItem(index)} className="text-error text-[10px] font-black uppercase opacity-0 group-hover/item:opacity-100 transition-opacity">Purge Node</button>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-4">
                             <div className="space-y-1">
                                <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Icon (Emoji)</label>
                                <input value={item.icon} onChange={(e) => updateSpaceLevelUpItemField(index, "icon", e.target.value)} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-lg" />
                             </div>
                             <div className="space-y-1">
                                <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Uplink (Link)</label>
                                <input value={item.link} onChange={(e) => updateSpaceLevelUpItemField(index, "link", e.target.value)} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-bold" />
                             </div>
                          </div>

                          <div className="space-y-2">
                             <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Brief Description</label>
                             <textarea value={item.description} onChange={(e) => updateSpaceLevelUpItemField(index, "description", e.target.value)} rows={2} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-bold" />
                          </div>
                       </div>
                     ))}
                     <button type="button" onClick={addSpaceLevelUpItem} className="p-10 border-2 border-dashed border-border rounded-3xl text-[10px] font-black uppercase tracking-[0.2em] text-text-muted hover:border-primary/40 hover:text-primary transition-all">+ Inject Space Node</button>
                  </div>
               </div>
            </div>
         </div>

         {/* Categories Section */}
         <div id="categories-section" className="space-y-8 scroll-mt-32">
            <div className="flex items-center gap-4 border-l-4 border-primary pl-6 py-2">
               <h3 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Domain Grid (Categories)</h3>
            </div>
            
            <div className="card p-10 space-y-10">
               <div className="flex items-center gap-4">
                  <input type="checkbox" id="categories-visible" checked={homepageForm.categoriesVisible} onChange={(e) => setHomepageForm({...homepageForm, categoriesVisible: e.target.checked})} className="w-5 h-5 rounded-lg border-border bg-foundation text-primary" />
                  <label htmlFor="categories-visible" className="text-[10px] font-black uppercase tracking-widest text-text-primary">Activate Categories Section</label>
               </div>

               <div className="grid md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Section Heading</label>
                     <input value={homepageForm.categoriesHeading} onChange={(e) => setHomepageForm({...homepageForm, categoriesHeading: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                  </div>
                  <div className="space-y-2">
                     <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Section Subheading</label>
                     <input value={homepageForm.categoriesSubheading} onChange={(e) => setHomepageForm({...homepageForm, categoriesSubheading: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                  </div>
               </div>

               <div className="space-y-6">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4">Category Nodes</h4>
                  <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
                     {homepageForm.categories.map((category, index) => (
                       <div key={index} className="p-6 rounded-2xl bg-foundation border border-border space-y-4 group/cat relative">
                          <div className="flex items-center justify-between">
                             <input value={category.icon || "📚"} onChange={(e) => updateCategoryField(index, "icon", e.target.value)} className="w-10 h-10 rounded-lg bg-surface border border-border text-center text-xl outline-none p-0" />
                             <button type="button" onClick={() => removeCategory(index)} className="text-error text-[9px] font-black uppercase opacity-0 group-hover/cat:opacity-100 transition-opacity">Purge</button>
                          </div>
                          <input value={category.title} onChange={(e) => updateCategoryField(index, "title", e.target.value)} className="w-full bg-transparent border-none focus:ring-0 font-black italic uppercase tracking-tightest text-xs p-0" placeholder="Category Title" />
                          <input value={category.subtitle} onChange={(e) => updateCategoryField(index, "subtitle", e.target.value)} className="w-full bg-transparent border-none focus:ring-0 font-bold text-[10px] text-text-muted p-0" placeholder="Subtitle" />
                          <input value={category.link} onChange={(e) => updateCategoryField(index, "link", e.target.value)} className="w-full bg-transparent border-none focus:ring-0 font-medium text-[8px] text-primary p-0" placeholder="Link" />
                       </div>
                     ))}
                     <button type="button" onClick={addCategory} className="p-6 border-2 border-dashed border-border rounded-2xl text-[9px] font-black uppercase tracking-widest text-text-muted hover:border-primary/40 hover:text-primary transition-all">+ Add Domain</button>
                  </div>
               </div>
            </div>
         </div>

         {/* About Section */}
         <div id="about-section" className="space-y-8 scroll-mt-32">
           <div className="flex items-center gap-4 border-l-4 border-secondary pl-6 py-2">
              <h3 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Institutional Identity (About)</h3>
           </div>
           
           <div className="card p-10 space-y-10">
              <div className="grid md:grid-cols-2 gap-8">
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Identity Badge</label>
                    <input value={homepageForm.about.badge} onChange={(e) => updateAboutField("badge", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-secondary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Manifesto Title</label>
                    <input value={homepageForm.about.title} onChange={(e) => updateAboutField("title", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-secondary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                 </div>
              </div>

              <div className="space-y-2">
                 <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Philosophical Subtitle</label>
                 <textarea value={homepageForm.about.subtitle} onChange={(e) => updateAboutField("subtitle", e.target.value)} rows={3} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-secondary outline-none transition-all font-bold text-xs leading-relaxed" />
              </div>

              <div className="p-6 rounded-2xl bg-foundation border border-border space-y-6">
                 <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-3">Leadership &amp; Founder Portrait</h4>
                 <div className="grid md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Founder Name</label>
                       <input value={homepageForm.about.founderName || ""} onChange={(e) => updateAboutField("founderName", e.target.value)} placeholder="e.g. Mr. Alagie E. Suso" className="w-full px-6 py-4 bg-surface border border-border rounded-xl focus:border-secondary outline-none transition-all font-black text-xs tracking-wide" />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Founder Title / Role</label>
                       <input value={homepageForm.about.founderRole || ""} onChange={(e) => updateAboutField("founderRole", e.target.value)} placeholder="e.g. Founder & Principal Educator" className="w-full px-6 py-4 bg-surface border border-border rounded-xl focus:border-secondary outline-none transition-all font-bold text-xs" />
                    </div>
                 </div>
                 <ImageInput
                    label="Founder Hero Image URL or Upload"
                    value={homepageForm.about.founderImageUrl || ""}
                    onChange={(val) => updateAboutField("founderImageUrl", val)}
                    onFileChange={(file) => setFounderImageFile(file || null)}
                    placeholder="https://res.cloudinary.com/..."
                 />
              </div>

              <div className="space-y-6">
                 <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4">Operational Features</h4>
                 <div className="grid md:grid-cols-2 gap-6">
                    {homepageForm.about.features.map((feature, index) => (
                      <div key={index} className="p-6 rounded-2xl bg-foundation border border-border space-y-4 group/feature relative">
                         <div className="flex items-center justify-between">
                            <input value={feature.icon} onChange={(e) => updateAboutArrayField("features", index, "icon", e.target.value)} className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-center text-xl focus:border-secondary outline-none transition-all p-0" />
                            <button type="button" onClick={() => removeAboutArrayItem("features", index)} className="text-error text-[10px] font-black uppercase opacity-0 group-hover/feature:opacity-100 transition-opacity">Purge</button>
                         </div>
                         <input value={feature.title} onChange={(e) => updateAboutArrayField("features", index, "title", e.target.value)} className="w-full bg-transparent border-none focus:ring-0 font-black italic uppercase tracking-tightest text-sm p-0" />
                         <textarea value={feature.detail} onChange={(e) => updateAboutArrayField("features", index, "detail", e.target.value)} rows={2} className="w-full bg-transparent border-none focus:ring-0 font-bold text-xs p-0 text-text-muted" />
                      </div>
                    ))}
                    <button type="button" onClick={() => addAboutArrayItem("features", { title: "New Feature", detail: "", icon: "✨" })} className="p-6 border-2 border-dashed border-border rounded-2xl text-[9px] font-black uppercase tracking-widest text-text-muted hover:border-secondary/40 hover:text-secondary transition-all">+ Add Feature Element</button>
                 </div>
              </div>
           </div>
        </div>

        {/* Stats Section */}
        <div id="stats-section" className="space-y-8 scroll-mt-32">
           <div className="flex items-center gap-4 border-l-4 border-warning pl-6 py-2">
              <h3 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Institutional Metrics (Stats)</h3>
           </div>
           
           <div className="card p-10 space-y-8">
              <div className="flex items-center gap-4 mb-4">
                 <input type="checkbox" id="stats-visible" checked={homepageForm.statsVisible} onChange={(e) => setHomepageForm({...homepageForm, statsVisible: e.target.checked})} className="w-5 h-5 rounded-lg border-border bg-foundation text-primary" />
                 <label htmlFor="stats-visible" className="text-[10px] font-black uppercase tracking-widest text-text-primary">Activate Global Metrics</label>
              </div>
              <div className="grid md:grid-cols-4 gap-6">
                 {homepageForm.stats.map((stat, index) => (
                   <div key={index} className="p-6 rounded-2xl bg-foundation border border-border space-y-4 group/stat relative">
                      <div className="flex items-center justify-between">
                         <input value={stat.icon} onChange={(e) => updateStatsField(index, "icon", e.target.value)} className="w-10 h-10 rounded-lg bg-surface border border-border text-center text-xl outline-none p-0" />
                         <button type="button" onClick={() => removeStat(index)} className="text-error text-[9px] font-black uppercase opacity-0 group-hover/stat:opacity-100 transition-opacity">Purge</button>
                      </div>
                      <input value={stat.label} onChange={(e) => updateStatsField(index, "label", e.target.value)} className="w-full bg-transparent border-none focus:ring-0 font-black uppercase tracking-widest text-[9px] text-text-muted p-0" />
                      <input value={stat.value} onChange={(e) => updateStatsField(index, "value", e.target.value)} className="w-full bg-transparent border-none focus:ring-0 font-black italic text-xl p-0" />
                   </div>
                 ))}
                 <button type="button" onClick={addStat} className="p-6 border-2 border-dashed border-border rounded-2xl text-[9px] font-black uppercase tracking-widest text-text-muted hover:border-warning/40 hover:text-warning transition-all">+ Add Metric Node</button>
              </div>
           </div>
        </div>

        {/* Testimonials Section */}
        <div id="testimonials-section" className="space-y-8 scroll-mt-32">
           <div className="flex items-center gap-4 border-l-4 border-primary pl-6 py-2">
              <h3 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Success Stories (Testimonials)</h3>
           </div>
           
           <div className="card p-10 space-y-10">
              <div className="flex items-center gap-4">
                 <input type="checkbox" id="testimonials-visible" checked={homepageForm.testimonialsVisible} onChange={(e) => setHomepageForm({...homepageForm, testimonialsVisible: e.target.checked})} className="w-5 h-5 rounded-lg border-border bg-foundation text-primary" />
                 <label htmlFor="testimonials-visible" className="text-[10px] font-black uppercase tracking-widest text-text-primary">Activate Testimonials Section</label>
              </div>

              <div className="grid md:grid-cols-2 gap-8">
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Section Heading</label>
                    <input value={homepageForm.testimonialsHeading} onChange={(e) => setHomepageForm({...homepageForm, testimonialsHeading: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Section Subheading (Student stories Text)</label>
                    <input value={homepageForm.testimonialsSubheading} onChange={(e) => setHomepageForm({...homepageForm, testimonialsSubheading: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                 </div>
              </div>

              <div className="space-y-6">
                 <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4">Success Story Nodes</h4>
                 <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {homepageForm.testimonials.map((testimonial, index) => (
                      <div key={index} className="p-8 rounded-3xl bg-foundation border border-border space-y-6 group/testimonial relative">
                         <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                               <span className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center font-black text-xs italic">{index + 1}</span>
                               <input value={testimonial.name} onChange={(e) => updateTestimonialField(index, "name", e.target.value)} className="bg-transparent border-none focus:ring-0 font-black italic uppercase tracking-tightest text-sm p-0 w-full" placeholder="Student Name" />
                            </div>
                            <button type="button" onClick={() => removeTestimonial(index)} className="text-error text-[10px] font-black uppercase opacity-0 group-hover/testimonial:opacity-100 transition-opacity">Purge Node</button>
                         </div>
                         
                         <div className="space-y-2">
                            <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Student Role/Title</label>
                            <input value={testimonial.role} onChange={(e) => updateTestimonialField(index, "role", e.target.value)} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-black uppercase" />
                         </div>

                         <div className="space-y-2">
                            <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">The Story (Quote)</label>
                            <textarea value={testimonial.quote} onChange={(e) => updateTestimonialField(index, "quote", e.target.value)} rows={4} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-xs font-medium leading-relaxed" />
                         </div>

                         <div className="space-y-2">
                            <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Student Photo</label>
                            <ImageInput label="Student Photo" value={testimonial.photoUrl} onChange={(val) => updateTestimonialField(index, "photoUrl", val)} onFileChange={(file) => setTestimonialPhotoFiles((current) => ({ ...current, [index]: file }))} placeholder="Photo URL (Cloudinary, etc.)" />
                         </div>
                      </div>
                    ))}
                    <button type="button" onClick={addTestimonial} className="p-10 border-2 border-dashed border-border rounded-3xl text-[10px] font-black uppercase tracking-[0.2em] text-text-muted hover:border-primary/40 hover:text-primary transition-all">+ Inject Story Node</button>
                 </div>
              </div>
           </div>
        </div>

        {/* Student Stories Section */}
        <div id="stories-section" className="space-y-8 scroll-mt-32">
           <div className="flex items-center gap-4 border-l-4 border-primary pl-6 py-2">
              <h3 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Student Stories</h3>
           </div>
           
           <div className="card p-10 space-y-10">
              <div className="flex items-center gap-4">
                 <input type="checkbox" id="stories-visible" checked={homepageForm.studentStoriesVisible} onChange={(e) => setHomepageForm({...homepageForm, studentStoriesVisible: e.target.checked})} className="w-5 h-5 rounded-lg border-border bg-foundation text-primary" />
                 <label htmlFor="stories-visible" className="text-[10px] font-black uppercase tracking-widest text-text-primary">Activate Stories Projection</label>
              </div>

              <div className="grid md:grid-cols-2 gap-8">
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Section Heading</label>
                    <input value={homepageForm.studentStoriesHeading} onChange={(e) => setHomepageForm({...homepageForm, studentStoriesHeading: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Section Subheading</label>
                    <input value={homepageForm.studentStoriesSubheading} onChange={(e) => setHomepageForm({...homepageForm, studentStoriesSubheading: e.target.value})} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                 </div>
              </div>

              <div className="space-y-6">
                 <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4">Story Nodes</h4>
                 <div className="grid gap-6">
                    {homepageForm.studentStories.map((story, index) => (
                      <div key={index} className="p-8 rounded-3xl bg-foundation border border-border space-y-6 group/story relative">
                         <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                               <span className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center font-black text-xs italic">{index + 1}</span>
                               <input value={story.title} onChange={(e) => updateStudentStoryField(index, "title", e.target.value)} className="bg-transparent border-none focus:ring-0 font-black italic uppercase tracking-tightest text-sm p-0 w-full" placeholder="Story Title" />
                            </div>
                            <button type="button" onClick={() => removeStudentStory(index)} className="text-error text-[10px] font-black uppercase opacity-0 group-hover/story:opacity-100 transition-opacity">Decommission Node</button>
                         </div>
                         
                         <div className="grid md:grid-cols-2 gap-8">
                            <div className="space-y-4">
                               <div className="space-y-1">
                                  <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Author Identity</label>
                                  <input value={story.author} onChange={(e) => updateStudentStoryField(index, "author", e.target.value)} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-black uppercase" />
                               </div>
                               <div className="space-y-1">
                                  <ImageInput
                                     label="Visual Frame (Photo)"
                                     value={story.photoUrl}
                                     onChange={(val) => updateStudentStoryField(index, "photoUrl", val)}
                                     onFileChange={(file) => setStudentStoryPhotoFiles((current) => ({ ...current, [index]: file }))}
                                     placeholder="Story Photo URL"
                                  />
                               </div>
                               <div className="space-y-1">
                                  <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Motion Frame (Video URL)</label>
                                  <input value={story.videoUrl} onChange={(e) => updateStudentStoryField(index, "videoUrl", e.target.value)} className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-[10px] font-bold" />
                               </div>
                            </div>
                            <div className="space-y-2">
                               <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Story Content</label>
                               <textarea value={story.content} onChange={(e) => updateStudentStoryField(index, "content", e.target.value)} rows={6} className="w-full px-4 py-4 bg-surface border border-border rounded-xl text-[10px] font-bold" />
                            </div>
                         </div>
                      </div>
                    ))}
                    <button type="button" onClick={addStudentStory} className="py-6 border-2 border-dashed border-border rounded-3xl text-[10px] font-black uppercase tracking-[0.2em] text-text-muted hover:border-primary/40 hover:text-primary transition-all">+ Inject Story Node</button>
                 </div>
              </div>
           </div>
        </div>

        {/* Contact Section */}
        <div id="contact-section" className="space-y-8 scroll-mt-32">
           <div className="flex items-center gap-4 border-l-4 border-primary pl-6 py-2">
              <h3 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Communication Grid (Contact)</h3>
           </div>
           
           <div className="card p-10 space-y-10">
              <div className="grid md:grid-cols-2 gap-8">
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Grid Hero Title</label>
                    <input value={homepageForm.contact.heroTitle} onChange={(e) => updateContactField("heroTitle", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest" />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Uplink Email</label>
                    <input value={homepageForm.contact.email} onChange={(e) => updateContactField("email", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs italic" />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Phone Number</label>
                    <input value={homepageForm.contact.phone || ""} onChange={(e) => { updateContactField("phone", e.target.value); updateFooterField("phone", e.target.value); }} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs" placeholder="+220 872228142" />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">WhatsApp Number</label>
                    <input value={homepageForm.contact.whatsapp || ""} onChange={(e) => updateContactField("whatsapp", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs" placeholder="+220 872228142" />
                 </div>
                 <div className="space-y-2 md:col-span-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Location / Address</label>
                    <input value={(homepageForm.contact.location || "").replace(/\n/g, ", ")} onChange={(e) => { updateContactField("location", e.target.value); updateFooterField("address", e.target.value); }} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-xs" placeholder="Latrikunda Sabiji, Kanifing, The Gambia" />
                 </div>
              </div>

              <div className="space-y-6">
                 <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4">Signal Channels (Contact Cards)</h4>
                 <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {homepageForm.contact.cards.map((card, index) => (
                      <div key={index} className="p-6 rounded-2xl bg-foundation border border-border space-y-4 group/card relative">
                         <div className="flex items-center justify-between">
                            <input value={card.icon} onChange={(e) => updateContactCardField(index, "icon", e.target.value)} className="w-10 h-10 rounded-lg bg-surface border border-border text-center text-xl outline-none p-0" />
                            <button type="button" onClick={() => removeContactCard(index)} className="text-error text-[9px] font-black uppercase opacity-0 group-hover/card:opacity-100 transition-opacity">Kill Channel</button>
                         </div>
                         <input value={card.title} onChange={(e) => updateContactCardField(index, "title", e.target.value)} className="w-full bg-transparent border-none focus:ring-0 font-black italic uppercase tracking-tightest text-xs p-0" />
                         <textarea value={card.detail} onChange={(e) => updateContactCardField(index, "detail", e.target.value)} rows={2} className="w-full bg-transparent border-none focus:ring-0 font-bold text-[10px] text-text-muted p-0 leading-relaxed" />
                      </div>
                    ))}
                    <button type="button" onClick={addContactCard} className="p-6 border-2 border-dashed border-border rounded-2xl text-[9px] font-black uppercase tracking-widest text-text-muted hover:border-primary/40 hover:text-primary transition-all">+ Inject Channel Node</button>
                 </div>
              </div>
           </div>
        </div>

        {/* Footer Section */}
        <div id="footer-section" className="space-y-8 scroll-mt-32">
           <div className="flex items-center gap-4 border-l-4 border-text-primary pl-6 py-2">
              <h3 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Base Frame (Footer)</h3>
           </div>
           
           <div className="card p-10 space-y-10">
              <div className="grid md:grid-cols-2 gap-8">
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Copyright Signature</label>
                    <input value={homepageForm.footer.text} onChange={(e) => updateFooterField("text", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-[10px] uppercase italic" />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Support Endpoint (Email)</label>
                    <input value={homepageForm.footer.email} onChange={(e) => updateFooterField("email", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-[10px] italic" />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Support Phone</label>
                    <input value={homepageForm.footer.phone || ""} onChange={(e) => updateFooterField("phone", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-[10px]" placeholder="+220 872228142" />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Base Location</label>
                    <input value={homepageForm.footer.address} onChange={(e) => updateFooterField("address", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-[10px] italic" />
                 </div>
              </div>

              <div className="pt-6 border-t border-border space-y-5">
                 <div>
                    <h4 className="text-sm font-black uppercase tracking-wider text-text-primary">Official Social Media Links</h4>
                    <p className="text-xs text-text-muted mt-1">
                       Manage the TikTok, Facebook, and YouTube links shown in the website footer, Follow ESNEX homepage section, and Contact page.
                    </p>
                 </div>
                 <div className="grid md:grid-cols-3 gap-6">
                    {[
                      { key: "tiktok", label: "TikTok URL", placeholder: DEFAULT_SOCIAL_LINKS.tiktok },
                      { key: "facebook", label: "Facebook URL", placeholder: DEFAULT_SOCIAL_LINKS.facebook },
                      { key: "youtube", label: "YouTube URL", placeholder: DEFAULT_SOCIAL_LINKS.youtube },
                    ].map((field) => {
                      const currentUrl = homepageForm.footer?.social?.[field.key] || "";
                      const validLink = isSafeExternalUrl(currentUrl);
                      return (
                        <div key={field.key} className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor={`footer-social-${field.key}`}
                              className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1"
                            >
                              {field.label}
                            </label>
                            {validLink && (
                              <a
                                href={currentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] font-bold text-[#08B7B0] hover:underline"
                              >
                                Test link ↗
                              </a>
                            )}
                          </div>
                          <input
                            id={`footer-social-${field.key}`}
                            type="url"
                            value={currentUrl}
                            onChange={(e) => updateFooterSocialField(field.key, e.target.value)}
                            placeholder={field.placeholder}
                            className="w-full px-4 py-3 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all text-xs font-medium"
                          />
                        </div>
                      );
                    })}
                 </div>
              </div>
           </div>
        </div>

        {/* Save Sticky Bar */}
        <div className="sticky bottom-8 z-40 flex items-center justify-center">
           <div className="px-8 py-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex items-center justify-between gap-6 max-w-2xl w-full">
              <div>
                 <h4 className="text-sm font-bold text-[#082B59] dark:text-white">Save Homepage Content</h4>
                 <p className="text-xs text-slate-500">Updates are published immediately after saving.</p>
              </div>
              <button type="submit" className="btn-primary py-3 px-8 text-sm font-bold whitespace-nowrap">
                Save Changes
              </button>
           </div>
        </div>

        {message && (
          <div className={`fixed bottom-32 left-1/2 -translate-x-1/2 p-6 rounded-2xl border shadow-2xl animate-in fade-in slide-in-from-bottom-8 ${message.type === "success" ? "bg-success/5 border-success/20 text-success" : "bg-error/5 border-error/20 text-error"}`}>
             <p className="text-[10px] font-black uppercase tracking-widest italic flex items-center gap-3">
                <span>{message.type === "success" ? "✅" : "⚠️"}</span>
                {message.text}
             </p>
          </div>
        )}
      </form>
    </div>
  );
}

