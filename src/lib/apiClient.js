import { API_CONFIG, buildApiUrl } from "./config";

const CIRCUIT_STORAGE_KEY = "lv_api_circuit_v1";
const CACHE_PREFIX = "lv_api_cache_v1:";

const TRANSIENT_STATUSES = new Set([500, 502, 503, 504]);

// Signatures returned by Render (and similar hosts) when a service is suspended or out of quota.
const SUSPENSION_PATTERNS = [
  /this service has been suspended/i,
  /service(?:\s+is)?\s+suspended/i,
  /monthly\s+usage\s+limit/i,
  /exceeded\s+(?:its|your|the)\s+(?:monthly\s+)?(?:usage|bandwidth|free)\s+limit/i,
  /account\s+has\s+been\s+suspended/i,
  /this\s+site\s+has\s+been\s+suspended/i,
  /render\s*[-–—]\s*service\s+unavailable/i,
  /suspended\s+by\s+its\s+owner/i,
];

// Sensitive endpoints whose payloads must never be persisted to Web Storage.
function isAdminPath(path = "") {
  if (typeof path !== "string") return false;
  return path.includes("/api/admin/");
}

const publicMemoryCache = new Map();
// Private admin cache is strictly memory-only and wiped on logout, expiry, 401/403, or account switch.
const privateMemoryCache = new Map();
const statusListeners = new Set();

const state = {
  status: "CLOSED", // "CLOSED" | "OPEN" | "HALF_OPEN"
  consecutiveFailures: 0,
  openedAt: 0,
  cooldownMs: API_CONFIG.cooldownMs,
  lastErrorType: null,
  lastErrorMessage: "",
  lastSuspended: false,
  lastFailureAt: 0,
  lastSuccessAt: 0,
  halfOpenProbeInFlight: false,
  recoveryTimer: null,
  recoveryInFlight: null,
  // Admin session isolation state (memory-only, never persisted)
  authEpoch: 0,
  adminAuthenticated: false,
  adminSessionKey: null,
};

function readSession(key) {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeSession(key, value) {
  try {
    if (typeof sessionStorage === "undefined") return;
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function removeLegacyAdminSessionCache() {
  try {
    if (typeof sessionStorage === "undefined") return;
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX) && k.includes("/api/admin/")) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

function persistCircuit() {
  writeSession(
    CIRCUIT_STORAGE_KEY,
    JSON.stringify({
      status: state.status,
      consecutiveFailures: state.consecutiveFailures,
      openedAt: state.openedAt,
      cooldownMs: state.cooldownMs,
      lastErrorType: state.lastErrorType,
      lastErrorMessage: state.lastErrorMessage,
      lastSuspended: state.lastSuspended,
      lastFailureAt: state.lastFailureAt,
      lastSuccessAt: state.lastSuccessAt,
    })
  );
}

function hydrateCircuit() {
  const raw = readSession(CIRCUIT_STORAGE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
    if (parsed.status === "OPEN" || parsed.status === "HALF_OPEN") {
      state.status = parsed.status === "HALF_OPEN" ? "OPEN" : parsed.status;
      state.consecutiveFailures = Math.max(0, Number(parsed.consecutiveFailures) || 0);
      state.openedAt = Math.max(0, Number(parsed.openedAt) || 0);
      state.cooldownMs =
        Number(parsed.cooldownMs) > 0 ? Number(parsed.cooldownMs) : API_CONFIG.cooldownMs;
      state.lastErrorType = typeof parsed.lastErrorType === "string" ? parsed.lastErrorType : null;
      state.lastErrorMessage = typeof parsed.lastErrorMessage === "string" ? parsed.lastErrorMessage : "";
      state.lastSuspended = Boolean(parsed.lastSuspended);
      state.lastFailureAt = Math.max(0, Number(parsed.lastFailureAt) || 0);
    }
    state.lastSuccessAt = Math.max(0, Number(parsed.lastSuccessAt) || state.lastSuccessAt);
  } catch {
    // Corrupted sessionStorage entry — discard safely
    writeSession(CIRCUIT_STORAGE_KEY, null);
  }
}

hydrateCircuit();
// Purge any stale admin cache entries left by older versions in sessionStorage.
removeLegacyAdminSessionCache();

export function detectSuspensionMessage(text = "") {
  if (typeof text !== "string" || !text.trim()) return false;
  return SUSPENSION_PATTERNS.some((re) => re.test(text));
}

export function looksLikeHtml(contentType = "", text = "") {
  if (/text\/html|application\/xhtml\+xml/i.test(contentType || "")) return true;
  if (typeof text !== "string") return false;
  const trimmed = text.trimStart().slice(0, 200).toLowerCase();
  return trimmed.startsWith("<!doctype html") || trimmed.startsWith("<html") || trimmed.startsWith("<!--");
}

function parseRetryAfterMs(headerVal) {
  if (!headerVal) return null;
  const raw = String(headerVal).trim();
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(API_CONFIG.maxRetryDelayMs, Math.round(seconds * 1000));
  }
  const dateMs = Date.parse(raw);
  if (!Number.isNaN(dateMs)) {
    return Math.min(API_CONFIG.maxRetryDelayMs, Math.max(0, dateMs - Date.now()));
  }
  return null;
}

function computeBackoffMs(attempt, baseMs, retryAfterMs = null) {
  if (retryAfterMs !== null) return retryAfterMs;
  const exp = Math.min(API_CONFIG.maxRetryDelayMs, baseMs * Math.pow(2, attempt));
  const jitterFactor = 0.75 + Math.random() * 0.5; // 75% - 125%
  return Math.round(exp * jitterFactor);
}

function notifyListeners() {
  const snapshot = getApiStatus();
  statusListeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {
      // Never let subscriber errors break API client state
    }
  });
}

export function getApiStatus() {
  const remainingCooldownMs =
    state.status === "OPEN" ? Math.max(0, state.openedAt + state.cooldownMs - Date.now()) : 0;
  return {
    state: state.status,
    available: state.status !== "OPEN",
    isOpen: state.status === "OPEN",
    isSuspended: state.lastSuspended,
    consecutiveFailures: state.consecutiveFailures,
    lastErrorType: state.lastErrorType,
    lastErrorMessage: state.lastErrorMessage,
    lastFailureAt: state.lastFailureAt,
    lastSuccessAt: state.lastSuccessAt,
    remainingCooldownMs,
  };
}

export function subscribeApiStatus(listener) {
  if (typeof listener !== "function") return () => {};
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

function clearRecoveryTimer() {
  if (state.recoveryTimer !== null) {
    clearTimeout(state.recoveryTimer);
    state.recoveryTimer = null;
  }
}

function isPageActive() {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  return true;
}

function scheduleRecoveryProbe(delayMs = state.cooldownMs) {
  clearRecoveryTimer();
  // Only schedule background recovery when there is an active UI subscriber and tab is active.
  if (typeof window === "undefined" || statusListeners.size === 0 || state.status !== "OPEN") return;
  const wait = Math.max(1000, Number(delayMs) || API_CONFIG.cooldownMs);
  state.recoveryTimer = window.setTimeout(() => {
    state.recoveryTimer = null;
    if (state.status !== "OPEN") return;
    if (!isPageActive() || statusListeners.size === 0) return;
    probeBackendHealth();
  }, wait);
}

function markSuccess() {
  const wasDegraded = state.status !== "CLOSED" || state.consecutiveFailures > 0 || state.lastSuspended;
  state.status = "CLOSED";
  state.consecutiveFailures = 0;
  state.openedAt = 0;
  state.halfOpenProbeInFlight = false;
  state.cooldownMs = API_CONFIG.cooldownMs;
  state.lastErrorType = null;
  state.lastErrorMessage = "";
  state.lastSuspended = false;
  state.lastSuccessAt = Date.now();
  clearRecoveryTimer();
  persistCircuit();
  if (wasDegraded) notifyListeners();
}

function markFailure(
  errorType,
  errorMessage,
  { forceOpen = false, isSuspended = false, startedAt = Date.now() } = {}
) {
  // Ignore stale failures from requests that started before a more recent verified success.
  if (state.lastSuccessAt > 0 && startedAt < state.lastSuccessAt && !isSuspended) {
    return;
  }

  const prevStatus = state.status;
  const prevSuspended = state.lastSuspended;
  state.consecutiveFailures += 1;
  state.lastErrorType = errorType;
  state.lastErrorMessage = errorMessage || "";
  state.lastFailureAt = Date.now();
  if (isSuspended) state.lastSuspended = true;

  const shouldOpen =
    forceOpen ||
    isSuspended ||
    state.status === "HALF_OPEN" ||
    state.consecutiveFailures >= API_CONFIG.failureThreshold;

  if (shouldOpen) {
    state.status = "OPEN";
    state.openedAt = Date.now();
    state.halfOpenProbeInFlight = false;
    state.cooldownMs = isSuspended ? API_CONFIG.suspensionCooldownMs : API_CONFIG.cooldownMs;
    scheduleRecoveryProbe(state.cooldownMs);
  }

  persistCircuit();
  if (prevStatus !== state.status || prevSuspended !== state.lastSuspended || shouldOpen) {
    notifyListeners();
  }
}

export function canAttemptRequest({ bypassCircuit = false, claimHalfOpenProbe = false } = {}) {
  if (bypassCircuit) return true;
  if (state.status === "CLOSED") return true;
  if (state.status === "OPEN") {
    const elapsed = Date.now() - state.openedAt;
    if (elapsed >= state.cooldownMs) {
      state.status = "HALF_OPEN";
      if (claimHalfOpenProbe) state.halfOpenProbeInFlight = true;
      persistCircuit();
      notifyListeners();
      return true;
    }
    return false;
  }
  // HALF_OPEN allows at most one probe request at a time to prevent recovery storms.
  if (state.halfOpenProbeInFlight) return false;
  if (claimHalfOpenProbe) state.halfOpenProbeInFlight = true;
  return true;
}

// ==================================================
// Admin Session & Private Cache Isolation
// ==================================================

export function getAuthEpoch() {
  return state.authEpoch;
}

export function isAdminAuthenticated() {
  return state.adminAuthenticated;
}

export function clearAdminCache() {
  privateMemoryCache.clear();
  removeLegacyAdminSessionCache();
  state.adminAuthenticated = false;
  state.adminSessionKey = null;
  state.authEpoch += 1;
}

export function markAdminAuthenticated(sessionKey = null, { isNewLogin = false } = {}) {
  const normalizedKey = typeof sessionKey === "string" && sessionKey ? sessionKey : null;
  const switchedAccount =
    state.adminSessionKey !== null && normalizedKey !== null && state.adminSessionKey !== normalizedKey;
  if (isNewLogin || switchedAccount) {
    // Wipe any previous admin's cached data and bump epoch on explicit new login / account switch.
    privateMemoryCache.clear();
    removeLegacyAdminSessionCache();
    state.authEpoch += 1;
  }
  state.adminAuthenticated = true;
  if (normalizedKey) state.adminSessionKey = normalizedKey;
}

export function resetApiClientState({ clearCache = false } = {}) {
  clearRecoveryTimer();
  state.status = "CLOSED";
  state.consecutiveFailures = 0;
  state.openedAt = 0;
  state.halfOpenProbeInFlight = false;
  state.cooldownMs = API_CONFIG.cooldownMs;
  state.lastErrorType = null;
  state.lastErrorMessage = "";
  state.lastSuspended = false;
  state.lastFailureAt = 0;
  state.lastSuccessAt = 0;
  state.recoveryInFlight = null;
  writeSession(CIRCUIT_STORAGE_KEY, null);
  if (clearCache) {
    publicMemoryCache.clear();
    clearAdminCache();
    try {
      if (typeof sessionStorage !== "undefined") {
        for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith(CACHE_PREFIX)) sessionStorage.removeItem(k);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  notifyListeners();
}

function cacheKey(url) {
  return `${CACHE_PREFIX}${url}`;
}

export function getCachedResponse(path, ttlMs = API_CONFIG.cacheTtlMs, { scope = "public" } = {}) {
  const isPrivate = scope === "private" || isAdminPath(path);
  const key = cacheKey(buildApiUrl(path));

  if (isPrivate) {
    if (!state.adminAuthenticated) return null;
    const entry = privateMemoryCache.get(key);
    if (!entry || typeof entry.ts !== "number" || entry.epoch !== state.authEpoch) return null;
    if (ttlMs > 0 && Date.now() - entry.ts > ttlMs) return null;
    return entry.data;
  }

  let entry = publicMemoryCache.get(key);
  if (!entry) {
    const raw = readSession(key);
    if (raw) {
      try {
        entry = JSON.parse(raw);
        if (entry && typeof entry === "object") publicMemoryCache.set(key, entry);
      } catch {
        writeSession(key, null);
        entry = null;
      }
    }
  }
  if (!entry || typeof entry.ts !== "number") return null;
  if (ttlMs > 0 && Date.now() - entry.ts > ttlMs) return null;
  return entry.data;
}

export function setCachedResponse(path, data, { scope = "public", expectedEpoch = null } = {}) {
  const isPrivate = scope === "private" || isAdminPath(path);
  const key = cacheKey(buildApiUrl(path));

  if (isPrivate) {
    // Prevent in-flight responses finishing after logout/account switch from repopulating cache.
    if (!state.adminAuthenticated) return;
    if (expectedEpoch !== null && expectedEpoch !== state.authEpoch) return;
    privateMemoryCache.set(key, { ts: Date.now(), epoch: state.authEpoch, data });
    return;
  }

  const entry = { ts: Date.now(), data };
  publicMemoryCache.set(key, entry);
  writeSession(key, JSON.stringify(entry));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAbortError(err) {
  return err?.name === "AbortError" || err?.code === "ABORT_ERR";
}

function isUnavailableErrorType(errorType) {
  return (
    errorType === "suspension" ||
    errorType === "timeout" ||
    errorType === "network" ||
    errorType === "http_5xx" ||
    errorType === "unexpected_html" ||
    errorType === "invalid_json" ||
    errorType === "circuit_open"
  );
}

async function parseResponseBody(res) {
  if (typeof res.text === "function") {
    const text = await res.text();
    const contentType = res.headers?.get?.("content-type") || "";
    return { text, contentType, hasRawText: true };
  }
  if (typeof res.json === "function") {
    try {
      const data = await res.json();
      return { data, text: "", contentType: "application/json", hasRawText: false };
    } catch {
      return { text: "", contentType: "application/json", hasRawText: true, parseFailed: true };
    }
  }
  return { text: "", contentType: "", hasRawText: true };
}

function shouldRetryAttempt(errorType, status) {
  if (
    errorType === "suspension" ||
    errorType === "unexpected_html" ||
    errorType === "http_4xx" ||
    errorType === "auth_error"
  ) {
    return false;
  }
  if (errorType === "network" || errorType === "timeout" || errorType === "rate_limited") return true;
  if (errorType === "http_5xx" && TRANSIENT_STATUSES.has(status)) return true;
  return false;
}

/**
 * Centralized resilient HTTP request helper.
 * Never throws: always resolves to a normalized result object.
 */
export async function apiRequest(path, options = {}) {
  const {
    method = "GET",
    headers = {},
    body,
    credentials,
    keepalive,
    timeoutMs = API_CONFIG.timeoutMs,
    retries,
    retryDelayMs = API_CONFIG.retryDelayMs,
    expectJson = true,
    bypassCircuit = false,
    cacheTtlMs = 0,
    useCacheOnFailure = false,
    cacheScope,
    skipCircuitAccounting = false,
  } = options;

  const upperMethod = String(method).toUpperCase();
  const url = buildApiUrl(path);
  const adminReq = isAdminPath(path);
  const effectiveCacheScope = cacheScope || (adminReq ? "private" : "public");
  const requestAuthEpoch = state.authEpoch;
  const startedAt = Date.now();

  // Only safe, idempotent GET requests are ever automatically retried.
  const effectiveRetries =
    upperMethod === "GET"
      ? typeof retries === "number"
        ? Math.max(0, Math.min(3, retries))
        : API_CONFIG.maxRetries
      : 0;

  if (!canAttemptRequest({ bypassCircuit, claimHalfOpenProbe: true })) {
    const canServeCache =
      upperMethod === "GET" &&
      useCacheOnFailure &&
      (effectiveCacheScope !== "private" || state.adminAuthenticated);
    const cached = canServeCache
      ? getCachedResponse(path, cacheTtlMs || API_CONFIG.cacheTtlMs, { scope: effectiveCacheScope })
      : null;

    if (cached !== null) {
      return {
        ok: true,
        status: 0,
        data: cached,
        error: null,
        errorType: "circuit_open",
        isSuspended: state.lastSuspended,
        isUnavailable: true,
        fromCache: true,
      };
    }
    return {
      ok: false,
      status: 0,
      data: null,
      error: state.lastSuspended
        ? "Backend service is temporarily suspended."
        : "Backend service is temporarily unavailable.",
      errorType: "circuit_open",
      isSuspended: state.lastSuspended,
      isUnavailable: true,
      fromCache: false,
    };
  }

  let lastResult = null;
  let completedHalfOpenProbe = false;

  try {
    for (let attempt = 0; attempt <= effectiveRetries; attempt += 1) {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      let timedOut = false;
      const timer =
        controller && timeoutMs > 0
          ? setTimeout(() => {
              timedOut = true;
              controller.abort();
            }, timeoutMs)
          : null;

      try {
        const fetchOpts = {
          method: upperMethod,
          headers: { ...headers },
          ...(body !== undefined
            ? { body: typeof body === "string" ? body : JSON.stringify(body) }
            : {}),
          ...(credentials ? { credentials } : {}),
          ...(keepalive ? { keepalive } : {}),
          ...(controller ? { signal: controller.signal } : {}),
        };

        if (body !== undefined && typeof body !== "string" && !fetchOpts.headers["Content-Type"]) {
          fetchOpts.headers["Content-Type"] = "application/json";
        }

        const res = await fetch(url, fetchOpts);
        const parsed = await parseResponseBody(res);
        const { text, contentType } = parsed;
        const retryAfterMs = parseRetryAfterMs(res.headers?.get?.("retry-after"));

        // Always check for Render/host suspension text even on HTTP 200 responses.
        const isSuspended = detectSuspensionMessage(text);
        if (isSuspended) {
          lastResult = {
            ok: false,
            status: res.status || 503,
            data: null,
            error: "Service is temporarily suspended due to hosting limits.",
            errorType: "suspension",
            isSuspended: true,
            isUnavailable: true,
            fromCache: false,
          };
          if (!skipCircuitAccounting) {
            markFailure("suspension", lastResult.error, {
              forceOpen: true,
              isSuspended: true,
              startedAt,
            });
            completedHalfOpenProbe = true;
          }
          break;
        }

        const htmlUnexpected = expectJson && parsed.hasRawText && looksLikeHtml(contentType, text);
        if (htmlUnexpected) {
          lastResult = {
            ok: false,
            status: res.status || 502,
            data: null,
            error: "Unexpected HTML response received from backend.",
            errorType: "unexpected_html",
            isSuspended: false,
            isUnavailable: true,
            fromCache: false,
          };
          if (!skipCircuitAccounting) {
            markFailure("unexpected_html", lastResult.error, {
              forceOpen: res.status >= 500 || !res.ok,
              startedAt,
            });
            completedHalfOpenProbe = true;
          }
          break;
        }

        let data = parsed.hasRawText ? null : parsed.data;
        let jsonInvalid = Boolean(parsed.parseFailed);

        if (expectJson && parsed.hasRawText) {
          if (!text.trim()) {
            // Only 204 No Content legitimately has an empty body; empty 200 is treated as null.
            data = res.status === 204 ? null : null;
          } else {
            try {
              data = JSON.parse(text);
            } catch {
              jsonInvalid = true;
            }
          }
        } else if (!expectJson && parsed.hasRawText) {
          data = text;
        }

        if (res.status >= 500) {
          const msg =
            (data && typeof data === "object" && !Array.isArray(data) && data.error) ||
            `Server error (HTTP ${res.status}).`;
          lastResult = {
            ok: false,
            status: res.status,
            data,
            error: msg,
            errorType: "http_5xx",
            isSuspended: false,
            isUnavailable: true,
            fromCache: false,
          };
          if (attempt < effectiveRetries && shouldRetryAttempt("http_5xx", res.status)) {
            await sleep(computeBackoffMs(attempt, retryDelayMs, retryAfterMs));
            continue;
          }
          if (!skipCircuitAccounting) {
            markFailure("http_5xx", msg, { startedAt });
            completedHalfOpenProbe = true;
          }
          break;
        }

        if (jsonInvalid) {
          lastResult = {
            ok: false,
            status: res.status,
            data: null,
            error: "Received invalid JSON from backend.",
            errorType: "invalid_json",
            isSuspended: false,
            isUnavailable: true,
            fromCache: false,
          };
          if (!skipCircuitAccounting) {
            markFailure("invalid_json", lastResult.error, { startedAt });
            completedHalfOpenProbe = true;
          }
          break;
        }

        if (res.status === 429) {
          const msg =
            (data && typeof data === "object" && !Array.isArray(data) && data.error) ||
            "Too many requests. Please wait a moment and try again.";
          lastResult = {
            ok: false,
            status: 429,
            data,
            error: msg,
            errorType: "rate_limited",
            retryAfterMs,
            isSuspended: false,
            isUnavailable: false,
            fromCache: false,
          };
          // Do NOT trip the outage circuit breaker on rate limiting; retry only safe GETs.
          if (attempt < effectiveRetries && shouldRetryAttempt("rate_limited", 429)) {
            await sleep(computeBackoffMs(attempt, retryDelayMs, retryAfterMs));
            continue;
          }
          break;
        }

        if (res.status === 401 || res.status === 403) {
          const isCurrentEpoch = requestAuthEpoch === state.authEpoch;
          if (adminReq && isCurrentEpoch) {
            clearAdminCache();
          }
          // Auth responses prove the backend is reachable, so never classify as backend outage.
          if (!skipCircuitAccounting && state.status !== "CLOSED") {
            markSuccess();
            completedHalfOpenProbe = true;
          }
          const msg =
            (data && typeof data === "object" && !Array.isArray(data) && data.error) ||
            (res.status === 401 ? "Authentication required or session expired." : "Access denied.");
          return {
            ok: false,
            status: res.status,
            data,
            error: msg,
            errorType: "auth_error",
            staleSession: adminReq && !isCurrentEpoch,
            isSuspended: false,
            isUnavailable: false,
            fromCache: false,
          };
        }

        if (!res.ok) {
          if (!skipCircuitAccounting) {
            markSuccess();
            completedHalfOpenProbe = true;
          }
          const msg =
            (data && typeof data === "object" && !Array.isArray(data) && data.error) ||
            `Request failed (HTTP ${res.status}).`;
          return {
            ok: false,
            status: res.status,
            data,
            error: msg,
            errorType: "http_4xx",
            isSuspended: false,
            isUnavailable: false,
            fromCache: false,
          };
        }

        if (!skipCircuitAccounting) {
          markSuccess();
          completedHalfOpenProbe = true;
        }

        if (
          upperMethod === "GET" &&
          (cacheTtlMs > 0 || useCacheOnFailure) &&
          data !== null &&
          !path.includes("/api/admin/me")
        ) {
          setCachedResponse(path, data, {
            scope: effectiveCacheScope,
            expectedEpoch: requestAuthEpoch,
          });
        }

        return {
          ok: true,
          status: res.status,
          data,
          error: null,
          errorType: null,
          isSuspended: false,
          isUnavailable: false,
          fromCache: false,
        };
      } catch (err) {
        const isTimeout = timedOut || isAbortError(err);
        const errorType = isTimeout ? "timeout" : "network";
        const message = isTimeout
          ? "Backend request timed out. The server may be waking up or unavailable."
          : "Unable to reach the backend service.";

        lastResult = {
          ok: false,
          status: 0,
          data: null,
          error: message,
          errorType,
          isSuspended: false,
          isUnavailable: true,
          fromCache: false,
        };

        if (attempt < effectiveRetries && shouldRetryAttempt(errorType, 0)) {
          await sleep(computeBackoffMs(attempt, retryDelayMs));
          continue;
        }
        if (!skipCircuitAccounting) {
          markFailure(errorType, message, { startedAt });
          completedHalfOpenProbe = true;
        }
        break;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  } finally {
    if (!completedHalfOpenProbe && state.status === "HALF_OPEN") {
      state.halfOpenProbeInFlight = false;
    }
  }

  if (
    lastResult &&
    upperMethod === "GET" &&
    useCacheOnFailure &&
    isUnavailableErrorType(lastResult.errorType) &&
    (effectiveCacheScope !== "private" ||
      (state.adminAuthenticated && requestAuthEpoch === state.authEpoch))
  ) {
    const cached = getCachedResponse(path, cacheTtlMs || API_CONFIG.cacheTtlMs, {
      scope: effectiveCacheScope,
    });
    if (cached !== null) {
      return {
        ok: true,
        status: lastResult.status,
        data: cached,
        error: lastResult.error,
        errorType: lastResult.errorType,
        isSuspended: lastResult.isSuspended,
        isUnavailable: true,
        fromCache: true,
      };
    }
  }

  return (
    lastResult || {
      ok: false,
      status: 0,
      data: null,
      error: "Unexpected backend error.",
      errorType: "unknown",
      isSuspended: false,
      isUnavailable: true,
      fromCache: false,
    }
  );
}

/**
 * Performs a single lightweight health probe to restore circuit state after downtime.
 * Deduplicated so multiple callers share one in-flight request.
 */
export async function probeBackendHealth() {
  if (state.recoveryInFlight) return state.recoveryInFlight;
  state.recoveryInFlight = (async () => {
    const res = await apiRequest("/api/health", {
      method: "GET",
      timeoutMs: API_CONFIG.healthTimeoutMs,
      retries: 0,
      bypassCircuit: true,
      skipCircuitAccounting: true,
    });
    if (res.ok && res.data && typeof res.data === "object" && !Array.isArray(res.data) && res.data.ok === true) {
      markSuccess();
      return true;
    }
    if (res.isSuspended) {
      markFailure("suspension", res.error, { forceOpen: true, isSuspended: true });
    } else if (res.isUnavailable) {
      markFailure(res.errorType || "network", res.error, { forceOpen: true });
    }
    if (state.status === "OPEN") {
      scheduleRecoveryProbe(state.cooldownMs);
    }
    return false;
  })();

  try {
    return await state.recoveryInFlight;
  } finally {
    state.recoveryInFlight = null;
  }
}

export const apiClient = {
  request: apiRequest,
  get: (path, options = {}) => apiRequest(path, { ...options, method: "GET" }),
  post: (path, body, options = {}) => apiRequest(path, { ...options, method: "POST", body }),
  patch: (path, body, options = {}) => apiRequest(path, { ...options, method: "PATCH", body }),
  delete: (path, options = {}) => apiRequest(path, { ...options, method: "DELETE" }),
  getStatus: getApiStatus,
  subscribeStatus: subscribeApiStatus,
  canAttemptRequest,
  probeHealth: probeBackendHealth,
  reset: resetApiClientState,
  clearAdminCache,
  markAdminAuthenticated,
  isAdminAuthenticated,
  getAuthEpoch,
};

// Re-probe ONLY when circuit is OPEN and browser returns online / tab becomes visible.
// Never sends artificial keep-alive pings when the backend is healthy or hidden.
if (typeof window !== "undefined" && !window.__lvApiListenersBound) {
  window.__lvApiListenersBound = true;
  const tryRecoverIfOpen = () => {
    if (state.status !== "OPEN" || statusListeners.size === 0 || !isPageActive()) return;
    const elapsed = Date.now() - state.openedAt;
    if (elapsed >= state.cooldownMs) {
      probeBackendHealth();
    } else {
      scheduleRecoveryProbe(state.cooldownMs - elapsed);
    }
  };
  window.addEventListener("online", tryRecoverIfOpen);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", tryRecoverIfOpen);
  }
}
