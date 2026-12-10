import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
export const db = new PrismaClient({
  adapter: new PrismaPg(
    {
      connectionString: process.env.DATABASE_URL,
      ...(process.env.AIMEE_PRIVATE_SCHEMA === "true" ? { max: 4 } : {}),
    },
    { schema: process.env.AIMEE_PRIVATE_SCHEMA === "true" ? "aimee" : "public" },
  ),
});
