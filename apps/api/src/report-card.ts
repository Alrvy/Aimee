import PDFDocument from "pdfkit";
import { join } from "node:path";
import { schoolFonts, schoolLogo } from "./pdf-assets";

export type ReportRow = {
  title: string;
  subject: string;
  state: string;
  score: number | null;
  scale: number;
  weight: number;
  comment: string | null;
  acquisition?: string | null;
};
export type ReportIdentity = {
  student: string;
  matricule: string;
  classroom: string;
  cycle: string;
  year: string;
  period: string;
};
export type ReportSnapshot = {
  rows: ReportRow[];
  average: number | null;
  identity?: ReportIdentity;
  attendance?: { total: number; absent: number; late: number };
};
export type ReportInput = {
  org: { name: string; address: string; phone: string };
  identity: ReportIdentity;
  snapshot: ReportSnapshot;
  id: string;
  revision: number;
  published: Date;
  logo?: Buffer;
  english?: boolean;
  example?: boolean;
};

const color = {
  green: "#075341",
  deep: "#063D32",
  gold: "#F5CB52",
  ink: "#20392E",
  muted: "#52695D",
  line: "#D4DFD7",
  light: "#F1F6F1",
  white: "#FFFFFF",
};
const margin = 40;
export function reportCard(input: ReportInput) {
  const { identity: who, snapshot } = input;
  const en = input.english || false,
    tr = (fr: string, eng: string) => (en ? eng : fr);
  const fmt = (value: number) =>
    value.toLocaleString(en ? "en-GB" : "fr-FR", { maximumFractionDigits: 2 });
  const date = input.published.toLocaleDateString(en ? "en-GB" : "fr-FR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Africa/Bamako",
  });
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    bufferPages: true,
    info: {
      Title: tr("Bulletin scolaire", "School report") + " · " + who.student,
      Author: input.org.name,
      Subject: who.period,
    },
  });
  doc
    .registerFont("Regular", join(schoolFonts, "school-regular.ttf"))
    .registerFont("Bold", join(schoolFonts, "school-bold.ttf"));
  const width = doc.page.width - 2 * margin,
    right = margin + width,
    limit = doc.page.height - 76;
  const label = (
    v: string,
    x: number,
    y: number,
    w: number,
    size = 8,
    ink = color.muted,
  ) =>
    doc
      .font("Bold")
      .fontSize(size)
      .fillColor(ink)
      .text(v, x, y, { width: w, lineBreak: false, ellipsis: true });
  const txt = (
    v: string,
    x: number,
    y: number,
    w: number,
    size = 10,
    bold = false,
    ink = color.ink,
  ) =>
    doc
      .font(bold ? "Bold" : "Regular")
      .fontSize(size)
      .fillColor(ink)
      .text(v, x, y, { width: w, lineGap: 1.2 });
  const height = (v: string, w: number, size: number, bold = false) =>
    doc
      .font(bold ? "Bold" : "Regular")
      .fontSize(size)
      .heightOfString(v, { width: w, lineGap: 1.2 });
  const line = (x: number, y: number, x2: number, stroke = color.line) =>
    doc
      .save()
      .strokeColor(stroke)
      .lineWidth(0.65)
      .moveTo(x, y)
      .lineTo(x2, y)
      .stroke()
      .restore();
  const box = (
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    r = 0,
  ) => doc.save().roundedRect(x, y, w, h, r).fill(fill).restore();
  const yearLabel = tr("ANNÉE SCOLAIRE", "ACADEMIC YEAR");
  try {
    doc.image(input.logo || schoolLogo, margin, 27, { fit: [62, 62] });
  } catch {
    doc.image(schoolLogo, margin, 27, { fit: [62, 62] });
  }
  txt(input.org.name, margin + 76, 37, width - 215, 15, true, color.deep);
  txt(input.org.address, margin + 76, 58, width - 215, 9, false, color.muted);
  label(yearLabel, right - 114, 40, 114);
  txt(who.year, right - 114, 54, 114, 12, true);
  const bandY = 104,
    bandH = 96;
  box(margin, bandY, width, bandH, color.deep, 10);
  doc.save().roundedRect(margin, bandY, width, bandH, 10).clip();
  // The repeated arcs follow the open pages in the school's emblem.
  for (let i = 0; i < 6; i++) {
    doc
      .lineWidth(i === 2 ? 1.25 : 0.65)
      .strokeColor(i === 2 ? color.gold : "#44806B")
      .moveTo(right - 134 + i * 6, bandY + bandH + 16)
      .bezierCurveTo(
        right - 104 + i * 5,
        bandY + 54,
        right - 51 + i * 6,
        bandY + 75,
        right + 15,
        bandY + 10 + i * 7,
      )
      .stroke();
  }
  doc.restore();
  label(
    who.cycle.toLocaleUpperCase() + "   /   " + who.period.toLocaleUpperCase(),
    margin + 18,
    bandY + 17,
    width - 65,
    8.5,
    color.gold,
  );
  txt(
    tr("Bulletin scolaire", "School report"),
    margin + 17,
    bandY + 34,
    width - 95,
    27,
    true,
    color.white,
  );
  label(
    input.example
      ? tr("MODÈLE · DONNÉES FICTIVES", "SAMPLE · FICTITIOUS DATA")
      : tr("Publié le ", "Published on ") + date,
    margin + 19,
    bandY + 73,
    width - 85,
    8,
    "#C8DED2",
  );
  let y = bandY + bandH + 21;
  const firstWidth = width * 0.46,
    secondWidth = width * 0.31;
  const entries = [
    [tr("ÉLÈVE", "STUDENT"), who.student, margin, firstWidth],
    [tr("CLASSE", "CLASS"), who.classroom, margin + firstWidth, secondWidth],
    [
      tr("MATRICULE", "STUDENT ID"),
      who.matricule,
      margin + firstWidth + secondWidth,
      width - firstWidth - secondWidth,
    ],
  ] as const;
  let identityHeight = 0;
  for (const [key, v, x, w] of entries) {
    label(key, x, y, w - 8);
    txt(v, x, y + 14, w - 8, 12, true);
    identityHeight = Math.max(identityHeight, height(v, w - 8, 12, true));
  }
  y += identityHeight + 28;
  line(margin, y, right);
  y += 18;
  const nonNumeric =
    ["Crèche", "Maternelle"].includes(who.cycle) &&
    snapshot.rows.every((r) => r.state !== "scored");
  const scored = snapshot.rows.filter(
    (r) => r.state === "scored" && r.score !== null,
  ).length;
  const summary: [string, string][] = [
    nonNumeric
      ? [
          tr("Compétences observées", "Competencies observed"),
          String(snapshot.rows.filter((r) => r.state === "competency").length),
        ]
      : [
          tr("Moyenne pondérée", "Weighted average"),
          snapshot.average === null ? "—" : fmt(snapshot.average) + " / 20",
        ],
    [
      nonNumeric
        ? tr("Domaines abordés", "Learning areas")
        : tr("Évaluations notées", "Scored assessments"),
      nonNumeric
        ? String(new Set(snapshot.rows.map((r) => r.subject)).size)
        : scored + " / " + snapshot.rows.length,
    ],
  ];
  if (snapshot.attendance?.total)
    summary.push([
      tr("Absences · retards", "Absences · late arrivals"),
      snapshot.attendance.absent + " · " + snapshot.attendance.late,
    ]);
  const gap = 8,
    cell = (width - (summary.length - 1) * gap) / summary.length;
  summary.forEach(([name, val], i) => {
    const x = margin + i * (cell + gap);
    box(x, y, cell, 57, i === 0 ? "#E2EEE5" : color.light, 7);
    txt(name, x + 12, y + 9, cell - 24, 8.5, false, color.muted);
    txt(val, x + 12, y + 23, cell - 24, 18, true, color.green);
  });
  y += 76;
  const col0 = width * 0.42,
    col1 = nonNumeric ? width * 0.22 : width * 0.17,
    col2 = nonNumeric ? 0 : width * 0.09;
  const columns = [
    col0,
    col1,
    ...(nonNumeric ? [] : [col2]),
    width - col0 - col1 - col2,
  ];
  const header = () => {
    txt(
      nonNumeric
        ? tr("Suivi des apprentissages", "Learning progress")
        : tr("Résultats de la période", "Term results"),
      margin,
      y,
      width,
      14,
      true,
    );
    y += 27;
    box(margin, y, width, 24, "#E7EEE8", 4);
    const heads = [
      tr("Matière / évaluation", "Subject / assessment"),
      nonNumeric ? tr("Acquisition", "Attainment") : tr("Résultat", "Result"),
      ...(nonNumeric ? [] : [tr("Coef.", "Wt.")]),
      tr("Appréciation", "Comment"),
    ];
    let x = margin;
    heads.forEach((s, i) => {
      label(s, x + 8, y + 7, columns[i] - 13, 8, color.deep);
      x += columns[i];
    });
    y += 24;
  };
  const nextPage = () => {
    doc.addPage();
    label(input.org.name.toUpperCase(), margin, 32, width / 2, 9, color.green);
    txt(who.student + " · " + who.period, margin, 49, width, 13, true);
    line(margin, 73, right);
    y = 90;
  };
  header();
  const states: Record<string, string> = {
    absent: tr("Absence", "Absent"),
    exempt: tr("Dispense", "Exempt"),
    missing: tr("En attente", "Pending"),
    competency: tr("Observé", "Observed"),
  };
  for (const [index, r] of snapshot.rows.entries()) {
    const result =
      r.state === "scored" && r.score !== null
        ? fmt(r.score) + " / " + fmt(r.scale)
        : r.state === "competency"
          ? r.acquisition || r.comment || states.competency
          : states[r.state] || "—";
    const observation =
      r.state === "competency" && !r.acquisition ? "" : r.comment;
    const cols = [
      result,
      ...(nonNumeric ? [] : [r.state === "scored" ? fmt(r.weight) : "—"]),
      observation || "—",
    ];
    const subjectHeight = height(r.subject, col0 - 16, 9.5, true);
    const rowH = Math.max(
      38,
      17 + subjectHeight + height(r.title, col0 - 16, 8.5),
      ...cols.map((v, i) => 15 + height(v, columns[i + 1] - 16, 9.2, i === 0)),
    );
    if (y + rowH > limit) {
      nextPage();
      header();
    }
    if (index % 2 === 1) box(margin, y, width, rowH, "#FAFCFA");
    txt(r.subject, margin + 8, y + 7, col0 - 16, 9.5, true);
    txt(
      r.title,
      margin + 8,
      y + 9 + subjectHeight,
      col0 - 16,
      8.5,
      false,
      color.muted,
    );
    let x = margin + col0;
    cols.forEach((v, i) => {
      txt(
        v,
        x + 8,
        y + 9,
        columns[i + 1] - 16,
        9.2,
        i === 0,
        i === 0 ? color.green : color.ink,
      );
      x += columns[i + 1];
    });
    y += rowH;
    line(margin, y, right);
  }
  const note = nonNumeric
    ? tr(
        "Le niveau d’acquisition est indiqué pour chaque compétence observée.",
        "Attainment is shown for each observed competency.",
      )
    : tr(
        "Les notes sont ramenées sur 20 puis pondérées par leur coefficient. Les absences, dispenses et notes manquantes sont exclues de la moyenne.",
        "Scores are converted to a 20-point scale and weighted. Absences, exemptions and missing scores are excluded from the average.",
      );
  if (y + 105 > limit) nextPage();
  y += 12;
  txt(note, margin, y, width, 8.5, false, color.muted);
  y += height(note, width, 8.5) + 22;
  const sigW = (width - 32) / 2;
  [
    tr("Visa de la direction", "School approval"),
    tr("Signature du responsable légal", "Parent or guardian signature"),
  ].forEach((v, i) => {
    const x = margin + i * (sigW + 32);
    label(v, x, y, sigW, 9, color.deep);
    line(x, y + 37, x + sigW);
  });
  const pages = doc.bufferedPageRange().count;
  for (let n = 0; n < pages; n++) {
    doc.switchToPage(n);
    const foot = doc.page.height - 48;
    line(margin, foot, right);
    label(
      "Aimée   /   " + who.year,
      margin,
      foot + 9,
      width * 0.29,
      8,
      color.green,
    );
    const ref = tr("Réf. ", "Ref. ") + input.id + " · v" + input.revision;
    txt(
      ref,
      margin + width * 0.29,
      foot + 9,
      width * 0.58,
      7.2,
      false,
      color.muted,
    );
    label(n + 1 + " / " + pages, right - 31, foot + 9, 31, 8, color.deep);
  }
  return doc;
}
