import { schoolDefaults } from "../../../packages/types/school-defaults";
import { schoolRoles } from "../../../packages/types/permissions";
import { gradingRules } from "../../../packages/types/evaluation";
import type { Prisma, User } from "@prisma/client";
import {
  Controller,
  Body,
  Post,
  Param,
  Req,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { Request } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import { db } from "../../../packages/config/db";
import {
  actor,
  allow,
  atomic,
  audit,
  assigned,
  enrollAccess,
  yearAccess,
  scope,
  management,
  finance,
} from "./access";
import { average, balance } from "../../../packages/utils/school";
import {
  appliedHistoricalCredit,
  historicalSchoolCredits,
  schoolFeeCategories,
} from "./receipt-balance";
const str = z.string().trim().min(1).max(180),
  id = str,
  amount = z.coerce.number().int().positive().max(1000000000);
const date = z.iso.date(),
  roles = z.enum(schoolRoles);
const gradeInput = z.object({
  enrollmentId: id,
  state: z.enum(["scored", "absent", "exempt", "missing", "competency"]),
  score: z.coerce.number().nonnegative().optional(),
  comment: str.optional(),
  acquisition: str.optional(),
});
function invalid(msg: string): never {
  throw new BadRequestException(msg);
}
async function otherAdminAvailable(
  t: Prisma.TransactionClient,
  u: User,
  id: string,
) {
  // Recheck in the serializable transaction, including concurrent removals.
  if (
    !(await t.user.count({
      where: {
        orgId: u.orgId,
        id: { not: id },
        role: "admin",
        active: true,
        deletedAt: null,
      },
    }))
  )
    invalid("Un administrateur actif doit rester disponible");
}
export const enrollmentInput = z.object({
  studentId: id.optional(),
  firstName: str.optional(),
  lastName: str.optional(),
  birthDate: date.optional(),
  contact: str.optional(),
  sex: z.enum(["F", "M"]).optional(),
  address: str.optional(),
  postalCode: str.optional(),
  city: str.optional(),
  classId: id,
  parentId: id.optional(),
  discount: z.coerce.number().int().min(0).default(0),
});
export function studentIdentity(
  u: User,
  firstName: string,
  lastName: string,
  birthDate?: string | null,
): Prisma.StudentWhereInput {
  return {
    enrollments: { some: scope(u) },
    firstName: { equals: firstName, mode: "insensitive" },
    lastName: { equals: lastName, mode: "insensitive" },
    ...(birthDate
      ? { OR: [{ birthDate: new Date(birthDate) }, { birthDate: null }] }
      : {}),
  };
}

export async function enrol(
  t: Prisma.TransactionClient,
  u: User,
  v: z.infer<typeof enrollmentInput>,
) {
  const c = await t.classroom.findUniqueOrThrow({
    where: { id: v.classId, year: { orgId: u.orgId } },
    include: { level: true },
  });
  if (
    c.capacity &&
    (await t.enrollment.count({ where: { classId: c.id, active: true } })) >=
      c.capacity
  )
    invalid("Classe complète");
  const schedule = await t.feeSchedule.findMany({
    where: {
      levelId: c.levelId,
      yearId: c.yearId,
      validated: true,
      category: { in: ["inscription", "scolarite"] },
    },
    orderBy: { due: "asc" },
  });
  const total = schedule.length
    ? schedule.reduce((a, b) => a + b.amount, 0)
    : u.demo
      ? c.level.fee
      : 0;
  if (total > 2147483647) invalid("Total des échéances trop élevé");
  if (v.discount > total) invalid("Remise trop élevée");
  let student = v.studentId
    ? await t.student.findUniqueOrThrow({
        where: { id: v.studentId, enrollments: { some: scope(u) } },
      })
    : null;
  if (!student) {
    if (
      !v.firstName ||
      !v.lastName ||
      (v.birthDate && v.birthDate > new Date().toISOString().slice(0, 10))
    )
      invalid("Vérifiez l’identité et la date de naissance");
    if (
      await t.student.findFirst({
        where: studentIdentity(u, v.firstName, v.lastName, v.birthDate),
      })
    )
      invalid("Dossier existant · utilisez la réinscription");
    student = await t.student.create({
      data: {
        matricule: "AIMEE-" + randomUUID().slice(0, 8).toUpperCase(),
        firstName: v.firstName,
        lastName: v.lastName,
        birthDate: v.birthDate ? new Date(v.birthDate) : null,
        contact: v.contact,
        sex: v.sex,
        address: v.address,
        postalCode: v.postalCode,
        city: v.city,
      },
    });
  }
  if (student.archived) invalid("Dossier archivé");
  if (v.parentId) {
    if (
      !(await t.user.count({
        where: { id: v.parentId, orgId: u.orgId, role: "parent", active: true },
      }))
    )
      invalid("Parent invalide");
    await t.studentParent.upsert({
      where: {
        studentId_parentId: { studentId: student.id, parentId: v.parentId },
      },
      create: { studentId: student.id, parentId: v.parentId },
      update: {},
    });
  }
  const previous = await t.enrollment.findFirst({
    where: { studentId: student.id, yearId: c.yearId, active: true },
  });
  if (previous) invalid("Élève déjà inscrit cette année");
  const e = await t.enrollment.create({
    data: {
      studentId: student.id,
      classId: c.id,
      yearId: c.yearId,
      invoice:
        total > 0
          ? {
              create: {
                amount: total,
                discount: v.discount,
                due: schedule[0]?.due,
                lines: {
                  create: schedule.map((s) => ({
                    title: s.title,
                    category: s.category,
                    amount: s.amount,
                    due: s.due,
                  })),
                },
              },
            }
          : undefined,
    },
  });
  await audit(t, u, "inscription", e.id);
  return e;
}
@Controller()
export class ActionsController {
  @Post("enrollments") async enroll(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, ...management);
    const v = enrollmentInput.parse(body);
    return atomic((t) => enrol(t, u, v));
  }
  @Post("students/:id/edit") async editStudent(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, ...management);
    const v = z
      .object({
        firstName: str,
        lastName: str,
        birthDate: date.nullable().optional(),
        sex: z.enum(["F", "M"]).nullable().optional(),
      })
      .parse(body);
    if (v.birthDate && v.birthDate > new Date().toISOString().slice(0, 10))
      invalid("Vérifiez la date de naissance");
    return atomic(async (t) => {
      const student = await t.student.findUniqueOrThrow({
        where: { id, enrollments: { some: scope(u) } },
        select: { firstName: true, lastName: true, birthDate: true },
      });
      const previousBirthDate = student.birthDate?.toISOString().slice(0, 10);
      const birthDate =
        v.birthDate === undefined ? previousBirthDate : v.birthDate;
      const nameChanged =
        student.firstName.toLowerCase() !== v.firstName.toLowerCase() ||
        student.lastName.toLowerCase() !== v.lastName.toLowerCase();
      let identity: Prisma.StudentWhereInput | undefined;
      if (nameChanged) {
        identity = studentIdentity(u, v.firstName, v.lastName, birthDate);
      } else if (birthDate && birthDate !== previousBirthDate) {
        identity = {
          ...studentIdentity(u, v.firstName, v.lastName),
          birthDate: new Date(birthDate),
        };
      }
      if (
        identity &&
        (await t.student.count({
          where: {
            id: { not: id },
            ...identity,
          },
        }))
      )
        invalid("Un autre dossier porte cette identité");
      await t.student.update({
        where: { id },
        data: {
          firstName: v.firstName,
          lastName: v.lastName,
          birthDate: birthDate ? new Date(birthDate) : null,
          sex: v.sex,
        },
      });
      return audit(t, u, "élève.modification", id);
    });
  }

  @Post("students/:id/delete") async deleteStudent(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    allow(u, ...management);
    return atomic(async (t) => {
      const student = await t.student.findUniqueOrThrow({
        where: { id, enrollments: { some: scope(u), every: scope(u) } },
        select: {
          userId: true,
          _count: { select: { legalGuardians: true, parents: true } },
          enrollments: {
            select: {
              id: true,
              invoice: {
                select: { id: true, _count: { select: { payments: true } } },
              },
              _count: {
                select: {
                  grades: true,
                  reports: true,
                  dailyCare: true,
                  historicalEntries: true,
                  services: true,
                },
              },
            },
          },
        },
      });
      const [enrollment] = student.enrollments;
      if (
        student.enrollments.length !== 1 ||
        student.userId ||
        Object.values(student._count).some(Boolean) ||
        Object.values(enrollment._count).some(Boolean) ||
        enrollment.invoice?._count.payments ||
        (await t.privateFile.count({
          where: { kind: "photo", ownerId: enrollment.id },
        }))
      )
        invalid("Ce dossier est lié à d’autres données. Utilisez l’archivage.");
      if (enrollment.invoice) {
        await t.invoiceLine.deleteMany({
          where: { invoiceId: enrollment.invoice.id },
        });
        await t.invoice.delete({ where: { id: enrollment.invoice.id } });
      }
      await t.attendance.deleteMany({ where: { enrollmentId: enrollment.id } });
      await t.enrollment.delete({ where: { id: enrollment.id } });
      await t.student.delete({ where: { id } });
      return audit(t, u, "élève.suppression", id);
    });
  }

  @Post("students/:id/archive") async archive(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    allow(u, ...management);
    return atomic(async (t) => {
      await t.student.update({
        where: { id, enrollments: { some: scope(u) } },
        data: { archived: true },
      });
      await t.enrollment.updateMany({
        where: { studentId: id, ...scope(u) },
        data: { active: false },
      });
      return audit(t, u, "archivage", id);
    });
  }
  @Post("assessments") async assessment(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "teacher");
    const v = z
      .object({
        title: str,
        assignmentId: id,
        periodId: id,
        scale: z.coerce.number().positive().max(1000),
        weight: z.coerce.number().positive().max(100),
      })
      .parse(body);
    const a = await assigned(u, v.assignmentId);
    if (
      !(await db.classroom.count({
        where: {
          id: a.classId,
          year: { periods: { some: { id: v.periodId } } },
        },
      }))
    )
      invalid("Période incompatible");
    return db.assessment.create({ data: v });
  }
  @Post("grades") async grade(@Req() req: Request, @Body() body: unknown) {
    const u = await actor(req);
    allow(u, "admin", "director", "teacher");
    const { assessmentId, ...entry } = gradeInput
      .extend({ assessmentId: id })
      .parse(body);
    const [saved] = await this.saveGrades(u, assessmentId, [entry]);
    return saved;
  }

  @Post("grades/batch") async gradeBatch(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "teacher");
    const { assessmentId, entries } = z
      .object({
        assessmentId: id,
        entries: z.array(gradeInput).min(1).max(500),
      })
      .parse(body);
    const saved = await this.saveGrades(u, assessmentId, entries);
    return { count: saved.length };
  }

  private saveGrades(
    u: User,
    assessmentId: string,
    entries: z.infer<typeof gradeInput>[],
  ) {
    return atomic(async (t) => {
      const a = await t.assessment.findUniqueOrThrow({
        where: {
          id: assessmentId,
          assignment: { classroom: { year: { orgId: u.orgId } } },
        },
        include: { assignment: true },
      });
      if (u.role === "teacher" && a.assignment.teacherId !== u.id)
        throw new ForbiddenException();
      if (a.status !== "draft") invalid("Évaluation verrouillée");
      const ids = [...new Set(entries.map((entry) => entry.enrollmentId))];
      if (ids.length !== entries.length)
        invalid("Élève sélectionné plusieurs fois");
      if (
        (await t.enrollment.count({
          where: {
            id: { in: ids },
            classId: a.assignment.classId,
            active: true,
          },
        })) !== ids.length
      )
        invalid("Élève hors classe");
      const levels = entries.some((entry) => entry.acquisition)
        ? gradingRules(
            (
              await t.organization.findUniqueOrThrow({
                where: { id: u.orgId },
                select: { settings: true },
              })
            ).settings,
          ).competencies
        : [];
      const saved = [];
      for (const entry of entries) {
        if (
          entry.state === "scored" &&
          (entry.score === undefined || entry.score > a.scale)
        )
          invalid("Note hors barème");
        if (
          entry.state === "competency" &&
          !entry.acquisition &&
          !entry.comment
        )
          invalid("Précisez le niveau acquis");
        if (
          entry.acquisition &&
          (entry.state !== "competency" || !levels.includes(entry.acquisition))
        )
          invalid("Niveau de compétence invalide");
        const data = {
          assessmentId,
          enrollmentId: entry.enrollmentId,
          state: entry.state,
          comment: entry.comment ?? null,
          acquisition:
            entry.state === "competency" ? (entry.acquisition ?? null) : null,
          score: entry.state === "scored" ? entry.score : null,
        };
        const grade = await t.grade.upsert({
          where: {
            assessmentId_enrollmentId: {
              assessmentId,
              enrollmentId: entry.enrollmentId,
            },
          },
          update: data,
          create: data,
        });
        await audit(t, u, "note", grade.id);
        saved.push(grade);
      }
      return saved;
    });
  }
  @Post("assessments/:id/status") async status(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    const next = z
      .object({
        status: z.enum(["submitted", "validated", "published", "draft"]),
      })
      .parse(body).status;
    allow(
      u,
      ...(next === "submitted"
        ? ["admin", "director", "teacher"]
        : ["admin", "director"]),
    );
    return atomic(async (t) => {
      const a = await t.assessment.findUniqueOrThrow({
        where: { id, assignment: { classroom: { year: { orgId: u.orgId } } } },
        include: { assignment: true, grades: true },
      });
      if (u.role === "teacher" && a.assignment.teacherId !== u.id)
        throw new ForbiddenException();
      if (
        {
          draft: "published",
          submitted: "draft",
          validated: "submitted",
          published: "validated",
        }[next] !== a.status ||
        !a.grades.length
      )
        invalid("Transition impossible");
      await t.assessment.update({ where: { id }, data: { status: next } });
      const rules = gradingRules(
        (
          await t.organization.findUniqueOrThrow({
            where: { id: u.orgId },
            select: { settings: true },
          })
        ).settings,
      );
      if (next === "published")
        for (const g of a.grades) {
          const all = await t.grade.findMany({
            where: {
              enrollmentId: g.enrollmentId,
              assessment: { periodId: a.periodId, status: "published" },
            },
            include: { assessment: { include: { assignment: true } } },
          });
          const rows = all.map((r) => ({
            title: r.assessment.title,
            subject: r.assessment.assignment.subject,
            state: r.state,
            score: r.score,
            scale: r.assessment.scale,
            weight: r.assessment.weight,
            comment: r.comment,
            acquisition: r.acquisition,
          }));
          const enrollment = await t.enrollment.findUniqueOrThrow({
            where: { id: g.enrollmentId },
            include: {
              student: true,
              classroom: { include: { level: true, year: true } },
            },
          });
          const period = await t.academicPeriod.findUniqueOrThrow({
            where: { id: a.periodId },
          });
          const records = await t.attendance.findMany({
            where: {
              enrollmentId: g.enrollmentId,
              date: {
                gte: period.start.toISOString().slice(0, 10),
                lte: period.end.toISOString().slice(0, 10),
              },
            },
            select: { status: true },
          });
          const identity = {
            student:
              enrollment.student.firstName + " " + enrollment.student.lastName,
            matricule: enrollment.student.matricule,
            classroom: enrollment.classroom.name,
            cycle: enrollment.classroom.level.cycle,
            year: enrollment.classroom.year.name,
            period: period.name,
          };
          const attendance = {
            total: records.length,
            absent: records.filter((r) => r.status === "absent").length,
            late: records.filter((r) => r.status === "late").length,
          };
          await t.reportCard.create({
            data: {
              enrollmentId: g.enrollmentId,
              periodId: a.periodId,
              snapshot: {
                identity,
                attendance,
                rows,
                average: average(rows, rules.precision),
              },
              revision:
                1 +
                (await t.reportCard.count({
                  where: { enrollmentId: g.enrollmentId, periodId: a.periodId },
                })),
            },
          });
        }
      return audit(t, u, "évaluation." + next, id);
    });
  }
  @Post("attendance") async attendance(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "teacher", "supervisor", "admin", "director");
    const v = z
      .object({
        enrollmentId: id,
        date,
        slot: str,
        status: z.enum(["present", "absent", "late"]),
        reason: z.string().max(500).optional(),
      })
      .parse(body);
    await enrollAccess(u, v.enrollmentId);
    return atomic(async (t) => {
      const a = await t.attendance.upsert({
        where: {
          enrollmentId_date_slot: {
            enrollmentId: v.enrollmentId,
            date: v.date,
            slot: v.slot,
          },
        },
        create: v,
        update: v,
      });
      await audit(t, u, "présence", a.id);
      return a;
    });
  }
  @Post("attendance/:id/delete") async deleteAttendance(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    allow(u, "teacher", "supervisor", "admin", "director");
    return atomic(async (t) => {
      const removed = await t.attendance.deleteMany({
        where: { id, enrollment: scope(u) },
      });
      if (!removed.count) throw new ForbiddenException("Pointage inaccessible");
      return audit(t, u, "présence.suppression", id);
    });
  }
  @Post("payments") async pay(@Req() req: Request, @Body() body: unknown) {
    const u = await actor(req);
    allow(u, "admin", "director", "accountant");
    const v = z
      .object({
        invoiceId: id.optional(),
        enrollmentId: id.optional(),
        mealLineId: id.optional(),
        amount,
        payer: z.string().trim().min(1).max(120).optional(),
        advance: z.enum(["true", "false"]).optional(),
        method: z.enum([
          "Espèces",
          "Orange Money",
          "Wave",
          "Moov Money",
          "Virement",
          "Autre",
        ]),
        requestKey: z.uuid(),
      })
      .refine(
        (value) => Boolean(value.invoiceId) !== Boolean(value.enrollmentId),
        {
          message: "Sélectionnez un élève ou une facture",
        },
      )
      .parse(body);
    return atomic(async (t) => {
      const old = await t.payment.findUnique({
        where: { requestKey: v.requestKey, invoice: { enrollment: scope(u) } },
        include: {
          invoice: { select: { enrollmentId: true } },
          allocations: true,
        },
      });
      if (old) {
        if (
          (v.invoiceId
            ? old.invoiceId !== v.invoiceId
            : old.invoice.enrollmentId !== v.enrollmentId) ||
          (v.mealLineId &&
            !old.allocations.some(
              (allocation) =>
                allocation.invoiceLineId === v.mealLineId &&
                allocation.amount === v.amount,
            )) ||
          old.amount !== v.amount ||
          old.method !== v.method ||
          old.payer !== (v.payer ?? null)
        )
          invalid("Clé déjà utilisée");
        return old;
      }

      // The receipt picker uses the enrollment, including dossiers imported
      // before the validated fee schedule existed. Keep invoiceId compatibility.
      let invoiceId = v.invoiceId;
      if (!invoiceId) {
        const enrollment = await t.enrollment.findFirstOrThrow({
          where: {
            id: v.enrollmentId,
            active: true,
            student: { archived: false },
            classroom: { year: { orgId: u.orgId } },
          },
          include: { classroom: true, invoice: true },
        });
        if (enrollment.invoice) {
          invoiceId = enrollment.invoice.id;
        } else {
          const sameYear = {
            studentId: enrollment.studentId,
            yearId: enrollment.yearId,
            classroom: { year: { orgId: u.orgId } },
          };
          // A transfer or duplicate active enrollment must be reconciled
          // explicitly rather than creating a second annual invoice.
          const other = await t.enrollment.count({
            where: {
              ...sameYear,
              id: { not: enrollment.id },
              OR: [{ active: true }, { invoice: { isNot: null } }],
            },
          });
          if (other)
            invalid(
              "Vérifiez les inscriptions et factures de cet élève avant encaissement",
            );
          const schedule = await t.feeSchedule.findMany({
            where: {
              yearId: enrollment.yearId,
              levelId: enrollment.classroom.levelId,
              validated: true,
              category: { in: schoolFeeCategories },
            },
            orderBy: [{ due: "asc" }, { id: "asc" }],
          });
          const total = schedule.reduce((sum, item) => sum + item.amount, 0);
          if (total <= 0) invalid("Aucun tarif scolaire validé pour cet élève");
          if (total > 2147483647) invalid("Total des échéances trop élevé");
          const created = await t.invoice.create({
            data: {
              enrollmentId: enrollment.id,
              amount: total,
              reconcileHistorical: true,
              due: schedule[0].due,
              lines: {
                create: schedule.map(({ title, category, amount, due }) => ({
                  title,
                  category,
                  amount,
                  due,
                })),
              },
            },
          });
          invoiceId = created.id;
          await audit(t, u, "facture.régularisation", created.id);
        }
      }
      const inv = await t.invoice.findUniqueOrThrow({
        where: { id: invoiceId, enrollment: scope(u) },
        include: {
          enrollment: { select: { studentId: true, yearId: true } },
          payments: true,
          lines: {
            orderBy: [{ due: "asc" }, { id: "asc" }],
            include: { allocations: true },
          },
        },
      });
      const credits = inv.reconcileHistorical
        ? await historicalSchoolCredits(t, u.orgId, inv.enrollment.yearId, [
            inv.enrollment.studentId,
          ])
        : new Map<string, number>();
      const historical = appliedHistoricalCredit(
        inv,
        credits.get(inv.enrollment.studentId) ?? 0,
      );
      const due = Math.max(0, balance(inv) - historical);
      const mealLine = v.mealLineId
        ? inv.lines.find(
            (line) => line.id === v.mealLineId && line.category === "cantine",
          )
        : undefined;
      if (v.mealLineId) {
        if (!mealLine) invalid("Échéance de cantine inaccessible");
        const paid = mealLine.allocations.reduce(
          (sum, allocation) => sum + allocation.amount,
          0,
        );
        if (v.amount > Math.min(due, mealLine.amount - paid))
          invalid("Le paiement dépasse le solde de cantine");
      }
      if (v.amount > due && v.advance !== "true")
        invalid("Le paiement dépasse le solde dû");
      const { amount, payer, method, requestKey } = v;
      const p = await t.payment.create({
        data: {
          invoiceId: inv.id,
          amount,
          payer,
          method,
          requestKey,
          reference: "REC-" + randomUUID().toUpperCase(),
        },
      });
      let remaining = Math.min(v.amount, due);
      let untracked =
        inv.payments.reduce((sum, p) => sum + p.amount, 0) -
        inv.lines
          .flatMap((line) => line.allocations)
          .reduce((sum, entry) => sum + entry.amount, 0);
      let historyRemaining = historical;
      for (const line of mealLine ? [mealLine] : inv.lines) {
        if (!remaining) break;
        const alreadyImported = schoolFeeCategories.includes(line.category)
          ? Math.min(historyRemaining, line.amount)
          : 0;
        historyRemaining -= alreadyImported;
        const allocated = line.allocations.reduce(
          (sum, entry) => sum + entry.amount,
          0,
        );
        const open = Math.max(0, line.amount - alreadyImported - allocated);
        const earlier = mealLine ? 0 : Math.min(open, Math.max(0, untracked));
        untracked -= earlier;
        const value = Math.min(remaining, open - earlier);
        if (!value) continue;
        await t.paymentAllocation.create({
          data: { paymentId: p.id, invoiceLineId: line.id, amount: value },
        });
        remaining -= value;
      }
      await audit(t, u, "paiement", p.id);
      return p;
    });
  }
  @Post("payments/:id/reverse") async reverse(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "accountant");
    return atomic(async (t) => {
      const old = await t.payment.findUniqueOrThrow({
        where: { id, invoice: { enrollment: scope(u) } },
        include: { allocations: true },
      });
      if (old.amount <= 0) invalid("Écriture invalide");
      const r = await t.payment.upsert({
        where: { reversalOf: id },
        create: {
          invoiceId: old.invoiceId,
          reversalOf: id,
          amount: -old.amount,
          method: old.method,
          payer: old.payer,
          allocations: {
            create: old.allocations.map(({ invoiceLineId, amount }) => ({
              invoiceLineId,
              amount: -amount,
            })),
          },
          reference: "ANN-" + randomUUID(),
          requestKey: randomUUID(),
        },
        update: {},
      });
      await audit(t, u, "contrepassation", r.id);
      return r;
    });
  }
  @Post("expenses") async expense(@Req() req: Request, @Body() body: unknown) {
    const u = await actor(req);
    allow(u, "admin", "director", "accountant");
    const fields = z.object({ yearId: id, title: str, category: str });
    const v = fields
      .extend({
        eventDate: date,
        quantity: amount,
        unitPrice: z.coerce.number().int().nonnegative().max(1e9),
      })
      .safeParse(body);
    const data = v.success
      ? {
          ...v.data,
          eventDate: new Date(v.data.eventDate),
          amount: v.data.quantity * v.data.unitPrice,
        }
      : u.demo
        ? fields.extend({ amount }).parse(body)
        : (() => {
            throw v.error;
          })();
    if (!Number.isSafeInteger(data.amount) || data.amount > 2147483647)
      invalid("Total de la dépense trop élevé");
    return atomic(async (t) => {
      await yearAccess(u, data.yearId, t);
      const e = await t.expense.create({ data: { ...data, recordedBy: u.id } });
      await audit(t, u, "dépense", e.id);
      return e;
    });
  }
  @Post("attendance/care") async recordCare(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "teacher");
    const v = z
      .object({
        enrollmentId: id,
        date,
        meal: str.optional(),
        rest: str.optional(),
        observation: z.string().trim().min(1).max(1000).optional(),
      })
      .parse(body);
    if (!v.meal && !v.rest && !v.observation)
      invalid("Renseignez le suivi de la journée");
    return atomic(async (t) => {
      await t.enrollment.findFirstOrThrow({
        where: {
          id: v.enrollmentId,
          active: true,
          AND: [
            scope(u),
            {
              classroom: { level: { cycle: { in: ["Crèche", "Maternelle"] } } },
            },
          ],
        },
      });
      const note = await t.dailyCare.upsert({
        where: {
          enrollmentId_date: { enrollmentId: v.enrollmentId, date: v.date },
        },
        create: { ...v, recordedBy: u.id },
        update: {
          meal: v.meal,
          rest: v.rest,
          observation: v.observation,
          recordedBy: u.id,
        },
      });
      await audit(t, u, "suivi.quotidien", note.id);
      return note;
    });
  }
  @Post("finance/services") async addService(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "accountant");
    const v = z.object({ enrollmentId: id, scheduleId: id }).parse(body);
    return atomic(async (t) => {
      const enrollment = await t.enrollment.findFirstOrThrow({
        where: {
          id: v.enrollmentId,
          active: true,
          classroom: { year: { orgId: u.orgId } },
        },
        include: { classroom: true },
      });
      const schedule = await t.feeSchedule.findFirstOrThrow({
        where: {
          id: v.scheduleId,
          yearId: enrollment.yearId,
          levelId: enrollment.classroom.levelId,
          validated: true,
          category: { in: ["cantine", "livres"] },
        },
      });
      const existing = await t.serviceAssignment.findUnique({
        where: { enrollmentId_scheduleId: v },
      });
      if (existing) return existing;
      const invoice = await t.invoice.upsert({
        where: { enrollmentId: enrollment.id },
        create: { enrollmentId: enrollment.id, amount: 0, due: schedule.due },
        update: {},
      });
      if (invoice.amount + schedule.amount > 2147483647)
        invalid("Total des échéances trop élevé");
      await t.invoice.update({
        where: { id: invoice.id },
        data: { amount: { increment: schedule.amount } },
      });
      const line = await t.invoiceLine.create({
        data: {
          invoiceId: invoice.id,
          title: schedule.title,
          category: schedule.category,
          amount: schedule.amount,
          due: schedule.due,
        },
      });
      const entry = await t.serviceAssignment.create({
        data: { ...v, invoiceLineId: line.id },
      });
      await audit(t, u, "service.attribution", entry.id);
      return entry;
    });
  }
  @Post("finance/services/:id/fulfil") async fulfilService(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "accountant");
    return atomic(async (t) => {
      const entry = await t.serviceAssignment.findFirstOrThrow({
        where: { id, enrollment: { classroom: { year: { orgId: u.orgId } } } },
      });
      if (entry.fulfilledAt) return entry;
      const result = await t.serviceAssignment.update({
        where: { id },
        data: { fulfilledAt: new Date() },
      });
      await audit(t, u, "service.remis", id);
      return result;
    });
  }
  @Post("finance/transfers") async transfer(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "accountant");
    const v = z
      .object({
        yearId: id,
        date,
        reason: str,
        person: str,
        destination: str,
        amount,
      })
      .parse(body);
    return atomic(async (t) => {
      await yearAccess(u, v.yearId, t);
      const entry = await t.cashTransfer.create({
        data: { ...v, date: new Date(v.date) },
      });
      await audit(t, u, "versement", entry.id);
      return entry;
    });
  }
  @Post("enrollments/:id/guardians") async addGuardian(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "secretary");
    const v = z
      .object({
        relationship: str,
        firstName: str,
        lastName: str,
        address: str.optional(),
        postalCode: str.optional(),
        municipality: str.optional(),
        homePhone: str.optional(),
        mobilePhone: str.optional(),
        workPhone: str.optional(),
      })
      .parse(body);
    const enrollment = await enrollAccess(u, id);
    return atomic(async (t) => {
      const guardian = await t.legalGuardian.create({
        data: { ...v, studentId: enrollment.studentId },
      });
      await audit(t, u, "responsable.ajout", guardian.id);
      return { id: guardian.id };
    });
  }
  @Post("timetable") async lesson(@Req() req: Request, @Body() body: unknown) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const v = z
      .object({
        assignmentId: id,
        subject: str.optional(),
        room: str,
        day: z.coerce.number().int().min(1).max(7),
        start: z.coerce.number().int().min(0).max(1439),
        end: z.coerce.number().int().min(1).max(1440),
      })
      .parse(body);
    if (v.start >= v.end) invalid("Créneau invalide");
    return atomic(async (t) => {
      const a = await t.teachingAssignment.findUniqueOrThrow({
        where: { id: v.assignmentId, classroom: { year: { orgId: u.orgId } } },
        include: { classroom: true },
      });
      if (
        await t.timetable.count({
          where: {
            day: v.day,
            start: { lt: v.end },
            end: { gt: v.start },
            assignment: { classroom: { yearId: a.classroom.yearId } },
            OR: [
              { room: v.room },
              { assignment: { classId: a.classId } },
              { assignment: { teacherId: a.teacherId } },
            ],
          },
        })
      )
        invalid("Ce créneau est déjà occupé");
      const classSlots = await t.classScheduleSlot.findMany({
        where: {
          classId: a.classId,
          day: v.day,
          start: { lt: v.end },
          end: { gt: v.start },
        },
      });
      if (classSlots.length) {
        const slot = classSlots[0];
        const normalize = (value: string) =>
          value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
        if (
          classSlots.length !== 1 ||
          slot.kind !== "course" ||
          slot.start !== v.start ||
          slot.end !== v.end ||
          normalize(slot.subject) !== normalize(v.subject ?? a.subject)
        )
          invalid("Ce créneau est déjà occupé dans l’emploi du temps de la classe");
        // A matching class slot becomes a real assigned course, atomically.
        await t.classScheduleSlot.delete({ where: { id: slot.id } });
      }
      return t.timetable.create({ data: v });
    });
  }
  @Post("timetable/:id/edit") async editLesson(
    @Req() req: Request,
    @Param("id") lessonId: string,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const v = z.object({
      source: z.enum(["class", "assigned"]),
      assignmentId: id.optional(),
      subject: str,
      room: z.string().trim().max(180).default(""),
      day: z.coerce.number().int().min(1).max(7),
      start: z.coerce.number().int().min(0).max(1439),
      end: z.coerce.number().int().min(1).max(1440),
    }).parse(body);
    if (v.start >= v.end) invalid("Créneau invalide");
    return atomic(async (t) => {
      const orgScope = { year: { orgId: u.orgId } };
      const slot = v.source === "class"
        ? await t.classScheduleSlot.findFirstOrThrow({
            where: { id: lessonId, kind: "course", classroom: orgScope },
            include: { classroom: true },
          })
        : null;
      const existing = v.source === "assigned"
        ? await t.timetable.findFirstOrThrow({
            where: { id: lessonId, assignment: { classroom: orgScope } },
            include: { assignment: { include: { classroom: true } } },
          })
        : null;
      const classroom = slot?.classroom ?? existing?.assignment.classroom;
      if (!classroom) invalid("Cours inaccessible");
      const assignment = v.assignmentId
        ? await t.teachingAssignment.findFirstOrThrow({
            where: { id: v.assignmentId, classId: classroom.id, classroom: orgScope },
          })
        : null;
      if (existing && !assignment) invalid("Sélectionnez un enseignant affecté");
      if (!assignment && v.room) invalid("Sélectionnez un enseignant pour renseigner la salle");

      const teacherWhere = { orgId: u.orgId, active: true, deletedAt: null, role: "teacher" };
      const titulars = assignment ? [] : await t.teachingAssignment.findMany({
        where: { classId: classroom.id, teacher: teacherWhere },
        distinct: ["teacherId"],
        select: { teacherId: true },
      });
      const teacherId = assignment?.teacherId ?? (titulars.length === 1 ? titulars[0].teacherId : undefined);
      const time = { day: v.day, start: { lt: v.end }, end: { gt: v.start } };
      if (await t.timetable.count({
        where: {
          ...time,
          ...(existing ? { id: { not: existing.id } } : {}),
          assignment: { classroom: { yearId: classroom.yearId, ...orgScope } },
          OR: [
            { assignment: { classId: classroom.id } },
            ...(teacherId ? [{ assignment: { teacherId } }] : []),
            ...(v.room ? [{ room: { equals: v.room, mode: "insensitive" as const } }] : []),
          ],
        },
      })) invalid("Ce créneau est déjà occupé (classe, enseignant ou salle)");
      if (await t.classScheduleSlot.count({
        where: {
          ...time,
          ...(slot ? { id: { not: slot.id } } : {}),
          classId: classroom.id,
        },
      })) invalid("Ce créneau est déjà occupé dans l’emploi du temps de la classe");
      // An imported lesson with a unique active titular also reserves that
      // teacher, even before it has been converted to a regular lesson.
      if (teacherId && await t.classScheduleSlot.count({
        where: {
          ...time,
          kind: "course",
          classId: { not: classroom.id },
          classroom: {
            yearId: classroom.yearId,
            ...orgScope,
            assignments: {
              some: { teacherId, teacher: teacherWhere },
              none: { teacherId: { not: teacherId }, teacher: teacherWhere },
            },
          },
        },
      })) invalid("Cet enseignant a déjà un cours à cette heure");

      const fields = { subject: v.subject, day: v.day, start: v.start, end: v.end };
      if (existing && assignment) {
        const result = await t.timetable.update({
          where: { id: existing.id },
          data: { ...fields, assignmentId: assignment.id, room: v.room },
        });
        await audit(t, u, "cours.modification", result.id);
        return result;
      }
      if (!slot) invalid("Cours inaccessible");
      if (assignment) {
        const result = await t.timetable.create({
          data: { ...fields, id: slot.id, assignmentId: assignment.id, room: v.room },
        });
        await t.classScheduleSlot.delete({ where: { id: slot.id } });
        await audit(t, u, "cours.modification", result.id);
        return result;
      }
      const result = await t.classScheduleSlot.update({ where: { id: slot.id }, data: fields });
      await audit(t, u, "cours.modification", result.id);
      return result;
    });
  }
  @Post("timetable/:id/delete") async deleteLesson(
    @Req() req: Request,
    @Param("id") lessonId: string,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const { source } = z.object({ source: z.enum(["class", "assigned"]) }).parse(body);
    return atomic(async (t) => {
      const removed = source === "class"
        ? await t.classScheduleSlot.deleteMany({
            where: { id: lessonId, kind: "course", classroom: { year: { orgId: u.orgId } } },
          })
        : await t.timetable.deleteMany({
            where: { id: lessonId, assignment: { classroom: { year: { orgId: u.orgId } } } },
          });
      if (removed.count !== 1) invalid("Cours inaccessible ou déjà supprimé");
      return audit(t, u, "cours.suppression", lessonId);
    });
  }
  @Post("homework") async homework(@Req() req: Request, @Body() body: unknown) {
    const u = await actor(req);
    allow(u, "teacher", "admin", "director");
    const v = z
      .object({
        assignmentId: id,
        title: str,
        body: z.string().min(1).max(8000),
        due: date,
      })
      .parse(body);
    await assigned(u, v.assignmentId);
    return db.homework.create({ data: { ...v, due: new Date(v.due) } });
  }
  @Post("announcements") async news(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, ...management);
    const v = z
      .object({
        title: str,
        body: z.string().min(1).max(4000),
        classId: id.optional(),
        cycle: str.optional(),
      })
      .parse(body);
    if (v.classId)
      await db.classroom.findUniqueOrThrow({
        where: { id: v.classId, year: { orgId: u.orgId } },
        select: { id: true },
      });
    return db.announcement.create({ data: { ...v, orgId: u.orgId } });
  }
  @Post("announcements/:id/read") async read(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    const n = await db.announcement.findUniqueOrThrow({
      where: { id, orgId: u.orgId },
    });
    if (u.role === "accountant" && (n.classId || n.cycle))
      throw new ForbiddenException();
    if (
      ["teacher", "student", "parent"].includes(u.role) &&
      (n.classId || n.cycle)
    ) {
      if (
        !(await db.enrollment.count({
          where: {
            ...scope(u),
            AND: [
              ...(["student", "parent"].includes(u.role)
                ? [{ active: true, student: { archived: false } }]
                : []),
              {
                classId: n.classId || undefined,
                classroom: { level: { cycle: n.cycle || undefined } },
              },
            ],
          },
        }))
      )
        throw new ForbiddenException();
    }
    return db.notification.upsert({
      where: { announcementId_userId: { announcementId: id, userId: u.id } },
      update: { read: true },
      create: { announcementId: id, userId: u.id, read: true },
    });
  }
  @Post("messages") async message(@Req() req: Request, @Body() body: unknown) {
    const u = await actor(req);
    allow(u, "parent", "admin", "director", "secretary");
    const v = z
      .object({ recipientId: id, body: z.string().trim().min(1).max(2000) })
      .parse(body);
    if (
      !(await db.user.count({
        where: {
          id: v.recipientId,
          orgId: u.orgId,
          active: true,
          role: {
            in: u.role === "parent" ? ["secretary", "director"] : ["parent"],
          },
        },
      }))
    )
      throw new ForbiddenException();
    return db.message.create({ data: { ...v, senderId: u.id } });
  }
  @Post("users") async user(@Req() req: Request, @Body() body: unknown) {
    const u = await actor(req);
    allow(u, "admin");
    const v = z
      .object({
        name: str,
        email: z.email(),
        role: roles,
        directionScope: z.enum(["maternelle", "primaire-college"]).optional(),
        password: z.string().min(12).max(72),
        studentId: id.optional(),
      })
      .parse(body);
    return atomic(async (t) => {
      const account = await t.user.create({
        data: {
          name: v.name,
          email: v.email.toLowerCase(),
          role: v.role,
          directionScope: v.directionScope,
          hash: await hash(v.password, 12),
          orgId: u.orgId,
        },
      });
      if (v.role === "student" && v.studentId) {
        const linked = await t.student.updateMany({
          where: {
            id: v.studentId,
            enrollments: { some: scope(u) },
            OR: [{ userId: null }, { user: { deletedAt: { not: null } } }],
          },
          data: { userId: account.id },
        });
        if (!linked.count)
          invalid("Dossier indisponible ou déjà lié à un compte élève");
      }
      await audit(t, u, "compte.création", account.id);
      return { id: account.id };
    });
  }
  @Post("users/:id/edit") async editUser(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin");
    const v = z
      .object({
        name: str,
        email: z.email().transform((email) => email.toLowerCase()),
      })
      .parse(body);
    return atomic(async (t) => {
      await t.user.update({
        where: { id, orgId: u.orgId, deletedAt: null },
        data: v,
      });
      return audit(t, u, "compte.modification", id);
    });
  }
  @Post("users/:id/delete") async deleteUser(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    allow(u, "admin");
    if (u.id === id) invalid("Suppression du compte courant impossible");
    return atomic(async (t) => {
      await otherAdminAvailable(t, u, id);
      // Keep the author of existing records and free the login address.
      await t.user.update({
        where: { id, orgId: u.orgId, deletedAt: null },
        data: {
          active: false,
          deletedAt: new Date(),
          email: randomUUID() + "@deleted.invalid",
          hash: "!",
        },
      });
      await t.session.deleteMany({ where: { userId: id } });
      return audit(t, u, "compte.suppression", id);
    });
  }
  @Post("users/:id/toggle") async toggle(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    allow(u, "admin");
    if (u.id === id) invalid("Compte courant");
    return atomic(async (t) => {
      const old = await t.user.findUniqueOrThrow({
        where: { id, orgId: u.orgId, deletedAt: null },
      });
      if (old.active) await otherAdminAvailable(t, u, id);
      await t.user.update({ where: { id }, data: { active: !old.active } });
      await t.session.deleteMany({ where: { userId: id } });
      return audit(t, u, "compte.activation", id);
    });
  }
  @Post("settings") async settings(@Req() req: Request, @Body() body: unknown) {
    const u = await actor(req);
    allow(u, "admin", "director");
    return db.organization.update({
      where: { id: u.orgId },
      data: z.object({ name: str, address: str, phone: str }).parse(body),
    });
  }
  @Post("settings/school-card") async setSchoolCard(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const v = z
      .object({ mode: z.enum(["disabled", "individual"]) })
      .parse(body);
    return atomic(async (t) => {
      const org = await t.organization.findUniqueOrThrow({
        where: { id: u.orgId },
      });
      const settings = {
        ...(org.settings as Record<string, string>),
        schoolCard: v.mode,
      };
      await t.organization.update({
        where: { id: u.orgId },
        data: { settings },
      });
      await audit(t, u, "carte.configuration", u.orgId);
      return v;
    });
  }
  @Post("settings/restore-school") async restoreSchool(@Req() req: Request) {
    const u = await actor(req);
    allow(u, "admin", "director");
    return atomic(async (t) => {
      await t.organization.update({
        where: { id: u.orgId },
        data: schoolDefaults,
      });
      return audit(t, u, "établissement.restauration", u.orgId);
    });
  }
  @Post("settings/restore-logo") async restoreLogo(@Req() req: Request) {
    const u = await actor(req);
    allow(u, "admin", "director");
    return atomic(async (t) => {
      await t.organization.update({
        where: { id: u.orgId },
        data: { useOriginalLogo: true },
      });
      return audit(t, u, "logo.restauration", u.orgId);
    });
  }
  @Post("classes/:id/edit") async editClass(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const v = z
      .object({ name: str, levelId: str, capacity: amount.nullish() })
      .parse(body);
    return atomic(async (t) => {
      const cls = await t.classroom.findUniqueOrThrow({
        where: { id, year: { orgId: u.orgId } },
        select: { levelId: true },
      });
      if (
        cls.levelId !== v.levelId &&
        (await t.enrollment.count({ where: { classId: id } }))
      )
        invalid("Une classe avec des inscriptions conserve son niveau");
      if (
        v.capacity != null &&
        v.capacity <
          (await t.enrollment.count({ where: { classId: id, active: true } }))
      )
        invalid("Capacité inférieure à l’effectif actuel");
      await t.classroom.update({ where: { id }, data: v });
      return audit(t, u, "classe.modification", id);
    });
  }
  @Post("classes/:id/delete") async deleteClass(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director");
    return atomic(async (t) => {
      const cls = await t.classroom.findUniqueOrThrow({
        where: { id, year: { orgId: u.orgId } },
        select: {
          _count: {
            select: {
              enrollments: true,
              assignments: true,
              classScheduleSlots: true,
              announcements: true,
            },
          },
        },
      });
      if (Object.values(cls._count).some((count) => count > 0))
        invalid(
          "Cette classe contient des inscriptions, des affectations, un emploi du temps ou des annonces",
        );
      await t.classroom.delete({ where: { id } });
      return audit(t, u, "classe.suppression", id);
    });
  }
  @Post("classes") async classroom(@Req() req: Request, @Body() body: unknown) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const v = z
      .object({
        name: str,
        levelId: id,
        yearId: id,
        capacity: amount.optional(),
      })
      .parse(body);
    await yearAccess(u, v.yearId);
    return db.classroom.create({ data: v });
  }
  @Post("assignments") async assignment(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const v = z
      .object({ teacherId: id, classId: id, subject: str })
      .parse(body);
    if (
      !(await db.user.count({
        where: {
          id: v.teacherId,
          orgId: u.orgId,
          role: "teacher",
          active: true,
        },
      }))
    )
      invalid("Enseignant invalide");
    await db.classroom.findUniqueOrThrow({
      where: { id: v.classId, year: { orgId: u.orgId } },
      select: { id: true },
    });
    return db.teachingAssignment.create({ data: v });
  }
  @Post("settings/fees") async fees(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "accountant");
    const v = z
      .object({
        levelId: id,
        fee: z.coerce.number().int().nonnegative().max(1e9),
      })
      .parse(body);
    return db.gradeLevel.update({
      where: { id: v.levelId },
      data: { fee: v.fee },
    });
  }
  @Post("settings/years") async year(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const v = z.object({ name: str }).parse(body);
    return atomic(async (t) => {
      await t.academicYear.updateMany({
        where: { orgId: u.orgId },
        data: { active: false },
      });
      return t.academicYear.create({
        data: { name: v.name, orgId: u.orgId, active: true },
      });
    });
  }
  @Post("settings/periods") async period(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const v = z
      .object({ name: str, yearId: id, start: date, end: date })
      .parse(body);
    if (v.start > v.end) invalid("Dates invalides");
    await yearAccess(u, v.yearId);
    return db.academicPeriod.create({
      data: {
        ...v,
        start: new Date(v.start),
        end: new Date(v.end + "T23:59:59Z"),
      },
    });
  }
}
