import { useState, useEffect } from "react";
import API from "../api/axios";
import toast from "react-hot-toast";
import { getToken, getStoredUser } from "../utils/auth";
import {
  getAssessmentPrice,
  isGlobalAssessment,
} from "../utils/assessmentPricing";
import { formatDalasi } from "../utils/subjectAssets";
import { Lock, CheckCircle2, X, ShieldCheck, ArrowRight, ExternalLink } from "lucide-react";

export default function AssessmentAccessModal({
  quiz,
  assessment,
  assessmentId,
  isOpen,
  onClose,
}) {
  const entity = quiz || assessment;
  const price = getAssessmentPrice(entity);
  const isGlobal = isGlobalAssessment(entity);
  const subscription =
    entity?.subscription === "lifetime"
      ? "lifetime"
      : entity?.subscription === "yearly"
      ? "year"
      : entity?.subscription === "quarterly"
      ? "quarter"
      : isGlobal
      ? "30 days"
      : entity?.subscription || "monthly";
  const [loading, setLoading] = useState(false);
  const [checkoutSession, setCheckoutSession] = useState(null);
  const [confirmedPayment, setConfirmedPayment] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
  });

  const transactionFee =
    price > 0 && !isGlobal
      ? Math.max(1, Math.ceil(price * 0.01))
      : 0;
  const totalAmount = price + transactionFee;
  const rawCurrency = String(entity?.currency || "GMD").trim().toUpperCase();
  const normalizedCurrency =
    !rawCurrency || rawCurrency === "D" || rawCurrency === "DALASI" ? "GMD" : rawCurrency;

  useEffect(() => {
    if (isOpen) {
      setCheckoutSession(null);
      setConfirmedPayment(false);
      const user = getStoredUser();
      if (user) {
        setFormData((prev) => ({
          fullName: prev.fullName || user.name || "",
          email: prev.email || user.email || "",
        }));
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const validatePayment = () => {
    if (!formData.fullName.trim()) {
      toast.error("Full name is required");
      return false;
    }
    if (!formData.email.trim()) {
      toast.error("Email is required");
      return false;
    }
    return true;
  };

  const handlePayment = async (e) => {
    e.preventDefault();

    const token = getToken();
    if (!token) {
      toast.error("Please log in to make payment and access assessments");
      window.location.href = "/login";
      return;
    }

    if (!validatePayment()) return;
    if (!confirmedPayment) {
      toast.error(`Please confirm the charge of ${formatDalasi(totalAmount)} ${normalizedCurrency} first.`);
      return;
    }

    setLoading(true);
    try {
      const productId = assessmentId || entity?._id || entity?.id;
      let productType = "assessment";
      if (entity?.type === "course") {
        productType = "course";
      } else if (quiz || assessment) {
        productType = "assessment";
      }

      if (!productId) {
        throw new Error("Product ID missing for payment");
      }

      const payload = {
        productType,
        productId,
        amount: totalAmount,
        currency: normalizedCurrency,
        email: formData.email,
        firstName: formData.fullName.split(" ")[0] || "Student",
        lastName: formData.fullName.split(" ").slice(1).join(" ") || "User",
        paymentSource: "Modem Pay",
        paymentMethod: "Modem Pay",
      };

      const initRes = await API.post("/payments/initiate", payload);
      const session = initRes.data?.data;

      if (!session?.paymentId || !session?.paymentUrl) {
        throw new Error("Unable to initiate payment session");
      }

      try {
        window.localStorage.setItem(
          "lastPaymentSession",
          JSON.stringify({
            ...session,
            productType,
            productId,
          })
        );
      } catch (storageError) {
        console.warn("Unable to save payment return context", storageError);
      }

      const isEmbedded = (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })();

      if (isEmbedded) {
        setCheckoutSession({
          paymentId: session.paymentId,
          paymentUrl: session.paymentUrl,
        });
        toast.success("Payment link ready. Open Modem Pay checkout to continue.");
      } else {
        window.location.assign(session.paymentUrl);
      }
    } catch (err) {
      toast.error(
        err.response?.data?.message || err.message || "Payment failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const expiryDate = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000
  ).toLocaleDateString();

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#082B59]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#082B59] text-white px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-[#F5B82E]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Assessment Access Required</h2>
              <p className="text-xs text-slate-300">
                {entity?.title || entity?.name || "WASSCE Assessment Access"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 grid md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/70 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Subscription Plan
              </p>
              <p className="text-2xl font-extrabold text-[#082B59] dark:text-white tabular-nums">
                {formatDalasi(price)}{" "}
                <span className="text-xs font-medium text-slate-500">/{subscription}</span>
              </p>
            </div>

            <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#08B7B0] shrink-0" />
                {isGlobal ? "Full WASSCE assessment access" : "Access to this assessment"}
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#08B7B0] shrink-0" />
                Valid for 30 days (until {expiryDate})
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#08B7B0] shrink-0" />
                Unlimited practice attempts
              </li>
            </ul>
          </div>

          {checkoutSession ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 p-4 space-y-1">
                <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                  Payment Link Ready
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300 tabular-nums">
                  Reference {checkoutSession.paymentId} · Total {formatDalasi(totalAmount)} {normalizedCurrency}
                </p>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400">
                Modem Pay checkout opens in a secure browser tab. After completing payment, click Verify Payment below to unlock access.
              </p>

              <a
                href={checkoutSession.paymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-teal w-full py-3 justify-center"
              >
                Open Modem Pay Checkout
                <ExternalLink className="w-4 h-4" />
              </a>

              <button
                type="button"
                onClick={() => {
                  window.location.assign(
                    `/payment/return?paymentId=${encodeURIComponent(checkoutSession.paymentId)}`
                  );
                }}
                className="btn-outline w-full py-2.5 justify-center text-sm"
              >
                I&apos;ve Completed Payment — Verify Access
              </button>
            </div>
          ) : (
          <form onSubmit={handlePayment} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#082B59] dark:text-slate-200 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                name="fullName"
                value={formData.fullName}
                onChange={handleInputChange}
                placeholder="Enter your full name"
                className="input-field"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#082B59] dark:text-slate-200 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                placeholder="Enter your email address"
                className="input-field"
                required
              />
            </div>

            <div className="p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800 space-y-1.5 text-sm tabular-nums">
              {transactionFee > 0 && (
                <>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Base Price</span>
                    <span>{formatDalasi(price)} {normalizedCurrency}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Processing Fee</span>
                    <span>{formatDalasi(transactionFee)} {normalizedCurrency}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300 font-medium">Total Due ({normalizedCurrency})</span>
                <strong className="text-lg font-extrabold text-[#082B59] dark:text-white">
                  {formatDalasi(totalAmount)} {normalizedCurrency}
                </strong>
              </div>
            </div>

            <label className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-900 dark:text-amber-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmedPayment}
                onChange={(e) => setConfirmedPayment(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-amber-400 text-[#082B59] focus:ring-[#08B7B0]"
              />
              <span>
                I confirm this real payment of <strong>{formatDalasi(totalAmount)} {normalizedCurrency}</strong> via Modem Pay.
              </span>
            </label>

            <button
              type="submit"
              disabled={loading || !confirmedPayment}
              className="btn-teal w-full py-3 justify-center disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Redirecting to checkout..." : `Proceed to Payment (${formatDalasi(totalAmount)} ${normalizedCurrency})`}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>

            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#08B7B0]" />
              Secured payment checkout via Modem Pay
            </p>
          </form>
          )}
        </div>
      </div>
    </div>
  );
}
