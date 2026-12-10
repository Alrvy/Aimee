"use client";
import { useState } from "react";
import { useSchool } from "./ui";
import { api } from "./net";
import { useQueryClient } from "@tanstack/react-query";
export function Roll() {
  const { d, t } = useSchool();
  const qc = useQueryClient();
  const [cls, C] = useState(""),
    [date, D] = useState(new Date().toISOString().slice(0, 10)),
    [slot, S] = useState("Journée"),
    [marks, M] = useState<Record<string, string>>({}),
    [msg, N] = useState(""),
    [busy, B] = useState(false);
  const list = d.enrollments.filter((e) => e.active && e.classId === cls);
  function value(id: string) {
    return (
      marks[id] ||
      d.attendance.find(
        (a) => a.enrollmentId === id && a.date === date && a.slot === slot,
      )?.status ||
      "present"
    );
  }
  return (
    <section className="panel modulePanel">
      <div className="panelHead">
        <h3>{t("Appel par classe", "Class roll call")}</h3>
      </div>
      <div className="filters">
        <select
          aria-label="Classe"
          value={cls}
          onChange={(e) => {
            C(e.target.value);
            M({});
            N("");
          }}
        >
          <option value="">{t("Choisir la classe", "Choose class")}</option>
          {d.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          aria-label="Date"
          type="date"
          value={date}
          onChange={(e) => {
            D(e.target.value);
            M({});
          }}
        />
        <input
          aria-label={t("Créneau", "Slot")}
          value={slot}
          onChange={(e) => {
            S(e.target.value);
            M({});
          }}
        />
      </div>
      {cls && (
        <form
          className="details"
          onSubmit={async (e) => {
            e.preventDefault();
            B(true);
            try {
              await api("attendance/batch", {
                date,
                slot,
                classId: cls,
                entries: list.map((e) => ({
                  enrollmentId: e.id,
                  status: value(e.id),
                })),
              });
              await qc.invalidateQueries();
              M({});
              N(t("Appel enregistré.", "Roll call saved."));
            } catch (e) {
              N((e as Error).message);
            } finally {
              B(false);
            }
          }}
        >
          {list.map((e) => (
            <label className="rollRow" key={e.id}>
              {e.student.firstName} {e.student.lastName}
              <select
                value={value(e.id)}
                onChange={(ev) => M({ ...marks, [e.id]: ev.target.value })}
              >
                {[
                  ["present", t("Présent", "Present")],
                  ["absent", "Absent"],
                  ["late", t("Retard", "Late")],
                ].map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button
            className="primary"
            disabled={!list.length || busy || !date || !slot.trim()}
          >
            {t("Valider l’appel", "Confirm attendance")}
          </button>
          <p role="status">{msg}</p>
        </form>
      )}
    </section>
  );
}
