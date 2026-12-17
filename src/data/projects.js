import { bgv, jobPilot, projects } from "./content";

// Every project in display order, numbered 01, 02, ... AI JobPilot is pinned first.
export const allProjects = [
  { ...jobPilot, category: 'fullstack', featured: true, points: jobPilot.built },
  { ...bgv, featured: true, points: bgv.built },
  ...projects,
].map((p, i) => ({ ...p, n: String(i + 1).padStart(2, "0") }));

export const findProject = (slug) => allProjects.find((p) => p.slug === slug);

