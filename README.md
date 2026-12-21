<div align="center">

<img src="docs/banner.png" alt="Lucky Verma – Full Stack Engineer Portfolio" width="100%" />

# Lucky Verma — Full Stack Engineer Portfolio

**Full-stack developer portfolio** featuring an interactive 3D WebGL spatial centerpiece, flagship systems & AI/ML case studies, PostgreSQL visitor footprint analytics, and a protected inquiries console.

[Live site](https://lucky-portfolio-main.onrender.com) · [LinkedIn](https://www.linkedin.com/in/lucky-verma-886547307/) · [GitHub](https://github.com/Luckyverma04)

![React](https://img.shields.io/badge/React_18-20232A?logo=react&logoColor=61DAFB)
![Three.js](https://img.shields.io/badge/Three.js-000000?logo=threedotjs&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-06B6D4?logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite_6-646CFF?logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)

</div>

---

## Screenshots

| Hero (3D KineticCore) | Capabilities (3D Architecture Stack) |
|---|---|
| ![Home](docs/screenshots/home.png) | ![What I do](docs/screenshots/what-i-do.png) |

| Selected Builds (Projects) | Career & Impact (Full Stack Engineer) |
|---|---|
| ![Projects](docs/screenshots/projects.png) | ![Experience](docs/screenshots/experience.png) |

| About | Contact |
|---|---|
| ![About](docs/screenshots/about.png) | ![Contact](docs/screenshots/contact.png) |

### Private Footprint & Inquiries Console

![Admin Footprint Dashboard](docs/screenshots/admin-dashboard.png)

---

## Highlights

- **Spatial 3D Scenes (No External Models):** Procedural `KineticCore` (smoked-glass & geodesic prism with orbital telemetry rings) and 3-tier `ArchitectureStack` built with React Three Fiber, Three.js, and Drei.
- **Flagship Case Studies:**
  - **Background Verification Software** — MERN + Python FastAPI (`BGE-M3`) candidate discovery and human-in-the-loop review dashboard.
  - **ScriptForge Studio** — Two-step Gemini video-to-screenplay pipeline on Cloud Run & Cloud Tasks with Google Drive streaming, video-synced editor, accuracy diffing, and `.docx` export.
  - **PulseMail** — Bulk email, multi-step sequencing, and deliverability autopilot built with React, TypeScript, Express, PostgreSQL (Prisma), and Redis/BullMQ.
  - **ContextVault AI**, **LORE Website**, **StayNearEV**, **Mergx**, **ML Journey**, and more.
- **Experience Timeline:** **Full Stack Engineer** at **Trazoo Global LLP** (`Jan 2026 – Present`), detailing the B2B lead CRM lifecycle and platform engineering.
- **Visitor Footprint Analytics (`backend/` + PostgreSQL):** Automatically tracks anonymous hashed visitor sessions, total & per-page dwell time (`sendBeacon` + `keepalive`), section dwell, project clicks, UTM/referrers, device/OS/browser, and geo headers.
- **Stealth Admin Console & Contact Inbox:** Discreet geometric mark in the footer opens `/admin/login` (protected by `httpOnly` JWT cookies), unlocking charts, multi-dimensional filters, page-by-page visitor journeys, and the PostgreSQL-backed **Contact Inquiries** inbox.
- **Owner Traffic Exclusion:** Automatically ignores your browser on admin login, supports `?notrack=1` / `?track=1` URL flags and a one-click **"Ignore This Browser"** toggle in the dashboard, and tags inquiries sent from `OWNER_EMAIL` as owner tests.

---

## Tech Stack

- **Frontend:** React 18, Vite 6, Tailwind CSS 3, React Router 6, Three.js, React Three Fiber, Drei, EmailJS (optional secondary alert)
- **Backend & Database:** Node.js, Express 5, Prisma ORM (`backend/prisma/schema.prisma`), PostgreSQL (Neon / Supabase / Render), JWT (`httpOnly` cookies)
- **Deployment:** Vercel (`vercel.json` + `api/index.js`) or Render (`render.yaml` + `backend/src/index.js`)

---

## Environment Variables (`.env`)

Copy `.env.example` to `.env` in the project root:

```env
DATABASE_URL="postgresql://user:password@host:5432/lucky_portfolio?sslmode=require"
ADMIN_PASSWORD="your-strong-admin-password"
JWT_SECRET="your-64-char-random-secret"
OWNER_EMAIL="lv001490@gmail.com"
PORT=3001

# Optional EmailJS fallback notifications
VITE_APP_EMAILJS_SERVICE_ID=
VITE_APP_EMAILJS_TEMPLATE_ID=
VITE_APP_EMAILJS_PUBLIC_KEY=
```

---

## Run Locally

```bash
# 1. Install dependencies (runs prisma generate via postinstall)
npm install

# 2. Push Prisma schema to PostgreSQL
npx prisma db push
# (Or apply versioned SQL migrations in production: npx prisma migrate deploy)

# 3. Start backend API (http://localhost:3001) and Vite frontend (http://localhost:5173)
npm run dev:api
npm run dev
```

For a single production build & server run:

```bash
npm run build
npm start        # Serves ./dist and /api/* on http://localhost:3001
```

---

## Project Structure

```text
api/                  Vercel serverless entrypoint -> backend/src/app.js
backend/
  prisma/             Prisma schema & SQL migrations (visitor_sessions, page_views, interaction_events, contact_messages)
  src/
    env.js            Explicit root .env loader
    db.js             Lazy PrismaClient singleton
    auth.js           JWT signing/verification, cookies & requireAdmin middleware
    ua.js             User-Agent parser, proxy geo headers & HMAC hashing
    app.js            Express routes (/api/track/*, /api/contact, /api/admin/*)
    index.js          Standalone Node server serving ./dist + /api/*
src/
  components/         Navbar, Hero, WhatIDo, ProjectCard, Experience, About, TechStack, Contact, Footer
  pages/              Home, ProjectsPage, ProjectDetail, ExperiencePage, AboutPage, ContactPage, AdminLogin, AdminDashboard
  three/              HeroScene (KineticCore), DeskScene (ArchitectureStack), TechBalls, LazyCanvas
  lib/                tracker.js (footprint tracking + owner exclusion), ready.js
  data/               content.js (projects, experience, skills), projects.js, gallery.js
  assets/gallery/     Project screenshots & diagrams auto-loaded per slug
public/               favicon.svg, og.png, profile.jpg, robots.txt, sitemap.xml
docs/                 README banner and live UI screenshots
```

---

## Add Project Images & Edit Content

- **Content:** Edit projects, experience, skills, and profile links in `src/data/content.js`.
- **Screenshots:** Drop `.webp`, `.jpg`, `.png`, or `.svg` files into `src/assets/gallery/<project-slug>/` ordered `01-...`, `02-...`, etc. `src/data/gallery.js` picks them up automatically.
- **Profile Photo:** Save at `public/profile.jpg` (4:5 portrait) to display in the About section.

---

## Image Links

| Image | Link |
|---|---|
| Banner | https://raw.githubusercontent.com/Luckyverma04/Lucky-Portfolio/main/docs/banner.png |
| Home – 3D KineticCore Hero | https://raw.githubusercontent.com/Luckyverma04/Lucky-Portfolio/main/docs/screenshots/home.png |
| Capabilities – 3D Architecture Stack | https://raw.githubusercontent.com/Luckyverma04/Lucky-Portfolio/main/docs/screenshots/what-i-do.png |
| Projects – Selected Builds | https://raw.githubusercontent.com/Luckyverma04/Lucky-Portfolio/main/docs/screenshots/projects.png |
| Career & Impact | https://raw.githubusercontent.com/Luckyverma04/Lucky-Portfolio/main/docs/screenshots/experience.png |
| About | https://raw.githubusercontent.com/Luckyverma04/Lucky-Portfolio/main/docs/screenshots/about.png |
| Contact | https://raw.githubusercontent.com/Luckyverma04/Lucky-Portfolio/main/docs/screenshots/contact.png |
| Admin Footprint Dashboard | https://raw.githubusercontent.com/Luckyverma04/Lucky-Portfolio/main/docs/screenshots/admin-dashboard.png |

<div align="center">

Built by **[Lucky Verma](https://github.com/Luckyverma04)**

</div>
