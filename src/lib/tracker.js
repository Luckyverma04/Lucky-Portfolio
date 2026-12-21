import { API_CONFIG, buildApiUrl } from "./config";
import { apiClient } from "./apiClient";

const SESSION_KEY = "lv_sid";
const VISITOR_KEY = "lv_vt";
const IGNORE_STORAGE_KEY = "lv_owner_ignore";
const IGNORE_COOKIE_NAME = "lv_ignore_owner";

let initialized = false;
let sessionReadyPromise = null;
let currentPage = null;
let sequenceIndex = 0;
let visibleSince = null;
let accumulatedMs = 0;
let heartbeatTimer = null;
let sectionObserver = null;
let visibilityHandler = null;
let pagehideHandler = null;
let clickHandler = null;
const sectionEnter = new Map();

function hasIgnoreCookie() {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((part) => part.trim().startsWith(`${IGNORE_COOKIE_NAME}=1`));
}

export function setOwnerIgnore(enabled) {
  if (typeof window === "undefined") return;
  try {
    if (enabled) localStorage.setItem(IGNORE_STORAGE_KEY, "1");
    else localStorage.removeItem(IGNORE_STORAGE_KEY);
  } catch {
    // Ignore storage quota/privacy mode errors
  }
  if (typeof document !== "undefined") {
    const secure = window.location?.protocol === "https:" ? "; Secure" : "";
    if (enabled) {
      document.cookie = `${IGNORE_COOKIE_NAME}=1; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    } else {
      document.cookie = `${IGNORE_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
    }
  }
  if (enabled) {
    stopTracker();
    currentPage = null;
    sessionReadyPromise = null;
    accumulatedMs = 0;
    visibleSince = null;
    initialized = false;
  }
}

export function syncUrlIgnoreFlag() {
  if (typeof window === "undefined") return false;
  try {
    const url = new URL(window.location.href);
    const notrack = url.searchParams.get("notrack");
    const track = url.searchParams.get("track");
    if (notrack === "1" || notrack === "true") {
      setOwnerIgnore(true);
      url.searchParams.delete("notrack");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      return true;
    }
    if (track === "1" || track === "true") {
      setOwnerIgnore(false);
      url.searchParams.delete("track");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      return false;
    }
  } catch {
    // Ignore malformed URL edge cases
  }
  return isOwnerIgnored();
}

export function isOwnerIgnored() {
  if (typeof window === "undefined") return false;
  try {
    if (localStorage.getItem(IGNORE_STORAGE_KEY) === "1") return true;
  } catch {
    // Ignore storage read errors
  }
  return hasIgnoreCookie();
}

function randomId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function getIds() {
  let visitorToken = "";
  let sessionId = "";
  try {
    visitorToken = localStorage.getItem(VISITOR_KEY) || "";
    if (!visitorToken) {
      visitorToken = randomId();
      localStorage.setItem(VISITOR_KEY, visitorToken);
    }
  } catch {
    visitorToken = randomId();
  }
  try {
    sessionId = sessionStorage.getItem(SESSION_KEY) || "";
    if (!sessionId) {
      sessionId = randomId();
      sessionStorage.setItem(SESSION_KEY, sessionId);
    }
  } catch {
    sessionId = randomId();
  }
  return { visitorToken, sessionId };
}

function send(url, payload, beacon = false) {
  if (isOwnerIgnored()) return Promise.resolve();
  // Never spam a suspended or unreachable backend with analytics requests.
  if (!apiClient.canAttemptRequest()) return Promise.resolve();

  const fullUrl = buildApiUrl(url);
  const body = JSON.stringify(payload);
  if (beacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
    try {
      const ok = navigator.sendBeacon(fullUrl, new Blob([body], { type: "application/json" }));
      if (ok) return Promise.resolve();
    } catch {
      // Fallback to resilient apiClient request below
    }
  }
  if (typeof fetch !== "undefined") {
    return apiClient
      .post(url, payload, {
        keepalive: true,
        timeoutMs: API_CONFIG.backgroundTimeoutMs,
        retries: 0,
      })
      .catch(() => {});
  }
  return Promise.resolve();
}

function flushActiveDwell(beacon = false, finalize = false) {
  if (!currentPage || isOwnerIgnored()) return;
  const now = Date.now();
  if (visibleSince !== null) {
    accumulatedMs += Math.max(0, now - visibleSince);
    visibleSince = document.visibilityState === "visible" ? now : null;
  }
  const delta = Math.round(accumulatedMs);
  if (delta <= 0 && !finalize) return;
  accumulatedMs = 0;

  const { sessionId, visitorToken } = getIds();
  send(
    "/api/track/event",
    {
      sessionId,
      visitorToken,
      type: "page_dwell",
      path: currentPage.path,
      pageViewId: currentPage.viewId,
      durationMs: delta,
      finalize,
    },
    beacon
  );
}

function flushSectionDwells(beacon = false) {
  if (!currentPage || !sectionEnter.size || isOwnerIgnored()) return;
  const now = Date.now();
  const { sessionId, visitorToken } = getIds();
  const events = [];
  for (const [section, start] of sectionEnter.entries()) {
    const durationMs = Math.round(now - start);
    if (durationMs >= 800) {
      events.push({
        type: "section_dwell",
        target: `#${section}`,
        path: currentPage.path,
        metadata: { durationMs },
      });
    }
  }
  sectionEnter.clear();
  if (events.length) {
    send("/api/track/event", { sessionId, visitorToken, type: "batch", events }, beacon);
  }
}

function observeSections() {
  if (sectionObserver) {
    sectionObserver.disconnect();
    sectionObserver = null;
  }
  sectionEnter.clear();
  if (typeof IntersectionObserver === "undefined" || isOwnerIgnored()) return;

  const sections = document.querySelectorAll("main section[id]");
  if (!sections.length) return;

  sectionObserver = new IntersectionObserver(
    (entries) => {
      if (isOwnerIgnored()) return;
      const now = Date.now();
      for (const entry of entries) {
        const id = entry.target.id;
        if (!id) continue;
        if (entry.isIntersecting) {
          if (!sectionEnter.has(id)) sectionEnter.set(id, now);
        } else if (sectionEnter.has(id)) {
          const durationMs = Math.round(now - sectionEnter.get(id));
          sectionEnter.delete(id);
          if (durationMs >= 800 && currentPage) {
            const { sessionId, visitorToken } = getIds();
            send("/api/track/event", {
              sessionId,
              visitorToken,
              type: "interaction",
              eventType: "section_dwell",
              target: `#${id}`,
              path: currentPage.path,
              metadata: { durationMs },
            });
          }
        }
      }
    },
    { threshold: 0.35 }
  );

  sections.forEach((s) => sectionObserver.observe(s));
}

export function initTracker() {
  if (initialized || typeof window === "undefined") return;
  if (syncUrlIgnoreFlag()) return;
  if (window.location.pathname.startsWith("/admin")) return;
  initialized = true;

  const { visitorToken, sessionId } = getIds();
  const params = new URLSearchParams(window.location.search);

  sessionReadyPromise = send("/api/track/session", {
    sessionId,
    visitorToken,
    entryPath: window.location.pathname || "/",
    referrer: document.referrer || null,
    utmSource: params.get("utm_source") || null,
    utmMedium: params.get("utm_medium") || null,
    utmCampaign: params.get("utm_campaign") || null,
    screenWidth: window.screen?.width || null,
    screenHeight: window.screen?.height || null,
  });

  visibilityHandler = () => {
    if (isOwnerIgnored()) return;
    if (document.visibilityState === "hidden") {
      flushActiveDwell(true, false);
      flushSectionDwells(true);
    } else if (currentPage) {
      visibleSince = Date.now();
    }
  };
  document.addEventListener("visibilitychange", visibilityHandler);

  pagehideHandler = () => {
    if (isOwnerIgnored()) return;
    flushActiveDwell(true, true);
    flushSectionDwells(true);
  };
  window.addEventListener("pagehide", pagehideHandler);

  clickHandler = (e) => {
      if (!currentPage || isOwnerIgnored() || window.location.pathname.startsWith("/admin")) return;
      const anchor = e.target?.closest?.("a");
      if (anchor) {
        const href = anchor.getAttribute("href") || "";
        if (href.startsWith("/projects/")) {
          const slug = href.replace("/projects/", "").split(/[?#]/)[0];
          send("/api/track/event", {
            sessionId,
            visitorToken,
            type: "interaction",
            eventType: "project_click",
            target: slug,
            path: currentPage.path,
            metadata: { label: anchor.getAttribute("aria-label") || anchor.textContent?.trim()?.slice(0, 60) },
          });
        } else if (href.startsWith("http")) {
          send(
            "/api/track/event",
            {
              sessionId,
              visitorToken,
              type: "interaction",
              eventType: "external_link",
              target: href,
              path: currentPage.path,
              metadata: { label: anchor.textContent?.trim()?.slice(0, 60) || href },
            },
            true
          );
        }
        return;
      }

      const btn = e.target?.closest?.("button[data-track]");
      if (btn) {
        send("/api/track/event", {
          sessionId,
          visitorToken,
          type: "interaction",
          eventType: btn.getAttribute("data-track"),
          target: btn.getAttribute("data-track-target") || currentPage.path,
          path: currentPage.path,
        });
      }
  };
  document.addEventListener("click", clickHandler, { passive: true });

  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = window.setInterval(() => {
    if (!isOwnerIgnored() && document.visibilityState === "visible" && apiClient.getStatus().available) {
      flushActiveDwell(false, false);
    }
  }, 25000);
}

export async function trackRoute(pathname, title = "") {
  if (typeof window === "undefined") return;
  if (syncUrlIgnoreFlag()) return;
  if (pathname.startsWith("/admin")) return;
  if (!initialized) initTracker();
  if (isOwnerIgnored()) return;

  flushActiveDwell(false, true);
  flushSectionDwells(false);

  const { sessionId, visitorToken } = getIds();
  const viewId = randomId();
  sequenceIndex += 1;
  currentPage = { path: pathname, viewId };
  accumulatedMs = 0;
  visibleSince = document.visibilityState === "visible" ? Date.now() : null;

  if (sessionReadyPromise) {
    // Do not block route tracking indefinitely if the initial session request is slow or sleeping.
    await Promise.race([
      sessionReadyPromise.catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 1200)),
    ]);
  }

  send("/api/track/event", {
    sessionId,
    visitorToken,
    type: "page_enter",
    pageViewId: viewId,
    path: pathname,
    title: title || document.title,
    sequenceIndex,
  });

  window.setTimeout(observeSections, 180);
}

export function trackInteraction(eventType, target, metadata = {}) {
  if (typeof window === "undefined" || isOwnerIgnored() || window.location.pathname.startsWith("/admin")) return;
  const { sessionId, visitorToken } = getIds();
  send("/api/track/event", {
    sessionId,
    visitorToken,
    type: "interaction",
    eventType,
    target,
    path: window.location.pathname,
    metadata,
  });
}

export function getTrackerIds() {
  return getIds();
}

export function stopTracker() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (sectionObserver) {
    sectionObserver.disconnect();
    sectionObserver = null;
  }
  if (typeof document !== "undefined") {
    if (visibilityHandler) {
      document.removeEventListener("visibilitychange", visibilityHandler);
      visibilityHandler = null;
    }
    if (clickHandler) {
      document.removeEventListener("click", clickHandler);
      clickHandler = null;
    }
  }
  if (typeof window !== "undefined" && pagehideHandler) {
    window.removeEventListener("pagehide", pagehideHandler);
    pagehideHandler = null;
  }
  initialized = false;
}
