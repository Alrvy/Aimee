import type { Request } from "express";
export const english = (req: Request) =>
  /(?:^|;\s*)aimee_lang=en(?:;|$)/.test(req.headers.cookie || "");
const messages: Record<string, string> = {
  "Niveau de compétence invalide": "Invalid competency level",
  "Session expirée": "Session expired",
  "Permission désactivée": "This permission has been disabled",
  "Accès refusé": "Access denied",
  "Dossier indisponible ou déjà lié à un compte élève":
    "Student record unavailable or already linked to an account",
  "Dossier inaccessible": "Record unavailable",
  "Affectation inaccessible": "Teaching assignment unavailable",
  "Doublon ou référence invalide": "Duplicate or invalid reference",
  "Réessayez plus tard": "Try again later",
  "Identifiants invalides": "Invalid credentials",
  "Mot de passe incorrect": "Incorrect password",
  "Année indisponible": "School year unavailable",
  "Période invalide": "Invalid period",
  "Classe complète": "Class capacity reached",
  "Remise trop élevée": "Discount exceeds the fee",
  "Vérifiez l’identité et la date de naissance":
    "Check the name and birth date",
  "Dossier existant · utilisez la réinscription":
    "A record already exists. Re-enrol the student.",
  "Dossier archivé": "Archived record",
  "Parent invalide": "Invalid parent",
  "Élève déjà inscrit cette année": "Student already enrolled this year",
  "Période incompatible": "Period belongs to another school year",
  "Évaluation verrouillée": "Assessment locked",
  "Élève hors classe": "Student is outside this class",
  "Note hors barème": "Score exceeds the scale",
  "Précisez le niveau acquis": "Enter a competency level",
  "Transition impossible": "This status change is unavailable",
  "Clé déjà utilisée": "This payment key has been used",
  "Le paiement dépasse le solde dû": "Payment exceeds the balance due",
  "Écriture invalide": "Invalid ledger entry",
  "Créneau invalide": "Invalid time slot",
  "Ce créneau est déjà occupé": "Scheduling conflict",
  "Suppression du compte courant impossible":
    "You cannot delete your own account",
  "Un administrateur actif doit rester disponible":
    "At least one active administrator is required",
  "Une classe avec des inscriptions conserve son niveau":
    "A class with enrolments must keep its grade level",
  "Capacité inférieure à l’effectif actuel":
    "Capacity is below the current class size",
  "Cette classe contient des inscriptions, des affectations ou des annonces":
    "This class has enrolments, teaching assignments or announcements",
  "Compte courant": "Cannot deactivate your current account",
  "Enseignant invalide": "Invalid teacher",
  "Dates invalides": "Invalid dates",
  "En-tête de sécurité requis": "Security header required",
  "Ressource introuvable": "Resource not found",
  "Référence invalide": "Invalid reference",
  "Erreur interne": "Internal error",
  Doublon: "Duplicate record",
  "Liste de classe invalide": "Invalid class roster",
  "Transfert incompatible": "Invalid transfer",
  "100 lignes maximum": "Maximum of 100 rows",
  "Personnel invalide": "Invalid staff member",
  "Permission incompatible avec le rôle":
    "Permission is incompatible with this role",
  "Niveaux requis": "Competency levels required",
  "Fichier requis": "File required",
  "Utilisez un PDF, PNG ou JPEG compatible (2 Mo maximum)":
    "Use a PDF, PNG or JPEG file up to 2 MB",
  Forbidden: "Access denied",
  "Not Found": "Resource not found",
};
export function translate(req: Request, message: string) {
  if (!english(req)) return message;
  return (
    messages[message] ||
    message
      .replace("Champs invalides", "Invalid fields")
      .replaceAll("Ligne ", "Row ")
      .replaceAll("identité ou date invalide", "invalid name or date")
      .replaceAll("doublon", "duplicate")
      .replaceAll("Capacité de la classe dépassée", "Class capacity exceeded")
  );
}
