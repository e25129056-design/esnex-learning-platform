import { useEffect, useState, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import { CheckCircle2, XCircle, Clock, Lock } from "lucide-react";
import API from "../api/axios";

export default function PaymentReturn() {
  const navigate = useNavigate();
  const location = useLocation();

  const [status, setStatus] = useState("pending");
  const [targetProductId, setTargetProductId] = useState("");
  const [productType, setProductType] = useState("assessment");
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifiedSummary, setVerifiedSummary] = useState(null);
  const [statusMessage, setStatusMessage] = useState("");

  const completeAccess = useCallback(async (verifiedPayment, initialProductType, pid) => {
    try {
      const payment = verifiedPayment?.data || verifiedPayment || {};
      const resolvedType = payment.productType || initialProductType || "assessment";
      const targetId = payment.productId || pid;
      if (targetId) setTargetProductId(targetId);
      setProductType(resolvedType);
      setVerifiedSummary({
        paymentId: payment.paymentId || payment.paymentReference || "",
        amount: payment.amount,
        currency: payment.currency || "GMD",
      });

      if (resolvedType === "course" && targetId) {
        await API.get(`/enrollments/progress/${targetId}`).catch(() => null);
      } else if (resolvedType === "assessment" && targetId) {
        const enrolledResponse = await API.get("/assessments/enrolled").catch(() => null);
        if (enrolledResponse?.data?.assessments) {
          window.localStorage.setItem(
            "assessmentEnrollments",
            JSON.stringify(enrolledResponse.data.assessments)
          );
        }
      }
      setStatus("successful");
      toast.success("Payment verified. Access granted!");
    } catch {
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
    if (
      params.get("cancelled") === "true" ||
      queryStatus === "cancelled" ||
      queryStatus === "canceled"
    ) {
      setStatus("cancelled");
      return;
    }
    if (queryStatus === "failed" || queryStatus === "failure") {
      setStatus("failed");
      return;
    }

    const resolvedId = params.get("productId") || lastSession?.productId || "";
    const initialProductType = params.get("productType") || lastSession?.productType || "assessment";

    if (resolvedId) setTargetProductId(resolvedId);
    setProductType(initialProductType);

    if (!paymentId && !transactionId) {
      toast.error("Invalid payment return session.");
      setStatus("failed");
      return;
    }

    setIsVerifying(true);
    setStatus("pending");

    for (let attempt = 0; attempt < 12; attempt++) {
      try {
        const verifyRes = await API.post("/payments/verify", {
          paymentId: paymentId || undefined,
          transactionId: transactionId || paymentId || undefined,
          gatewayReference:
            params.get("gateway_reference") || transactionId || paymentId || undefined,
          paymentSource: "Modem Pay",
          paymentMethod: "Modem Pay",
        });

        const verifyData = verifyRes?.data?.data || verifyRes?.data || {};
        if (verifyRes?.data?.message) {
          setStatusMessage(String(verifyRes.data.message));
        }
        if (
          verifyRes?.data?.success &&
          verifyData?.status === "completed" &&
          verifyData?.verificationStatus === "verified"
        ) {
          setIsVerifying(false);
          await completeAccess(verifyData, initialProductType, resolvedId);
          return;
        }
        if (verifyData?.status === "failed") {
          setIsVerifying(false);
          setStatus("failed");
          return;
        }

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
        if (err?.response?.data?.status === "failed") {
          setIsVerifying(false);
          setStatus("failed");
          return;
        }
      }
      await new Promise((r) => setTimeout(r, 1500));
    }

    setIsVerifying(false);
    setStatus("unavailable");
  }, [location, completeAccess]);

  useEffect(() => {
    runVerification();
  }, [runVerification]);

  const isCourse = productType === "course";

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 shadow-sm text-center space-y-5">
        {status === "pending" && (
          <>
            <div className="w-10 h-10 border-4 border-[#08B7B0] border-t-transparent rounded-full animate-spin mx-auto" />
            <h1 className="text-xl font-bold text-[#082B59] dark:text-white">
              Verifying Your Payment...
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Please wait while we confirm your transaction with Modem Pay. Access unlocks automatically once confirmed.
            </p>
          </>
        )}

        {status === "successful" && (
          <>
            <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-bold text-[#082B59] dark:text-white">
              Payment Successful
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {isCourse
                ? "Your course enrollment is now active."
                : "Your assessment access is now active for 30 days."}
            </p>
            {verifiedSummary && (verifiedSummary.paymentId || Number(verifiedSummary.amount) > 0) && (
              <div className="rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs text-slate-600 dark:text-slate-300 space-y-1 tabular-nums">
                {verifiedSummary.paymentId && (
                  <p>
                    Reference: <strong className="text-[#082B59] dark:text-white">{verifiedSummary.paymentId}</strong>
                  </p>
                )}
                {Number(verifiedSummary.amount) > 0 && (
                  <p>
                    Verified Amount: <strong className="text-[#082B59] dark:text-white">D{verifiedSummary.amount} {verifiedSummary.currency || "GMD"}</strong>
                  </p>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() =>
                navigate(
                  isCourse
                    ? targetProductId
                      ? `/course/${targetProductId}`
                      : "/courses"
                    : targetProductId
                    ? `/assessment/${targetProductId}`
                    : "/assessments"
                )
              }
              className="btn-teal w-full py-3 text-sm"
            >
              {isCourse ? "Start Course" : "Start Assessment"}
            </button>
          </>
        )}

        {status === "failed" && (
          <>
            <div className="w-14 h-14 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 flex items-center justify-center mx-auto">
              <XCircle className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-bold text-[#082B59] dark:text-white">Payment Not Confirmed</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {statusMessage ||
                "Your transaction could not be confirmed yet. Access remains locked until a verified payment is received."}
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
              If money was already deducted from your account, do not pay again—click <strong>Recheck Payment</strong> below or verify it in <strong>Admin → Payments</strong>.
            </p>
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={isVerifying}
                onClick={runVerification}
                className="btn-teal w-full py-3 text-sm"
              >
                {isVerifying ? "Checking Modem Pay..." : "Recheck Payment with Modem Pay"}
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate(
                    targetProductId
                      ? `/payment/${targetProductId}`
                      : isCourse
                      ? "/courses"
                      : "/assessments"
                  )
                }
                className="btn-outline w-full py-2.5 text-sm"
              >
                Open Checkout Again
              </button>
              <button
                type="button"
                onClick={() => navigate(isCourse ? "/courses" : "/assessments")}
                className="btn-outline w-full py-2.5 text-sm"
              >
                {isCourse ? "Back to Courses" : "Back to Assessments"}
              </button>
            </div>
          </>
        )}

        {status === "cancelled" && (
          <>
            <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-bold text-[#082B59] dark:text-white">
              Payment Cancelled
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Checkout was cancelled and no charge was applied.
            </p>
            <button
              type="button"
              onClick={() =>
                navigate(
                  targetProductId
                    ? `/payment/${targetProductId}`
                    : isCourse
                    ? "/courses"
                    : "/assessments"
                )
              }
              className="btn-primary w-full py-3 text-sm"
            >
              Return to Checkout
            </button>
          </>
        )}

        {status === "unavailable" && (
          <>
            <div className="w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-600 flex items-center justify-center mx-auto">
              <Clock className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-bold text-[#082B59] dark:text-white">
              Confirmation Pending
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {statusMessage ||
                "Modem Pay has not finalized confirmation yet. Click retry in a moment or check your dashboard—do not pay again while this is pending."}
            </p>
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={isVerifying}
                onClick={runVerification}
                className="btn-teal w-full py-3 text-sm"
              >
                {isVerifying ? "Checking..." : "Retry Verification"}
              </button>
              <button
                type="button"
                onClick={() => navigate("/dashboard")}
                className="btn-outline w-full py-2.5 text-sm"
              >
                Go to Dashboard
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
