import { fcfaWords } from "./money-words";
import { reportCard, ReportSnapshot } from "./report-card";
import { documentLogo, schoolDocument, green, muted, pale } from "./letterhead";
import { english } from "./language";
import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  Res,
  NotFoundException,
} from "@nestjs/common";
import { Request, Response } from "express";
import Excel from "exceljs";
import { db } from "../../../packages/config/db";
import {
  actor,
  allow,
  scope,
  enrollAccess,
  management,
  finance,
} from "./access";
import { schoolData } from "./school";
@Controller("documents")
export class FilesController {
  @Get("export/:kind") async export(
    @Req() req: Request,
    @Res() res: Response,
    @Param("kind") kind: string,
    @Query("format") fmt: string,
    @Query("year") year?: string,
    @Query("period") period?: string,
    @Query("class") classId?: string,
  ) {
    const u = await actor(req);
    if (!["finance", "students", "services", "meals", "books"].includes(kind))
      throw new NotFoundException();
    allow(u, ...(kind === "students" ? management : finance));
    const d = await schoolData(u, year, period);
    const admissions = d.enrollments.filter(
      (e) => !classId || e.classId === classId,
    );
    const rows: (string | number)[][] =
      kind === "finance"
        ? [
            ["Matricule", "Facturé net (XOF)", "Encaissé (XOF)", "Solde (XOF)"],
            ...d.invoices
              .filter((i) => admissions.some((e) => e.id === i.enrollmentId))
              .map((i) => [
                admissions.find((e) => e.id === i.enrollmentId)!.student
                  .matricule,
                i.amount - i.discount,
                i.amount - i.discount - i.balance,
                i.balance,
              ]),
          ]
        : ["services", "meals", "books"].includes(kind)
          ? [
              [
                "Matricule",
                "Service",
                "Échéance",
                "Tarif (FCFA)",
                "Affecté (FCFA)",
                "Remis le",
              ],
              ...d.services.flatMap((entry) => {
                const enrollment = admissions.find(
                  (e) => e.id === entry.enrollmentId,
                );
                if (
                  !enrollment ||
                  (kind === "meals" &&
                    entry.invoiceLine.category !== "cantine") ||
                  (kind === "books" && entry.invoiceLine.category !== "livres")
                )
                  return [];
                return [
                  [
                    enrollment.student.matricule,
                    entry.invoiceLine.title,
                    entry.invoiceLine.due.toISOString().slice(0, 10),
                    entry.invoiceLine.amount,
                    entry.invoiceLine.allocations.reduce(
                      (sum, allocation) => sum + allocation.amount,
                      0,
                    ),
                    entry.fulfilledAt?.toISOString().slice(0, 10) ?? "",
                  ],
                ];
              }),
            ]
          : [
              ["Matricule", "Prénom", "Nom", "Classe"],
              ...admissions.map((e) => [
                e.student.matricule,
                e.student.firstName,
                e.student.lastName,
                e.classroom.name,
              ]),
            ];
    if (fmt === "xlsx") {
      const book = new Excel.Workbook();
      const sheet = book.addWorksheet("Aimée", {
        views: [{ state: "frozen", ySplit: 1 }],
        pageSetup: {
          paperSize: 9,
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
        },
      });
      sheet.addRows(rows);
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: rows[0].length },
      };
      sheet.pageSetup.printTitlesRow = "1:1";
      sheet.columns.forEach((column, i) => {
        column.width = i === 0 ? 24 : 27;
        if (kind === "finance" && i > 0) column.numFmt = "#,##0";
      });
      const header = sheet.getRow(1);
      header.height = 25;
      header.eachCell((cell) => {
        cell.font = {
          name: "Calibri",
          bold: true,
          color: { argb: "FFFFFFFF" },
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF075341" },
        };
        cell.alignment = { vertical: "middle" };
      });
      res.attachment(kind + ".xlsx");
      await book.xlsx.write(res);
      res.end();
      return;
    }
    const cell = (s: string | number) =>
      '"' +
      String(s)
        .replace(/^[=+@\-\t\r]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    res
      .attachment(kind + ".csv")
      .type("text/csv")
      .send("\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n"));
  }
  @Get(":kind/:id") async pdf(
    @Req() req: Request,
    @Res() res: Response,
    @Param("kind") kind: string,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    const en = english(req);
    const tr = (fr: string, eng: string) => (en ? eng : fr);
    const org = await db.organization.findUniqueOrThrow({
      where: { id: u.orgId },
    });
    let eid = id,
      title = "",
      reference = id;
    const locale = en ? "en-GB" : "fr-FR";
    const date = (value: Date) =>
      value.toLocaleDateString(locale, {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Africa/Bamako",
      });
    let payment:
      | {
          amount: number;
          method: string;
          payer: string | null;
          createdAt: Date;
        }
      | undefined;
    if (kind === "receipt") {
      allow(u, ...finance, "parent");
      const p = await db.payment.findFirst({
        where: { id, invoice: { enrollment: scope(u) } },
        include: { invoice: true },
      });
      if (!p) throw new NotFoundException();
      eid = p.invoice.enrollmentId;
      title = tr("Reçu de paiement", "Payment receipt");
      reference = p.reference;
      payment = p;
    } else if (kind === "report") {
      allow(u, "admin", "director", "parent", "student");
      const record = await db.reportCard.findFirst({
        where: { id, enrollment: scope(u) },
        include: {
          period: true,
          enrollment: {
            include: {
              student: true,
              classroom: { include: { level: true, year: true } },
            },
          },
        },
      });
      if (!record) throw new NotFoundException();
      const e = record.enrollment;
      const snapshot = record.snapshot as unknown as ReportSnapshot;
      const identity = snapshot.identity || {
        student: e.student.firstName + " " + e.student.lastName,
        matricule: e.student.matricule,
        classroom: e.classroom.name,
        cycle: e.classroom.level.cycle,
        year: e.classroom.year.name,
        period: record.period.name,
      };
      const doc = reportCard({
        org,
        identity,
        snapshot,
        id: record.id,
        revision: record.revision,
        published: record.createdAt,
        english: en,
        logo: await documentLogo(org.id),
      });
      res
        .type("application/pdf")
        .attachment(
          "Aimée-bulletin-" +
            e.student.matricule +
            "-v" +
            record.revision +
            ".pdf",
        );
      doc.pipe(res);
      doc.end();
      return;
    } else if (kind === "dossier") {
      allow(u, ...management);
      title = "Dossier d’inscription";
    } else if (kind === "certificate" || kind === "card") {
      if (
        kind === "card" &&
        (org.settings as Record<string, unknown> | null)?.schoolCard !==
          "individual"
      )
        throw new NotFoundException();
      allow(u, ...management, "student", "parent");
      title =
        kind === "card"
          ? tr("Carte scolaire", "Student ID")
          : tr("Certificat de scolarité", "Enrolment certificate");
    } else throw new NotFoundException();
    await enrollAccess(u, eid);
    const e = await db.enrollment.findUniqueOrThrow({
      where: { id: eid },
      include: {
        student: { include: { legalGuardians: true } },
        classroom: { include: { year: true, level: true } },
      },
    });
    const card = kind === "card";
    const { doc, x, width, text, header, footer, signature } =
      await schoolDocument(org, title, card);
    res.type("application/pdf").attachment(kind + "-" + id + ".pdf");
    const name = e.student.firstName + " " + e.student.lastName;
    const year = e.classroom.year.name;
    const studentId = tr("Matricule", "Student number");
    const issue = tr("Émis le ", "Issued on ") + date(new Date());
    let y = header();
    const photo =
      card || kind === "dossier"
        ? await db.privateFile.findFirst({
            where: {
              ownerId: eid,
              kind: "photo",
              mime: { in: ["image/jpeg", "image/png"] },
            },
            orderBy: { createdAt: "desc" },
            select: { bytes: true },
          })
        : null;
    if (kind === "dossier") {
      const field = (label: string, value?: string | null, w = width) =>
        text(label + "  " + (value || "____________________"), x, y, w, 11) + 5;
      y = text(title, x, y, width, 25, true, green) + 18;
      y = text("1. L’élève", x, y, width, 15, true, green) + 12;
      const photoX = x + width - 92;
      doc.rect(photoX, y, 92, 110).stroke("#A8C8A0");
      text("Photo de l’enfant", photoX + 6, y + 45, 80, 9, false, muted, {
        align: "center",
      });
      if (photo) {
        try {
          doc.image(Buffer.from(photo.bytes), photoX + 2, y + 2, {
            fit: [88, 106],
          });
        } catch {
          /* Keep the photo frame. */
        }
      }
      y = field("Nom", e.student.lastName, width - 110);
      y = field("Prénom", e.student.firstName, width - 110);
      y = field(
        "Cycle et classe",
        e.classroom.level.cycle + " · " + e.classroom.name,
        width - 110,
      );
      y = field(studentId, e.student.matricule, width - 110);
      y = field("Sexe", e.student.sex, width - 110);
      y = field(
        "Date de naissance",
        e.student.birthDate ? date(e.student.birthDate) : null,
        width - 110,
      );
      y = field("Adresse du domicile", e.student.address);
      y = field("Code postal", e.student.postalCode);
      y = field("Ville", e.student.city);
      y = text("2. Responsables légaux", x, y + 12, width, 15, true, green) + 9;
      const guardians = e.student.legalGuardians.length
        ? e.student.legalGuardians
        : [{ relationship: "Mère" }, { relationship: "Père" }];
      for (const guardian of guardians) {
        if (y > doc.page.height - 230) {
          footer(reference);
          doc.addPage();
          y = header();
        }
        y = text(guardian.relationship, x, y, width, 12, true, green) + 4;
        const details = "firstName" in guardian ? guardian : null;
        y = field(
          "Nom et prénom",
          details && details.lastName + " " + details.firstName,
        );
        y = field("Adresse", details?.address);
        y = field(
          "Code postal et commune",
          [details?.postalCode, details?.municipality]
            .filter(Boolean)
            .join("  "),
        );
        y = field("Téléphone domicile", details?.homePhone);
        y = field("Portable", details?.mobilePhone);
        y = field("Travail", details?.workPhone) + 7;
      }
    } else if (card) {
      doc.rect(x, y, width, 24).fill(green);
      text(title, x + 10, y + 4, width - 20, 12, true, "#FFFFFF");
      if (photo) {
        try {
          doc.image(Buffer.from(photo.bytes), x + width - 83, y + 34, {
            fit: [83, 100],
          });
        } catch {
          /* Omit unreadable image. */
        }
      }
      y = text(name, x, y + 34, photo ? width - 94 : width, 21, true, green);
      y = text(e.classroom.name + "  ·  " + year, x, y + 3, width, 12);
      y = text(
        studentId + "   " + e.student.matricule,
        x,
        y + 12,
        width,
        10,
        true,
      );
      text(issue, x, y + 5, width, 8, false, muted);
      signature(
        doc.page.height - 57,
        tr("Signature et cachet", "Signature and stamp"),
      );
    } else if (!payment) {
      const center = { align: "center" as const };
      const inner = width - 48;
      const left = x + 24;
      y += 36;
      y = text(title, left, y, inner, 30, true, green, center);
      y = text(year, left, y + 5, inner, 13, false, muted, center) + 50;
      y =
        text(
          tr(
            "La direction de l’établissement atteste l’inscription de",
            "The school administration certifies the enrolment of",
          ),
          left,
          y,
          inner,
          13,
          false,
          muted,
          center,
        ) + 12;
      y = text(name, left, y, inner, 26, true, green, center) + 12;
      y =
        text(
          tr("en classe de ", "in class ") + e.classroom.name,
          left,
          y,
          inner,
          15,
          false,
          undefined,
          center,
        ) + 32;
      const bandHeight = 48;
      doc
        .rect(x, y, width, bandHeight)
        .fill(pale)
        .rect(x, y, 3, bandHeight)
        .fill(green);
      text(studentId, left, y + 6, inner / 2, 9, false, muted);
      text(e.student.matricule, left, y + 21, inner / 2, 12, true, green);
      text(
        tr("Date de délivrance", "Date of issue"),
        left + inner / 2,
        y + 6,
        inner / 2,
        9,
        false,
        muted,
      );
      text(
        date(new Date()),
        left + inner / 2,
        y + 21,
        inner / 2,
        12,
        true,
        green,
      );
      signature(
        Math.max(y + bandHeight + 65, doc.page.height - 150),
        tr(
          "La direction · Signature et cachet",
          "School administration · Signature and stamp",
        ),
      );
    } else {
      y = text(title, x, y, width, 30, true, green);
      y =
        text(year + "   ·   " + issue, x, y + 4, width, 11, false, muted) + 28;
      doc.roundedRect(x, y, width, 84, 8).fill(pale);
      text(
        payment.amount < 0
          ? tr("Annulation", "Reversal")
          : tr("Montant encaissé", "Payment received"),
        x + 16,
        y + 12,
        width - 32,
        10,
        true,
        green,
      );
      text(
        payment.amount.toLocaleString(locale) + " FCFA",
        x + 16,
        y + 32,
        width - 32,
        24,
        true,
        green,
      );
      y += 107;
      y =
        text(
          tr("De", "From") + "  " + (payment.payer ?? "____________________"),
          x,
          y,
          width,
          15,
          true,
        ) + 12;
      y =
        text(
          tr("Désignation", "Description") +
            "  " +
            (payment.amount < 0
              ? tr("Contrepassation", "Reversal")
              : tr("Versement sur frais scolaires", "School fee payment")),
          x,
          y,
          width,
          11,
        ) + 10;
      y =
        text(
          tr("Total en lettres", "Total in words") +
            "  " +
            fcfaWords(payment.amount),
          x,
          y,
          width,
          11,
        ) + 14;
      y = text(name, x, y, width, 18, true, green) + 12;
      const fields = [
        [studentId, e.student.matricule],
        [tr("Classe", "Class"), e.classroom.name],
        [tr("Année scolaire", "Academic year"), year],
      ];
      fields.push(
        [tr("Mode de paiement", "Payment method"), payment.method],
        [tr("Date du paiement", "Payment date"), date(payment.createdAt)],
      );
      for (const [label, value] of fields) {
        doc.rect(x, y, width, 0.7).fill("#D4DFD7");
        text(label, x, y + 8, 150, 10, false, muted);
        y = Math.max(
          y + 33,
          text(value, x + 160, y + 7, width - 160, 12, true) + 8,
        );
      }
      signature(
        Math.max(y + 50, doc.page.height - 118),
        tr("Signature et cachet", "Signature and stamp"),
      );
    }
    footer(tr("Réf. ", "Ref. ") + reference);
    doc.pipe(res);
    doc.end();
  }
}
