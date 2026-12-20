import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE_ORIGIN = "https://esnexlearning.netlify.app";
const DEFAULT_TITLE = "ESNEX Learning";
const DEFAULT_DESCRIPTION =
  "Prepare for WASSCE with ESNEX Learning. Access expert online courses, realistic practice assessments, performance analytics, and verified certificates.";
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-image.jpg`;

const PRIVATE_PREFIXES = [
  "/admin",
  "/dashboard",
  "/payment",
  "/assessment-payment",
  "/results",
  "/messages",
  "/progress",
  "/quizzes",
  "/quiz",
  "/assessment/",
  "/assessment-exam",
  "/student/",
  "/attempt/",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/certificate/",
  "/verify-certificate/",
];

const PUBLIC_PAGE_META = {
  "/": {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
  "/courses": {
    title: "Online Courses | ESNEX Learning",
    description:
      "Browse structured online courses for WASSCE preparation across Mathematics, English, Sciences, Humanities, and Commercial subjects on ESNEX Learning.",
  },
  "/assessments": {
    title: "WASSCE Assessments | ESNEX Learning",
    description:
      "Practice with realistic WASSCE-standard objective, theory, and oral assessments designed to sharpen exam readiness on ESNEX Learning.",
  },
  "/about": {
    title: "About | ESNEX Learning",
    description:
      "Learn how ESNEX Learning empowers secondary school students and learners across The Gambia with structured courses, assessments, and certificates.",
  },
  "/contact": {
    title: "Contact | ESNEX Learning",
    description:
      "Contact the ESNEX Learning team in Kanifing, The Gambia for student support, course enrollment help, and assessment inquiries.",
  },
};

function upsertMeta(selector, attributes) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement("meta");
    document.head.appendChild(el);
  }
  Object.entries(attributes).forEach(([key, value]) => {
    el.setAttribute(key, value);
  });
}

function upsertLink(rel, href) {
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

export function applyPageSeo({ title, description, canonicalPath, noindex = false, ogImage = DEFAULT_OG_IMAGE }) {
  if (typeof document === "undefined") return;

  const cleanPath =
    canonicalPath && canonicalPath !== "/"
      ? `/${canonicalPath.replace(/^\/+|\/+$/g, "")}`
      : "/";
  const canonicalUrl = cleanPath === "/" ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${cleanPath}`;

  document.title = title || DEFAULT_TITLE;
  upsertMeta('meta[name="description"]', {
    name: "description",
    content: description || DEFAULT_DESCRIPTION,
  });
  upsertMeta('meta[name="robots"]', {
    name: "robots",
    content: noindex ? "noindex, nofollow" : "index, follow",
  });
  upsertLink("canonical", canonicalUrl);

  upsertMeta('meta[property="og:url"]', { property: "og:url", content: canonicalUrl });
  upsertMeta('meta[property="og:title"]', { property: "og:title", content: title || DEFAULT_TITLE });
  upsertMeta('meta[property="og:description"]', {
    property: "og:description",
    content: description || DEFAULT_DESCRIPTION,
  });
  upsertMeta('meta[property="og:image"]', { property: "og:image", content: ogImage });

  upsertMeta('meta[name="twitter:title"]', { name: "twitter:title", content: title || DEFAULT_TITLE });
  upsertMeta('meta[name="twitter:description"]', {
    name: "twitter:description",
    content: description || DEFAULT_DESCRIPTION,
  });
  upsertMeta('meta[name="twitter:image"]', { name: "twitter:image", content: ogImage });
}

export default function SeoManager() {
  const { pathname } = useLocation();

  useEffect(() => {
    const normalizedPath = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
    const isPrivate = PRIVATE_PREFIXES.some(
      (prefix) => normalizedPath === prefix || normalizedPath.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`)
    );

    if (isPrivate) {
      applyPageSeo({
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
        canonicalPath: normalizedPath,
        noindex: true,
      });
      return;
    }

    const staticMeta = PUBLIC_PAGE_META[normalizedPath];
    if (staticMeta) {
      applyPageSeo({
        title: staticMeta.title,
        description: staticMeta.description,
        canonicalPath: normalizedPath,
        noindex: false,
      });
      return;
    }

    // Course detail routes (/course/:id or /courses/:id) stay indexable with canonical /courses/:id.
    const courseMatch = normalizedPath.match(/^\/courses?\/([^/]+)$/);
    if (courseMatch) {
      applyPageSeo({
        title: "Course Details | ESNEX Learning",
        description:
          "Explore course curriculum, WASSCE preparation lessons, and practice quizzes on ESNEX Learning.",
        canonicalPath: `/courses/${courseMatch[1]}`,
        noindex: false,
      });
      return;
    }

    // Unknown paths default to noindex to avoid thin/soft-404 indexing.
    applyPageSeo({
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      canonicalPath: normalizedPath,
      noindex: true,
    });
  }, [pathname]);

  return null;
}
