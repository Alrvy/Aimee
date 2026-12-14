"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSchool } from "./ui";
import { api } from "./net";

export function Roll() {
  const { d, t } = useSchool();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [slot, setSlot] = useState("Journée");
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const classId = d.classes.some((item) => item.id === selected)
    ? selected
    : (d.classes[0]?.id ?? "");
  const list = d.enrollments.filter(
    (item) => item.active && item.classId === classId,
  );
  const saved = new Map(
    d.attendance
      .filter((entry) => entry.date === date && entry.slot === slot.trim())
      .map((entry) => [entry.enrollmentId, entry]),
  );
  const states = [
    ["present", t("Présent", "Present")],
    ["absent", t("Absent", "Absent")],
    ["late", t("En retard", "Late")],
  ];
  const value = (id: string) => marks[id] ?? saved.get(id)?.status ?? "";
  const marked = list.filter((item) => value(item.id)).length;

  function reset() {
    setMarks({});
    setReasons({});
    setMessage("");
  }

  return (
    <section className="panel modulePanel classEntry">
      <div className="panelHead">
        <h3>{t("Appel par classe", "Class roll call")}</h3>
        <button
          type="button"
          className={open ? "softBtn" : "primary"}
          disabled={busy}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open
            ? t("Fermer l’appel", "Close roll call")
            : t("Faire l’appel", "Record attendance")}
        </button>
      </div>
      {open && (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (!list.length || marked !== list.length || busy) return;
            setBusy(true);
            setMessage("");
            try {
              await api("attendance/batch", {
                classId,
                date,
                slot: slot.trim(),
                entries: list.map(({ id }) => ({
                  enrollmentId: id,
                  status: value(id),
                  reason: reasons[id],
                })),
              });
              await queryClient.invalidateQueries({ queryKey: ["workspace"] });
              setMarks({});
              setReasons({});
              setMessage(t("Appel enregistré.", "Roll call saved."));
            } catch (error) {
              setMessage((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="filters">
            <select
              aria-label={t("Classe de l’appel", "Roll call class")}
              value={classId}
              onChange={(event) => {
                setSelected(event.target.value);
                reset();
              }}
              disabled={busy}
            >
              {!d.classes.length && (
                <option value="">{t("Aucune classe", "No classes")}</option>
              )}
              {d.classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <input
              aria-label="Date"
              type="date"
              value={date}
              required
              disabled={busy}
              onChange={(event) => {
                setDate(event.target.value);
                reset();
              }}
            />
            <input
              aria-label={t("Créneau", "Slot")}
              value={slot}
              required
              maxLength={180}
              disabled={busy}
              onChange={(event) => {
                setSlot(event.target.value);
                reset();
              }}
            />
            <button
              type="button"
              className="softBtn"
              disabled={busy || marked === list.length}
              onClick={() => {
                setMarks({
                  ...marks,
                  ...Object.fromEntries(
                    list
                      .filter(({ id }) => !value(id))
                      .map(({ id }) => [id, "present"]),
                  ),
                });
                setMessage("");
              }}
            >
              {t("Marquer les autres présents", "Mark the rest present")}
            </button>
          </div>
          <div className="rollRoster">
            {list.map(({ id, student }) => {
              const name = student.firstName + " " + student.lastName;
              return (
                <fieldset className="rollMarkRow" key={id} disabled={busy}>
                  <legend>{name}</legend>
                  <div className="rollChoices">
                    {states.map(([status, label]) => (
                      <label key={status} data-state={status}>
                        <input
                          type="radio"
                          name={"roll-" + id}
                          value={status}
                          checked={value(id) === status}
                          onChange={() => {
                            setMarks({ ...marks, [id]: status });
                            setMessage("");
                          }}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  {(value(id) === "absent" || value(id) === "late") && (
                    <input
                      aria-label={t("Justification", "Reason") + " · " + name}
                      placeholder={t(
                        "Justification facultative",
                        "Optional reason",
                      )}
                      value={reasons[id] ?? saved.get(id)?.reason ?? ""}
                      maxLength={500}
                      onChange={(event) => {
                        setReasons({ ...reasons, [id]: event.target.value });
                        setMessage("");
                      }}
                    />
                  )}
                </fieldset>
              );
            })}
            {!list.length && (
              <p className="empty">
                {t(
                  "Aucun élève dans cette classe.",
                  "No students in this class.",
                )}
              </p>
            )}
          </div>
          <div className="classEntryActions">
            <span>
              {marked} / {list.length} {t("élèves pointés", "students marked")}
            </span>
            <button
              className="primary"
              disabled={
                !list.length ||
                marked !== list.length ||
                busy ||
                !date ||
                !slot.trim()
              }
            >
              {t("Valider l’appel", "Confirm attendance")}
            </button>
            <span role="status">{message}</span>
          </div>
        </form>
      )}
    </section>
  );
}
