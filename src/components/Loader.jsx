import { useEffect, useRef, useState } from "react";
import { heroReady } from "../lib/ready";
import { hasWebGL } from "../three/LazyCanvas";

const STEPS = [
  [0, "Initializing workspace…"],
  [35, "Loading typography & assets…"],
  [65, "Calibrating 3D canvas…"],
  [100, "Ready"],
];
const MIN_MS = 650;
const MAX_MS = 3200;

/**
 * Minimal engineering preloader that waits briefly for fonts and the first hero frames.
 */
export default function Loader() {
  const [n, setN] = useState(0);
  const [done, setDone] = useState(false);
  const [gone, setGone] = useState(false);
  const [skip, setSkip] = useState(false);
  const target = useRef(15);
  const finish = useRef(() => {});

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDone(true);
      setGone(true);
      return;
    }
    document.documentElement.style.overflow = "hidden";
    const t0 = performance.now();
    const wait3D = window.location.pathname === "/" && hasWebGL();
    const bump = (v) => {
      target.current = Math.max(target.current, v);
    };

    const onLoad = () => bump(wait3D ? 75 : 100);
    const onHero = () => bump(100);
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad);
    document.fonts?.ready.then(() => bump(40));
    if (heroReady()) onHero();
    else window.addEventListener("hero-ready", onHero);

    let cur = 0;
    let raf;
    finish.current = () => {
      target.current = 100;
      cur = 100;
      setN(100);
    };

    const tick = () => {
      const t = performance.now() - t0;
      if (t > MAX_MS) target.current = 100;
      cur += (target.current - cur) * 0.1 + (cur < target.current - 1 ? 0.25 : 0);
      if (target.current < 100) cur = Math.min(cur, 97);
      setN(Math.min(100, Math.round(cur)));
      if (cur >= 99.5 && t > MIN_MS) {
        setN(100);
        setTimeout(() => setDone(true), 160);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    const s = setTimeout(() => setSkip(true), 1400);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(s);
      window.removeEventListener("load", onLoad);
      window.removeEventListener("hero-ready", onHero);
    };
  }, []);

  useEffect(() => {
    if (!done) return;
    document.documentElement.style.overflow = "";
    const t = setTimeout(() => setGone(true), 700);
    return () => clearTimeout(t);
  }, [done]);

  if (gone) return null;
  const status = [...STEPS].reverse().find(([v]) => n >= v)[1];

  return (
    <div className={`loader ${done ? "done" : ""}`} role="status" aria-live="polite" aria-label={`Loading, ${n} percent`}>
      <div className="loader-panel" aria-hidden="true" />
      <div className="loader-inner flex w-[min(320px,82vw)] flex-col items-center text-center">
        <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-surface/90 shadow-[0_0_40px_-10px_rgb(var(--brand)/0.45)]" aria-hidden="true">
          <span className="text-lg font-bold tracking-tight text-ink">
            L<span className="text-brand">V</span>
          </span>
        </div>

        <p className="mt-5 text-lg font-semibold tracking-tight text-ink">Lucky Verma</p>
        <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-muted">Full Stack Engineer</p>

        <div className="mt-7 flex w-full items-baseline justify-between">
          <span className="font-mono text-xs text-muted">{status}</span>
          <span className="font-mono text-xl font-semibold tabular-nums text-brand">
            {n}<span className="text-xs text-muted">%</span>
          </span>
        </div>
        <div className="mt-2.5 h-[2px] w-full overflow-hidden rounded-full bg-white/10">
          <div className="loader-bar h-full rounded-full transition-[width] duration-100" style={{ width: `${n}%` }} />
        </div>

        <button
          type="button"
          onClick={() => finish.current()}
          className={`mt-6 font-mono text-[11px] uppercase tracking-[0.2em] text-muted transition-opacity duration-300 hover:text-brand ${skip && !done ? "opacity-100" : "pointer-events-none opacity-0"}`}
        >
          Skip →
        </button>
      </div>
    </div>
  );
}
