import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  apiClient,
  detectSuspensionMessage,
  looksLikeHtml,
  resetApiClientState,
  probeBackendHealth,
  clearAdminCache,
  markAdminAuthenticated,
  getCachedResponse,
  setCachedResponse,
} from "../apiClient";
import { buildGmailComposeHref, buildMailtoHref, sanitizeHeaderValue } from "../config";

function makeResponse(body, { status = 200, contentType = "application/json", headers = {} } = {}) {
  const textBody = typeof body === "string" ? body : JSON.stringify(body);
  const allHeaders = { "content-type": contentType, ...headers };
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => {
        const lower = String(name).toLowerCase();
        for (const [k, v] of Object.entries(allHeaders)) {
          if (k.toLowerCase() === lower) return v;
        }
        return null;
      },
    },
    text: vi.fn(() => Promise.resolve(textBody)),
  };
}

describe("config URL & header safety", () => {
  it("encodes mailto spaces as %20 and strips CRLF header injection", () => {
    expect(sanitizeHeaderValue("Alice\r\nBcc: evil@attacker.com\0")).toBe(
      "Alice Bcc: evil@attacker.com"
    );
    const mailto = buildMailtoHref("lv001490@gmail.com", {
      subject: "Hello\r\nBcc: attacker@evil.com",
      body: "Line 1\nLine 2",
    });
    expect(mailto).toContain("mailto:lv001490@gmail.com?");
    expect(mailto).not.toContain("+");
    expect(mailto).not.toMatch(/%0D%0ABcc/i);
    expect(decodeURIComponent(mailto)).toContain("Line 1\r\nLine 2");

    const gmail = buildGmailComposeHref("lv001490@gmail.com", {
      subject: "Test\nInject",
      body: "Hi there!",
    });
    expect(gmail).toContain("https://mail.google.com/mail/?view=cm&fs=1&to=lv001490%40gmail.com");
    expect(decodeURIComponent(gmail)).not.toContain("Test\nInject");
  });
});

describe("apiClient resilience layer", () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    resetApiClientState({ clearCache: true });
    if (typeof sessionStorage !== "undefined") sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("suspension & HTML detection", () => {
    it("detects Render suspension and quota messages", () => {
      expect(detectSuspensionMessage("<html><body>This service has been suspended.</body></html>")).toBe(true);
      expect(detectSuspensionMessage("Service suspended due to monthly usage limit")).toBe(true);
      expect(detectSuspensionMessage("Render - Service Unavailable")).toBe(true);
      expect(detectSuspensionMessage('{"ok":true}')).toBe(false);
    });

    it("detects HTML responses when JSON is expected", () => {
      expect(looksLikeHtml("text/html; charset=utf-8", "ok")).toBe(true);
      expect(looksLikeHtml("", "<!DOCTYPE html><html></html>")).toBe(true);
      expect(looksLikeHtml("application/json", '{"ok":true}')).toBe(false);
    });
  });

  describe("normal and failure responses", () => {
    it("returns normalized success when backend is online", async () => {
      global.fetch = vi.fn(() => Promise.resolve(makeResponse({ ok: true, count: 3 })));
      const res = await apiClient.get("/api/health");
      expect(res.ok).toBe(true);
      expect(res.status).toBe(200);
      expect(res.data).toEqual({ ok: true, count: 3 });
      expect(apiClient.getStatus().state).toBe("CLOSED");
    });

    it("returns null instead of fake {} for empty HTTP 200 JSON body", async () => {
      global.fetch = vi.fn(() => Promise.resolve(makeResponse("", { status: 200 })));
      const res = await apiClient.post("/api/contact", { name: "Test" });
      expect(res.ok).toBe(true);
      expect(res.data).toBeNull();
    });

    it("handles completely offline backend (network failure)", async () => {
      global.fetch = vi.fn(() => Promise.reject(new TypeError("Failed to fetch")));
      const res = await apiClient.post("/api/contact", { name: "Test" }, { retries: 0 });
      expect(res.ok).toBe(false);
      expect(res.errorType).toBe("network");
      expect(res.isUnavailable).toBe(true);
    });

    it("aborts sleeping backend (60s hang) at configured timeout", async () => {
      vi.useFakeTimers();
      global.fetch = vi.fn(
        (_url, opts) =>
          new Promise((_resolve, reject) => {
            const timer = setTimeout(() => reject(new Error("should have timed out")), 60_000);
            opts.signal?.addEventListener("abort", () => {
              clearTimeout(timer);
              const err = new Error("Aborted");
              err.name = "AbortError";
              reject(err);
            });
          })
      );

      const promise = apiClient.post("/api/contact", { name: "Sleepy" }, { timeoutMs: 2000, retries: 0 });
      await vi.advanceTimersByTimeAsync(2100);
      const res = await promise;

      expect(res.ok).toBe(false);
      expect(res.errorType).toBe("timeout");
      expect(res.isUnavailable).toBe(true);
    });

    it("treats Render suspension HTML (even HTTP 200) as suspended and opens circuit immediately", async () => {
      global.fetch = vi.fn(() =>
        Promise.resolve(
          makeResponse("<html><body><h1>This service has been suspended.</h1></body></html>", {
            status: 200,
            contentType: "text/html",
          })
        )
      );

      const res = await apiClient.post("/api/contact", { name: "Lucky" });
      expect(res.ok).toBe(false);
      expect(res.isSuspended).toBe(true);
      expect(res.errorType).toBe("suspension");
      expect(apiClient.getStatus().state).toBe("OPEN");
      expect(apiClient.getStatus().isSuspended).toBe(true);

      const second = await apiClient.get("/api/health");
      expect(second.ok).toBe(false);
      expect(second.errorType).toBe("circuit_open");
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it("handles HTTP 500, 502, 503, and 504 with controlled retry on GET only", async () => {
      vi.useFakeTimers();
      for (const status of [500, 502, 503, 504]) {
        resetApiClientState();
        global.fetch = vi.fn(() =>
          Promise.resolve(makeResponse({ error: `HTTP ${status}` }, { status }))
        );

        const getPromise = apiClient.get("/api/public/info", { retries: 1, retryDelayMs: 50 });
        await vi.advanceTimersByTimeAsync(200);
        const getRes = await getPromise;
        expect(getRes.ok).toBe(false);
        expect(getRes.status).toBe(status);
        expect(getRes.errorType).toBe("http_5xx");
        expect(global.fetch).toHaveBeenCalledTimes(2);

        resetApiClientState();
        global.fetch.mockClear();
        const postRes = await apiClient.post("/api/contact", { name: "NoRetry" });
        expect(postRes.ok).toBe(false);
        expect(postRes.status).toBe(status);
        expect(global.fetch).toHaveBeenCalledTimes(1);

        // PATCH and DELETE must never be blindly replayed even if caller passes retries
        resetApiClientState();
        global.fetch.mockClear();
        await apiClient.patch("/api/admin/contacts/1", { status: "read" }, { retries: 3 });
        expect(global.fetch).toHaveBeenCalledTimes(1);

        resetApiClientState();
        global.fetch.mockClear();
        await apiClient.delete("/api/admin/contacts/1", { retries: 3 });
        expect(global.fetch).toHaveBeenCalledTimes(1);
      }
    });

    it("classifies HTTP 429 separately from outages and respects Retry-After", async () => {
      vi.useFakeTimers();
      global.fetch = vi.fn(() =>
        Promise.resolve(
          makeResponse({ error: "Slow down" }, { status: 429, headers: { "retry-after": "1" } })
        )
      );

      const postRes = await apiClient.post("/api/contact", { name: "Fast" });
      expect(postRes.ok).toBe(false);
      expect(postRes.errorType).toBe("rate_limited");
      expect(postRes.isUnavailable).toBe(false);
      expect(postRes.retryAfterMs).toBe(1000);
      expect(apiClient.getStatus().state).toBe("CLOSED");

      global.fetch.mockClear();
      const getPromise = apiClient.get("/api/health", { retries: 1 });
      await vi.advanceTimersByTimeAsync(1100);
      const getRes = await getPromise;
      expect(getRes.errorType).toBe("rate_limited");
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it("handles invalid JSON and unexpected HTML responses", async () => {
      global.fetch = vi.fn(() =>
        Promise.resolve(makeResponse("{invalid-json", { status: 200, contentType: "application/json" }))
      );
      const badJson = await apiClient.get("/api/health", { retries: 0 });
      expect(badJson.ok).toBe(false);
      expect(badJson.errorType).toBe("invalid_json");

      resetApiClientState();
      global.fetch = vi.fn(() =>
        Promise.resolve(
          makeResponse("<!doctype html><html><body>Gateway</body></html>", {
            status: 502,
            contentType: "text/html",
          })
        )
      );
      const htmlRes = await apiClient.get("/api/health", { retries: 0 });
      expect(htmlRes.ok).toBe(false);
      expect(htmlRes.errorType).toBe("unexpected_html");
      expect(apiClient.getStatus().state).toBe("OPEN");
    });
  });

  describe("circuit breaker, private cache security & recovery", () => {
    it("falls back to memory-only private cache only while authenticated", async () => {
      markAdminAuthenticated("session-A");
      global.fetch = vi.fn(() => Promise.resolve(makeResponse({ visits: 42 })));

      const first = await apiClient.get("/api/admin/analytics?range=7d", {
        useCacheOnFailure: true,
        cacheScope: "private",
      });
      expect(first.ok).toBe(true);
      expect(first.fromCache).toBe(false);
      // Must NOT persist sensitive admin data to sessionStorage
      for (let i = 0; i < sessionStorage.length; i += 1) {
        expect(sessionStorage.key(i)).not.toContain("/api/admin/");
      }

      global.fetch = vi.fn(() => Promise.reject(new TypeError("Offline")));
      const fallback = await apiClient.get("/api/admin/analytics?range=7d", {
        retries: 0,
        useCacheOnFailure: true,
        cacheScope: "private",
      });
      expect(fallback.ok).toBe(true);
      expect(fallback.fromCache).toBe(true);
      expect(fallback.data).toEqual({ visits: 42 });

      // Logout clears private cache immediately
      clearAdminCache();
      expect(getCachedResponse("/api/admin/analytics?range=7d", 60_000, { scope: "private" })).toBeNull();
    });

    it("clears admin cache on 401/403 without tripping outage circuit breaker", async () => {
      markAdminAuthenticated("session-A");
      setCachedResponse("/api/admin/contacts?status=all", { contacts: [{ name: "Secret" }] }, { scope: "private" });

      global.fetch = vi.fn(() => Promise.resolve(makeResponse({ error: "Expired" }, { status: 401 })));
      const res = await apiClient.get("/api/admin/contacts?status=all", { cacheScope: "private" });
      expect(res.ok).toBe(false);
      expect(res.errorType).toBe("auth_error");
      expect(res.isUnavailable).toBe(false);
      expect(apiClient.getStatus().state).toBe("CLOSED");
      expect(apiClient.isAdminAuthenticated()).toBe(false);
      expect(getCachedResponse("/api/admin/contacts?status=all", 60_000, { scope: "private" })).toBeNull();
    });

    it("prevents in-flight request from repopulating admin cache after logout", async () => {
      markAdminAuthenticated("session-A");
      let resolveFetch;
      global.fetch = vi.fn(
        () =>
          new Promise((resolve) => {
            resolveFetch = () => resolve(makeResponse({ contacts: [{ name: "Leaked" }] }));
          })
      );

      const pending = apiClient.get("/api/admin/contacts", {
        cacheScope: "private",
        useCacheOnFailure: true,
      });

      // Logout occurs before the in-flight response settles
      clearAdminCache();
      resolveFetch();
      await pending;

      expect(getCachedResponse("/api/admin/contacts", 60_000, { scope: "private" })).toBeNull();
    });

    it("does not let stale 401/403 from an earlier epoch invalidate a newly logged-in session", async () => {
      markAdminAuthenticated("session-A", { isNewLogin: true });
      let resolveOld401;
      global.fetch = vi.fn(
        () =>
          new Promise((resolve) => {
            resolveOld401 = () => resolve(makeResponse({ error: "Expired" }, { status: 401 }));
          })
      );

      const staleReq = apiClient.get("/api/admin/analytics", { cacheScope: "private" });

      // Logout and log in as a fresh session before the old request finishes
      clearAdminCache();
      markAdminAuthenticated("session-B", { isNewLogin: true });
      setCachedResponse("/api/admin/analytics", { kpis: { totalVisits: 55 } }, { scope: "private" });

      resolveOld401();
      const staleRes = await staleReq;

      expect(staleRes.ok).toBe(false);
      expect(staleRes.errorType).toBe("auth_error");
      expect(staleRes.staleSession).toBe(true);
      expect(apiClient.isAdminAuthenticated()).toBe(true);
      expect(getCachedResponse("/api/admin/analytics", 60_000, { scope: "private" })).toEqual({
        kpis: { totalVisits: 55 },
      });

      // A genuine 403 on the current session still clears cache cleanly
      global.fetch = vi.fn(() => Promise.resolve(makeResponse({ error: "Forbidden" }, { status: 403 })));
      const currentRes = await apiClient.get("/api/admin/analytics", { cacheScope: "private" });
      expect(currentRes.staleSession).toBe(false);
      expect(apiClient.isAdminAuthenticated()).toBe(false);
      expect(getCachedResponse("/api/admin/analytics", 60_000, { scope: "private" })).toBeNull();
    });

    it("allows only one concurrent HALF_OPEN probe after cooldown", async () => {
      vi.useFakeTimers();
      global.fetch = vi.fn(() =>
        Promise.resolve(makeResponse("Service unavailable", { status: 503 }))
      );
      await apiClient.post("/api/contact", { name: "1" });
      await apiClient.post("/api/contact", { name: "2" });
      expect(apiClient.getStatus().state).toBe("OPEN");

      // Advance past cooldown (30s)
      await vi.advanceTimersByTimeAsync(31_000);

      let resolveProbe;
      global.fetch = vi.fn(
        () =>
          new Promise((resolve) => {
            resolveProbe = () => resolve(makeResponse({ ok: true }));
          })
      );

      const probe1 = apiClient.get("/api/health", { retries: 0 });
      const probe2 = apiClient.get("/api/health", { retries: 0 });
      const res2 = await probe2;
      expect(res2.errorType).toBe("circuit_open");
      expect(global.fetch).toHaveBeenCalledTimes(1);

      resolveProbe();
      const res1 = await probe1;
      expect(res1.ok).toBe(true);
      expect(apiClient.getStatus().state).toBe("CLOSED");
    });

    it("automatically recovers when backend comes back online", async () => {
      global.fetch = vi.fn(() =>
        Promise.resolve(
          makeResponse("This service has been suspended.", { status: 503, contentType: "text/html" })
        )
      );
      const listener = vi.fn();
      const unsub = apiClient.subscribeStatus(listener);

      await apiClient.post("/api/contact", { name: "Test" });
      expect(apiClient.getStatus().state).toBe("OPEN");

      global.fetch = vi.fn(() => Promise.resolve(makeResponse({ ok: true, dbReachable: true })));
      const recovered = await probeBackendHealth();
      expect(recovered).toBe(true);
      expect(apiClient.getStatus().state).toBe("CLOSED");
      expect(apiClient.getStatus().isSuspended).toBe(false);
      expect(listener).toHaveBeenCalled();

      unsub();
    });
  });
});
