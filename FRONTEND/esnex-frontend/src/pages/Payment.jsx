import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft, ShieldCheck, CheckCircle2, ArrowRight, CreditCard, ExternalLink } from "lucide-react";
import API from "../api/axios";
import { getToken } from "../utils/auth";
import { getAssessmentPrice, isGlobalAssessment } from "../utils/assessmentPricing";
import { formatDalasi } from "../utils/subjectAssets";

export default function Payment() {
  const navigate = useNavigate();
  const location = useLocation();
  const { productId } = useParams();

  const [course, setCourse] = useState(null);
  const [accessType, setAccessType] = useState("assessment");
  const [loadingProduct, setLoadingProduct] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [activePaymentId, setActivePaymentId] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [confirmedPayment, setConfirmedPayment] = useState(false);
  const submittingRef = useRef(false);

  const storedName = sessionStorage.getItem("name") || localStorage.getItem("name") || "";
  const storedEmail = sessionStorage.getItem("email") || localStorage.getItem("email") || "";
  const [formData, setFormData] = useState({
    fullName: storedName,
    email: storedEmail,
  });

  useEffect(() => {
    const courseData = location.state?.course;
    const access = location.state?.accessType;
    const email = location.state?.email || storedEmail;
    const name = location.state?.name || storedName;
    const isAssessmentRoute = location.pathname.startsWith("/assessment-payment");
    const routeAccessType = isAssessmentRoute ? "assessment" : "course";

    if (name && !formData.fullName) setFormData((prev) => ({ ...prev, fullName: name }));
    if (email && !formData.email) setFormData((prev) => ({ ...prev, email }));

    if (courseData) {
      setCourse(courseData);
      const isExplicitCourse =
        access === "full" ||
        access === "course" ||
        Boolean(courseData.lessons || courseData.modules || courseData.curriculum);
      setAccessType(access || (isExplicitCourse ? "course" : routeAccessType));
      return;
    }

    if (!productId) {
      toast.error("Payment product not found.");
      navigate(isAssessmentRoute ? "/assessments" : "/courses");
      return;
    }

    const loadProduct = async () => {
      setLoadingProduct(true);
      let foundProduct = null;
      let inferredAccess = isAssessmentRoute ? "assessment" : "course";

      const extractProduct = (response) => {
        const payload = response?.data;
        return payload?.data || payload?.assessment || payload?.course || payload || null;
      };

      if (isAssessmentRoute) {
        try {
          const res = await API.get(`/assessments/${productId}`);
          const product = extractProduct(res);
          if (product) {
            foundProduct = product;
            inferredAccess = "assessment";
          }
        } catch {
          // ignored
        }
      } else {
        try {
          const res = await API.get(`/courses/${productId}`);
          const product = extractProduct(res);
          if (product) {
            foundProduct = product;
            inferredAccess = "course";
          }
        } catch {
          // fallback to assessment
        }
        if (!foundProduct) {
          try {
            const res = await API.get(`/assessments/${productId}`);
            const product = extractProduct(res);
            if (product) {
              foundProduct = product;
              inferredAccess = "assessment";
            }
          } catch (err) {
            console.error("Product fetch error:", err);
          }
        }
      }

      if (!foundProduct) {
        toast.error("Payment product not found.");
        navigate(isAssessmentRoute ? "/assessments" : "/courses");
      } else {
        setCourse(foundProduct);
        setAccessType(location.state?.accessType || inferredAccess);
      }
      setLoadingProduct(false);
    };

    loadProduct();
  }, [location, navigate, productId, storedEmail, storedName]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const isCourse = accessType === "course" || accessType === "full";
  const productType = isCourse ? "course" : "assessment";
  const itemTypeLabel = isCourse ? "Course" : "Assessment";
  const accessDurationLabel = isCourse ? "7 Months Full Access" : "30 Days Access";

  const isGlobalWassceAssessment = !isCourse && isGlobalAssessment(course);
  const basePrice = isGlobalWassceAssessment
    ? getAssessmentPrice(course)
    : Number(course?.price ?? 0);
  const transactionFee =
    basePrice > 0 && !isGlobalWassceAssessment ? Math.max(1, Math.ceil(basePrice * 0.01)) : 0;
  const totalAmount = basePrice + transactionFee;
  const productName =
    course?.title ||
    course?.name ||
    course?.displayName ||
    course?.subject ||
    (isCourse ? "Course" : "Assessment");
  const resolvedProductId = course?._id || course?.id || productId;

  const rawCurrency = course?.currency || "GMD";
  const normalizedCurrency =
    rawCurrency === "D" || rawCurrency === "DALASI" || !rawCurrency ? "GMD" : rawCurrency;

  const handlePayment = async (e) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;
    const token = getToken();
    if (!token) {
      toast.error("Please log in to complete payment");
      navigate("/login", { state: { from: location.pathname } });
      return;
    }
    if (!formData.fullName.trim() || !formData.email.trim()) {
      toast.error("Full name and email are required");
      return;
    }
    if (!confirmedPayment) {
      toast.error(`Please confirm the payment amount (${formatDalasi(totalAmount)} ${normalizedCurrency}) before continuing.`);
      return;
    }

    submittingRef.current = true;
    setPaymentError("");
    setLoading(true);
    try {
      const idempotencyStorageKey = `esnex_pay_idem_${productType}_${resolvedProductId}_${totalAmount}`;
      let idempotencyKey = "";
      try {
        idempotencyKey = window.sessionStorage.getItem(idempotencyStorageKey) || "";
        if (!idempotencyKey) {
          idempotencyKey =
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
          window.sessionStorage.setItem(idempotencyStorageKey, idempotencyKey);
        }
      } catch {
        // sessionStorage unavailable
      }

      const payload = {
        productType,
        productId: resolvedProductId,
        amount: totalAmount,
        currency: normalizedCurrency,
        email: formData.email,
        firstName: formData.fullName.trim().split(" ")[0] || "Student",
        lastName: formData.fullName.trim().split(" ").slice(1).join(" ") || "User",
        paymentSource: "Modem Pay",
        paymentMethod: "Modem Pay",
        idempotencyKey: idempotencyKey || undefined,
      };

      const response = await API.post("/payments/initiate", payload);
      const data = response.data?.data || response.data;
      const pId = data?.paymentId || data?.id || response.data?.paymentId;

      if (response.data?.alreadyPaid || response.data?.status === "completed") {
        try {
          window.sessionStorage.removeItem(idempotencyStorageKey);
        } catch {
          // ignore
        }
        toast.success("Your previous payment was confirmed. Unlocking access...");
        navigate(
          `/payment/return?paymentId=${encodeURIComponent(pId || "")}&productId=${encodeURIComponent(
            resolvedProductId
          )}&productType=${encodeURIComponent(productType)}`
        );
        return;
      }

      const paymentUrl = data?.paymentUrl || data?.checkoutUrl || data?.url;
      if (!paymentUrl) {
        throw new Error(
          response.data?.message || data?.message || "Failed to generate payment link"
        );
      }

      const txId = data?.transactionId || data?.paymentId || response.data?.paymentId;
      setActivePaymentId(pId);
      setCheckoutUrl(paymentUrl);

      window.localStorage.setItem(
        "lastPaymentSession",
        JSON.stringify({
          paymentId: pId,
          transactionId: txId,
          productId: resolvedProductId,
          productType,
          amount: totalAmount,
          courseTitle: productName,
          createdAt: Date.now(),
        })
      );

      if (response.data?.reusedSession) {
        toast.success("Resuming your existing pending payment session to avoid a duplicate charge.");
        return;
      }

      const isEmbedded = (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })();

      if (isEmbedded) {
        toast.success("Payment link ready. Open Modem Pay checkout to continue.");
      } else {
        toast.success("Redirecting to secure checkout...");
        try {
          window.location.assign(paymentUrl);
        } catch {
          // fallback anchor rendered below
        }
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Failed to initiate payment";
      setPaymentError(msg);
      toast.error(msg);
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  if (loadingProduct) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 border-4 border-[#082B59] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Loading checkout details...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-slate-950 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-xl mx-auto space-y-5">
        <button
          type="button"
          onClick={() => navigate(-1)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#082B59] dark:text-[#08B7B0] hover:underline disabled:opacity-50"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="bg-[#082B59] text-white p-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#F5B82E]">
                ESNEX Secure Checkout
              </p>
              <h1 className="text-2xl font-extrabold mt-0.5">Order Summary</h1>
            </div>
            <CreditCard className="w-8 h-8 text-[#08B7B0] shrink-0" />
          </div>

          <div className="p-6 sm:p-8">
            {loading ? (
              <div className="py-12 flex flex-col items-center text-center gap-4">
                <div className="w-10 h-10 border-4 border-[#08B7B0] border-t-transparent rounded-full animate-spin" />
                <div>
                  <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
                    Generating Checkout Link...
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Connecting to Modem Pay. Please wait a moment.
                  </p>
                </div>
              </div>
            ) : checkoutUrl ? (
              <div className="space-y-5">
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 p-4 flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                      Payment Link Ready
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 tabular-nums">
                      Reference {activePaymentId} · Total {formatDalasi(totalAmount)}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Complete your payment via Modem Pay using Wave, QMoney, AfriMoney, APS Wallet, or Card.
                </p>

                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-teal w-full py-3.5 text-sm"
                >
                  Open Modem Pay Checkout
                  <ExternalLink className="w-4 h-4" />
                </a>

                {activePaymentId && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/payment/return?paymentId=${encodeURIComponent(activePaymentId)}`)
                    }
                    className="btn-outline w-full py-3 text-sm"
                  >
                    I&apos;ve Completed Payment — Verify Access
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handlePayment} className="space-y-6">
                <div className="rounded-xl bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700 px-4 text-sm">
                  <div className="py-3 flex justify-between gap-4">
                    <span className="text-slate-500">{itemTypeLabel}</span>
                    <span className="font-bold text-[#082B59] dark:text-white text-right">
                      {productName}
                    </span>
                  </div>
                  <div className="py-3 flex justify-between gap-4">
                    <span className="text-slate-500">Access Period</span>
                    <span className="font-semibold text-[#082B59] dark:text-white">
                      {accessDurationLabel}
                    </span>
                  </div>
                  <div className="py-3 flex justify-between gap-4">
                    <span className="text-slate-500">Currency</span>
                    <span className="font-semibold text-[#082B59] dark:text-white">
                      {normalizedCurrency} (Gambian Dalasi)
                    </span>
                  </div>
                  {transactionFee > 0 && (
                    <div className="py-3 flex justify-between gap-4">
                      <span className="text-slate-500">Processing Fee</span>
                      <span className="font-medium tabular-nums">{formatDalasi(transactionFee)} {normalizedCurrency}</span>
                    </div>
                  )}
                  <div className="py-3.5 flex justify-between gap-4">
                    <span className="font-bold text-[#082B59] dark:text-white">Total Amount</span>
                    <span className="text-lg font-extrabold text-[#082B59] dark:text-[#08B7B0] tabular-nums">
                      {formatDalasi(totalAmount)} {normalizedCurrency}
                    </span>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label htmlFor="pay-name" className="block text-sm font-semibold mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="pay-name"
                      name="fullName"
                      type="text"
                      required
                      value={formData.fullName}
                      onChange={handleInputChange}
                      placeholder="Enter your full name"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label htmlFor="pay-email" className="block text-sm font-semibold mb-1.5">
                      Receipt Email Address
                    </label>
                    <input
                      id="pay-email"
                      name="email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={handleInputChange}
                      placeholder="name@example.com"
                      className="input-field"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-3.5 space-y-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <p className="font-semibold">
                    Real Payment Confirmation ({formatDalasi(totalAmount)} {normalizedCurrency})
                  </p>
                  <p className="text-amber-800 dark:text-amber-300">
                    Clicking continue creates a Modem Pay checkout for a real payment in Gambian Dalasi ({normalizedCurrency}). Access activates only after Modem Pay confirms the completed transaction.
                  </p>
                  <label className="flex items-start gap-2.5 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={confirmedPayment}
                      onChange={(e) => setConfirmedPayment(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-amber-400 text-[#082B59] focus:ring-[#08B7B0]"
                    />
                    <span className="font-medium text-[#082B59] dark:text-white">
                      I confirm the amount of {formatDalasi(totalAmount)} {normalizedCurrency} and authorize opening Modem Pay checkout.
                    </span>
                  </label>
                </div>

                {paymentError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-300"
                  >
                    {paymentError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || !confirmedPayment}
                  className="btn-teal w-full py-3.5 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Continue to Payment ({formatDalasi(totalAmount)} {normalizedCurrency})
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-[#08B7B0]" />
                  <span>Verified Wave, QMoney, AfriMoney &amp; Modem Pay Checkout</span>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
