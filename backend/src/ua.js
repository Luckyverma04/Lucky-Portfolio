import crypto from "node:crypto";

export function hashIdentifier(value, saltSource = process.env.JWT_SECRET || "portfolio-footprint-salt") {
  if (!value) return null;
  return crypto.createHmac("sha256", saltSource).update(String(value)).digest("hex").slice(0, 24);
}

export function extractClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) return realIp.trim();
  return req.ip || req.socket?.remoteAddress || "";
}

export function extractGeo(req) {
  const rawCountry =
    req.headers["x-vercel-ip-country"] ||
    req.headers["cf-ipcountry"] ||
    req.headers["x-geo-country"] ||
    req.headers["x-country-code"] ||
    null;

  const rawCity =
    req.headers["x-vercel-ip-city"] ||
    req.headers["cf-ipcity"] ||
    req.headers["x-geo-city"] ||
    null;

  const decode = (v) => {
    if (!v || typeof v !== "string") return null;
    try {
      return decodeURIComponent(v).trim() || null;
    } catch {
      return v.trim() || null;
    }
  };

  return {
    country: decode(rawCountry),
    city: decode(rawCity),
  };
}

export function parseUserAgent(ua = "") {
  const s = String(ua);
  let deviceType = "desktop";
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(s)) {
    deviceType = "tablet";
  } else if (/mobile|iphone|ipod|android.*mobile|blackberry|iemobile|opera mini/i.test(s)) {
    deviceType = "mobile";
  }

  let os = "Other";
  if (/windows nt/i.test(s)) os = "Windows";
  else if (/iphone|ipad|ipod/i.test(s)) os = "iOS";
  else if (/android/i.test(s)) os = "Android";
  else if (/mac os x|macintosh/i.test(s)) os = "macOS";
  else if (/cros/i.test(s)) os = "ChromeOS";
  else if (/linux/i.test(s)) os = "Linux";

  let browser = "Other";
  if (/edg\//i.test(s)) browser = "Edge";
  else if (/opr\//i.test(s) || /opera/i.test(s)) browser = "Opera";
  else if (/chrome|crios/i.test(s) && !/edg\//i.test(s)) browser = "Chrome";
  else if (/firefox|fxios/i.test(s)) browser = "Firefox";
  else if (/safari/i.test(s) && !/chrome|crios|android/i.test(s)) browser = "Safari";

  return { deviceType, os, browser };
}
