const GH = "https://github.com/Luckyverma04";

export const profile = {
  name: "Lucky Verma",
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
  "I'm a software engineer with a B.Tech in Computer Science. Backend is what I enjoy most: shaping the data, building the API, and thinking through what happens when something goes wrong. I'm comfortable on the React side too, so I can take a feature from the database all the way to the screen.",
  "At Trazoo Global I work on a live B2B gifting platform, mostly the lead and enquiry system the sales team uses. My personal projects include Background Verification Software and ContextVault AI.",
  "I'm early in my career, so I'd rather show the code than talk it up. Every project on the Projects page links to its repo.",
];

export const education = {
  degree: "B.Tech, Computer Science & Engineering",
  school: "Shri Vaishnav Vidyapeeth Vishwavidyalaya, Indore",
};

export const skills = [
  { group: "Backend", items: ["Node.js", "Express.js", "REST APIs", "MongoDB", "Mongoose", "JWT Authentication", "Database Design", "Redis", "BullMQ", "FastAPI"] },
  { group: "Frontend", items: ["React.js", "Next.js", "JavaScript", "TypeScript", "CSS3", "Tailwind CSS", "Axios"] },
  { group: "Programming & CS", items: ["JavaScript", "Java", "C++", "C", "SQL", "Data Structures & Algorithms", "OOP", "DBMS"] },
  {
    group: "Machine Learning & AI",
    ml: true,
    items: ["Python", "Machine Learning", "RAG pipelines", "Model evaluation", "Semantic similarity", "Embeddings (BGE-M3)", "ML service integration"]
  },
  { group: "Tools", items: ["Git", "GitHub", "Postman", "Vite", "Render", "Vercel"] },
];

export const bgv = {
  slug: "background-verification",
  title: "Background Verification Software",
  kicker: "Featured project · Backend + ML",
  status: "In development, not deployed",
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
  "Protected review actions with JWT roles, recorded decisions in audit logs, and wrote automated backend tests."
],
  caveat: "Match scores only help the reviewer decide. They don't prove who someone is, and a person makes the final call.",
  stack: ["Node.js", "Express", "MongoDB", "Mongoose", "Python", "FastAPI", "BGE-M3", "sentence-transformers", "React", "REST APIs", "Cloudinary"],
  code: `${GH}/Background_verification_software`,
};

export const projects = [
  {
    "title": "ContextVault AI",
    "kicker": "Document and media search",
    "slug": "contextvault-ai",
    "ml": true,
    "summary": "Search uploaded documents and recordings, open cited sources, and practice questions generated from the material.",
    "points": [
      "Built resumable uploads with chunk checkpoints and file fingerprint checks. The React client polls background processing jobs for status.",
      "Routed RAG answers through Gemini with local Ollama fallback in automatic mode and kept the embedding provider consistent across each index.",
      "Linked answers to PDF pages and media timestamps so users can open the source at the cited passage or moment.",
      "Generated document-based MCQs, 3D flashcards, and viva questions with AI feedback on submitted answers."
    ],
    "stack": [
      "React",
      "Vite",
      "TypeScript",
      "Tailwind CSS",
      "Python",
      "FastAPI",
      "Gemini",
      "Ollama"
    ],
    "code": "https://github.com/Luckyverma04/ContextVault_AI"
  }
];

export const job = {
  slug: "trazoo",
  role: "Full Stack Engineer (Full-time)",
  company: "Trazoo Global LLP",
  period: "Jan 2025 - Present",
  about: "A B2B corporate gifting and merchandise platform (trazooglobal.com).",
  scriptForge: {
  "url": "https://scriptforge-us.onrender.com/",
  "points": [
    "Dispatched campaigns through BullMQ workers backed by Redis, with SMTP, Amazon SES, and REST email adapters.",
    "Scheduled multi-step follow-ups and stopped active sequences on inbound replies. Enforced Redis send quotas, rate-limited authentication requests, and checked bounce and complaint rates with a deliverability circuit breaker."
  ]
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