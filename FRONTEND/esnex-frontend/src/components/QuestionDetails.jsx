export default function QuestionDetails({ question }) {
  if (!question || typeof question !== "object") return null;

  const hasContext =
    typeof question.context === "string" && question.context.trim() !== "";
  const hasTable =
    question.table &&
    typeof question.table === "object" &&
    Array.isArray(question.table.columns) &&
    Array.isArray(question.table.rows) &&
    question.table.rows.length > 0;
  const hasData =
    question.data &&
    typeof question.data === "object" &&
    !Array.isArray(question.data) &&
    Object.keys(question.data).length > 0;
  const hasGrading =
    Array.isArray(question.grading) && question.grading.length > 0;
  const hasNotes = Array.isArray(question.notes) && question.notes.length > 0;

  if (!hasContext && !hasTable && !hasData && !hasGrading && !hasNotes) {
    return null;
  }

  return (
    <div className="space-y-3 my-3">
      {hasContext && (
        <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-100 text-xs sm:text-sm font-mono overflow-x-auto whitespace-pre leading-relaxed border border-slate-700">
          {question.context}
        </pre>
      )}

      {hasData && (
        <div className="p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-xs sm:text-sm">
            {Object.entries(question.data).map(([key, value]) => (
              <div key={key} className="min-w-0">
                <dt className="font-bold text-[#082B59] dark:text-[#08B7B0]">
                  {key}
                </dt>
                <dd className="text-slate-700 dark:text-slate-200 break-words">
                  {String(value ?? "")}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {hasTable && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
          <table className="min-w-full text-xs sm:text-sm text-left border-collapse">
            <thead className="bg-[#082B59] text-white">
              <tr>
                {question.table.columns.map((col, cIdx) => (
                  <th
                    key={cIdx}
                    className="px-3 py-2 font-semibold whitespace-nowrap border-r last:border-r-0 border-white/15"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700 text-slate-800 dark:text-slate-100">
              {question.table.rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className={
                    rIdx % 2 === 1 ? "bg-slate-50 dark:bg-slate-800/40" : ""
                  }
                >
                  {question.table.columns.map((_, cIdx) => {
                    const cell = Array.isArray(row) ? row[cIdx] : "";
                    return (
                      <td
                        key={cIdx}
                        className="px-3 py-2 whitespace-nowrap border-r last:border-r-0 border-slate-100 dark:border-slate-800"
                      >
                        {cell === undefined || cell === null ? "" : String(cell)}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {question.table.last_row && (
                <tr className="bg-slate-100 dark:bg-slate-800 font-bold">
                  <td
                    colSpan={question.table.columns.length}
                    className="px-3 py-2"
                  >
                    {String(question.table.last_row)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {hasGrading && (
        <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs sm:text-sm space-y-1">
          <div className="font-bold text-amber-800 dark:text-amber-300">
            Grading Criteria
          </div>
          <ul className="list-disc list-inside text-slate-700 dark:text-slate-200 space-y-0.5">
            {question.grading.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {hasNotes && (
        <div className="p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm space-y-1">
          <div className="font-bold text-[#082B59] dark:text-[#08B7B0]">
            Notes
          </div>
          <ul className="list-disc list-inside text-slate-700 dark:text-slate-200 space-y-0.5">
            {question.notes.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
