const GH = "https://github.com/Luckyverma04";

export const profile = {
  name: "Lucky Verma",
  title: "Full Stack Engineer",
  location: "Bengaluru, India",
  email: "lv001490@gmail.com",
  github: GH,
  linkedin: "https://www.linkedin.com/in/lucky-verma-886547307/",
  // Put your photo at public/profile.jpg and it shows up in the About section.
  photo: "/profile.jpg",
};

// Opens a Gmail compose window in the browser. A plain mailto: link does nothing when no mail app is set up.
export const mailHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${profile.email}`;

export const about = [
  "I'm a Full Stack Engineer with a B.Tech in Computer Science. I love designing the whole system: clean data models, resilient APIs, background queues, and responsive React interfaces that feel effortless to use.",
  "At Trazoo Global LLP I've worked on a live B2B gifting platform, owning the lead and enquiry workflows, admin and associate dashboards, and backend reliability. Outside work I've shipped ScriptForge Studio (a Gemini video-to-screenplay pipeline on Cloud Run), PulseMail (a PostgreSQL + BullMQ bulk email and deliverability platform), a human-in-the-loop background verification engine with BGE-M3 embeddings, StayNearEV, and the Next.js site for Lore.",
  "I care about clear architecture, predictable failure handling, and code that holds up in production — from database indexes and rate limiters to sub-second interfaces.",
];

export const education = {
  degree: "B.Tech, Computer Science & Engineering",
  school: "Shri Vaishnav Vidyapeeth Vishwavidyalaya, Indore",
};

export const skills = [
  { group: "Backend", items: ["Node.js", "Express.js", "PostgreSQL", "Prisma", "MongoDB", "Mongoose", "Redis", "BullMQ", "FastAPI", "REST APIs", "JWT Authentication"] },
  { group: "Frontend", items: ["React.js", "Next.js", "TypeScript", "JavaScript", "Tailwind CSS", "HTML5", "CSS3", "Axios"] },
  { group: "Programming & CS", items: ["JavaScript", "TypeScript", "Python", "Java", "C++", "SQL", "Data Structures & Algorithms", "System Design"] },
  {
    group: "Machine Learning & AI",
    ml: true,
    items: ["Gemini API", "FastAPI", "BGE-M3", "Semantic similarity", "RAG Pipelines", "CNN fundamentals", "Model evaluation"],
  },
  { group: "Tools & Cloud", items: ["Git", "GitHub", "Docker", "Cloud Run", "Cloud Tasks", "Vite", "Render", "Vercel"] },
];

export const jobPilot = {
  slug: "ai-jobpilot",
  title: "AI JobPilot",
  kicker: "Full-Stack · Job search automation",
  status: "Pinned",
  summary: "AI JobPilot finds openings, scores how well they fit your profile and drafts answers to screening questions. You can preview a filled application before deciding whether to submit it.",
  pipeline: [
    { step: "Discover", detail: "Collect new job listings." },
    { step: "Match", detail: "Score each role against your profile." },
    { step: "Draft", detail: "Generate answers to screening questions." },
    { step: "Review", detail: "Check the completed form in a private preview." },
    { step: "Track", detail: "Follow applications through interviews." },
  ],
  built: [
    "Playwright fills application forms and can pause for approval before submission.",
    "Redis and BullMQ workers handle job syncing, scoring and drafting in the background.",
    "A dashboard tracks applications, interview rates and recurring skill gaps over 7, 30 or 90 days.",
  ],
  noteTitle: "Preview without submitting",
  caveat: "In fill-only mode, JobPilot saves a private preview and closes the browser without sending the application.",
  stack: ["Playwright", "PostgreSQL", "Redis", "BullMQ"],
  code: `${GH}/ai-jobpilot-saas`,
};

export const bgv = {
  noteTitle: "A match is not a verification",
  slug: "background-verification",
  title: "Background Verification Software",
  category: "ai",
  kicker: "Featured · Backend + ML",
  status: "In development",
  summary:
    "A backend and review dashboard that helps a person check a candidate's public online presence. It reads candidates from a Google Sheet, finds public profiles across up to 31 platforms, scores each result with matching rules plus BGE-M3 similarity, and ranks a shortlist for the reviewer to confirm or reject.",
  pipeline: [
    { step: "Import", detail: "Candidates come from a Google Sheet and are reviewed before any search runs." },
    { step: "Discover", detail: "Serper and Tavily search, with per-platform targets and a call budget." },
    { step: "Match", detail: "Name first, then company, education, location and title." },
    { step: "Embed", detail: "BGE-M3 similarity from a small Python FastAPI service." },
    { step: "Review", detail: "A ranked shortlist. A person decides." },
  ],
  built: [
    "Imported candidates from Google Sheets and searched 30+ platforms through Tavily and Serper. Ranked profiles using employer, education, location, and title.",
    "Integrated BGE-M3 embeddings through FastAPI with a rule-based fallback. Retrieved public profile photos for reviewer inspection.",
    "Protected review actions with JWT roles, recorded decisions in audit logs, and wrote automated backend tests.",
  ],
  caveat: "Match scores only help the reviewer decide. They don't prove who someone is, and a person makes the final call.",
  stack: ["Node.js", "Express", "MongoDB", "Mongoose", "Python", "FastAPI", "BGE-M3", "sentence-transformers", "React", "REST APIs", "Cloudinary"],
  code: `${GH}/Background_verification_software`,
};

export const projects = [
  {
    title: "ScriptForge Studio",
    category: "ai",
    kicker: "AI Pipeline · Video to Screenplay",
    slug: "scriptforge-studio",
    ml: true,
    status: "Live deployment · Private repo",
    isPrivate: true,
    summary:
      "Turns raw episode videos into house-format screenplays with Gemini. Features batch uploads to Cloud Storage or Google Drive streaming, async Cloud Tasks job queues, a video-synced script editor, writer accuracy diffing, and formatted .docx exports.",
    pipeline: [
      { step: "Ingest", detail: "Resumable GCS upload or Google Drive folder streaming with automatic episode numbering." },
      { step: "Queue", detail: "Cloud Tasks to Cloud Run jobs (up to 30 min) with automatic Gemini rate-limit retries." },
      { step: "Log", detail: "Pass 1 extracts scene changes, actions, subtitle lines, and speaker confidence." },
      { step: "Draft", detail: "Pass 2 formats EN, Hindi, or Hinglish scripts using a shared per-show cast bible." },
      { step: "QA & Export", detail: "Video-synced editor, writer .docx accuracy diffing, and master screenplay exports." },
    ],
    points: [
      "Two-step Gemini pipeline: Pass 1 extracts a timestamped action, scene, and subtitle log with speaker confidence flags; Pass 2 converts the cached log into house-format scripts in English, Hindi, or Hinglish so re-runs and translations finish in about a minute.",
      "Background execution via Cloud Tasks and Cloud Run (plus a Render + PostgreSQL worker mode) with daily per-user episode quotas, live library progress, and automatic retries on Gemini rate or quota limits.",
      "Per-show cast bible keeps character names consistent across episodes, while Google Docs-style show sharing supports viewer/editor permissions, Google OAuth, and optional domain restrictions.",
      "Video-synced screenplay editor with click-to-seek timestamps, version history with restore and optimistic save conflict warnings, and Courier Prime .docx single or master exports synced to Google Drive.",
      "Automated accuracy checker comparing writer .docx / Google Docs scripts against generated output using both deterministic line-by-line diffing and Gemini semantic scoring.",
    ],
    stack: ["Node.js", "Express 5", "Gemini API", "PostgreSQL", "Cloud Run", "Cloud Tasks", "Cloud Storage", "Firestore", "Google Drive API", "docx"],
    live: "https://scriptforge-us.onrender.com/",
    code: "https://github.com/ankitpatel-dashverse/scriptforge-studio",
  },
  {
    title: "PulseMail",
    category: "fullstack",
    kicker: "Full-Stack · Email & Deliverability Autopilot",
    slug: "pulse-mail-sender",
    status: "Private platform",
    isPrivate: true,
    summary:
      "In-house bulk email, multi-step sequencing, and deliverability autopilot platform built with React, TypeScript, Express, PostgreSQL, and Redis/BullMQ. Supports 15k–192k+ lead dispatches, provider adapters, inbound reply triage, and an automated bounce circuit breaker.",
    pipeline: [
      { step: "Verify", detail: "Async BullMQ pipeline runs syntax, MX, and API checks to quarantine risky leads." },
      { step: "Warm Up", detail: "Daily volume ramp slicing across prioritized segments protects sender reputation." },
      { step: "Sequence", detail: "Multi-step EMAIL & WAIT flows with business-day delays and RFC email threading." },
      { step: "Triage", detail: "Authenticated webhooks and IMAP polling classify POSITIVE, OOO, and UNSUBSCRIBE replies." },
      { step: "Protect", detail: "24-hour bounce (>2%) and complaint (>0.1%) circuit breaker pauses queues automatically." },
    ],
    points: [
      "Chunked BullMQ campaign dispatch materializes large audiences (15k–192k+ leads) in paginated queue.addBulk batches with deterministic job IDs and a reconciliation sweeper to prevent HTTP timeouts and duplicate sends.",
      "Provider-agnostic mail adapters seamlessly switch between SMTP, Brevo, Resend, Infobip (IT WALK), and AWS SES, guarded by Redis hourly/daily rate windows and a strict EMAIL_MODE=sandbox redirect mode.",
      "Multi-step Autopilot sequences chain EMAIL and business-day WAIT steps with full Message-ID / In-Reply-To / References threading and instant auto-stop on reply, bounce, unsubscribe, or complaint.",
      "Inbound reply detection combines Svix/RSA/allowlist webhooks with native TLS/TCP IMAP inbox polling to triage replies and auto-suppress unsubscribes, alongside one-click RFC 8058 unsubscribe headers.",
      "Automated deliverability circuit breaker monitors rolling 24h bounce, complaint, and provider balance thresholds, pausing active queues and warm-ups until an Admin resets them; includes 86 backend unit & integration tests.",
    ],
    stack: ["React", "TypeScript", "Tailwind CSS", "Node.js", "Express", "PostgreSQL", "Prisma", "Redis", "BullMQ", "AWS SES", "Gemini API", "Zod"],
    code: "https://github.com/connectankitpatel1999-ap/pulsemail-email-sender",
  },
  {
    title: "ContextVault AI",
    category: "ai",
    kicker: "AI / ML · Document & Media Search",
    slug: "contextvault-ai",
    ml: true,
    summary: "Search uploaded documents and recordings, open cited sources, and practice questions generated from the material.",
    points: [
      "Built resumable uploads with chunk checkpoints and file fingerprint checks. The React client polls background processing jobs for status.",
      "Routed RAG answers through Gemini with local Ollama fallback in automatic mode and kept the embedding provider consistent across each index.",
      "Linked answers to PDF pages and media timestamps so users can open the source at the cited passage or moment.",
      "Generated document-based MCQs, 3D flashcards, and viva questions with AI feedback on submitted answers.",
    ],
    stack: ["React", "Vite", "TypeScript", "Tailwind CSS", "Python", "FastAPI", "Gemini", "Ollama"],
    code: `${GH}/ContextVault_AI`,
  },
  {
    title: "LORE Website",
    category: "fullstack",
    kicker: "Next.js · Marketing & 3D",
    slug: "lore",
    summary: "A redesign of the website for Lore: Viral Star Bano, an Android app that turns a photo into a share-ready video. Built to be fast and easy for Google and AI assistants to read.",
    points: [
      "Next.js 16 App Router with every page pre-rendered as static HTML, so crawlers get the full text without running JavaScript.",
      "PageSpeed 100 on performance, accessibility, best practices and SEO for the home page on mobile and desktop. Mobile LCP 1.0 s.",
      "JSON-LD for Organization, WebSite, MobileApplication and FAQPage, with the FAQ schema matching the visible text word for word.",
      "3D phone preview in React Three Fiber, loaded only after the first interaction, plus a 3D template wall and GSAP scroll animations.",
      "FAQ written in English and Hinglish. All facts come from the Play Store listing, kept in one file.",
    ],
    stack: ["Next.js", "React 19", "Tailwind CSS v4", "GSAP", "React Three Fiber", "Vercel"],
    live: "https://lore-website-rho.vercel.app",
    code: `${GH}/LORE_Website`,
  },
  {
    title: "StayNearEV",
    category: "fullstack",
    kicker: "Full-Stack · EV Charging Map & Booking",
    slug: "staynearev",
    summary: "Drivers find EV chargers on a map, get directions and book a slot. Owners list their own charger and manage the bookings. Anyone can browse; login is asked only when you book or list.",
    points: [
      "Map view with React Leaflet and OpenStreetMap: StayNearEV stations and public chargers (OpenStreetMap + Open Charge Map API) on one map, sorted by distance from you.",
      "A Directions button on every charger opens the route in Google Maps. Owners drop a map pin when they list a station.",
      "Email at every step, sent through Brevo: OTP verification, welcome, booking received, new-booking alert for the owner, confirmed or rejected, cancelled, and an admin alert on every signup.",
      "Sign in with Google, or email with an OTP code.",
      "Booking flow: slot overlap check (pending bookings count too), a booking-confirmed screen, Upcoming / Active / Past tabs, and a bookings view for station owners.",
      "Profile page with booking stats and name edit. Deleting an account also removes that user's stations and bookings.",
      "Express and MongoDB REST API with JWT, station photos on Cloudinary, and a 3D charger in the hero built with Three.js.",
    ],
    stack: ["React", "React Leaflet", "Three.js", "Node.js", "Express", "MongoDB", "JWT", "Google sign-in", "Brevo", "Cloudinary", "Tailwind"],
    live: "https://staynearevfrontend.onrender.com",
    code: `${GH}/StayNearEvFrontend`,
    backend: `${GH}/StayNearEv`,
  },
  {
    title: "Mergx",
    category: "fullstack",
    kicker: "Web Utility · PDF & Image Tools",
    slug: "mergx",
    summary: "Merge, convert and compress PDF and image files in the browser.",
    points: [
      "Uploads are processed asynchronously, so a large file doesn't freeze the page.",
      "Works across formats with a responsive layout. Deployed on Vercel.",
    ],
    stack: ["React", "Node.js", "File processing"],
    live: "https://imapdf.vercel.app",
    code: `${GH}/minor`,
  },
  {
    title: "React Projects Collection",
    category: "fullstack",
    kicker: "Frontend · 13 Mini Apps",
    slug: "react-projects",
    summary: "Password generator, currency converter, background changer, theme switcher, todo list and more.",
    points: ["My practice repo for hooks, Context API, Redux Toolkit, React Router, Tailwind and Vite."],
    stack: ["React", "Redux Toolkit", "React Router", "Context API"],
    code: `${GH}/React`,
  },
  {
    title: "ML Journey",
    category: "ai",
    kicker: "AI / ML · Notebooks & Face Service",
    slug: "ml-journey",
    ml: true,
    summary: "My day-by-day machine learning notebooks, two mini projects, and a small face-matching service that grew out of them for the BGV project.",
    points: [
      "Data cleaning with pandas and NumPy, then linear regression on a small dataset (Mini Project 1).",
      "Classifiers compared side by side: logistic regression, KNN, decision tree and random forest, scored with precision, recall, F1 and a confusion matrix.",
      "Spam detector (Mini Project 2): four models trained on the same data to see which one holds up.",
      "Scaling and pipelines in scikit-learn, then first neural networks in PyTorch (nn.Sequential on the digits dataset) and image work in OpenCV.",
      "bgv_face_service: a FastAPI endpoint that finds the face in a reference photo and in up to 15 candidate photos (OpenCV YuNet + SFace), scores each pair, and labels it ACCEPT, HUMAN_REVIEW or REJECT. Tested with pytest.",
    ],
    stack: ["Python", "pandas", "NumPy", "scikit-learn", "PyTorch", "OpenCV", "FastAPI", "Jupyter"],
    code: `${GH}/ml-journey`,
  },
  {
    title: "Ultimate Data Science",
    category: "ai",
    kicker: "Data Science · Course Practice",
    slug: "ultimate-data-science",
    ml: true,
    summary: "The practice code I wrote while working through a data science course, kept in one public repo.",
    points: [
      "All the practice code from the course in a single repository. Open the repo to see the topics it covers.",
    ],
    stack: ["Python", "Data science"],
    code: `${GH}/ultimate-data-science`,
  },
];

export const job = {
  slug: "trazoo",
  role: "Full Stack Engineer",
  company: "Trazoo Global LLP",
  period: "Jan 2026 – Present",
  about: "A B2B corporate gifting and merchandise platform (trazooglobal.com).",
  scriptForge: {
    url: "https://scriptforge-us.onrender.com/",
    points: [
      "Dispatched campaigns through BullMQ workers backed by Redis, with SMTP, Amazon SES, and REST email adapters.",
      "Scheduled multi-step follow-ups and stopped active sequences on inbound replies. Enforced Redis send quotas, rate-limited authentication requests, and checked bounce and complaint rates with a deliverability circuit breaker.",
    ],
  },
  companyNote: "The business reports 20+ enterprise clients and 30,000+ kits shipped. Those are company figures, not my results.",
  intro:
    "The part of the platform I care most about is the lead system. Every enquiry is a possible large order, so each one needs an owner, a status and a record of what happened. I built the backend for that and the admin and associate screens that use it.",
  lifecycle: [
    { title: "Capture", detail: "Website enquiries, kit and customisation requests, proposal requests, manual entry or a CSV upload. Each lead records where it came from." },
    { title: "Assign", detail: "An admin assigns a lead to an associate, one at a time or in bulk. That moves it from PENDING to ACTIVE." },
    { title: "Work", detail: "The associate sets the call outcome, marks it a prospect or not, and logs WhatsApp, email or call notes." },
    { title: "Close", detail: "Each lead ends as CONVERTED or NOT_INTERESTED, or stays IN_PROCESS. Every change goes into its history." },
  ],
  points: [
    "Designed the lead model in MongoDB: contact and company details, requirement, quantity, required-by date, budget, source, status, call outcome, assignee, a communication log and an activity history.",
    "Public enquiry endpoint that saves the lead and replies straight away. The customer confirmation and admin notification emails go out in the background, so a slow mail server never blocks the form.",
    "Separate endpoints for kit enquiries, customisation requests (with product, customisation type and logo upload checks) and proposal requests, whose list is admin-only.",
    "Admin side: dashboard totals, a paginated list searchable by name, email, phone and company, an assigned or unassigned filter, manual lead entry, CSV upload and bulk assignment.",
    "Associate side: a 'my leads' view, status updates with a comment, and a communication log for each lead.",
    "JWT-protected routes, and React admin and associate dashboards on top.",
    "Also built the redesigned hero and product range sections, behaviour tracking with anonymous IDs and A/B-tested popups, the SEO setup (useSEO hook, JSON-LD, sitemap, robots.txt), and the Render deployment with a custom domain.",
  ],
  stack: ["React", "Vite", "Tailwind", "Node.js", "Express", "MongoDB", "JWT", "Nodemailer"],
  live: "https://www.trazooglobal.com",
  code: `${GH}/TrazooProductsFrontend`,
  backend: `${GH}/Trazoo-products-backend`,
};
