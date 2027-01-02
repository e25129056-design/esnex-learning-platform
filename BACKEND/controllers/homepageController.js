const path = require("path");
const fs = require("fs");
const { getModel, isMongoActive } = require("../config/adapter");
const connectDB = require("../config/db");

const getHomepageModel = () => getModel("HomepageSettings");
const HOMEPAGE_BACKUP_FILE = path.join(__dirname, "..", "collections", "homepage.json");

const DEFAULT_SOCIAL_LINKS = {
  tiktok: "https://www.tiktok.com/@esnextechnologies",
  facebook: "https://www.facebook.com/profile.php?id=61589329276676",
  youtube: "https://www.youtube.com/@esnexlearning",
};

const isSafeHttpUrl = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
};

const resolveSocialDefaults = (socialObj = {}, fallbackSocialObj = {}) => {
  const base = isPlainObject(socialObj) ? socialObj : {};
  const fb = isPlainObject(fallbackSocialObj) ? fallbackSocialObj : {};
  const pick = (key) => {
    const primary = String(base[key] || "").trim();
    if (primary && isSafeHttpUrl(primary)) return primary;
    const secondary = String(fb[key] || "").trim();
    if (secondary && isSafeHttpUrl(secondary)) return secondary;
    return DEFAULT_SOCIAL_LINKS[key] || "";
  };
  return {
    ...base,
    tiktok: pick("tiktok"),
    facebook: pick("facebook"),
    youtube: pick("youtube"),
  };
};

const isPlainObject = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date));

// Merge partial CMS updates with the canonical saved document. Arrays are
// replaced intentionally (including empty arrays), while omitted object fields
// remain unchanged so saving one CMS section cannot reset unrelated settings.
const mergeHomepageData = (existing, incoming) => {
  const base = isPlainObject(existing) ? existing : {};
  if (!isPlainObject(incoming)) return incoming;
  const result = { ...base };
  for (const [key, value] of Object.entries(incoming)) {
    if (isPlainObject(value)) {
      result[key] = mergeHomepageData(base[key], value);
    } else {
      result[key] = value;
    }
  }
  return result;
};

const parseJsonField = (value, fallback) => {
  if (typeof value !== "string") return value ?? fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const getHomepage = async (req, res) => {
  res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");

  try {
    const HomepageSettings = getHomepageModel();
    let homepage = null;

    try {
      if (typeof HomepageSettings.findOne === "function") {
        homepage = await HomepageSettings.findOne().sort({ updatedAt: -1 });
      }
    } catch (queryErr) {
      console.warn("Homepage query sort warning, retrying standard find:", queryErr.message);
      try {
        homepage = await HomepageSettings.findOne();
      } catch {}
    }

    if (!homepage) {
      let count = 0;
      try {
        if (typeof HomepageSettings.countDocuments === "function") {
          count = await HomepageSettings.countDocuments();
        }
      } catch {}

      if (count > 0) {
        try {
          homepage = await HomepageSettings.findOne();
        } catch {}
      }

      // First check if a saved disk backup exists in collections/homepage.json
      if (!homepage) {
        let diskBackup = null;
        try {
          if (fs.existsSync(HOMEPAGE_BACKUP_FILE)) {
            const raw = fs.readFileSync(HOMEPAGE_BACKUP_FILE, "utf8");
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && Object.keys(parsed).length > 0) {
              diskBackup = parsed;
            }
          }
        } catch (backupReadErr) {
          console.warn("Failed to inspect HOMEPAGE_BACKUP_FILE:", backupReadErr.message);
        }

        if (diskBackup) {
          try {
            const backupToSave = { ...diskBackup };
            delete backupToSave._id;
            backupToSave.updatedAt = new Date().toISOString();
            homepage = await HomepageSettings.create(backupToSave);
          } catch (createErr) {
            console.warn("Seeding from disk backup warning:", createErr.message);
            homepage = diskBackup;
          }
        }
      }

      // Only create defaults when collection AND backup file are genuinely missing and empty
      if (!homepage && count === 0) {
        homepage = await HomepageSettings.create({
        hero: {
          badge: "Professional exam preparation",
          title: "Learn. Assess. Succeed.",
          subtitle: "ESNex Learning is an all-in-one learning and assessment platform designed to help learners and organizations achieve excellence through innovative technology.",
          primaryCtaText: "Get Started Free",
          primaryCtaLink: "/register",
          secondaryCtaText: "Explore Courses",
          secondaryCtaLink: "/courses",
          imageUrl: "",
          backgroundType: "image",
          backgroundUrl: "",
        },
        statsVisible: true,
        stats: [
          { label: "Active Learners", value: "10K+" },
          { label: "Courses", value: "500+" },
          { label: "Assessments Taken", value: "50K+" },
          { label: "Success Rate", value: "95%" },
        ],
        popularCoursesVisible: true,
        popularCoursesHeading: "Popular Content",
        popularCoursesSubheading: "Level up with Best-Sellers.",
        popularCourses: [
          { label: "Bestseller", title: "Mastering WASSCE", teacher: "Mr. Bah", rating: "4.8", learners: "1.2k", level: "Beginner", lessons: "12", duration: "8h 45m", price: "D2,000", discount: "", featured: false, imageUrl: "" },
          { label: "Popular", title: "The Complete Guide", teacher: "Mr. Singhteh", rating: "4.7", learners: "1.8k", level: "Intermediate", lessons: "18", duration: "12h 30m", price: "D2,000", discount: "", featured: false, imageUrl: "" },
          { label: "New", title: "Script Essentials", teacher: "Mrs. Jallow", rating: "4.6", learners: "1.2k", level: "Beginner", lessons: "10", duration: "5h 15m", price: "D2,000", discount: "", featured: false, imageUrl: "" },
          { label: "Popular", title: "Fundamentals", teacher: "Mr. Drammeh", rating: "4.7", learners: "980", level: "Intermediate", lessons: "14", duration: "7h 20m", price: "D2,000", discount: "", featured: false, imageUrl: "" },
        ],
        testimonialsVisible: true,
        testimonialsHeading: "Success Stories",
        testimonialsSubheading: "What our students say.",
        testimonials: [
          { quote: "ESNex Learning has completely transformed the way I learn. The courses are well-structured and the assessments help me track my progress effectively.", name: "Priya S.", role: "Data Analyst", photoUrl: "", approved: true, visible: true },
          { quote: "The platform is intuitive, the content is top-notch, and the certificates helped me land my dream job.", name: "Rahul K.", role: "Software Developer", photoUrl: "", approved: true, visible: true },
          { quote: "I love the real-time analytics and the quality of assessments. Highly recommended for serious learners!", name: "Anita M.", role: "Student", photoUrl: "", approved: true, visible: true },
        ],
        spaceLevelUpVisible: true,
        spaceLevelUpHeading: "Space Level Up",
        spaceLevelUpSubheading: "Propel your progress with these featured tools.",
        spaceLevelUpItems: [
          { title: "Personalized Roadmap", description: "Get a tailored study plan based on your goals.", icon: "🚀", link: "/register" },
          { title: "Daily Challenges", description: "Stay sharp with quick, high-impact practice.", icon: "🎯", link: "/assessments" },
          { title: "Expert Support", description: "Connect with mentors to clear your doubts.", icon: "💡", link: "/contact" },
          { title: "Resource Library", description: "Access a vast collection of study materials.", icon: "📚", link: "/courses" },
        ],
        studentStoriesVisible: true,
        studentStoriesHeading: "Student Stories",
        studentStoriesSubheading: "Real journeys from our community.",
        studentStories: [
          { title: "Overcoming WASSCE Challenges", content: "ESNex provided the structure I needed to excel in my final exams. The mock tests were a game changer.", author: "Fatou S.", photoUrl: "", videoUrl: "" },
          { title: "From Beginner to Pro", content: "The English Mock exams were so helpful. I gained the confidence to speak fluently and pass my oral exams.", author: "Musa J.", photoUrl: "", videoUrl: "" },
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
          { title: "Mathematics", subtitle: "Build strong math skills.", link: "/courses?category=maths", icon: "🧮" },
          { title: "English", subtitle: "Grammar, literature & oral.", link: "/courses?category=english", icon: "✍️" },
        ],
        featuresVisible: true,
        featuresHeading: "Smart Testing",
        featuresSubheading: "Real exam experience. Instantly.",
        featuresDescription: "Our CBT engine mimics the actual WAEC environment, complete with timing, anti-cheat mechanisms, and immediate results.",
        features: [
          { title: "Exam-Focused", description: "Practice with questions modeled after real exams.", icon: "🎯" },
          { title: "Smart Analytics", description: "Track progress, identify gaps, and revise with confidence.", icon: "📈" },
          { title: "Secure Assessments", description: "Build skills with reliable, fair testing.", icon: "🛡️" },
          { title: "Certificates", description: "Earn recognitions that showcase achievement.", icon: "🏆" },
        ],
        latestAssessmentsVisible: true,
        latestAssessments: [
          { title: "WAEC Mock Exam", subject: "WAEC", questions: "80 Questions", duration: "120 mins", difficulty: "Hard", link: "/assessments" },
          { title: "Biology Practice Test", subject: "Biology", questions: "40 Questions", duration: "60 mins", difficulty: "Medium", link: "/assessments" },
          { title: "Mathematics Timed Quiz", subject: "Mathematics", questions: "30 Questions", duration: "45 mins", difficulty: "Medium", link: "/assessments" },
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
          social: { ...DEFAULT_SOCIAL_LINKS, twitter: "", linkedin: "" },
        },
        footer: {
          contactInfo: "Support Center",
          email: "esnexhelpdesk@gmail.com",
          phone: "+220 872228142",
          address: "Latrikunda Sabiji, Kanifing, The Gambia",
          social: { ...DEFAULT_SOCIAL_LINKS, twitter: "", linkedin: "" },
          text: `© ${new Date().getFullYear()} ESNEX Learning. All rights reserved.`,
          logoUrl: "",
        },
      });
    }
  }

    // Ensure about and contact fields exist
    if (!homepage.about) {
      homepage.about = {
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
          { title: "Our Vision", text: "To become Africa's leading digital education platform, setting the standard for online learning and examination preparation.", icon: "👁️" },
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
      };
    }

    if (!homepage.contact) {
      homepage.contact = {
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
        social: { ...DEFAULT_SOCIAL_LINKS, twitter: "", linkedin: "" },
      };
    }

    let homepageData = typeof homepage.toObject === "function" ? homepage.toObject() : homepage;

    const FOUNDER_DEFAULT_URL = "https://res.cloudinary.com/dl2uffxyl/image/upload/v1778113664/eboy_bkjhmd.png";
    const LEGACY_EMAIL_RE = /\b(?:support|info|no-reply|noreply)@esnex(?:learning)?\.com\b/gi;
    const upgradeLegacyEmailText = (val) => {
      if (typeof val !== "string" || !LEGACY_EMAIL_RE.test(val)) return val;
      const replaced = val.replace(LEGACY_EMAIL_RE, "esnexhelpdesk@gmail.com");
      if (replaced.includes("\n")) {
        return Array.from(new Set(replaced.split("\n").map((line) => line.trim()).filter(Boolean))).join("\n");
      }
      return replaced;
    };

    if (homepageData.footer && typeof homepageData.footer === "object") {
      homepageData.footer = {
        ...homepageData.footer,
        email: upgradeLegacyEmailText(homepageData.footer.email || "esnexhelpdesk@gmail.com"),
        social: resolveSocialDefaults(homepageData.footer.social, homepageData.contact?.social),
      };
    } else {
      homepageData.footer = {
        social: { ...DEFAULT_SOCIAL_LINKS },
      };
    }

    if (homepageData.contact && typeof homepageData.contact === "object") {
      const legacyPhones = new Set(["+220 123 4567", "+2201234567", "+232 76 123 456", "+23276123456"]);
      const legacyLocations = new Set([
        "brikama, west coast region, the gambia",
        "brikama, west coast region the gambia",
        "banjul, the gambia",
        "freetown, sierra leone",
      ]);
      const isLegacyPhone = (v) => {
        const s = String(v || "").trim().replace(/^\++/, "+");
        return !s || legacyPhones.has(s) || legacyPhones.has(s.replace(/\s+/g, ""));
      };
      const isLegacyLocation = (v) => {
        const s = String(v || "").replace(/\r?\n+/g, ", ").replace(/\s+,/g, ",").trim().toLowerCase();
        return !s || legacyLocations.has(s);
      };

      const cards = Array.isArray(homepageData.contact.cards)
        ? homepageData.contact.cards.map((card) => {
            const detail = upgradeLegacyEmailText(card?.detail).replace(/\+\+220/g, "+220");
            const action = upgradeLegacyEmailText(card?.action);
            return { ...card, detail, action };
          })
        : homepageData.contact.cards;

      const findCardDetail = (kws) => {
        if (!Array.isArray(cards)) return "";
        const found = cards.find((c) => kws.some((k) => String(c?.title || "").toLowerCase().includes(k)));
        return String(found?.detail || "").trim();
      };

      const cardPhone = findCardDetail(["call", "phone"]).split(/\r?\n/)[0]?.trim().replace(/^\++/, "+") || "";
      const cardWhatsapp = findCardDetail(["whatsapp"]).split(/\r?\n/)[0]?.trim().replace(/^\++/, "+") || "";
      const cardLocation = findCardDetail(["location", "address"]).replace(/\r?\n+/g, ", ").trim();

      const resolvedPhone = !isLegacyPhone(homepageData.contact.phone)
        ? String(homepageData.contact.phone).trim().replace(/^\++/, "+")
        : cardPhone || homepageData.contact.phone || "+220 872228142";
      const resolvedWhatsapp = !isLegacyPhone(homepageData.contact.whatsapp)
        ? String(homepageData.contact.whatsapp).trim().replace(/^\++/, "+")
        : cardWhatsapp || resolvedPhone || "+220 872228142";
      const resolvedLocation = !isLegacyLocation(homepageData.contact.location)
        ? homepageData.contact.location
        : cardLocation || homepageData.contact.location || "Latrikunda Sabiji, Kanifing, The Gambia";

      // Ensure card tel:/wa.me actions match normalized numbers if they still point to legacy numbers
      const syncedCards = Array.isArray(cards)
        ? cards.map((card) => {
            const title = String(card?.title || "").toLowerCase();
            if (title.includes("call") || title.includes("phone")) {
              const digits = resolvedPhone.replace(/\D/g, "");
              if (digits && /2201234567|23276123456/.test(String(card?.action || ""))) {
                return { ...card, action: `tel:+${digits}` };
              }
            }
            if (title.includes("whatsapp")) {
              const digits = resolvedWhatsapp.replace(/\D/g, "");
              if (digits && /2201234567|23276123456/.test(String(card?.action || ""))) {
                return { ...card, action: `https://wa.me/${digits}` };
              }
            }
            return card;
          })
        : cards;

      homepageData.contact = {
        ...homepageData.contact,
        email: upgradeLegacyEmailText(homepageData.contact.email || "esnexhelpdesk@gmail.com"),
        phone: resolvedPhone,
        whatsapp: resolvedWhatsapp,
        location: resolvedLocation,
        cards: syncedCards,
        social: resolveSocialDefaults(homepageData.contact.social, homepageData.footer?.social),
      };

      if (homepageData.footer && typeof homepageData.footer === "object") {
        if (isLegacyPhone(homepageData.footer.phone) && !isLegacyPhone(resolvedPhone)) {
          homepageData.footer.phone = resolvedPhone;
        }
        if (isLegacyLocation(homepageData.footer.address) && !isLegacyLocation(resolvedLocation)) {
          homepageData.footer.address = String(resolvedLocation).replace(/\r?\n+/g, ", ").trim();
        }
      }
    }

    if (homepageData.about && typeof homepageData.about === "object") {
      if (!homepageData.about.founderImageUrl) {
        homepageData.about = {
          ...homepageData.about,
          founderImageUrl: FOUNDER_DEFAULT_URL,
        };
      }
    }

    // Ensure hero and heroSlides[0] stay synchronized
    if (homepageData.hero && Array.isArray(homepageData.heroSlides) && homepageData.heroSlides.length > 0) {
      if (homepageData.hero.title && !homepageData.heroSlides[0].title) {
        homepageData.heroSlides[0].title = homepageData.hero.title;
      }
      if (homepageData.hero.badge && !homepageData.heroSlides[0].tagline) {
        homepageData.heroSlides[0].tagline = homepageData.hero.badge;
      }
    } else if (homepageData.hero && (!homepageData.heroSlides || homepageData.heroSlides.length === 0)) {
      homepageData.heroSlides = [{
        tagline: homepageData.hero.badge || "Professional exam preparation",
        title: homepageData.hero.title || "Learn. Assess. Succeed.",
        titleHighlight: "",
        titleEnd: "",
        description: homepageData.hero.subtitle || "ESNex Learning is an all-in-one learning and assessment platform.",
        buttonText: homepageData.hero.primaryCtaText || "Get Started Free",
        imageUrl: homepageData.hero.imageUrl || "",
        videoUrl: homepageData.hero.backgroundType === "video" ? homepageData.hero.backgroundUrl || "" : "",
        durationSeconds: 7,
      }];
    }

    res.json({ homepage: homepageData });
  } catch (error) {
    console.error("Homepage load error", error);
    res.status(500).json({ message: "Unable to load homepage settings." });
  }
};

let lastReconnectAttempt = 0;

const updateHomepage = async (req, res) => {
  res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");

  try {
    if (!req.body || !req.body.homepage) {
      return res.status(400).json({ message: "Invalid request: Homepage configuration data is required." });
    }

    const homepagePayload = parseJsonField(req.body.homepage, null);
    if (!homepagePayload || typeof homepagePayload !== "object") {
      return res.status(400).json({ message: "Invalid request: Homepage payload must be valid JSON." });
    }

    // Verify persistent database availability
    const hasMongoConfig = Boolean(process.env.MONGODB_URI || process.env.MONGO_URI);
    const requirePersistent = process.env.NODE_ENV === "production" || process.env.REQUIRE_PERSISTENT_DB === "true";

    if (!isMongoActive() && hasMongoConfig && Date.now() - lastReconnectAttempt > 15000 && process.env.NODE_ENV !== "test") {
      lastReconnectAttempt = Date.now();
      try {
        await connectDB();
      } catch (connErr) {
        console.warn("Emergency DB reconnect failed during updateHomepage:", connErr.message);
      }
    }

    const mongoOnline = isMongoActive();
    if (requirePersistent && !mongoOnline) {
      return res.status(503).json({
        message: "Persistent database (MongoDB) is currently unavailable. Your changes have not been saved to avoid data loss. Please ensure MongoDB is connected and retry.",
      });
    }

    const HomepageSettings = getHomepageModel();

    // Read the current canonical document before composing the update. MongoDB
    // replaces nested objects supplied to $set, so merge nested objects first
    // to preserve fields omitted by partial CMS forms.
    let existing = null;
    try {
      if (typeof HomepageSettings.findOne === "function") {
        existing = await HomepageSettings.findOne().sort({ updatedAt: -1 });
      }
    } catch {
      try { existing = await HomepageSettings.findOne(); } catch {}
    }
    const existingData = existing && typeof existing.toObject === "function"
      ? existing.toObject()
      : (existing || {});

    const files = req.files || [];
    const imageMap = {};
    files.forEach((file) => {
      imageMap[file.fieldname] = `/uploads/homepage/${file.filename}`;
    });

    const uploadedHeroImage = imageMap.heroImage || "";
    const uploadedSlide0Image = imageMap["heroSlideImage-0"] || "";
    const incomingSlide0HasImage =
      Array.isArray(homepagePayload?.heroSlides) &&
      homepagePayload.heroSlides[0] &&
      Object.prototype.hasOwnProperty.call(homepagePayload.heroSlides[0], "imageUrl");
    const incomingHeroHasImage =
      homepagePayload?.hero &&
      Object.prototype.hasOwnProperty.call(homepagePayload.hero, "imageUrl");

    // Validate social media URLs before merging/saving
    for (const sectionName of ["footer", "contact"]) {
      const socialInput = homepagePayload?.[sectionName]?.social;
      if (isPlainObject(socialInput)) {
        for (const key of ["tiktok", "facebook", "youtube"]) {
          if (Object.prototype.hasOwnProperty.call(socialInput, key)) {
            const candidate = String(socialInput[key] ?? "").trim();
            if (candidate && !isSafeHttpUrl(candidate)) {
              return res.status(400).json({
                message: `Invalid ${key} URL. Please enter a full http:// or https:// link.`,
              });
            }
          }
        }
      }
    }

    const mergedData = mergeHomepageData(existingData, homepagePayload || {});
    if (isPlainObject(homepagePayload?.footer?.social)) {
      const normalizedSocial = {};
      for (const key of ["tiktok", "facebook", "youtube"]) {
        if (Object.prototype.hasOwnProperty.call(homepagePayload.footer.social, key)) {
          normalizedSocial[key] = String(homepagePayload.footer.social[key] ?? "").trim();
        }
      }
      mergedData.footer = {
        ...(mergedData.footer || {}),
        social: { ...(mergedData.footer?.social || {}), ...normalizedSocial },
      };
      mergedData.contact = {
        ...(mergedData.contact || {}),
        social: { ...(mergedData.contact?.social || {}), ...normalizedSocial },
      };
    }
    mergedData.hero = {
      ...(mergedData.hero || {}),
      ...(uploadedHeroImage ? { imageUrl: uploadedHeroImage } : {}),
    };
    if (imageMap.founderImage) {
      mergedData.about = {
        ...(mergedData.about || {}),
        founderImageUrl: imageMap.founderImage,
      };
    }

    if (Array.isArray(mergedData.heroSlides)) {
      mergedData.heroSlides = mergedData.heroSlides.map((slide, index) => ({
        ...slide,
        imageUrl: imageMap[`heroSlideImage-${index}`] ?? slide.imageUrl ?? "",
        videoUrl: slide.videoUrl || slide.video || "",
      }));
    }

    // Determine canonical Slide 1 hero image (upload > newly edited Slide 1 imageUrl > newly edited hero.imageUrl)
    let canonicalHeroImage = "";
    if (uploadedSlide0Image || uploadedHeroImage) {
      canonicalHeroImage = uploadedSlide0Image || uploadedHeroImage;
    } else if (incomingSlide0HasImage) {
      const incomingSlide0Url = String(homepagePayload.heroSlides[0].imageUrl || "").trim();
      const existingSlide0Url = String(existingData.heroSlides?.[0]?.imageUrl || "").trim();
      const incomingHeroUrl = incomingHeroHasImage
        ? String(homepagePayload.hero.imageUrl || "").trim()
        : "";
      const existingHeroUrl = String(existingData.hero?.imageUrl || "").trim();

      if (incomingSlide0Url !== existingSlide0Url || !incomingHeroHasImage || incomingHeroUrl === existingHeroUrl) {
        canonicalHeroImage = incomingSlide0Url;
      } else {
        canonicalHeroImage = incomingHeroUrl;
      }
    } else if (incomingHeroHasImage) {
      canonicalHeroImage = String(homepagePayload.hero.imageUrl || "").trim();
    } else {
      canonicalHeroImage =
        mergedData.heroSlides?.[0]?.imageUrl || mergedData.hero?.imageUrl || "";
    }

    // Keep hero and heroSlides[0] symmetrically synchronized
    if (mergedData.hero) {
      mergedData.hero.imageUrl = canonicalHeroImage;
      if (!Array.isArray(mergedData.heroSlides) || mergedData.heroSlides.length === 0) {
        mergedData.heroSlides = [{
          tagline: mergedData.hero.badge || "Professional exam preparation",
          title: mergedData.hero.title || "Learn. Assess. Succeed.",
          titleHighlight: "",
          titleEnd: "",
          description: mergedData.hero.subtitle || "",
          buttonText: mergedData.hero.primaryCtaText || "Get Started Free",
          imageUrl: canonicalHeroImage,
          videoUrl: mergedData.hero.backgroundType === "video" ? mergedData.hero.backgroundUrl || "" : "",
          durationSeconds: 7,
        }];
      } else {
        if (mergedData.hero.title) mergedData.heroSlides[0].title = mergedData.hero.title;
        if (mergedData.hero.badge) mergedData.heroSlides[0].tagline = mergedData.hero.badge;
        if (mergedData.hero.subtitle) mergedData.heroSlides[0].description = mergedData.hero.subtitle;
        mergedData.heroSlides[0].imageUrl = canonicalHeroImage;
      }
    }

    if (Array.isArray(homepagePayload.popularCourses)) {
      mergedData.popularCourses = homepagePayload.popularCourses.map((course, index) => ({
        ...course,
        imageUrl: imageMap[`courseImage-${index}`] || course.imageUrl || "",
      }));
    }

    if (Array.isArray(homepagePayload.testimonials)) {
      mergedData.testimonials = homepagePayload.testimonials.map((testimonial, index) => ({
        ...testimonial,
        photoUrl: imageMap[`testimonialPhoto-${index}`] || testimonial.photoUrl || "",
      }));
    }

    if (Array.isArray(homepagePayload.studentStories)) {
      mergedData.studentStories = homepagePayload.studentStories.map((story, index) => ({
        ...story,
        photoUrl: imageMap[`studentStoryPhoto-${index}`] || story.photoUrl || "",
      }));
    }

    // Sanitize mergedData to ensure no immutable fields or stale timestamps
    delete mergedData._id;
    delete mergedData.__v;
    delete mergedData.createdAt;
    mergedData.updatedAt = new Date().toISOString();

    // Single canonical document: update the existing record or upsert once.
    const filter = existing && existing._id ? { _id: existing._id } : {};

    let homepage = null;
    try {
      homepage = await HomepageSettings.findOneAndUpdate(filter, { $set: mergedData }, {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      });
    } catch (upsertErr) {
      console.warn("findOneAndUpdate with $set failed, retrying plain update:", upsertErr.message);
      homepage = await HomepageSettings.findOneAndUpdate(filter, mergedData, {
        new: true,
        upsert: true,
      });
    }

    if (!homepage && existing) {
      try {
        homepage = await HomepageSettings.findByIdAndUpdate(existing._id, { $set: mergedData }, { new: true });
      } catch {}
    }

    if (!homepage) {
      homepage = await HomepageSettings.create(mergedData);
    }

    if (!homepage) {
      return res.status(500).json({ message: "Failed to persist homepage settings in database." });
    }

    // Prune any duplicate homepage documents to guarantee singleton persistence
    if (homepage._id && typeof HomepageSettings.deleteMany === "function") {
      try {
        await HomepageSettings.deleteMany({ _id: { $ne: homepage._id } });
      } catch {}
    }

    const savedData = typeof homepage.toObject === "function" ? homepage.toObject() : homepage;

    // Persist a disk backup to collections/homepage.json as secondary safety fallback
    try {
      fs.mkdirSync(path.dirname(HOMEPAGE_BACKUP_FILE), { recursive: true });
      fs.writeFileSync(HOMEPAGE_BACKUP_FILE, JSON.stringify(savedData, null, 2), "utf8");
    } catch (fsErr) {
      console.warn("Secondary file backup non-fatal warning:", fsErr.message);
    }

    return res.json({ homepage: savedData });
  } catch (error) {
    console.error("Homepage update error", error);
    return res.status(500).json({ message: "Unable to update homepage settings: " + (error.message || "Database error") });
  }
};

module.exports = {
  getHomepage,
  updateHomepage,
};
