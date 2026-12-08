import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cwdEnv = path.resolve(process.cwd(), ".env");
const rootEnv = path.resolve(__dirname, "../../.env");

// Load root .env explicitly regardless of where Node was launched from
dotenv.config({ path: cwdEnv });
if (rootEnv !== cwdEnv) {
  dotenv.config({ path: rootEnv });
}
