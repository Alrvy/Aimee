"use client";

import { useState, type ReactNode } from "react";
import {
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Users,
} from "lucide-react";
import { Table, useSchool } from "./ui";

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
  plan: ReactNode;
}) {
  const { d, en, t } = useSchool();
  const locale = en ? "en-GB" : "fr-FR";
  const [selected, setSelected] = useState("");
  const classId = d.classes.some((item) => item.id === selected)
    ? selected
    : (d.classes[0]?.id ?? "");
  const assignments = new Map(d.assignments.map((item) => [item.id, item]));
  const lessons = d.lessons.filter(
    (item) => assignments.get(item.assignmentId)?.classId === classId,
  );
  const slots = [...new Set(lessons.map((item) => item.start))].sort(
    (a, b) => a - b,
  );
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

  return (
    <>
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
              {plan}
            </div>
          </div>
          <Table
            headers={[t("Horaire", "Time"), ...days]}
            rows={slots.map((start) => [
              <strong key="time">{time(start)}</strong>,
              ...days.map((_, index) => (
                <div className="scheduleCell" key={index}>
                  {lessons
                    .filter(
                      (lesson) =>
                        lesson.day === index + 1 && lesson.start === start,
                    )
                    .map((lesson) => {
                      const assignment = assignments.get(lesson.assignmentId);
                      return (
                        <div className="lessonTile" key={lesson.id}>
                          <strong>{assignment?.subject}</strong>
                          <span>{assignment?.teacher.name}</span>
                          <span>
                            {lesson.room} · {time(lesson.start)}–
                            {time(lesson.end)}
                          </span>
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
            headers={[t("Enseignant", "Teacher")]}
            rows={[...teachers.values()].sort().map((name) => [name])}
          />
        </section>
      </div>
    </>
  );
}
