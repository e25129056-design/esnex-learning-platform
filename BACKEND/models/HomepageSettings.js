const mongoose = require("mongoose");

const homepageSettingsSchema = new mongoose.Schema(
  {
    hero: {
      badge: { type: String, default: "Professional exam preparation" },
      title: { type: String, default: "ESNex Learning: Study smarter. Pass stronger." },
      subtitle: { type: String, default: "ESNex Learning is an all-in-one learning and assessment platform designed to help learners and organizations achieve excellence through innovative technology." },
      primaryCtaText: { type: String, default: "Get Started Free" },
      primaryCtaLink: { type: String, default: "/register" },
      secondaryCtaText: { type: String, default: "Explore Courses" },
      secondaryCtaLink: { type: String, default: "/courses" },
      imageUrl: { type: String, default: "" },
      backgroundType: { type: String, default: "image" },
      backgroundUrl: { type: String, default: "" },
    },
    heroSlides: [
      {
        tagline: { type: String, default: "" },
        title: { type: String, default: "" },
        titleHighlight: { type: String, default: "" },
        titleEnd: { type: String, default: "" },
        description: { type: String, default: "" },
        buttonText: { type: String, default: "" },
        imageUrl: { type: String, default: "" },
        videoUrl: { type: String, default: "" },
        durationSeconds: { type: Number, default: 7 },
      },
    ],
    statsVisible: { type: Boolean, default: true },
    stats: [
      {
        label: { type: String, required: true },
        value: { type: String, required: true },
      },
    ],
    popularCoursesVisible: { type: Boolean, default: true },
    popularCoursesHeading: { type: String, default: "Popular Content" },
    popularCoursesSubheading: { type: String, default: "Level up with Best-Sellers." },
    popularCourses: [
      {
        label: { type: String, default: "Popular" },
        title: { type: String, required: true },
        teacher: { type: String, default: "" },
        description: { type: String, default: "" },
        rating: { type: String, default: "4.8" },
        learners: { type: String, default: "1.2k" },
        level: { type: String, default: "Beginner" },
        lessons: { type: String, default: "10" },
        duration: { type: String, default: "8h 45m" },
        price: { type: String, default: "D2,000" },
        discount: { type: String, default: "" },
        featured: { type: Boolean, default: false },
        imageUrl: { type: String, default: "" },
        link: { type: String, default: "/courses" },
      },
    ],
    testimonialsVisible: { type: Boolean, default: true },
    testimonialsHeading: { type: String, default: "Success Stories" },
    testimonialsSubheading: { type: String, default: "What our students say." },
    testimonials: [
      {
        quote: { type: String, required: true },
        name: { type: String, required: true },
        role: { type: String, default: "Student" },
        photoUrl: { type: String, default: "" },
        approved: { type: Boolean, default: true },
        visible: { type: Boolean, default: true },
      },
    ],
    spaceLevelUpVisible: { type: Boolean, default: true },
    spaceLevelUpHeading: { type: String, default: "Space Level Up" },
    spaceLevelUpSubheading: { type: String, default: "Propel your progress with these featured tools." },
    spaceLevelUpItems: [
      {
        title: { type: String, required: true },
        description: { type: String, default: "" },
        icon: { type: String, default: "🚀" },
        link: { type: String, default: "" },
      },
    ],
    studentStoriesVisible: { type: Boolean, default: true },
    studentStoriesHeading: { type: String, default: "Student Stories" },
    studentStoriesSubheading: { type: String, default: "Real journeys from our community." },
    studentStories: [
      {
        title: { type: String, required: true },
        content: { type: String, required: true },
        author: { type: String, required: true },
        photoUrl: { type: String, default: "" },
        videoUrl: { type: String, default: "" },
      },
    ],
    faqVisible: { type: Boolean, default: true },
    faq: [
      {
        question: { type: String, default: "" },
        answer: { type: String, default: "" },
        visible: { type: Boolean, default: true },
      },
    ],
    categoriesVisible: { type: Boolean, default: true },
    categoriesHeading: { type: String, default: "Categories" },
    categoriesSubheading: { type: String, default: "Choose your path." },
    categories: [
      {
        title: { type: String, required: true },
        subtitle: { type: String, default: "" },
        link: { type: String, default: "/courses" },
        icon: { type: String, default: "📚" },
      },
    ],
    featuresVisible: { type: Boolean, default: true },
    featuresHeading: { type: String, default: "Smart Testing" },
    featuresSubheading: { type: String, default: "Real exam experience. Instantly." },
    featuresDescription: { type: String, default: "Our CBT engine mimics the actual WAEC environment, complete with timing, anti-cheat mechanisms, and immediate results." },
    features: [
      {
        title: { type: String, required: true },
        description: { type: String, default: "" },
        icon: { type: String, default: "📝" },
      },
    ],
    latestAssessmentsVisible: { type: Boolean, default: true },
    latestAssessments: [
      {
        title: { type: String, required: true },
        subject: { type: String, default: "General" },
        questions: { type: String, default: "50 Questions" },
        duration: { type: String, default: "60 mins" },
        difficulty: { type: String, default: "Medium" },
        link: { type: String, default: "/assessments" },
      },
    ],
    about: {
      badge: { type: String, default: "ABOUT ESNex Learning" },
      title: { type: String, default: "Empowering Students. Transforming Education." },
      subtitle: { type: String, default: "ESNex Learning is a modern online learning and assessment platform built to help students prepare for WAEC/WASSCE and other examinations." },
      founderName: { type: String, default: "Ebrima Sowe" },
      founderRole: { type: String, default: "Founder & Director — ESNEX Learning" },
      founderImageUrl: { type: String, default: "https://res.cloudinary.com/dl2uffxyl/image/upload/v1778113664/eboy_bkjhmd.png" },
      primaryCtaText: { type: String, default: "Explore Courses" },
      primaryCtaLink: { type: String, default: "/courses" },
      secondaryCtaText: { type: String, default: "Start Assessment" },
      secondaryCtaLink: { type: String, default: "/assessments" },
      badges: [
        {
          title: { type: String, default: "WAEC Standard CBT Platform" },
          icon: { type: String, default: "🛡️" },
        },
      ],
      missionVision: [
        {
          title: { type: String, default: "Our Mission" },
          text: { type: String, default: "To make quality education accessible and effective for every student through technology-driven learning and assessment solutions." },
          icon: { type: String, default: "🎯" },
        },
      ],
      features: [
        {
          title: { type: String, default: "CBT Assessments" },
          detail: { type: String, default: "WAEC/WASSCE style assessments with real exam simulation." },
          icon: { type: String, default: "📝" },
        },
      ],
      stats: [
        {
          value: { type: String, default: "2,350+" },
          label: { type: String, default: "Students" },
        },
      ],
    },
    contact: {
      heroTitle: { type: String, default: "We Would Love To Hear From You" },
      heroSubtitle: { type: String, default: "Have questions or need help? Reach out to us anytime, and our team will respond with fast, friendly support." },
      email: { type: String, default: "esnexhelpdesk@gmail.com" },
      phone: { type: String, default: "+220 872228142" },
      whatsapp: { type: String, default: "+220 872228142" },
      location: { type: String, default: "Latrikunda Sabiji, Kanifing, The Gambia" },
      supportHours: { type: String, default: "Monday – Saturday\n8:00 AM – 8:00 PM" },
      mapQuery: { type: String, default: "Latrikunda Sabiji, Kanifing, The Gambia" },
      cards: [
        {
          title: { type: String, default: "Email Us" },
          detail: { type: String, default: "esnexhelpdesk@gmail.com" },
          icon: { type: String, default: "✉️" },
          action: { type: String, default: "mailto:esnexhelpdesk@gmail.com" },
        },
      ],
      faqs: [
        {
          question: { type: String, default: "How do I enroll in a course?" },
          answer: { type: String, default: "Choose the course you want, click enroll, and complete the registration process. You can start learning immediately after enrollment." },
          visible: { type: Boolean, default: true },
        },
      ],
      social: {
        tiktok: { type: String, default: "https://www.tiktok.com/@esnextechnologies" },
        facebook: { type: String, default: "https://www.facebook.com/profile.php?id=61589329276676" },
        youtube: { type: String, default: "https://www.youtube.com/@esnexlearning" },
        twitter: { type: String, default: "" },
        linkedin: { type: String, default: "" },
      },
    },
    footer: {
      contactInfo: { type: String, default: "Support Center" },
      email: { type: String, default: "esnexhelpdesk@gmail.com" },
      phone: { type: String, default: "+220 872228142" },
      address: { type: String, default: "Latrikunda Sabiji, Kanifing, The Gambia" },
      social: {
        tiktok: { type: String, default: "https://www.tiktok.com/@esnextechnologies" },
        facebook: { type: String, default: "https://www.facebook.com/profile.php?id=61589329276676" },
        youtube: { type: String, default: "https://www.youtube.com/@esnexlearning" },
        twitter: { type: String, default: "" },
        linkedin: { type: String, default: "" },
      },
      text: { type: String, default: () => `© ${new Date().getFullYear()} ESNEX Learning. All rights reserved.` },
      logoUrl: { type: String, default: "" },
    },
  },
  { timestamps: true, strict: false }
);

module.exports = mongoose.model("HomepageSettings", homepageSettingsSchema);
