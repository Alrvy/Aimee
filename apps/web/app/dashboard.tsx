"use client";
import { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Pie,
  PieChart,
  Cell,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import {
  ArrowUpRight,
  Users,
  CalendarDays,
  Sprout,
  Flower2,
  BookOpen,
  Compass,
  ClipboardCheck,
  Wallet,
  School,
  ArrowRight,
  ChevronDown,
  GraduationCap,
} from "lucide-react";
import { useSchool, Table, Avatar, Pill, can } from "./ui";
export function Dashboard() {
  const { d, t, en, money, go, period } = useSchool();
  const [weeks, setWeeks] = useState(8);
  const p = d.year.periods.find((p) => p.id === period);
  const within = (s: string) => !p || (s >= p.start && s <= p.end);
  const students = d.enrollments.filter((e) => e.active && !e.student.archived),
    payments = d.invoices
      .flatMap((i) => i.payments)
      .filter((i) => within(i.createdAt));
  const today = new Date().toISOString().slice(0, 10);
  const attendance = d.attendance.filter((a) => a.date === today);
  const rate = attendance.length
    ? Math.round(
        (100 * attendance.filter((a) => a.status !== "absent").length) /
          attendance.length,
      )
    : null;
  const metrics = [
    {
      label: t("Élèves inscrits", "Enrolled students"),
      value: students.length,
      sub: t("Inscriptions actives", "Active enrolments"),
      icon: Users,
      color: "mint",
      page: "students",
    },
    {
      label: t("Classes ouvertes", "Open classes"),
      value: d.classes.length,
      sub: t("Tous niveaux confondus", "Across grade levels"),
      icon: School,
      color: "blue",
      page: "classes",
    },
    {
      label: t("Présence du jour", "Attendance today"),
      value: rate === null ? "—" : rate + " %",
      sub: t("Appels enregistrés", "Recorded roll calls"),
      icon: ClipboardCheck,
      color: "amber",
      page: "attendance",
    },
    {
      label: t("Recettes encaissées", "Payments received"),
      value: money(payments.reduce((s, x) => s + x.amount, 0)),
      sub: t("Paiements enregistrés", "Recorded payments"),
      icon: Wallet,
      color: "lilac",
      page: "finance",
    },
    {
      label: t("Impayés", "Outstanding fees"),
      value: money(
        d.invoices.reduce(
          (sum, invoice) => sum + Math.max(0, invoice.balance),
          0,
        ),
      ),
      sub: t("Solde dû sur l’année", "Outstanding balance for the year"),
      icon: Wallet,
      color: "amber",
      page: "finance",
    },
  ] as const;
  const cycles = ["Crèche", "Maternelle", "Primaire", "Collège"].map(
    (label, i) => ({
      label: en
        ? ["Nursery", "Preschool", "Primary", "Middle school"][i]
        : label,
      icon: [Sprout, Flower2, BookOpen, Compass][i],
      n: students.filter((e) => e.classroom.level.cycle === label).length,
    }),
  );
  const end = p ? Math.min(Date.parse(p.end), Date.now()) : Date.now();
  const chart = Array.from({ length: weeks }, (_, i) => {
    const day = new Date(end - (weeks - i - 1) * 7 * 864e5);
    return {
      date: day.toLocaleDateString(en ? "en-GB" : "fr-FR", {
        day: "numeric",
        month: "short",
        timeZone: "Africa/Bamako",
      }),
      total: d.enrollments.filter(
        (e) => within(e.createdAt) && Date.parse(e.createdAt) <= day.getTime(),
      ).length,
    };
  });
  const role = d.user.role,
    family = ["parent", "student"].includes(role);
  return (
    <>
      <section className="welcome">
        <div className="heroText">
          <h2>
            {t("Bonjour", "Welcome")}, {d.user.name.split(" ")[0]}.
          </h2>
          <p>
            {new Intl.DateTimeFormat(en ? "en-GB" : "fr-FR", {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: "Africa/Bamako",
            }).format(new Date())}
          </p>
        </div>
      </section>

      {["teacher", "student", "parent"].includes(role) && (
        <div className="portalGrid">
          {[
            {
              page: "schedule" as const,
              label: t("Cours du jour", "Today’s lessons"),
              rows: d.lessons
                .filter((l) => l.day === (new Date().getUTCDay() || 7) && l.kind === "course" &&
                  (role !== "teacher" || l.teacherId === d.user.id))
                .map(
                  (l) =>
                    Math.floor(l.start / 60) +
                    "h" +
                    String(l.start % 60).padStart(2, "0") +
                    " · " +
                    l.subject +
                    (l.room ? " · " + l.room : ""),
                ),
            },
            {
              page: "education" as const,
              label:
                role === "teacher"
                  ? t("Évaluations à compléter", "Pending assessments")
                  : t("Résultats publiés", "Published results"),
              rows: d.assessments
                .filter((a) =>
                  role === "teacher"
                    ? a.status === "draft"
                    : a.status === "published",
                )
                .map((a) => a.title),
            },
            {
              page: "news" as const,
              label: t("Annonces", "Announcements"),
              rows: d.news.map((n) => n.title),
            },
          ].map((card) => (
            <section className="panel" key={card.page}>
              <div className="panelHead">
                <h3>{card.label}</h3>
                <button
                  className="iconBtn"
                  aria-label={card.label}
                  onClick={() => go(card.page)}
                >
                  <ArrowRight size={15} />
                </button>
              </div>
              <div className="portalItems">
                {card.rows.length ? (
                  card.rows.slice(0, 3).map((v, i) => <p key={i}>{v}</p>)
                ) : (
                  <small>
                    {t(
                      "Aucun élément pour le moment.",
                      "Nothing scheduled yet.",
                    )}
                  </small>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
      <section className="metrics" aria-label={t("Vue d’ensemble", "Overview")}>
        {metrics
          .filter(
            (m) =>
              can(m.page, role) &&
              !(role === "parent" && m.page === "attendance"),
          )
          .map((m) => (
            <button
              key={m.label}
              data-tone={m.color}
              className={m.page === "finance" ? "metric metricMoney" : "metric"}
              onClick={() => go(m.page)}
            >
              <div className="metricTop">
                <span className={"metricIcon " + m.color}>
                  <m.icon size={20} />
                </span>
                <ArrowUpRight size={15} />
              </div>
              <span>{m.label}</span>
              <strong>{m.value}</strong>
              <small>{m.sub}</small>
            </button>
          ))}
        {role === "parent" && (
          <button className="metric" onClick={() => go("familyFees")}>
            <Wallet />
            <span>{t("Frais restant à payer", "Outstanding school fees")}</span>
            <strong>
              {money(d.invoices.reduce((sum, i) => sum + i.balance, 0))}
            </strong>
          </button>
        )}
        {role === "parent" && (
          <button className="metric" onClick={() => go("attendance")}>
            <ClipboardCheck />
            <span>
              {t("Absences et retards", "Absences and late arrivals")}
            </span>
            <strong>{d.attendance.length}</strong>
          </button>
        )}
        {family && (
          <button className="metric" onClick={() => go("documents")}>
            <GraduationCap />
            <span>{t("Bulletins publiés", "Published reports")}</span>
            <strong>{d.reports.length}</strong>
          </button>
        )}
      </section>
      {["admin", "director", "secretary"].includes(role) && (
        <div className="charts">
          <section className="panel">
            <div className="panelHead">
              <div>
                <h3>{t("Évolution des inscriptions", "Enrolment trend")}</h3>
                <small>
                  {t(
                    "Effectif cumulé sur la période",
                    "Cumulative enrolments over time",
                  )}
                </small>
              </div>
              <label className="miniSelect">
                <select
                  value={weeks}
                  onChange={(e) => setWeeks(+e.target.value)}
                >
                  {[4, 8, 12].map((w) => (
                    <option key={w} value={w}>
                      {w} {t("semaines", "weeks")}
                    </option>
                  ))}
                </select>
                <ChevronDown size={12} />
              </label>
            </div>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chart}
                  margin={{ left: -20, right: 12, top: 10, bottom: 0 }}
                >
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="4 4"
                    stroke="#dde4e0"
                  />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 10, fill: "#71817a" }}
                    minTickGap={22}
                  />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 10, fill: "#71817a" }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="total"
                    name={t("Élèves", "Students")}
                    fill="#43825e"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={38}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="panel cycleSection">
            <div className="panelHead">
              <h3>{t("Répartition par cycle", "Students by cycle")}</h3>
            </div>
            <div className="cycleCards cycleBreakdown">
              <div className="cycleWheel" aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={students.length ? cycles : [{ n: 1 }]}
                      dataKey="n"
                      nameKey="label"
                      innerRadius="68%"
                      outerRadius="97%"
                      isAnimationActive={false}
                      stroke="none"
                    >
                      {(students.length ? cycles : [{ label: "empty" }]).map(
                        ({ label }, index) => (
                          <Cell
                            key={label}
                            fill={
                              students.length
                                ? ["#578267", "#c99c50", "#668caa", "#a77262"][
                                    index
                                  ]
                                : "#dce6d9"
                            }
                          />
                        ),
                      )}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <span>
                  <strong>{students.length}</strong>
                  {t("élèves", "students")}
                </span>
              </div>
              <div className="cycleLegend">
                {cycles.map(({ label, n }, index) => (
                  <div className="cycleLegendRow" key={label}>
                    <span className={"cycleDot tone" + index} />
                    <span>{label}</span>
                    <strong>{n}</strong>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
      <div className="dashboardLower">
        {(family || can("students", role)) && (
          <section className="panel">
            <div className="panelHead">
              <div>
                <h3>
                  {family
                    ? t("Prochains devoirs", "Upcoming homework")
                    : t("Dernières inscriptions", "Recent enrolments")}
                </h3>
              </div>
              {can(family ? "homework" : "students", role) && (
                <button
                  className="textBtn"
                  onClick={() => go(family ? "homework" : "students")}
                >
                  {t("Tout voir", "View all")} <ArrowRight size={14} />
                </button>
              )}
            </div>
            {family ? (
              <Table
                headers={[t("Devoir", "Assignment"), t("Échéance", "Due date")]}
                rows={d.homework
                  .slice(0, 3)
                  .map((h) => [h.title, h.due.slice(0, 10)])}
              />
            ) : (
              <Table
                headers={[
                  t("Élève", "Student"),
                  t("Matricule", "Student ID"),
                  t("Classe", "Class"),
                  t("Date", "Date"),
                  t("Statut", "Status"),
                ]}
                rows={students
                  .filter((e) => within(e.createdAt))
                  .slice(0, 3)
                  .map((e, i) => [
                    <span className="person" key={e.id}>
                      <Avatar
                        name={e.student.firstName + " " + e.student.lastName}
                        index={i}
                      />
                      {e.student.firstName} {e.student.lastName}
                    </span>,
                    e.student.matricule,
                    e.classroom.name,
                    new Date(e.createdAt).toLocaleDateString(
                      en ? "en-GB" : "fr-FR",
                    ),
                    <Pill key="status">{t("Inscrit", "Enrolled")}</Pill>,
                  ])}
              />
            )}
          </section>
        )}
        {!family && (
          <section className="panel dashboardShortcuts">
            <div className="panelHead">
              <h3>{t("Accès rapides", "Quick links")}</h3>
            </div>
            <div className="shortcutGrid">
              {(
                [
                  ["students", t("Élèves", "Students"), Users],
                  ["schedule", t("Emploi du temps", "Timetable"), CalendarDays],
                  ["classes", t("Classes", "Classes"), School],
                  ["documents", t("Documents", "Documents"), BookOpen],
                ] as const
              )
                .filter(([section]) => can(section, role))
                .map(([section, label, Icon]) => (
                  <button key={section} onClick={() => go(section)}>
                    <Icon size={21} />
                    <span>{label}</span>
                  </button>
                ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
