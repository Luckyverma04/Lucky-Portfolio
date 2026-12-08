import "./env.js";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

/**
 * Returns a shared PrismaClient instance when DATABASE_URL is configured.
 * Returns null cleanly if DATABASE_URL is missing so builds and unconfigured runs never crash.
 */
export function getDb() {
  if (!process.env.DATABASE_URL) return null;
  if (!globalForPrisma.__portfolioPrisma) {
    globalForPrisma.__portfolioPrisma = new PrismaClient();
  }
  return globalForPrisma.__portfolioPrisma;
}
