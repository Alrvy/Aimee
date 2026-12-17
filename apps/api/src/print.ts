import { schoolDocument, green, muted, pale } from "./letterhead";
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
import { actor, allow, finance, management } from "./access";
import { schoolData } from "./school";
@Controller("print")
export class PrintController {
  @Get(":kind") async print(
    @Req() req: Request,
    @Res() res: Response,
    @Param("kind") kind: string,
    @Query("year") year?: string,
    @Query("period") period?: string,
    @Query("class") classId?: string,
    @Query("child") child?: string,
    @Query("lang") lang?: string,
  ) {
    const u = await actor(req);
    const en = lang === "en";
    const tr = (fr: string, eng: string) => (en ? eng : fr);
    if (kind === "finance") allow(u, ...finance);
    else if (kind === "class") allow(u, ...management, "teacher");
    else if (kind === "attendance")
      allow(u, "admin", "director", "supervisor", "teacher");
    else if (kind === "timetable")
      allow(u, ...management, "supervisor", "teacher", "student", "parent");
    else throw new NotFoundException();
    const d = await schoolData(u, year, period, child);
    const cls = classId ? d.classes.find((c) => c.id === classId) : null;
    if (classId && !cls) throw new NotFoundException();
    const es = d.enrollments.filter((e) => !cls || e.classId === cls.id);
    const students = new Map(
      es.map((e) => [e.id, e.student.firstName + " " + e.student.lastName]),
    );
    const title = {
      class: tr("Liste de classe", "Class roster"),
      finance: tr("Rapport financier", "Financial report"),
      attendance: tr("Rapport de présence", "Attendance report"),
      timetable: tr("Emploi du temps", "Timetable"),
    }[kind]!;
    const { doc, x, width, text, header, footer, signature } =
      await schoolDocument(d.org, title);
    res.type("application/pdf").attachment("Aimée-" + kind + ".pdf");
    const locale = en ? "en-GB" : "fr-FR";
    const money = (v: number) => v.toLocaleString(locale) + " XOF";
    const p = d.year.periods.find((p) => p.id === period);
    const context = [
      d.year.name,
      cls?.name || tr("Toutes les classes", "All classes"),
      p?.name,
      new Date().toLocaleDateString(locale, { timeZone: "Africa/Bamako" }),
    ]
      .filter(Boolean)
      .join("   ·   ");
    const reference = tr("Réf. ", "Ref. ") + kind + "-" + d.year.id;
    let headings: string[], fractions: number[], rows: string[][];
    const totals: [string, string][] = [];
    if (kind === "class") {
      headings = [
        tr("Matricule", "Student number"),
        tr("Élève", "Student"),
        tr("Classe", "Class"),
      ];
      fractions = [0.26, 0.44, 0.3];
      rows = es
        .filter((e) => e.active)
        .map((e) => [
          e.student.matricule,
          students.get(e.id)!,
          e.classroom.name,
        ]);
    } else if (kind === "attendance") {
      headings = [
        "Date",
        tr("Élève", "Student"),
        tr("Créneau", "Slot"),
        tr("Statut", "Status"),
      ];
      fractions = [0.2, 0.37, 0.23, 0.2];
      const status: Record<string, string> = {
        present: tr("Présent", "Present"),
        late: tr("Retard", "Late"),
        absent: tr("Absent", "Absent"),
      };
      rows = d.attendance
        .filter((a) => students.has(a.enrollmentId))
        .map((a) => [
          a.date,
          students.get(a.enrollmentId)!,
          a.slot,
          status[a.status] || a.status,
        ]);
    } else if (kind === "timetable") {
      headings = [
        tr("Jour et heure", "Day and time"),
        tr("Matière", "Subject"),
        tr("Enseignant", "Teacher"),
        tr("Salle", "Room"),
      ];
      fractions = [0.26, 0.26, 0.3, 0.18];
      const assignments = new Map(d.assignments.map((a) => [a.id, a]));
      const days = en
        ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        : ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
      const time = (m: number) =>
        Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0");
      rows = [];
      for (const lesson of d.lessons) {
        const a = lesson.assignmentId ? assignments.get(lesson.assignmentId) : undefined;
        if (!cls || cls.id === lesson.classId)
          rows.push([
            days[lesson.day - 1] +
              " " +
              time(lesson.start) +
              "–" +
              time(lesson.end),
            (cls ? "" : (d.classes.find((c) => c.id === lesson.classId)?.name ?? "") + " · ") + lesson.subject,
            a?.teacher.name ?? "—",
            lesson.room || "—",
          ]);
      }
    } else {
      const invoices = d.invoices.filter((i) => students.has(i.enrollmentId));
      const received = invoices
        .flatMap((i) => i.payments)
        .filter(
          (pay) => !p || (pay.createdAt >= p.start && pay.createdAt <= p.end),
        );
      totals.push(
        [
          tr("Encaissements", "Payments received"),
          money(received.reduce((sum, i) => sum + i.amount, 0)),
        ],
        [
          tr("Dépenses de l’école", "School expenses"),
          money(d.expenses.reduce((sum, e) => sum + e.amount, 0)),
        ],
        [
          tr("Solde restant dû", "Outstanding balance"),
          money(invoices.reduce((sum, i) => sum + Math.max(0, i.balance), 0)),
        ],
      );
      headings = [
        tr("Élève", "Student"),
        tr("Montant facturé net", "Net invoiced"),
        tr("Solde restant dû", "Outstanding balance"),
      ];
      fractions = [0.44, 0.28, 0.28];
      rows = invoices.map((i) => [
        students.get(i.enrollmentId)!,
        money(i.amount - i.discount),
        money(i.balance),
      ]);
    }
    let page = 0;
    const openPage = () => {
      if (page) doc.addPage();
      page++;
      let y = text(title, x, header(), width, 24, true, green);
      y = text(context, x, y + 2, width, 9, false, muted) + 16;
      footer(reference, String(page));
      if (page === 1 && totals.length) {
        const w = width / totals.length;
        doc.rect(x, y, width, 54).fill(pale);
        totals.forEach(([label, value], i) => {
          text(label, x + i * w + 8, y + 8, w - 16, 8, false, muted);
          text(value, x + i * w + 8, y + 23, w - 16, 13, true, green);
        });
        y += 67;
      }
      doc.rect(x, y, width, 26).fill(green);
      let left = x;
      headings.forEach((label, i) => {
        text(
          label,
          left + 6,
          y + 6,
          width * fractions[i] - 12,
          9,
          true,
          "#FFFFFF",
        );
        left += width * fractions[i];
      });
      return y + 26;
    };
    let y = openPage();
    const limit = doc.page.height - 67;
    rows.forEach((row, index) => {
      doc.font("Regular").fontSize(10);
      const height =
        12 +
        Math.max(
          ...row.map((cell, i) =>
            doc.heightOfString(cell, { width: width * fractions[i] - 12 }),
          ),
        );
      const signatureSpace = index === rows.length - 1 ? 54 : 0;
      if (y + height + signatureSpace > limit) y = openPage();
      if (index % 2 === 0) doc.rect(x, y, width, height).fill("#F3F7F4");
      let left = x;
      row.forEach((value, i) => {
        text(
          value,
          left + 6,
          y + 6,
          width * fractions[i] - 12,
          10,
          false,
          undefined,
          { align: kind === "finance" && i > 0 ? "right" : "left" },
        );
        left += width * fractions[i];
      });
      y += height;
    });
    if (!rows.length)
      y = text(
        tr(
          "Aucune donnée pour cette sélection.",
          "No records for this selection.",
        ),
        x + 6,
        y + 10,
        width - 12,
        10,
        false,
        muted,
      );
    signature(y + 36, tr("Signature et cachet", "Signature and stamp"));
    doc.pipe(res);
    doc.end();
  }
}
