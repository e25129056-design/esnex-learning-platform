import React from "react";

import { useTheme } from "../../context/ThemeContext";
import QuestionImages from "../QuestionImages";
import QuestionDetails from "../QuestionDetails";
import FormattedExamText from "../FormattedExamText";

export default function ObjectiveRenderer({
  questions = [],
  answers = {},
  onAnswerChange,
}) {
  const { isDark } = useTheme();
  const cardClass = isDark
    ? "bg-slate-900 text-slate-100 border border-slate-700"
    : "bg-white text-slate-950 border border-slate-200";
  const textareaClass = isDark
    ? "w-full border border-slate-700 rounded p-2 mt-2 bg-slate-950 text-slate-100"
    : "w-full border border-slate-300 rounded p-2 mt-2 bg-white text-slate-950";
  const labelClass = isDark ? "block text-slate-200" : "block text-slate-900";

  const getQuestionOptions = (q) => {
    if (!q?.options) return [];
    if (Array.isArray(q.options)) return q.options;
    if (typeof q.options === "object")
      return Object.values(q.options).filter(
        (opt) => opt !== undefined && opt !== null,
      );
    return [];
  };

  return (
    <div className="space-y-4">
      {questions.map((q, idx) => {
        const qid = q.questionId || q.id || `q_${idx}`;
        const options = getQuestionOptions(q);
        const passageText =
          typeof q.passage === "string"
            ? q.passage
            : Array.isArray(q.passage?.paragraphs)
              ? q.passage.paragraphs.join("\n")
              : "";
        const passageTitle =
          q.passageTitle ||
          (q.passage && typeof q.passage === "object" ? q.passage.title : "") ||
          "Reading Passage";
        return (
          <div key={qid} className={`p-4 shadow rounded ${cardClass}`}>
            {passageText && (
              <div className="mb-3 p-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
                <div className="text-xs font-bold uppercase tracking-wider text-[#082B59] dark:text-[#08B7B0] mb-1">
                  {passageTitle}
                </div>
                <div className="whitespace-pre-wrap font-serif text-sm leading-relaxed">
                  <FormattedExamText text={passageText} />
                </div>
              </div>
            )}
            {q.title && q.title !== (q.text || q.question || q.prompt) && (
              <div className="text-xs font-bold text-[#08B7B0] mb-1">{q.title}</div>
            )}
            <h3 className="font-bold mb-2 whitespace-pre-line">
              {idx + 1}.{" "}
              <FormattedExamText
                text={q.text || q.question || q.prompt || "No question text available"}
              />
            </h3>
            {q.apparatus && (
              <div className="p-3 mb-2 rounded bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs">
                <strong>Apparatus:</strong> {q.apparatus}
              </div>
            )}
            {Array.isArray(q.procedure) && q.procedure.length > 0 && (
              <div className="p-3 mb-2 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                <strong>Procedure:</strong>
                {q.procedure.map((step, sIdx) => (
                  <div key={sIdx}>{step}</div>
                ))}
              </div>
            )}
            <QuestionImages
              image={q.image}
              questionNumber={q.number || idx + 1}
            />
            <QuestionDetails question={q} />
            <div className="space-y-2">
              {options.map((opt, oidx) => (
                <label key={oidx} className={labelClass}>
                  <input
                    type="radio"
                    name={`q-${qid}`}
                    checked={answers[qid] === opt}
                    onChange={() => onAnswerChange(qid, opt)}
                  />
                  <span className="ml-2">
                    <FormattedExamText text={opt} />
                  </span>
                </label>
              ))}
              {options.length === 0 && (
                <textarea
                  rows={5}
                  className={textareaClass}
                  value={answers[qid] || ""}
                  placeholder={
                    q.answerPlaceholder ||
                    (String(q.type || q.questionType || "").toLowerCase().includes("practical")
                      ? "Record your observations, readings/table, calculations, graph slope, and precautions..."
                      : "Write your theory answer clearly — include definitions, formulas, workings, and units...")
                  }
                  onChange={(e) => onAnswerChange(qid, e.target.value)}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
