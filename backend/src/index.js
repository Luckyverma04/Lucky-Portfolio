import "./env.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import app from "./app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "../../dist");
const port = Number(process.env.PORT || 3001);

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: "1y", index: false }));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
    // Don't fall back to index.html for /assets/* - return 404 for missing assets
    if (req.path.startsWith("/assets/")) {
      return res.status(404).send("Not Found");
    }
    res.sendFile(path.join(distDir, "index.html"));
  });
}

app.listen(port, () => {
  console.log(`Portfolio backend listening on http://localhost:${port}`);
});
