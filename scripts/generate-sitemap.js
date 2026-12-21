import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const distDir = path.join(projectRoot, "dist");
const publicDir = path.join(projectRoot, "public");

// Static routes from App.jsx
const staticRoutes = [
  { path: "/", changefreq: "weekly", priority: "1.0" },
  { path: "/about", changefreq: "monthly", priority: "0.8" },
  { path: "/projects", changefreq: "weekly", priority: "0.9" },
  { path: "/experience", changefreq: "monthly", priority: "0.8" },
  { path: "/contact", changefreq: "monthly", priority: "0.7" },
];

// Read projects from src/data/content.js (which has the actual project data)
function getProjectSlugs() {
  try {
    const contentPath = path.join(projectRoot, "src", "data", "content.js");
    const content = fs.readFileSync(contentPath, "utf-8");
    
    // Extract slugs from the content.js file
    // Looking for: slug: "project-name"
    const slugMatches = content.match(/slug:\s*["']([^"']+)["']/g);
    if (slugMatches) {
      const slugs = slugMatches.map(m => m.match(/slug:\s*["']([^"']+)["']/)[1]);
      // Filter out duplicates
      return [...new Set(slugs)];
    }
    return [];
  } catch (error) {
    console.warn("Could not read projects data:", error.message);
    return [];
  }
}

function generateSitemap() {
  const projectSlugs = getProjectSlugs();
  
  const projectRoutes = projectSlugs.map(slug => ({
    path: `/projects/${slug}`,
    changefreq: "monthly",
    priority: "0.7",
  }));

  const allRoutes = [...staticRoutes, ...projectRoutes];

  const baseUrl = (
    process.env.VITE_SITE_URL ||
    process.env.SITE_URL ||
    "https://lucky-portfolio-tau.vercel.app"
  ).trim().replace(/\/+$/, "");
  
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allRoutes.map(route => `  <url>
    <loc>${baseUrl}${route.path}</loc>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`).join("\n")}
</urlset>`;

  // Write to public directory (for dev) and dist directory (for production)
  fs.writeFileSync(path.join(publicDir, "sitemap.xml"), sitemap);
  console.log(`Generated sitemap.xml with ${allRoutes.length} URLs in public/`);

  if (fs.existsSync(distDir)) {
    fs.writeFileSync(path.join(distDir, "sitemap.xml"), sitemap);
    console.log(`Generated sitemap.xml with ${allRoutes.length} URLs in dist/`);
  }
}

generateSitemap();