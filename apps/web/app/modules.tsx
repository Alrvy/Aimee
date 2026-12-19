"use client";
import type { Workspace } from "../../../packages/types/view";
import { schoolDefaults } from "../../../packages/types/school-defaults";
import { denied } from "../../../packages/types/permissions";
import { useState } from "react";
import {
  Plus,
  Users,
  GraduationCap,
  Archive,
  Clock3,
  Download,
  ArrowRight,
  Search,
  Mail,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  useSchool,
  Field,
  Choice,
  Table,
  Pill,
  Avatar,
  Section,
  roleNames,
  sections,
} from "./ui";
import { useQuery } from "@tanstack/react-query";
import { api } from "./net";
import { ExtraPanels, type FinanceView, type SettingsView } from "./extras";
import { ImportedPayments } from "./historical-finance";
import { OfficialTuitionPlans, TuitionBalances } from "./tuition";
import { SchoolSchedule } from "./school-schedule";
import { Roll } from "./roll";
import { GradeSheet } from "./grade-sheet";
function WorkspaceTabs<V extends string>({
  label,
  views,
  active,
  select,
  actions,
}: {
  label: string;
  views: readonly (readonly [V, string])[];
  active: V;
  select: (view: V) => void;
  actions?: React.ReactNode;
}) {
  return (
    <div className="studentToolbar">
      <div className="studentTabs" role="group" aria-label={label}>
        {views.map(([view, title]) => (
          <button
            key={view}
            aria-pressed={active === view}
            onClick={() => select(view)}
          >
            {title}
          </button>
        ))}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}

export function Modules({ section: s }: { section: Section }) {
  const { d, t, en, money, form, act, go, period } = useSchool(),
    role = d.user.role;
  const [q, search] = useState(""),
    [cl, setCl] = useState(""),
    [page, setPage] = useState(1),
    [studentPageSize, setStudentPageSize] = useState(9),
    [sort, setSort] = useState("asc"),
    [studentStatus, setStudentStatus] = useState(""),
    [studentView, setStudentView] = useState<
      "list" | "profiles" | "enrolments"
    >("list");
  const [selectedFinanceView, setFinanceView] =
    useState<FinanceView>("overview");
  const financeView =
    selectedFinanceView === "tuition" && !d.tuition
      ? "overview"
      : selectedFinanceView;
  const [mealSearch, setMealSearch] = useState("");
  const [paymentView, setPaymentView] = useState<"live" | "imported" | null>(
    null,
  );
  const [settingsView, setSettingsView] = useState<SettingsView>("school");
  const [gradeSheet, setGradeSheet] = useState("");
  const selectedAssessment = d.assessments.find(
    (item) => item.id === gradeSheet && item.status === "draft",
  );
  const admin = role === "admin",
    dir = admin || role === "director",
    office = dir || role === "secretary",
    teach = dir || role === "teacher",
    cash = dir || role === "accountant";
  const opts = (a: { id: string; name: string }[]): Choice[] =>
    a.map((x) => [x.id, x.name]);
  const students = d.enrollments.map((e) => ({
    id: e.id,
    name:
      e.student.firstName + " " + e.student.lastName + " · " + e.classroom.name,
  }));
  const who = (id: string) => students.find((e) => e.id === id)?.name || "—";
  const as = d.assignments.map((a) => ({
    id: a.id,
    name:
      a.subject +
      " · " +
      (d.classes.find((c) => c.id === a.classId)?.name || ""),
  }));
  const aName = (id: string) => as.find((a) => a.id === id)?.name || "—";
  const sel = (
    name: string,
    label: string,
    options: Choice[],
    optional = false,
  ): Field => ({ name, label, options, optional });
  const input = (
    name: string,
    label: string,
    type = "text",
    optional = false,
    initial?: string,
  ): Field => ({ name, label, type, optional, initial });
  const student = sel("enrollmentId", t("Élève", "Student"), opts(students)),
    assign = sel("assignmentId", t("Affectation", "Assignment"), opts(as)),
    cls = sel("classId", t("Classe", "Class"), opts(d.classes)),
    per = sel("periodId", t("Période", "Period"), opts(d.year.periods));
  const status: Record<string, string> = {
    draft: t("Brouillon", "Draft"),
    submitted: t("Soumise", "Submitted"),
    validated: t("Validée", "Validated"),
    published: t("Publiée", "Published"),
    present: t("Présent", "Present"),
    absent: t("Absent", "Absent"),
    late: t("Retard", "Late"),
  };
  const actBtn = (
    title: string,
    path: string,
    fields: Field[],
    defaults: Record<string, unknown> = {},
    compact = false,
  ) => (
    <button
      className={compact ? "textBtn" : "primary"}
      onClick={() => form({ title, path, fields, defaults })}
    >
      {!compact && <Plus size={16} />} {title}
    </button>
  );
  const pdf = (kind: string, id: string, label: string) => (
    <a className="textBtn" href={"/api/v1/documents/" + kind + "/" + id}>
      <Download size={14} />
      {label}
    </a>
  );
  const exp = (kind: string, fmt: string) =>
    denied(d.restrictions, role, "export") ? null : (
      <a
        className="softBtn"
        href={
          "/api/v1/documents/export/" +
          kind +
          "?format=" +
          fmt +
          "&year=" +
          d.year.id +
          "&class=" +
          cl +
          "&period=" +
          period
        }
      >
        <Download size={14} />
        {fmt.toUpperCase()}
      </a>
    );
  const table = (h: string[], r: React.ReactNode[][], pageSize?: number) => (
    <Table headers={h} rows={r} pageSize={pageSize} />
  );
  const financeTable = (h: string[], r: React.ReactNode[][]) => table(h, r, 6);
  const date = (s: string) => s.slice(0, 10);
  const title = sections.find((v) => v[0] === s)![en ? 2 : 1];
  const panel = (
    heading: string,
    node: React.ReactNode,
    buttons?: React.ReactNode,
  ) => (
    <section className="panel modulePanel">
      <div className="panelHead">
        <h3>{heading}</h3>
        <div className="actions">{buttons}</div>
      </div>
      {node}
    </section>
  );
  const pageData = useQuery({
    queryKey: [
      "students",
      d.user.id,
      d.year.id,
      q,
      cl,
      page,
      sort,
      studentStatus,
      studentPageSize,
      d.enrollments.length,
    ],
    queryFn: () =>
      api<{
        items: {
          id: string;
          active: boolean;
          student: {
            id: string;
            matricule: string;
            firstName: string;
            lastName: string;
            archived: boolean;
            birthDate?: string | null;
            sex?: string | null;
          };
          classroom: { name: string };
        }[];
        total: number;
      }>(
        "students?" +
          new URLSearchParams({
            year: d.year.id,
            q,
            class: cl,
            page: String(page),
            size: String(studentPageSize),
            sort,
            status: studentStatus,
          }),
      ),
    enabled: s === "students",
  });
  const enroll = actBtn(
    t("Inscrire un élève", "Enrol student"),
    "enrollments",
    [
      input("firstName", t("Prénom", "First name")),
      input("lastName", t("Nom", "Last name")),
      input("birthDate", t("Date de naissance", "Date of birth"), "date", true),
      cls,
      sel(
        "sex",
        t("Sexe", "Sex"),
        [
          ["F", "F"],
          ["M", "M"],
        ],
        true,
      ),
      input("address", t("Adresse du domicile", "Home address"), "text", true),
      input("postalCode", t("Code postal", "Postal code"), "text", true),
      input("city", t("Ville", "City"), "text", true),
      sel(
        "parentId",
        t("Parent associé", "Linked parent"),
        opts(d.guardians),
        true,
      ),
      input("contact", t("Téléphone", "Phone"), "tel", true),
    ],
  );
  if (s === "students") {
    const active = d.enrollments.filter(
      (e) => e.active && !e.student.archived,
    ).length;
    const archived = d.enrollments.filter((e) => e.student.archived).length;
    const summary = [
      {
        label: t("Dossiers de l’année", "Records this year"),
        count: d.enrollments.length,
        icon: Users,
      },
      {
        label: t("Inscriptions actives", "Active enrolments"),
        count: active,
        icon: GraduationCap,
      },
      {
        label: t("Inscriptions inactives", "Inactive enrolments"),
        count: d.enrollments.length - active - archived,
        icon: Clock3,
      },
      {
        label: t("Dossiers archivés", "Archived records"),
        count: archived,
        icon: Archive,
      },
    ];
    const tabs = [
      ["list", t("Liste des élèves", "Student list")],
      ["profiles", t("Profils", "Profiles")],
      ...(office
        ? ([["enrolments", t("Inscriptions", "Enrolments")]] as const)
        : []),
    ] as const;
    const records = pageData.data?.items ?? [];
    const canManage = office && !denied(d.restrictions, role, "enrol");

    const pictures = new Map(
      d.files
        .filter((file) => file.kind === "photo")
        .map((file) => [file.ownerId, file.id]),
    );
    const portrait = (e: (typeof records)[number], index: number) => {
      const picture = pictures.get(e.id);
      return picture ? (
        <img
          className="studentPortrait"
          width={32}
          height={32}
          src={"/api/v1/files/" + picture}
          alt=""
        />
      ) : (
        <Avatar
          name={e.student.firstName + " " + e.student.lastName}
          index={index}
        />
      );
    };
    function statusLabel(e: (typeof records)[number]) {
      return e.student.archived
        ? t("Archivé", "Archived")
        : e.active
          ? t("Inscrit", "Enrolled")
          : t("Inactif", "Inactive");
    }
    return (
      <>
        <WorkspaceTabs
          label={t("Vues des élèves", "Student views")}
          views={tabs}
          active={studentView}
          select={setStudentView}
          actions={
            office && (
              <>
                {enroll}
                {exp("students", "xlsx")}
              </>
            )
          }
        />
        <div className="studentWorkspace">
          <section
            className="studentSummary"
            aria-label={t("Effectifs de l’année", "School year totals")}
          >
            {summary.map(({ label, count, icon: Icon }) => (
              <div className="studentSummaryCard" key={label}>
                <span className="studentSummaryIcon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div>
                  <strong>{count}</strong>
                  <span>{label}</span>
                </div>
              </div>
            ))}
            <div className="studentIllustration" aria-hidden="true" />
          </section>
          {panel(
            studentView === "profiles"
              ? t("Profils des élèves", "Student profiles")
              : studentView === "enrolments"
                ? t("Inscriptions de l’année", "Enrolments for the year")
                : t("Liste des élèves", "Student list"),
            <>
              <div className="filters">
                <label>
                  <Search size={16} />
                  <input
                    aria-label={t("Recherche", "Search")}
                    value={q}
                    onChange={(e) => {
                      search(e.target.value);
                      setPage(1);
                    }}
                    placeholder={t(
                      "Nom, prénom ou matricule…",
                      "First name, surname or student ID…",
                    )}
                  />
                </label>
                <select
                  aria-label="Classe"
                  value={cl}
                  onChange={(e) => {
                    setCl(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">
                    {t("Toutes les classes", "All classes")}
                  </option>
                  {d.classes.map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={t("Statut", "Status")}
                  value={studentStatus}
                  onChange={(e) => {
                    setStudentStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">
                    {t("Tous les statuts", "All statuses")}
                  </option>
                  <option value="active">{t("Inscrits", "Enrolled")}</option>
                  <option value="inactive">{t("Inactifs", "Inactive")}</option>
                  <option value="archived">{t("Archivés", "Archived")}</option>
                </select>
                <button
                  className="softBtn"
                  onClick={() => setSort(sort === "asc" ? "desc" : "asc")}
                >
                  {sort === "asc" ? "A → Z" : "Z → A"}
                </button>
              </div>
              {pageData.isError ? (
                <button className="softBtn" onClick={() => pageData.refetch()}>
                  {t("Réessayer", "Retry")}
                </button>
              ) : studentView === "profiles" && records.length ? (
                <div className="studentProfiles">
                  {records.map((e, index) => (
                    <article className="studentProfile" key={e.id}>
                      {portrait(e, index)}
                      <h4>
                        {e.student.firstName} {e.student.lastName}
                      </h4>
                      <p>
                        {e.classroom.name} · {e.student.matricule}
                      </p>
                      <Pill>{statusLabel(e)}</Pill>
                      {office &&
                        pdf(
                          "dossier",
                          e.id,
                          t("Dossier d’inscription", "Enrolment file"),
                        )}
                    </article>
                  ))}
                </div>
              ) : (
                table(
                  [
                    t("Matricule", "Student ID"),
                    t("Élève", "Student"),
                    t("Classe", "Class"),
                    ...(office
                      ? [t("Sexe", "Sex"), t("Naissance", "Date of birth")]
                      : []),
                    t("Statut", "Status"),
                    t("Dossier", "Record"),
                  ],
                  records.map((e, i) => [
                    e.student.matricule,
                    <span key={e.id} className="person">
                      {portrait(e, i)}
                      {e.student.firstName} {e.student.lastName}
                    </span>,
                    e.classroom.name,
                    ...(office
                      ? [
                          e.student.sex || "—",
                          e.student.birthDate
                            ? new Date(e.student.birthDate).toLocaleDateString(
                                en ? "en-GB" : "fr-FR",
                                {
                                  timeZone: "UTC",
                                },
                              )
                            : "—",
                        ]
                      : []),
                    <span
                      key="status"
                      className={
                        "pill " +
                        (!e.active || e.student.archived ? "statusNeutral" : "")
                      }
                    >
                      {statusLabel(e)}
                    </span>,
                    office ? (
                      <div className="actions">
                        {pdf(
                          "certificate",
                          e.id,
                          t("Certificat", "Certificate"),
                        )}
                        {canManage && (
                          <>
                            {actBtn(
                              t("Modifier", "Edit"),
                              "students/" + e.student.id + "/edit",
                              [
                                input(
                                  "firstName",
                                  t("Prénom", "First name"),
                                  "text",
                                  false,
                                  e.student.firstName,
                                ),
                                input(
                                  "lastName",
                                  t("Nom", "Last name"),
                                  "text",
                                  false,
                                  e.student.lastName,
                                ),
                                input(
                                  "birthDate",
                                  t("Date de naissance", "Date of birth"),
                                  "date",
                                  true,
                                  e.student.birthDate?.slice(0, 10),
                                ),
                                {
                                  ...sel(
                                    "sex",
                                    t("Sexe", "Sex"),
                                    [
                                      ["F", "F"],
                                      ["M", "M"],
                                    ],
                                    true,
                                  ),
                                  initial: e.student.sex ?? undefined,
                                },
                              ],
                              { birthDate: null, sex: null },
                              true,
                            )}
                            <button
                              className="textBtn dangerAction"
                              onClick={() =>
                                form({
                                  title:
                                    t("Supprimer l’élève", "Delete student") +
                                    " · " +
                                    e.student.firstName +
                                    " " +
                                    e.student.lastName,
                                  path: "students/" + e.student.id + "/delete",
                                  fields: [],
                                  description: t(
                                    "Le dossier, son inscription et ses pointages seront retirés définitivement.",
                                    "The record, enrolment and attendance entries will be permanently deleted.",
                                  ),
                                })
                              }
                            >
                              {t("Supprimer", "Delete")}
                            </button>
                          </>
                        )}
                        {!e.student.archived &&
                          actBtn(
                            t("Archiver", "Archive"),
                            "students/" + e.student.id + "/archive",
                            [],
                            {},
                            true,
                          )}
                      </div>
                    ) : (
                      "—"
                    ),
                  ]),
                )
              )}
              <div className="paging">
                <small>
                  {pageData.data?.total || 0} {t("élèves", "students")}
                </small>
                <label>
                  <select
                    aria-label={t("Élèves par page", "Students per page")}
                    value={studentPageSize}
                    onChange={(e) => {
                      setStudentPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                  >
                    {[7, 9, 12, 24].map((size) => (
                      <option key={size} value={size}>
                        {size} {t("par page", "per page")}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  aria-label="Previous"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft size={15} />
                </button>
                {page}
                <button
                  aria-label="Next"
                  disabled={
                    page * studentPageSize >= (pageData.data?.total || 0)
                  }
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </>,
          )}
        </div>
        {studentView === "enrolments" && (
          <div className="moduleBoard">
            <ExtraPanels section="students" />
          </div>
        )}
      </>
    );
  }
  if (s === "classes") {
    const classFields = (cls?: Workspace["classes"][number]): Field[] => [
      input("name", t("Nom", "Name"), "text", false, cls?.name),
      {
        ...sel("levelId", t("Niveau", "Level"), opts(d.levels)),
        initial: cls?.levelId,
      },
      {
        ...input(
          "capacity",
          t("Capacité", "Capacity"),
          "number",
          true,
          cls?.capacity?.toString(),
        ),
        min: 1,
      },
    ];
    return (
      <>
        {panel(
          title,
          table(
            [
              t("Classe", "Class"),
              t("Cycle", "Cycle"),
              t("Effectif", "Students"),
              t("Capacité", "Capacity"),
              ...(dir ? ["Actions"] : []),
            ],
            d.classes.map((c) => [
              c.name,
              c.level.cycle,
              d.enrollments.filter((e) => e.active && e.classId === c.id)
                .length,
              c.capacity || "—",
              ...(dir
                ? [
                    <div className="actions" key="actions">
                      <button
                        className="textBtn"
                        onClick={() =>
                          form({
                            title:
                              t("Modifier la classe", "Edit class") +
                              " · " +
                              c.name,
                            path: "classes/" + c.id + "/edit",
                            fields: classFields(c),
                            defaults: { capacity: null },
                          })
                        }
                      >
                        {t("Modifier", "Edit")}
                      </button>
                      <button
                        className="textBtn dangerAction"
                        onClick={() =>
                          form({
                            title:
                              t("Supprimer la classe", "Delete class") +
                              " · " +
                              c.name,
                            path: "classes/" + c.id + "/delete",
                            fields: [],
                            description: t(
                              "Seule une classe sans inscription, affectation ni annonce peut être supprimée.",
                              "Only a class without enrolments, assignments or announcements can be deleted.",
                            ),
                          })
                        }
                      >
                        {t("Supprimer", "Delete")}
                      </button>
                    </div>,
                  ]
                : []),
            ]),
          ),
          dir
            ? actBtn(
                t("Créer une classe", "Create class"),
                "classes",
                classFields(),
                { yearId: d.year.id },
              )
            : null,
        )}
        {panel(
          t("Affectations", "Teaching assignments"),
          table(
            [
              t("Enseignant", "Teacher"),
              t("Matière et classe", "Subject and class"),
            ],
            d.assignments.map((a) => [a.teacher.name, aName(a.id)]),
          ),
          dir
            ? actBtn(t("Affecter", "Assign"), "assignments", [
                sel(
                  "teacherId",
                  t("Enseignant", "Teacher"),
                  opts(d.staff.filter((u) => u.role === "teacher")),
                ),
                cls,
                input("subject", t("Matière", "Subject")),
              ])
            : null,
        )}
      </>
    );
  }
  if (s === "staff" || s === "accounts") {
    const users = (s === "staff" ? d.staff : d.users).filter((u) =>
      [u.name, u.email, roleNames[u.role]?.[en ? 1 : 0]].some((value) =>
        value?.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()),
      ),
    );
    return panel(
      title,
      <>
        <div className="filters">
          <input
            type="search"
            aria-label={t("Rechercher un utilisateur", "Find a user")}
            placeholder={t("Nom, e-mail ou rôle…", "Name, email or role…")}
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div key={s === "accounts" ? q : s}>
          {table(
            [
              t("Nom", "Name"),
              "Email",
              t("Fonction", "Role"),
              t("Statut", "Status"),
              s === "accounts" ? "Action" : "",
            ],
            users.map((u) => [
              u.name,
              u.email,
              roleNames[u.role]?.[en ? 1 : 0],
              <Pill key="active">
                {u.active ? t("Actif", "Active") : t("Inactif", "Inactive")}
              </Pill>,
              s === "accounts" ? (
                <div className="actions" key="actions">
                  <button
                    className="textBtn"
                    onClick={() =>
                      form({
                        title:
                          t("Modifier le compte", "Edit account") +
                          " · " +
                          u.name,
                        path: "users/" + u.id + "/edit",
                        fields: [
                          input(
                            "name",
                            t("Nom complet", "Full name"),
                            "text",
                            false,
                            u.name,
                          ),
                          input("email", "Email", "email", false, u.email),
                        ],
                      })
                    }
                  >
                    {t("Modifier", "Edit")}
                  </button>
                  {u.id !== d.user.id && (
                    <>
                      {actBtn(
                        u.active
                          ? t("Désactiver", "Deactivate")
                          : t("Activer", "Activate"),
                        "users/" + u.id + "/toggle",
                        [],
                        {},
                        true,
                      )}
                      <button
                        className="textBtn dangerAction"
                        onClick={() =>
                          form({
                            title:
                              t("Supprimer le compte", "Delete account") +
                              " · " +
                              u.name,
                            path: "users/" + u.id + "/delete",
                            fields: [],
                            description: t(
                              "Ce compte sera retiré de la liste et ses sessions seront fermées. Les dossiers scolaires et les écritures associées seront conservés.",
                              "This account will be removed and its sessions closed. Linked school and financial records will be kept.",
                            ),
                          })
                        }
                      >
                        {t("Supprimer", "Delete")}
                      </button>
                    </>
                  )}
                </div>
              ) : (
                ""
              ),
            ]),
            s === "accounts" ? 10 : undefined,
          )}
        </div>
      </>,
      admin
        ? actBtn(t("Créer un compte", "Create account"), "users", [
            input("name", t("Nom complet", "Full name")),
            input("email", "Email", "email"),
            sel(
              "role",
              t("Rôle", "Role"),
              Object.entries(roleNames).map(([k, v]) => [k, v[en ? 1 : 0]]),
            ),
            input(
              "password",
              t(
                "Mot de passe initial (12 caractères min.)",
                "Initial password (12 characters min.)",
              ),
              "password",
            ),
            sel(
              "studentId",
              t(
                "Dossier pour compte élève",
                "Student record for student account",
              ),
              d.enrollments.map((e) => [e.studentId, who(e.id)]),
              true,
            ),
          ])
        : null,
    );
  }
  if (s === "education")
    return (
      <>
        {selectedAssessment && (
          <GradeSheet
            key={selectedAssessment.id}
            assessment={selectedAssessment}
            onClose={() => setGradeSheet("")}
          />
        )}
        {panel(
          title,
          table(
            [
              t("Évaluation", "Assessment"),
              t("Classe et matière", "Class and subject"),
              t("Barème", "Scale"),
              t("Statut", "Status"),
              "Actions",
            ],
            d.assessments.map((a) => [
              a.title,
              aName(a.assignmentId),
              a.scale,
              <Pill key="state">{status[a.status]}</Pill>,
              <div className="actions" key="acts">
                {teach &&
                  !denied(d.restrictions, role, "grade") &&
                  a.status === "draft" && (
                    <button
                      type="button"
                      className="textBtn"
                      onClick={() => setGradeSheet(a.id)}
                    >
                      {t("Saisir", "Grade")}
                    </button>
                  )}
                {(a.status === "draft" ? teach : dir) &&
                  actBtn(
                    {
                      draft: t("Soumettre", "Submit"),
                      submitted: t("Valider", "Approve"),
                      validated: t("Publier", "Publish"),
                      published: t("Corriger", "Correct"),
                    }[a.status] || "",
                    "assessments/" + a.id + "/status",
                    [],
                    {
                      status: {
                        draft: "submitted",
                        submitted: "validated",
                        validated: "published",
                        published: "draft",
                      }[a.status],
                    },
                    true,
                  )}
              </div>,
            ]),
          ),
          teach ? (
            <button
              type="button"
              className="primary"
              onClick={() =>
                form({
                  title: t("Nouvelle évaluation", "New assessment"),
                  path: "assessments",
                  fields: [
                    input("title", t("Intitulé", "Title")),
                    assign,
                    {
                      ...per,
                      initial: period,
                      options: per.options?.filter(
                        ([id]) => !period || id === period,
                      ),
                    },
                    input("scale", t("Barème", "Scale"), "number", false, "20"),
                    input(
                      "weight",
                      t("Coefficient", "Weight"),
                      "number",
                      false,
                      "1",
                    ),
                  ],
                  onSave: (result) => {
                    const created = result as Pick<
                      Workspace["assessments"][number],
                      "id"
                    >;
                    if (!denied(d.restrictions, role, "grade"))
                      setGradeSheet(created.id);
                  },
                })
              }
            >
              <Plus size={16} /> {t("Nouvelle évaluation", "New assessment")}
            </button>
          ) : null,
        )}
        {panel(
          t("Résultats", "Results"),
          table(
            [
              t("Élève", "Student"),
              t("Évaluation", "Assessment"),
              t("Résultat", "Result"),
              t("Appréciation", "Comment"),
            ],
            d.assessments.flatMap((a) =>
              a.grades.map((g) => [
                who(g.enrollmentId),
                a.title,
                g.score === null ? g.state : g.score + " / " + a.scale,
                g.comment || "—",
              ]),
            ),
          ),
        )}
      </>
    );
  if (s === "attendance") {
    const canManageAttendance =
      (teach || role === "supervisor") &&
      !denied(d.restrictions, role, "attendance");
    return (
      <>
        {canManageAttendance && <Roll />}
        {panel(
          title,
          table(
            [
              t("Élève", "Student"),
              "Date",
              t("Créneau", "Slot"),
              t("État", "State"),
              t("Justificatif", "Reason"),
              ...(canManageAttendance ? ["Action"] : []),
            ],
            d.attendance
              .filter(
                (a) =>
                  !cl ||
                  d.enrollments.some(
                    (e) => e.id === a.enrollmentId && e.classId === cl,
                  ),
              )
              .map((a) => [
                who(a.enrollmentId),
                a.date,
                a.slot,
                <Pill key="state">{status[a.status]}</Pill>,
                a.reason || "—",
                ...(canManageAttendance
                  ? [
                      <button
                        key="delete"
                        className="textBtn dangerAction"
                        onClick={() =>
                          form({
                            title: t(
                              "Retirer le pointage",
                              "Remove attendance entry",
                            ),
                            path: "attendance/" + a.id + "/delete",
                            fields: [],
                            description: [
                              who(a.enrollmentId),
                              a.date,
                              a.slot,
                            ].join(" · "),
                          })
                        }
                      >
                        {t("Retirer le pointage", "Remove attendance entry")}
                      </button>,
                    ]
                  : []),
              ]),
            25,
          ),
        )}
      </>
    );
  }
  if (s === "schedule") {
    const days = en
      ? [
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
          "Sunday",
        ]
      : [
          "Lundi",
          "Mardi",
          "Mercredi",
          "Jeudi",
          "Vendredi",
          "Samedi",
          "Dimanche",
        ];
    return (
      <SchoolSchedule
        days={days}
        plan={
          dir
            ? (classId) => {
                const teachers: Choice[] = d.assignments
                  .filter((assignment) => assignment.classId === classId)
                  .map((assignment) => [
                    assignment.id,
                    assignment.teacher.name + " · " + assignment.subject,
                  ]);
                if (!teachers.length)
                  return (
                    <small>
                      {t(
                        "Aucun enseignant affecté à cette classe",
                        "No teacher assigned to this class",
                      )}
                    </small>
                  );
                return actBtn(
                  t("Planifier un cours", "Schedule lesson"),
                  "timetable",
                  [
                    {
                      ...sel(
                        "assignmentId",
                        t("Enseignant affecté", "Assigned teacher"),
                        teachers,
                      ),
                      initial:
                        teachers.length === 1 ? teachers[0][0] : undefined,
                    },
                    input(
                      "subject",
                      t("Matière du créneau", "Lesson subject"),
                      "text",
                      true,
                    ),
                    input("room", t("Salle", "Room")),
                    sel(
                      "day",
                      t("Jour", "Day"),
                      days.map((v, i) => [String(i + 1), v]),
                    ),
                    input("start", t("Début", "Start"), "time"),
                    input("end", t("Fin", "End"), "time"),
                  ],
                );
              }
            : undefined
        }
      />
    );
  }
  if (s === "homework")
    return panel(
      title,
      table(
        [
          t("Devoir", "Homework"),
          t("Consigne", "Instructions"),
          t("Classe et matière", "Class and subject"),
          t("Échéance", "Due"),
        ],
        d.homework.map((h) => [
          h.title,
          h.body,
          aName(h.assignmentId),
          date(h.due),
        ]),
      ),
      teach
        ? actBtn(t("Ajouter un devoir", "Add homework"), "homework", [
            assign,
            input("title", t("Titre", "Title")),
            input("body", t("Consigne", "Instructions"), "textarea"),
            input("due", t("Échéance", "Due date"), "date"),
          ])
        : null,
    );
  if (s === "finance" || s === "familyFees") {
    const payments = d.invoices
      .flatMap((i) =>
        i.payments.map((p) => ({ ...p, who: who(i.enrollmentId) })),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const family = s === "familyFees";
    const tuition = d.tuition;
    const uncertainTuition =
      tuition?.students.filter((student) => student.balance === null).length ??
      0;
    const hasImportedPayments = d.historicalPayments.length > 0;
    const selectedPeriod = d.year.periods.find((item) => item.id === period);
    const importedPayments = selectedPeriod
      ? d.historicalPayments.filter(
          (payment) =>
            payment.date &&
            date(payment.date) >= date(selectedPeriod.start) &&
            date(payment.date) <= date(selectedPeriod.end),
        )
      : d.historicalPayments;
    const showImportedPayments =
      hasImportedPayments &&
      (paymentView === "imported" || (!paymentView && !payments.length));
    const paymentViews = [
      ["live", t("Paiements récents", "Recent payments")],
      [
        "imported",
        t("Paiements repris d’Excel", "Payments imported from Excel"),
      ],
    ] as const;
    const canRecordPayment = cash && !denied(d.restrictions, role, "payment");
    const paymentFields: Field[] = [
      {
        ...input("amount", t("Montant XOF", "Amount XOF"), "number"),
        min: 1,
      },
      {
        ...sel("advance", t("Excédent", "Excess payment"), [
          ["false", t("Refuser", "Reject")],
          ["true", t("Accepter comme avance", "Keep as credit")],
        ]),
        initial: "false",
      },
      {
        ...input("payer", t("Payeur", "Payer")),
        optional: true,
      },
      sel(
        "method",
        t("Mode de paiement", "Payment method"),
        [
          "Espèces",
          "Orange Money",
          "Wave",
          "Moov Money",
          "Virement",
          "Autre",
        ].map((x) => [x, x]),
      ),
    ];
    const paymentOptions: Choice[] = d.paymentStudents.map((entry) => [
      entry.id,
      entry.student.firstName + " " + entry.student.lastName + " · " +
        entry.classroom.name + " · " + entry.student.matricule,
    ]);
    const newPayment =
      canRecordPayment &&
      (paymentOptions.length > 0 ? (
        actBtn(
          t("Nouvel encaissement", "New payment"),
          "payments",
          [
            {
              ...sel("enrollmentId", t("Élève", "Student"), paymentOptions),
              searchable: true,
            },
            ...paymentFields,
          ],
          { requestKey: crypto.randomUUID() },
        )
      ) : (
        <small>
          {t(
            "Aucun élève inscrit pour cette année scolaire.",
            "No student is enrolled for this academic year.",
          )}
        </small>
      ));
    const meals = financeView === "meals";
    const serviceCategory = meals ? "cantine" : "livres";
    const approvedServices = d.schedules.filter(
      (fee) => fee.validated && fee.category === serviceCategory,
    );
    const mealHistory = importedPayments.filter(
      (payment) => payment.category === "cantine",
    );
    const normalize = (value: string) =>
      value
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase();
    const serviceTerms = normalize(mealSearch)
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const serviceRows = d.services
      .filter((entry) => entry.invoiceLine.category === serviceCategory)
      .flatMap((entry) => {
        const enrollment = d.enrollments.find(
          (item) => item.id === entry.enrollmentId,
        );
        if (!enrollment) return [];
        const name = normalize(
          who(entry.enrollmentId) + " " + enrollment.student.matricule,
        );
        if (meals && !serviceTerms.every((term) => name.includes(term)))
          return [];
        const paid = entry.invoiceLine.allocations.reduce(
          (sum, allocation) => sum + allocation.amount,
          0,
        );
        return [
          {
            entry,
            paid,
            remaining: Math.max(0, entry.invoiceLine.amount - paid),
          },
        ];
      });
    const financeTabs: [FinanceView, string][] = [
      ["overview", t("Vue d’ensemble", "Overview")],
      ...(tuition
        ? [
            ["tuition", t("Soldes de scolarité", "Tuition balances")] as [
              FinanceView,
              string,
            ],
          ]
        : []),
      ["payments", t("Encaissements", "Payments")],
      ["expenses", t("Dépenses", "Expenses")],
      ["cash", t("Caisse et salaires", "Cash and salaries")],
      ["meals", t("Cantine", "Meals")],
      ["fees", t("Frais et services", "Fees and services")],
    ];
    if (cash) financeTabs.push(["history", t("Historique", "History")]);
    return (
      <>
        {!family && (
          <WorkspaceTabs
            label={t("Vues des finances", "Finance views")}
            views={financeTabs}
            active={financeView}
            select={setFinanceView}
            actions={
              <>
                {financeView === "payments" && newPayment}
                <ExtraPanels section="finance" financeView="overview" />
              </>
            }
          />
        )}
        {(family || financeView === "overview") &&
          panel(
            s === "familyFees"
              ? t("Frais de scolarité", "School fees")
              : t("Situation financière", "Financial position"),
            <div className="summaryNums">
              {[
                [
                  t("Facturé net", "Net billed"),
                  d.invoices.reduce((s, i) => s + i.amount - i.discount, 0),
                ],
                [
                  tuition
                    ? t("Solde des factures", "Invoice balance")
                    : t("Reste à payer", "Outstanding"),
                  d.invoices.reduce((s, i) => s + i.balance, 0),
                ],
                [
                  s === "familyFees"
                    ? t("Déjà réglé", "Paid to date")
                    : t("Dépenses", "Expenses"),
                  s === "familyFees"
                    ? payments.reduce((sum, p) => sum + p.amount, 0)
                    : d.expenses.reduce((s, i) => s + i.amount, 0),
                ],
              ].map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <strong>{money(+v)}</strong>
                </div>
              ))}
              {!family && tuition && (
                <div>
                  <small>
                    {t(
                      "Scolarité · Reste annuel calculé",
                      "Tuition · Calculated annual balance",
                    )}
                  </small>
                  <strong>
                    {tuition.students.some(
                      (student) => student.balance !== null,
                    )
                      ? money(
                          tuition.students.reduce(
                            (sum, student) =>
                              sum + Math.max(0, student.balance ?? 0),
                            0,
                          ),
                        )
                      : "—"}
                  </strong>
                  {uncertainTuition > 0 && (
                    <small>
                      {uncertainTuition}{" "}
                      {t("dossier(s) à vérifier", "record(s) to check")}
                    </small>
                  )}
                  <button
                    className="textBtn"
                    onClick={() => setFinanceView("tuition")}
                  >
                    {t("Voir le solde par élève", "View balance by student")}
                    <ArrowRight size={13} />
                  </button>
                </div>
              )}
              {!family && hasImportedPayments && (
                <div>
                  <small>
                    {t(
                      "Encaissements repris d’Excel",
                      "Receipts imported from Excel",
                    )}
                  </small>
                  <strong>
                    {money(
                      importedPayments.reduce(
                        (sum, payment) => sum + payment.amount,
                        0,
                      ),
                    )}
                  </strong>
                  <button
                    className="textBtn"
                    onClick={() => {
                      setPaymentView("imported");
                      setFinanceView("payments");
                    }}
                  >
                    {t("Voir les paiements importés", "View imported payments")}
                    <ArrowRight size={13} />
                  </button>
                </div>
              )}
            </div>,
            role !== "parent" ? (
              <>
                {exp("finance", "csv")}
                {exp("finance", "xlsx")}
              </>
            ) : null,
          )}
        {!family && financeView === "tuition" && <TuitionBalances />}
        {!family && financeView === "fees" && <OfficialTuitionPlans />}
        {(family || financeView === "overview") &&
          panel(
            s === "familyFees"
              ? t("Factures de mes enfants", "My children’s invoices")
              : t("Créances", "Invoices"),
            table(
              [
                t("Élève", "Student"),
                t("Facturé", "Billed"),
                t("Solde dû", "Balance due"),
                ...(canRecordPayment ? ["Action"] : []),
              ],
              d.invoices.map((i) => [
                who(i.enrollmentId),
                money(i.amount - i.discount),
                i.balance < 0
                  ? t("Avance", "Credit") + " · " + money(-i.balance)
                  : money(i.balance),
                ...(canRecordPayment
                  ? [
                      i.balance > 0 || i.lines.length > 0
                        ? actBtn(
                            t("Encaisser", "Record payment"),
                            "payments",
                            paymentFields,
                            {
                              invoiceId: i.id,
                              requestKey: crypto.randomUUID(),
                            },
                            true,
                          )
                        : "—",
                    ]
                  : []),
              ]),
              family ? 10 : 6,
            ),
          )}
        {!family && financeView === "payments" && hasImportedPayments && (
          <WorkspaceTabs
            label={t("Origine des paiements", "Payment source")}
            views={paymentViews}
            active={showImportedPayments ? "imported" : "live"}
            select={setPaymentView}
          />
        )}
        {!family && financeView === "payments" && showImportedPayments && (
          <ImportedPayments
            payments={importedPayments}
            filteredByPeriod={!!selectedPeriod}
          />
        )}
        {(family || (financeView === "payments" && !showImportedPayments)) &&
          panel(
            t("Paiements récents", "Recent payments"),
            financeTable(
              [
                "Date",
                t("Élève", "Student"),
                t("Montant", "Amount"),
                t("Mode", "Method"),
                "Actions",
              ],
              (family ? payments.slice(0, 15) : payments).map((p) => [
                date(p.createdAt),
                p.who,
                money(p.amount),
                p.method,
                <div key="acts" className="actions">
                  {pdf("receipt", p.id, t("Reçu", "Receipt"))}
                  {canRecordPayment &&
                    p.amount > 0 &&
                    !payments.some((r) => r.reversalOf === p.id) &&
                    actBtn(
                      t("Annuler", "Reverse"),
                      "payments/" + p.id + "/reverse",
                      [],
                      {},
                      true,
                    )}
                </div>,
              ]),
            ),
          )}
        {!family &&
          financeView === "expenses" &&
          role !== "parent" &&
          panel(
            t("Dépenses", "Expenses"),
            financeTable(
              [
                t("Libellé", "Title"),
                t("Catégorie", "Category"),
                t("Montant", "Amount"),
              ],
              d.expenses.map((e) => [e.title, e.category, money(e.amount)]),
            ),
            cash
              ? actBtn(
                  t("Ajouter une dépense", "Add expense"),
                  "expenses",
                  [
                    input("title", t("Libellé", "Title")),
                    input("category", t("Catégorie", "Category")),
                    input(
                      "eventDate",
                      t("Date de dépense", "Expense date"),
                      "date",
                    ),
                    input("quantity", t("Quantité", "Quantity"), "number"),
                    input(
                      "unitPrice",
                      t("Prix unitaire FCFA", "Unit price FCFA"),
                      "number",
                    ),
                  ],
                  { yearId: d.year.id },
                )
              : null,
          )}
        {!family && meals && (
          <>
            <ExtraPanels section="finance" financeView="meals" />
            <div className="summaryNums">
              {[
                [
                  t("Facturé en cantine", "Meals billed"),
                  serviceRows.reduce(
                    (sum, { entry }) => sum + entry.invoiceLine.amount,
                    0,
                  ),
                ],
                [
                  t("Réglé sur les échéances", "Paid against instalments"),
                  serviceRows.reduce((sum, row) => sum + row.paid, 0),
                ],
                [
                  t("Reste sur les échéances", "Outstanding on instalments"),
                  serviceRows.reduce((sum, row) => sum + row.remaining, 0),
                ],
                [
                  t("Règlements Excel", "Excel payments"),
                  mealHistory.reduce((sum, row) => sum + row.amount, 0),
                ],
              ].map(([label, amount]) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong>{money(Number(amount))}</strong>
                </div>
              ))}
            </div>
            <div className="filters">
              <input
                type="search"
                aria-label={t(
                  "Rechercher une échéance de cantine",
                  "Search meal instalments",
                )}
                placeholder={t(
                  "Nom, prénom, matricule ou classe",
                  "Name, student number or class",
                )}
                value={mealSearch}
                onChange={(event) => setMealSearch(event.target.value)}
              />
            </div>
          </>
        )}
        {!family &&
          (meals || financeView === "fees") &&
          panel(
            meals
              ? t(
                  "Échéances de cantine par élève",
                  "Meal instalments by student",
                )
              : t("Livres scolaires", "School books"),
            financeTable(
              [
                t("Élève", "Student"),
                t("Service", "Service"),
                t("Échéance", "Due date"),
                t("Montant", "Amount"),
                t("Réglé", "Paid"),
                ...(meals
                  ? [t("Reste", "Outstanding"), t("Action", "Action")]
                  : [t("Attribution", "Fulfilment")]),
              ],
              serviceRows.map(({ entry, paid, remaining }) => [
                who(entry.enrollmentId),
                entry.invoiceLine.title,
                entry.invoiceLine.due.slice(0, 10),
                money(entry.invoiceLine.amount),
                money(paid),
                ...(meals
                  ? [
                      money(remaining),
                      canRecordPayment && remaining > 0
                        ? actBtn(
                            t("Encaisser la cantine", "Record meal payment"),
                            "payments",
                            paymentFields
                              .filter((field) => field.name !== "advance")
                              .map((field) =>
                                field.name === "amount"
                                  ? { ...field, max: remaining }
                                  : field,
                              ),
                            {
                              invoiceId: entry.invoiceLine.invoiceId,
                              mealLineId: entry.invoiceLine.id,
                              requestKey: crypto.randomUUID(),
                            },
                            true,
                          )
                        : "—",
                    ]
                  : [
                      entry.fulfilledAt?.slice(0, 10) ||
                        (cash
                          ? actBtn(
                              t("Confirmer la remise", "Confirm fulfilment"),
                              "finance/services/" + entry.id + "/fulfil",
                              [],
                              {},
                              true,
                            )
                          : "—"),
                    ]),
              ]),
            ),
            <div className="actions">
              {cash &&
                approvedServices.length > 0 &&
                actBtn(
                  meals
                    ? t("Attribuer la cantine", "Assign meals")
                    : t("Attribuer un livre", "Assign a book"),
                  "finance/services",
                  [
                    {
                      ...student,
                      searchable: true,
                      options: d.paymentStudents
                        .filter(
                          (entry) =>
                            approvedServices.some(
                              (fee) => fee.levelId === entry.classroom.levelId,
                            ),
                        )
                        .map((entry) => [
                          entry.id,
                          entry.student.firstName + " " + entry.student.lastName + " · " + entry.classroom.name + " · " + entry.student.matricule,
                        ]),
                    },
                    sel(
                      "scheduleId",
                      t("Tarif validé", "Approved fee"),
                      approvedServices.map((fee) => [
                        fee.id,
                        fee.title +
                          " · " +
                          (d.levels.find((level) => level.id === fee.levelId)
                            ?.name ?? "") +
                          " · " +
                          fee.due.slice(0, 10) +
                          " · " +
                          money(fee.amount),
                      ]),
                    ),
                  ],
                )}
              {exp(meals ? "meals" : "books", "xlsx")}
            </div>,
          )}
        {!family && meals && (
          <>
            {mealHistory.length > 0 && (
              <p className="importedPaymentsNote">
                {t("Les règlements Excel sont consultables ci-dessous. Ils ne sont pas affectés automatiquement aux nouvelles échéances.", "Excel payments are listed below and are not automatically allocated to new instalments.")}
              </p>
            )}
            <ImportedPayments payments={mealHistory} filteredByPeriod={!!selectedPeriod} />
          </>
        )}
        {(family || financeView === "cash") &&
          (cash || d.transfers.length > 0) &&
          panel(
            t("Versements de caisse", "Cash transfers"),
            financeTable(
              [
                t("Date", "Date"),
                t("Motif", "Reason"),
                t("Personne", "Person"),
                t("Destination", "Destination"),
                t("Montant", "Amount"),
              ],
              d.transfers.map((entry) => [
                entry.date.slice(0, 10),
                entry.reason,
                entry.person,
                entry.destination,
                money(entry.amount),
              ]),
            ),
            cash
              ? actBtn(
                  t("Enregistrer un versement", "Record transfer"),
                  "finance/transfers",
                  [
                    input("date", t("Date", "Date"), "date"),
                    input("reason", t("Motif", "Reason")),
                    input("person", t("Personne", "Person")),
                    input("destination", t("Destination", "Destination")),
                    input("amount", t("Montant FCFA", "Amount FCFA"), "number"),
                  ],
                  { yearId: d.year.id },
                )
              : null,
          )}
        {!family && financeView !== "overview" && (
          !meals && <ExtraPanels section="finance" financeView={financeView} />
        )}
      </>
    );
  }
  if (s === "documents")
    return (
      <>
        {["admin", "director", "parent", "student"].includes(role) &&
          panel(
            t("Bulletins publiés", "Published reports"),
            table(
              [
                t("Élève", "Student"),
                t("Période", "Period"),
                t("Version", "Version"),
                "PDF",
              ],
              d.reports.map((r) => [
                who(r.enrollmentId),
                d.year.periods.find((p) => p.id === r.periodId)?.name,
                r.revision,
                pdf("report", r.id, t("Télécharger", "Download")),
              ]),
            ),
          )}
        {role !== "accountant" &&
          panel(
            t("Documents scolaires", "School documents"),
            table(
              [
                t("Élève", "Student"),
                t("Certificat", "Certificate"),
                ...(d.individualCard ? [t("Carte scolaire", "School ID")] : []),
                ...(office
                  ? [t("Dossier d’inscription", "Enrolment file")]
                  : []),
              ],
              students.slice((page - 1) * 12, page * 12).map((s) => [
                s.name,
                pdf("certificate", s.id, "PDF"),
                ...(d.individualCard ? [pdf("card", s.id, "PDF")] : []),
                ...(office
                  ? [
                      <div key="dossier" className="actions">
                        {pdf("dossier", s.id, "PDF")}
                        {actBtn(
                          t("Ajouter un responsable", "Add guardian"),
                          "enrollments/" + s.id + "/guardians",
                          [
                            input(
                              "relationship",
                              t("Lien avec l’élève", "Relationship"),
                            ),
                            input("firstName", t("Prénom", "First name")),
                            input("lastName", t("Nom", "Last name")),
                            input(
                              "address",
                              t("Adresse", "Address"),
                              "text",
                              true,
                            ),
                            input(
                              "postalCode",
                              t("Code postal", "Postal code"),
                              "text",
                              true,
                            ),
                            input(
                              "municipality",
                              t("Commune", "Municipality"),
                              "text",
                              true,
                            ),
                            input(
                              "homePhone",
                              t("Domicile", "Home phone"),
                              "tel",
                              true,
                            ),
                            input(
                              "mobilePhone",
                              t("Portable", "Mobile phone"),
                              "tel",
                              true,
                            ),
                            input(
                              "workPhone",
                              t("Travail", "Work phone"),
                              "tel",
                              true,
                            ),
                          ],
                          {},
                          true,
                        )}
                      </div>,
                    ]
                  : []),
              ]),
            ),
            <>
              <button
                className="softBtn"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                ‹
              </button>
              {page}
              <button
                className="softBtn"
                disabled={page * 12 >= students.length}
                onClick={() => setPage(page + 1)}
              >
                ›
              </button>
            </>,
          )}
        {["parent", "admin", "accountant", "director"].includes(role) &&
          panel(
            t("Reçus", "Receipts"),
            <button
              className="softBtn"
              onClick={() => go(role === "parent" ? "familyFees" : "finance")}
            >
              {t("Consulter les paiements", "View payments")}{" "}
              <ArrowRight size={14} />
            </button>,
          )}
      </>
    );
  if (s === "news")
    return panel(
      title,
      <div className="posts">
        {d.news.map((n) => (
          <article key={n.id}>
            <small>{date(n.createdAt)}</small>
            <h3>{n.title}</h3>
            <p>{n.body}</p>
            {!n.notifications.some((x) => x.read) && (
              <button
                className="textBtn"
                onClick={() => act("announcements/" + n.id + "/read", {})}
              >
                <Check size={14} />
                {t("Marquer comme lu", "Mark as read")}
              </button>
            )}
          </article>
        ))}
        {!d.news.length && <p>{t("Aucune annonce.", "No announcements.")}</p>}
      </div>,
      office
        ? actBtn(
            t("Publier une annonce", "Post announcement"),
            "announcements",
            [
              input("title", t("Titre", "Title")),
              input("body", "Message", "textarea"),
              { ...cls, optional: true },
              sel(
                "cycle",
                t("Cycle", "Cycle"),
                ["Crèche", "Maternelle", "Primaire", "Collège"].map((x) => [
                  x,
                  x,
                ]),
                true,
              ),
            ],
          )
        : null,
    );
  if (s === "messages")
    return panel(
      title,
      table(
        [t("Expéditeur", "From"), t("Destinataire", "To"), "Message", "Date"],
        d.messages.map((m) => [
          m.sender.name,
          m.recipient.name,
          m.body,
          date(m.createdAt),
        ]),
      ),
      actBtn(t("Écrire un message", "New message"), "messages", [
        sel("recipientId", t("Destinataire", "Recipient"), opts(d.contacts)),
        input("body", "Message", "textarea"),
      ]),
    );
  if (s === "settings")
    return (
      <>
        <WorkspaceTabs
          label={t("Vues des paramètres", "Settings views")}
          views={[
            ["school", t("Établissement", "School")],
            ["calendar", t("Année scolaire", "School year")],
            ["levels", t("Niveaux et tarifs", "Levels and fees")],
            ["grading", t("Évaluations", "Assessments")],
          ]}
          active={settingsView}
          select={setSettingsView}
        />
        {settingsView === "school" &&
          panel(
            t("Carte scolaire", "School card"),
            <p className="details">
              {d.individualCard
                ? t("Carte individuelle activée", "Individual card enabled")
                : t("Carte désactivée", "Card disabled")}
            </p>,
            actBtn(
              t("Configurer la carte scolaire", "Configure school card"),
              "settings/school-card",
              [
                {
                  ...sel("mode", t("Mode", "Mode"), [
                    ["disabled", t("Désactivée", "Disabled")],
                    ["individual", t("Carte individuelle", "Individual card")],
                  ]),
                  initial: d.individualCard ? "individual" : "disabled",
                },
              ],
            ),
          )}
        {settingsView === "school" &&
          panel(
            t("Établissement", "School"),
            <div className="details">
              <strong>{d.org.name}</strong>
              <p>{d.org.address}</p>
              <p>{d.org.phone}</p>
              <small>Africa/Bamako · XOF</small>
            </div>,
            <>
              {actBtn(t("Modifier", "Edit"), "settings", [
                input("name", t("Nom", "Name"), "text", false, d.org.name),
                input(
                  "address",
                  t("Adresse", "Address"),
                  "text",
                  false,
                  d.org.address,
                ),
                input(
                  "phone",
                  t("Téléphone", "Phone"),
                  "tel",
                  false,
                  d.org.phone,
                ),
              ])}
              <button
                className="softBtn"
                onClick={() =>
                  form({
                    title: t(
                      "Rétablir les coordonnées Aimée",
                      "Restore Aimée school details",
                    ),
                    path: "settings/restore-school",
                    fields: [],
                    description: [
                      schoolDefaults.name,
                      schoolDefaults.address,
                      schoolDefaults.phone,
                    ].join(" · "),
                  })
                }
              >
                {t(
                  "Rétablir les coordonnées d’origine",
                  "Restore original school details",
                )}
              </button>
            </>,
          )}
        {settingsView === "calendar" &&
          panel(
            t("Année et périodes", "Year and periods"),
            table(
              [t("Période", "Period"), t("Début", "Start"), t("Fin", "End")],
              d.year.periods.map((p) => [p.name, date(p.start), date(p.end)]),
              8,
            ),
            <>
              {actBtn(
                t("Activer une nouvelle année", "Activate new year"),
                "settings/years",
                [input("name", t("Année scolaire", "School year"))],
              )}
              {actBtn(
                t("Ajouter une période", "Add period"),
                "settings/periods",
                [
                  input("name", t("Nom", "Name")),
                  input("start", t("Début", "Start"), "date"),
                  input("end", t("Fin", "End"), "date"),
                ],
                { yearId: d.year.id },
              )}
            </>,
          )}
        {settingsView === "levels" &&
          panel(
            t("Tarifs par niveau", "Fees by level"),
            table(
              [t("Niveau", "Level"), t("Tarif", "Fee")],
              d.levels.map((l) => [l.name, money(l.fee)]),
              8,
            ),
            actBtn(t("Modifier un tarif", "Edit fee"), "settings/fees", [
              sel("levelId", t("Niveau", "Level"), opts(d.levels)),
              input("fee", t("Tarif XOF", "Fee XOF"), "number"),
            ]),
          )}
        <ExtraPanels section="settings" settingsView={settingsView} />
      </>
    );
  return panel(
    title,
    table(
      ["Date", "Action", t("Ressource", "Resource"), t("Auteur", "Author")],
      d.audit.map((a) => [
        new Date(a.createdAt).toLocaleString(en ? "en-GB" : "fr-FR"),
        a.action,
        a.resource,
        d.users.find((u) => u.id === a.actor)?.name || a.actor,
      ]),
    ),
  );
}
