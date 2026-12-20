// Unique, accurate SEO metadata templates for ESNEX Learning subjects.
// Applied ONLY to real, published courses loaded on CourseDetail (never creates fake pages).

const SUBJECT_SEO_ENTRIES = [
  {
    key: "gambian civic education",
    matches: ["gambian civic education", "gambia civic"],
    label: "Gambian Civic Education",
    title: "Gambian Civic Education Course | WASSCE Prep – ESNEX Learning",
    description:
      "Study Gambian Civic Education online with ESNEX Learning. Explore citizenship, national values, rights, and WASSCE-style exam preparation in The Gambia.",
  },
  {
    key: "gambian government",
    matches: ["gambian government", "gambia government"],
    label: "Gambian Government",
    title: "Gambian Government Course | WASSCE Prep – ESNEX Learning",
    description:
      "Prepare for Gambian Government exams online with flexible lessons covering constitutional development, institutions, and WASSCE practice on ESNEX Learning.",
  },
  {
    key: "gambian history",
    matches: ["gambian history", "gambia history"],
    label: "Gambian History",
    title: "Gambian History Course | WASSCE Prep – ESNEX Learning",
    description:
      "Learn Gambian History online through structured lessons designed for secondary school students, private candidates, and WASSCE resit learners in The Gambia.",
  },
  {
    key: "gambian agriculture",
    matches: ["gambian agriculture", "gambia agriculture", "agricultural science", "agric"],
    label: "Gambian Agriculture",
    title: "Gambian Agriculture Course | WASSCE Prep – ESNEX Learning",
    description:
      "Master Gambian Agriculture and Agricultural Science online with practical WASSCE-aligned lessons on crop production, soil science, and animal husbandry.",
  },
  {
    key: "financial accounting",
    matches: ["financial accounting", "accounting", "bookkeeping"],
    label: "Financial Accounting",
    title: "Financial Accounting Course | WASSCE Prep – ESNEX Learning",
    description:
      "Build practical Financial Accounting skills online—covering ledgers, trial balances, and final accounts—for WASSCE and private candidates in The Gambia.",
  },
  {
    key: "cost accounting",
    matches: ["cost accounting"],
    label: "Cost Accounting",
    title: "Cost Accounting Course | WASSCE Prep – ESNEX Learning",
    description:
      "Study Cost Accounting online with structured lessons on costing methods, budgets, and variance analysis tailored for WASSCE and working learners in The Gambia.",
  },
  {
    key: "business management",
    matches: ["business management", "general business", "commerce"],
    label: "Business Management",
    title: "Business Management Course | WASSCE Prep – ESNEX Learning",
    description:
      "Prepare for Business Management with flexible online lessons covering management principles, trade, and exam practice for WASSCE and adult learners in The Gambia.",
  },
  {
    key: "civic education",
    matches: ["civic education", "civic"],
    label: "Civic Education",
    title: "Civic Education Course | WASSCE Prep – ESNEX Learning",
    description:
      "Learn Civic Education online with ESNEX Learning. Flexible lessons on citizenship, democracy, governance, and WASSCE-style exam preparation in The Gambia.",
  },
  {
    key: "english",
    matches: ["english language", "english", "oral english"],
    label: "English Language",
    title: "English Language Course | WASSCE Prep – ESNEX Learning",
    description:
      "Strengthen English grammar, comprehension, essay writing, and oral skills online with ESNEX Learning for school, private, and resit WASSCE candidates.",
  },
  {
    key: "mathematics",
    matches: ["mathematics", "maths", "math"],
    label: "Mathematics",
    title: "Mathematics Course | WASSCE Prep – ESNEX Learning",
    description:
      "Prepare for WASSCE Mathematics online with structured lessons in algebra, geometry, trigonometry, and statistics for students and private candidates in The Gambia.",
  },
  {
    key: "physics",
    matches: ["physics"],
    label: "Physics",
    title: "Physics Course | WASSCE Prep – ESNEX Learning",
    description:
      "Study Physics online with clear WASSCE-aligned lessons covering mechanics, waves, electricity, and optics for students and private candidates in The Gambia.",
  },
  {
    key: "chemistry",
    matches: ["chemistry"],
    label: "Chemistry",
    title: "Chemistry Course | WASSCE Prep – ESNEX Learning",
    description:
      "Master Chemistry online with structured lessons in atomic structure, bonding, reactions, and organic chemistry for WASSCE and resit learners in The Gambia.",
  },
  {
    key: "biology",
    matches: ["biology"],
    label: "Biology",
    title: "Biology Course | WASSCE Prep – ESNEX Learning",
    description:
      "Learn Biology online with ESNEX Learning through WASSCE-focused lessons covering cell biology, ecology, genetics, and human physiology for learners in The Gambia.",
  },
  {
    key: "science",
    matches: ["general science", "integrated science", "science"],
    label: "Science",
    title: "Science Course | WASSCE Prep – ESNEX Learning",
    description:
      "Explore General Science online with flexible lessons across foundational physics, chemistry, and biology concepts tailored for WASSCE learners in The Gambia.",
  },
  {
    key: "history",
    matches: ["history"],
    label: "History",
    title: "History Course | WASSCE Prep – ESNEX Learning",
    description:
      "Study West African and world History online with structured lessons and WASSCE-style exam preparation for secondary school and private candidates in The Gambia.",
  },
  {
    key: "government",
    matches: ["government"],
    label: "Government",
    title: "Government Course | WASSCE Prep – ESNEX Learning",
    description:
      "Prepare for Government exams online with flexible lessons on political systems, constitutions, and public administration for WASSCE students in The Gambia.",
  },
  {
    key: "economics",
    matches: ["economics"],
    label: "Economics",
    title: "Economics Course | WASSCE Prep – ESNEX Learning",
    description:
      "Understand Economics online with WASSCE-aligned lessons on demand, supply, markets, and national income for students, private candidates, and adult learners.",
  },
];

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function matchSubjectSeo(titleOrCategory = "") {
  const normalized = normalizeText(titleOrCategory);
  if (!normalized) return null;
  return (
    SUBJECT_SEO_ENTRIES.find((entry) =>
      entry.matches.some((kw) => normalized.includes(kw))
    ) || null
  );
}

export function buildCourseSeoMeta(course) {
  if (!course) {
    return {
      title: "Course Details | ESNEX Learning",
      description:
        "Explore structured course curriculum, WASSCE preparation lessons, and practice assessments on ESNEX Learning in The Gambia.",
    };
  }

  const courseTitle = String(course.title || "Course").trim();
  const matched =
    matchSubjectSeo(courseTitle) || matchSubjectSeo(course.category || "");

  const rawDesc = String(course.shortDescription || course.description || "")
    .replace(/\s+/g, " ")
    .trim();

  const title = matched
    ? matched.title
    : `${courseTitle} | Online Course – ESNEX Learning`;

  let description;
  if (rawDesc.length >= 90) {
    description =
      rawDesc.length > 158 ? `${rawDesc.slice(0, 155).trimEnd()}...` : rawDesc;
  } else if (matched) {
    description = matched.description;
  } else if (rawDesc) {
    const suffix =
      " Study online with flexible WASSCE-style preparation on ESNEX Learning in The Gambia.";
    const combined = `${rawDesc}${suffix}`;
    description =
      combined.length > 158
        ? `${combined.slice(0, 155).trimEnd()}...`
        : combined;
  } else {
    description = `Prepare for ${courseTitle} online with flexible lessons and WASSCE-style practice on ESNEX Learning in The Gambia.`;
  }

  return {
    title,
    description,
    subjectLabel: matched?.label || course.category || courseTitle,
  };
}

export function buildCatalogCategoryMeta(category = "") {
  const matched = matchSubjectSeo(category);
  if (!matched) {
    return {
      title: "Online Courses & WASSCE Subjects | ESNEX Learning",
      description:
        "Browse structured online courses for WASSCE candidates, private candidates, resit students, and working adults across The Gambia on ESNEX Learning.",
    };
  }
  return {
    title: `${matched.label} Courses | ESNEX Learning`,
    description: matched.description,
  };
}
