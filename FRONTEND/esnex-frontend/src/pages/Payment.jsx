import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams, Link } from "react-router-dom";
import API from "../api/axios";
import toast from "react-hot-toast";
import "../styles/payment-page.css";
import {
  getAssessmentPrice,
  isGlobalAssessment,
} from "../utils/assessmentPricing";

export default function Payment() {
  const navigate = useNavigate();
  const location = useLocation();
  const { productId } = useParams();

  const [course, setCourse] = useState(null);
  const [accessType, setAccessType] = useState("assessment");
  const [loadingProduct, setLoadingProduct] = useState(false);
  const [loading, setLoading] = useState(false);
  const [paymentProcessed, setPaymentProcessed] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [activePaymentId, setActivePaymentId] = useState("");
  const [activeTxId, setActiveTxId] = useState("");

  // Pre-fill user data from sessionStorage/localStorage if available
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

    if (name && !formData.fullName) {
      setFormData((prev) => ({ ...prev, fullName: name }));
    }
    if (email && !formData.email) {
      setFormData((prev) => ({ ...prev, email }));
    }

    if (courseData) {
      setCourse(courseData);
      const isExplicitCourse = access === "full" || access === "course" || Boolean(courseData.lessons || courseData.modules || courseData.curriculum);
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
        } catch (err) {
          // Fallback to course if not found as assessment
        }
      } else {
        try {
          const res = await API.get(`/courses/${productId}`);
          const product = extractProduct(res);
          if (product) {
            foundProduct = product;
            inferredAccess = "course";
          }
        } catch (err) {
          // Fallback to assessment if not found as course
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

  const isCourse = accessType === "course" || accessType === "full";
  const productType = isCourse ? "course" : "assessment";
  const itemTypeLabel = isCourse ? "Course" : "Assessment";
  const accessDurationLabel = isCourse ? "7 Months (Full Access)" : "30 Days Access";

  const isGlobalWassceAssessment = !isCourse && isGlobalAssessment(course);
  const basePrice = isGlobalWassceAssessment
    ? getAssessmentPrice(course)
    : Number(course?.price ?? 0);
  const transactionFee = basePrice > 0 && !isGlobalWassceAssessment
    ? Math.max(1, Math.ceil(basePrice * 0.01))
    : 0;
  const totalAmount = basePrice + transactionFee;
  const productName = course?.title || course?.name || course?.displayName || course?.subject || (isCourse ? "Course" : "Assessment");
  const resolvedProductId = course?._id || course?.id || productId;

  const rawCurrency = course?.currency || "GMD";
  const normalizedCurrency = (rawCurrency === "D" || rawCurrency === "DALASI" || !rawCurrency) ? "GMD" : rawCurrency;

  const handlePayment = async (e) => {
    e.preventDefault();

    const token = sessionStorage.getItem("token") || localStorage.getItem("token");
    if (!token) {
      toast.error("Please log in to complete payment");
      navigate("/login", { state: { from: location.pathname } });
      return;
    }

    if (!validatePayment()) return;

    setLoading(true);
    try {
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
      };

      console.debug("[Payment] initiating payment", { productType, productId: resolvedProductId, currency: normalizedCurrency });
      const response = await API.post("/payments/initiate", payload);
      const data = response.data?.data || response.data;
      const paymentUrl = data?.paymentUrl || data?.checkoutUrl || data?.url;

      if (!paymentUrl) {
        throw new Error(response.data?.message || data?.message || "Failed to generate payment link");
      }

      const pId = data?.paymentId || data?.id || response.data?.paymentId;
      const txId = data?.transactionId || data?.paymentId || response.data?.paymentId;
      setActivePaymentId(pId);
      setActiveTxId(txId);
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

      toast.success("Payment link generated successfully!");
      // Redirect to Modem Pay checkout
      try {
        window.location.href = paymentUrl;
      } catch (redirErr) {
        console.warn("Direct redirect caught:", redirErr);
      }
    } catch (err) {
      console.error("Payment initiation error:", err);
      toast.error(err.response?.data?.message || err.message || "Failed to initiate payment");
    } finally {
      setLoading(false);
    }
  };

  if (loadingProduct) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="payment-processing-spinner"></div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Loading order details...</p>
        </div>
      </div>
    );
  }

  // If already processed or confirmed on this page
  if (paymentProcessed) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 mb-5">
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Payment Successful</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {isCourse
              ? "Your course enrollment is now active. You have full access to all course modules."
              : "Your assessment access is now active for 30 days."}
          </p>
          <div className="mt-8">
            <button
              type="button"
              onClick={() => navigate(isCourse ? `/course/${resolvedProductId}` : `/assessment/${resolvedProductId}`)}
              className="w-full inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors"
            >
              {isCourse ? "Start Course" : "Start Assessment"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 sm:py-14 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-lg">
        {/* Back Link */}
        <div className="mb-6">
          <button
            type="button"
            onClick={() => navigate(-1)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 transition-colors disabled:opacity-50"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back
          </button>
        </div>

        {/* Payment Card */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
          {/* Card Header */}
          <div className="border-b border-slate-100 dark:border-slate-800 pb-5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Payment Details
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Review your order to proceed with Modem Pay
            </p>
          </div>

          {loading ? (
            /* Clear Payment Processing State */
            <div className="py-12 flex flex-col items-center text-center space-y-4">
              <div className="payment-processing-spinner"></div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Generating payment link...
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xs mx-auto">
                  Connecting to secure Modem Pay gateway... Please do not close or refresh this window.
                </p>
              </div>
            </div>
          ) : checkoutUrl ? (
            <div className="mt-6 space-y-6">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/40 p-4 text-center">
                <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-900 dark:text-emerald-300">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h3 className="text-base font-semibold text-emerald-900 dark:text-emerald-200">
                  Payment Link Ready
                </h3>
                <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                  Transaction {activePaymentId} generated for D{totalAmount.toLocaleString()}.
                </p>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 rounded-xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800/80 px-4 py-1 text-sm">
                <div className="flex items-center justify-between py-3">
                  <span className="font-medium text-slate-500 dark:text-slate-400">{itemTypeLabel}</span>
                  <span className="font-semibold text-slate-900 dark:text-white text-right max-w-[200px] truncate">
                    {productName}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <span className="font-medium text-slate-500 dark:text-slate-400">Total Amount</span>
                  <span className="text-base font-bold text-slate-900 dark:text-white">
                    D{totalAmount.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                  Please proceed to Modem Pay to review your order, select your payment method (Wave, QMoney, APS Wallet, AfriMoney), and confirm payment.
                </p>

                <a
                  href={checkoutUrl}
                  target="_top"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    try {
                      if (window.top && window.top !== window) {
                        window.top.location.href = checkoutUrl;
                      } else {
                        window.location.href = checkoutUrl;
                      }
                    } catch (err) {
                      // Handled by standard anchor href
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition-colors text-center cursor-pointer"
                >
                  <span>Proceed to Modem Pay Checkout</span>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                </a>
              </div>

              <p className="text-center text-xs text-slate-400 dark:text-slate-500">
                🔒 Transactions are encrypted and secured with Modem Pay
              </p>
            </div>
          ) : (
            <form onSubmit={handlePayment} className="mt-6 space-y-6">
              {/* Order Information Breakdown */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 rounded-xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800/80 px-4 py-1 text-sm">
                <div className="flex items-center justify-between py-3.5">
                  <span className="font-medium text-slate-500 dark:text-slate-400">{itemTypeLabel}</span>
                  <span className="font-semibold text-slate-900 dark:text-white text-right max-w-[200px] sm:max-w-[250px] truncate">
                    {productName}
                  </span>
                </div>

                <div className="flex items-center justify-between py-3.5">
                  <span className="font-medium text-slate-500 dark:text-slate-400">Amount</span>
                  <span className="text-base font-bold text-slate-900 dark:text-white">
                    D{totalAmount.toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center justify-between py-3.5">
                  <span className="font-medium text-slate-500 dark:text-slate-400">Access Period</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {accessDurationLabel}
                  </span>
                </div>

                <div className="flex items-center justify-between py-3.5">
                  <span className="font-medium text-slate-500 dark:text-slate-400">Payment Method</span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400">
                    <span className="h-2 w-2 rounded-full bg-indigo-600 dark:bg-indigo-400"></span>
                    Modem Pay
                  </span>
                </div>
              </div>

              {/* Payer Information Fields */}
              <div className="space-y-4 pt-1">
                <div>
                  <label htmlFor="fullName" className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="fullName"
                    name="fullName"
                    type="text"
                    required
                    value={formData.fullName}
                    onChange={handleInputChange}
                    placeholder="Enter your full name"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    value={formData.email}
                    onChange={handleInputChange}
                    placeholder="your.email@example.com"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Primary Action Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition-colors disabled:opacity-50"
                >
                  Continue to Payment
                </button>
              </div>

              {/* Security Note */}
              <p className="text-center text-xs text-slate-400 dark:text-slate-500">
                🔒 Transactions are encrypted and secured with Modem Pay
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
