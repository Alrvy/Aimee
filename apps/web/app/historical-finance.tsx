"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api } from "./net";
import { Table, useSchool } from "./ui";

type Preview = {
  fingerprint: string;
  count: number;
  totals: Record<"payment" | "expense" | "transfer", number>;
};
export function HistoricalFinance() {
  const { d, money, t, form } = useSchool();
  const queryClient = useQueryClient();
  const [payload, setPayload] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [filename, setFilename] = useState("");
  const [saved, setSaved] = useState(false);
  const [reading, setReading] = useState(false);

  async function readBatch(file: File) {
    setReading(true);
    setSaved(false);
    setError("");
    setPreview(null);
    setPayload("");
    setFilename("");
    try {
      const text = (await file.text()).trim();
      if (!text || text.length > 90000) {
        throw new Error(
          t(
            "Choisissez un lot JSON de 1 à 90 000 caractères.",
            "Choose a JSON batch with 1 to 90,000 characters.",
          ),
        );
      }
      setPayload(text);
      setFilename(file.name);
    } catch (cause) {
      setError((cause as Error).message);
      if (fileInput.current) fileInput.current.value = "";
    } finally {
      setReading(false);
    }
  }

  async function submit(apply: boolean) {
    setBusy(true);
    setError("");
    try {
      if (apply) {
        await api("finance/historical", {
          payload,
          action: "apply",
          confirmation: preview?.fingerprint,
        });
        await queryClient.invalidateQueries({ queryKey: ["workspace"] });
        setPayload("");
        setFilename("");
        setPreview(null);
        setSaved(true);
        if (fileInput.current) fileInput.current.value = "";
      } else {
        setPreview(
          await api<Preview>("finance/historical", {
            payload,
            action: "preview",
          }),
        );
      }
    } catch (e) {
      setError((e as Error).message);
      if (!apply) setPreview(null);
    } finally {
      setBusy(false);
    }
  }
  const categories = [
    ["payment", t("Encaissements", "Payments")],
    ["expense", t("Dépenses", "Expenses")],
    ["transfer", t("Versements", "Transfers")],
  ] as const;
  return (
    <section className="panel modulePanel">
      <div className="panelHead">
        <h3>{t("Reprise de l’historique Excel", "Import Excel history")}</h3>
      </div>
      <div className="historyImport">
        <p>
          {t(
            "Choisissez le lot JSON préparé après le rapprochement du classeur Excel. Vérifiez les totaux avant d’enregistrer les opérations.",
            "Choose the JSON batch prepared after reconciling the Excel workbook. Check the totals before recording the entries.",
          )}
        </p>
        <div className="historyFile">
          <label className="softBtn historyPicker">
            {t("Choisir un fichier JSON", "Choose a JSON file")}
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              disabled={busy || reading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void readBatch(file);
              }}
            />
          </label>
          {filename && <small aria-live="polite">{filename}</small>}
          <button
            type="button"
            className="softBtn"
            disabled={!payload.trim() || busy || reading}
            onClick={() => void submit(false)}
          >
            {t("Prévisualiser le lot", "Preview batch")}
          </button>
        </div>
        <details>
          <summary>
            {t("Coller le contenu du lot", "Paste the batch contents")}
          </summary>
          <textarea
            aria-label={t("Lot JSON rapproché", "Reconciled JSON batch")}
            rows={3}
            maxLength={90000}
            disabled={busy || reading}
            value={payload}
            onChange={(event) => {
              if (fileInput.current) fileInput.current.value = "";
              setFilename("");
              setPayload(event.target.value);
              setPreview(null);
              setSaved(false);
              setError("");
            }}
          />
        </details>
        {preview && (
          <div className="historyPreview">
            <div className="summaryNums">
              <div>
                <small>{t("Opérations", "Entries")}</small>
                <strong>{preview.count}</strong>
              </div>
              {categories.map(([key, label]) => (
                <div key={key}>
                  <small>{label}</small>
                  <strong>{money(preview.totals[key])}</strong>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => void submit(true)}
            >
              {t(
                "Valider et enregistrer l’historique",
                "Approve and record history",
              )}
            </button>
          </div>
        )}
        {saved && (
          <p role="status">
            {t("Le lot a été enregistré.", "The batch was recorded.")}
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
      <div className="panelHead">
        <h3>{t("Lots enregistrés", "Recorded batches")}</h3>
      </div>
      <Table
        pageSize={6}
        headers={[
          t("Source", "Source"),
          ...categories.map(([, value]) => value),
          t("État", "Status"),
        ]}
        rows={d.historicalBatches.map((batch) => [
          batch.source,
          ...categories.map(([key]) =>
            money(
              batch.rows
                .filter((row) =>
                  key === "payment"
                    ? !["expense", "transfer"].includes(row.category)
                    : row.category === key,
                )
                .reduce((total, row) => total + row.amount, 0),
            ),
          ),
          batch.reversedAt ? (
            t("Annulé", "Reversed")
          ) : (
            <div key="status" className="actions">
              <span>{t("Enregistré", "Recorded")}</span>
              <button
                key="reverse"
                type="button"
                className="softBtn"
                onClick={() =>
                  form({
                    title: t(
                      "Annuler le lot historique",
                      "Reverse historical batch",
                    ),
                    path: "finance/historical/" + batch.id + "/reverse",
                    fields: [],
                  })
                }
              >
                {t("Annuler le lot", "Reverse batch")}
              </button>
            </div>
          ),
        ])}
      />
    </section>
  );
}
