import { Link } from "react-router-dom";
import { profile, mailHref } from "../data/content";

export default function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="wrap flex flex-col justify-between gap-4 py-8 text-sm text-muted sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <p>© {new Date().getFullYear()} {profile.name} · {profile.title}.</p>
          <Link
            to="/admin/login"
            aria-label="Workspace metrics"
            className="inline-flex h-5 w-5 items-center justify-center rounded text-muted/30 transition-colors hover:text-brand/80"
            tabIndex={-1}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
              <path d="M5 0.5L9.5 5L5 9.5L0.5 5L5 0.5ZM5 3.1L3.1 5L5 6.9L6.9 5L5 3.1Z" />
            </svg>
          </Link>
        </div>
        <ul className="flex gap-6">
          <li><a className="link-u hover:text-ink" href={profile.github} target="_blank" rel="noreferrer">GitHub</a></li>
          <li><a className="link-u hover:text-ink" href={profile.linkedin} target="_blank" rel="noreferrer">LinkedIn</a></li>
          <li><a className="link-u hover:text-ink" href={mailHref} target="_blank" rel="noreferrer">Email</a></li>
        </ul>
      </div>
    </footer>
  );
}
