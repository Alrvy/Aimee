import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { finished } from "node:stream/promises";
import { reportCard, type ReportRow } from "../apps/api/src/report-card";
import { average } from "../packages/utils/school";

const org = {
  name: "École privée Aimée Bilingue",
  address: "Quartier Hippodrome, Bamako",
  phone: "+223 78 78 55 01",
};
const scored = (
  subject: string,
  title: string,
  score: number,
  scale: number,
  weight: number,
  comment: string,
): ReportRow => ({
  subject,
  title,
  score,
  scale,
  weight,
  comment,
  state: "scored",
});
const observed = (
  subject: string,
  title: string,
  acquisition: string,
  comment: string,
): ReportRow => ({
  subject,
  title,
  score: null,
  scale: 20,
  weight: 1,
  state: "competency",
  acquisition,
  comment,
});
const samples = [
  {
    slug: "primaire",
    student: "Mina Exemple",
    classroom: "5e année A",
    cycle: "Primaire",
    rows: [
      scored(
        "Français",
        "Lecture et compréhension",
        16,
        20,
        2,
        "Repère les idées essentielles et justifie ses réponses.",
      ),
      scored(
        "Mathématiques",
        "Fractions et problèmes",
        8,
        10,
        2,
        "Les calculs sont précis. Détailler davantage les étapes.",
      ),
      scored(
        "English",
        "Oral expression",
        17,
        20,
        1,
        "Vocabulaire varié et prise de parole assurée.",
      ),
      scored(
        "Sciences",
        "Le cycle de l’eau",
        15,
        20,
        1,
        "Explique clairement les étapes à partir d’un schéma.",
      ),
      {
        ...scored(
          "Histoire-géographie",
          "Lire une carte",
          0,
          20,
          1,
          "Évaluation à reprogrammer.",
        ),
        state: "absent",
        score: null,
      },
    ],
  },
  {
    slug: "maternelle",
    student: "Sami Exemple",
    classroom: "Grande section A",
    cycle: "Maternelle",
    rows: [
      observed(
        "Langage oral",
        "Raconter un événement",
        "Acquis",
        "Organise un récit court et choisit des mots précis.",
      ),
      observed(
        "Premiers nombres",
        "Comparer deux collections",
        "En cours",
        "Dénombre jusqu’à dix avec un repère visuel.",
      ),
      observed(
        "Motricité",
        "Suivre un parcours",
        "Acquis",
        "Coordonne ses mouvements et respecte les consignes.",
      ),
      observed(
        "Éveil artistique",
        "Composer avec des formes",
        "Acquis",
        "Associe formes et couleurs avec soin.",
      ),
      observed(
        "Vie en groupe",
        "Écouter et coopérer",
        "En cours",
        "Prend progressivement sa place dans les échanges.",
      ),
    ],
  },
];
async function main() {
  const dir = "apps/web/public/modeles";
  await mkdir(dir, { recursive: true });
  for (const [i, s] of samples.entries()) {
    const identity = {
      student: s.student,
      classroom: s.classroom,
      cycle: s.cycle,
      year: "2026 – 2027",
      period: "Trimestre 1",
      matricule: "DÉMO-00" + (i + 1),
    };
    const doc = reportCard({
      org,
      identity,
      snapshot: {
        rows: s.rows,
        average: average(s.rows),
        attendance: { total: 54, absent: i ? 0 : 1, late: 1 },
      },
      example: true,
      revision: 1,
      id: "MODELE-0" + (i + 1),
      published: new Date("2026-12-03T12:00:00Z"),
    });
    const out = createWriteStream(dir + "/bulletin-" + s.slug + ".pdf");
    doc.pipe(out);
    doc.end();
    await finished(out);
  }
}
main();
