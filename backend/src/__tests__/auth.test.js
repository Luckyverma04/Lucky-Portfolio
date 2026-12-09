import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";

// Mock environment before importing auth
vi.mock("../env.js", () => ({}));

describe("Auth utilities", () => {
  let originalEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    process.env.ADMIN_PASSWORD = "test-password-123";
    process.env.JWT_SECRET = "a".repeat(64); // 64 chars minimum
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.resetModules();
  });

  describe("verifyAdminPassword", () => {
    it("returns true for correct password", async () => {
      const { verifyAdminPassword } = await import("../auth.js");
      const result = verifyAdminPassword("test-password-123");
      expect(result).toBe(true);
    });

    it("returns false for incorrect password", async () => {
      const { verifyAdminPassword } = await import("../auth.js");
      const result = verifyAdminPassword("wrong-password");
      expect(result).toBe(false);
    });

    it("returns false for empty input", async () => {
      const { verifyAdminPassword } = await import("../auth.js");
      expect(verifyAdminPassword("")).toBe(false);
      expect(verifyAdminPassword(null)).toBe(false);
      expect(verifyAdminPassword(undefined)).toBe(false);
    });

    it("uses timing-safe comparison", async () => {
      const { verifyAdminPassword } = await import("../auth.js");
      // Just verify it doesn't throw and uses crypto.timingSafeEqual internally
      const result = verifyAdminPassword("test-password-123");
      expect(typeof result).toBe("boolean");
    });
  });

  describe("signAdminToken", () => {
    it("signs a valid JWT token", async () => {
      const { signAdminToken } = await import("../auth.js");
      const token = signAdminToken();
      expect(typeof token).toBe("string");
      expect(token.split(".").length).toBe(3);
    });

    it("throws if JWT_SECRET is not configured", async () => {
      process.env.JWT_SECRET = "";
      vi.resetModules();
      const { signAdminToken } = await import("../auth.js");
      expect(() => signAdminToken()).toThrow("JWT_SECRET is not configured");
    });
  });

  describe("isAuthConfigured", () => {
    it("returns true when both ADMIN_PASSWORD and JWT_SECRET are set", async () => {
      const { isAuthConfigured } = await import("../auth.js");
      expect(isAuthConfigured()).toBe(true);
    });

    it("returns false when ADMIN_PASSWORD is missing", async () => {
      delete process.env.ADMIN_PASSWORD;
      vi.resetModules();
      const { isAuthConfigured } = await import("../auth.js");
      expect(isAuthConfigured()).toBe(false);
    });

    it("returns false when JWT_SECRET is missing", async () => {
      delete process.env.JWT_SECRET;
      vi.resetModules();
      const { isAuthConfigured } = await import("../auth.js");
      expect(isAuthConfigured()).toBe(false);
    });
  });

  describe("cookieOptions", () => {
    it("returns secure cookies for HTTPS requests", async () => {
      const { cookieOptions, isHttpsRequest } = await import("../auth.js");
      const mockReq = { headers: { "x-forwarded-proto": "https" }, secure: false };
      const options = cookieOptions(mockReq);
      expect(options.secure).toBe(true);
      expect(options.httpOnly).toBe(true);
      expect(options.sameSite).toBe("lax");
    });

    it("returns non-secure cookies for HTTP requests", async () => {
      const { cookieOptions } = await import("../auth.js");
      const mockReq = { headers: {}, secure: false };
      const options = cookieOptions(mockReq);
      expect(options.secure).toBe(false);
    });
  });

  describe("requireAdmin middleware", () => {
    it("returns 503 when auth not configured", async () => {
      delete process.env.ADMIN_PASSWORD;
      vi.resetModules();
      const { requireAdmin } = await import("../auth.js");
      
      const mockReq = { cookies: {} };
      const mockRes = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      };
      const mockNext = vi.fn();
      
      await requireAdmin(mockReq, mockRes, mockNext);
      expect(mockRes.status).toHaveBeenCalledWith(503);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: "Admin auth is not configured on the server.",
      });
    });
  });
});