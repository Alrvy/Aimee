export const capabilities = {
  enrol: ["admin", "director", "secretary"],
  export: ["admin", "director", "secretary", "accountant"],
  attendance: ["admin", "director", "supervisor", "teacher"],
  grade: ["admin", "director", "teacher"],
  publish: ["admin", "director"],
  payment: ["admin", "director", "accountant"],
  announce: ["admin", "director", "secretary"],
  upload: ["admin", "director", "secretary", "teacher", "accountant"],
} as const;
export type Capability = keyof typeof capabilities;
export const capabilityLabels: Record<Capability, [string, string]> = {
  enrol: ["Inscrire et transférer", "Enrol and transfer"],
  export: ["Exporter les listes et rapports", "Export lists and reports"],
  attendance: ["Enregistrer l’appel", "Record attendance"],
  grade: ["Saisir des évaluations et notes", "Enter assessments and grades"],
  publish: ["Valider, publier et corriger", "Approve, publish and correct"],
  payment: ["Encaisser et contrepasser", "Record and reverse payments"],
  announce: ["Publier des annonces", "Publish announcements"],
  upload: ["Déposer des fichiers", "Upload files"],
};
export function capability(
  method: string,
  path: string,
  status?: string,
): Capability | undefined {
  path = path.toLowerCase().replace(/\/+$/, "");
  if (
    method === "GET" &&
    (path.startsWith("documents/export/") || path.startsWith("print/"))
  )
    return "export";
  if (method !== "POST") return;
  if (path.startsWith("enrollments") || path.startsWith("students/"))
    return "enrol";
  if (path.startsWith("attendance")) return "attendance";
  if (path.startsWith("assessments/") && status !== "submitted")
    return "publish";
  if (
    path === "grades" ||
    path === "grades/batch" ||
    path.startsWith("assessments")
  )
    return "grade";
  if (path.startsWith("payments")) return "payment";
  if (path === "announcements") return "announce";
  if (path === "files") return "upload";
}

export const schoolRoles = [
  "admin",
  "director",
  "secretary",
  "supervisor",
  "accountant",
  "teacher",
  "parent",
  "student",
] as const;
const managementRoles = ["admin", "director", "secretary"];
const teachingRoles = ["admin", "director", "teacher", "student", "parent"];
export const sectionRoles = {
  dashboard: schoolRoles,
  students: [...managementRoles, "teacher", "supervisor"],
  classes: [...managementRoles, "teacher"],
  staff: managementRoles,
  education: teachingRoles,
  schedule: [...teachingRoles, "secretary", "supervisor"],
  attendance: [...teachingRoles, "supervisor"],
  homework: teachingRoles,
  finance: ["admin", "director", "accountant"],
  familyFees: ["parent"],
  documents: [...managementRoles, "accountant", "student", "parent"],
  news: schoolRoles,
  messages: [...managementRoles, "parent"],
  accounts: ["admin"],
  settings: ["admin", "director"],
  audit: ["admin"],
} satisfies Record<string, readonly string[]>;

export function can(section: keyof typeof sectionRoles, role: string) {
  const roles: readonly string[] = sectionRoles[section];
  return roles.includes(role);
}

export function denied(
  restrictions: readonly {
    role: string;
    capability: string;
    denied: boolean;
  }[],
  role: string,
  action: Capability,
) {
  return restrictions.some(
    (rule) => rule.role === role && rule.capability === action && rule.denied,
  );
}
