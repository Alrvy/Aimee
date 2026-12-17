"use client";

import { useState, type ReactNode } from "react";
import {
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Download,
  Pencil,
  Users,
} from "lucide-react";
import { Table, useSchool, type Choice } from "./ui";
import { denied } from "../../../packages/types/permissions";

const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const time = (minute: number) =>
  String(Math.floor(minute / 60)).padStart(2, "0") +
  ":" +
  String(minute % 60).padStart(2, "0");

export function SchoolSchedule({
  days,
  plan,
}: {
  days: string[];
  plan?: (classId: string) => ReactNode;
}) {
  const { d, en, t, child, period, form } = useSchool();
  const canEdit = ["admin", "director"].includes(d.user.role);
  const locale = en ? "en-GB" : "fr-FR";
  const [selected, setSelected] = useState("");
  const [selectedLessonId, setSelectedLessonId] = useState("");
  const classId = d.classes.some((item) => item.id === selected)
    ? selected
    : (d.classes[0]?.id ?? "");
  const reportUrl = (selectedClass: string) =>
    "/api/v1/print/timetable?" +
    new URLSearchParams({
      year: d.year.id,
      lang: en ? "en" : "fr",
      class: selectedClass,
      child,
      period,
    });
  const lessons = d.lessons.filter(
    (item) => item.classId === classId,
  );
  const editableLessons = lessons.filter((lesson) => lesson.kind === "course");
  const selectedLesson = editableLessons.find((lesson) => lesson.id === selectedLessonId);
  function editLesson(lesson: (typeof d.lessons)[number]) {
    if (!canEdit || lesson.kind !== "course") return;
    const assigned = d.assignments.filter((item) => item.classId === lesson.classId);
    const teachers: Choice[] = assigned.map((item) => [
      item.id, item.teacher.name + " · " + item.subject,
    ]);
    const matching = assigned.filter((item) => item.teacher.id === lesson.teacherId);
    const preferred = matching.find((item) => item.subject === lesson.subject)
      ?? matching.find((item) => item.subject === "Toutes les matières")
      ?? matching[0];
    const source = lesson.assignmentId === null ? "class" : "assigned";
    const path = "timetable/" + encodeURIComponent(lesson.id);
    form({
      title: t("Modifier le cours", "Edit lesson"),
      path: path + "/edit",
      defaults: { source },
      fields: [
        {
          name: "assignmentId",
          label: t("Enseignant affecté", "Assigned teacher"),
          options: teachers,
          initial: lesson.assignmentId ?? preferred?.id ?? "",
          optional: source === "class",
        },
        { name: "subject", label: t("Matière du créneau", "Lesson subject"), initial: lesson.subject },
        { name: "room", label: t("Salle", "Room"), initial: lesson.room, optional: true },
        { name: "day", label: t("Jour", "Day"), options: days.map((day, i) => [String(i + 1), day]), initial: String(lesson.day) },
        { name: "start", label: t("Début", "Start"), type: "time", initial: time(lesson.start) },
        { name: "end", label: t("Fin", "End"), type: "time", initial: time(lesson.end) },
      ],
      remove: {
        path: path + "/delete",
        data: { source },
        description: t("Supprimer définitivement ce cours de l’emploi du temps ?", "Permanently delete this lesson from the timetable?"),
      },
    });
  }
  const firstHour = Math.min(
    8,
    ...lessons.map((lesson) => Math.floor(lesson.start / 60)),
  );
  const lastHour = Math.max(
    16,
    ...lessons.map((lesson) => Math.floor(lesson.start / 60)),
  );
  const preciseSlots = lessons.some((lesson) => lesson.assignmentId === null);
  const slots = preciseSlots
    ? [...new Set(lessons.map((lesson) => lesson.start))].sort((a, b) => a - b)
    : Array.from(
        { length: lastHour - firstHour + 1 },
        (_, index) => (firstHour + index) * 60,
      );
  const subjects = [...new Set(d.lessons.map((item) => item.subject))].sort();
  const rooms = [
    ...new Set(lessons.map((item) => item.room).filter(Boolean)),
  ].sort();
  const teachers = new Map(
    d.assignments
      .filter((item) => item.classId === classId)
      .map((item) => [item.teacher.id, item.teacher.name]),
  );
  const [monthOffset, setMonthOffset] = useState(0);
  const now = new Date();
  const month = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthOffset, 1),
  );
  const first = (month.getUTCDay() + 6) % 7;
  const monthLength = new Date(
    Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const monthLabel = month.toLocaleDateString(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const shortDate = (value: string) =>
    new Date(value).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });

  const overview = [
    { label: t("Classes", "Classes"), value: d.classes.length, icon: BookOpen },
    {
      label: t("Enseignants affectés", "Assigned teachers"),
      value: new Set(d.assignments.map((item) => item.teacher.id)).size,
      icon: Users,
    },
    {
      label: t("Salles utilisées", "Rooms in use"),
      value: new Set(d.lessons.map((item) => item.room).filter(Boolean)).size,
      icon: DoorOpen,
    },
    {
      label: t("Année scolaire", "School year"),
      value: d.year.name,
      icon: CalendarDays,
    },
  ];

  return (
    <div className="scheduleBoard">
      <section
        className="scheduleOverview"
        aria-label={t("Organisation scolaire", "School organisation")}
      >
        {overview.map(({ label, value, icon: Icon }) => (
          <div key={label} className="scheduleStat">
            <Icon size={25} aria-hidden="true" />
            <div>
              <strong>{value}</strong>
              <span>{label}</span>
            </div>
          </div>
        ))}
      </section>
      <div className="scheduleWorkspace">
        <section className="panel schedulePanel">
          <div className="scheduleHeading">
            <h2>
              <CalendarDays size={19} />{" "}
              {t("Semaine de cours", "Weekly timetable")}
            </h2>
            <div className="actions">
              {d.classes.length > 0 && (
                <select
                  aria-label={t(
                    "Classe de l’emploi du temps",
                    "Timetable class",
                  )}
                  value={classId}
                  onChange={(event) => setSelected(event.target.value)}
                >
                  {d.classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
              {!denied(d.restrictions, d.user.role, "export") && (
                <div className="scheduleExports">
                  {classId && (
                    <a
                      className="softBtn"
                      href={reportUrl(classId)}
                      aria-label={t(
                        "Télécharger le PDF de la classe",
                        "Download class PDF",
                      )}
                    >
                      <Download size={14} /> PDF
                    </a>
                  )}
                  <a className="textBtn scheduleAllExport" href={reportUrl("")}>
                    {t("PDF · Toutes les classes", "PDF · All classes")}
                  </a>
                </div>
              )}
              {plan?.(classId)}
            </div>
          </div>
          {canEdit && editableLessons.length > 0 && (
            <div className="scheduleEditToolbar">
              <p><Pencil size={15} aria-hidden="true" /> {t("Touchez un cours pour le modifier.", "Tap a lesson to edit it.")}</p>
              <div className="scheduleEditChoice">
                <select
                  aria-label={t("Cours à modifier", "Lesson to edit")}
                  value={selectedLesson?.id ?? ""}
                  onChange={(event) => setSelectedLessonId(event.target.value)}
                >
                  <option value="">{t("Sélectionner un cours…", "Select a lesson…")}</option>
                  {editableLessons.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>
                      {days[lesson.day - 1]} · {time(lesson.start)}–{time(lesson.end)} · {lesson.subject}
                    </option>
                  ))}
                </select>
                <button type="button" className="softBtn" disabled={!selectedLesson}
                  onClick={() => selectedLesson && editLesson(selectedLesson)}>
                  <Pencil size={14} aria-hidden="true" /> {t("Modifier", "Edit")}
                </button>
              </div>
            </div>
          )}
          <Table
            key={classId}
            headers={[t("Horaire", "Time"), ...days]}
            rows={slots.map((start) => [
              <strong key="time">{time(start)}</strong>,
              ...days.map((_, index) => (
                <div className="scheduleCell" key={index}>
                  {lessons
                    .filter(
                      (lesson) =>
                        lesson.day === index + 1 &&
                        (preciseSlots ? lesson.start : Math.floor(lesson.start / 60) * 60) === start,
                    )
                    .map((lesson) => {
                      const editable = canEdit && lesson.kind === "course";
                      const tone = subjects.indexOf(lesson.subject) % 5;
                      const content = (
                        <>
                          <strong>{lesson.subject}</strong>
                          {lesson.teacherName && <span>{lesson.teacherName}</span>}
                          <span>
                            {lesson.room ? lesson.room + " · " : ""}{time(lesson.start)}–
                            {time(lesson.end)}
                          </span>
                        </>
                      );
                      if (editable) return (
                        <button
                          type="button"
                          className="lessonTile editableLesson"
                          data-subject-tone={tone}
                          data-lesson-id={lesson.id}
                          key={lesson.id}
                          aria-label={t("Modifier ", "Edit ") + lesson.subject + " · " + days[index] + " " + time(lesson.start)}
                          onClick={() => editLesson(lesson)}
                        >
                          {content}
                          <span className="lessonEditLabel" aria-hidden="true">
                            <Pencil size={12} /> {t("Modifier", "Edit")}
                          </span>
                        </button>
                      );
                      return (
                        <div className="lessonTile" data-subject-tone={tone} key={lesson.id}>
                          {content}
                        </div>
                      );
                    })}
                </div>
              )),
            ])}
          />
        </section>
        <section className="panel schoolCalendar">
          <div className="scheduleHeading">
            <h2>
              <CalendarDays size={19} />{" "}
              {t("Calendrier scolaire", "School calendar")}
            </h2>
          </div>
          <div className="calendarControls">
            <button
              className="iconBtn"
              aria-label={t("Mois précédent", "Previous month")}
              onClick={() => setMonthOffset(monthOffset - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <strong aria-live="polite">{monthLabel}</strong>
            <button
              className="iconBtn"
              aria-label={t("Mois suivant", "Next month")}
              onClick={() => setMonthOffset(monthOffset + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
          <div className="schoolCalendarGrid">
            {days.map((day) => (
              <abbr title={day} key={day}>
                {day.slice(0, 2)}
              </abbr>
            ))}
            {Array.from({ length: first }, (_, i) => (
              <span key={"blank" + i} />
            ))}
            {Array.from({ length: monthLength }, (_, i) => {
              const day = isoDay(
                new Date(
                  Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), i + 1),
                ),
              );
              const period = d.year.periods.find(
                (item) =>
                  day >= item.start.slice(0, 10) &&
                  day <= item.end.slice(0, 10),
              );
              return (
                <span
                  key={day}
                  className={period ? "calendarInPeriod" : ""}
                  title={period?.name}
                  aria-current={day === isoDay(now) ? "date" : undefined}
                >
                  {i + 1}
                </span>
              );
            })}
          </div>
          <ul className="schoolPeriods">
            {d.year.periods.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong>
                <span>
                  {shortDate(item.start)} – {shortDate(item.end)}
                </span>
              </li>
            ))}
          </ul>
          {!d.year.periods.length && (
            <p className="calendarEmpty">
              {t("Aucune période configurée.", "No school periods configured.")}
            </p>
          )}
        </section>
      </div>
      <div className="scheduleDirectories">
        <section className="panel">
          <div className="scheduleHeading">
            <h2>
              <BookOpen size={18} /> {t("Classes", "Classes")}
            </h2>
          </div>
          <Table
            pageSize={3}
            headers={[t("Classe", "Class"), t("Cycle", "Cycle")]}
            rows={d.classes.map((item) => [
              <button
                className="textBtn"
                key={item.id}
                aria-pressed={classId === item.id}
                onClick={() => setSelected(item.id)}
              >
                {item.name}
              </button>,
              item.level.cycle,
            ])}
          />
        </section>
        <section className="panel">
          <div className="scheduleHeading">
            <h2>
              <DoorOpen size={18} /> {t("Salles utilisées", "Rooms in use")}
            </h2>
          </div>
          <Table
            pageSize={3}
            headers={[t("Salle", "Room"), t("Cours", "Lessons")]}
            rows={rooms.map((room) => [
              room,
              lessons.filter((lesson) => lesson.room === room).length,
            ])}
          />
        </section>
        <section className="panel">
          <div className="scheduleHeading">
            <h2>
              <Users size={18} />{" "}
              {t("Enseignants affectés", "Assigned teachers")}
            </h2>
          </div>
          <Table
            pageSize={3}
            headers={[t("Enseignant", "Teacher")]}
            rows={[...teachers.values()].sort().map((name) => [name])}
          />
        </section>
      </div>
    </div>
  );
}
