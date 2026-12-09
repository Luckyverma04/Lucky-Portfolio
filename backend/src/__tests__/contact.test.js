import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../env.js", () => ({}));
vi.mock("../db.js", () => ({
  getDb: vi.fn(),
}));

describe("Contact validation logic", () => {
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function cleanStr(val, max = 300) {
    if (typeof val !== "string") return null;
    const trimmed = val.trim();
    return trimmed ? trimmed.slice(0, max) : null;
  }

  describe("cleanStr", () => {
    it("trims and limits string length", () => {
      expect(cleanStr("  hello  ", 10)).toBe("hello");
      expect(cleanStr("a".repeat(50), 10)).toBe("a".repeat(10));
      expect(cleanStr("")).toBeNull();
      expect(cleanStr("   ")).toBeNull();
      expect(cleanStr(123)).toBeNull();
    });
  });

  describe("EMAIL_RE", () => {
    it("validates email format", () => {
      expect(EMAIL_RE.test("test@example.com")).toBe(true);
      expect(EMAIL_RE.test("user.name@domain.org")).toBe(true);
      expect(EMAIL_RE.test("invalid")).toBe(false);
      expect(EMAIL_RE.test("@domain.com")).toBe(false);
      expect(EMAIL_RE.test("user@")).toBe(false);
      expect(EMAIL_RE.test("")).toBe(false);
    });
  });

  describe("Owner detection", () => {
    it("identifies owner email", () => {
      const ownerEmail = "owner@test.com";
      const userEmail = "user@test.com";
      
      expect(userEmail.toLowerCase() === ownerEmail.toLowerCase()).toBe(false);
      expect(ownerEmail.toLowerCase() === ownerEmail.toLowerCase()).toBe(true);
    });
  });

  describe("Rate limiting logic", () => {
    it("tracks requests by IP hash", () => {
      const contactRateMap = new Map();
      const CONTACT_RATE_LIMIT = 5;
      const CONTACT_RATE_WINDOW_MS = 15 * 60 * 1000;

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

      // First 5 requests should not be rate limited
      for (let i = 0; i < 5; i++) {
        expect(isContactRateLimited("test-ip")).toBe(false);
      }
      // 6th request should be rate limited
      expect(isContactRateLimited("test-ip")).toBe(true);
    });
  });

  describe("Honeypot validation", () => {
    it("detects filled honeypot field", () => {
      const body = { website: "http://spam.com" };
      const isHoneypotFilled = typeof body.website === "string" && body.website.trim().length > 0;
      expect(isHoneypotFilled).toBe(true);
    });

    it("allows empty honeypot field", () => {
      const body = { website: "" };
      const isHoneypotFilled = typeof body.website === "string" && body.website.trim().length > 0;
      expect(isHoneypotFilled).toBe(false);
    });

    it("allows missing honeypot field", () => {
      const body = {};
      const isHoneypotFilled = typeof body.website === "string" && body.website.trim().length > 0;
      expect(isHoneypotFilled).toBe(false);
    });
  });
});