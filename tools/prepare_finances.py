"""Build a private, reviewed batch from explicitly selected workbook cells."""
from datetime import date, datetime
from hashlib import file_digest
from pathlib import Path
import argparse
import json

from openpyxl import load_workbook
from openpyxl.utils.cell import coordinate_from_string

from tools.preview_finances import ENROLLMENT, MONTHS, SECTIONS, amount, normalize, table_totals


def header_for(sheet, required):
    for row in sheet.iter_rows():
        cols = {normalize(c.value): c.column for c in row if c.value is not None}
        if required <= cols.keys():
            return row[0].row, cols
    raise ValueError("En-tête absent")


def iso(value):
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, str):
        return date.fromisoformat(value).isoformat()
    raise ValueError("Date à confirmer")


def integer(value):
    if not amount(value) or not 0 < value <= 2147483647:
        raise ValueError("Montant ou quantité non valide")
    return int(value)


def required_text(value, label):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(label + " à confirmer")
    return value.strip()


def prepare_entry(book, selection):
    sheet = book[selection["sheet"]]
    coordinate = selection["cell"].upper()
    coordinate_from_string(coordinate)
    cell = sheet[coordinate]
    row = cell.row
    name = normalize(sheet.title)
    if sheet.sheet_state != "visible" or row in table_totals(sheet):
        raise ValueError("Cellule masquée ou agrégée")
    source = {"sheet": sheet.title, "coordinate": coordinate}
    if name in SECTIONS:
        header, columns = header_for(sheet, {"prenom", "nom"})
        identity = [normalize(sheet.cell(row, columns[key]).value) for key in ("prenom", "nom")]
        aggregate_labels = {"total", "total dette", "sous total"}
        if row <= header or not all(identity) or any(part in aggregate_labels for part in identity):
            raise ValueError("Ligne élève non reconnue")
        column = normalize(sheet.cell(header, cell.column).value)
        if name in ("cantine", "livre scolaire"):
            category = SECTIONS[name]
            periods = set(MONTHS) if name == "cantine" else {"montant"}
        else:
            category = "inscription" if column in ENROLLMENT else "scolarite"
            periods = set(MONTHS[:-1]) | ENROLLMENT
        if column not in periods:
            raise ValueError("Colonne de paiement non reconnue")
        entry = dict(source, kind="payment", category=category, amount=integer(cell.value),
                     enrollmentId=required_text(selection.get("enrollmentId"), "Identifiant d’inscription"),
                     period="inscription" if column in ENROLLMENT else ("livres" if column == "montant" else column))
        if selection.get("date"):
            entry["date"] = iso(selection["date"])
        return entry

    if name == "depenses de la caisse":
        header, cols = header_for(sheet, {"date", "motif", "quant", "prix unit", "total"})
        if row <= header or cell.column != cols["total"]:
            raise ValueError("Colonne des dépenses non reconnue")
        quantity = integer(sheet.cell(row, cols["quant"]).value)
        price = integer(sheet.cell(row, cols["prix unit"]).value)
        return dict(source, kind="expense", quantity=quantity, unitPrice=price, amount=integer(quantity * price),
                    date=iso(selection.get("date") or sheet.cell(row, cols["date"]).value),
                    description=required_text(sheet.cell(row, cols["motif"]).value, "Motif"))

    if name in {"verssement", "versement"}:
        header, cols = header_for(sheet, {"date", "motif", "par", "verser"})
        if row <= header or cell.column != cols["verser"]:
            raise ValueError("Colonne de versement non reconnue")
        return dict(source, kind="transfer", amount=integer(cell.value),
                    date=iso(selection.get("date") or sheet.cell(row, cols["date"]).value),
                    description=required_text(sheet.cell(row, cols["motif"]).value, "Motif"),
                    person=required_text(sheet.cell(row, cols["par"]).value, "Personne"),
                    destination=required_text(selection.get("destination"), "Destination"))
    raise ValueError("Feuille hors périmètre")


def prepare(workbook, decisions):
    with open(workbook, "rb") as stream:
        digest = file_digest(stream, "sha256").hexdigest()
    if digest != decisions["workbookHash"]:
        raise ValueError("L’empreinte du classeur ne correspond pas à celle du rapprochement")
    book = load_workbook(workbook, keep_links=False)
    rows, seen = [], set()
    for selection in decisions["selections"]:
        try:
            entry = prepare_entry(book, selection)
        except (KeyError, ValueError) as exc:
            raise ValueError(f"{selection.get('sheet')} {selection.get('cell')} : {exc}") from None
        key = (entry["sheet"], entry["coordinate"])
        if key in seen:
            raise ValueError(f"Cellule sélectionnée plusieurs fois : {key[0]} {key[1]}")
        seen.add(key)
        rows.append(entry)
    return {key: decisions[key] for key in ("yearId", "source", "workbookHash")} | {"rows": rows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook")
    parser.add_argument("decisions", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        payload = prepare(args.workbook, json.loads(args.decisions.read_text()))
        # Prevent replacing a previous approval file and restrict local access.
        import os
        fd = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as stream:
            json.dump(payload, stream, ensure_ascii=False, separators=(",", ":"))
    except (OSError, KeyError, ValueError) as exc:
        parser.exit(1, f"Lot non produit : {exc}\n")
