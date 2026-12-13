import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Neon's pooled connection runs through PgBouncer. pgbouncer=true stops Prisma from
// caching prepared statements on shared connections, which otherwise break with
// "cached plan must not change result type" after a database column changes.
function databaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url || url.includes("pgbouncer=")) return url;
  return url + (url.includes("?") ? "&" : "?") + "pgbouncer=true";
}

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ datasourceUrl: databaseUrl() });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
