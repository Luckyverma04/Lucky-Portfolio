/**
 * Independent Cloudflare Worker failover router.
 *
 * IMPORTANT: Existing *.onrender.com URLs cannot be intercepted externally once Render
 * suspends the service because Render terminates TLS/routing before user code executes.
 * Deploy this Worker on an independently controlled domain (or *.workers.dev link) to
 * automatically route visitors to Vercel whenever Render is suspended or unavailable.
 */

export const DEFAULT_PRIMARY_ORIGIN = "https://lucky-portfolio-main.onrender.com";
export const DEFAULT_FALLBACK_ORIGIN = "https://lucky-portfolio-tau.vercel.app";
export const FAILOVER_QUERY_FLAG = "__lv_fo";
export const FAILOVER_HEADER = "x-lv-failover";

const DEFAULT_TIMEOUT_MS = 4000;
const DEFAULT_COOLDOWN_MS = 60_000;
const MAX_INSPECT_BYTES = 8192;
const FAILOVER_STATUSES = new Set([500, 502, 503, 504]);

const TRUSTED_ORIGINS = new Set([
  DEFAULT_PRIMARY_ORIGIN,
  DEFAULT_FALLBACK_ORIGIN,
  "https://lucky-portfolio-e8rc.onrender.com",
]);

const SENSITIVE_QUERY_KEYS = new Set([
  "token",
  "access_token",
  "refresh_token",
  "id_token",
  "auth",
  "code",
  "key",
  "api_key",
  "apikey",
  "secret",
  "password",
  "passwd",
  "session",
  "sessionid",
  "jwt",
  "reset",
  "signature",
  "sig",
]);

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

export function validateTrustedOrigin(rawOrigin, fallback, extraAllowed = []) {
  try {
    const parsed = new URL(String(rawOrigin || "").trim());
    if (parsed.username || parsed.password) return fallback;
    const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (parsed.protocol !== "https:" && !(isLocal && parsed.protocol === "http:")) return fallback;
    const normalized = parsed.origin;
    if (TRUSTED_ORIGINS.has(normalized) || extraAllowed.includes(normalized)) return normalized;
    return fallback;
  } catch {
    return fallback;
  }
}

export function isSuspendedText(body = "") {
  if (typeof body !== "string" || !body.trim()) return false;
  // Never treat legitimate SPA HTML containing the React root mount point as a suspension page.
  if (/<div\s+id=["']root["']\s*>/i.test(body) && /<script\s+type=["']module["']/i.test(body)) {
    return false;
  }
  return SUSPENSION_PATTERNS.some((re) => re.test(body));
}

export function isHtmlDocumentRequest(request) {
  const accept = request.headers.get("accept") || "";
  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/")) return false;
  if (accept.includes("text/html")) return true;
  // Treat extensionless GET/HEAD paths as document navigations.
  return !/\.[a-z0-9]{1,8}$/i.test(url.pathname);
}

export function isLoopRisk(request, fallbackOrigin) {
  try {
    const reqUrl = new URL(request.url);
    const fbUrl = new URL(fallbackOrigin);
    if (reqUrl.searchParams.get(FAILOVER_QUERY_FLAG) === "1") return true;
    if (request.headers.get(FAILOVER_HEADER) === "1") return true;
    if (reqUrl.host.toLowerCase() === fbUrl.host.toLowerCase()) return true;
    return false;
  } catch {
    return true;
  }
}

export function buildFailoverUrl(requestUrl, fallbackOrigin, { addLoopGuard = true } = {}) {
  const incoming = new URL(requestUrl);
  const target = new URL(fallbackOrigin);
  // Preserve path safely without allowing protocol-relative or authority manipulation.
  target.pathname = incoming.pathname.startsWith("//")
    ? `/${incoming.pathname.replace(/^\/+/, "")}`
    : incoming.pathname;

  const safeParams = new URLSearchParams();
  for (const [k, v] of incoming.searchParams.entries()) {
    if (!SENSITIVE_QUERY_KEYS.has(k.toLowerCase())) {
      safeParams.append(k, v);
    }
  }
  if (addLoopGuard) {
    safeParams.set(FAILOVER_QUERY_FLAG, "1");
  }
  const qs = safeParams.toString();
  target.search = qs ? `?${qs}` : "";
  return target.toString();
}

async function readSampleBounded(response, maxBytes = MAX_INSPECT_BYTES) {
  const cloned = response.clone();
  const reader = cloned.body?.getReader?.();
  if (!reader) {
    const full = await cloned.text();
    return full.slice(0, maxBytes);
  }
  const decoder = new TextDecoder();
  let bytesRead = 0;
  let out = "";
  try {
    while (bytesRead < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - bytesRead;
      const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      bytesRead += slice.byteLength;
      out += decoder.decode(slice, { stream: true });
      if (value.byteLength > remaining) break;
    }
    out += decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
  return out;
}

export async function isUnhealthyResponse(response, { isDocument = true } = {}) {
  if (!response) return { unhealthy: true, reason: "no_response" };
  if (FAILOVER_STATUSES.has(response.status)) {
    return { unhealthy: true, reason: `http_${response.status}` };
  }

  const contentType = response.headers.get("content-type") || "";
  if (isDocument && response.ok && !contentType.includes("text/html")) {
    return { unhealthy: true, reason: "invalid_content_type" };
  }

  if (contentType.includes("text/html") || contentType.includes("text/plain") || response.status >= 400) {
    try {
      const sample = await readSampleBounded(response, MAX_INSPECT_BYTES);
      if (isSuspendedText(sample)) {
        return { unhealthy: true, reason: "service_suspended" };
      }
      if (isDocument && response.ok && !sample.trim()) {
        return { unhealthy: true, reason: "empty_document" };
      }
    } catch {
      return { unhealthy: true, reason: "body_read_error" };
    }
  }

  return { unhealthy: false, reason: null };
}

function redirectResponse(targetUrl, reason) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: targetUrl,
      "Cache-Control": "no-store, max-age=0",
      "X-Failover-Reason": reason || "primary_unavailable",
      [FAILOVER_HEADER]: "1",
    },
  });
}

function sanitizeResponseHeaders(upstreamRes, requestUrl) {
  const pathname = new URL(requestUrl).pathname;
  const isPrivate = pathname.startsWith("/api/admin/") || upstreamRes.headers.has("set-cookie");
  if (!isPrivate) return upstreamRes;
  const headers = new Headers(upstreamRes.headers);
  headers.set("Cache-Control", "private, no-store, max-age=0");
  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers,
  });
}

export function createFailoverHandler(fetchImpl = fetch) {
  let primaryDownUntil = 0;
  let lastReason = null;

  return {
    resetState() {
      primaryDownUntil = 0;
      lastReason = null;
    },
    async handle(request, env = {}) {
      const extraAllowed = String(env.ALLOWED_ORIGINS || "")
        .split(",")
        .map((s) => s.trim().replace(/\/+$/, ""))
        .filter(Boolean);
      const primaryOrigin = validateTrustedOrigin(
        env.PRIMARY_ORIGIN,
        DEFAULT_PRIMARY_ORIGIN,
        extraAllowed
      );
      const fallbackOrigin = validateTrustedOrigin(
        env.FALLBACK_ORIGIN,
        DEFAULT_FALLBACK_ORIGIN,
        extraAllowed
      );
      const timeoutMs = Number(env.TIMEOUT_MS) > 0 ? Number(env.TIMEOUT_MS) : DEFAULT_TIMEOUT_MS;
      const cooldownMs = Number(env.COOLDOWN_MS) > 0 ? Number(env.COOLDOWN_MS) : DEFAULT_COOLDOWN_MS;
      const preferFallbackOnDown = (env.PREFER_CANONICAL_URL || "false").toLowerCase() === "true";

      const incoming = new URL(request.url);
      const isDocument = isHtmlDocumentRequest(request);
      const isSafeRead = request.method === "GET" || request.method === "HEAD";
      const canRedirect = isDocument && isSafeRead && !isLoopRisk(request, fallbackOrigin);

      if (preferFallbackOnDown && canRedirect) {
        return redirectResponse(buildFailoverUrl(request.url, fallbackOrigin), "canonical_redirect");
      }

      // Fast-path redirect during cooldown so visitors do not wait for timeout on every request.
      if (canRedirect && Date.now() < primaryDownUntil) {
        return redirectResponse(
          buildFailoverUrl(request.url, fallbackOrigin),
          lastReason || "cooldown_failover"
        );
      }

      const upstreamUrl = new URL(primaryOrigin);
      upstreamUrl.pathname = incoming.pathname;
      upstreamUrl.search = incoming.search;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const upstreamHeaders = new Headers(request.headers);
        upstreamHeaders.set(FAILOVER_HEADER, "1");
        upstreamHeaders.set("host", upstreamUrl.host);
        // Never leak proxy or spoofed forwarding headers to upstream.
        upstreamHeaders.delete("proxy-authorization");
        upstreamHeaders.delete("x-forwarded-host");
        // For non-API static document navigations, do not forward auth credentials/cookies unnecessarily.
        if (!incoming.pathname.startsWith("/api/")) {
          upstreamHeaders.delete("authorization");
          upstreamHeaders.delete("cookie");
        }

        const upstreamRes = await fetchImpl(upstreamUrl.toString(), {
          method: request.method,
          headers: upstreamHeaders,
          body: isSafeRead ? undefined : request.body,
          redirect: "manual",
          signal: controller.signal,
        });
        clearTimeout(timer);

        const health = await isUnhealthyResponse(upstreamRes, { isDocument });
        if (health.unhealthy) {
          primaryDownUntil = Date.now() + cooldownMs;
          lastReason = health.reason;
          if (canRedirect) {
            return redirectResponse(buildFailoverUrl(request.url, fallbackOrigin), health.reason);
          }
          // Non-HTML / mutating API requests must never be redirected or replayed cross-origin.
          return new Response(
            JSON.stringify({
              error: "Primary backend is temporarily unavailable.",
              reason: health.reason,
              fallback: fallbackOrigin,
            }),
            {
              status: 503,
              headers: {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
                "X-Failover-Reason": health.reason,
              },
            }
          );
        }

        primaryDownUntil = 0;
        lastReason = null;
        return sanitizeResponseHeaders(upstreamRes, request.url);
      } catch (err) {
        clearTimeout(timer);
        const reason = err?.name === "AbortError" ? "timeout" : "network_error";
        primaryDownUntil = Date.now() + cooldownMs;
        lastReason = reason;

        if (canRedirect) {
          return redirectResponse(buildFailoverUrl(request.url, fallbackOrigin), reason);
        }

        return new Response(
          JSON.stringify({
            error: "Primary backend is unreachable.",
            reason,
            fallback: fallbackOrigin,
          }),
          {
            status: 503,
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "no-store",
              "X-Failover-Reason": reason,
            },
          }
        );
      }
    },
  };
}

const defaultHandler = createFailoverHandler();

export default {
  async fetch(request, env) {
    return defaultHandler.handle(request, env);
  },
};
