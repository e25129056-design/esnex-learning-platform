export const GLOBAL_ASSESSMENT_PRICE = 10;

export const isGlobalAssessment = (assessment) =>
  String(assessment?.type || "").toLowerCase() === "global";

export const getAssessmentPrice = (assessment) => {
  if (isGlobalAssessment(assessment)) return GLOBAL_ASSESSMENT_PRICE;
  const price = Number(assessment?.price ?? 0);
  return Number.isFinite(price) && price > 0 ? price : 0;
};

export const isFreeAssessment = (assessment) =>
  !isGlobalAssessment(assessment) &&
  (assessment?.isFree === true || getAssessmentPrice(assessment) === 0);
