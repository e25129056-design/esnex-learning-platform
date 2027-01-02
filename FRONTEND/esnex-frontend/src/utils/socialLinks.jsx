export const DEFAULT_SOCIAL_LINKS = {
  tiktok: "https://www.tiktok.com/@esnextechnologies",
  facebook: "https://www.facebook.com/profile.php?id=61589329276676",
  youtube: "https://www.youtube.com/@esnexlearning",
};

export function isSafeExternalUrl(rawUrl) {
  const value = String(rawUrl || "").trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function normalizeSocialUrl(rawUrl, fallback = "") {
  const trimmed = String(rawUrl || "").trim();
  if (trimmed && isSafeExternalUrl(trimmed)) return trimmed;
  if (fallback && isSafeExternalUrl(fallback)) return fallback;
  return "";
}

export function getSocialLinks(homepage) {
  const footerSocial = homepage?.footer?.social || {};
  const contactSocial = homepage?.contact?.social || {};

  const items = [
    {
      key: "tiktok",
      label: "TikTok",
      handle: "@esnextechnologies",
      description: "Quick study tips, WASSCE reminders, and short lessons.",
      accent: "hover:bg-slate-900 hover:text-white hover:border-slate-700",
      badgeClass: "bg-slate-900 text-white dark:bg-white dark:text-slate-900",
      url: normalizeSocialUrl(
        footerSocial.tiktok || contactSocial.tiktok,
        DEFAULT_SOCIAL_LINKS.tiktok
      ),
    },
    {
      key: "facebook",
      label: "Facebook",
      handle: "ESNEX Learning",
      description: "Platform updates, exam announcements, and community support.",
      accent: "hover:bg-[#1877F2] hover:text-white hover:border-[#1877F2]",
      badgeClass: "bg-[#1877F2] text-white",
      url: normalizeSocialUrl(
        footerSocial.facebook || contactSocial.facebook,
        DEFAULT_SOCIAL_LINKS.facebook
      ),
    },
    {
      key: "youtube",
      label: "YouTube",
      handle: "@esnexlearning",
      description: "Video lessons, walkthroughs, and WASSCE preparation guides.",
      accent: "hover:bg-[#FF0000] hover:text-white hover:border-[#FF0000]",
      badgeClass: "bg-[#FF0000] text-white",
      url: normalizeSocialUrl(
        footerSocial.youtube || contactSocial.youtube,
        DEFAULT_SOCIAL_LINKS.youtube
      ),
    },
  ];

  return items.filter((item) => Boolean(item.url));
}

export function TikTokIcon({ className = "w-5 h-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
    </svg>
  );
}

export function FacebookIcon({ className = "w-5 h-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
    </svg>
  );
}

export function YouTubeIcon({ className = "w-5 h-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}

export function SocialPlatformIcon({ platform, className = "w-5 h-5" }) {
  if (platform === "tiktok") return <TikTokIcon className={className} />;
  if (platform === "facebook") return <FacebookIcon className={className} />;
  if (platform === "youtube") return <YouTubeIcon className={className} />;
  return null;
}
