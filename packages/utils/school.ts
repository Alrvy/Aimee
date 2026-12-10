export function average(
  rows: {
    score: number | null;
    state: string;
    scale: number;
    weight: number;
  }[],
  precision = 2,
) {
  const valid = rows.filter((r) => r.state === "scored" && r.score !== null);
  if (!valid.length) return null;
  return (
    Math.round(
      (10 ** precision *
        valid.reduce((s, r) => s + (r.score! / r.scale) * 20 * r.weight, 0)) /
        valid.reduce((s, r) => s + r.weight, 0),
    ) /
    10 ** precision
  );
}
export function balance(invoice: {
  amount: number;
  discount: number;
  payments: { amount: number }[];
}) {
  return (
    invoice.amount -
    invoice.discount -
    invoice.payments.reduce((s, p) => s + p.amount, 0)
  );
}
