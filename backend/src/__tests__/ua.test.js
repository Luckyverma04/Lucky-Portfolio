import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../env.js", () => ({}));

describe("UA utilities", () => {
  let originalEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    process.env.JWT_SECRET = "a".repeat(64);
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.resetModules();
  });

  describe("hashIdentifier", () => {
    it("returns consistent hash for same input", async () => {
      const { hashIdentifier } = await import("../ua.js");
      const hash1 = hashIdentifier("test-input");
      const hash2 = hashIdentifier("test-input");
      expect(hash1).toBe(hash2);
      expect(hash1.length).toBe(24);
    });

    it("returns different hashes for different inputs", async () => {
      const { hashIdentifier } = await import("../ua.js");
      const hash1 = hashIdentifier("input-1");
      const hash2 = hashIdentifier("input-2");
      expect(hash1).not.toBe(hash2);
    });

    it("returns null for empty input", async () => {
      const { hashIdentifier } = await import("../ua.js");
      expect(hashIdentifier("")).toBeNull();
      expect(hashIdentifier(null)).toBeNull();
      expect(hashIdentifier(undefined)).toBeNull();
    });
  });

  describe("extractClientIp", () => {
    it("extracts IP from x-forwarded-for header", async () => {
      const { extractClientIp } = await import("../ua.js");
      const req = { headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" }, ip: "", socket: {} };
      expect(extractClientIp(req)).toBe("1.2.3.4");
    });

    it("extracts IP from x-real-ip header", async () => {
      const { extractClientIp } = await import("../ua.js");
      const req = { headers: { "x-real-ip": "10.0.0.1" }, ip: "", socket: {} };
      expect(extractClientIp(req)).toBe("10.0.0.1");
    });

    it("falls back to req.ip", async () => {
      const { extractClientIp } = await import("../ua.js");
      const req = { headers: {}, ip: "192.168.1.1", socket: {} };
      expect(extractClientIp(req)).toBe("192.168.1.1");
    });

    it("falls back to socket.remoteAddress", async () => {
      const { extractClientIp } = await import("../ua.js");
      const req = { headers: {}, ip: "", socket: { remoteAddress: "::1" } };
      expect(extractClientIp(req)).toBe("::1");
    });
  });

  describe("extractGeo", () => {
    it("extracts country from Vercel headers", async () => {
      const { extractGeo } = await import("../ua.js");
      const req = { headers: { "x-vercel-ip-country": "US", "x-vercel-ip-city": "San Francisco" } };
      const geo = extractGeo(req);
      expect(geo.country).toBe("US");
      expect(geo.city).toBe("San Francisco");
    });

    it("extracts country from Cloudflare headers", async () => {
      const { extractGeo } = await import("../ua.js");
      const req = { headers: { "cf-ipcountry": "GB", "cf-ipcity": "London" } };
      const geo = extractGeo(req);
      expect(geo.country).toBe("GB");
      expect(geo.city).toBe("London");
    });

    it("handles URL-encoded values", async () => {
      const { extractGeo } = await import("../ua.js");
      const req = { headers: { "x-vercel-ip-city": "San%20Francisco" } };
      const geo = extractGeo(req);
      expect(geo.city).toBe("San Francisco");
    });

    it("returns null when headers missing", async () => {
      const { extractGeo } = await import("../ua.js");
      const req = { headers: {} };
      const geo = extractGeo(req);
      expect(geo.country).toBeNull();
      expect(geo.city).toBeNull();
    });
  });

  describe("parseUserAgent", () => {
    it("detects mobile devices", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15";
      const result = parseUserAgent(ua);
      expect(result.deviceType).toBe("mobile");
      expect(result.os).toBe("iOS");
    });

    it("detects tablets", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const ua = "Mozilla/5.0 (iPad; CPU OS 15_0 like Mac OS X) AppleWebKit/605.1.15";
      const result = parseUserAgent(ua);
      expect(result.deviceType).toBe("tablet");
      expect(result.os).toBe("iOS");
    });

    it("detects Android mobile", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const ua = "Mozilla/5.0 (Linux; Android 12; SM-G991B) AppleWebKit/537.36 Chrome/91.0.4472.120 Mobile";
      const result = parseUserAgent(ua);
      expect(result.deviceType).toBe("mobile");
      expect(result.os).toBe("Android");
    });

    it("detects Android tablet", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const ua = "Mozilla/5.0 (Linux; Android 12; SM-T970) AppleWebKit/537.36 Chrome/91.0.4472.120";
      const result = parseUserAgent(ua);
      expect(result.deviceType).toBe("tablet");
    });

    it("detects Windows desktop", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/91.0.4472.120";
      const result = parseUserAgent(ua);
      expect(result.deviceType).toBe("desktop");
      expect(result.os).toBe("Windows");
    });

    it("detects macOS", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/91.0.4472.120";
      const result = parseUserAgent(ua);
      expect(result.os).toBe("macOS");
    });

    it("detects Linux", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const ua = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/91.0.4472.120";
      const result = parseUserAgent(ua);
      expect(result.os).toBe("Linux");
    });

    it("detects Chrome browser", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/91.0.4472.120";
      const result = parseUserAgent(ua);
      expect(result.browser).toBe("Chrome");
    });

    it("detects Firefox", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:89.0) Gecko/20100101 Firefox/89.0";
      const result = parseUserAgent(ua);
      expect(result.browser).toBe("Firefox");
    });

    it("detects Safari", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/14.1.1 Safari/605.1.15";
      const result = parseUserAgent(ua);
      expect(result.browser).toBe("Safari");
    });

    it("detects Edge", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/91.0.864.59";
      const result = parseUserAgent(ua);
      expect(result.browser).toBe("Edge");
    });

    it("returns defaults for unknown UA", async () => {
      const { parseUserAgent } = await import("../ua.js");
      const result = parseUserAgent("");
      expect(result.deviceType).toBe("desktop");
      expect(result.os).toBe("Other");
      expect(result.browser).toBe("Other");
    });
  });
});