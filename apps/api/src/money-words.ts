const units = [
  "zéro",
  "un",
  "deux",
  "trois",
  "quatre",
  "cinq",
  "six",
  "sept",
  "huit",
  "neuf",
  "dix",
  "onze",
  "douze",
  "treize",
  "quatorze",
  "quinze",
  "seize",
];
const tens = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];

function belowHundred(value: number, last: boolean): string {
  if (value < units.length) return units[value];
  if (value < 20) return "dix-" + units[value - 10];
  if (value >= 80)
    return (
      "quatre-vingt" +
      (value === 80 ? (last ? "s" : "") : "-" + belowHundred(value - 80, last))
    );
  const ten = Math.min(6, Math.floor(value / 10));
  const rest = value - 10 * ten;
  if (!rest) return tens[ten];
  if (rest === 1 || rest === 11) return tens[ten] + " et " + units[rest];
  return tens[ten] + "-" + belowHundred(rest, last);
}

function words(value: number, last = true): string {
  if (value < 100) return belowHundred(value, last);
  if (value < 1000) {
    const hundreds = Math.floor(value / 100),
      rest = value % 100;
    const prefix = hundreds === 1 ? "cent" : units[hundreds] + " cent";
    return (
      prefix +
      (rest ? " " + words(rest, last) : hundreds > 1 && last ? "s" : "")
    );
  }
  const size = value >= 1e9 ? 1e9 : value >= 1e6 ? 1e6 : 1e3;
  const count = Math.floor(value / size),
    rest = value % size;
  const scale = size === 1e9 ? "milliard" : size === 1e6 ? "million" : "mille";
  const prefix =
    size === 1e3 && count === 1
      ? scale
      : words(count, size !== 1e3) +
        " " +
        scale +
        (size !== 1e3 && count > 1 ? "s" : "");
  return prefix + (rest ? " " + words(rest, last) : "");
}

export function fcfaWords(value: number): string {
  const absolute = Math.abs(value);
  return (
    (value < 0 ? "moins " : "") +
    words(absolute) +
    (absolute >= 1e6 && absolute % 1e6 === 0 ? " de" : "") +
    (absolute > 1 ? " francs CFA" : " franc CFA")
  );
}
