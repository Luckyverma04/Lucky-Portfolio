import { useEffect, useRef, useState } from "react";
import Reveal from "./Reveal";
import { about, education, profile, projects } from "../data/content";

const since = new Date(2024, 0, 1);
const now = new Date();
const months = Math.max(1, (now.getFullYear() - since.getFullYear()) * 12 + now.getMonth() - since.getMonth() + 1);
const FACTS = [
  { n: 1 + projects.length, label: "projects engineered" },
  { n: 13, label: "small React apps in one repo" },
  { n: 31, label: "platforms the BGV search can cover", pre: "up to " },
  { n: months, label: months === 1 ? "month at Trazoo" : "months at Trazoo" },
];

function Count({ to }) {
  const ref = useRef(null);
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setV(to);
      return;
    }
    let raf;
    let started = false;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || started) return;
        started = true;
        const t0 = performance.now();
        const tick = (t) => {
          const f = Math.min(1, (t - t0) / 1100);
          setV(Math.round(to * (1 - Math.pow(1 - f, 3))));
          if (f < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 }
    );
    io.observe(ref.current);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to]);
  return <span ref={ref}>{v}</span>;
}

/** Highlights the opening statement progressively on scroll. */
function ScrollText({ text }) {
  const ref = useRef(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setP(1);
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = ref.current.getBoundingClientRect();
      const vh = window.innerHeight;
      const v = Math.round(Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35))) * 60) / 60;
      setP((old) => (old === v ? old : v));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", on, { passive: true });
    return () => {
      window.removeEventListener("scroll", on);
      cancelAnimationFrame(raf);
    };
  }, []);
  const words = text.split(" ");
  return (
    <p ref={ref} className="text-[clamp(22px,3vw,36px)] font-semibold leading-[1.3] tracking-tight">
      {words.map((w, i) => (
        <span
          key={i}
          style={{
            color: i / words.length < p ? "rgb(var(--ink))" : "rgb(var(--ink) / 0.2)",
            transition: "color 0.25s",
          }}
        >
          {w}{" "}
        </span>
      ))}
    </p>
  );
}

export default function About() {
  const [hasPhoto, setHasPhoto] = useState(true);
  return (
    <section id="about" className="wrap relative py-24 md:py-32" aria-labelledby="about-title">
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Reveal>
            <p className="eyebrow">About</p>
            <h2 id="about-title" className="h-display mt-3 text-4xl md:text-5xl">
              Engineer behind <span className="grad-text">the stack</span>
            </h2>
            {hasPhoto && (
              <div className="mt-8 w-full max-w-[240px] overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-[0_24px_60px_-28px_rgb(var(--brand)/0.38)] lg:max-w-[270px]">
                <img
                  src={profile.photo}
                  alt={`Portrait of ${profile.name}`}
                  onError={() => setHasPhoto(false)}
                  className="aspect-[4/5] w-full rounded-xl object-cover object-top"
                  loading="lazy"
                />
              </div>
            )}
          </Reveal>
        </div>

        <div className="lg:col-span-8">
          <ScrollText text={about[0]} />
          <Reveal className="mt-8 grid gap-6 text-[16px] leading-relaxed text-muted md:grid-cols-2">
            {about.slice(1).map((t) => (
              <p key={t}>{t}</p>
            ))}
          </Reveal>
          <Reveal className="mt-8">
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/60 px-4 py-1.5 text-sm text-muted">
              <span className="text-brand" aria-hidden="true">🎓</span>
              <span>{education.degree} · {education.school}</span>
            </p>
          </Reveal>
          <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
            {FACTS.map((f, i) => (
              <Reveal key={f.label} delay={i * 80}>
                <div className="card card-hover h-full p-5">
                  <p className="text-3xl font-bold tracking-tight md:text-4xl">
                    {f.pre && <span className="text-sm font-medium text-muted">{f.pre}</span>}
                    <span className="grad-text">
                      <Count to={f.n} />
                    </span>
                  </p>
                  <p className="mt-2 text-xs leading-snug text-muted md:text-sm">{f.label}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
