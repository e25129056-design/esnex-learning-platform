import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE_ORIGIN = "https://esnexlearning.netlify.app";
const DEFAULT_TITLE =
  "ESNEX Learning | Online Courses and WASSCE Preparation in The Gambia";
const DEFAULT_DESCRIPTION =
  "Flexible online courses and WASSCE-style exam preparation in The Gambia for school, private, and resit students, plus working adults on ESNEX Learning.";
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
  "/certificate",
  "/verify-certificate",
];

const PUBLIC_PAGE_META = {
  "/": {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
  "/courses": {
    title: "Online Courses & WASSCE Subjects | ESNEX Learning",
    description:
      "Browse structured online courses for WASSCE candidates, private candidates, resit students, and working adults across The Gambia on ESNEX Learning.",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Courses", path: "/courses" },
    ],
  },
  "/assessments": {
    title: "WASSCE & Practice Assessments | ESNEX Learning",
    description:
      "Prepare with timed WASSCE-style objective, theory, and oral practice assessments for secondary school and private candidates in The Gambia.",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Assessments", path: "/assessments" },
    ],
  },
  "/about": {
    title: "About ESNEX Learning | ESNEX Technologies in The Gambia",
    description:
      "Learn how ESNEX Technologies built ESNEX Learning to help students, private WASSCE candidates, resit learners, and working adults in The Gambia succeed online.",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "About", path: "/about" },
    ],
  },
  "/contact": {
    title: "Contact ESNEX Learning | Student Support in The Gambia",
    description:
      "Contact the ESNEX Learning team in Latrikunda Sabiji, Kanifing, The Gambia for course enrollment guidance, WASSCE prep inquiries, and student support.",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Contact", path: "/contact" },
    ],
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

export function setDynamicJsonLd(id, data) {
  if (typeof document === "undefined") return;
  const scriptId = `esnex-jsonld-${id}`;
  let el = document.getElementById(scriptId);
  if (!data) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("script");
    el.id = scriptId;
    el.type = "application/ld+json";
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

export function clearDynamicJsonLd(id) {
  if (typeof document === "undefined") return;
  const el = document.getElementById(`esnex-jsonld-${id}`);
  if (el) el.remove();
}

export function buildBreadcrumbJsonLd(items = []) {
  if (!Array.isArray(items) || items.length < 2) return null;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => {
      const cleanPath =
        item.path && item.path !== "/"
          ? `/${item.path.replace(/^\/+|\/+$/g, "")}`
          : "/";
      return {
        "@type": "ListItem",
        position: idx + 1,
        name: item.name,
        item: cleanPath === "/" ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${cleanPath}`,
      };
    }),
  };
}

export function applyPageSeo({
  title,
  description,
  canonicalPath,
  noindex = false,
  ogImage = DEFAULT_OG_IMAGE,
  ogType = "website",
}) {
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

  upsertMeta('meta[property="og:type"]', { property: "og:type", content: ogType });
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
      (prefix) =>
        normalizedPath === prefix ||
        normalizedPath.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`)
    );

    if (isPrivate) {
      clearDynamicJsonLd("breadcrumb");
      clearDynamicJsonLd("course");
      applyPageSeo({
        title: "ESNEX Learning",
        description: DEFAULT_DESCRIPTION,
        canonicalPath: normalizedPath,
        noindex: true,
      });
      return;
    }

    const staticMeta = PUBLIC_PAGE_META[normalizedPath];
    if (staticMeta) {
      clearDynamicJsonLd("course");
      setDynamicJsonLd(
        "breadcrumb",
        staticMeta.breadcrumbs ? buildBreadcrumbJsonLd(staticMeta.breadcrumbs) : null
      );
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
          "Explore course curriculum, WASSCE preparation lessons, and practice assessments on ESNEX Learning in The Gambia.",
        canonicalPath: `/courses/${courseMatch[1]}`,
        noindex: false,
      });
      return;
    }

    // Unknown paths default to noindex to avoid thin/soft-404 indexing.
    clearDynamicJsonLd("breadcrumb");
    clearDynamicJsonLd("course");
    applyPageSeo({
      title: "ESNEX Learning",
      description: DEFAULT_DESCRIPTION,
      canonicalPath: normalizedPath,
      noindex: true,
    });
  }, [pathname]);

  return null;
}
