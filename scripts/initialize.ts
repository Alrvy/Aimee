import { schoolDefaults } from "../packages/types/school-defaults";
import { db } from "../packages/config/db";
import { hash } from "bcryptjs";
import { z } from "zod";
async function run() {
  if (process.env.DEMO_MODE === "true") throw Error("Use db:seed for demo");
  await db.$transaction(async (t) => {
    await t.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(48712012)`;
    if (await t.organization.count()) {
      if (process.argv.includes("--if-empty")) return;
      throw Error("Requires an empty, migrated database");
    }
    const email = z
      .email()
      .parse(process.env.INITIAL_ADMIN_EMAIL)
      .toLowerCase();
    const password = z
      .string()
      .min(14)
      .max(72)
      .parse(process.env.INITIAL_ADMIN_PASSWORD);

    const org = await t.organization.create({
      data: {
        ...schoolDefaults,
        settings: { locale: "fr", currency: "XOF", timezone: "Africa/Bamako" },
      },
    });
    await t.user.create({
      data: {
        name: "Administration Aimée",
        email,
        role: "admin",
        hash: await hash(password, 12),
        orgId: org.id,
        mustChange: true,
      },
    });
    const today = new Date();
    const year = today.getUTCFullYear() - (today.getUTCMonth() < 8 ? 1 : 0);
    await t.academicYear.create({
      data: { active: true, name: year + " – " + (year + 1), orgId: org.id },
    });
    await t.gradeLevel.create({ data: { name: "Crèche", cycle: "Crèche" } });
    for (let i = 0; i < 12; i++)
      await t.gradeLevel.create({
        data: {
          name:
            ["Petite section", "Moyenne section", "Grande section"][i] ||
            i - 2 + (i === 3 ? "re" : "e") + " année",
          cycle: i < 3 ? "Maternelle" : i < 9 ? "Primaire" : "Collège",
          fee: 0,
        },
      });
  });
}
run().finally(() => db.$disconnect());
