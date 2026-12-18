const KNOWN_ENV_KEYS = [
  "ADMIN_EMAIL",
  "ADMIN_NAME",
  "ADMIN_PASSWORD",
  "CORS_ORIGINS",
  "EMAIL_FROM",
  "EMAIL_HOST",
  "EMAIL_PASS",
  "EMAIL_PORT",
  "EMAIL_USER",
  "FRONTEND_URL",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
  "GMAIL_APP_PASSWORD",
  "GOOGLE_API_KEY",
  "GOOGLE_CLIENT_ID",
  "GROQ_API_KEY",
  "GROQ_MODEL",
  "JWT_SECRET",
  "MODEM_PAY_API_KEY",
  "MODEM_PAY_API_URL",
  "MODEM_PAY_CANCEL_URL",
  "MODEM_PAY_RETURN_URL",
  "MODEM_PAY_SANDBOX",
  "MODEM_PAY_WEBHOOK_SECRET",
  "MODEM_PAY_WEBHOOK_URL",
  "MONGODB_URI",
  "MONGO_URI",
  "OPENAI_API_KEY",
  "OPENAI_EMBEDDING_MODEL",
  "OPENAI_MODEL",
  "PAYSTACK_API_URL",
  "PAYSTACK_CALLBACK_URL",
  "PAYSTACK_PUBLIC_KEY",
  "PAYSTACK_SECRET_KEY",
  "SMTP_FROM",
  "SMTP_HOST",
  "SMTP_PASS",
  "SMTP_PORT",
  "SMTP_USER",
  "SUPPORT_EMAIL",
  "WAVE_API_KEY",
  "WAVE_API_URL",
  "WAVE_WEBHOOK_SECRET",
];

function sanitizeEnvValue(rawValue, keyName = "") {
  if (rawValue === undefined || rawValue === null) return "";
  let value = String(rawValue).trim();
  if (!value) return "";

  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }

  if (keyName) {
    const prefix = `${keyName}=`;
    if (value.startsWith(prefix)) {
      value = value.slice(prefix.length).trim();
    }
  }

  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }

  if (/^bearer\s+/i.test(value) && /_(API_KEY|SECRET_KEY)$/i.test(keyName)) {
    value = value.replace(/^bearer\s+/i, "").trim();
  }

  return value;
}

function sanitizeProcessEnv(keys = KNOWN_ENV_KEYS) {
  for (const key of keys) {
    if (typeof process.env[key] === "string") {
      process.env[key] = sanitizeEnvValue(process.env[key], key);
    }
  }
}

module.exports = {
  sanitizeEnvValue,
  sanitizeProcessEnv,
};
