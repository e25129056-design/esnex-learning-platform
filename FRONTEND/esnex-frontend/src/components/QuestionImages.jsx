import { useState } from "react";
import API from "../api/axios";

const normalizeSubjectSlug = (subject) => {
  const raw = String(subject || "").trim().toLowerCase();
  if (!raw) return "";
  if (raw.includes("physics")) return "physics";
  if (raw.includes("math")) return "mathematics";
  if (raw.includes("chemistry")) return "chemistry";
  if (raw.includes("biology")) return "biology";
  if (raw.includes("english")) return "english";
  return raw.replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
};

const getFilenameLabel = (src) => {
  try {
    const clean = String(src || "").split("?")[0].split("#")[0];
    const parts = clean.split("/").filter(Boolean);
    return decodeURIComponent(parts[parts.length - 1] || "");
  } catch {
    return "";
  }
};

const resolveImageSource = (source, subject) => {
  let normalized = String(source || "").trim().replace(/\\/g, "/");
  if (!normalized) return "";

  if (/^(data:|blob:|https?:\/\/)/i.test(normalized)) {
    return normalized;
  }

  const relativeNoDot = normalized.replace(/^(?:\.\/)+/, "");
  if (!relativeNoDot.startsWith("/") && relativeNoDot.toLowerCase().startsWith("images/")) {
    const slug = normalizeSubjectSlug(subject);
    if (slug) {
      normalized = `/questions/${encodeURIComponent(slug)}/${relativeNoDot
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`;
    }
  }

  const apiBase = String(API.defaults.baseURL || "").trim();
  if (!apiBase || apiBase.startsWith("/")) return normalized;

  try {
    const backendOrigin = new URL(apiBase, window.location.origin).origin;
    return new URL(normalized, `${backendOrigin}/`).toString();
  } catch {
    return normalized;
  }
};

function QuestionImage({ src, alt, fallbackText }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    const filename = getFilenameLabel(src);
    return (
      <div
        className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
        role="status"
      >
        <p className="font-medium">
          {fallbackText || `This diagram (${alt}) could not be loaded.`}
        </p>
        {filename && (
          <p className="mt-1 text-xs text-amber-700/80 dark:text-amber-300/80">
            Missing or unreachable image file: {filename}
          </p>
        )}
      </div>
    );
  }

  return (
    <figure className="overflow-hidden rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="mx-auto max-h-[28rem] max-w-full object-contain"
      />
    </figure>
  );
}

export default function QuestionImages({
  image,
  questionNumber,
  subject,
  label = "Diagram",
  fallbackText,
}) {
  const sources = [
    ...new Set(
      (Array.isArray(image) ? image : [image])
        .filter((source) => typeof source === "string" && source.trim())
        .map((source) => resolveImageSource(source.trim(), subject))
        .filter(Boolean)
    ),
  ];

  if (!sources.length) return null;

  return (
    <div className="my-5 space-y-3" aria-label={`${label} images`}>
      {sources.map((src, index) => (
        <QuestionImage
          key={`${src}-${index}`}
          src={src}
          alt={`${label} for question ${questionNumber || ""}`.trim()}
          fallbackText={fallbackText}
        />
      ))}
    </div>
  );
}
