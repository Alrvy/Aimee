import { schoolDefaults } from "../packages/types/school-defaults";
import { db } from "../packages/config/db";
import { hash } from "bcryptjs";
import { randomUUID } from "node:crypto";
async function main() {
  if (
    process.env.DEMO_MODE !== "true" ||
    process.env.NODE_ENV === "production" ||
    !process.env.DEMO_PASSWORD
  )
    throw Error("Activate local demonstration first");
  const pwd = await hash(process.env.DEMO_PASSWORD, 12);
  await db.$transaction(
    async (t) => {
      if (await t.organization.count()) return;
      const now = new Date();
      const start =
        now.getUTCMonth() < 8 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
      const org = await t.organization.create({
        data: {
          ...schoolDefaults,
          settings: {
            locale: "fr",
            currency: "XOF",
            timezone: "Africa/Bamako",
          },
        },
      });
      const year = await t.academicYear.create({
        data: {
          name: start + " – " + (start + 1),
          active: true,
          orgId: org.id,
        },
      });
      const periods = [];
      for (let i = 0; i < 3; i++)
        periods.push(
          await t.academicPeriod.create({
            data: {
              name: "Trimestre " + (i + 1),
              yearId: year.id,
              start: new Date(Date.UTC(start, 8 + i * 4, 1)),
              end: new Date(Date.UTC(start, 12 + i * 4, 0, 23, 59, 59)),
            },
          }),
        );
      const users: Record<string, string> = {};
      for (const [role, name] of Object.entries({
        admin: "Aminata Diallo",
        director: "Moussa Traoré",
        secretary: "Fatou Samaké",
        accountant: "Oumar Diarra",
        supervisor: "Awa Keïta",
        teacher: "Mariam Koné",
        student: "Inès Coulibaly",
        parent: "Assa Coulibaly",
        parent2: "Binta Sow",
        teacher2: "Ibrahim Dembélé",
      })) {
        const u = await t.user.create({
          data: {
            name,
            role: role.replace("2", ""),
            demo: true,
            mustChange: false,
            email: role + "@demo.aimee.test",
            hash: pwd,
            orgId: org.id,
          },
        });
        users[role] = u.id;
      }
      const first = [
        "Inès",
        "Adam",
        "Salimata",
        "Yaya",
        "Nina",
        "Abdou",
        "Maya",
        "Idriss",
        "Léna",
        "Amadou",
        "Aya",
        "Ilyas",
      ];
      const last = [
        "Coulibaly",
        "Traoré",
        "Diallo",
        "Konaté",
        "Sow",
        "Diarra",
        "Sidibé",
        "Keïta",
        "Maïga",
        "Touré",
        "Koné",
      ];
      await t.gradeLevel.create({ data: { name: "Crèche", cycle: "Crèche" } });
      for (let i = 0; i < 12; i++) {
        const level = await t.gradeLevel.create({
          data: {
            name:
              ["Petite section", "Moyenne section", "Grande section"][i] ||
              i - 2 + (i === 3 ? "re" : "e") + " année",
            cycle: i < 3 ? "Maternelle" : i < 9 ? "Primaire" : "Collège",
            fee: i < 3 ? 25000 : i < 9 ? 45000 : 60000,
          },
        });
        const c = await t.classroom.create({
          data: {
            name: level.name + " A",
            levelId: level.id,
            yearId: year.id,
            capacity: 40,
          },
        });
        const a = await t.teachingAssignment.create({
          data: {
            teacherId: i % 2 ? users.teacher2 : users.teacher,
            classId: c.id,
            subject: i < 3 ? "Éveil" : "Mathématiques",
          },
        });
        await t.timetable.create({
          data: {
            assignmentId: a.id,
            room: "Salle " + (i + 1),
            day: 1 + (i % 5),
            start: 480 + 60 * Math.floor(i / 5),
            end: 540 + 60 * Math.floor(i / 5),
          },
        });
        await t.homework.create({
          data: {
            assignmentId: a.id,
            title:
              i < 3 ? "Les formes et les couleurs" : "Exercices de révision",
            body: "Revoir les activités étudiées en classe.",
            due: new Date(now.getTime() + 604800000),
          },
        });
        for (let j = 0; j < 8 + ((i * 7) % 15); j++) {
          const k = i * 30 + j;
          const at = new Date(now.getTime() - (k % 80) * 86400000 - k * 60000);
          const s = await t.student.create({
            data: {
              matricule: "Aimée-" + String(k + 1).padStart(4, "0"),
              firstName: first[k % 12],
              lastName: last[Math.floor(k / 12) % 11],
              birthDate: new Date(
                Date.UTC(start - 3 - i, Math.floor(k % 12), 1 + (k % 27)),
              ),
              userId: k === 0 ? users.student : null,
              createdAt: at,
            },
          });
          if (k === 0 || k === 30 || k === 31)
            await t.studentParent.create({
              data: {
                parentId: k === 31 ? users.parent2 : users.parent,
                studentId: s.id,
              },
            });
          const e = await t.enrollment.create({
            data: {
              studentId: s.id,
              classId: c.id,
              yearId: year.id,
              createdAt: at,
            },
          });
          const inv = await t.invoice.create({
            data: { enrollmentId: e.id, amount: level.fee },
          });
          if (k % 4 !== 0)
            await t.payment.create({
              data: {
                invoiceId: inv.id,
                amount: k % 3 === 1 ? 10000 : level.fee,
                method: k % 2 ? "Wave" : "Espèces",
                reference: "REC-" + String(k).padStart(5, "0"),
                requestKey: randomUUID(),
                createdAt: at,
              },
            });
          await t.attendance.create({
            data: {
              enrollmentId: e.id,
              date: now.toISOString().slice(0, 10),
              slot: "Journée",
              status:
                k % 14 === 0 ? "absent" : k % 15 === 0 ? "late" : "present",
            },
          });
        }
      }
      for (const [title, body] of [
        [
          "Réunion pédagogique",
          "Les enseignants sont invités à préparer le bilan du trimestre.",
        ],
        [
          "Inscriptions ouvertes",
          "Le secrétariat accueille les familles pour les inscriptions.",
        ],
      ])
        await t.announcement.create({ data: { title, body, orgId: org.id } });
      await t.expense.create({
        data: {
          title: "Fournitures pédagogiques",
          category: "Fournitures",
          yearId: year.id,
          amount: 85000,
        },
      });
    },
    { timeout: 120000 },
  );
}
main().finally(() => db.$disconnect());
