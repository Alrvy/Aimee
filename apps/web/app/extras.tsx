"use client";
import { useState } from "react";
import { Download, FileUp, Check, Plus } from "lucide-react";
import {
  capabilities,
  denied,
  capabilityLabels,
} from "../../../packages/types/permissions";
import { roleNames } from "./ui";
import { api } from "./net";
import { useSchool, Section, Choice, Field, Table } from "./ui";
import { HistoricalFinance } from "./historical-finance";
export type FinanceView =
  | "overview"
  | "tuition"
  | "payments"
  | "expenses"
  | "cash"
  | "fees"
  | "meals"
  | "history";
export type SettingsView = "school" | "calendar" | "levels" | "grading";

export function ExtraPanels({
  section,
  financeView,
  settingsView,
}: {
  section: Section;
  financeView?: FinanceView;
  settingsView?: SettingsView;
}) {
  const { d, t, form, act, en, period, child } = useSchool();
  const [csv, setCsv] = useState(""),
    [c, setClass] = useState(""),
    [result, setResult] = useState<{ valid: number; errors: string[] } | null>(
      null,
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const role = d.user.role,
    office = ["admin", "director", "secretary"].includes(role);
  const pair = (items: { id: string; name: string }[]): Choice[] =>
    items.map((i) => [i.id, i.name]);
  const students = d.enrollments.map((e) => ({
    id: e.id,
    name:
      e.student.firstName + " " + e.student.lastName + " · " + e.classroom.name,
  }));
  const kind =
    section === "homework"
      ? "course"
      : section === "students"
        ? "photo"
        : section === "finance" && financeView === "expenses"
          ? "expense"
          : section === "settings" && settingsView === "school"
            ? "logo"
            : null;
  const owners =
    kind === "course"
      ? d.assignments.map((a) => ({
          id: a.id,
          name:
            a.subject + " · " + d.classes.find((c) => c.id === a.classId)?.name,
        }))
      : kind === "photo"
        ? students
        : kind === "expense"
          ? d.expenses.map((e) => ({ id: e.id, name: e.title }))
          : [];
  const showUpload =
    kind === "course"
      ? ["admin", "director", "teacher"].includes(role)
      : kind === "expense"
        ? ["admin", "director", "accountant"].includes(role)
        : kind === "photo"
          ? office
          : ["admin", "director"].includes(role);
  const material = d.files.filter((f) => f.kind === kind);
  const sel = (name: string, label: string, opts: Choice[]): Field => ({
    name,
    label,
    options: opts,
  });
  const button = (
    title: string,
    path: string,
    fields: Field[],
    defaults?: Record<string, unknown>,
  ) => (
    <button
      className="softBtn"
      onClick={() => form({ title, path, fields, defaults })}
    >
      <Plus size={14} />
      {title}
    </button>
  );
  const reportKind = (
    {
      classes: "class",
      finance: "finance",
      attendance: "attendance",
    } as Partial<Record<Section, string>>
  )[section];
  return (
    <>
      {section === "finance" &&
        financeView === "history" &&
        ["admin", "director", "accountant"].includes(role) && (
          <HistoricalFinance />
        )}
      {(section === "attendance" ||
        (section === "familyFees" &&
          role === "parent" &&
          d.dailyCare.length > 0)) && (
        <section className="panel modulePanel">
          <div className="panelHead">
            <h3>
              {t(
                "Suivi quotidien · Petite enfance",
                "Daily care · Early years",
              )}
            </h3>
            {["admin", "director", "teacher"].includes(role) &&
              d.enrollments.some(
                (e) =>
                  e.active &&
                  ["Crèche", "Maternelle"].includes(e.classroom.level.cycle),
              ) &&
              button(
                t("Renseigner le suivi", "Record daily care"),
                "attendance/care",
                [
                  sel(
                    "enrollmentId",
                    t("Élève", "Student"),
                    students
                      .filter((student) =>
                        d.enrollments.some(
                          (e) =>
                            e.id === student.id &&
                            e.active &&
                            ["Crèche", "Maternelle"].includes(
                              e.classroom.level.cycle,
                            ),
                        ),
                      )
                      .map((student) => [student.id, student.name]),
                  ),
                  { name: "date", label: t("Date", "Date"), type: "date" },
                  { name: "meal", label: t("Repas", "Meals"), optional: true },
                  { name: "rest", label: t("Repos", "Rest"), optional: true },
                  {
                    name: "observation",
                    label: t("Observation", "Observation"),
                    type: "textarea",
                    optional: true,
                  },
                ],
              )}
          </div>
          <Table
            headers={[
              t("Date", "Date"),
              t("Élève", "Student"),
              t("Repas", "Meals"),
              t("Repos", "Rest"),
              t("Observation", "Observation"),
            ]}
            rows={d.dailyCare.map((note) => [
              note.date,
              students.find((s) => s.id === note.enrollmentId)?.name,
              note.meal,
              note.rest,
              note.observation,
            ])}
          />
        </section>
      )}
      {reportKind &&
        !denied(d.restrictions, role, "export") &&
        (section !== "finance" ||
          (role !== "parent" && financeView === "overview")) &&
        !(section === "attendance" && ["student", "parent"].includes(role)) && (
          <div className={section === "finance" ? "actions" : "filters"}>
            <a
              className="softBtn"
              href={
                "/api/v1/print/" +
                reportKind +
                "?" +
                new URLSearchParams({
                  year: d.year.id,
                  period,
                  lang: en ? "en" : "fr",
                  class: c,
                  child,
                })
              }
            >
              <Download size={15} />
              {t("Télécharger le rapport PDF", "Download PDF report")}
            </a>
            {section !== "finance" && (
              <select
                aria-label="Classe du rapport"
                value={c}
                onChange={(e) => setClass(e.target.value)}
              >
                <option value="">
                  {t("Toutes les classes", "All classes")}
                </option>
                {d.classes.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      {section === "students" && office && (
        <section className="panel modulePanel">
          <div className="panelHead">
            <h3>{t("Mouvements de scolarité", "Enrolment changes")}</h3>
          </div>
          <div className="filters">
            {button(
              t("Réinscrire un élève", "Re-enrol student"),
              "enrollments",
              [
                sel(
                  "studentId",
                  t("Dossier existant", "Existing record"),
                  pair(d.records),
                ),
                sel(
                  "classId",
                  t("Classe de destination", "Destination class"),
                  pair(d.classes),
                ),
              ],
            )}
            <button
              className="softBtn"
              onClick={() =>
                form({
                  title: t("Transférer un élève", "Transfer student"),
                  path: "enrollments/{enrollmentId}/transfer",
                  fields: [
                    sel(
                      "enrollmentId",
                      t("Inscription actuelle", "Current enrolment"),
                      pair(students),
                    ),
                    sel(
                      "classId",
                      t("Nouvelle classe", "New class"),
                      pair(d.classes),
                    ),
                  ],
                })
              }
            >
              {t("Transfert de classe", "Class transfer")}
            </button>
          </div>
          <details className="details">
            <summary>
              {t("Importer des inscriptions", "Import enrolments")}
            </summary>
            <label className="filterGroup">
              {t("Classe", "Class")}
              <select
                value={c}
                onChange={(e) => {
                  setClass(e.target.value);
                  setResult(null);
                }}
              >
                <option value="">—</option>
                {d.classes.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="csvLabel">
              {t(
                "Une ligne par élève : prénom;nom;AAAA-MM-JJ (date facultative)",
                "One row per student: first name;last name;YYYY-MM-DD (date optional)",
              )}
              <textarea
                rows={4}
                value={csv}
                onChange={(e) => {
                  setCsv(e.target.value);
                  setResult(null);
                }}
              />
            </label>
            <button
              className="softBtn"
              disabled={!c || !csv || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  setError("");
                  setResult(
                    await api("enrollments/import", { csv, classId: c }),
                  );
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t("Vérifier les lignes", "Preview rows")}
            </button>
            {error && <p className="error">{error}</p>}
            {result && (
              <div>
                <p>
                  {result.valid} {t("ligne(s) valide(s)", "valid row(s)")}
                </p>
                {result.errors.map((e, i) => (
                  <p key={i} className="error">
                    {e}
                  </p>
                ))}
                {!result.errors.length && (
                  <button
                    className="primary"
                    onClick={() =>
                      form({
                        title: t("Confirmer l’import", "Confirm import"),
                        path: "enrollments/import",
                        fields: [],
                        defaults: { classId: c, csv, commit: true },
                      })
                    }
                  >
                    {t("Importer", "Import")}
                  </button>
                )}
              </div>
            )}
          </details>
        </section>
      )}
      {section === "staff" && (
        <section className="panel modulePanel">
          <div className="panelHead">
            <h3>
              {role === "secretary"
                ? t("Disponibilités du personnel", "Staff availability")
                : t("Contrats et disponibilités", "Contracts and availability")}
            </h3>
            {["admin", "director"].includes(role) &&
              button(
                t("Renseigner un contrat", "Set contract"),
                "staff/profiles",
                [
                  sel("userId", t("Personnel", "Staff member"), pair(d.staff)),
                  { name: "contract", label: t("Contrat", "Contract") },
                  {
                    name: "availability",
                    label: t("Disponibilités", "Availability"),
                  },
                ],
              )}
          </div>
          <Table
            headers={[
              t("Personnel", "Staff"),
              ...(role === "secretary" ? [] : [t("Contrat", "Contract")]),
              t("Disponibilités", "Availability"),
            ]}
            rows={d.profiles.map((p) => [
              d.staff.find((u) => u.id === p.userId)?.name,
              ...(role === "secretary" ? [] : [p.contract]),
              p.availability,
            ])}
          />
        </section>
      )}
      {((section === "finance" &&
        (financeView === "fees" || financeView === "meals")) ||
        section === "familyFees") && (
        <section className="panel modulePanel">
          <div className="panelHead">
            <h3>
              {financeView === "meals"
                ? t("Tarifs de cantine", "Meal fees")
                : t("Échéancier des frais", "Fee instalments")}
            </h3>
            {["admin", "director", "accountant"].includes(role) &&
              button(
                financeView === "meals"
                  ? t("Ajouter un tarif de cantine", "Add a meal fee")
                  : t("Configurer des frais", "Configure fees"),
                "finance/schedules",
                [
                  sel("levelId", t("Niveau", "Grade level"), pair(d.levels)),
                  { name: "title", label: t("Type de frais", "Fee type") },
                  { name: "amount", label: "FCFA", type: "number", min: 0 },
                  ...(financeView === "meals"
                    ? []
                    : [
                        sel("category", t("Catégorie", "Category"), [
                          ["inscription", "Inscription"],
                          ["scolarite", "Scolarité"],
                          ["livres", "Livres"],
                        ]),
                      ]),
                  sel("validated", t("État du tarif", "Fee status"), [
                    ["false", t("Brouillon", "Draft")],
                    ["true", t("Validé", "Approved")],
                  ]),
                  {
                    name: "due",
                    label: t("Échéance", "Due date"),
                    type: "date",
                  },
                ],
                {
                  yearId: d.year.id,
                  ...(financeView === "meals" ? { category: "cantine" } : {}),
                },
              )}
          </div>
          <Table
            headers={[
              ...(role === "parent" ? [t("Élève", "Student")] : []),
              t("Frais", "Fee"),
              t("Échéance", "Due date"),
              "XOF",
              ...(financeView === "meals" ? [t("État", "Status")] : []),
            ]}
            pageSize={section === "finance" ? 6 : undefined}
            rows={
              role === "parent"
                ? d.invoices.flatMap((i) =>
                    i.lines.map((l) => [
                      students.find((s) => s.id === i.enrollmentId)?.name,
                      l.title,
                      l.due.slice(0, 10),
                      l.amount,
                    ]),
                  )
                : d.schedules
                    .filter(
                      (fee) =>
                        (fee.category === "cantine") ===
                        (financeView === "meals"),
                    )
                    .map((l) => [
                      l.title +
                        " · " +
                        d.levels.find((g) => g.id === l.levelId)?.name,
                      l.due.slice(0, 10),
                      l.amount,
                      ...(financeView === "meals"
                        ? [
                            l.validated
                              ? t("Validé", "Approved")
                              : t("Brouillon", "Draft"),
                          ]
                        : []),
                    ])
            }
          />
        </section>
      )}
      {section === "finance" &&
        financeView === "cash" &&
        ["admin", "director", "accountant"].includes(role) && (
          <section className="panel modulePanel">
            <div className="panelHead">
              <h3>{t("Salaires", "Salaries")}</h3>
              {role !== "director" &&
                button(
                  t("Enregistrer un salaire", "Record salary"),
                  "finance/salaries",
                  [
                    sel(
                      "staffId",
                      t("Salarié", "Employee"),
                      pair(d.payrollStaff),
                    ),
                    { name: "month", label: t("Mois", "Month"), type: "month" },
                    { name: "amount", label: "XOF", type: "number", min: 1 },
                  ],
                  { yearId: d.year.id },
                )}
            </div>
            <Table
              headers={[t("Salarié", "Employee"), t("Mois", "Month"), "XOF"]}
              pageSize={6}
              rows={d.salaries.map((s) => [
                s.staff.name,
                s.month,
                s.expense.amount,
              ])}
            />
          </section>
        )}
      {section === "settings" && settingsView === "grading" && (
        <section className="panel modulePanel">
          <div className="panelHead">
            <h3>{t("Règles d’évaluation", "Assessment rules")}</h3>
            {button(
              t("Modifier les règles", "Edit rules"),
              "settings/grading",
              [
                sel(
                  "precision",
                  t("Décimales des moyennes", "Average decimals"),
                  ["0", "1", "2"].map((v) => [v, v]),
                ),
                {
                  name: "competencies",
                  label: t(
                    "Niveaux de compétence, séparés par des virgules",
                    "Competency levels, separated by commas",
                  ),
                  initial: d.grading.competencies.join(", "),
                },
              ],
            )}
          </div>
          <div className="details">
            {d.grading.competencies.join(" · ")}
            <p>
              {t("Décimales", "Decimals")} · {d.grading.precision}
            </p>
          </div>
        </section>
      )}
      {section === "accounts" && role === "admin" && (
        <section className="panel modulePanel">
          <div className="panelHead">
            <h3>{t("Habilitations par rôle", "Role permissions")}</h3>
          </div>
          <Table
            headers={[
              t("Rôle", "Role"),
              t("Permission", "Permission"),
              t("Accès", "Access"),
              "Action",
            ]}
            pageSize={7}
            rows={Object.entries(capabilities).flatMap(([k, roles]) =>
              roles.map((r) => {
                const denied = d.restrictions.some(
                  (x) => x.role === r && x.capability === k && x.denied,
                );
                const title = denied
                  ? t("Autoriser", "Enable")
                  : t("Suspendre", "Suspend");
                return [
                  roleNames[r][en ? 1 : 0],
                  capabilityLabels[k as keyof typeof capabilities][en ? 1 : 0],
                  denied
                    ? t("Suspendu", "Suspended")
                    : t("Autorisé", "Allowed"),
                  <button
                    key={r + k}
                    className="textBtn"
                    onClick={() =>
                      form({
                        title,
                        path: "settings/permissions",
                        fields: [],
                        defaults: {
                          capability: k,
                          role: r,
                          access: denied ? "on" : "off",
                        },
                      })
                    }
                  >
                    {title}
                  </button>,
                ];
              }),
            )}
          />
        </section>
      )}
      {section === "settings" && settingsView === "levels" && (
        <section className="panel modulePanel">
          <div className="panelHead">
            <h3>{t("Niveaux scolaires", "Grade levels")}</h3>
            {button(
              t("Configurer un niveau", "Configure level"),
              "settings/levels",
              [
                {
                  ...sel(
                    "id",
                    t(
                      "Niveau à modifier (vide pour créer)",
                      "Level to edit (blank to create)",
                    ),
                    pair(d.levels),
                  ),
                  optional: true,
                },
                { name: "name", label: t("Nom", "Name") },
                sel(
                  "cycle",
                  "Cycle",
                  ["Crèche", "Maternelle", "Primaire", "Collège"].map((x) => [
                    x,
                    x,
                  ]),
                ),
                { name: "fee", label: "XOF", type: "number", min: 0 },
              ],
            )}
          </div>
        </section>
      )}
      {kind && (showUpload || material.length > 0) && (
        <section className="panel modulePanel">
          <div className="panelHead">
            <h3>
              {
                {
                  course: t("Supports de cours", "Course materials"),
                  expense: t("Justificatifs", "Supporting documents"),
                  photo: t("Photos des dossiers", "Student photos"),
                  logo: t("Logo de l’établissement", "School logo"),
                }[kind]
              }
            </h3>
            {kind === "logo" &&
              material.length > 0 &&
              !d.org.useOriginalLogo && (
                <button
                  className="softBtn"
                  onClick={() =>
                    form({
                      title: t(
                        "Rétablir le logo d’origine",
                        "Restore the original logo",
                      ),
                      path: "settings/restore-logo",
                      fields: [],
                      description: t(
                        "Le logo Aimée d’origine apparaîtra dans le menu et sur les prochains PDF.",
                        "The original Aimée logo will appear in the menu and on newly generated PDFs.",
                      ),
                    })
                  }
                >
                  {t("Rétablir le logo d’origine", "Restore the original logo")}
                </button>
              )}
            {showUpload &&
              button(
                t("Déposer un fichier", "Upload file"),
                "files",
                [
                  ...(kind === "logo"
                    ? []
                    : [
                        sel(
                          "ownerId",
                          t("Associer à", "Associate with"),
                          pair(owners),
                        ),
                      ]),
                  { name: "title", label: t("Titre", "Title") },
                  {
                    name: "file",
                    type: "file",
                    label: t("Fichier · 2 Mo maximum", "File · 2 MB maximum"),
                  },
                ],
                { kind, ...(kind === "logo" ? { ownerId: d.org.id } : {}) },
              )}
          </div>
          <Table
            headers={[t("Titre", "Title"), "Format", ""]}
            pageSize={kind === "expense" || kind === "logo" ? 6 : undefined}
            rows={material.map((f) => [
              f.title,
              f.mime,
              <a key={f.id} className="textBtn" href={"/api/v1/files/" + f.id}>
                <Download size={14} />
                {t("Télécharger", "Download")}
              </a>,
            ])}
          />
        </section>
      )}
    </>
  );
}
