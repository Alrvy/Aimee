import type { FeeSchedule, User } from "@prisma/client";
import { db } from "../../../packages/config/db";
import { finance } from "./access";

const schoolCategories = ["inscription", "scolarite"];
const sources = [
  "reprise-jardin-2026-2027-scolarite",
  "reprise-jardin-2026-2027-complement",
  "reprise-primaire-college-2026-2027-scolarite",
  "reprise-primaire-college-2026-2027-scolarite-complement",
];

export async function tuitionReport(
  user: User,
  yearId: string,
  schedules: FeeSchedule[],
) {
  if (!finance.includes(user.role)) return null;

  const plans = new Map<string, { tuition: number[]; meals: number[] }>();
  let activatedAt: Date | undefined;
  for (const schedule of schedules) {
    if (!schedule.title.startsWith("Barème Aimée · ")) continue;
    if (!activatedAt || schedule.createdAt < activatedAt)
      activatedAt = schedule.createdAt;
    const plan = plans.get(schedule.levelId) ?? { tuition: [], meals: [] };
    if (schedule.category === "scolarite") plan.tuition.push(schedule.amount);
    if (schedule.category === "cantine") plan.meals.push(schedule.amount);
    plans.set(schedule.levelId, plan);
  }
  if (!activatedAt) return null;

  const classroom = {
    year: { orgId: user.orgId },
  };
  const enrolled = await db.enrollment.findMany({
    where: {
      classroom,
      yearId,
      active: true,
      student: { archived: false },
    },
    select: {
      studentId: true,
      student: { select: { firstName: true, lastName: true, matricule: true } },
      classroom: { select: { name: true, levelId: true } },
    },
    orderBy: [
      { student: { lastName: "asc" } },
      { student: { firstName: "asc" } },
      { id: "asc" },
    ],
  });
  const schoolEnrollment = {
    classroom: { year: { orgId: user.orgId } },
    yearId,
    studentId: { in: enrolled.map((e) => e.studentId) },
  };
  const [historical, invoices] = await Promise.all([
    db.historicalFinanceEntry.findMany({
      where: {
        batch: { yearId, reversedAt: null },
        category: { in: schoolCategories },
        enrollment: schoolEnrollment,
      },
      select: {
        amount: true,
        batch: { select: { source: true } },
        enrollment: { select: { studentId: true } },
      },
    }),
    db.invoice.findMany({
      where: { enrollment: schoolEnrollment },
      select: {
        enrollment: { select: { studentId: true } },
        discount: true,
        reconcileHistorical: true,
        lines: { select: { category: true } },
        payments: {
          select: {
            id: true,
            amount: true,
            createdAt: true,
            reversalOf: true,
            allocations: {
              select: {
                amount: true,
                invoiceLine: { select: { category: true } },
              },
            },
          },
        },
      },
    }),
  ]);

  const reconciled = new Set(
    invoices.filter((invoice) => invoice.reconcileHistorical)
      .map((invoice) => invoice.enrollment.studentId),
  );
  const imported = new Map<string, number>();
  for (const entry of historical) {
    if (entry.enrollment && (sources.includes(entry.batch.source) ||
        reconciled.has(entry.enrollment.studentId)))
      imported.set(
        entry.enrollment.studentId,
        (imported.get(entry.enrollment.studentId) ?? 0) + entry.amount,
      );
  }

  const current = new Map<
    string,
    {
      paid: number;
      beforeActivation: number;
      unallocated: number;
      discounts: number[];
    }
  >();
  for (const invoice of invoices) {
    const { studentId } = invoice.enrollment;
    const summary = current.get(studentId) ?? {
      paid: 0,
      beforeActivation: 0,
      unallocated: 0,
      discounts: [],
    };
    if (invoice.discount) summary.discounts.push(invoice.discount);
    const schoolOnly =
      invoice.lines.length > 0 &&
      invoice.lines.every((line) => schoolCategories.includes(line.category));
    const dates = new Map(
      invoice.payments.map((payment) => [payment.id, payment.createdAt]),
    );
    for (const payment of invoice.payments) {
      let schoolPaid = payment.amount;
      if (!schoolOnly) {
        schoolPaid = 0;
        let allocated = 0;
        for (const entry of payment.allocations) {
          allocated += entry.amount;
          if (schoolCategories.includes(entry.invoiceLine.category))
            schoolPaid += entry.amount;
        }
        summary.unallocated += payment.amount - allocated;
      }
      summary.paid += schoolPaid;
      const receiptDate =
        dates.get(payment.reversalOf ?? payment.id) ?? payment.createdAt;
      if (receiptDate < activatedAt) summary.beforeActivation += schoolPaid;
    }
    current.set(studentId, summary);
  }

  const counts = new Map<string, number>();
  for (const { studentId } of enrolled)
    counts.set(studentId, (counts.get(studentId) ?? 0) + 1);

  return {
    plans: [...plans].map(([levelId, rates]) => ({ levelId, ...rates })),
    students: enrolled.map(({ studentId, student, classroom }) => {
      const rates = plans.get(classroom.levelId);
      const annual =
        rates?.tuition.length === 3
          ? rates.tuition.reduce((sum, amount) => sum + amount, 0)
          : null;
      const importedPaid = imported.get(studentId) ?? 0;
      const account = current.get(studentId);
      const paid = account?.paid ?? 0;
      const discount = account?.discounts[0] ?? 0;
      const needsReview =
        (counts.get(studentId) ?? 0) > 1 ||
        Boolean(account?.unallocated) ||
        (account?.discounts.length ?? 0) > 1 ||
        (importedPaid > 0 && (account?.beforeActivation ?? 0) !== 0);
      return {
        ...student,
        classroom: classroom.name,
        annual,
        importedPaid,
        paid,
        discount,
        balance:
          annual === null || needsReview
            ? null
            : annual - discount - importedPaid - paid,
        needsReview,
      };
    }),
  };
}
