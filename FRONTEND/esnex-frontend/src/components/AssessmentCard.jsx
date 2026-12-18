import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getAssessmentPrice,
  isFreeAssessment,
  isGlobalAssessment,
} from "../utils/assessmentPricing";
import { getSubjectMeta, formatDalasi } from "../utils/subjectAssets";
import { Clock, Layers, HelpCircle, ArrowRight, CheckCircle2 } from "lucide-react";

const countQuestions = (assessment) => {
  if (!assessment?.parts || !Array.isArray(assessment.parts) || assessment.parts.length === 0) {
    return assessment.totalQuestions || assessment.totalMarks || 0;
  }

  return assessment.parts.reduce((partTotal, part) => {
    if (!part?.sections || !Array.isArray(part.sections)) {
      return partTotal;
    }
    return (
      partTotal +
      part.sections.reduce(
        (sectionTotal, section) => sectionTotal + (Number(section.questionCount) || 0),
        0
      )
    );
  }, 0);
};

export default function AssessmentCard({
  assessment,
  viewType = "grid",
  assessmentType = "quiz",
}) {
  const navigate = useNavigate();
  const [completed] = useState(assessment.completed || false);

  const isGlobal = assessmentType === "global" || isGlobalAssessment(assessment);
  const pricedAssessment = isGlobal ? { ...assessment, type: "global" } : assessment;
  const isFree = isFreeAssessment(pricedAssessment);
  const accessPrice = getAssessmentPrice(pricedAssessment);
  const enrolled = assessment.enrolled || assessment.isEnrolledAssessment || isFree;
  const isCompleted = completed;

  const subjectMeta = getSubjectMeta(assessment.subject || assessment.title || assessment.name);
  const SubjectIcon = subjectMeta.icon;
  const durationLabel = assessment.duration ? `${assessment.duration} mins` : "Timed";
  const totalQuestions = useMemo(() => countQuestions(assessment), [assessment]);
  const partsLabel = assessment.parts?.length
    ? `${assessment.parts.length} parts`
    : assessment.allowedParts?.length
    ? `${assessment.allowedParts.length} parts`
    : "Multiple parts";

  const assessmentName =
    assessment.name || assessment.title || `${assessment.subject || "Subject"} Assessment`;
  const description =
    assessment.description ||
    `Practice ${assessment.subject || "subject"} questions with instant automated feedback.`;

  const actionLabel = isCompleted
    ? "Completed"
    : enrolled
    ? "Start Assessment"
    : isFree
    ? "Start Assessment"
    : "Enroll to Assessment";

  const statusLabel = isCompleted
    ? `Completed (${assessment.score ?? 0}%)`
    : isFree
    ? "Free Access"
    : enrolled
    ? "Enrolled"
    : "";

  const handleStartAssessment = () => {
    if (assessment._id) {
      navigate(`/assessment/${assessment._id}`);
      return;
    }
    if (assessmentType === "global" || assessment.type === "global") {
      if (assessment?.subject) {
        const slug = assessment.subject
          .toString()
          .toLowerCase()
          .replace(/\s+/g, "-")
          .replace(/[^a-z0-9-]/g, "");
        navigate(`/assessment/subject/${slug}`);
      } else {
        navigate(`/assessment/${assessment._id}?type=global`);
      }
    } else {
      navigate(`/quiz/${assessment._id}`);
    }
  };

  const handleEnroll = () => {
    if (isFree) {
      handleStartAssessment();
      return;
    }
    navigate(`/payment/${assessment._id}`, {
      state: {
        course: assessment,
        accessType: "assessment",
      },
    });
  };

  if (viewType === "list") {
    return (
      <div className="card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-[#08B7B0]/50 transition-colors">
        <div className="flex items-start gap-4">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center text-white shrink-0"
            style={{ background: subjectMeta.gradient }}
          >
            <SubjectIcon className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-[#082B59] dark:text-white">
                {assessmentName}
              </h3>
              {statusLabel && (
                <span className="text-xs font-semibold text-[#08B7B0]">{statusLabel}</span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
              {description}
            </p>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 pt-1 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#08B7B0]" /> {durationLabel}
              </span>
              <span className="inline-flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-[#08B7B0]" /> {partsLabel}
              </span>
              <span className="inline-flex items-center gap-1">
                <HelpCircle className="w-3.5 h-3.5 text-[#08B7B0]" /> {totalQuestions} questions
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right tabular-nums">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isGlobal ? "30-day access" : "Access fee"}
            </p>
            <p className="text-base font-extrabold text-[#082B59] dark:text-white">
              {isFree ? "Free" : formatDalasi(accessPrice)}
            </p>
          </div>
          <button
            onClick={isCompleted ? undefined : enrolled ? handleStartAssessment : handleEnroll}
            disabled={isCompleted}
            className={`${
              isCompleted
                ? "btn-outline opacity-60 cursor-not-allowed"
                : enrolled
                ? "btn-teal"
                : "btn-primary"
            } text-xs px-4 py-2.5`}
          >
            {actionLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden flex flex-col h-full hover:shadow-md transition-all">
      <div
        className="h-24 p-5 flex items-center justify-between text-white"
        style={{ background: subjectMeta.gradient }}
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
            <SubjectIcon className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
              {assessment.subject || assessment.category || "Assessment"}
            </p>
            <p className="text-xs font-medium text-white/90">
              {assessment.difficulty || "Standard"}
            </p>
          </div>
        </div>
        {statusLabel && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold bg-white/15 px-2.5 py-1 rounded">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {statusLabel}
          </span>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between space-y-5">
        <div className="space-y-2">
          <h3 className="text-lg font-bold text-[#082B59] dark:text-white line-clamp-2">
            {assessmentName}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
            {description}
          </p>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs tabular-nums">
            <div>
              <p className="text-slate-400 text-[11px]">Duration</p>
              <p className="font-bold text-[#082B59] dark:text-slate-200">{durationLabel}</p>
            </div>
            <div>
              <p className="text-slate-400 text-[11px]">Parts</p>
              <p className="font-bold text-[#082B59] dark:text-slate-200">{partsLabel}</p>
            </div>
            <div>
              <p className="text-slate-400 text-[11px]">Questions</p>
              <p className="font-bold text-[#082B59] dark:text-slate-200">{totalQuestions}</p>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="tabular-nums">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isGlobal ? "30-day access" : "Assessment access"}
              </p>
              <p className="text-lg font-extrabold text-[#082B59] dark:text-white">
                {isFree ? "Free" : formatDalasi(accessPrice)}
              </p>
            </div>

            <button
              onClick={isCompleted ? undefined : enrolled ? handleStartAssessment : handleEnroll}
              disabled={isCompleted}
              className={`${
                isCompleted
                  ? "btn-outline opacity-60 cursor-not-allowed"
                  : enrolled
                  ? "btn-teal"
                  : "btn-primary"
              } text-xs px-4 py-2.5`}
            >
              {actionLabel}
              {!isCompleted && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
