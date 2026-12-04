import { useState } from "react";
import API from "../api/axios";

const resolveImageSource = (source) => {
  const apiBase = String(API.defaults.baseURL || "").trim();
  if (!apiBase || apiBase.startsWith("/")) return source;

  try {
    const backendOrigin = new URL(apiBase, window.location.origin).origin;
    return new URL(source, `${backendOrigin}/`).toString();
  } catch {
    return source;
  }
};

function QuestionImage({ src, alt }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <p className="text-sm text-rose-600" role="status">
        This question image could not be loaded.
      </p>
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

export default function QuestionImages({ image, questionNumber }) {
  const sources = (Array.isArray(image) ? image : [image])
    .filter((source) => typeof source === "string" && source.trim())
    .map((source) => resolveImageSource(source.trim()));

  if (!sources.length) return null;

  return (
    <div className="my-5 space-y-3" aria-label="Question images">
      {sources.map((src, index) => (
        <QuestionImage
          key={`${src}-${index}`}
          src={src}
          alt={`Diagram for question ${questionNumber || ""}`.trim()}
        />
      ))}
    </div>
  );
}
