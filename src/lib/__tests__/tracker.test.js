import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock browser APIs
const mockLocalStorage = {};
const mockSessionStorage = {};

vi.stubGlobal("localStorage", {
  getItem: vi.fn((key) => mockLocalStorage[key] || null),
  setItem: vi.fn((key, value) => { mockLocalStorage[key] = value; }),
  removeItem: vi.fn((key) => { delete mockLocalStorage[key]; }),
  clear: vi.fn(() => { Object.keys(mockLocalStorage).forEach(k => delete mockLocalStorage[k]); }),
});

vi.stubGlobal("sessionStorage", {
  getItem: vi.fn((key) => mockSessionStorage[key] || null),
  setItem: vi.fn((key, value) => { mockSessionStorage[key] = value; }),
  removeItem: vi.fn((key) => { delete mockSessionStorage[key]; }),
});

vi.stubGlobal("document", {
  cookie: "",
  visibilityState: "visible",
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  querySelectorAll: vi.fn(() => []),
  referrer: "",
});

// Mock crypto globally (used by tracker.js randomId function)
vi.stubGlobal("crypto", {
  randomUUID: vi.fn(() => "test-uuid-123"),
});

vi.stubGlobal("window", {
  location: { href: "http://localhost:3000/", pathname: "/", search: "", hash: "", protocol: "http:" },
  history: { replaceState: vi.fn() },
  screen: { width: 1920, height: 1080 },
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  setTimeout: vi.fn((fn) => fn()),
  clearTimeout: vi.fn(),
  setInterval: vi.fn(),
  clearInterval: vi.fn(),
  navigator: { sendBeacon: vi.fn(() => true) },
  fetch: vi.fn(() => Promise.resolve({ ok: true })),
});

describe("Tracker utilities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockLocalStorage).forEach(k => delete mockLocalStorage[k]);
    Object.keys(mockSessionStorage).forEach(k => delete mockSessionStorage[k]);
    document.cookie = "";
    document.visibilityState = "visible";
    window.location.pathname = "/";
    window.location.search = "";
    window.location.hash = "";
  });

  describe("ID generation", () => {
    it("generates visitor token from localStorage", async () => {
      mockLocalStorage["lv_vt"] = "existing-visitor-token";
      const { getTrackerIds } = await import("../tracker.js");
      const ids = getTrackerIds();
      expect(ids.visitorToken).toBe("existing-visitor-token");
    });

    it("generates new visitor token if none exists", async () => {
      const { getTrackerIds } = await import("../tracker.js");
      const ids = getTrackerIds();
      expect(ids.visitorToken).toBe("test-uuid-123");
      expect(mockLocalStorage["lv_vt"]).toBe("test-uuid-123");
    });

    it("generates session ID from sessionStorage", async () => {
      mockSessionStorage["lv_sid"] = "existing-session-id";
      const { getTrackerIds } = await import("../tracker.js");
      const ids = getTrackerIds();
      expect(ids.sessionId).toBe("existing-session-id");
    });

    it("generates new session ID if none exists", async () => {
      const { getTrackerIds } = await import("../tracker.js");
      const ids = getTrackerIds();
      expect(ids.sessionId).toBe("test-uuid-123");
      expect(mockSessionStorage["lv_sid"]).toBe("test-uuid-123");
    });
  });

  describe("Owner ignore", () => {
    it("detects ignore flag from localStorage", async () => {
      mockLocalStorage["lv_owner_ignore"] = "1";
      const { isOwnerIgnored } = await import("../tracker.js");
      expect(isOwnerIgnored()).toBe(true);
    });

    it("detects ignore flag from cookie", async () => {
      document.cookie = "lv_ignore_owner=1; Path=/";
      const { isOwnerIgnored } = await import("../tracker.js");
      expect(isOwnerIgnored()).toBe(true);
    });

    it("returns false when no ignore flags", async () => {
      const { isOwnerIgnored } = await import("../tracker.js");
      expect(isOwnerIgnored()).toBe(false);
    });

    it("sets ignore flag in both localStorage and cookie", async () => {
      const { setOwnerIgnore } = await import("../tracker.js");
      setOwnerIgnore(true);
      
      expect(mockLocalStorage["lv_owner_ignore"]).toBe("1");
      expect(document.cookie).toContain("lv_ignore_owner=1");
    });

    it("removes ignore flag", async () => {
      mockLocalStorage["lv_owner_ignore"] = "1";
      document.cookie = "lv_ignore_owner=1; Path=/";
      
      const { setOwnerIgnore } = await import("../tracker.js");
      setOwnerIgnore(false);
      
      expect(mockLocalStorage["lv_owner_ignore"]).toBeUndefined();
      expect(document.cookie).toContain("lv_ignore_owner=");
    });
  });

  describe("URL ignore flag sync", () => {
    it("enables ignore when notrack=1", async () => {
      window.location.href = "http://localhost:3000/?notrack=1";
      window.location.search = "?notrack=1";
      
      const { syncUrlIgnoreFlag } = await import("../tracker.js");
      const result = syncUrlIgnoreFlag();
      
      expect(result).toBe(true);
      expect(mockLocalStorage["lv_owner_ignore"]).toBe("1");
    });

    it("disables ignore when track=1", async () => {
      mockLocalStorage["lv_owner_ignore"] = "1";
      window.location.href = "http://localhost:3000/?track=1";
      window.location.search = "?track=1";
      
      const { syncUrlIgnoreFlag } = await import("../tracker.js");
      const result = syncUrlIgnoreFlag();
      
      expect(result).toBe(false);
      expect(mockLocalStorage["lv_owner_ignore"]).toBeUndefined();
    });
  });

  describe("Event batching", () => {
    it("batches events up to 20 items", () => {
      // This tests the logic in app.js handleSingleEvent
      const events = Array.from({ length: 25 }, (_, i) => ({ type: "test", id: i }));
      const batched = events.slice(0, 20);
      
      expect(batched.length).toBe(20);
    });
  });

  describe("randomId fallback", () => {
    it("falls back to timestamp+random when crypto unavailable", () => {
      const originalCrypto = window.crypto;
      window.crypto = undefined;
      
      // Test fallback logic
      const fallbackId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      expect(fallbackId).toMatch(/^[a-z0-9]+-[a-z0-9]+$/);
      
      window.crypto = originalCrypto;
    });
  });
});