import { Link } from "react-router-dom";
import Hero from "../components/Hero";
import WhatIDo from "../components/WhatIDo";
import Reveal from "../components/Reveal";
import ProjectCard from "../components/ProjectCard";
import usePageTitle from "../components/usePageTitle";
import { allProjects } from "../data/projects";
import { job } from "../data/content";
import logo from "../assets/trazoo-logo.png";

export default function Home() {
  usePageTitle("");
  return (
    <>
      <Hero />
      <WhatIDo />

      {/* Featured work preview; full archive on /projects */}
      <section className="wrap py-20 md:py-24" aria-labelledby="work-preview">
        <Reveal className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="eyebrow">Selected work</p>
            <h2 id="work-preview" className="h-display mt-3 text-[clamp(36px,5.5vw,68px)]">
              Featured <span className="grad-text">projects</span>
            </h2>
          </div>
          <Link to="/projects" className="btn">
            All {allProjects.length} projects →
          </Link>
        </Reveal>

        <div className="-mx-5 mt-10 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 [scrollbar-width:none] md:mx-0 md:mt-12 md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:px-0 lg:grid-cols-3">
          {allProjects.slice(0, 3).map((p, i) => (
            <Reveal key={p.slug} delay={i * 80} className="w-[84%] shrink-0 snap-center md:w-auto">
              <ProjectCard p={p} />
            </Reveal>
          ))}
        </div>
        <p className="mt-3 text-center font-mono text-xs text-muted md:hidden">Swipe for more →</p>
      </section>

      <section className="wrap pb-20 md:pb-24" aria-label="Current role">
        <Reveal>
          <Link
            to="/experience"
            className="card card-hover group grid items-center gap-6 p-6 md:grid-cols-[auto_1fr_auto] md:p-8"
          >
            <span className="inline-grid h-16 w-40 place-items-center rounded-xl bg-white p-3 shadow-sm">
              <img src={logo} alt="Trazoo Global logo" className="max-h-full w-auto" />
            </span>
            <span>
              <span className="eyebrow">Experience · {job.period}</span>
              <span className="mt-2 block text-2xl font-bold tracking-tight text-ink md:text-3xl">
                {job.role} at {job.company}
              </span>
              <span className="mt-1.5 block text-[15px] text-muted">
                Lead CRM, admin &amp; associate dashboards, and backend workflows for a live B2B gifting platform.
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-brand">
              View career
              <span className="inline-block transition-transform duration-200 group-hover:translate-x-1">→</span>
            </span>
          </Link>
        </Reveal>
      </section>

      <section className="wrap pb-24 text-center md:pb-32" aria-label="Contact">
        <Reveal>
          <div className="card mx-auto max-w-3xl px-6 py-14 md:px-12 md:py-16">
            <p className="eyebrow">Next step</p>
            <h2 className="h-display mt-3 text-[clamp(36px,6vw,68px)]">
              Let's build something <span className="grad-text">reliable</span>
            </h2>
            <p className="mx-auto mt-4 max-w-md text-muted">
              Open to Full Stack and Backend Engineering roles. Have a product idea, role, or technical question?
            </p>
            <Link to="/contact" className="btn btn-primary mt-8 !px-7 !py-3.5">
              Get in touch →
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
