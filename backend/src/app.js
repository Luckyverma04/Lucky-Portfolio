import "./env.js";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import cors from "cors";
import { getDb } from "./db.js";
import {
  ADMIN_COOKIE,
  IGNORE_COOKIE,
  cookieOptions,
  getAdminSession,
  ignoreCookieOptions,
  isAuthConfigured,
  requireAdmin,
  signAdminToken,
  verifyAdminPassword,
} from "./auth.js";
import { extractClientIp, extractGeo, hashIdentifier, parseUserAgent } from "./ua.js";

// Non-fatal startup configuration warnings (never crash public portfolio/health endpoints)
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.warn("⚠️  ADMIN AUTH WARNING: JWT_SECRET is not configured; admin routes will return 503.");
} else if (JWT_SECRET.length < 32) {
  console.warn(
    `⚠️  SECURITY WARNING: JWT_SECRET is short (${JWT_SECRET.length} chars); recommend 32+ characters.`
  );
}

if (!process.env.ADMIN_PASSWORD) {
  console.warn("⚠️  ADMIN AUTH WARNING: ADMIN_PASSWORD is not configured; admin routes will return 503.");
}

function normalizeOrigin(origin) {
  if (!origin || typeof origin !== "string") return "";
  return origin.trim().replace(/\/+$/, "");
}

function parseOriginList(value) {
  if (!value || typeof value !== "string") return [];
  return value
    .split(",")
    .map((entry) => normalizeOrigin(entry))
    .filter(Boolean);
}

function buildAllowedOrigins() {
  return new Set(
    [
      "http://localhost:5173",
      "http://localhost:4173",
      "http://localhost:3001",
      "http://127.0.0.1:5173",
      "http://127.0.0.1:4173",
      "http://127.0.0.1:3001",
      "https://lucky-portfolio-e8rc.onrender.com",
      "https://lucky-portfolio-main.onrender.com",
      "https://lucky-portfolio-tau.vercel.app",
      "https://lucky-verma.vercel.app",
      normalizeOrigin(process.env.SITE_URL),
      normalizeOrigin(process.env.VITE_SITE_URL),
      process.env.VERCEL_URL ? normalizeOrigin(`https://${process.env.VERCEL_URL}`) : "",
      normalizeOrigin(process.env.RENDER_EXTERNAL_URL),
      ...parseOriginList(process.env.CORS_ORIGIN),
      ...parseOriginList(process.env.ALLOWED_ORIGINS),
    ].filter(Boolean)
  );
}

function isSameHostOrigin(req, normalizedOrigin) {
  const host = req.get("x-forwarded-host") || req.get("host");
  if (!host || !normalizedOrigin) return false;
  try {
    const parsed = new URL(normalizedOrigin);
    return parsed.host.toLowerCase() === host.split(",")[0].trim().toLowerCase();
  } catch {
    return false;
  }
}

function isAllowedOrigin(req, origin, allowedOrigins) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return true;
  return allowedOrigins.has(normalized) || isSameHostOrigin(req, normalized);
}

// Rate limiting for contact form (in-memory; for multi-instance deployments use a shared store)
const contactRateMap = new Map();
const CONTACT_RATE_LIMIT = 5;
const CONTACT_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

function isContactRateLimited(ipKey) {
  if (!ipKey) return false;
  const now = Date.now();
  const recent = (contactRateMap.get(ipKey) || []).filter((ts) => now - ts < CONTACT_RATE_WINDOW_MS);
  if (recent.length >= CONTACT_RATE_LIMIT) {
    contactRateMap.set(ipKey, recent);
    return true;
  }
  recent.push(now);
  contactRateMap.set(ipKey, recent);
  return false;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const CONTACT_STATUSES = new Set(["new", "read", "replied", "archived"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseBody(req) {
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return req.body && typeof req.body === "object" ? req.body : {};
}

function cleanStr(val, max = 300) {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function cleanInt(val, min = 0, max = 86400000) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function num(val) {
  if (typeof val === "bigint") return Number(val);
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function isBotOrAdmin(reqPath, ua) {
  if (typeof reqPath === "string" && reqPath.startsWith("/admin")) return true;
  if (/bot|crawler|spider|headless|lighthouse/i.test(ua || "")) return true;
  return false;
}

function referrerHost(referrer, utmSource) {
  if (utmSource) return `utm:${utmSource}`;
  if (!referrer) return "Direct";
  try {
    return new URL(referrer).hostname.replace(/^www\./, "") || "Direct";
  } catch {
    return referrer.slice(0, 40) || "Direct";
  }
}

function locationLabel(city, country) {
  if (city && country) return `${city}, ${country}`;
  if (country) return country;
  return "Unknown / Local";
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

// Create and configure Express app
export function createApp(distDir = null) {
  const app = express();
  app.set("trust proxy", 1);

  const allowedOrigins = buildAllowedOrigins();

  // Serve built static assets BEFORE Helmet/CORS so /assets/* are always served with exact MIME types
  // and missing /assets/* files immediately return 404 instead of falling through to SPA HTML.
  if (distDir) {
    app.use(express.static(distDir, { maxAge: "1y", index: false }));
    app.use((req, res, next) => {
      if (req.method === "GET" && req.path.startsWith("/assets/")) {
        return res.status(404).type("text/plain").send("Not Found");
      }
      return next();
    });
  }

  // Security headers with Helmet configured for Vite React, Google Fonts, EmailJS, and Three.js/R3F
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
          imgSrc: ["'self'", "data:", "blob:"],
          connectSrc: ["'self'", "blob:", "data:", "https://api.emailjs.com"],
          workerSrc: ["'self'", "blob:"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
      hsts:
        process.env.NODE_ENV === "production"
          ? {
              maxAge: 31536000,
              includeSubDomains: true,
              preload: true,
            }
          : false,
    })
  );

  // Per-request CORS evaluation: never throw an unhandled error on disallowed origins and never emit wildcard credentialed CORS.
  const corsMiddleware = cors((req, callback) => {
    const reqOrigin = req.headers.origin;
    const allowed = Boolean(reqOrigin) && isAllowedOrigin(req, reqOrigin, allowedOrigins);
    callback(null, {
      origin: allowed ? reqOrigin : false,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    });
  });

  app.use(corsMiddleware);
  app.options(/.*/, corsMiddleware);

  // Cookie parser & body parsing with size limits
  app.use(cookieParser());
  app.use(express.json({ limit: "64kb" }));
  app.use(express.text({ type: "text/plain", limit: "64kb" }));

  // Origin/Referer check for state-changing admin endpoints alongside httpOnly SameSite cookies
  app.use("/api/admin", (req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const originHeader = req.headers.origin;
    if (originHeader) {
      if (!isAllowedOrigin(req, originHeader, allowedOrigins)) {
        return res.status(403).json({ error: "Cross-origin admin request denied." });
      }
      return next();
    }
    const referer = req.headers.referer;
    if (referer) {
      try {
        const refOrigin = new URL(referer).origin;
        if (!isAllowedOrigin(req, refOrigin, allowedOrigins)) {
          return res.status(403).json({ error: "Cross-origin admin referer denied." });
        }
      } catch {
        return res.status(403).json({ error: "Invalid referer header." });
      }
    }
    return next();
  });

app.get("/api/health", async (_req, res) => {
  const db = getDb();
  let dbReachable = false;
  if (db) {
    try {
      await db.$queryRaw`SELECT 1`;
      dbReachable = true;
    } catch {
      dbReachable = false;
    }
  }
  res.json({
    ok: true,
    dbConfigured: Boolean(process.env.DATABASE_URL),
    dbReachable,
    authConfigured: isAuthConfigured(),
  });
});

function isOwnerIgnoredReq(req, body) {
  return req.cookies?.[IGNORE_COOKIE] === "1" || body?.ignoreOwner === true;
}

app.post("/api/track/session", async (req, res) => {
  try {
    const db = getDb();
    if (!db) return res.json({ ok: true, skipped: true });

    const body = parseBody(req);
    if (isOwnerIgnoredReq(req, body)) {
      return res.json({ ok: true, skipped: true, ignoredOwner: true });
    }
    const sessionId = cleanStr(body.sessionId, 80);
    const entryPath = cleanStr(body.entryPath, 200) || "/";
    const ua = req.headers["user-agent"] || "";

    if (!sessionId || isBotOrAdmin(entryPath, ua)) {
      return res.json({ ok: true, skipped: true });
    }

    const ip = extractClientIp(req);
    const ipHash = hashIdentifier(ip);
    const visitorSeed = cleanStr(body.visitorToken, 80) || `${ip}:${ua}`;
    const visitorHash = hashIdentifier(`${visitorSeed}:${ipHash || ""}`) || "anonymous";
    const { deviceType, os, browser } = parseUserAgent(ua);
    const { country, city } = extractGeo(req);

    const referrer = cleanStr(body.referrer, 500);
    const utmSource = cleanStr(body.utmSource, 120);
    const utmMedium = cleanStr(body.utmMedium, 120);
    const utmCampaign = cleanStr(body.utmCampaign, 120);
    const screenWidth = body.screenWidth ? cleanInt(body.screenWidth, 100, 10000) : null;
    const screenHeight = body.screenHeight ? cleanInt(body.screenHeight, 100, 10000) : null;

    await db.visitorSession.upsert({
      where: { sessionId },
      create: {
        sessionId,
        visitorHash,
        ipHash,
        entryPath,
        exitPath: entryPath,
        referrer,
        utmSource,
        utmMedium,
        utmCampaign,
        deviceType,
        os,
        browser,
        screenWidth,
        screenHeight,
        country,
        city,
        userAgent: cleanStr(ua, 400),
      },
      update: {
        visitorHash,
        lastSeenAt: new Date(),
        ...(referrer !== null ? { referrer } : {}),
        ...(utmSource !== null ? { utmSource } : {}),
        ...(utmMedium !== null ? { utmMedium } : {}),
        ...(utmCampaign !== null ? { utmCampaign } : {}),
        ...(screenWidth !== null ? { screenWidth } : {}),
        ...(screenHeight !== null ? { screenHeight } : {}),
      },
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("Track session error:", err?.code || "", err?.message || err);
    return res.status(200).json({ ok: false });
  }
});

async function handleSingleEvent(db, req, sessionId, visitorToken, ev) {
  const path = cleanStr(ev.path, 200) || "/";
  const ua = req.headers["user-agent"] || "";
  if (isBotOrAdmin(path, ua)) return;

  const ip = extractClientIp(req);
  const ipHash = hashIdentifier(ip);
  const visitorSeed = cleanStr(visitorToken || ev.visitorToken, 80) || `${sessionId}:${ip}:${ua}`;
  const visitorHash = hashIdentifier(`${visitorSeed}:${ipHash || ""}`) || "anonymous";
  const { deviceType, os, browser } = parseUserAgent(ua);
  const { country, city } = extractGeo(req);

  await db.visitorSession.upsert({
    where: { sessionId },
    create: {
      sessionId,
      visitorHash,
      ipHash,
      entryPath: path,
      exitPath: path,
      deviceType,
      os,
      browser,
      country,
      city,
      userAgent: cleanStr(ua, 400),
    },
    update: {
      lastSeenAt: new Date(),
      exitPath: path,
    },
  });

  if (ev.type === "page_enter") {
    const pageViewId = cleanStr(ev.pageViewId, 80);
    if (!pageViewId) return;
    await db.pageView.upsert({
      where: { id: pageViewId },
      create: {
        id: pageViewId,
        sessionId,
        path,
        title: cleanStr(ev.title, 200),
        sequenceIndex: cleanInt(ev.sequenceIndex, 0, 5000),
      },
      update: {
        path,
        title: cleanStr(ev.title, 200),
      },
    });
    return;
  }

  if (ev.type === "page_dwell") {
    const durationMs = cleanInt(ev.durationMs, 0, 10800000);
    const pageViewId = cleanStr(ev.pageViewId, 80);
    if (durationMs > 0) {
      await db.visitorSession.update({
        where: { sessionId },
        data: {
          totalDurationMs: { increment: durationMs },
          lastSeenAt: new Date(),
          exitPath: path,
        },
      });
    }
    if (pageViewId) {
      const existing = await db.pageView.findUnique({ where: { id: pageViewId }, select: { id: true } });
      if (existing) {
        await db.pageView.update({
          where: { id: pageViewId },
          data: {
            durationMs: { increment: durationMs },
            leftAt: ev.finalize ? new Date() : undefined,
          },
        });
      }
    }
    return;
  }

  if (ev.type === "interaction" || ev.type === "section_dwell") {
    const eventType = cleanStr(ev.eventType || ev.type, 60) || "interaction";
    const target = cleanStr(ev.target, 300) || path;
    await db.interactionEvent.create({
      data: {
        sessionId,
        type: eventType,
        target,
        path,
        metadata: ev.metadata && typeof ev.metadata === "object" ? ev.metadata : undefined,
      },
    });
  }
}

app.post("/api/track/event", async (req, res) => {
  try {
    const db = getDb();
    if (!db) return res.json({ ok: true, skipped: true });

    const body = parseBody(req);
    if (isOwnerIgnoredReq(req, body)) {
      return res.json({ ok: true, skipped: true, ignoredOwner: true });
    }
    const sessionId = cleanStr(body.sessionId, 80);
    if (!sessionId) return res.json({ ok: true, skipped: true });

    const visitorToken = cleanStr(body.visitorToken, 80);
    if (body.type === "batch" && Array.isArray(body.events)) {
      for (const ev of body.events.slice(0, 20)) {
        await handleSingleEvent(db, req, sessionId, visitorToken, ev);
      }
    } else {
      await handleSingleEvent(db, req, sessionId, visitorToken, body);
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("Track event error:", err?.code || "", err?.message || err);
    return res.status(200).json({ ok: false });
  }
});

app.post("/api/admin/login", async (req, res) => {
  try {
    const { password, sessionId } = parseBody(req);
    if (!isAuthConfigured()) {
      return res.status(503).json({ error: "ADMIN_PASSWORD or JWT_SECRET is not configured." });
    }
    if (!verifyAdminPassword(password)) {
      return res.status(401).json({ error: "Invalid password." });
    }

    const token = signAdminToken();
    res.cookie(ADMIN_COOKIE, token, cookieOptions(req));
    res.cookie(IGNORE_COOKIE, "1", ignoreCookieOptions(req));

    // Remove the owner's active browsing session so logging in never pollutes visitor stats
    const cleanSid = cleanStr(sessionId, 80);
    if (cleanSid) {
      const db = getDb();
      if (db) {
        await db.visitorSession.deleteMany({ where: { sessionId: cleanSid } }).catch(() => {});
      }
    }

    return res.json({ ok: true, authenticated: true, ignoreOwner: true });
  } catch (err) {
    console.error("Admin login error:", err?.message || err);
    return res.status(500).json({ error: "Login failed due to server configuration." });
  }
});

app.post("/api/admin/ignore-browser", requireAdmin, (req, res) => {
  const { enabled } = parseBody(req);
  const shouldIgnore = Boolean(enabled);
  if (shouldIgnore) {
    res.cookie(IGNORE_COOKIE, "1", ignoreCookieOptions(req));
  } else {
    const opts = ignoreCookieOptions(req, 0);
    res.clearCookie(IGNORE_COOKIE, {
      httpOnly: opts.httpOnly,
      sameSite: opts.sameSite,
      secure: opts.secure,
      path: opts.path,
    });
  }
  return res.json({ ok: true, ignored: shouldIgnore });
});

app.post("/api/admin/logout", (req, res) => {
  const opts = cookieOptions(req, 0);
  res.clearCookie(ADMIN_COOKIE, {
    httpOnly: opts.httpOnly,
    sameSite: opts.sameSite,
    secure: opts.secure,
    path: opts.path,
  });
  return res.json({ ok: true });
});

// Returns 200 with { authenticated: boolean } so checking auth on /admin/login never triggers spurious 401 console errors.
app.get("/api/admin/me", (req, res) => {
  const session = getAdminSession(req);
  res.json({
    authenticated: Boolean(session),
    configured: isAuthConfigured(),
  });
});

app.get("/api/admin/analytics", requireAdmin, async (req, res) => {
  try {
    const db = getDb();
    if (!db) {
      return res.status(503).json({ error: "DATABASE_URL is not configured." });
    }

    const range = String(req.query.range || "30d");
    const startDateParam = cleanStr(req.query.startDate, 30);
    const endDateParam = cleanStr(req.query.endDate, 30);

    const now = new Date();
    let since = null;
    let until = null;

    if (startDateParam || endDateParam) {
      if (startDateParam) {
        const d = new Date(`${startDateParam}T00:00:00.000Z`);
        if (!Number.isNaN(d.getTime())) since = d;
      }
      if (endDateParam) {
        const d = new Date(`${endDateParam}T23:59:59.999Z`);
        if (!Number.isNaN(d.getTime())) until = d;
      }
    } else if (range === "24h") {
      since = new Date(now.getTime() - 24 * 3600000);
    } else if (range === "7d") {
      since = new Date(now.getTime() - 7 * 86400000);
    } else if (range === "30d") {
      since = new Date(now.getTime() - 30 * 86400000);
    } else if (range === "90d") {
      since = new Date(now.getTime() - 90 * 86400000);
    }

    const whereSession =
      since || until
        ? {
            entryTime: {
              ...(since ? { gte: since } : {}),
              ...(until ? { lte: until } : {}),
            },
          }
        : {};

    const rawSessions = await db.visitorSession.findMany({
      where: whereSession,
      orderBy: { entryTime: "desc" },
      take: 500,
      include: {
        pageViews: {
          orderBy: [{ sequenceIndex: "asc" }, { enteredAt: "asc" }],
        },
        interactions: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    // Count total sessions per visitorHash across all history to classify new vs returning accurately
    const uniqueHashes = [...new Set(rawSessions.map((s) => s.visitorHash).filter(Boolean))];
    const visitorTotals = new Map();
    if (uniqueHashes.length) {
      const grouped = await db.visitorSession.groupBy({
        by: ["visitorHash"],
        where: { visitorHash: { in: uniqueHashes } },
        _count: { _all: true },
      });
      for (const row of grouped) {
        visitorTotals.set(row.visitorHash, num(row._count?._all));
      }
    }

    // Build filter option lists from the full date-window dataset before applying granular filters
    const optCountries = new Set();
    const optReferrers = new Set();
    const optPages = new Set();
    const optDevices = new Set();

    const enriched = rawSessions.map((s) => {
      const pageViews = Array.isArray(s.pageViews) ? s.pageViews : [];
      const interactions = Array.isArray(s.interactions) ? s.interactions : [];
      const loc = locationLabel(s.city, s.country);
      const ref = referrerHost(s.referrer, s.utmSource);
      const dev = s.deviceType || "desktop";
      const totalForVisitor = visitorTotals.get(s.visitorHash) || 1;
      const visitorType = totalForVisitor > 1 ? "returning" : "new";

      optCountries.add(loc);
      optReferrers.add(ref);
      optDevices.add(dev);
      for (const pv of pageViews) {
        if (pv?.path) optPages.add(pv.path);
      }

      return {
        ...s,
        totalDurationMs: num(s.totalDurationMs),
        locationLabel: loc,
        referrerLabel: ref,
        deviceLabel: dev,
        visitorType,
        sessionCount: totalForVisitor,
        pageViews,
        interactions,
      };
    });

    // Apply optional granular filters from query params
    const filterDevice = cleanStr(req.query.device, 30);
    const filterCountry = cleanStr(req.query.country, 120);
    const filterReferrer = cleanStr(req.query.referrer, 120);
    const filterPage = cleanStr(req.query.page, 200);
    const filterVisitorType = cleanStr(req.query.visitorType, 20);
    const searchQ = cleanStr(req.query.q, 120)?.toLowerCase() || "";

    const sessions = enriched.filter((s) => {
      if (filterDevice && filterDevice !== "all" && s.deviceLabel !== filterDevice) return false;
      if (filterCountry && filterCountry !== "all" && s.locationLabel !== filterCountry) return false;
      if (filterReferrer && filterReferrer !== "all" && s.referrerLabel !== filterReferrer) return false;
      if (filterVisitorType && filterVisitorType !== "all" && s.visitorType !== filterVisitorType) return false;
      if (filterPage && filterPage !== "all") {
        const visitedPage = s.entryPath === filterPage || s.pageViews.some((pv) => pv.path === filterPage);
        if (!visitedPage) return false;
      }
      if (searchQ) {
        const hay = [
          s.sessionId,
          s.visitorHash,
          s.entryPath,
          s.exitPath,
          s.locationLabel,
          s.browser,
          s.os,
          s.deviceLabel,
          s.referrerLabel,
          s.utmCampaign,
          ...s.pageViews.map((pv) => pv.path),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    const totalVisits = sessions.length;
    const uniqueVisitors = new Set(sessions.map((s) => s.visitorHash)).size;
    const returningVisitors = new Set(
      sessions.filter((s) => s.visitorType === "returning").map((s) => s.visitorHash)
    ).size;
    const newVisitors = Math.max(0, uniqueVisitors - returningVisitors);

    const durations = sessions.map((s) => s.totalDurationMs);
    const totalDurationMs = durations.reduce((acc, d) => acc + d, 0);
    const avgDurationMs = totalVisits ? Math.round(totalDurationMs / totalVisits) : 0;
    const medianDurationMs = median(durations);
    const totalPageViews = sessions.reduce((acc, s) => acc + s.pageViews.length, 0);
    const avgPagesPerSession = totalVisits ? Number((totalPageViews / totalVisits).toFixed(1)) : 0;
    const totalInteractions = sessions.reduce((acc, s) => acc + s.interactions.length, 0);
    const activeCutoff = now.getTime() - 24 * 3600000;
    const activeLast24h = sessions.filter((s) => new Date(s.entryTime).getTime() >= activeCutoff).length;

    const dailyMap = new Map();
    const hourlyCounts = Array.from({ length: 24 }, (_, hour) => ({
      hour: `${String(hour).padStart(2, "0")}:00`,
      visits: 0,
    }));
    const weekdayCounts = WEEKDAYS.map((day) => ({ day, visits: 0 }));

    const pageMap = new Map();
    const projectMap = new Map();
    const sectionMap = new Map();
    const deviceMap = new Map();
    const browserMap = new Map();
    const osMap = new Map();
    const countryMap = new Map();
    const referrerMap = new Map();

    const bump = (map, key, inc = 1) => {
      const k = key || "Unknown";
      map.set(k, (map.get(k) || 0) + inc);
    };

    for (const s of sessions) {
      const dt = new Date(s.entryTime);
      const day = Number.isNaN(dt.getTime()) ? "unknown" : dt.toISOString().slice(0, 10);
      if (day !== "unknown") {
        if (!dailyMap.has(day)) {
          dailyMap.set(day, { date: day, visits: 0, visitors: new Set(), totalDurationMs: 0 });
        }
        const d = dailyMap.get(day);
        d.visits += 1;
        d.totalDurationMs += s.totalDurationMs;
        if (s.visitorHash) d.visitors.add(s.visitorHash);

        hourlyCounts[dt.getHours()].visits += 1;
        weekdayCounts[dt.getDay()].visits += 1;
      }

      bump(deviceMap, s.deviceLabel);
      bump(browserMap, s.browser || "Other");
      bump(osMap, s.os || "Other");
      bump(countryMap, s.locationLabel);
      bump(referrerMap, s.referrerLabel);

      for (const pv of s.pageViews) {
        const pvDur = num(pv.durationMs);
        if (!pageMap.has(pv.path)) pageMap.set(pv.path, { path: pv.path, views: 0, totalDurationMs: 0 });
        const p = pageMap.get(pv.path);
        p.views += 1;
        p.totalDurationMs += pvDur;

        if (pv.path.startsWith("/projects/")) {
          const slug = pv.path.replace("/projects/", "");
          if (!projectMap.has(slug)) projectMap.set(slug, { slug, views: 0, clicks: 0, totalDurationMs: 0 });
          const pr = projectMap.get(slug);
          pr.views += 1;
          pr.totalDurationMs += pvDur;
        }
      }

      for (const ev of s.interactions) {
        if (ev.type === "project_click") {
          if (!projectMap.has(ev.target)) {
            projectMap.set(ev.target, { slug: ev.target, views: 0, clicks: 0, totalDurationMs: 0 });
          }
          projectMap.get(ev.target).clicks += 1;
        } else if (ev.type === "section_dwell") {
          const dur = num(ev.metadata?.durationMs);
          if (!sectionMap.has(ev.target)) {
            sectionMap.set(ev.target, { section: ev.target, hits: 0, totalDurationMs: 0 });
          }
          const sec = sectionMap.get(ev.target);
          sec.hits += 1;
          sec.totalDurationMs += dur;
        }
      }
    }

    const toSortedList = (map, limit = 10) =>
      Array.from(map.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);

    const dailySeries = Array.from(dailyMap.values())
      .map((d) => ({
        date: d.date,
        visits: d.visits,
        uniqueVisitors: d.visitors.size,
        avgDurationSec: d.visits ? Math.round(d.totalDurationMs / d.visits / 1000) : 0,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const topPages = Array.from(pageMap.values())
      .map((p) => ({
        path: p.path,
        views: p.views,
        avgDurationMs: p.views ? Math.round(p.totalDurationMs / p.views) : 0,
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 12);

    const topProjects = Array.from(projectMap.values())
      .map((p) => ({
        slug: p.slug,
        views: p.views,
        clicks: p.clicks,
        totalEngagement: p.views + p.clicks,
        avgDurationMs: p.views ? Math.round(p.totalDurationMs / p.views) : 0,
      }))
      .sort((a, b) => b.totalEngagement - a.totalEngagement)
      .slice(0, 12);

    const topSections = Array.from(sectionMap.values())
      .map((s) => ({
        section: s.section,
        hits: s.hits,
        avgDurationMs: s.hits ? Math.round(s.totalDurationMs / s.hits) : 0,
      }))
      .sort((a, b) => b.totalDurationMs - a.totalDurationMs)
      .slice(0, 10);

    return res.json({
      range,
      kpis: {
        totalVisits,
        uniqueVisitors,
        newVisitors,
        returningVisitors,
        avgDurationMs,
        medianDurationMs,
        avgPagesPerSession,
        totalInteractions,
        activeLast24h,
      },
      dailySeries,
      hourlyActivity: hourlyCounts,
      weekdayActivity: weekdayCounts,
      topPages,
      topProjects,
      topSections,
      breakdowns: {
        devices: toSortedList(deviceMap),
        browsers: toSortedList(browserMap),
        os: toSortedList(osMap),
        countries: toSortedList(countryMap),
        referrers: toSortedList(referrerMap),
        visitorTypes: [
          { label: "New", count: newVisitors },
          { label: "Returning", count: returningVisitors },
        ],
      },
      filterOptions: {
        devices: Array.from(optDevices).sort(),
        countries: Array.from(optCountries).sort(),
        referrers: Array.from(optReferrers).sort(),
        pages: Array.from(optPages).sort(),
      },
      sessions: sessions.slice(0, 250).map((s) => ({
        sessionId: s.sessionId,
        visitorHash: (s.visitorHash || "anon").slice(0, 10),
        visitorType: s.visitorType,
        sessionCount: s.sessionCount,
        entryTime: s.entryTime,
        lastSeenAt: s.lastSeenAt,
        totalDurationMs: s.totalDurationMs,
        entryPath: s.entryPath,
        exitPath: s.exitPath,
        referrer: s.referrer,
        utmSource: s.utmSource,
        utmMedium: s.utmMedium,
        utmCampaign: s.utmCampaign,
        deviceType: s.deviceLabel,
        os: s.os,
        browser: s.browser,
        screen: s.screenWidth && s.screenHeight ? `${s.screenWidth}×${s.screenHeight}` : null,
        country: s.country,
        city: s.city,
        pageViews: s.pageViews.map((pv) => ({
          id: pv.id,
          path: pv.path,
          title: pv.title,
          enteredAt: pv.enteredAt,
          durationMs: num(pv.durationMs),
        })),
        interactions: s.interactions.map((ev) => ({
          id: ev.id,
          type: ev.type,
          target: ev.target,
          path: ev.path,
          metadata: ev.metadata,
          createdAt: ev.createdAt,
        })),
      })),
    });
  } catch (err) {
    console.error("Admin analytics error:", err?.code || "", err?.message || err);
    if (err?.code === "P2021") {
      return res.status(500).json({
        error: "Analytics tables do not exist yet. Run `npx prisma db push` to initialize PostgreSQL.",
        code: "P2021",
      });
    }
    if (err?.code === "P1001" || err?.code === "P1000") {
      return res.status(500).json({
        error: "Could not connect to PostgreSQL. Verify DATABASE_URL in root .env.",
        code: err.code,
      });
    }
    return res.status(500).json({ error: err?.message || "Failed to load analytics." });
  }
});

app.post("/api/contact", async (req, res) => {
  try {
    const db = getDb();
    if (!db) {
      return res.status(503).json({ error: "Database is not configured." });
    }

    const body = parseBody(req);

    // Honeypot anti-spam trap: silently accept if filled by bots
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return res.status(200).json({ ok: true });
    }

    const name = cleanStr(body.name, 120);
    const emailRaw = cleanStr(body.email, 180);
    const email = emailRaw ? emailRaw.toLowerCase() : null;
    const inquiryType = cleanStr(body.inquiryType || body.subject, 60) || "General";
    const message = cleanStr(body.message, 4000);
    const sourcePath = cleanStr(body.sourcePath, 200) || "/contact";

    if (!name || name.length < 2) {
      return res.status(400).json({ error: "Please enter your name (at least 2 characters)." });
    }
    if (!email || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (!message || message.length < 5) {
      return res.status(400).json({ error: "Please enter a message (at least 5 characters)." });
    }

    const ua = req.headers["user-agent"] || "";
    const ip = extractClientIp(req);
    const ipHash = hashIdentifier(ip);

    if (isContactRateLimited(ipHash || "local")) {
      return res.status(429).json({
        error: "Too many messages sent recently. Please wait a few minutes or email directly.",
      });
    }

    const sessionIdParam = cleanStr(body.sessionId, 80);
    const visitorSeed = cleanStr(body.visitorToken, 80) || `${sessionIdParam || ""}:${ip}:${ua}`;
    const visitorHash = hashIdentifier(`${visitorSeed}:${ipHash || ""}`) || null;
    const { deviceType, os, browser } = parseUserAgent(ua);
    const { country, city } = extractGeo(req);

    let linkedSessionId = null;
    if (sessionIdParam) {
      const existingSession = await db.visitorSession.findUnique({
        where: { sessionId: sessionIdParam },
        select: { sessionId: true },
      });
      if (existingSession) linkedSessionId = existingSession.sessionId;
    }

    const ownerEmail = (process.env.OWNER_EMAIL || "lv001490@gmail.com").trim().toLowerCase();
    const isOwnerTest = email === ownerEmail;

    const created = await db.contactMessage.create({
      data: {
        sessionId: linkedSessionId,
        visitorHash,
        name,
        email,
        inquiryType: isOwnerTest ? (inquiryType === "General" ? "Owner Test" : `Owner Test (${inquiryType})`) : inquiryType,
        message,
        sourcePath,
        status: isOwnerTest ? "archived" : "new",
        isOwnerTest,
        ipHash,
        userAgent: cleanStr(ua, 400),
        deviceType,
        os,
        browser,
        country,
        city,
      },
      select: {
        id: true,
        createdAt: true,
        isOwnerTest: true,
      },
    });

    return res.status(201).json({ ok: true, id: created.id, createdAt: created.createdAt, isOwnerTest: created.isOwnerTest });
  } catch (err) {
    console.error("Contact submit error:", err?.code || "", err?.message || err);
    if (err?.code === "P2021") {
      return res.status(500).json({ error: "Contact table does not exist yet. Run `npx prisma db push`." });
    }
    return res.status(500).json({ error: "Failed to save contact message." });
  }
});

app.delete("/api/admin/session/:sessionId", requireAdmin, async (req, res) => {
  try {
    const db = getDb();
    if (!db) return res.status(503).json({ error: "DATABASE_URL is not configured." });
    await db.visitorSession.deleteMany({ where: { sessionId: String(req.params.sessionId) } });
    return res.json({ ok: true });
  } catch (err) {
    console.error("Delete session error:", err?.message || err);
    return res.status(500).json({ error: "Failed to delete session." });
  }
});

app.get("/api/admin/contacts", requireAdmin, async (req, res) => {
  try {
    const db = getDb();
    if (!db) return res.status(503).json({ error: "DATABASE_URL is not configured." });

    const statusParam = cleanStr(req.query.status, 30) || "all";
    const searchQ = cleanStr(req.query.q, 120)?.toLowerCase() || "";
    const range = String(req.query.range || "all");
    const startDateParam = cleanStr(req.query.startDate, 30);
    const endDateParam = cleanStr(req.query.endDate, 30);

    const now = new Date();
    let since = null;
    let until = null;
    if (startDateParam || endDateParam) {
      if (startDateParam) {
        const d = new Date(`${startDateParam}T00:00:00.000Z`);
        if (!Number.isNaN(d.getTime())) since = d;
      }
      if (endDateParam) {
        const d = new Date(`${endDateParam}T23:59:59.999Z`);
        if (!Number.isNaN(d.getTime())) until = d;
      }
    } else if (range === "24h") since = new Date(now.getTime() - 24 * 3600000);
    else if (range === "7d") since = new Date(now.getTime() - 7 * 86400000);
    else if (range === "30d") since = new Date(now.getTime() - 30 * 86400000);
    else if (range === "90d") since = new Date(now.getTime() - 90 * 86400000);

    const dateWhere =
      since || until
        ? {
            createdAt: {
              ...(since ? { gte: since } : {}),
              ...(until ? { lte: until } : {}),
            },
          }
        : {};

    const allInDate = await db.contactMessage.findMany({
      where: dateWhere,
      orderBy: { createdAt: "desc" },
      take: 500,
    });

    const includeOwnerTests = req.query.includeOwnerTests === "true";
    const ownerScoped = includeOwnerTests ? allInDate : allInDate.filter((m) => !m.isOwnerTest);

    const counts = { total: ownerScoped.length, new: 0, read: 0, replied: 0, archived: 0, ownerTests: 0 };
    for (const m of allInDate) {
      if (m.isOwnerTest) counts.ownerTests += 1;
    }
    for (const m of ownerScoped) {
      if (m.status in counts) counts[m.status] += 1;
    }
    const totalUnread = await db.contactMessage.count({ where: { status: "new", isOwnerTest: false } });

    const contacts = ownerScoped.filter((m) => {
      if (statusParam !== "all" && CONTACT_STATUSES.has(statusParam) && m.status !== statusParam) {
        return false;
      }
      if (searchQ) {
        const hay = [m.name, m.email, m.inquiryType, m.message, m.country, m.city, m.sourcePath]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    return res.json({
      contacts: contacts.map((m) => ({
        id: m.id,
        sessionId: m.sessionId,
        visitorHash: m.visitorHash ? m.visitorHash.slice(0, 10) : null,
        name: m.name,
        email: m.email,
        inquiryType: m.inquiryType,
        message: m.message,
        sourcePath: m.sourcePath,
        status: m.status,
        isOwnerTest: Boolean(m.isOwnerTest),
        deviceType: m.deviceType,
        os: m.os,
        browser: m.browser,
        country: m.country,
        city: m.city,
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
      })),
      counts,
      unreadCount: num(totalUnread),
    });
  } catch (err) {
    console.error("Admin contacts error:", err?.code || "", err?.message || err);
    if (err?.code === "P2021") {
      return res.status(500).json({
        error: "Contact table does not exist yet. Run `npx prisma db push`.",
        code: "P2021",
      });
    }
    return res.status(500).json({ error: err?.message || "Failed to load contact messages." });
  }
});

app.patch("/api/admin/contacts/:id", requireAdmin, async (req, res) => {
  try {
    const db = getDb();
    if (!db) return res.status(503).json({ error: "DATABASE_URL is not configured." });

    const id = cleanStr(req.params.id, 80);
    const { status } = parseBody(req);
    if (!id) return res.status(400).json({ error: "Invalid message ID." });
    if (!CONTACT_STATUSES.has(status)) {
      return res.status(400).json({ error: "Invalid status. Must be new, read, replied, or archived." });
    }

    const existing = await db.contactMessage.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return res.status(404).json({ error: "Contact message not found." });

    const updated = await db.contactMessage.update({
      where: { id },
      data: { status },
    });
    return res.json({ ok: true, contact: updated });
  } catch (err) {
    console.error("Update contact status error:", err?.message || err);
    return res.status(500).json({ error: "Failed to update contact message status." });
  }
});

app.delete("/api/admin/contacts/:id", requireAdmin, async (req, res) => {
  try {
    const db = getDb();
    if (!db) return res.status(503).json({ error: "DATABASE_URL is not configured." });

    const id = cleanStr(req.params.id, 80);
    if (!id) return res.status(400).json({ error: "Invalid message ID." });

    const deleted = await db.contactMessage.deleteMany({ where: { id } });
    if (!deleted.count) return res.status(404).json({ error: "Contact message not found." });

    return res.json({ ok: true });
  } catch (err) {
    console.error("Delete contact message error:", err?.message || err);
    return res.status(500).json({ error: "Failed to delete contact message." });
  }
});

  // Unknown API endpoints return JSON 404 instead of SPA HTML
  app.use("/api", (_req, res) => {
    return res.status(404).json({ error: "API endpoint not found." });
  });

  // SPA fallback for client-side routes (after all API routes and /assets/* handling)
  if (distDir) {
    const indexHtml = path.join(distDir, "index.html");
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api/") || req.path === "/api") {
        return next();
      }
      if (req.path.startsWith("/assets/")) {
        return res.status(404).type("text/plain").send("Not Found");
      }
      return res.sendFile(indexHtml, (err) => {
        if (err) return next(err);
      });
    });
  }

  // Final Express error handler so middleware/body-parser/static errors return clean JSON
  app.use((err, req, res, _next) => {
    if (res.headersSent) return;
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
      return res.status(400).json({ error: "Invalid JSON request body." });
    }
    const status = typeof err?.status === "number" && err.status >= 400 && err.status < 600 ? err.status : 500;
    console.error(`Unhandled server error on ${req.method} ${req.path}:`, err?.message || err);
    return res.status(status).json({ error: status >= 500 ? "Internal server error." : err.message });
  });

  return app;
}

const defaultApp = createApp(null);
export default defaultApp;
