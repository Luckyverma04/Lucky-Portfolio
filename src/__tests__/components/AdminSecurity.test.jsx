import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminDashboard from "../../pages/AdminDashboard";
import AdminLogin from "../../pages/AdminLogin";
import {
  resetApiClientState,
  markAdminAuthenticated,
  clearAdminCache,
  setCachedResponse,
  getCachedResponse,
} from "../../lib/apiClient";

vi.mock("../../lib/tracker", () => ({
  isOwnerIgnored: vi.fn(() => true),
  setOwnerIgnore: vi.fn(),
  getTrackerIds: vi.fn(() => ({ visitorToken: "vt", sessionId: "sid-1" })),
}));

function makeJson(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => (k.toLowerCase() === "content-type" ? "application/json" : null) },
    text: () => Promise.resolve(JSON.stringify(body)),
  };
}

const SAMPLE_ANALYTICS = {
  range: "30d",
  kpis: {
    totalVisits: 12,
    uniqueVisitors: 8,
    newVisitors: 6,
    returningVisitors: 2,
    avgDurationMs: 45000,
    medianDurationMs: 30000,
    avgPagesPerSession: 2.5,
    totalInteractions: 19,
    activeLast24h: 3,
  },
  dailySeries: [],
  hourlyActivity: [],
  weekdayActivity: [],
  topPages: [],
  topProjects: [],
  topSections: [],
  breakdowns: { devices: [], browsers: [], os: [], countries: [], referrers: [], visitorTypes: [] },
  filterOptions: { devices: [], countries: [], referrers: [], pages: [] },
  sessions: [],
};

const SAMPLE_CONTACTS = {
  contacts: [
    {
      id: "c1",
      name: "Confidential Sender",
      email: "private@example.com",
      inquiryType: "A role",
      message: "Confidential offer details",
      sourcePath: "/contact",
      status: "new",
      isOwnerTest: false,
      createdAt: "2026-12-21T00:00:00.000Z",
    },
  ],
  counts: { total: 1, new: 1, read: 0, replied: 0, archived: 0, ownerTests: 0 },
  unreadCount: 1,
};

function renderAdmin(initialPath = "/admin/dashboard") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("Admin cache privacy & session security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetApiClientState({ clearCache: true });
    sessionStorage.clear();
  });

  it("blocks unauthenticated offline dashboard access from displaying cached data", async () => {
    // Seed a cache entry from an authenticated session, then simulate unauthenticated user opening dashboard
    markAdminAuthenticated("admin-1");
    setCachedResponse("/api/admin/analytics?range=30d", SAMPLE_ANALYTICS, { scope: "private" });
    setCachedResponse("/api/admin/contacts?status=all&range=30d", SAMPLE_CONTACTS, { scope: "private" });
    clearAdminCache();

    global.fetch = vi.fn(() => Promise.reject(new TypeError("Offline")));
    renderAdmin("/admin/dashboard");

    await waitFor(() => {
      expect(screen.getByText(/footprint console/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/confidential sender/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/total visits/i)).not.toBeInTheDocument();
  });

  it("clears all private caches on logout and preserves public contact draft", async () => {
    sessionStorage.setItem("lv_contact_draft_v1", JSON.stringify({ name: "Visitor", email: "", message: "Draft" }));
    markAdminAuthenticated("admin-1");

    global.fetch = vi.fn((url) => {
      if (String(url).includes("/api/admin/analytics")) return Promise.resolve(makeJson(SAMPLE_ANALYTICS));
      if (String(url).includes("/api/admin/contacts")) return Promise.resolve(makeJson(SAMPLE_CONTACTS));
      if (String(url).includes("/api/admin/logout")) return Promise.resolve(makeJson({ ok: true }));
      return Promise.resolve(makeJson({ authenticated: false }));
    });

    renderAdmin("/admin/dashboard");
    await waitFor(() => {
      expect(screen.getByText("12")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /logout/i }));
    await waitFor(() => {
      expect(screen.getByText(/footprint console/i)).toBeInTheDocument();
    });

    expect(getCachedResponse("/api/admin/analytics?range=30d", 60_000, { scope: "private" })).toBeNull();
    expect(sessionStorage.getItem("lv_contact_draft_v1")).toContain("Draft");
  });

  it("clears local admin state and shows honest notice when logout fails offline", async () => {
    markAdminAuthenticated("admin-1");
    global.fetch = vi.fn((url) => {
      if (String(url).includes("/api/admin/analytics")) return Promise.resolve(makeJson(SAMPLE_ANALYTICS));
      if (String(url).includes("/api/admin/contacts")) return Promise.resolve(makeJson(SAMPLE_CONTACTS));
      if (String(url).includes("/api/admin/logout")) return Promise.reject(new TypeError("Offline"));
      return Promise.resolve(makeJson({ authenticated: false }));
    });

    renderAdmin("/admin/dashboard");
    await waitFor(() => {
      expect(screen.getByText("12")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /logout/i }));
    await waitFor(() => {
      expect(screen.getByText(/server-side logout could not be confirmed/i)).toBeInTheDocument();
    });
    expect(getCachedResponse("/api/admin/analytics?range=30d", 60_000, { scope: "private" })).toBeNull();
  });

  it("redirects to login and clears private cache on expired auth (401)", async () => {
    markAdminAuthenticated("admin-1");
    setCachedResponse("/api/admin/analytics?range=30d", SAMPLE_ANALYTICS, { scope: "private" });

    global.fetch = vi.fn(() => Promise.resolve(makeJson({ error: "Session expired" }, 401)));
    renderAdmin("/admin/dashboard");

    await waitFor(() => {
      expect(screen.getByText(/footprint console/i)).toBeInTheDocument();
    });
    expect(getCachedResponse("/api/admin/analytics?range=30d", 60_000, { scope: "private" })).toBeNull();
  });

  it("isolates cache when switching admin accounts", () => {
    markAdminAuthenticated("admin-A");
    setCachedResponse("/api/admin/analytics?range=30d", { kpis: { totalVisits: 99 } }, { scope: "private" });

    markAdminAuthenticated("admin-B");
    expect(getCachedResponse("/api/admin/analytics?range=30d", 60_000, { scope: "private" })).toBeNull();
  });

  it("completes concurrent analytics and contacts requests independently on fresh mount", async () => {
    // Fresh page refresh: cookie exists, but memory-only adminAuthenticated starts false
    let resolveContacts;
    global.fetch = vi.fn((url) => {
      if (String(url).includes("/api/admin/analytics")) {
        return Promise.resolve(makeJson(SAMPLE_ANALYTICS));
      }
      if (String(url).includes("/api/admin/contacts")) {
        return new Promise((resolve) => {
          resolveContacts = () => resolve(makeJson(SAMPLE_CONTACTS));
        });
      }
      return Promise.resolve(makeJson({ ok: true }));
    });

    renderAdmin("/admin/dashboard");

    // Analytics finishes first and calls markAdminAuthenticated()
    await waitFor(() => {
      expect(screen.getByText("12")).toBeInTheDocument();
    });

    // Contacts finishes second; must NOT be dropped or stuck loading
    resolveContacts();
    await waitFor(() => {
      expect(screen.getByText(/1 new/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole("status", { name: /loading/i })).not.toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
  });

  it("ignores stale 401/403 from an earlier session after a new login", async () => {
    let rejectOldAnalytics;
    global.fetch = vi.fn((url) => {
      if (String(url).includes("/api/admin/analytics")) {
        return new Promise((resolve) => {
          rejectOldAnalytics = () => resolve(makeJson({ error: "Old session expired" }, 401));
        });
      }
      if (String(url).includes("/api/admin/contacts")) {
        return Promise.resolve(makeJson(SAMPLE_CONTACTS));
      }
      return Promise.resolve(makeJson({ ok: true }));
    });

    renderAdmin("/admin/dashboard");

    // Wait until the initial analytics request has been dispatched under old epoch
    await waitFor(() => {
      expect(rejectOldAnalytics).toBeTypeOf("function");
    });

    // Simulate explicit new login (bumps epoch & sets fresh session cache)
    markAdminAuthenticated("new-session-id", { isNewLogin: true });
    setCachedResponse("/api/admin/analytics?range=30d", { kpis: { totalVisits: 77 } }, { scope: "private" });

    // Now the old pending request resolves with 401
    rejectOldAnalytics();

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled();
    });
    // Allow microtasks from stale 401 handling to flush
    await new Promise((r) => setTimeout(r, 30));

    // Must stay on dashboard and keep the new session's authentication & cache intact
    expect(screen.queryByText(/footprint console/i)).not.toBeInTheDocument();
    expect(getCachedResponse("/api/admin/analytics?range=30d", 60_000, { scope: "private" })).toEqual({
      kpis: { totalVisits: 77 },
    });
  });
});
