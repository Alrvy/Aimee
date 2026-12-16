"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Table, useSchool } from "./ui";

export function OfficialTuitionPlans() {
  const { d, money, t } = useSchool();
  if (!d.tuition) return null;

  const rows = new Map<
    string,
    [string, string, string, string, string, string]
  >();
  for (const { levelId, tuition, meals } of d.tuition.plans) {
    if (tuition.length !== 3 || meals.length !== 3) continue;
    const level = d.levels.find((item) => item.id === levelId);
    if (!level) continue;
    const cycle =
      {
        Maternelle: t("Jardin", "Preschool"),
        Primaire: t("Premier cycle", "Primary"),
        Collège: t("Second cycle", "Middle school"),
      }[level.cycle] ?? level.cycle;
    const withMeals = tuition.map((amount, month) => amount + meals[month]);
    for (const [label, amounts] of [
      [t("Sans cantine", "Without meals"), tuition],
      [t("Avec cantine", "With meals"), withMeals],
    ] as const) {
      rows.set(JSON.stringify([cycle, label, amounts]), [
        cycle,
        label,
        money(amounts[0]),
        money(amounts[1]),
        money(amounts[2]),
        money(amounts.reduce((sum, amount) => sum + amount, 0)),
      ]);
    }
  }

  return (
    <section className="panel modulePanel">
      <div className="panelHead">
        <h3>{t("Barème officiel d’Aimée", "Official Aimée fees")}</h3>
      </div>
      <Table
        headers={[
          t("Cycle", "School cycle"),
          t("Forfait", "Plan"),
          t("Début octobre", "Early October"),
          t("Début janvier", "Early January"),
          t("Début mars", "Early March"),
          t("Total annuel", "Annual total"),
        ]}
        rows={[...rows.values()]}
      />
    </section>
  );
}

export function TuitionBalances() {
  const { d, money, t } = useSchool();
  const [query, setQuery] = useState("");
  const [classroom, setClassroom] = useState("");
  if (!d.tuition) return null;

  const normalize = (name: string) =>
    name
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase();
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const classrooms = [...new Set(d.tuition.students.map((s) => s.classroom))];
  const rows = d.tuition.students.filter((s) => {
    const identity = normalize(`${s.firstName} ${s.lastName} ${s.matricule}`);
    return (
      (!classroom || s.classroom === classroom) &&
      terms.every((term) => identity.includes(term))
    );
  });
  const searchLabel = t("Nom, prénom ou matricule", "Name or student number");

  return (
    <section className="panel modulePanel">
      <div className="panelHead">
        <h3>
          {t(
            "Reste annuel de scolarité par élève",
            "Annual tuition balance by student",
          )}
        </h3>
      </div>
      <div className="filters">
        <label>
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <select
          aria-label={t("Classe", "Class")}
          value={classroom}
          onChange={(event) => setClassroom(event.target.value)}
        >
          <option value="">{t("Toutes les classes", "All classes")}</option>
          {classrooms
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
            .map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
        </select>
      </div>
      <Table
        key={JSON.stringify([query, classroom])}
        pageSize={8}
        headers={[
          t("Élève", "Student"),
          t("Classe", "Class"),
          t("Scolarité nette", "Net tuition"),
          t("Réglé dans Excel", "Paid in Excel"),
          t("Autres encaissements", "Other receipts"),
          t("Reste annuel", "Annual balance"),
        ]}
        rows={rows.map((student) => [
          `${student.firstName} ${student.lastName}`,
          student.classroom,
          student.annual === null
            ? "—"
            : money(student.annual - student.discount),
          money(student.importedPaid),
          money(student.paid),
          student.annual === null
            ? t("Barème non renseigné", "Fees not set")
            : student.balance === null
              ? t("Paiements à vérifier", "Check payments")
              : student.balance < 0
                ? t("Avance", "Credit") + " · " + money(-student.balance)
                : money(student.balance),
        ])}
      />
    </section>
  );
}
