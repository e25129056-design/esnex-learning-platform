/**
 * Subscription Helper Utilities
 * Handles subscription expiry calculations and status checks
 */

export const getSubscriptionStatus = (expiryDate) => {
  if (!expiryDate) {
    return { isValid: true, remainingDays: null, status: "lifetime" };
  }

  const now = new Date();
  const expiry = new Date(expiryDate);
  const timeDiff = expiry - now;
  const daysDiff = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));

  if (daysDiff < 0) {
    return { isValid: false, remainingDays: 0, status: "expired" };
  }

  if (daysDiff === 0) {
    return { isValid: true, remainingDays: 0, status: "expiring-today" };
  }

  if (daysDiff <= 7) {
    return { isValid: true, remainingDays: daysDiff, status: "expiring-soon" };
  }

  return { isValid: true, remainingDays: daysDiff, status: "active" };
};

export const getSubscriptionMessage = (subscriptionStatus, remainingDays, expiryDate) => {
  if (subscriptionStatus.status === "lifetime") {
    return "✓ Lifetime access - No expiry";
  }

  if (subscriptionStatus.status === "expired") {
    const expiry = new Date(expiryDate);
    return `✗ Subscription expired on ${expiry.toLocaleDateString()} - Renew to continue`;
  }

  if (subscriptionStatus.status === "expiring-today") {
    return "⚠️ Subscription expires today - Renew to maintain access";
  }

  if (subscriptionStatus.status === "expiring-soon") {
    return `⚠️ Subscription expires in ${remainingDays} day${remainingDays === 1 ? "" : "s"} - Renew soon`;
  }

  // Active status
  return `✓ Subscription active - ${remainingDays} day${remainingDays === 1 ? "" : "s"} remaining`;
};

export const formatExpiryDate = (expiryDate) => {
  if (!expiryDate) return "Lifetime";
  const date = new Date(expiryDate);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

export const getRenewalLink = (assessmentId) => {
  return `/payment/${assessmentId}?action=renew`;
};

const pluralize = (value, unit) => `${value} ${unit}${value === 1 ? "" : "s"}`;

/**
 * Formats remaining time until an enrollment expiry date.
 * - For courses: pass { includeMonths: true } -> "2 months, 1 week, 3 days left"
 * - For assessments: default { includeMonths: false } -> "4 weeks, 2 days left"
 */
export const formatTimeUntilExpiry = (
  expiryDate,
  { includeMonths = false, now: nowInput = null } = {},
) => {
  if (!expiryDate) {
    return {
      label: "Lifetime access",
      status: "lifetime",
      isExpired: false,
      isExpiringSoon: false,
      totalDays: null,
      months: 0,
      weeks: 0,
      days: 0,
    };
  }

  const now = nowInput ? new Date(nowInput) : new Date();
  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) {
    return {
      label: "Lifetime access",
      status: "lifetime",
      isExpired: false,
      isExpiringSoon: false,
      totalDays: null,
      months: 0,
      weeks: 0,
      days: 0,
    };
  }

  const diffMs = expiry.getTime() - now.getTime();
  if (diffMs <= 0) {
    return {
      label: "Expired",
      status: "expired",
      isExpired: true,
      isExpiringSoon: false,
      totalDays: 0,
      months: 0,
      weeks: 0,
      days: 0,
    };
  }

  const MS_PER_DAY = 1000 * 60 * 60 * 24;
  const totalDays = Math.ceil(diffMs / MS_PER_DAY);
  const isExpiringSoon = totalDays <= 7;

  if (!includeMonths) {
    const weeks = Math.floor(totalDays / 7);
    const days = totalDays % 7;
    const parts = [];
    if (weeks > 0) parts.push(pluralize(weeks, "week"));
    if (days > 0 || parts.length === 0) parts.push(pluralize(days, "day"));
    return {
      label: `${parts.join(", ")} left`,
      status: isExpiringSoon ? "expiring-soon" : "active",
      isExpired: false,
      isExpiringSoon,
      totalDays,
      months: 0,
      weeks,
      days,
    };
  }

  // Step full calendar months from `now` without exceeding `expiry`
  let months = 0;
  let cursor = new Date(now.getTime());
  while (true) {
    const next = new Date(cursor.getTime());
    const targetMonth = next.getMonth() + 1;
    const dayOfMonth = next.getDate();
    next.setDate(1);
    next.setMonth(targetMonth);
    const lastDayOfTargetMonth = new Date(
      next.getFullYear(),
      next.getMonth() + 1,
      0,
    ).getDate();
    next.setDate(Math.min(dayOfMonth, lastDayOfTargetMonth));
    if (next.getTime() <= expiry.getTime()) {
      months += 1;
      cursor = next;
    } else {
      break;
    }
  }

  const remainingMsAfterMonths = expiry.getTime() - cursor.getTime();
  const remainingDaysAfterMonths =
    months === 0
      ? Math.ceil(remainingMsAfterMonths / MS_PER_DAY)
      : Math.floor(remainingMsAfterMonths / MS_PER_DAY);
  const weeks = Math.floor(remainingDaysAfterMonths / 7);
  const days = remainingDaysAfterMonths % 7;

  const parts = [];
  if (months > 0) parts.push(pluralize(months, "month"));
  if (weeks > 0) parts.push(pluralize(weeks, "week"));
  if (days > 0 || parts.length === 0) parts.push(pluralize(days, "day"));

  return {
    label: `${parts.join(", ")} left`,
    status: isExpiringSoon ? "expiring-soon" : "active",
    isExpired: false,
    isExpiringSoon,
    totalDays,
    months,
    weeks,
    days,
  };
};

