import { Component } from "react";
import { DEFAULT_OWNER_EMAIL, buildMailtoHref } from "../lib/config";

const RELOAD_GUARD_KEY = "lv_eb_reload_at";
const RELOAD_COOLDOWN_MS = 10_000;

function isChunkLoadError(error) {
  const msg = String(error?.message || error || "");
  return (
    error?.name === "ChunkLoadError" ||
    /loading chunk|failed to fetch dynamically imported module|importing a module script failed/i.test(msg)
  );
}

function canSafeReload() {
  try {
    if (typeof sessionStorage === "undefined") return true;
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || "0");
    return !last || Date.now() - last > RELOAD_COOLDOWN_MS;
  } catch {
    return true;
  }
}

function markReloadAttempt() {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    }
  } catch {
    // Ignore storage errors
  }
}

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false, reloadBlocked: false };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      isChunkError: isChunkLoadError(error),
      reloadBlocked: !canSafeReload(),
    };
  }

  componentDidCatch(error) {
    console.error("Application render error:", error);
  }

  handleReload = () => {
    if (!canSafeReload()) {
      this.setState({ reloadBlocked: true });
      return;
    }
    markReloadAttempt();
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <section className="wrap grid min-h-screen place-items-center py-16 text-center">
        <div className="card w-full max-w-lg p-8 md:p-10">
          <p className="eyebrow">Portfolio</p>
          <h1 className="h-display mt-3 text-3xl md:text-4xl">Something went wrong</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            {this.state.isChunkError
              ? "A page module could not be loaded. This usually happens after a new deployment or brief connection drop."
              : "A temporary display error occurred. Your portfolio content is still available — reload the page or return home."}
          </p>
          {this.state.reloadBlocked && (
            <p className="mt-2 text-xs text-muted">
              A reload was already attempted recently. Try returning home or clearing cached browser data.
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {!this.state.reloadBlocked && (
              <button
                type="button"
                onClick={this.handleReload}
                className="btn btn-primary !px-5 !py-2.5"
              >
                Reload page
              </button>
            )}
            <a href="/" className="btn !px-5 !py-2.5">
              Go home
            </a>
            <a href={buildMailtoHref(DEFAULT_OWNER_EMAIL)} className="btn !px-5 !py-2.5">
              Email me
            </a>
          </div>
        </div>
      </section>
    );
  }
}
