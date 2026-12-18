const isLoopbackHost = (hostname) => {
  const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host === "::1" || host === "0.0.0.0") return true;
  if (host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (/^127(?:\.\d{1,3}){3}$/.test(host)) return true;
  if (/^10(?:\.\d{1,3}){3}$/.test(host)) return true;
  if (/^192\.168(?:\.\d{1,3}){2}$/.test(host)) return true;
  const match172 = host.match(/^172\.(\d{1,2})(?:\.\d{1,3}){2}$/);
  if (match172 && Number(match172[1]) >= 16 && Number(match172[1]) <= 31) return true;
  return false;
};

const isPublicHttpsUrl = (raw) => {
  try {
    const url = new URL(String(raw || ""));
    return url.protocol === "https:" && Boolean(url.hostname) && !isLoopbackHost(url.hostname);
  } catch {
    return false;
  }
};

const isSandboxLocalUrl = (raw, sandbox) => {
  if (!sandbox) return false;
  try {
    const url = new URL(String(raw || ""));
    return url.protocol === "http:" && isLoopbackHost(url.hostname);
  } catch {
    return false;
  }
};

const addPaymentQuery = (raw, paymentId, cancelled = false) => {
  try {
    const url = new URL(String(raw || ""));
    url.searchParams.set("paymentId", String(paymentId || ""));
    if (cancelled) url.searchParams.set("cancelled", "true");
    else url.searchParams.delete("cancelled");
    return url.toString();
  } catch {
    return "";
  }
};

/**
 * Build checkout callback URLs without sending local sandbox sessions to a
 * hard-coded, potentially unrelated production website.
 *
 * Sandbox may return a browser to localhost for local testing. Provider
 * webhooks still need a publicly reachable HTTPS URL. Live checkout requires
 * public HTTPS return, cancel, and webhook URLs supplied by deployment config.
 */
function buildModemPayUrls({
  paymentId,
  frontendBase,
  requestOrigin,
  requestReferer,
  requestProtocol = "http",
  requestHost = "localhost",
  configuredReturnBase,
  configuredCancelBase,
  configuredWebhook,
  sandbox = false,
}) {
  let requestBase = String(requestOrigin || "").trim();
  if (!requestBase && requestReferer) {
    try { requestBase = new URL(String(requestReferer)).origin; } catch {}
  }

  let base = String(frontendBase || "").trim();
  if (!base || (isSandboxLocalUrl(base, true) && isPublicHttpsUrl(requestBase))) {
    base = requestBase || base;
  }
  if (!base) base = `${requestProtocol}://${requestHost}`;

  const defaultReturnBase = `${base.replace(/\/$/, "")}/payment/return`;
  const returnCandidate = addPaymentQuery(String(configuredReturnBase || defaultReturnBase).trim(), paymentId);
  const cancelCandidate = addPaymentQuery(String(configuredCancelBase || configuredReturnBase || defaultReturnBase).trim(), paymentId, true);
  const webhookCandidate = String(configuredWebhook || "").trim();

  const validReturn = (candidate) => isPublicHttpsUrl(candidate) || isSandboxLocalUrl(candidate, sandbox);
  const returnUrl = validReturn(returnCandidate) ? returnCandidate : "";
  const cancelUrl = validReturn(cancelCandidate) ? cancelCandidate : "";
  const webhookUrl = isPublicHttpsUrl(webhookCandidate) ? webhookCandidate : "";
  const missingLiveConfiguration = !sandbox && (!returnUrl || !cancelUrl || !webhookUrl);

  return {
    returnUrl,
    cancelUrl,
    webhookUrl,
    missingLiveConfiguration,
    isPublicHttpsUrl,
    isSandboxLocalUrl,
  };
}

module.exports = {
  buildModemPayUrls,
  isPublicHttpsUrl,
  isSandboxLocalUrl,
  addPaymentQuery,
};
