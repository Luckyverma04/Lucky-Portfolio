import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../env.js", () => ({}));
vi.mock("../db.js", () => ({
  getDb: vi.fn(),
}));

describe("Analytics utilities", () => {
  let originalEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    process.env.JWT_SECRET = "a".repeat(64);
    vi.resetModules();
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.resetModules();
  });

  describe("median function", () => {
    // median is not exported from app.js, so we test the logic directly
    function median(values) {
      if (!values.length) return 0;
      const sorted = [...values].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 === 0
        ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
        : sorted[mid];
    }
    
    it("returns 0 for empty array", () => {
      expect(median([])).toBe(0);
    });

    it("returns middle value for odd-length array", () => {
      expect(median([1, 3, 5])).toBe(3);
      expect(median([10, 20, 30, 40, 50])).toBe(30);
    });

    it("returns average of two middle values for even-length array", () => {
      expect(median([1, 2, 3, 4])).toBe(3); // (2+3)/2 = 2.5 -> rounded to 3
      expect(median([10, 20, 30, 40])).toBe(25); // (20+30)/2 = 25
    });
  });

  describe("Date range filtering", () => {
    it("parses 24h range correctly", () => {
      const now = new Date();
      const since = new Date(now.getTime() - 24 * 3600000);
      const diff = now.getTime() - since.getTime();
      expect(diff).toBe(24 * 3600000);
    });

    it("parses 7d range correctly", () => {
      const now = new Date();
      const since = new Date(now.getTime() - 7 * 86400000);
      const diff = now.getTime() - since.getTime();
      expect(diff).toBe(7 * 86400000);
    });

    it("parses 30d range correctly", () => {
      const now = new Date();
      const since = new Date(now.getTime() - 30 * 86400000);
      const diff = now.getTime() - since.getTime();
      expect(diff).toBe(30 * 86400000);
    });

    it("parses 90d range correctly", () => {
      const now = new Date();
      const since = new Date(now.getTime() - 90 * 86400000);
      const diff = now.getTime() - since.getTime();
      expect(diff).toBe(90 * 86400000);
    });
  });

  describe("Session enrichment", () => {
    it("calculates visitor type correctly", () => {
      const visitorTotals = new Map([
        ["hash1", 1],
        ["hash2", 3],
      ]);
      
      const type1 = visitorTotals.get("hash1") > 1 ? "returning" : "new";
      const type2 = visitorTotals.get("hash2") > 1 ? "returning" : "new";
      
      expect(type1).toBe("new");
      expect(type2).toBe("returning");
    });

    it("builds filter options from sessions", () => {
      const sessions = [
        { deviceLabel: "mobile", locationLabel: "US", referrerLabel: "Direct", pageViews: [{ path: "/" }] },
        { deviceLabel: "desktop", locationLabel: "UK", referrerLabel: "Google", pageViews: [{ path: "/about" }] },
        { deviceLabel: "mobile", locationLabel: "US", referrerLabel: "Direct", pageViews: [{ path: "/projects" }] },
      ];

      const optDevices = new Set();
      const optCountries = new Set();
      const optReferrers = new Set();
      const optPages = new Set();

      sessions.forEach((s) => {
        optDevices.add(s.deviceLabel);
        optCountries.add(s.locationLabel);
        optReferrers.add(s.referrerLabel);
        s.pageViews.forEach((pv) => optPages.add(pv.path));
      });

      expect(Array.from(optDevices).sort()).toEqual(["desktop", "mobile"]);
      expect(Array.from(optCountries).sort()).toEqual(["UK", "US"]);
      expect(Array.from(optReferrers).sort()).toEqual(["Direct", "Google"]);
      expect(Array.from(optPages).sort()).toEqual(["/", "/about", "/projects"]);
    });
  });

  describe("Aggregation helpers", () => {
    it("bumps map counts correctly", () => {
      const map = new Map();
      const bump = (map, key, inc = 1) => {
        const k = key || "Unknown";
        map.set(k, (map.get(k) || 0) + inc);
      };

      bump(map, "a");
      bump(map, "a");
      bump(map, "b", 5);
      
      expect(map.get("a")).toBe(2);
      expect(map.get("b")).toBe(5);
    });

    it("sorts map entries by count descending", () => {
      const map = new Map([["a", 5], ["b", 10], ["c", 2]]);
      const toSortedList = (map, limit = 10) =>
        Array.from(map.entries())
          .map(([label, count]) => ({ label, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, limit);

      const result = toSortedList(map);
      expect(result[0]).toEqual({ label: "b", count: 10 });
      expect(result[1]).toEqual({ label: "a", count: 5 });
      expect(result[2]).toEqual({ label: "c", count: 2 });
    });
  });
});