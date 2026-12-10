"""Read-only structural reconciliation for the Aimée kindergarten workbook."""
import argparse
from collections import Counter, defaultdict
import math
from datetime import date
import json
import re
import unicodedata

from openpyxl import load_workbook


def normalize(value):
    decomposed = unicodedata.normalize("NFKD", str(value or "").strip().lower())
    return " ".join(re.findall("[a-z0-9]+", decomposed.encode("ascii", "ignore").decode()))


SECTIONS = {
    "petite section": "inscription",
    "moyenne section": "inscription",
    "grande section": "inscription",
    "cantine": "cantine",
    "livre scolaire": "livres",
}
MONTHS = "octobre novembre decembre janvier fevrier mars avril mai juin juillet".split()
ENROLLMENT = {"inscription", "inscrioption", "inscricp"}


def amount(value):
    return type(value) in (int, float) and math.isfinite(value) and value >= 0 and value == int(value)


def existing_value(sheet, row, col):
    for region in sheet.merged_cells.ranges:
        if region.min_row <= row <= region.max_row and region.min_col <= col <= region.max_col:
            return sheet.cell(region.min_row, region.min_col).value
    return sheet.cell(row, col).value


def table_totals(sheet):
    return {int(re.search(r"\d+$", table.ref).group())
            for table in sheet.tables.values() if table.totalsRowCount}


def inspect_students(sheet, cached, category, identities):
    header = next((row for row in sheet.iter_rows()
                   if {"prenom", "nom"} <= {normalize(cell.value) for cell in row}), None)
    if not header:
        return {"issues": [{"issue": "en_tete_absent"}], "proposed_entries": 0}

    columns = {normalize(existing_value(sheet, cell.row, cell.column)): cell.column for cell in header}
    periods = {col: key for key, col in columns.items()
               if key in MONTHS or key in ENROLLMENT or key == "montant"}
    total_col = columns.get("total")
    counts = Counter(rows=0, proposed_entries=0, blank_amounts=0, explicit_zeroes=0, computed_total=0)
    issues, aggregates = [], []
    totals = table_totals(sheet)

    for row in range(header[0].row + 1, sheet.max_row + 1):
        first = normalize(sheet.cell(row, columns["prenom"]).value)
        last = normalize(sheet.cell(row, columns["nom"]).value)
        total = sheet.cell(row, total_col) if total_col else None
        is_summary = row in totals or any(re.search(r"\btotal\b", part) for part in (first, last))
        if is_summary:
            if total and total.value is not None:
                aggregates.append((total.coordinate, cached[total.coordinate].value))
            continue
        if aggregates and not last and not any(sheet.cell(row, col).value is not None for col in periods):
            continue
        if not (first or last):
            if any(sheet.cell(row, col).value is not None for col in periods):
                issues.append({"row": row, "issue": "montant_sans_identite"})
            continue

        counts["rows"] += 1
        if not first or not last:
            issues.append({"row": row, "issue": "identite_incomplete"})
        identities[(first, last)].append((sheet.title, row, category == "inscription"))
        subtotal = 0
        for col, period in periods.items():
            cell = sheet.cell(row, col)
            if cell.value is None:
                counts["blank_amounts"] += 1
            elif not amount(cell.value) or cell.data_type == "f":
                issues.append({"cell": cell.coordinate, "period": period, "issue": "montant_invalide"})
            elif cell.value == 0:
                counts["explicit_zeroes"] += 1
            else:
                counts["proposed_entries"] += 1
                subtotal += int(cell.value)
        counts["computed_total"] += subtotal
        if total and cached[total.coordinate].value not in (None, subtotal):
            issues.append({"cell": total.coordinate, "issue": "ecart_total_ligne"})
    for coordinate, value in aggregates:
        if value != counts["computed_total"]:
            issues.append({"cell": coordinate, "issue": "ecart_total_feuille"})
    return dict(counts, reference_totals=dict(aggregates), issues=issues,
                dates_encaissement_a_confirmer=counts["proposed_entries"])


def inspect_cash(sheet, cached, transfers):
    fields = {"date", "motif", "par", "verser"} if transfers else {"date", "motif", "quant", "prix unit"}
    header = next((row for row in sheet.iter_rows()
                   if fields <= {normalize(cell.value) for cell in row}), None)
    if not header:
        return {"issues": [{"issue": "en_tete_absent"}], "proposed_entries": 0}
    columns = {normalize(cell.value): cell.column for cell in header}
    entries = total = 0
    issues = []
    for row in range(header[0].row + 1, sheet.max_row + 1):
        if row in table_totals(sheet):
            continue
        data = {key: sheet.cell(row, columns[key]).value for key in fields}
        if not any(value is not None for value in data.values()):
            continue
        if transfers and data["verser"] is None and data["date"] is None:
            continue
        values = [data["verser"]] if transfers else [data["quant"], data["prix unit"]]
        if not all(amount(value) for value in values):
            issues.append({"row": row, "issue": "montant_ou_quantite_invalide"})
            continue
        if not isinstance(data["date"], date):
            issues.append({"row": row, "issue": "date_a_confirmer"})
        if not normalize(data["motif"]) or (transfers and not normalize(data["par"])):
            issues.append({"row": row, "issue": "libelle_ou_personne_manquant"})
        line_total = int(values[0]) if transfers else int(values[0]) * int(values[1])
        if not transfers and columns.get("total"):
            total_cell = cached.cell(row, columns["total"])
            if total_cell.value not in (None, line_total):
                issues.append({"cell": total_cell.coordinate, "issue": "ecart_total_ligne"})
        total += line_total
        entries += 1
    result = {"proposed_entries": entries, "computed_total": total, "issues": issues}
    if transfers:
        result["destinations_a_confirmer"] = entries
        comparison = [cached.cell(row, columns["verser"]).value for row in table_totals(sheet)]
        if comparison:
            result["reference_totals"] = comparison
            if any(value != total for value in comparison):
                issues.append({"issue": "ecart_total_feuille"})
    return result


def preview(path):
    source = load_workbook(path, keep_links=False)
    cached = load_workbook(path, data_only=True, keep_links=False)
    identities = defaultdict(list)
    sheets = {}
    for sheet in source:
        name = normalize(sheet.title)
        values = cached[sheet.title]
        if sheet.sheet_state != "visible" or name == "entree dargent":
            result = {"excluded": "feuille_historique_ou_masquee"}
        elif name in SECTIONS:
            result = inspect_students(sheet, values, SECTIONS[name], identities)
        elif name in {"depenses de la caisse", "verssement", "versement"}:
            result = inspect_cash(sheet, values, name != "depenses de la caisse")
        else:
            result = {"excluded": "feuille_non_reconnue"}
        result["merged_ranges"] = [str(region) for region in sheet.merged_cells.ranges]
        result["formula_errors"] = [cell.coordinate for row in values.iter_rows()
                                    for cell in row if cell.data_type == "e"]
        sheets[sheet.title] = result

    matches = []
    for entries in identities.values():
        education = [sheet for sheet, _, is_education in entries if is_education]
        if len(education) > 1 or len({sheet for sheet, _, _ in entries}) < len(entries):
            issue = "doublon_ou_homonyme"
        elif not education:
            issue = "beneficiaire_non_rapproche"
        elif len(entries) > 1:
            issue = "rapprochement_a_confirmer"
        else:
            continue
        matches.append({"issue": issue, "sources": [[sheet, row] for sheet, row, _ in entries]})
    return {"sheets": sheets, "matching": matches, "school_year_needs_confirmation": True}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook")
    args = parser.parse_args()
    print(json.dumps(preview(args.workbook), ensure_ascii=False, indent=2))
