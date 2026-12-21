import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import usePageTitle from "../components/usePageTitle";
import { isOwnerIgnored, setOwnerIgnore } from "../lib/tracker";
import { apiClient } from "../lib/apiClient";

const RANGES = [
  ["24h", "24H"],
  ["7d", "7D"],
  ["30d", "30D"],
  ["90d", "90D"],
  ["all", "All"],
];

const CONTACT_FILTERS = [
  ["all", "All"],
  ["new", "New"],
  ["read", "Read"],
  ["replied", "Replied"],
  ["archived", "Archived"],
];

const STATUS_BADGE = {
  new: "border-brand/40 bg-brand/15 text-brand-soft",
  read: "border-white/15 bg-white/5 text-ink/80",
  replied: "border-violet/40 bg-violet/15 text-violet-soft",
  archived: "border-white/10 bg-bg text-muted",
};

function formatDuration(ms) {
  const sec = Math.max(0, Math.round((ms || 0) / 1000));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m < 60) return s ? `${m}m ${s}s` : `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function DailyTrafficChart({ series }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  if (!series?.length) {
    return (
      <div className="card flex h-64 items-center justify-center p-6 text-sm text-muted">
        Daily visit trend will appear once visitors arrive.
      </div>
    );
  }
  const max = Math.max(1, ...series.map((d) => d.visits));
  const active = hoverIdx !== null ? series[hoverIdx] : series[series.length - 1];

  return (
    <div className="card p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="eyebrow">Daily traffic</p>
          <p className="mt-1 text-base font-semibold text-ink">Visits vs. unique visitors</p>
        </div>
        <div className="text-right font-mono text-[11px] text-muted">
          <div className="text-ink/90">{active?.date}</div>
          <div>
            <span className="text-brand">{active?.visits} visits</span> ·{" "}
            <span className="text-violet-soft">{active?.uniqueVisitors} unique</span>
          </div>
        </div>
      </div>

      <div className="mt-6 flex h-44 items-end gap-1.5 overflow-x-auto pb-1">
        {series.map((d, idx) => {
          const vh = Math.max(6, Math.round((d.visits / max) * 100));
          const uh = Math.max(4, Math.round((d.uniqueVisitors / max) * 100));
          return (
            <div
              key={d.date}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="group flex min-w-[24px] flex-1 cursor-pointer flex-col items-center gap-1.5"
            >
              <div className="flex h-36 w-full items-end justify-center gap-1">
                <div className="w-2.5 rounded-t bg-brand/85 transition-opacity group-hover:bg-brand" style={{ height: `${vh}%` }} />
                <div className="w-2.5 rounded-t bg-violet/80 transition-opacity group-hover:bg-violet-soft" style={{ height: `${uh}%` }} />
              </div>
              <span className="font-mono text-[10px] text-muted">{d.date.slice(5)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DwellTrendPlot({ series }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  if (!series?.length) {
    return (
      <div className="card flex h-64 items-center justify-center p-6 text-sm text-muted">
        Dwell trend plot will appear once session durations are recorded.
      </div>
    );
  }

  const w = 520;
  const h = 160;
  const padX = 24;
  const padY = 18;
  const maxSec = Math.max(10, ...series.map((d) => d.avgDurationSec || 0));

  const pts = series.map((d, idx) => {
    const x = series.length === 1 ? w / 2 : padX + (idx / (series.length - 1)) * (w - padX * 2);
    const y = h - padY - ((d.avgDurationSec || 0) / maxSec) * (h - padY * 2);
    return { x, y, ...d };
  });

  const polyline = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const area = `${pts[0].x},${h - padY} ${polyline} ${pts[pts.length - 1].x},${h - padY}`;
  const active = hoverIdx !== null ? pts[hoverIdx] : pts[pts.length - 1];

  return (
    <div className="card p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="eyebrow">Engagement trend</p>
          <p className="mt-1 text-base font-semibold text-ink">Average time spent per day</p>
        </div>
        <div className="text-right font-mono text-[11px] text-muted">
          <div className="text-ink/90">{active?.date}</div>
          <div className="text-brand-soft">{formatDuration((active?.avgDurationSec || 0) * 1000)} avg dwell</div>
        </div>
      </div>

      <div className="mt-4">
        <svg viewBox={`0 0 ${w} ${h}`} className="h-44 w-full overflow-visible" role="img" aria-label="Average dwell time trend">
          <defs>
            <linearGradient id="dwellFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(94 234 212)" stopOpacity="0.32" />
              <stop offset="100%" stopColor="rgb(94 234 212)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((f) => {
            const y = h - padY - f * (h - padY * 2);
            return (
              <g key={f}>
                <line x1={padX} y1={y} x2={w - padX} y2={y} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 4" />
                <text x={0} y={y + 3} fill="#64748b" fontSize="9" fontFamily="monospace">
                  {Math.round(maxSec * f)}s
                </text>
              </g>
            );
          })}

          {pts.length > 1 && <polygon points={area} fill="url(#dwellFill)" />}
          {pts.length > 1 && (
            <polyline fill="none" stroke="rgb(94 234 212)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={polyline} />
          )}

          {pts.map((p, idx) => (
            <g key={p.date} onMouseEnter={() => setHoverIdx(idx)} onMouseLeave={() => setHoverIdx(null)} className="cursor-pointer">
              <circle cx={p.x} cy={p.y} r={hoverIdx === idx ? 5.5 : 3.5} fill={hoverIdx === idx ? "#f8fafc" : "#5eead4"} />
              <circle cx={p.x} cy={p.y} r="14" fill="transparent" />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

function ActivityPlot({ title, eyebrow, data, labelKey, valueKey = "visits", colorClass = "bg-brand/80" }) {
  const max = Math.max(1, ...(data || []).map((d) => d[valueKey] || 0));
  return (
    <div className="card p-5">
      <p className="eyebrow !text-muted">{eyebrow}</p>
      <p className="mt-1 text-sm font-semibold text-ink">{title}</p>
      <div className="mt-5 flex h-28 items-end gap-1">
        {(data || []).map((d) => {
          const val = d[valueKey] || 0;
          const pct = val === 0 ? 3 : Math.max(10, Math.round((val / max) * 100));
          return (
            <div key={d[labelKey]} className="group flex flex-1 flex-col items-center gap-1" title={`${d[labelKey]}: ${val}`}>
              <div className="flex h-20 w-full items-end">
                <div
                  className={`w-full rounded-t ${val === 0 ? "bg-white/5" : colorClass} transition-opacity group-hover:opacity-100`}
                  style={{ height: `${pct}%` }}
                />
              </div>
              <span className="font-mono text-[9px] text-muted">{String(d[labelKey]).replace(":00", "")}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ComparisonBarsCard({ title, eyebrow, items, mode }) {
  const maxVal = Math.max(
    1,
    ...(items || []).map((item) => (mode === "projects" ? item.totalEngagement || 0 : item.views || 0))
  );

  return (
    <div className="card p-5 md:p-6">
      <p className="eyebrow !text-muted">{eyebrow}</p>
      <p className="mt-1 text-base font-semibold text-ink">{title}</p>
      {!items?.length ? (
        <p className="mt-4 text-sm text-muted">No recorded data in this window.</p>
      ) : (
        <ul className="mt-4 space-y-3.5">
          {items.slice(0, 8).map((item) => {
            const val = mode === "projects" ? item.totalEngagement : item.views;
            const label = mode === "projects" ? item.slug : item.path;
            const pct = Math.max(6, Math.round((val / maxVal) * 100));
            return (
              <li key={label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-mono text-ink/90">{label}</span>
                  <span className="shrink-0 font-mono text-muted">
                    {mode === "projects"
                      ? `${item.views}v · ${item.clicks}c`
                      : `${item.views} views · ${formatDuration(item.avgDurationMs)}`}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                  <div
                    className={`h-full rounded-full ${
                      mode === "projects"
                        ? "bg-gradient-to-r from-violet to-brand"
                        : "bg-gradient-to-r from-brand to-violet"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function BreakdownCard({ title, items }) {
  const max = Math.max(1, ...(items || []).map((i) => i.count));
  const total = (items || []).reduce((acc, i) => acc + i.count, 0);
  return (
    <div className="card p-5">
      <p className="eyebrow !text-muted">{title}</p>
      {!items?.length ? (
        <p className="mt-4 text-sm text-muted">No data yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.slice(0, 6).map((item) => {
            const share = total ? Math.round((item.count / total) * 100) : 0;
            return (
              <li key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate pr-2 text-ink/90">{item.label}</span>
                  <span className="shrink-0 font-mono text-muted">
                    {item.count} ({share}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand to-violet"
                    style={{ width: `${Math.max(5, Math.round((item.count / max) * 100))}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const selectCls =
  "rounded-xl border border-line bg-bg/85 px-3 py-2 text-xs text-ink outline-none transition-colors focus:border-brand/70";

export default function AdminDashboard() {
  usePageTitle("Footprint Dashboard");
  const navigate = useNavigate();

  const [tab, setTab] = useState("footprints");
  const [range, setRange] = useState("30d");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [device, setDevice] = useState("all");
  const [visitorType, setVisitorType] = useState("all");
  const [country, setCountry] = useState("all");
  const [referrer, setReferrer] = useState("all");
  const [page, setPage] = useState("all");
  const [search, setSearch] = useState("");

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(null);

  // Contact inbox state
  const [contactStatusFilter, setContactStatusFilter] = useState("all");
  const [contactSearch, setContactSearch] = useState("");
  const [includeOwnerTests, setIncludeOwnerTests] = useState(false);
  const [ignoredBrowser, setIgnoredBrowser] = useState(() => isOwnerIgnored());
  const [contactData, setContactData] = useState({
    contacts: [],
    counts: { total: 0, new: 0, read: 0, replied: 0, archived: 0, ownerTests: 0 },
    unreadCount: 0,
  });
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactsError, setContactsError] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const isMountedRef = useRef(true);
  const loggedOutRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const clearPrivateState = useCallback(() => {
    apiClient.clearAdminCache();
    setData(null);
    setContactData({
      contacts: [],
      counts: { total: 0, new: 0, read: 0, replied: 0, archived: 0, ownerTests: 0 },
      unreadCount: 0,
    });
    setExpanded(null);
  }, []);

  const hasFilters =
    Boolean(startDate || endDate || search) ||
    device !== "all" ||
    visitorType !== "all" ||
    country !== "all" ||
    referrer !== "all" ||
    page !== "all";

  const clearFilters = () => {
    setStartDate("");
    setEndDate("");
    setDevice("all");
    setVisitorType("all");
    setCountry("all");
    setReferrer("all");
    setPage("all");
    setSearch("");
    setRange("30d");
  };

  const queryStr = useMemo(() => {
    const params = new URLSearchParams();
    params.set("range", range);
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    if (device !== "all") params.set("device", device);
    if (visitorType !== "all") params.set("visitorType", visitorType);
    if (country !== "all") params.set("country", country);
    if (referrer !== "all") params.set("referrer", referrer);
    if (page !== "all") params.set("page", page);
    if (search.trim()) params.set("q", search.trim());
    return params.toString();
  }, [range, startDate, endDate, device, visitorType, country, referrer, page, search]);

  const loadAnalytics = useCallback(async () => {
    if (loggedOutRef.current) return;
    const reqEpoch = apiClient.getAuthEpoch();
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.get(`/api/admin/analytics?${queryStr}`, {
        credentials: "include",
        cacheScope: "private",
        useCacheOnFailure: apiClient.isAdminAuthenticated(),
      });
      if (!isMountedRef.current || loggedOutRef.current) return;
      if (res.staleSession) return;
      if (res.status === 401 || res.status === 403) {
        clearPrivateState();
        navigate("/admin/login", { replace: true });
        return;
      }
      if (reqEpoch !== apiClient.getAuthEpoch()) return;
      if (!res.ok) {
        if (!apiClient.isAdminAuthenticated() && res.isUnavailable) {
          clearPrivateState();
          navigate("/admin/login", {
            replace: true,
            state: { notice: "Unable to verify admin session while the backend is offline." },
          });
          return;
        }
        setError(res.error || "Unable to load analytics.");
        setLoading(false);
        return;
      }
      if (!res.fromCache) apiClient.markAdminAuthenticated();
      if (res.fromCache) {
        setError("Backend unavailable — showing cached analytics snapshot from this authenticated session.");
      }
      setData(res.data);
    } catch {
      if (isMountedRef.current && !loggedOutRef.current && reqEpoch === apiClient.getAuthEpoch()) {
        setError("Failed to connect to analytics API.");
      }
    } finally {
      if (isMountedRef.current && !loggedOutRef.current) {
        setLoading(false);
      }
    }
  }, [clearPrivateState, navigate, queryStr]);

  const loadContacts = useCallback(async () => {
    if (loggedOutRef.current) return;
    const reqEpoch = apiClient.getAuthEpoch();
    setContactsLoading(true);
    setContactsError("");
    try {
      const params = new URLSearchParams();
      params.set("status", contactStatusFilter);
      params.set("range", range);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (contactSearch.trim()) params.set("q", contactSearch.trim());
      if (includeOwnerTests) params.set("includeOwnerTests", "true");

      const res = await apiClient.get(`/api/admin/contacts?${params.toString()}`, {
        credentials: "include",
        cacheScope: "private",
        useCacheOnFailure: apiClient.isAdminAuthenticated(),
      });
      if (!isMountedRef.current || loggedOutRef.current) return;
      if (res.staleSession) return;
      if (res.status === 401 || res.status === 403) {
        clearPrivateState();
        navigate("/admin/login", { replace: true });
        return;
      }
      if (reqEpoch !== apiClient.getAuthEpoch()) return;
      if (!res.ok) {
        if (!apiClient.isAdminAuthenticated() && res.isUnavailable) {
          clearPrivateState();
          navigate("/admin/login", {
            replace: true,
            state: { notice: "Unable to verify admin session while the backend is offline." },
          });
          return;
        }
        setContactsError(res.error || "Unable to load contact inquiries.");
        setContactsLoading(false);
        return;
      }
      if (!res.fromCache) apiClient.markAdminAuthenticated();
      if (res.fromCache) {
        setContactsError("Backend unavailable — showing cached inquiries snapshot from this authenticated session.");
      }
      setContactData(res.data);
    } catch {
      if (isMountedRef.current && !loggedOutRef.current && reqEpoch === apiClient.getAuthEpoch()) {
        setContactsError("Failed to connect to contacts API.");
      }
    } finally {
      if (isMountedRef.current && !loggedOutRef.current) {
        setContactsLoading(false);
      }
    }
  }, [clearPrivateState, navigate, contactStatusFilter, contactSearch, includeOwnerTests, range, startDate, endDate]);

  const toggleIgnoreBrowser = async () => {
    const next = !ignoredBrowser;
    setOwnerIgnore(next);
    setIgnoredBrowser(next);
    await apiClient
      .post("/api/admin/ignore-browser", { enabled: next }, { credentials: "include", retries: 0 })
      .catch(() => {});
  };

  useEffect(() => {
    const t = window.setTimeout(loadAnalytics, 140);
    return () => clearTimeout(t);
  }, [loadAnalytics]);

  useEffect(() => {
    const t = window.setTimeout(loadContacts, 140);
    return () => clearTimeout(t);
  }, [loadContacts]);

  const logout = async () => {
    loggedOutRef.current = true;
    clearPrivateState();
    const res = await apiClient
      .post("/api/admin/logout", undefined, { credentials: "include", retries: 0 })
      .catch(() => ({ ok: false }));
    navigate("/admin/login", {
      replace: true,
      state: res?.ok
        ? undefined
        : {
            notice:
              "Local admin data was cleared, but server-side logout could not be confirmed because the backend was unreachable.",
          },
    });
  };

  const deleteSession = async (sessionId) => {
    const res = await apiClient.delete(`/api/admin/session/${encodeURIComponent(sessionId)}`, {
      credentials: "include",
    });
    if (res.ok) {
      if (expanded === sessionId) setExpanded(null);
      loadAnalytics();
    }
  };

  const updateContactStatus = async (id, status) => {
    const res = await apiClient.patch(
      `/api/admin/contacts/${encodeURIComponent(id)}`,
      { status },
      { credentials: "include" }
    );
    if (res.ok) loadContacts();
  };

  const deleteContact = async (id) => {
    const res = await apiClient.delete(`/api/admin/contacts/${encodeURIComponent(id)}`, {
      credentials: "include",
    });
    if (res.ok) loadContacts();
  };

  const copyEmail = async (id, email) => {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const opts = data?.filterOptions || { devices: [], countries: [], referrers: [], pages: [] };

  return (
    <div className="wrap py-10 md:py-14">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="flex items-center gap-3">
            <span className="eyebrow">Private telemetry</span>
            <Link to="/" className="font-mono text-xs text-muted hover:text-ink">
              View live portfolio →
            </Link>
          </div>
          <h1 className="h-display mt-2 text-3xl md:text-4xl">Footprints &amp; Inquiries</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleIgnoreBrowser}
            aria-pressed={ignoredBrowser}
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-xs transition-colors ${
              ignoredBrowser
                ? "border-brand/40 bg-brand/15 text-brand-soft"
                : "border-amber-400/35 bg-amber-400/10 text-amber-300"
            }`}
            title="Pause or resume footprint tracking for this browser"
          >
            <span
              className={`h-2 w-2 rounded-full ${ignoredBrowser ? "bg-brand" : "bg-amber-400"}`}
              aria-hidden="true"
            />
            {ignoredBrowser ? "Ignoring this browser" : "Tracking this browser"}
          </button>
          <div className="inline-flex rounded-full border border-line bg-surface p-1" role="group" aria-label="Time range">
            {RANGES.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setStartDate("");
                  setEndDate("");
                  setRange(id);
                }}
                className={`rounded-full px-3 py-1 font-mono text-xs transition-colors ${
                  range === id && !startDate && !endDate
                    ? "bg-brand font-semibold text-[#061412]"
                    : "text-muted hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              loadAnalytics();
              loadContacts();
            }}
            className="btn !px-4 !py-2 text-xs"
          >
            Refresh
          </button>
          <button type="button" onClick={logout} className="btn !px-4 !py-2 text-xs text-muted hover:text-ink">
            Logout
          </button>
        </div>
      </header>

      {/* Primary Section Tabs */}
      <nav className="mt-6 flex flex-wrap items-center justify-between gap-4" aria-label="Console views">
        <div className="inline-flex rounded-full border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setTab("footprints")}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              tab === "footprints" ? "bg-brand font-semibold text-[#061412]" : "text-muted hover:text-ink"
            }`}
          >
            Visitor Footprints
          </button>
          <button
            type="button"
            onClick={() => setTab("contacts")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              tab === "contacts" ? "bg-brand font-semibold text-[#061412]" : "text-muted hover:text-ink"
            }`}
          >
            <span>Contact Inquiries</span>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                tab === "contacts"
                  ? "bg-black/15 text-[#061412]"
                  : contactData.unreadCount > 0
                  ? "bg-brand/20 text-brand-soft"
                  : "bg-white/5 text-muted"
              }`}
            >
              {contactData.unreadCount > 0 ? `${contactData.unreadCount} new` : contactData.counts.total}
            </span>
          </button>
        </div>
      </nav>

      {tab === "contacts" ? (
        <section className="mt-6 space-y-6" aria-label="Contact inquiries">
          {/* Contact KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-5">
              <p className="eyebrow !text-muted">Total inquiries</p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-ink">{contactData.counts.total}</p>
              <p className="mt-1 font-mono text-xs text-muted">Matching date window</p>
            </div>
            <div className="card p-5">
              <p className="eyebrow !text-muted">Unread (New)</p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-brand-soft">{contactData.unreadCount}</p>
              <p className="mt-1 font-mono text-xs text-brand">Awaiting review</p>
            </div>
            <div className="card p-5">
              <p className="eyebrow !text-muted">Replied</p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-violet-soft">{contactData.counts.replied}</p>
              <p className="mt-1 font-mono text-xs text-muted">{contactData.counts.read} marked read</p>
            </div>
            <div className="card p-5">
              <p className="eyebrow !text-muted">Archived</p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-muted">{contactData.counts.archived}</p>
              <p className="mt-1 font-mono text-xs text-muted">Stored for reference</p>
            </div>
          </div>

          {/* Contact Filter Toolbar */}
          <div className="card flex flex-wrap items-center justify-between gap-4 p-4 md:p-5">
            <div className="flex flex-wrap items-center gap-2">
              {CONTACT_FILTERS.map(([id, label]) => {
                const count = id === "all" ? contactData.counts.total : contactData.counts[id] || 0;
                const active = contactStatusFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setContactStatusFilter(id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "border-brand/50 bg-brand/15 text-brand-soft"
                        : "border-line bg-bg/60 text-muted hover:text-ink"
                    }`}
                  >
                    <span>{label}</span>
                    <span className="font-mono text-[11px] opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIncludeOwnerTests((v) => !v)}
                aria-pressed={includeOwnerTests}
                className={`rounded-full border px-3 py-1.5 font-mono text-[11px] transition-colors ${
                  includeOwnerTests
                    ? "border-violet/45 bg-violet/15 text-violet-soft"
                    : "border-line bg-bg/60 text-muted hover:text-ink"
                }`}
              >
                {includeOwnerTests ? "Showing owner tests" : `Hide owner tests (${contactData.counts.ownerTests || 0})`}
              </button>
              <input
                type="search"
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
                placeholder="Search name, email, topic, message…"
                className={`${selectCls} w-full sm:w-64`}
              />
            </div>
          </div>

          {contactsError && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
              {contactsError}
            </div>
          )}

          {contactsLoading && !contactData.contacts.length ? (
            <div className="space-y-3">
              {[0, 1].map((k) => (
                <div key={k} className="card h-32 animate-pulse" />
              ))}
            </div>
          ) : !contactData.contacts.length ? (
            <div className="card p-10 text-center text-sm text-muted">
              No contact inquiries match the current filter.
            </div>
          ) : (
            <div className="space-y-4">
              {contactData.contacts.map((m) => (
                <article key={m.id} className="card p-5 md:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider ${
                            STATUS_BADGE[m.status] || STATUS_BADGE.new
                          }`}
                        >
                          {m.status}
                        </span>
                        {m.isOwnerTest && (
                          <span className="rounded-full border border-violet/40 bg-violet/15 px-2.5 py-0.5 font-mono text-[10.5px] text-violet-soft">
                            Owner test
                          </span>
                        )}
                        {m.inquiryType && (
                          <span className="chip">{m.inquiryType}</span>
                        )}
                        <span className="font-mono text-xs text-muted">{formatDateTime(m.createdAt)}</span>
                      </div>

                      <h3 className="mt-3 text-lg font-bold tracking-tight text-ink">{m.name}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <a href={`mailto:${m.email}`} className="font-mono text-brand-soft hover:underline">
                          {m.email}
                        </a>
                        <button
                          type="button"
                          onClick={() => copyEmail(m.id, m.email)}
                          className="rounded border border-line bg-bg/70 px-2 py-0.5 font-mono text-[10.5px] text-muted hover:text-ink"
                        >
                          {copiedId === m.id ? "Copied ✓" : "Copy"}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {["new", "read", "replied", "archived"].map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={m.status === st}
                          onClick={() => updateContactStatus(m.id, st)}
                          className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] capitalize transition-colors ${
                            m.status === st
                              ? "border-brand/40 bg-brand/15 text-brand-soft"
                              : "border-line bg-bg/60 text-muted hover:border-white/20 hover:text-ink"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => deleteContact(m.id)}
                        className="rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1 font-mono text-[11px] text-red-300 hover:bg-red-500/20"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  <p className="mt-4 whitespace-pre-wrap rounded-xl border border-line/70 bg-bg/55 p-4 text-sm leading-relaxed text-ink/90">
                    {m.message}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-muted">
                    <span>Location: {[m.city, m.country].filter(Boolean).join(", ") || "Local / Unknown"}</span>
                    <span>Client: {[m.deviceType, m.os, m.browser].filter(Boolean).join(" · ") || "Unknown"}</span>
                    <span>Source: {m.sourcePath}</span>
                    {m.visitorHash && <span>Visitor: {m.visitorHash}</span>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Footprint Filter Toolbar */}
          <section className="card mt-6 p-4 md:p-5" aria-label="Analytics filters">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search hash, path, city…"
                className={selectCls}
              />
              <select value={device} onChange={(e) => setDevice(e.target.value)} className={selectCls} aria-label="Filter by device">
                <option value="all">All devices</option>
                {opts.devices.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <select value={visitorType} onChange={(e) => setVisitorType(e.target.value)} className={selectCls} aria-label="Filter by visitor type">
                <option value="all">New &amp; returning</option>
                <option value="new">New visitors</option>
                <option value="returning">Returning visitors</option>
              </select>
              <select value={country} onChange={(e) => setCountry(e.target.value)} className={selectCls} aria-label="Filter by location">
                <option value="all">All locations</option>
                {opts.countries.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select value={referrer} onChange={(e) => setReferrer(e.target.value)} className={selectCls} aria-label="Filter by source">
                <option value="all">All sources</option>
                {opts.referrers.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <select value={page} onChange={(e) => setPage(e.target.value)} className={selectCls} aria-label="Filter by page visited">
                <option value="all">All pages</option>
                {opts.pages.map((pg) => (
                  <option key={pg} value={pg}>{pg}</option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={`${selectCls} w-full`}
                  aria-label="Start date"
                />
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={`${selectCls} w-full`}
                  aria-label="End date"
                />
              </div>
            </div>
            {hasFilters && (
              <div className="mt-3 flex items-center justify-between border-t border-line/60 pt-3 text-xs">
                <span className="font-mono text-muted">
                  Showing {data?.kpis?.totalVisits ?? 0} matching sessions
                </span>
                <button type="button" onClick={clearFilters} className="font-mono text-brand hover:underline">
                  Reset all filters
                </button>
              </div>
            )}
          </section>

          {error && (
            <div className="mt-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
              {error}
            </div>
          )}

          {loading && !data ? (
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((k) => (
                <div key={k} className="card h-28 animate-pulse" />
              ))}
            </div>
          ) : data ? (
            <>
              {/* KPIs */}
              <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Summary metrics">
                <div className="card p-5">
                  <p className="eyebrow !text-muted">Total visits</p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-ink">{data.kpis.totalVisits}</p>
                  <p className="mt-1 font-mono text-xs text-brand">{data.kpis.activeLast24h} in last 24h</p>
                </div>
                <div className="card p-5">
                  <p className="eyebrow !text-muted">Unique visitors</p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-ink">{data.kpis.uniqueVisitors}</p>
                  <p className="mt-1 font-mono text-xs text-muted">
                    {data.kpis.newVisitors} new · {data.kpis.returningVisitors} returning
                  </p>
                </div>
                <div className="card p-5">
                  <p className="eyebrow !text-muted">Avg. time on site</p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-brand-soft">
                    {formatDuration(data.kpis.avgDurationMs)}
                  </p>
                  <p className="mt-1 font-mono text-xs text-muted">
                    Median {formatDuration(data.kpis.medianDurationMs)} · {data.kpis.avgPagesPerSession} pages/visit
                  </p>
                </div>
                <div className="card p-5">
                  <p className="eyebrow !text-muted">Interactions</p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-violet-soft">{data.kpis.totalInteractions}</p>
                  <p className="mt-1 font-mono text-xs text-muted">Clicks, links &amp; section dwells</p>
                </div>
              </section>

              {/* Time-Series Plots */}
              <section className="mt-6 grid gap-6 lg:grid-cols-2">
                <DailyTrafficChart series={data.dailySeries} />
                <DwellTrendPlot series={data.dailySeries} />
              </section>

              {/* Hourly & Day-of-Week Activity Plots */}
              <section className="mt-6 grid gap-6 lg:grid-cols-2">
                <ActivityPlot
                  eyebrow="Hourly distribution"
                  title="Visits by hour of day"
                  data={data.hourlyActivity}
                  labelKey="hour"
                  colorClass="bg-brand/85"
                />
                <ActivityPlot
                  eyebrow="Weekly rhythm"
                  title="Visits by day of week"
                  data={data.weekdayActivity}
                  labelKey="day"
                  colorClass="bg-violet/80"
                />
              </section>

              {/* Top Pages & Top Projects Comparison */}
              <section className="mt-6 grid gap-6 lg:grid-cols-2">
                <ComparisonBarsCard
                  eyebrow="Page performance"
                  title="Top pages (views & avg dwell)"
                  items={data.topPages}
                  mode="pages"
                />
                <ComparisonBarsCard
                  eyebrow="Portfolio interest"
                  title="Top projects (detail views & card clicks)"
                  items={data.topProjects}
                  mode="projects"
                />
              </section>

              {/* Audience Breakdowns */}
              <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                <BreakdownCard title="Visitor type" items={data.breakdowns.visitorTypes} />
                <BreakdownCard title="Devices" items={data.breakdowns.devices} />
                <BreakdownCard title="Browsers" items={data.breakdowns.browsers} />
                <BreakdownCard title="Operating systems" items={data.breakdowns.os} />
                <BreakdownCard title="Locations" items={data.breakdowns.countries} />
                <BreakdownCard title="Referrers / UTM" items={data.breakdowns.referrers} />
              </section>

              {/* Section Dwell Summary */}
              {data.topSections?.length > 0 && (
                <section className="card mt-6 p-5">
                  <p className="eyebrow !text-muted">Section dwell breakdown</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {data.topSections.map((sec) => (
                      <span key={sec.section} className="chip">
                        {sec.section}: {sec.hits} views · avg {formatDuration(sec.avgDurationMs)}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {/* Visitor Sessions & Page-by-Page Journeys */}
              <section className="card mt-8 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line p-5 md:p-6">
                  <div>
                    <p className="eyebrow">Session log</p>
                    <h2 className="mt-1 text-lg font-semibold text-ink">
                      Visitor journeys ({data.sessions.length})
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-muted">Click any row to inspect full journey</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-line bg-bg/40 font-mono text-[11px] uppercase tracking-wider text-muted">
                      <tr>
                        <th className="px-5 py-3">Visitor</th>
                        <th className="px-4 py-3">Entry</th>
                        <th className="px-4 py-3">Duration</th>
                        <th className="px-4 py-3">Flow</th>
                        <th className="px-4 py-3">Client &amp; Screen</th>
                        <th className="px-4 py-3">Location / Source</th>
                        <th className="px-5 py-3 text-right">Journey</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {!data.sessions.length ? (
                        <tr>
                          <td colSpan={7} className="px-5 py-8 text-center text-sm text-muted">
                            No matching visitor sessions recorded yet.
                          </td>
                        </tr>
                      ) : (
                        data.sessions.map((s) => {
                          const isOpen = expanded === s.sessionId;
                          return (
                            <Fragment key={s.sessionId}>
                              <tr
                                onClick={() => setExpanded(isOpen ? null : s.sessionId)}
                                className="cursor-pointer transition-colors hover:bg-white/[0.02]"
                              >
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-brand-soft">{s.visitorHash}</span>
                                    <span
                                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                                        s.visitorType === "returning"
                                          ? "bg-violet/15 text-violet-soft"
                                          : "bg-brand/15 text-brand"
                                      }`}
                                    >
                                      {s.visitorType === "returning" ? `${s.sessionCount}x` : "new"}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-muted">{formatDateTime(s.entryTime)}</td>
                                <td className="px-4 py-3.5 font-mono text-ink">{formatDuration(s.totalDurationMs)}</td>
                                <td className="px-4 py-3.5">
                                  <span className="font-mono text-ink/90">
                                    {s.pageViews.length} {s.pageViews.length === 1 ? "page" : "pages"}
                                  </span>
                                  <span className="ml-2 text-muted">
                                    {s.entryPath}
                                    {s.exitPath && s.exitPath !== s.entryPath ? ` → ${s.exitPath}` : ""}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-muted">
                                  {[s.deviceType, s.os, s.browser, s.screen].filter(Boolean).join(" · ")}
                                </td>
                                <td className="px-4 py-3.5 text-muted">
                                  <div>{[s.city, s.country].filter(Boolean).join(", ") || "Local / Unknown"}</div>
                                  {(s.utmSource || s.referrer) && (
                                    <div className="max-w-[180px] truncate text-[11px] text-ink/60">
                                      {s.utmSource ? `utm:${s.utmSource}` : s.referrer}
                                    </div>
                                  )}
                                </td>
                                <td className="px-5 py-3.5 text-right font-mono text-brand">
                                  {isOpen ? "Hide ↑" : "Inspect ↓"}
                                </td>
                              </tr>
                              {isOpen && (
                                <tr className="bg-bg/60">
                                  <td colSpan={7} className="px-5 py-5">
                                    <div className="grid gap-6 md:grid-cols-12">
                                      <div className="md:col-span-7">
                                        <p className="eyebrow !text-muted">Page-by-page navigation journey</p>
                                        {!s.pageViews.length ? (
                                          <p className="mt-2 text-xs text-muted">No page views recorded.</p>
                                        ) : (
                                          <ol className="mt-3 space-y-2 border-l border-line pl-4">
                                            {s.pageViews.map((pv, idx) => (
                                              <li key={pv.id} className="flex flex-wrap items-center justify-between gap-2">
                                                <div>
                                                  <span className="mr-2 font-mono text-[11px] text-brand">
                                                    {String(idx + 1).padStart(2, "0")}
                                                  </span>
                                                  <span className="font-mono text-xs text-ink">{pv.path}</span>
                                                  {pv.title && (
                                                    <span className="ml-2 text-[11px] text-muted">{pv.title}</span>
                                                  )}
                                                </div>
                                                <span className="font-mono text-[11px] text-muted">
                                                  {formatDateTime(pv.enteredAt)} · {formatDuration(pv.durationMs)}
                                                </span>
                                              </li>
                                            ))}
                                          </ol>
                                        )}
                                      </div>

                                      <div className="md:col-span-5">
                                        <div className="flex items-center justify-between">
                                          <p className="eyebrow !text-muted">Interactions ({s.interactions.length})</p>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              deleteSession(s.sessionId);
                                            }}
                                            className="font-mono text-[11px] text-red-400 hover:underline"
                                          >
                                            Delete session
                                          </button>
                                        </div>
                                        {!s.interactions.length ? (
                                          <p className="mt-2 text-xs text-muted">No interactions recorded.</p>
                                        ) : (
                                          <ul className="mt-3 space-y-1.5">
                                            {s.interactions.map((ev) => (
                                              <li key={ev.id} className="flex items-center justify-between gap-2 text-[11px]">
                                                <span className="truncate">
                                                  <span className="mr-1.5 rounded bg-white/5 px-1.5 py-0.5 font-mono text-violet-soft">
                                                    {ev.type}
                                                  </span>
                                                  <span className="font-mono text-ink/90">{ev.target}</span>
                                                </span>
                                                <span className="shrink-0 font-mono text-muted">
                                                  {ev.metadata?.durationMs
                                                    ? formatDuration(ev.metadata.durationMs)
                                                    : ev.path}
                                                </span>
                                              </li>
                                            ))}
                                          </ul>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
