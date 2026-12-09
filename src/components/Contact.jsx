import { useState } from "react";
import emailjs from "@emailjs/browser";
import Reveal from "./Reveal";
import { Section } from "./Shared";
import { Mail, Github, Linkedin, Arrow } from "./Icons";
import { profile, mailHref } from "../data/content";
import { getTrackerIds, trackInteraction } from "../lib/tracker";

const field =
  "mt-2 w-full rounded-xl border border-line bg-bg/80 px-4 py-3 text-[15px] text-ink outline-none transition-colors placeholder:text-muted/55 focus:border-brand/70";
const row = "btn w-full !justify-between !rounded-2xl !py-4";

const STARTERS = {
  "A project": "Hi Lucky, I have a project I'd like to talk about: ",
  "A role": "Hi Lucky, I'm reaching out about a Full Stack Engineer role: ",
  "A question": "Hi Lucky, I had a question about your work: ",
};

export default function Contact() {
  const [form, setForm] = useState({ name: "", email: "", message: "", inquiryType: "General", website: "" });
  const [status, setStatus] = useState({ type: "idle", text: "" });
  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const start = (k) =>
    setForm((f) => ({
      ...f,
      inquiryType: k,
      message: !f.message || Object.values(STARTERS).includes(f.message) ? STARTERS[k] : f.message,
    }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setStatus({ type: "loading", text: "" });

    const { sessionId, visitorToken } = getTrackerIds();
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      inquiryType: form.inquiryType || "General",
      message: form.message.trim(),
      sourcePath: typeof window !== "undefined" ? window.location.pathname : "/contact",
      sessionId,
      visitorToken,
      website: form.website,
    };

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus({
          type: "error",
          text: data.error || `That didn't send. Please email me at ${profile.email}.`,
        });
        return;
      }

      // Optional EmailJS notification if configured in environment
      const serviceId = import.meta.env.VITE_APP_EMAILJS_SERVICE_ID;
      const templateId = import.meta.env.VITE_APP_EMAILJS_TEMPLATE_ID;
      const publicKey = import.meta.env.VITE_APP_EMAILJS_PUBLIC_KEY;
      if (serviceId && templateId && publicKey) {
        emailjs
          .send(
            serviceId,
            templateId,
            {
              from_name: payload.name,
              to_name: profile.name,
              from_email: payload.email,
              to_email: profile.email,
              message: `[${payload.inquiryType}] ${payload.message}`,
            },
            publicKey
          )
          .catch(() => {});
      }

      setStatus({ type: "success", text: "Message received! I'll get back to you soon." });
      setForm({ name: "", email: "", message: "", inquiryType: "General", website: "" });
      trackInteraction("contact_submit", "/contact", { inquiryType: payload.inquiryType });
    } catch {
      setStatus({ type: "error", text: `Network error. Please email me at ${profile.email}.` });
    }
  };

  return (
    <Section
      id="contact"
      eyebrow="Contact"
      title="Get in"
      accent="touch"
      intro="Got a project, an engineering role, or a question about my architecture? Write a quick note and I'll reply."
    >
      <div className="grid gap-8 md:grid-cols-12 md:items-start">
        <Reveal className="md:col-span-5">
          <p className="h-display hidden text-[clamp(44px,6vw,78px)] md:block">
            Let's <span className="grad-text">talk</span>
          </p>
          <p className="mb-6 text-muted md:mb-8 md:mt-4">
            Based in {profile.location}. Open to Full Stack and Backend Engineering roles.
          </p>
          <ul className="space-y-3">
            <li>
              <a href={mailHref} target="_blank" rel="noreferrer" className={row}>
                <span className="flex items-center gap-2.5"><Mail /> {profile.email}</span>
                <Arrow />
              </a>
            </li>
            <li>
              <a href={profile.linkedin} target="_blank" rel="noreferrer" className={row}>
                <span className="flex items-center gap-2.5"><Linkedin /> LinkedIn</span>
                <Arrow />
              </a>
            </li>
            <li>
              <a href={profile.github} target="_blank" rel="noreferrer" className={row}>
                <span className="flex items-center gap-2.5"><Github /> GitHub</span>
                <Arrow />
              </a>
            </li>
          </ul>
        </Reveal>

        <Reveal className="md:col-span-7" delay={100}>
          <form onSubmit={onSubmit} className="card space-y-5 p-6 md:p-8">
            <div>
              <p className="text-2xl font-bold tracking-tight text-ink md:text-3xl">Tell me what you're building</p>
              <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Start your message with">
                <span className="text-sm text-muted">Topic:</span>
                {Object.keys(STARTERS).map((k) => {
                  const active = form.inquiryType === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => start(k)}
                      aria-pressed={active}
                      className={`chip cursor-pointer transition-colors ${
                        active ? "border-brand/60 bg-brand/15 text-brand-soft" : "hover:border-brand/50 hover:text-ink"
                      }`}
                    >
                      {k}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Honeypot anti-spam field */}
            <input
              type="text"
              name="website"
              value={form.website}
              onChange={onChange}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              data-testid="honeypot-website"
              className="hidden"
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="eyebrow !text-muted">Name</span>
                <input name="name" value={form.name} onChange={onChange} required minLength={2} autoComplete="name" placeholder="Your name" className={field} />
              </label>
              <label className="block">
                <span className="eyebrow !text-muted">Email</span>
                <input name="email" type="email" value={form.email} onChange={onChange} required autoComplete="email" placeholder="you@example.com" className={field} />
              </label>
            </div>

            <label className="block">
              <span className="eyebrow !text-muted">Message</span>
              <textarea name="message" rows={5} value={form.message} onChange={onChange} required minLength={5} placeholder="What's on your mind?" className={`${field} resize-none`} />
            </label>

            <div className="flex flex-wrap items-center gap-4">
              <button type="submit" disabled={status.type === "loading"} className="btn btn-primary !px-6 !py-3 disabled:opacity-60">
                {status.type === "loading" ? "Sending…" : "Send message"} <Arrow />
              </button>
              <p role="status" aria-live="polite" className={`text-sm ${status.type === "error" ? "text-red-400" : "text-brand-soft"}`}>
                {status.text}
              </p>
            </div>
          </form>
        </Reveal>
      </div>
    </Section>
  );
}
