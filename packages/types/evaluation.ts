export type GradingRules = { precision: number; competencies: string[] };
export function gradingRules(v: unknown): GradingRules {
  const obj = v as Partial<GradingRules> | null;
  return {
    precision: [0, 1, 2].includes(obj?.precision ?? -1) ? obj!.precision! : 2,
    competencies:
      Array.isArray(obj?.competencies) &&
      obj.competencies.every((x) => typeof x === "string")
        ? obj.competencies
        : ["Non acquis", "En cours", "Acquis", "Dépassé"],
  };
}
