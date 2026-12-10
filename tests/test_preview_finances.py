from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from openpyxl import Workbook
from datetime import date

from tools.preview_finances import preview


class PreviewTests(unittest.TestCase):
    def test_reconciles_operations_without_using_aggregates_or_names(self):
        workbook = Workbook()
        school = workbook.active
        school.title = "Petite Section"
        school.append(["Prénom", "Nom", "Inscricp", "Octobre", "Novembre", "Décembre", "Total"])
        school.append(["Élève", "Fictif", 1700, None, 0, "=42", "=SUM(C2:F2)"])
        school.append(["TOTAL", None, None, None, None, None, 1700])
        school.append(["TOTAL DETTE"])
        canteen = workbook.create_sheet("Cantine")
        canteen.append(["Prénom", "Nom", "Juillet"])
        canteen.append(["Élève", "Fictif", 900])
        canteen.append(["Autre", "Inconnu", 800])
        costs = workbook.create_sheet("Depenses de la caisse")
        costs.append(["Date", "Motif", "Quant", "Prix unit", "Total"])
        costs.append([date(2026, 10, 1), "Test", 3, 700, 703])
        costs.append([None, None, None, None, "=SUM(C3:D3)"])
        transfers = workbook.create_sheet("Verssement")
        transfers.append(["DATE", "MOTIF", "PAR", "VERSER"])
        transfers.append([date(2026, 10, 1), "Test", "Personne fictive", 500])
        transfers.append([None, "Modèle", "Modèle"])
        old = workbook.create_sheet("Entrée dargent")
        old.sheet_state = "hidden"
        old["F18"] = "#REF!"

        with TemporaryDirectory() as directory:
            path = Path(directory) / "synthetic.xlsx"
            workbook.save(path)
            result = preview(path)

        sheets = result["sheets"]
        school = sheets["Petite Section"]
        self.assertEqual(school["rows"], 1)
        self.assertEqual(school["computed_total"], 1700)
        self.assertEqual(school["blank_amounts"], 1)
        self.assertEqual(school["explicit_zeroes"], 1)
        self.assertEqual(school["issues"], [{"cell": "F2", "period": "decembre", "issue": "montant_invalide"}])
        self.assertEqual(sheets["Cantine"]["computed_total"], 1700)
        self.assertEqual(sheets["Depenses de la caisse"]["computed_total"], 2100)
        self.assertEqual(sheets["Depenses de la caisse"]["issues"][0]["issue"], "ecart_total_ligne")
        self.assertEqual(sheets["Verssement"]["proposed_entries"], 1)
        self.assertEqual(sheets["Verssement"]["destinations_a_confirmer"], 1)
        self.assertEqual(sheets["Entrée dargent"]["formula_errors"], ["F18"])
        self.assertIn("excluded", sheets["Entrée dargent"])
        self.assertEqual({match["issue"] for match in result["matching"]},
                         {"rapprochement_a_confirmer", "beneficiaire_non_rapproche"})
        self.assertNotIn("Fictif", str(result))

class ImportPreparationTests(unittest.TestCase):
    def test_requires_explicit_enrollment_and_rejects_a_blank_cell(self):
        from hashlib import sha256
        from tools.prepare_finances import prepare

        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "Grande Section"
        sheet.append(["Prénom", "Nom", "Novembre", "Décembre"])
        sheet.append(["Élève", "Fictif", 400, None])
        with TemporaryDirectory() as directory:
            path = Path(directory) / "synthetic.xlsx"
            workbook.save(path)
            selection = {"sheet": sheet.title, "cell": "C2", "enrollmentId": "fiction"}
            metadata = {"yearId": "test", "source": "fixture", "workbookHash": sha256(path.read_bytes()).hexdigest()}
            output = prepare(path, dict(metadata, selections=[selection]))
            self.assertEqual(output["rows"][0]["period"], "novembre")
            self.assertNotIn("date", output["rows"][0])
            self.assertNotIn("Fictif", str(output))
            with self.assertRaisesRegex(ValueError, "Montant"):
                prepare(path, dict(metadata, selections=[dict(selection, cell="D2")]))
            with self.assertRaisesRegex(ValueError, "plusieurs fois"):
                prepare(path, dict(metadata, selections=[selection, selection]))


if __name__ == "__main__":
    unittest.main()
