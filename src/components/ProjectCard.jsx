import { Link } from "react-router-dom";
import Tilt from "./Tilt";
import { gallery } from "../data/gallery";
import { ML } from "./Shared";

/** Project card: preview image, index badge, status, title, summary, and stack tags. */
export default function ProjectCard({ p }) {
  const img = gallery(p.slug)[0];
  const tools = p.stack.slice(0, 4);
  const more = p.stack.length - tools.length;

  return (
    <Tilt>
      <Link
        to={`/projects/${p.slug}`}
        className="card card-hover group flex h-full flex-col overflow-hidden"
        aria-label={`${p.title}: view project`}
      >
        <div className="relative aspect-[16/10] overflow-hidden border-b border-line bg-bg">
          {img ? (
            <img
              src={img.src}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover object-left-top transition-transform duration-700 group-hover:scale-[1.04]"
            />
          ) : (
            <div
              className="grid h-full place-items-center"
              style={{
                background:
                  "radial-gradient(circle at 30% 30%, rgb(var(--violet) / 0.2), transparent 60%), radial-gradient(circle at 75% 75%, rgb(var(--brand) / 0.16), transparent 60%)",
              }}
            >
              <span className="font-mono text-6xl font-bold text-ink/15">{p.n}</span>
            </div>
          )}

          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-bg/70 to-transparent"
            aria-hidden="true"
          />

          <span className="absolute left-3 top-3 rounded-full border border-white/10 bg-bg/85 px-2.5 py-0.5 font-mono text-[11px] font-medium text-brand backdrop-blur-md">
            {p.n}
          </span>

          {(p.isPrivate || p.live) && (
            <span
              className={`absolute right-3 top-3 rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] backdrop-blur-md ${
                p.live
                  ? "border-brand/30 bg-bg/85 text-brand"
                  : "border-white/10 bg-bg/85 text-muted"
              }`}
            >
              {p.live ? "Live" : "Private repo"}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col p-5 md:p-6">
          <p className={`eyebrow ${p.ml || p.featured ? "!text-violet-soft" : ""}`}>{p.kicker}</p>
          <h3 className="mt-2 text-xl font-bold tracking-tight text-ink transition-colors group-hover:text-brand-soft">
            {p.title}
          </h3>
          <p className="mt-2 line-clamp-2 text-[14.5px] leading-relaxed text-muted">{p.summary}</p>
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {tools.map((t) => (
              <li key={t} className={`chip ${ML.includes(t) || p.ml ? "chip-ml" : ""}`}>
                {t}
              </li>
            ))}
            {more > 0 && <li className="chip text-muted">+{more}</li>}
          </ul>
          <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-medium text-brand">
            Case study
            <span className="inline-block transition-transform duration-200 group-hover:translate-x-1">→</span>
          </span>
        </div>
      </Link>
    </Tilt>
  );
}
