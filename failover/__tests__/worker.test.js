import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  buildFailoverUrl,
  createFailoverHandler,
  isLoopRisk,
  isSuspendedText,
  validateTrustedOrigin,
} from "../cloudflare-worker.js";

function makeRes(body, { status = 200, contentType = "text/html; charset=utf-8", headers = {} } = {}) {
  return new Response(body, {
    status,
    headers: { "content-type": contentType, ...headers },
  });
}

describe("Cloudflare Worker failover router", () => {
  const env = {
    PRIMARY_ORIGIN: "https://lucky-portfolio-main.onrender.com",
    FALLBACK_ORIGIN: "https://lucky-portfolio-tau.vercel.app",
    TIMEOUT_MS: "100",
    COOLDOWN_MS: "60000",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("detects Render suspension HTML and ignores legitimate SPA HTML", () => {
    expect(isSuspendedText("<h1>This service has been suspended.</h1>")).toBe(true);
    expect(isSuspendedText("Exceeded its monthly usage limit")).toBe(true);
    expect(isSuspendedText("<h1>Lucky Verma Portfolio</h1>")).toBe(false);
    // Legitimate built portfolio page mentioning 'suspended' in JS/content must NOT false-positive
    expect(
      isSuspendedText(
        '<!doctype html><html><body><div id="root"></div><script type="module" src="/assets/index.js"></script><p>suspended fallback docs</p></body></html>'
      )
    ).toBe(false);
  });

  it("rejects untrusted open-redirect origins", () => {
    expect(
      validateTrustedOrigin("https://evil.example.com", env.FALLBACK_ORIGIN)
    ).toBe(env.FALLBACK_ORIGIN);
    expect(
      validateTrustedOrigin("https://user:pass@lucky-portfolio-tau.vercel.app", env.FALLBACK_ORIGIN)
    ).toBe(env.FALLBACK_ORIGIN);
    expect(
      validateTrustedOrigin("https://lucky-portfolio-tau.vercel.app", env.FALLBACK_ORIGIN)
    ).toBe(env.FALLBACK_ORIGIN);
  });

  it("preserves safe query params and strips sensitive tokens during failover", () => {
    const url = buildFailoverUrl(
      "https://portfolio.example.com/projects/pulse-mail-sender?ref=linkedin&token=secret123&code=oauth&utm_source=cv",
      "https://lucky-portfolio-tau.vercel.app"
    );
    expect(url).toBe(
      "https://lucky-portfolio-tau.vercel.app/projects/pulse-mail-sender?ref=linkedin&utm_source=cv&__lv_fo=1"
    );
    expect(url).not.toContain("secret123");
    expect(url).not.toContain("oauth");
  });

  it("passes healthy primary responses through untouched and marks private responses no-store", async () => {
    const mockFetch = vi.fn(() => Promise.resolve(makeRes("<!doctype html><html><body>Lucky</body></html>")));
    const handler = createFailoverHandler(mockFetch);
    const req = new Request("https://portfolio.example.com/projects?tab=ai", {
      headers: {
        accept: "text/html",
        authorization: "Bearer secret",
        cookie: "portfolio_admin_token=secret",
      },
    });

    const res = await handler.handle(req, env);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Lucky");
    const forwardedHeaders = mockFetch.mock.calls[0][1].headers;
    expect(forwardedHeaders.get("authorization")).toBeNull();
    expect(forwardedHeaders.get("cookie")).toBeNull();

    // Private admin API responses must not be cached publicly
    mockFetch.mockResolvedValueOnce(
      makeRes('{"ok":true}', { contentType: "application/json", headers: { "cache-control": "public, max-age=3600" } })
    );
    const adminRes = await handler.handle(
      new Request("https://portfolio.example.com/api/admin/analytics"),
      env
    );
    expect(adminRes.headers.get("cache-control")).toBe("private, no-store, max-age=0");
  });

  it("redirects to Vercel on suspended Render HTML (HTTP 200 or 503) and uses cooldown", async () => {
    const mockFetch = vi.fn(() =>
      Promise.resolve(makeRes("<html><body>This service has been suspended.</body></html>", { status: 200 }))
    );
    const handler = createFailoverHandler(mockFetch);
    const req = new Request("https://portfolio.example.com/experience?from=cv", {
      headers: { accept: "text/html" },
    });

    const res = await handler.handle(req, env);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      "https://lucky-portfolio-tau.vercel.app/experience?from=cv&__lv_fo=1"
    );
    expect(res.headers.get("x-failover-reason")).toBe("service_suspended");

    const res2 = await handler.handle(
      new Request("https://portfolio.example.com/about", { headers: { accept: "text/html" } }),
      env
    );
    expect(res2.status).toBe(302);
    expect(res2.headers.get("location")).toBe("https://lucky-portfolio-tau.vercel.app/about?__lv_fo=1");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("redirects to Vercel on HTTP 5xx and network failures", async () => {
    const mockFetch = vi.fn(() => Promise.resolve(makeRes("Bad Gateway", { status: 502 })));
    const handler = createFailoverHandler(mockFetch);
    const req = new Request("https://portfolio.example.com/contact", { headers: { accept: "text/html" } });

    const res = await handler.handle(req, env);
    expect(res.status).toBe(302);
    expect(res.headers.get("x-failover-reason")).toBe("http_502");

    handler.resetState();
    mockFetch.mockRejectedValueOnce(new TypeError("Connection reset"));
    const res2 = await handler.handle(req, env);
    expect(res2.status).toBe(302);
    expect(res2.headers.get("x-failover-reason")).toBe("network_error");
  });

  it("prevents redirect loops via query flag, header, and fallback host check", async () => {
    expect(
      isLoopRisk(new Request("https://portfolio.example.com/?__lv_fo=1"), env.FALLBACK_ORIGIN)
    ).toBe(true);
    expect(
      isLoopRisk(
        new Request("https://portfolio.example.com/", { headers: { "x-lv-failover": "1" } }),
        env.FALLBACK_ORIGIN
      )
    ).toBe(true);
    expect(
      isLoopRisk(new Request("https://lucky-portfolio-tau.vercel.app/projects"), env.FALLBACK_ORIGIN)
    ).toBe(true);

    const mockFetch = vi.fn(() => Promise.resolve(makeRes("Down", { status: 503 })));
    const handler = createFailoverHandler(mockFetch);
    const loopReq = new Request("https://portfolio.example.com/?__lv_fo=1", {
      headers: { accept: "text/html" },
    });
    const res = await handler.handle(loopReq, env);
    expect(res.status).toBe(503);
    expect(res.headers.get("location")).toBeNull();
  });

  it("returns JSON 503 instead of redirecting cross-origin for mutating requests", async () => {
    const mockFetch = vi.fn(() => Promise.resolve(makeRes("Down", { status: 503 })));
    const handler = createFailoverHandler(mockFetch);
    for (const method of ["POST", "PATCH", "PUT", "DELETE"]) {
      const apiReq = new Request("https://portfolio.example.com/api/contact", {
        method,
        headers: { "content-type": "application/json" },
      });
      const res = await handler.handle(apiReq, env);
      expect(res.status).toBe(503);
      const json = await res.json();
      expect(json.fallback).toBe(env.FALLBACK_ORIGIN);
      expect(res.headers.get("location")).toBeNull();
    }
  });
});
