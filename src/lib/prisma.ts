import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  anggoPrisma: PrismaClient | undefined;
};

export function getPrismaClient(): PrismaClient | null {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || connectionString.trim().length === 0) {
    return null;
  }
  if (!globalForPrisma.anggoPrisma) {
    const adapter = new PrismaPg({ connectionString });
    globalForPrisma.anggoPrisma = new PrismaClient({ adapter });
  }
  return globalForPrisma.anggoPrisma;
}

