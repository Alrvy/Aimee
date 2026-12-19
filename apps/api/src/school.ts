import { can } from "../../../packages/types/permissions";
import { gradingRules } from "../../../packages/types/evaluation";
import {
  BadRequestException,
  Controller,
  Get,
  Query,
  Req,
} from "@nestjs/common";
import { Request } from "express";
import { User, Prisma } from "@prisma/client";
import { z } from "zod";
import {
  actor,
  allow,
  scope,
  family,
  finance,
  management,
  safeUser,
  schoolAudit,
} from "./access";
import { balance } from "../../../packages/utils/school";
import { db } from "../../../packages/config/db";
import { tuitionReport } from "./tuition";
import { appliedHistoricalCredit, historicalSchoolCredits } from "./receipt-balance";
export async function schoolData(
  u: User,
  yearId?: string,
  periodId?: string,
  child?: string,
) {
  const years = await db.academicYear.findMany({
    where: { orgId: u.orgId },
    orderBy: { name: "desc" },
    include: { periods: { orderBy: { start: "asc" } } },
  });
  const year = yearId
    ? years.find((x) => x.id === yearId)
    : years.find((x) => x.active);
  if (!year) throw new BadRequestException("Année indisponible");
  const period = periodId
    ? year.periods.find((x) => x.id === periodId)
    : undefined;
  if (periodId && !period) throw new BadRequestException("Période invalide");
  const academic = can("education", u.role);
  const timetable = can("schedule", u.role);
  const level = { select: { id: true, name: true, cycle: true } } as const;
  const scoped: Prisma.EnrollmentWhereInput = {
    ...scope(u),
    yearId: year.id,
    ...(child ? { studentId: child } : {}),
  };
  const enr = await db.enrollment.findMany({
    where: scoped,
    include: {
      student: {
        select: {
          id: true,
          matricule: true,
          firstName: true,
          lastName: true,
          archived: true,
        },
      },
      classroom: { include: { level } },
    },
    orderBy: { createdAt: "desc" },
  });
  // A minimal financial picker, separate from the accountant's usual
  // invoice-only dossier scope. Never expose these options to other roles.
  const paymentStudents = finance.includes(u.role)
    ? await db.enrollment.findMany({
        where: {
          yearId: year.id,
          active: true,
          student: { archived: false },
          classroom: { year: { orgId: u.orgId } },
        },
        select: {
          id: true,
          student: { select: { firstName: true, lastName: true, matricule: true } },
          classroom: { select: { name: true, levelId: true } },
        },
        orderBy: [
          { student: { lastName: "asc" } },
          { student: { firstName: "asc" } },
          { id: "asc" },
        ],
      })
    : [];
  const restricted = family(u) || u.role === "teacher";
  const classIds = [
    ...new Set(
      enr.filter((e) => e.active && !e.student.archived).map((e) => e.classId),
    ),
  ];
  const classes = await db.classroom.findMany({
    where: {
      yearId: year.id,
      ...(u.role === "teacher"
        ? { assignments: { some: { teacherId: u.id } } }
        : family(u)
          ? { id: { in: classIds } }
          : {}),
    },
    include: { level },
    orderBy: { name: "asc" },
  });
  const assignments = timetable
    ? await db.teachingAssignment.findMany({
        where: {
          classId: { in: classes.map((c) => c.id) },
          ...(u.role === "teacher" ? { teacherId: u.id } : {}),
        },
        include: { teacher: { select: { id: true, name: true } } },
      })
    : [];
  const aIds = assignments.map((a) => a.id);
  const subjectsByAssignment = new Map(
    assignments.map((a) => [a.id, a.subject]),
  );
  const classesByAssignment = new Map(
    assignments.map((a) => [a.id, a.classId]),
  );
  const teachersByAssignment = new Map(
    assignments.map((a) => [a.id, a.teacher]),
  );
  const classScheduleSlots = timetable
    ? await db.classScheduleSlot.findMany({
        where: { classId: { in: classes.map((c) => c.id) } },
      })
    : [];
  // A primary class has one titular teacher. Resolve the real existing
  // assignment only if all its active teaching assignments agree.
  // Never invent a teacher or infer uniqueness from a teacher-scoped query.
  const slotClassIds = [...new Set(classScheduleSlots.map((slot) => slot.classId))];
  const titularAssignments = slotClassIds.length
    ? await db.teachingAssignment.findMany({
        where: {
          classId: { in: slotClassIds },
          teacher: { orgId: u.orgId, active: true, deletedAt: null, role: "teacher" },
        },
        select: { classId: true, teacher: { select: { id: true, name: true } } },
      })
    : [];
  const titulars = new Map<string, Map<string, { id: string; name: string }>>();
  for (const { classId, teacher } of titularAssignments) {
    const teachers = titulars.get(classId) ?? new Map();
    teachers.set(teacher.id, teacher);
    titulars.set(classId, teachers);
  }
  const titular = (classId: string) => {
    const teachers = titulars.get(classId);
    return teachers?.size === 1 ? teachers.values().next().value : undefined;
  };
  const ids = enr.map((e) => e.id);
  const money = finance.includes(u.role) || u.role === "parent";
  const [
    attendance,
    assessments,
    reports,
    invoices,
    expenses,
    lessons,
    homework,
    news,
    staff,
    users,
    audit,
    org,
    messages,
    guardians,
    levels,
  ] = await Promise.all([
    can("attendance", u.role)
      ? db.attendance.findMany({
          where: {
            enrollmentId: { in: ids },
            ...(period
              ? {
                  date: {
                    gte: period.start.toISOString().slice(0, 10),
                    lte: period.end.toISOString().slice(0, 10),
                  },
                }
              : {}),
            ...(u.role === "parent"
              ? { status: { in: ["absent", "late"] } }
              : {}),
          },
          orderBy: [{ date: "desc" }, { updatedAt: "desc" }, { id: "asc" }],
        })
      : [],
    academic
      ? db.assessment.findMany({
          where: {
            ...(family(u)
              ? {
                  status: "published",
                  grades: { some: { enrollmentId: { in: ids } } },
                }
              : { assignmentId: { in: aIds } }),
            ...(period ? { periodId: period.id } : {}),
          },
          include: { grades: { where: { enrollmentId: { in: ids } } } },
          orderBy: { createdAt: "desc" },
        })
      : [],
    academic && can("documents", u.role)
      ? db.reportCard.findMany({
          where: {
            enrollmentId: { in: ids },
            ...(period ? { periodId: period.id } : {}),
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    money
      ? db.invoice.findMany({
          where: { enrollmentId: { in: ids } },
          include: {
            payments: {
              select: {
                id: true,
                createdAt: true,
                amount: true,
                method: true,
                reversalOf: true,
                reference: true,
                invoiceId: true,
              },
              orderBy: { createdAt: "desc" },
            },
            lines: { orderBy: { due: "asc" } },
          },
        })
      : [],
    finance.includes(u.role)
      ? db.expense.findMany({
          where: {
            yearId: year.id,
            ...(period
              ? {
                  OR: [
                    { eventDate: { gte: period.start, lte: period.end } },
                    {
                      eventDate: null,
                      createdAt: { gte: period.start, lte: period.end },
                    },
                  ],
                }
              : {}),
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    db.timetable.findMany({
      where: {
        assignmentId: { in: aIds },
        ...(!["admin", "director"].includes(u.role) ? { published: true } : {}),
      },
      orderBy: [{ day: "asc" }, { start: "asc" }],
    }),
    can("homework", u.role)
      ? db.homework.findMany({
          where: { assignmentId: { in: aIds } },
          orderBy: { due: "asc" },
        })
      : [],
    db.announcement.findMany({
      where: {
        orgId: u.orgId,
        ...(restricted
          ? {
              OR: [
                { classId: null, cycle: null },
                { classId: { in: classes.map((c) => c.id) } },
                {
                  classId: null,
                  cycle: { in: classes.map((c) => c.level.cycle) },
                },
              ],
            }
          : u.role === "accountant"
            ? { classId: null, cycle: null }
            : {}),
      },
      include: {
        notifications: { where: { userId: u.id }, select: { read: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    management.includes(u.role)
      ? db.user.findMany({
          where: {
            orgId: u.orgId,
            deletedAt: null,
            role: { notIn: ["student", "parent"] },
          },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            active: true,
          },
        })
      : [],
    u.role === "admin"
      ? db.user.findMany({
          where: { orgId: u.orgId, deletedAt: null },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            active: true,
          },
        })
      : [],
    u.role === "admin" ? schoolAudit(u) : [],
    db.organization.findUniqueOrThrow({
      where: { id: u.orgId },
      select: {
        id: true,
        name: true,
        address: true,
        phone: true,
        useOriginalLogo: true,
      },
    }),
    can("messages", u.role)
      ? db.message.findMany({
          where: { OR: [{ senderId: u.id }, { recipientId: u.id }] },
          include: {
            sender: { select: { name: true } },
            recipient: { select: { name: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    management.includes(u.role)
      ? db.user.findMany({
          where: { orgId: u.orgId, role: "parent", active: true },
          select: { id: true, name: true },
        })
      : [],
    finance.includes(u.role) || management.includes(u.role)
      ? db.gradeLevel.findMany({
          orderBy: { createdAt: "asc" },
        })
      : [],
  ]);
  const dailyCare = ["admin", "director", "teacher", "parent"].includes(u.role)
    ? await db.dailyCare.findMany({
        where: {
          enrollmentId: { in: ids },
          ...(period
            ? {
                date: {
                  gte: period.start.toISOString().slice(0, 10),
                  lte: period.end.toISOString().slice(0, 10),
                },
              }
            : {}),
        },
        select: {
          id: true,
          enrollmentId: true,
          date: true,
          meal: true,
          rest: true,
          observation: true,
        },
        orderBy: { date: "desc" },
      })
    : [];
  const [historicalBatches, historicalEntries] = await Promise.all([
    finance.includes(u.role)
      ? db.historicalFinanceBatch.findMany({
          where: { yearId: year.id },
          select: {
            id: true,
            source: true,
            createdAt: true,
            reversedAt: true,
            rows: { select: { category: true, amount: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    finance.includes(u.role)
      ? db.historicalFinanceEntry.findMany({
          where: {
            batch: { yearId: year.id, reversedAt: null },
            category: {
              in: [
                "inscription",
                "scolarite",
                "cantine",
                "livres",
                "a_rapprocher",
              ],
            },
          },
          select: {
            amount: true,
            category: true,
            date: true,
            period: true,
            sheet: true,
            coordinate: true,
            description: true,
            enrollment: {
              select: {
                student: {
                  select: { firstName: true, lastName: true, matricule: true },
                },
                classroom: { select: { name: true } },
              },
            },
          },
          orderBy: [{ date: { sort: "desc", nulls: "last" } }, { id: "asc" }],
        })
      : [],
  ]);
  const services = finance.includes(u.role)
    ? await db.serviceAssignment.findMany({
        where: { enrollmentId: { in: ids } },
        include: { invoiceLine: { include: { allocations: true } } },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const transfers = finance.includes(u.role)
    ? await db.cashTransfer.findMany({
        where: {
          yearId: year.id,
          ...(period ? { date: { gte: period.start, lte: period.end } } : {}),
        },
        orderBy: { date: "desc" },
      })
    : [];
  const schedules = finance.includes(u.role)
    ? await db.feeSchedule.findMany({
        where: {
          yearId: year.id,
        },
        orderBy: { due: "asc" },
      })
    : [];
  const salaries = finance.includes(u.role)
    ? await db.salary.findMany({
        where: { expenseId: { in: expenses.map((e) => e.id) } },
        include: {
          staff: { select: { name: true } },
          expense: { select: { amount: true } },
        },
      })
    : [];
  const payrollStaff = finance.includes(u.role)
    ? await db.user.findMany({
        where: {
          orgId: u.orgId,
          role: { notIn: ["student", "parent"] },
          active: true,
        },
        select: { id: true, name: true },
      })
    : [];
  const fileFilter = [
    ...(academic ? [{ kind: "course", ownerId: { in: aIds } }] : []),
    ...(management.includes(u.role) || family(u)
      ? [{ kind: "photo", ownerId: { in: ids } }]
      : []),
    ...(finance.includes(u.role)
      ? [{ kind: "expense", ownerId: { in: expenses.map((e) => e.id) } }]
      : []),
    { kind: "logo", ownerId: u.orgId },
  ];
  const files = await db.privateFile.findMany({
    where: { OR: fileFilter },
    select: { id: true, kind: true, ownerId: true, title: true, mime: true },
    orderBy: { createdAt: "desc" },
  });
  const profiles = management.includes(u.role)
    ? await db.staffProfile.findMany({
        where: { user: { orgId: u.orgId, deletedAt: null } },
        select: {
          userId: true,
          availability: true,
          contract: u.role !== "secretary",
        },
      })
    : [];
  const records = management.includes(u.role)
    ? (
        await db.student.findMany({
          where: { archived: false, enrollments: { some: scope(u) } },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            matricule: true,
          },
        })
      ).map((s) => ({
        id: s.id,
        name: s.firstName + " " + s.lastName + " · " + s.matricule,
      }))
    : [];
  const children =
    u.role === "parent"
      ? await db.student.findMany({
          where: { parents: { some: { parentId: u.id } } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
  const settings = (
    await db.organization.findUniqueOrThrow({
      where: { id: u.orgId },
      select: { settings: true },
    })
  ).settings;
  const grading = gradingRules(settings);
  const individualCard =
    (settings as Record<string, unknown> | null)?.schoolCard === "individual";
  const restrictions = await db.permissionOverride.findMany({
    where: { orgId: u.orgId, ...(u.role === "admin" ? {} : { role: u.role }) },
    select: { role: true, capability: true, denied: true },
  });
  const contacts =
    u.role === "parent"
      ? await db.user.findMany({
          where: {
            orgId: u.orgId,
            active: true,
            role: { in: ["secretary", "director"] },
          },
          select: { id: true, name: true },
        })
      : guardians;
  return {
    user: safeUser(u),
    org,
    year,
    years,
    grading,
    individualCard,
    restrictions,
    schedules,
    salaries,
    payrollStaff,
    children,
    records,
    files,
    profiles,
    classes,
    levels,
    assignments,
    enrollments: enr,
    paymentStudents,
    attendance,
    assessments,
    reports,
    invoices: await (async () => {
      const byEnrollment = new Map(enr.map((e) => [e.id, e.studentId]));
      const studentIds = invoices
        .filter((i) => i.reconcileHistorical)
        .map((i) => byEnrollment.get(i.enrollmentId))
        .filter((id): id is string => Boolean(id));
      const credits = await historicalSchoolCredits(db, u.orgId, year.id, studentIds);
      return invoices.map((i) => {
        const historicalCredit = appliedHistoricalCredit(
          i,
          credits.get(byEnrollment.get(i.enrollmentId) ?? "") ?? 0,
        );
        return { ...i, historicalCredit, balance: balance(i) - historicalCredit };
      });
    })(),
    tuition: await tuitionReport(u, year.id, schedules),
    expenses,
    transfers,
    historicalBatches,
    historicalPayments: historicalEntries.filter(
      (entry) => entry.category !== "a_rapprocher",
    ),
    pendingHistoricalPayments: historicalEntries.filter(
      (entry) => entry.category === "a_rapprocher",
    ),
    dailyCare,
    services,
    lessons: [
      ...lessons.map((lesson) => ({
        ...lesson,
        classId: classesByAssignment.get(lesson.assignmentId) ?? "",
        kind: "course",
        teacherId: teachersByAssignment.get(lesson.assignmentId)?.id ?? null,
        teacherName: teachersByAssignment.get(lesson.assignmentId)?.name ?? null,
        subject:
          lesson.subject ?? subjectsByAssignment.get(lesson.assignmentId) ?? "",
      })),
      ...classScheduleSlots.map((slot) => ({
        ...slot,
        assignmentId: null,
        teacherId: slot.kind === "course" ? titular(slot.classId)?.id ?? null : null,
        teacherName: slot.kind === "course" ? titular(slot.classId)?.name ?? null : null,
        room: "",
        published: true,
      })),
    ].sort((a, b) => a.day - b.day || a.start - b.start || a.id.localeCompare(b.id)),
    homework,
    news,
    staff,
    users,
    audit,
    messages,
    contacts,
    guardians,
  };
}
@Controller()
export class SchoolController {
  @Get("workspace") async data(
    @Req() req: Request,
    @Query("year") year?: string,
    @Query("period") period?: string,
    @Query("child") child?: string,
  ) {
    return schoolData(await actor(req), year, period, child);
  }
  @Get("students") async students(
    @Req() req: Request,
    @Query() q: Record<string, string>,
  ) {
    const u = await actor(req);
    allow(u, ...management, "teacher", "supervisor", "parent", "student");
    const page = z.coerce.number().int().min(1).default(1).parse(q.page);
    const size = z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .default(20)
      .parse(q.size);
    const status = z
      .enum(["active", "inactive", "archived"])
      .optional()
      .parse(q.status || undefined);
    const searchTerms = (q.q ?? "").trim().split(/\s+/).filter(Boolean);
    const where: Prisma.EnrollmentWhereInput = {
      AND: [
        scope(u),
        ...(q.year ? [{ yearId: q.year }] : []),
        ...(q.class ? [{ classId: q.class }] : []),
        ...(status === "archived" ? [{ student: { archived: true } }] : []),
        ...(status === "active" || status === "inactive"
          ? [{ active: status === "active", student: { archived: false } }]
          : []),
        ...searchTerms.map((term) => {
          const contains = term.replace(/[\\%_]/g, "\\$&");
          return {
            student: {
              OR: (["firstName", "lastName", "matricule"] as const).map(
                (field) => ({
                  [field]: { contains, mode: "insensitive" as const },
                }),
              ),
            },
          };
        }),
      ],
    };
    const [total, items] = await Promise.all([
      db.enrollment.count({ where }),
      db.enrollment.findMany({
        where,
        skip: (page - 1) * size,
        take: size,
        orderBy: { student: { lastName: q.sort === "desc" ? "desc" : "asc" } },
        select: {
          id: true,
          active: true,
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              matricule: true,
              archived: true,
              birthDate: management.includes(u.role),
              sex: management.includes(u.role),
            },
          },
          classroom: { select: { name: true } },
        },
      }),
    ]);
    return { items, total, page, size };
  }
  @Get("audit") async audit(@Req() req: Request) {
    const u = await actor(req);
    allow(u, "admin");
    return schoolAudit(u);
  }
}
