import "./env.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "../../dist");
const port = Number(process.env.PORT || 3001);

const host = process.env.HOST || "0.0.0.0";
const app = createApp(fs.existsSync(distDir) ? distDir : null);

app.listen(port, host, () => {
  console.log(`Portfolio backend listening on http://${host}:${port}`);
});
