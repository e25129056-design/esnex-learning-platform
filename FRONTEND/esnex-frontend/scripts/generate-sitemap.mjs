import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ORIGIN = "https://esnexlearning.netlify.app";
const API_BASE = String(
  process.env.SITEMAP_API_URL ||
    process.env.VITE_API_URL ||
    "https://esnex-learning-platform.onrender.com/api"
).replace(/\/+$/, "");

const STATIC_ROUTES = [
  { path: "/", changefreq: "weekly", priority: "1.0" },
  { path: "/courses", changefreq: "weekly", priority: "0.9" },
  { path: "/assessments", changefreq: "weekly", priority: "0.9" },
  { path: "/about", changefreq: "monthly", priority: "0.7" },
  { path: "/contact", changefreq: "monthly", priority: "0.7" },
];

function escapeXml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toDateOnly(value, fallback) {
  const parsed = value ? new Date(value) : null;
  if (parsed && !Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return fallback;
}

async function fetchPublishedCourses() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${API_BASE}/courses`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    const list = Array.isArray(data) ? data : data?.courses || data?.data || [];
    return list.filter((c) => {
      const id = String(c?._id || c?.id || "").trim();
      const status = String(c?.status || "published").toLowerCase();
      return Boolean(id) && (status === "published" || c?.isPublished === true);
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const outPath = path.resolve(__dirname, "..", "public", "sitemap.xml");

  let courses = [];
  try {
    courses = await fetchPublishedCourses();
  } catch (err) {
    console.warn(
      `[sitemap] Could not fetch live courses from ${API_BASE} (${err.message}); keeping existing sitemap.`
    );
    return;
  }

  const urls = [
    ...STATIC_ROUTES.map((r) => ({
      loc: r.path === "/" ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${r.path}`,
      lastmod: today,
      changefreq: r.changefreq,
      priority: r.priority,
    })),
    ...courses.map((c) => ({
      loc: `${SITE_ORIGIN}/courses/${encodeURIComponent(String(c._id || c.id))}`,
      lastmod: toDateOnly(c.updatedAt || c.createdAt, today),
      changefreq: "monthly",
      priority: "0.8",
    })),
  ];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((u) =>
      [
        "  <url>",
        `    <loc>${escapeXml(u.loc)}</loc>`,
        `    <lastmod>${escapeXml(u.lastmod)}</lastmod>`,
        `    <changefreq>${escapeXml(u.changefreq)}</changefreq>`,
        `    <priority>${escapeXml(u.priority)}</priority>`,
        "  </url>",
      ].join("\n")
    ),
    "</urlset>",
    "",
  ].join("\n");

  fs.writeFileSync(outPath, xml, "utf8");
  console.log(`[sitemap] Wrote ${urls.length} URLs to ${outPath}`);
}

main();
