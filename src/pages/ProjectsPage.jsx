import { useState } from "react";
import Reveal from "../components/Reveal";
import { Section } from "../components/Shared";
import ProjectCard from "../components/ProjectCard";
import usePageTitle from "../components/usePageTitle";
import { allProjects } from "../data/projects";
import { trackInteraction } from "../lib/tracker";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "fullstack", label: "Full-Stack" },
  { id: "ai", label: "AI / ML" },
];

export default function ProjectsPage() {
  usePageTitle("Projects");
  const [filter, setFilter] = useState("all");

  const visible = filter === "all" ? allProjects : allProjects.filter((p) => p.category === filter);

  return (
    <Section
      id="projects"
      eyebrow="Projects"
      title="Selected"
      accent="builds"
      className="pt-28 md:pt-32"
      intro={`${allProjects.length} projects spanning production full-stack platforms, distributed email infrastructure, AI video pipelines, and ML prototypes.`}
    >
      <div className="mb-8 flex flex-wrap items-center gap-2" role="group" aria-label="Filter projects by category">
        {FILTERS.map((f) => {
          const count = f.id === "all" ? allProjects.length : allProjects.filter((p) => p.category === f.id).length;
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFilter(f.id);
                trackInteraction("project_filter", f.id);
              }}
              aria-pressed={active}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? "border-brand/50 bg-brand/15 text-brand-soft"
                  : "border-line bg-surface/60 text-muted hover:border-white/20 hover:text-ink"
              }`}
            >
              <span>{f.label}</span>
              <span className="font-mono text-xs opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((p, i) => (
          <Reveal key={p.slug} delay={(i % 3) * 70}>
            <ProjectCard p={p} />
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
