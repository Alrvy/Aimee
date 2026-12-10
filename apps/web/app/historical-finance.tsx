"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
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
        setPreview(null);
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
      <h3>{t("Reprise de l’historique Excel", "Import Excel history")}</h3>
      <label>
        {t("Lot JSON rapproché", "Reconciled JSON batch")}
        <textarea
          rows={3}
          value={payload}
          onChange={(e) => {
            setPayload(e.target.value);
            setPreview(null);
          }}
        />
      </label>
      <button
        type="button"
        className="softBtn"
        disabled={!payload.trim() || busy}
        onClick={() => void submit(false)}
      >
        {t("Prévisualiser le lot", "Preview batch")}
      </button>
      {preview && (
        <>
          <p>
            {t("Opérations", "Entries")} · {preview.count}
          </p>
          <ul>
            {categories.map(([key, label]) => (
              <li key={key}>
                {label} · {money(preview.totals[key])}
              </li>
            ))}
          </ul>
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
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <Table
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
          ),
        ])}
      />
    </section>
  );
}
