export const GLOBAL_ASSESSMENT_PRICE = 10;

export const isGlobalAssessment = (assessment) =>
  String(assessment?.type || "").toLowerCase() === "global";

export const getAssessmentPrice = (assessment) => {
  if (!assessment) return 0;
  if (assessment.isFree === true) return 0;
  if (
    assessment.price !== undefined &&
    assessment.price !== null &&
    assessment.price !== ""
  ) {
    const price = Number(assessment.price);
    if (Number.isFinite(price)) {
      return price > 0 ? price : 0;
    }
  }
  return isGlobalAssessment(assessment) ? GLOBAL_ASSESSMENT_PRICE : 0;
};

export const isFreeAssessment = (assessment) =>
  Boolean(assessment) &&
  (assessment.isFree === true || getAssessmentPrice(assessment) === 0);
