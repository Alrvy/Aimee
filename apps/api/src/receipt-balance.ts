import type { Prisma } from "@prisma/client";

export const schoolFeeCategories = ["inscription", "scolarite"];

// Read only confirmed, non-reversed entries linked to a dossier in this school
// and academic year. Historical entries are never copied into live payments.
export async function historicalSchoolCredits(
  client: Prisma.TransactionClient,
  orgId: string,
  yearId: string,
  studentIds: string[],
) {
  const credits = new Map<string, number>();
  if (!studentIds.length) return credits;
  const entries = await client.historicalFinanceEntry.findMany({
    where: {
      category: { in: schoolFeeCategories },
      batch: { yearId, reversedAt: null, year: { orgId } },
      enrollment: {
        yearId,
        studentId: { in: studentIds },
        classroom: { year: { orgId } },
      },
    },
    select: {
      amount: true,
      enrollment: { select: { studentId: true } },
    },
  });
  for (const entry of entries) {
    if (!entry.enrollment) continue;
    const id = entry.enrollment.studentId;
    credits.set(id, (credits.get(id) ?? 0) + entry.amount);
  }
  return credits;
}

export function appliedHistoricalCredit(
  invoice: {
    reconcileHistorical: boolean;
    discount: number;
    lines: { amount: number; category: string }[];
  },
  imported: number,
) {
  if (!invoice.reconcileHistorical) return 0;
  const gross = invoice.lines
    .filter((line) => schoolFeeCategories.includes(line.category))
    .reduce((sum, line) => sum + line.amount, 0);
  // School receipts do not settle unrelated canteen or book charges.
  return Math.min(Math.max(0, imported), Math.max(0, gross - invoice.discount));
}
