import { useEffect, useState, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import API from "../api/axios";
import toast from "react-hot-toast";

export default function PaymentReturn() {
  const navigate = useNavigate();
  const location = useLocation();

  // Status can be: 'pending' | 'successful' | 'failed' | 'cancelled' | 'unavailable'
  const [status, setStatus] = useState("pending");
  const [targetProductId, setTargetProductId] = useState("");
  const [productType, setProductType] = useState("assessment");
  const [isVerifying, setIsVerifying] = useState(false);

  const completeAccess = useCallback(async (verifiedPayment, initialProductType, pid) => {
    try {
      const payment = verifiedPayment?.data || verifiedPayment || {};
      const resolvedType =
        payment.productType ||
        initialProductType ||
        "assessment";

      const targetId = payment.productId || pid;
      if (targetId) setTargetProductId(targetId);
      setProductType(resolvedType);

      if (resolvedType === "course" && targetId) {
        try {
          await API.get(`/enrollments/progress/${targetId}`);
        } catch (e) {
          console.warn("Course progress refresh note:", e?.message);
        }
      } else if (resolvedType === "assessment" && targetId) {
        try {
          const enrolledResponse = await API.get("/assessments/enrolled");
          const enrolled = enrolledResponse.data?.assessments || [];
          window.localStorage.setItem("assessmentEnrollments", JSON.stringify(enrolled));
        } catch (e) {
          console.warn("Assessment enrolled refresh note:", e?.message);
        }
      }

      setStatus("successful");
      toast.success("Payment verified. Access granted!");
    } catch (e) {
      console.error("Error finalizing access", e);
      setStatus("successful");
    }
  }, []);

  const runVerification = useCallback(async () => {
    const params = new URLSearchParams(location.search);
    const lastSessionRaw = window.localStorage.getItem("lastPaymentSession");
    const lastSession = lastSessionRaw ? JSON.parse(lastSessionRaw) : null;

    const paymentId =
      params.get("paymentId") ||
      params.get("reference") ||
      params.get("ref") ||
      lastSession?.paymentId;

    const transactionId =
      params.get("payment_intent_id") ||
      params.get("id") ||
      params.get("transaction_id") ||
      params.get("transactionId") ||
      params.get("gateway_reference") ||
      lastSession?.transactionId ||
      paymentId;

    const queryStatus = (params.get("status") || "").toLowerCase();
    const isExplicitCancel =
      params.get("cancelled") === "true" ||
      queryStatus === "cancelled" ||
      queryStatus === "canceled";

    const isExplicitFail =
      queryStatus === "failed" || queryStatus === "failure";

    const resolvedId =
      params.get("productId") ||
      lastSession?.productId ||
      lastSession?.data?.productId ||
      "";

    const initialProductType =
      params.get("productType") ||
      lastSession?.productType ||
      "assessment";

    if (resolvedId) setTargetProductId(resolvedId);
    setProductType(initialProductType);

    if (isExplicitCancel) {
      setStatus("cancelled");
      return;
    }

    if (isExplicitFail) {
      setStatus("failed");
      return;
    }

    if (!paymentId && !transactionId) {
      toast.error("Invalid payment return session.");
      setStatus("failed");
      return;
    }

    setIsVerifying(true);
    setStatus("pending");

    const maxAttempts = 12;
    let attempt = 0;

    while (attempt < maxAttempts) {
      try {
        // Trigger server-side independent verification with Modem Pay
        const verifyRes = await API.post("/payments/verify", {
          paymentId: paymentId || undefined,
          transactionId: transactionId || paymentId || undefined,
          gatewayReference: params.get("gateway_reference") || transactionId || paymentId || undefined,
          paymentSource: "Modem Pay",
          paymentMethod: "Modem Pay",
        });

        const verifyData = verifyRes?.data?.data || verifyRes?.data || {};

        if (verifyRes?.data?.success && verifyData?.status === "completed" && verifyData?.verificationStatus === "verified") {
          setIsVerifying(false);
          await completeAccess(verifyData, initialProductType, resolvedId);
          return;
        }

        if (verifyData?.status === "failed") {
          setIsVerifying(false);
          setStatus("failed");
          return;
        }

        // Also check payment history as fallback
        const histRes = await API.get("/payments/history");
        const payments = histRes.data?.data || histRes.data || [];
        const match = payments.find(
          (p) =>
            p.paymentId === paymentId ||
            p.paymentId === transactionId ||
            p.transactionId === transactionId ||
            p.paymentReference === paymentId
        );

        if (match && match.status === "completed" && match.verificationStatus === "verified") {
          setIsVerifying(false);
          await completeAccess(match, initialProductType, resolvedId);
          return;
        }
      } catch (err) {
        console.warn("Payment verification poll attempt error:", err?.response?.data || err?.message);
        if (err?.response?.data?.status === "failed") {
          setIsVerifying(false);
          setStatus("failed");
          return;
        }
      }

      await new Promise((r) => setTimeout(r, 1500));
      attempt += 1;
    }

    setIsVerifying(false);
    // If not verified yet after polling, fail safe without granting access
    setStatus("unavailable");
  }, [location, completeAccess]);

  useEffect(() => {
    runVerification();
  }, [runVerification]);

  const isCourse = productType === "course";

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 sm:p-6 text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm text-center">
        {/* Pending State */}
        {status === "pending" && (
          <div className="space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center">
              <div className="payment-processing-spinner"></div>
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Verifying Payment with Modem Pay...
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Please wait while our servers confirm your transaction with Modem Pay. Access will unlock as soon as verification completes.
              </p>
            </div>
          </div>
        )}

        {/* Successful State */}
        {status === "successful" && (
          <div className="space-y-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Payment Successful
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                {isCourse
                  ? "Your course enrollment is now active. You have full access to all lessons and materials."
                  : "Your assessment access is now active for 30 days."}
              </p>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() =>
                  navigate(
                    isCourse
                      ? (targetProductId ? `/course/${targetProductId}` : "/courses")
                      : (targetProductId ? `/assessment/${targetProductId}` : "/assessments")
                  )
                }
                className="w-full inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition-colors"
              >
                {isCourse ? "Start Course" : "Start Assessment"}
              </button>
            </div>
          </div>
        )}

        {/* Failed State */}
        {status === "failed" && (
          <div className="space-y-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
              <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Payment Failed
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                The payment could not be completed or was declined. Your access remains locked.
              </p>
            </div>
            <div className="pt-2 flex flex-col gap-3">
              <button
                type="button"
                onClick={() =>
                  navigate(targetProductId ? `/payment/${targetProductId}` : (isCourse ? "/courses" : "/assessments"))
                }
                className="w-full inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition-colors"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={() => navigate(isCourse ? "/courses" : "/assessments")}
                className="w-full inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-5 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                {isCourse ? "Back to Courses" : "Back to Assessments"}
              </button>
            </div>
          </div>
        )}

        {/* Cancelled State */}
        {status === "cancelled" && (
          <div className="space-y-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
              <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                />
              </svg>
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Payment Cancelled
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                You cancelled the checkout process. No payment was charged, and your {isCourse ? "course" : "assessment"} remains locked.
              </p>
            </div>
            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() =>
                  navigate(targetProductId ? `/payment/${targetProductId}` : (isCourse ? "/courses" : "/assessments"))
                }
                className="flex-1 inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors"
              >
                Try Again
              </button>
              {targetProductId && (
                <button
                  type="button"
                  onClick={() => navigate(isCourse ? `/course/${targetProductId}` : `/assessment/${targetProductId}`)}
                  className="flex-1 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-5 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {isCourse ? "Back to Course" : "Back to Assessment"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Unavailable / Pending Timeout State */}
        {status === "unavailable" && (
          <div className="space-y-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Verification in Progress
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Modem Pay confirmation has not yet finalized. For your security, access remains locked until confirmation is received.
              </p>
            </div>
            <div className="pt-2 flex flex-col gap-3">
              <button
                type="button"
                disabled={isVerifying}
                onClick={runVerification}
                className="w-full inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition-colors disabled:opacity-50"
              >
                {isVerifying ? "Checking..." : "Retry Verification"}
              </button>
              <button
                type="button"
                onClick={() => navigate("/dashboard")}
                className="w-full inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-5 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                Go to Dashboard
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
