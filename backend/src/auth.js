import "./env.js";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";

export const ADMIN_COOKIE = "portfolio_admin_token";
export const IGNORE_COOKIE = "lv_ignore_owner";

function sha256(val) {
  return crypto.createHash("sha256").update(String(val)).digest();
}

export function isAuthConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.JWT_SECRET);
}

export function isHttpsRequest(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  return Boolean(req.secure || proto === "https");
}

export function cookieOptions(req, maxAgeMs = 24 * 60 * 60 * 1000) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: maxAgeMs,
  };
}

export function ignoreCookieOptions(req, maxAgeMs = 365 * 24 * 60 * 60 * 1000) {
  return {
    httpOnly: false,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: maxAgeMs,
  };
}

export function verifyAdminPassword(input) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || typeof input !== "string" || !input.length) return false;
  return crypto.timingSafeEqual(sha256(input), sha256(expected));
}

export function signAdminToken() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured");
  return jwt.sign({ role: "admin" }, secret, { algorithm: "HS256", expiresIn: "24h" });
}

export function extractAdminToken(req) {
  const cookieToken = req.cookies?.[ADMIN_COOKIE];
  if (cookieToken && typeof cookieToken === "string") return cookieToken;

  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  return null;
}

export function getAdminSession(req) {
  const secret = process.env.JWT_SECRET;
  if (!secret || !process.env.ADMIN_PASSWORD) return null;
  const token = extractAdminToken(req);
  if (!token) return null;

  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
    if (payload?.role !== "admin") return null;
    return payload;
  } catch {
    return null;
  }
}

export function requireAdmin(req, res, next) {
  if (!isAuthConfigured()) {
    return res.status(503).json({ error: "Admin auth is not configured on the server." });
  }

  const payload = getAdminSession(req);
  if (!payload) {
    return res.status(401).json({ error: "Authentication required or session expired." });
  }

  req.admin = payload;
  return next();
}
