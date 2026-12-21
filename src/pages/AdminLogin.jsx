import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import usePageTitle from "../components/usePageTitle";
import { getTrackerIds, setOwnerIgnore } from "../lib/tracker";
import { apiClient } from "../lib/apiClient";
import { API_CONFIG } from "../lib/config";

export default function AdminLogin() {
  usePageTitle("Portal");
  const navigate = useNavigate();
  const location = useLocation();
  const notice = typeof location.state?.notice === "string" ? location.state.notice : "";
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient
      .get("/api/admin/me", { credentials: "include", timeoutMs: API_CONFIG.healthTimeoutMs, retries: 0 })
      .then((res) => {
        if (!active) return;
        if (res.ok && res.data?.authenticated === true) {
          apiClient.markAdminAuthenticated();
          setOwnerIgnore(true);
          navigate("/admin/dashboard", { replace: true });
        } else {
          apiClient.clearAdminCache();
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [navigate]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { sessionId } = getTrackerIds();
      const res = await apiClient.post(
        "/api/admin/login",
        { password, sessionId },
        { credentials: "include", timeoutMs: API_CONFIG.timeoutMs, retries: 0 }
      );
      if (!res.ok || res.data?.authenticated !== true) {
        apiClient.clearAdminCache();
        setError(res.error || "Sign in failed.");
        setLoading(false);
        return;
      }
      apiClient.markAdminAuthenticated(sessionId || "admin", { isNewLogin: true });
      setOwnerIgnore(true);
      navigate("/admin/dashboard", { replace: true });
    } catch {
      apiClient.clearAdminCache();
      setError("Network error while connecting to server.");
      setLoading(false);
    }
  };

  return (
    <section className="wrap grid min-h-screen place-items-center py-16">
      <div className="card w-full max-w-md p-7 md:p-9">
        <div className="flex items-center justify-between">
          <div className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-bg text-sm font-bold">
            <span>L<span className="text-brand">V</span></span>
          </div>
          <Link to="/" className="font-mono text-xs text-muted hover:text-ink">
            ← Back to site
          </Link>
        </div>

        <p className="eyebrow mt-7">Private analytics</p>
        <h1 className="h-display mt-2 text-3xl">Footprint Console</h1>
        <p className="mt-2 text-sm text-muted">
          Enter the admin password to view visitor sessions, dwell time, and inquiries. Signing in automatically ignores this browser from analytics.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <label className="block">
            <span className="eyebrow !text-muted">Admin password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoFocus
              autoComplete="current-password"
              placeholder="••••••••••••"
              className="mt-2 w-full rounded-xl border border-line bg-bg/85 px-4 py-3 text-sm text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-brand/70"
            />
          </label>

          {notice && (
            <p role="status" className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-200">
              {notice}
            </p>
          )}

          {error && (
            <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !password}
            className="btn btn-primary w-full !py-3 disabled:opacity-60"
          >
            {loading ? "Signing in…" : "Unlock console →"}
          </button>
        </form>
      </div>
    </section>
  );
}
