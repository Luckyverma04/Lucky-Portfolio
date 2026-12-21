/**
 * Centralized frontend runtime configuration.
 * All defaults allow the frontend to run completely independently of any backend.
 */

export const DEFAULT_CANONICAL_URL = "https://lucky-portfolio-tau.vercel.app";
export const DEFAULT_OWNER_EMAIL = "lv001490@gmail.com";

function trimTrailingSlash(value) {
  return typeof value === "string" ? value.trim().replace(/\/+$/, "") : "";
}

function readPositiveInt(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
}

/**
 * Strips CR/LF/NUL control characters to prevent email header injection
 * when visitor-supplied text is placed into mailto/Gmail subjects.
 */
export function sanitizeHeaderValue(value, maxLen = 140) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\r\n\0]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, maxLen);
}

/**
 * Normalizes line endings and strips NUL bytes for email body content.
 */
export function sanitizeBodyValue(value, maxLen = 4000) {
  if (typeof value !== "string") return "";
  return value
    .replace(/\0/g, "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, maxLen);
}

export const SITE_URL = trimTrailingSlash(import.meta.env.VITE_SITE_URL) || DEFAULT_CANONICAL_URL;

// Empty string means same-origin relative `/api/*` (ideal for Vercel serverless & Render).
// Set VITE_API_BASE_URL if the frontend and backend are deployed on separate origins.
export const API_BASE_URL = trimTrailingSlash(import.meta.env.VITE_API_BASE_URL);

export const API_CONFIG = {
  timeoutMs: readPositiveInt(import.meta.env.VITE_API_TIMEOUT_MS, 8000),
  backgroundTimeoutMs: readPositiveInt(import.meta.env.VITE_API_BG_TIMEOUT_MS, 4500),
  healthTimeoutMs: readPositiveInt(import.meta.env.VITE_API_HEALTH_TIMEOUT_MS, 3500),
  maxRetries: readPositiveInt(import.meta.env.VITE_API_MAX_RETRIES, 1),
  retryDelayMs: 600,
  maxRetryDelayMs: 5000,
  failureThreshold: 2,
  cooldownMs: readPositiveInt(import.meta.env.VITE_API_COOLDOWN_MS, 30000),
  suspensionCooldownMs: readPositiveInt(import.meta.env.VITE_API_SUSPENSION_COOLDOWN_MS, 120000),
  cacheTtlMs: 5 * 60 * 1000,
};

export function buildApiUrl(path) {
  if (!path || typeof path !== "string") return path;
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

/**
 * Builds an RFC 6068 mailto: URI using encodeURIComponent (%20 spaces, CRLF-safe).
 */
export function buildMailtoHref(email = DEFAULT_OWNER_EMAIL, { subject = "", body = "" } = {}) {
  const safeEmail = sanitizeHeaderValue(email, 180) || DEFAULT_OWNER_EMAIL;
  const safeSubject = sanitizeHeaderValue(subject);
  const safeBody = sanitizeBodyValue(body).replace(/\n/g, "\r\n");
  const parts = [];
  if (safeSubject) parts.push(`subject=${encodeURIComponent(safeSubject)}`);
  if (safeBody) parts.push(`body=${encodeURIComponent(safeBody)}`);
  return parts.length ? `mailto:${safeEmail}?${parts.join("&")}` : `mailto:${safeEmail}`;
}

export function buildGmailComposeHref(email = DEFAULT_OWNER_EMAIL, { subject = "", body = "" } = {}) {
  const safeEmail = sanitizeHeaderValue(email, 180) || DEFAULT_OWNER_EMAIL;
  const safeSubject = sanitizeHeaderValue(subject);
  const safeBody = sanitizeBodyValue(body);
  const parts = [
    "view=cm",
    "fs=1",
    `to=${encodeURIComponent(safeEmail)}`,
  ];
  if (safeSubject) parts.push(`su=${encodeURIComponent(safeSubject)}`);
  if (safeBody) parts.push(`body=${encodeURIComponent(safeBody)}`);
  return `https://mail.google.com/mail/?${parts.join("&")}`;
}
