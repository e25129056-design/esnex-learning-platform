import heroImg from "../assets/hero.png";
import englishImg from "../assets/images/english.webp";
import mathsImg from "../assets/images/maths.webp";
import scienceImg from "../assets/images/science.webp";
import physicsImg from "../assets/images/physics.webp";
import chemistryImg from "../assets/images/chemistry.webp";
import agricImg from "../assets/images/agric.webp";
import bmImg from "../assets/images/bm.webp";
import civicImg from "../assets/images/civic.webp";
import costAccountingImg from "../assets/images/cost-accounting.webp";
import financialImg from "../assets/images/financial.webp";
import governmentImg from "../assets/images/government.webp";
import historyImg from "../assets/images/history.webp";
import ictImg from "../assets/images/ict_computer_lab_1798851081962.jpg";
import { resolveApiBase } from "../api/apiBase";

export const HERO_DEFAULT_IMAGE = heroImg;
export const FOUNDER_DEFAULT_IMAGE =
  "https://res.cloudinary.com/dl2uffxyl/image/upload/v1778113664/eboy_bkjhmd.png";

export const SUBJECT_CATEGORIES = [
  "English",
  "Mathematics",
  "Science",
  "Physics",
  "Chemistry",
  "Biology",
  "Agricultural Science",
  "Commerce",
  "Economics",
  "Financial Accounting",
  "Cost Accounting",
  "Government",
  "History",
  "Civic Education",
  "Literature-in-English",
  "Geography",
  "Computer Science / IT",
  "Marketing",
  "General Business",
];

const SUBJECT_META = [
  {
    match: ["english", "grammar", "literature", "oral"],
    image: englishImg,
    gradient: "from-[#1D4ED8] to-[#082B59]",
    badgeBg: "bg-[#1D4ED8]/10 text-[#1D4ED8]",
    accent: "#1D4ED8",
    shortDesc: "Grammar, Essay & Oral",
  },
  {
    match: ["math", "algebra", "geometry", "calculus", "trigonometry"],
    image: mathsImg,
    gradient: "from-[#16A34A] to-[#0F766E]",
    badgeBg: "bg-[#16A34A]/10 text-[#15803D]",
    accent: "#16A34A",
    shortDesc: "Algebra, Geometry & Stats",
  },
  {
    match: ["biology", "science", "general science"],
    image: scienceImg,
    gradient: "from-[#6D28D9] to-[#4C1D95]",
    badgeBg: "bg-[#6D28D9]/10 text-[#6D28D9]",
    accent: "#6D28D9",
    shortDesc: "Life & General Sciences",
  },
  {
    match: ["physics", "mechanics", "optics"],
    image: physicsImg,
    gradient: "from-[#F59E0B] to-[#D97706]",
    badgeBg: "bg-[#D97706]/10 text-[#B45309]",
    accent: "#D97706",
    shortDesc: "Mechanics, Waves & Energy",
  },
  {
    match: ["chemistry", "organic", "inorganic"],
    image: chemistryImg,
    gradient: "from-[#08B7B0] to-[#0E7490]",
    badgeBg: "bg-[#08B7B0]/10 text-[#0F766E]",
    accent: "#08B7B0",
    shortDesc: "Organic & Physical Chemistry",
  },
  {
    match: ["agric", "agriculture"],
    image: agricImg,
    gradient: "from-[#15803D] to-[#166534]",
    badgeBg: "bg-[#15803D]/10 text-[#15803D]",
    accent: "#15803D",
    shortDesc: "Crop & Animal Husbandry",
  },
  {
    match: ["financial", "accounting", "account", "bookkeeping"],
    image: financialImg,
    gradient: "from-[#082B59] to-[#0E4D92]",
    badgeBg: "bg-[#082B59]/10 text-[#082B59]",
    accent: "#082B59",
    shortDesc: "Ledgers, Balance Sheets & Audit",
  },
  {
    match: ["cost"],
    image: costAccountingImg,
    gradient: "from-[#0284C7] to-[#0369A1]",
    badgeBg: "bg-[#0284C7]/10 text-[#0369A1]",
    accent: "#0284C7",
    shortDesc: "Costing, Budgets & Variance",
  },
  {
    match: ["commerce", "business", "marketing", "economics", "bm"],
    image: bmImg,
    gradient: "from-[#0F766E] to-[#115E59]",
    badgeBg: "bg-[#0F766E]/10 text-[#0F766E]",
    accent: "#0F766E",
    shortDesc: "Trade, Markets & Management",
  },
  {
    match: ["government", "politics"],
    image: governmentImg,
    gradient: "from-[#3730A3] to-[#1E1B4B]",
    badgeBg: "bg-[#3730A3]/10 text-[#3730A3]",
    accent: "#3730A3",
    shortDesc: "Constitutions & Public Policy",
  },
  {
    match: ["history"],
    image: historyImg,
    gradient: "from-[#9A3412] to-[#7C2D12]",
    badgeBg: "bg-[#9A3412]/10 text-[#9A3412]",
    accent: "#9A3412",
    shortDesc: "West African & World History",
  },
  {
    match: ["ict", "information", "computer", "data processing", "software", "programming", "it"],
    image: ictImg,
    gradient: "from-[#0E7490] to-[#082B59]",
    badgeBg: "bg-[#08B7B0]/10 text-[#0F766E]",
    accent: "#08B7B0",
    shortDesc: "Computing, Networks & Software",
  },
  {
    match: ["civic", "geography"],
    image: civicImg,
    gradient: "from-[#0369A1] to-[#082B59]",
    badgeBg: "bg-[#0369A1]/10 text-[#0369A1]",
    accent: "#0369A1",
    shortDesc: "Citizenship & Core Foundations",
  },
];

export function getSubjectMeta(subjectOrTitle = "") {
  const normalized = String(subjectOrTitle || "").toLowerCase();
  const found = SUBJECT_META.find((entry) =>
    entry.match.some((kw) => normalized.includes(kw))
  );
  return (
    found || {
      image: scienceImg,
      gradient: "from-[#082B59] to-[#0E3D7A]",
      badgeBg: "bg-[#082B59]/10 text-[#082B59]",
      accent: "#082B59",
      shortDesc: "Structured Curriculum",
    }
  );
}

export function resolveMediaUrl(url, fallback = heroImg) {
  const raw = String(url || "").trim();
  if (!raw || raw.includes("images.unsplash.com") || raw.includes("res.cloudinary.com/demo")) {
    return fallback;
  }
  if (/^https?:\/\//i.test(raw) || raw.startsWith("data:") || raw.startsWith("blob:")) {
    return raw;
  }
  const apiBase = resolveApiBase();
  const serverOrigin = apiBase.startsWith("http") ? apiBase.replace(/\/api\/?$/, "") : "";
  if (raw.startsWith("/")) {
    return `${serverOrigin}${raw}`;
  }
  return `${serverOrigin}/${raw}`;
}

export function formatDalasi(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return "Free";
  return `D${num.toLocaleString("en-US")}`;
}
