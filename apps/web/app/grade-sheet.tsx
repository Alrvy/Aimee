"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Workspace } from "../../../packages/types/view";
import { api } from "./net";
import { useSchool } from "./ui";

type Row = {
  state: string;
  score: string;
  acquisition: string;
  comment: string;
};

export function GradeSheet({
  assessment,
  onClose,
}: {
  assessment: Workspace["assessments"][number];
  onClose: () => void;
}) {
  const { d, t } = useSchool();
  const queryClient = useQueryClient();
  const [edits, setEdits] = useState<Record<string, Row>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const assignment = d.assignments.find(
    (item) => item.id === assessment.assignmentId,
  );
  const classroom = d.classes.find((item) => item.id === assignment?.classId);
  const students = d.enrollments.filter(
    (item) => item.active && item.classId === assignment?.classId,
  );
  const states = [
    ["scored", t("Noté", "Scored")],
    ["absent", t("Absent", "Absent")],
    ["exempt", t("Dispensé", "Exempt")],
    ["missing", t("Manquant", "Missing")],
    ["competency", t("Compétence", "Competency")],
  ];
  const defaultState = ["Crèche", "Maternelle"].includes(
    classroom?.level.cycle ?? "",
  )
    ? "competency"
    : "scored";
  const existing = new Map(
    assessment.grades.map((grade) => [grade.enrollmentId, grade]),
  );
  function read(id: string): Row {
    if (edits[id]) return edits[id];
    const grade = existing.get(id);
    return {
      state: grade?.state ?? defaultState,
      score: grade?.score?.toString() ?? "",
      acquisition: grade?.acquisition ?? "",
      comment: grade?.comment ?? "",
    };
  }
  function edit(id: string, change: Partial<Row>) {
    setEdits({ ...edits, [id]: { ...read(id), ...change } });
    setMessage("");
  }
  return (
    <section className="panel modulePanel classEntry">
      <div className="panelHead">
        <div>
          <h3>{assessment.title}</h3>
          <small>
            {classroom?.name} · {t("Barème", "Scale")} {assessment.scale}
          </small>
        </div>
        <button
          type="button"
          className="softBtn"
          onClick={onClose}
          disabled={busy}
        >
          {t("Fermer la grille", "Close grade sheet")}
        </button>
      </div>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || !Object.keys(edits).length) return;
          setBusy(true);
          setMessage("");
          try {
            const result = await api<{ count: number }>("grades/batch", {
              assessmentId: assessment.id,
              entries: Object.entries(edits).map(([enrollmentId, row]) => ({
                enrollmentId,
                state: row.state,
                score:
                  row.state === "scored" && row.score !== ""
                    ? Number(row.score)
                    : undefined,
                acquisition:
                  row.state === "competency"
                    ? row.acquisition || undefined
                    : undefined,
                comment: row.comment.trim() || undefined,
              })),
            });
            await queryClient.invalidateQueries({ queryKey: ["workspace"] });
            setEdits({});
            setMessage(
              t("Fiches enregistrées", "Records saved") + " · " + result.count,
            );
          } catch (error) {
            setMessage((error as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="tableScroll">
          <table>
            <thead>
              <tr>
                <th>{t("Élève", "Student")}</th>
                <th>{t("État", "State")}</th>
                <th>{t("Note ou niveau", "Score or level")}</th>
                <th>{t("Appréciation", "Comment")}</th>
              </tr>
            </thead>
            <tbody>
              {students.map((student) => {
                const id = student.id;
                const name =
                  student.student.firstName + " " + student.student.lastName;
                const row = read(id);
                return (
                  <tr key={id}>
                    <th scope="row">{name}</th>
                    <td>
                      <select
                        aria-label={t("État", "State") + " · " + name}
                        value={row.state}
                        onChange={(event) =>
                          edit(id, { state: event.target.value })
                        }
                        disabled={busy}
                      >
                        {states.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {row.state === "scored" ? (
                        <input
                          type="number"
                          min={0}
                          max={assessment.scale}
                          step="any"
                          aria-label={t("Note", "Score") + " · " + name}
                          value={row.score}
                          required={!!edits[id]}
                          disabled={busy}
                          onChange={(event) =>
                            edit(id, { score: event.target.value })
                          }
                        />
                      ) : row.state === "competency" ? (
                        <select
                          aria-label={
                            t("Niveau de compétence", "Attainment level") +
                            " · " +
                            name
                          }
                          value={row.acquisition}
                          onChange={(event) =>
                            edit(id, { acquisition: event.target.value })
                          }
                          disabled={busy}
                        >
                          <option value="">
                            {t("Choisir un niveau", "Choose level")}
                          </option>
                          {d.grading.competencies.map((level) => (
                            <option key={level}>{level}</option>
                          ))}
                        </select>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <input
                        aria-label={t("Appréciation", "Comment") + " · " + name}
                        maxLength={180}
                        value={row.comment}
                        onChange={(event) =>
                          edit(id, { comment: event.target.value })
                        }
                        disabled={busy}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="classEntryActions">
          <button
            className="primary"
            disabled={busy || !Object.keys(edits).length}
          >
            {t("Enregistrer l’évaluation", "Save grades")}
          </button>
          <span role="status">{message}</span>
        </div>
      </form>
    </section>
  );
}
