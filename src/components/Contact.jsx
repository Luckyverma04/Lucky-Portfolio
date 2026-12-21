import { useEffect, useRef, useState } from "react";
import emailjs from "@emailjs/browser";
import Reveal from "./Reveal";
import { Section } from "./Shared";
import { Mail, Github, Linkedin, Arrow } from "./Icons";
import { profile, mailHref } from "../data/content";
import { getTrackerIds, trackInteraction } from "../lib/tracker";
import { apiClient } from "../lib/apiClient";
import { API_CONFIG, buildGmailComposeHref, buildMailtoHref } from "../lib/config";

const DRAFT_STORAGE_KEY = "lv_contact_draft_v1";
const EMPTY_FORM = { name: "", email: "", message: "", inquiryType: "General", website: "" };

const field =
  "mt-2 w-full rounded-xl border border-line bg-bg/80 px-4 py-3 text-[15px] text-ink outline-none transition-colors placeholder:text-muted/55 focus:border-brand/70";
const row = "btn w-full !justify-between !rounded-2xl !py-4";

const STARTERS = {
  "A project": "Hi Lucky, I have a project I'd like to talk about: ",
  "A role": "Hi Lucky, I'm reaching out about a Full Stack Engineer role: ",
  "A question": "Hi Lucky, I had a question about your work: ",
};

function loadDraft() {
  try {
    if (typeof sessionStorage === "undefined") return EMPTY_FORM;
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return EMPTY_FORM;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return EMPTY_FORM;
    return {
      name: typeof parsed.name === "string" ? parsed.name : "",
      email: typeof parsed.email === "string" ? parsed.email : "",
      message: typeof parsed.message === "string" ? parsed.message : "",
      inquiryType: typeof parsed.inquiryType === "string" ? parsed.inquiryType : "General",
      website: "",
    };
  } catch {
    return EMPTY_FORM;
  }
}

function saveDraft(form) {
  try {
    if (typeof sessionStorage === "undefined") return;
    const hasContent = form.name.trim() || form.email.trim() || form.message.trim();
    if (!hasContent) {
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({
        name: form.name,
        email: form.email,
        message: form.message,
        inquiryType: form.inquiryType,
      })
    );
  } catch {
    // Ignore storage quota/privacy errors
  }
}

function clearDraft() {
  try {
    if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function buildDirectEmailLinks(form) {
  const topic = form.inquiryType && form.inquiryType !== "General" ? form.inquiryType : "Portfolio Inquiry";
  const safeName = form.name.trim().replace(/[\r\n\0]+/g, " ") || "Portfolio Visitor";
  const safeTopic = topic.replace(/[\r\n\0]+/g, " ");
  const subject = `[${safeTopic}] from ${safeName}`;
  const lines = [
    form.message.trim() || "Hi Lucky, I'd like to get in touch.",
    "",
    "---",
    `Name: ${safeName}`,
    `Email: ${form.email.trim().replace(/[\r\n\0]+/g, " ") || "Not provided"}`,
    `Topic: ${safeTopic}`,
  ];
  const body = lines.join("\n");
  return {
    subject,
    body,
    copyText: `To: ${profile.email}\nSubject: ${subject}\n\n${body}`,
    mailtoHref: buildMailtoHref(profile.email, { subject, body }),
    gmailHref: buildGmailComposeHref(profile.email, { subject, body }),
  };
}

export default function Contact() {
  const [form, setForm] = useState(loadDraft);
  const [status, setStatus] = useState({ type: "idle", text: "", fallback: false });
  const [backendOffline, setBackendOffline] = useState(() => !apiClient.getStatus().available);
  const [copiedFallback, setCopiedFallback] = useState(false);
  const inFlightRef = useRef(false);
  const wasOfflineRef = useRef(backendOffline);

  useEffect(() => {
    saveDraft(form);
  }, [form]);

  useEffect(() => {
    return apiClient.subscribeStatus((snapshot) => {
      const offline = !snapshot.available;
      setBackendOffline(offline);
      if (wasOfflineRef.current && !offline) {
        setStatus((prev) =>
          prev.type === "error" && prev.fallback
            ? {
                type: "info",
                text: "Connection restored — you can submit the form directly now.",
                fallback: false,
              }
            : prev
        );
      }
      wasOfflineRef.current = offline;
    });
  }, []);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const start = (k) =>
    setForm((f) => ({
      ...f,
      inquiryType: k,
      message: !f.message || Object.values(STARTERS).includes(f.message) ? STARTERS[k] : f.message,
    }));

  const onSubmit = async (e) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setStatus({ type: "loading", text: "", fallback: false });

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
      const res = await apiClient.post("/api/contact", payload, {
        timeoutMs: API_CONFIG.timeoutMs,
        retries: 0,
      });

      const isConfirmedSuccess =
        res.ok &&
        res.data !== null &&
        typeof res.data === "object" &&
        !Array.isArray(res.data) &&
        res.data.ok === true;

      if (!isConfirmedSuccess) {
        const unexpectedOk = res.ok && !isConfirmedSuccess;
        const unavailable = Boolean(res.isUnavailable || res.isSuspended || unexpectedOk);
        const msg = res.isSuspended
          ? `Your message was not submitted because the contact service is temporarily unavailable. Your draft is saved below — please send it directly to ${profile.email}.`
          : unavailable
          ? `Your message was not submitted because the contact service is temporarily offline or returned an unexpected response. Your draft is saved below — please send it directly to ${profile.email}.`
          : res.error || `Your message was not submitted. Please email me at ${profile.email}.`;

        setStatus({
          type: "error",
          text: msg,
          fallback: unavailable,
        });
        return;
      }

      // Optional EmailJS notification if configured in environment (never fails a confirmed save)
      const serviceId = import.meta.env.VITE_APP_EMAILJS_SERVICE_ID;
      const templateId = import.meta.env.VITE_APP_EMAILJS_TEMPLATE_ID;
      const publicKey = import.meta.env.VITE_APP_EMAILJS_PUBLIC_KEY;
      if (serviceId && templateId && publicKey && typeof emailjs?.send === "function") {
        try {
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
        } catch {
          // Optional secondary notification failure must never mask a confirmed backend save.
        }
      }

      clearDraft();
      setStatus({ type: "success", text: "Message received! I'll get back to you soon.", fallback: false });
      setForm(EMPTY_FORM);
      trackInteraction("contact_submit", "/contact", { inquiryType: payload.inquiryType });
    } catch {
      setStatus({
        type: "error",
        text: `Network error. Your message is saved below — please email me at ${profile.email}.`,
        fallback: true,
      });
    } finally {
      inFlightRef.current = false;
    }
  };

  const directLinks = buildDirectEmailLinks(form);
  const showFallback = status.fallback || backendOffline;

  const copyFallbackMessage = async () => {
    try {
      await navigator.clipboard.writeText(directLinks.copyText);
      setCopiedFallback(true);
      setTimeout(() => setCopiedFallback(false), 1800);
    } catch {
      setCopiedFallback(false);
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

            {showFallback && (
              <div
                role="region"
                aria-label="Direct email fallback"
                className="rounded-xl border border-line bg-bg/75 p-4 text-sm text-muted"
              >
                <p className="text-ink/90">
                  Message not submitted yet — your draft is preserved locally. Send it directly to{" "}
                  <span className="font-mono text-brand-soft">{profile.email}</span> or copy it below.
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <a href={directLinks.mailtoHref} className="btn !px-4 !py-2 text-xs">
                    <Mail /> Open email app
                  </a>
                  <a
                    href={directLinks.gmailHref}
                    target="_blank"
                    rel="noreferrer"
                    className="btn !px-4 !py-2 text-xs"
                  >
                    <Mail /> Open in Gmail
                  </a>
                  <button type="button" onClick={copyFallbackMessage} className="btn !px-4 !py-2 text-xs">
                    {copiedFallback ? "Copied ✓" : "Copy message"}
                  </button>
                </div>
              </div>
            )}
          </form>
        </Reveal>
      </div>
    </Section>
  );
}
