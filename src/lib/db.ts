import { PrismaClient } from "@prisma/client";

/**
 * Singleton PrismaClient — évite d'épuiser le pool de connexions
 * lors du rechargement à chaud (hot reload) en développement.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}