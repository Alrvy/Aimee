"use client";
import { useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import {
  ArrowUpRight,
  Users,
  CalendarDays,
  MapPin,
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
      label: en ? ["Preschool", "Primary", "Middle school"][i] : label,
      color: ["#086b51", "#edb84f", "#95c7b0"][i],
      n: students.filter((e) => e.classroom.level.cycle === label).length,
    }),
  );
  let at = 0;
  const gradient = cycles
    .map((c) => {
      const from = at;
      at += (c.n / (students.length || 1)) * 100;
      return c.color + " " + from + "% " + at + "%";
    })
    .join(",");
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
      <div className="welcome">
        <div className="heroText">
          <span className="heroLocation">
            <MapPin size={13} /> HIPPODROME · BAMAKO
          </span>
          <h2>
            {t("Bonjour", "Welcome")}, {d.user.name.split(" ")[0]}
            <span>.</span>
          </h2>
          <p>
            {family
              ? t(
                  "Retrouvez votre suivi scolaire en un coup d’œil.",
                  "Your school updates at a glance.",
                )
              : t(
                  "Voici l’essentiel de votre établissement aujourd’hui.",
                  "Your school at a glance today.",
                )}
          </p>
        </div>
        <div
          className="heroImage"
          role="img"
          aria-label={t(
            "Illustration d’une cour d’école",
            "Illustrative school courtyard",
          )}
        />
      </div>

      {["teacher", "student", "parent"].includes(role) && (
        <div className="portalGrid">
          {[
            {
              page: "schedule" as const,
              label: t("Cours du jour", "Today’s lessons"),
              rows: d.lessons
                .filter((l) => l.day === (new Date().getUTCDay() || 7))
                .map(
                  (l) =>
                    Math.floor(l.start / 60) +
                    "h" +
                    String(l.start % 60).padStart(2, "0") +
                    " · " +
                    d.assignments.find((a) => a.id === l.assignmentId)
                      ?.subject +
                    " · " +
                    l.room,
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
      <div className="sectionHeading">
        <h2>{t("Vue d’ensemble", "Overview")}</h2>
        <small className="live">
          <i />
          {t("Données à jour", "Up to date")}
        </small>
      </div>
      <div className="metrics">
        {metrics
          .filter(
            (m) =>
              can(m.page, role) &&
              !(role === "parent" && m.page === "attendance"),
          )
          .map((m) => (
            <button key={m.page} className="metric" onClick={() => go(m.page)}>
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
      </div>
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
                <AreaChart
                  data={chart}
                  margin={{ left: -20, right: 12, top: 10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor="#5aaa86"
                        stopOpacity={0.32}
                      />
                      <stop
                        offset="100%"
                        stopColor="#5aaa86"
                        stopOpacity={0.015}
                      />
                    </linearGradient>
                  </defs>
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
                  <Area
                    type="monotone"
                    dataKey="total"
                    name={t("Élèves", "Students")}
                    stroke="#127852"
                    strokeWidth={3}
                    fill="url(#area)"
                    isAnimationActive="auto"
                    animationDuration={520}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="panel">
            <div className="panelHead">
              <div>
                <h3>{t("Répartition par cycle", "Students by cycle")}</h3>
                <small>
                  {t(
                    "Élèves inscrits cette année",
                    "Students enrolled this year",
                  )}
                </small>
              </div>
            </div>
            <div className="cycleBody">
              <div
                className="ring"
                style={{
                  background: students.length
                    ? "conic-gradient(" + gradient + ")"
                    : "#ddd",
                }}
              >
                <div>
                  <strong>{students.length}</strong>
                  <small>{t("élèves", "students")}</small>
                </div>
              </div>
              <div className="legend">
                {cycles.map((c) => (
                  <div key={c.label}>
                    <i style={{ background: c.color }} />
                    {c.label}
                    <b>{c.n}</b>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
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
                .slice(0, 5)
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
                .slice(0, 5)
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
    </>
  );
}
