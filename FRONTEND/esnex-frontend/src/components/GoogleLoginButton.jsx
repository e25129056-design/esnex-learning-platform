import { useEffect, useRef } from "react";
import toast from "react-hot-toast";
import API from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

const rawGoogleClientId = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
export const isGoogleSignInConfigured =
  Boolean(rawGoogleClientId) && !/your_google_client_id/i.test(rawGoogleClientId);

export default function GoogleLoginButton() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const googleButtonRef = useRef(null);
  const responseHandlerRef = useRef(null);

  useEffect(() => {
    responseHandlerRef.current = async (response) => {
      try {
        const { data } = await API.post("/auth/google", {
          credential: response.credential,
        });

        login({
          token: data.token,
          role: data.role,
          name: data.name,
          email: data.email,
          userId: data.userId,
        });

        toast.success("Signed in with Google");
        const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
        const isAdmin = adminRoles.includes(data.role) || adminRoles.includes(data.roleString);
        navigate(isAdmin ? "/admin" : "/dashboard", { replace: true });
      } catch (error) {
        console.error("Google Login Error:", error);
        toast.error(error?.response?.data?.message || "Google login failed");
      }
    };
  }, [login, navigate]);

  useEffect(() => {
    if (!isGoogleSignInConfigured) {
      return undefined;
    }

    const initializeGoogle = () => {
      if (!window.google?.accounts?.id || !googleButtonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: rawGoogleClientId,
        callback: (response) => responseHandlerRef.current?.(response),
        auto_select: false,
        cancel_on_tap_outside: true,
      });

      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: "outline",
        size: "large",
        width: "100%",
        text: "continue_with",
        shape: "rectangular",
        logo_alignment: "left",
      });
    };

    if (window.google?.accounts?.id) {
      initializeGoogle();
      return undefined;
    }

    const script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (script) {
      script.addEventListener("load", initializeGoogle);
      return () => script.removeEventListener("load", initializeGoogle);
    }

    return undefined;
  }, []);

  if (!isGoogleSignInConfigured) {
    return null;
  }

  return (
    <div className="w-full">
      <div ref={googleButtonRef} className="w-full min-h-[44px]"></div>
    </div>
  );
}
