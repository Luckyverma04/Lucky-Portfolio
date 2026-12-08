import { lazy, Suspense, useState } from "react";
import Reveal from "./Reveal";
import LazyCanvas from "../three/LazyCanvas";
import { Stack } from "./Shared";
import { skills } from "../data/content";

const DeskScene = lazy(() => import("../three/DeskScene"));

const AREAS = [
  {
    title: "Backend & Distributed Queues",
    sub: "APIs, databases, and background workers",
    text: "Designing relational & document schemas in PostgreSQL (Prisma) and MongoDB, Express/Node REST APIs, Redis rate limiters, BullMQ job pipelines, and fault-tolerant integrations with retries and circuit breakers.",
    tools: skills.find((s) => s.group === "Backend").items,
  },
  {
    title: "Full-Stack Interfaces",
    sub: "Fast React & Next.js experiences",
    text: "Building responsive admin/associate dashboards, real-time status editors, and statically pre-rendered Next.js sites with TypeScript, Tailwind CSS, clean state management, and strong Lighthouse performance.",
    tools: skills.find((s) => s.group === "Frontend").items,
  },
  {
    title: "AI & ML Engineering",
    sub: "Production LLM & embedding pipelines",
    text: "Integrating Gemini multimodal workflows, BGE-M3 semantic similarity via FastAPI, and local RAG pipelines behind bounded concurrency, caching, and deterministic validation checks.",
    tools: skills.find((s) => s.ml).items,
    ml: true,
  },
];

export default function WhatIDo() {
  const [open, setOpen] = useState(0);

  return (
    <section id="work" className="relative overflow-hidden py-20 md:py-28" aria-labelledby="work-title">
      <div className="wrap grid items-center gap-10 lg:grid-cols-12">
        <div className="relative lg:col-span-6">
          <Reveal className="relative z-10">
            <p className="eyebrow">Capabilities</p>
            <h2 id="work-title" className="h-display mt-3 text-[clamp(40px,6vw,72px)]">
              End-to-end <span className="grad-text">engineering</span>
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted">
              From database modeling and async queues to interactive product interfaces.
            </p>
          </Reveal>
          <LazyCanvas preload className="-mt-6 h-[340px] md:h-[460px]" camera={{ position: [5.4, 2.2, 5.4], fov: 32 }}>
            <Suspense fallback={null}>
              <DeskScene />
            </Suspense>
          </LazyCanvas>
        </div>

        <div className="space-y-3.5 lg:col-span-6">
          {AREAS.map((a, i) => {
            const on = open === i;
            return (
              <Reveal key={a.title} delay={i * 80}>
                <div className={`card overflow-hidden transition-colors ${on ? "border-brand/35" : "hover:border-white/15"}`}>
                  <button
                    type="button"
                    onClick={() => setOpen(on ? -1 : i)}
                    aria-expanded={on}
                    className="flex w-full items-start justify-between gap-4 p-6 text-left"
                  >
                    <span>
                      <span className="block text-xl font-bold tracking-tight text-ink md:text-2xl">{a.title}</span>
                      <span className={`mt-1 block text-sm ${a.ml ? "text-violet-soft" : "text-brand"}`}>{a.sub}</span>
                    </span>
                    <span
                      className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-bg/50 text-xs text-muted transition-transform duration-300 ${
                        on ? "rotate-180 border-brand/30 text-brand" : ""
                      }`}
                      aria-hidden="true"
                    >
                      ▾
                    </span>
                  </button>
                  <div className="grid transition-[grid-template-rows] duration-300" style={{ gridTemplateRows: on ? "1fr" : "0fr" }}>
                    <div className="overflow-hidden">
                      <div className="border-t border-line/60 px-6 pb-6 pt-4">
                        <p className="text-[15px] leading-relaxed text-muted">{a.text}</p>
                        <div className="mt-4">
                          <Stack items={a.tools} ml={a.ml ? a.tools : []} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
