import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import LazyCanvas from "../three/LazyCanvas";
import { profile, mailHref } from "../data/content";
import { Arrow, Github, Linkedin } from "./Icons";

const HeroScene = lazy(() => import("../three/HeroScene"));
const ROLES = ["Backend Systems", "Full-Stack Apps", "AI Pipelines", "Distributed Queues"];
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Letters({ text, start = 0 }) {
  return (
    <span className="rise" aria-label={text}>
      {text.split("").map((ch, i) => (
        <span key={i} aria-hidden="true" style={{ animationDelay: `${start + i * 32}ms` }}>
          {ch === " " ? "\u00A0" : ch}
        </span>
      ))}
    </span>
  );
}

function Swap() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced()) return;
    const t = setInterval(() => setI((x) => (x + 1) % ROLES.length), 2400);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="swap">
      {ROLES.map((r, k) => (
        <span
          key={r}
          className={`grad-text ${k === i ? "on" : k === (i - 1 + ROLES.length) % ROLES.length ? "off" : ""}`}
          aria-hidden={k !== i}
        >
          {r}
        </span>
      ))}
    </span>
  );
}

function useMobile() {
  const [m, setM] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const q = window.matchMedia("(max-width: 767px)");
    const on = () => setM(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return m;
}

export default function Hero() {
  const ref = useRef(null);
  const mobile = useMobile();
  const [copied, setCopied] = useState(false);

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.open(mailHref, "_blank", "noopener");
    }
  };

  return (
    <section id="top" ref={ref} className="relative min-h-[100svh] overflow-hidden">
      {/* Interactive 3D spatial centerpiece */}
      <LazyCanvas
        className="absolute inset-0"
        camera={{ position: [0, 0.15, 7.6], fov: 36 }}
        eventSource={ref}
        eventPrefix="client"
      >
        <Suspense fallback={null}>
          <HeroScene mobile={mobile} />
        </Suspense>
      </LazyCanvas>

      {/* Subtle architectural vignette so text reads cleanly over the 3D scene */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(80% 70% at 22% 50%, rgb(7 9 15 / 0.82) 0%, rgb(7 9 15 / 0.35) 55%, transparent 100%)",
        }}
        aria-hidden="true"
      />

      <div className="wrap pointer-events-none relative flex min-h-[100svh] flex-col justify-between pb-24 pt-24 md:justify-center md:pb-16 md:pt-20">
        <div className="pointer-events-auto max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/75 px-3.5 py-1.5 backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-brand shadow-[0_0_10px_rgb(var(--brand))]" aria-hidden="true" />
            <span className="font-mono text-xs text-ink/90">Full Stack Engineer · Trazoo Global LLP</span>
          </div>

          <h1 className="h-display mt-6 text-[clamp(48px,7.5vw,92px)] text-ink">
            <Letters text="Lucky Verma" start={180} />
          </h1>

          <p className="mt-4 flex flex-wrap items-baseline gap-x-2.5 text-[clamp(22px,3vw,34px)] font-semibold tracking-tight text-ink/85">
            <span>Architecting</span>
            <Swap />
            <span className="sr-only">Backend Systems, Full-Stack Apps, AI Pipelines, and Distributed Queues</span>
          </p>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted md:text-[17px]">
            Building production web platforms with Node.js, TypeScript, PostgreSQL, MongoDB, Redis/BullMQ, and React — taking features cleanly from data model and background workers to fast, polished UIs.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to="/projects" className="btn btn-primary !px-6 !py-3">
              Explore projects <Arrow />
            </Link>
            <button type="button" onClick={copyEmail} data-track="copy_email" data-track-target="hero" className="btn !px-5 !py-3">
              {copied ? "Email copied ✓" : "Copy email"}
            </button>
            <div className="flex items-center gap-2 pl-1">
              <a
                href={profile.github}
                target="_blank"
                rel="noreferrer"
                aria-label="GitHub"
                className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface/65 text-muted transition-colors hover:border-brand/40 hover:text-ink"
              >
                <Github />
              </a>
              <a
                href={profile.linkedin}
                target="_blank"
                rel="noreferrer"
                aria-label="LinkedIn"
                className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface/65 text-muted transition-colors hover:border-brand/40 hover:text-ink"
              >
                <Linkedin />
              </a>
            </div>
          </div>
          <span className="sr-only" role="status">{copied ? "Email address copied" : ""}</span>
        </div>

        <div className="pointer-events-auto mt-10 hidden items-center gap-3 md:absolute md:bottom-8 md:left-10 md:mt-0 md:flex">
          <a href="#work" aria-label="Scroll to what I do" className="scroll-hint" />
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">Scroll to explore</span>
        </div>
      </div>
    </section>
  );
}
