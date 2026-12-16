import {
  BadRequestException,
  Body,
  Controller,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import type { Request } from "express";
import { z } from "zod";
import { actor, allow, atomic, audit, yearAccess } from "./access";

const note = z.string().trim().min(1).max(180);
const positive = z.number().int().positive().max(2147483647);
const provenance = z.object({
  sheet: note,
  coordinate: z.string().regex(/^[A-Z]{1,3}[1-9][0-9]{0,6}$/),
  amount: positive,
});
const entrySchema = z.discriminatedUnion("kind", [
  provenance.extend({
    kind: z.literal("payment"),
    category: z.enum(["inscription", "scolarite", "cantine", "livres"]),
    enrollmentId: note,
    period: note,
    date: z.iso.date().optional(),
  }),
  provenance.extend({
    kind: z.literal("expense"),
    date: z.iso.date(),
    description: note,
    quantity: positive,
    unitPrice: positive,
  }),
  provenance.extend({
    kind: z.literal("transfer"),
    date: z.iso.date(),
    description: note,
    person: note,
    destination: note,
  }),
]);
const batchSchema = z.object({
  yearId: note,
  source: z.string().regex(/^[a-z0-9][a-z0-9_-]{2,95}$/i),
  workbookHash: z.string().regex(/^[a-f0-9]{64}$/),
  rows: z.array(entrySchema).min(1).max(2500),
});

@Controller("finance/historical")
export class HistoricalController {
  @Post() async load(@Req() req: Request, @Body() body: unknown) {
    const u = await actor(req);
    allow(u, "admin", "director", "accountant");
    const command = z
      .object({
        payload: z.string().max(90000),
        action: z.enum(["preview", "apply"]),
        confirmation: z.string().optional(),
      })
      .parse(body);
    let payload: unknown;
    try {
      payload = JSON.parse(command.payload);
    } catch {
      throw new BadRequestException("Fichier de rapprochement JSON invalide");
    }
    const v = batchSchema.parse(payload);
    const rows = [...v.rows].sort(
      (a, b) =>
        a.sheet.localeCompare(b.sheet) ||
        a.coordinate.localeCompare(b.coordinate),
    );
    const sources = new Set<string>();
    const ids = new Set<string>();
    const totals = { payment: 0, expense: 0, transfer: 0 };
    for (const row of rows) {
      const source = JSON.stringify([row.sheet, row.coordinate]);
      if (sources.has(source))
        throw new BadRequestException("Cellule déclarée plusieurs fois");
      sources.add(source);
      if (row.kind === "expense" && row.amount !== row.quantity * row.unitPrice)
        throw new BadRequestException("Montant de dépense incohérent");
      if (row.kind === "payment") ids.add(row.enrollmentId);
      totals[row.kind] += row.amount;
    }
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify({
          yearId: v.yearId,
          source: v.source,
          workbookHash: v.workbookHash,
          rows,
        }),
      )
      .digest("hex");
    if (command.action === "apply" && command.confirmation !== fingerprint)
      throw new BadRequestException(
        "Confirmez l’empreinte de la prévisualisation",
      );

    return atomic(async (t) => {
      await yearAccess(u, v.yearId, t);
      const verified = await t.enrollment.count({
        where: {
          id: { in: Array.from(ids) },
          yearId: v.yearId,
          classroom: { year: { orgId: u.orgId } },
        },
      });
      if (verified !== ids.size)
        throw new BadRequestException("Un dossier est absent de cette année");
      const prior = await t.historicalFinanceBatch.findFirst({
        where: {
          yearId: v.yearId,
          OR: [{ source: v.source }, { workbookHash: v.workbookHash }],
        },
      });
      if (prior && prior.fingerprint !== fingerprint)
        throw new BadRequestException(
          "Cette source a déjà été enregistrée avec un autre contenu",
        );
      if (command.action === "preview")
        return { fingerprint, totals, count: rows.length, existing: prior?.id };
      if (prior)
        return { id: prior.id, repeated: true, reversed: !!prior.reversedAt };
      const batch = await t.historicalFinanceBatch.create({
        data: {
          yearId: v.yearId,
          source: v.source,
          fingerprint,
          workbookHash: v.workbookHash,
          approvedBy: u.id,
          rows: {
            create: rows.map((entry) => {
              const date = entry.date ? new Date(entry.date) : undefined;
              const common = {
                sheet: entry.sheet,
                coordinate: entry.coordinate,
                amount: entry.amount,
                date,
              };
              if (entry.kind === "payment")
                return {
                  ...common,
                  category: entry.category,
                  period: entry.period,
                  enrollmentId: entry.enrollmentId,
                };
              if (entry.kind === "expense")
                return {
                  ...common,
                  category: entry.kind,
                  description: entry.description,
                  quantity: entry.quantity,
                  unitPrice: entry.unitPrice,
                };
              return {
                ...common,
                category: entry.kind,
                description: entry.description,
                person: entry.person,
                destination: entry.destination,
              };
            }),
          },
        },
      });
      await audit(t, u, "finances.import", batch.id);
      return { id: batch.id, repeated: false };
    });
  }

  @Post(":id/reverse") async reverse(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "accountant");
    return atomic(async (t) => {
      const batch = await t.historicalFinanceBatch.findFirstOrThrow({
        where: { id, year: { orgId: u.orgId } },
      });
      if (!batch.reversedAt) {
        await t.historicalFinanceBatch.update({
          where: { id },
          data: { reversedAt: new Date() },
        });
        await audit(t, u, "finances.import.annulation", id);
      }
      return { id };
    });
  }
}
