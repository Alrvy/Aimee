"use client";
import { createContext, useContext } from "react";
import {
  LayoutDashboard,
  Users,
  School,
  ContactRound,
  BookOpenCheck,
  ClipboardCheck,
  Wallet,
  Files,
  Megaphone,
  Settings2,
  ShieldCheck,
  History,
  CalendarDays,
  NotebookPen,
  MessageCircle,
  GraduationCap,
} from "lucide-react";
import type { Workspace } from "../../../packages/types/view";
export const sections = [
  ["dashboard", "Tableau de bord", "Dashboard", LayoutDashboard],
  ["students", "Élèves", "Students", Users],
  ["classes", "Classes", "Classes", School],
  ["staff", "Personnel", "Staff", ContactRound],
  ["education", "Évaluations", "Assessments", BookOpenCheck],
  ["schedule", "Emploi du temps", "Timetable", CalendarDays],
  ["attendance", "Présences", "Attendance", ClipboardCheck],
  ["homework", "Devoirs", "Homework", NotebookPen],
  ["familyFees", "Frais de mes enfants", "My children’s fees", Wallet],
  ["finance", "Finances", "Finances", Wallet],
  ["documents", "Documents", "Documents", Files],
  ["news", "Annonces", "Announcements", Megaphone],
  ["messages", "Messagerie", "Messages", MessageCircle],
  ["accounts", "Utilisateurs", "Accounts", ShieldCheck],
  ["settings", "Paramètres", "Settings", Settings2],
  ["audit", "Journal d’audit", "Audit log", History],
] as const;
export type Section = (typeof sections)[number][0];
export const roleNames: Record<string, string[]> = {
  admin: ["Super administrateur", "Administrator"],
  director: ["Direction", "Director"],
  secretary: ["Secrétariat", "Secretary"],
  accountant: ["Comptabilité", "Accountant"],
  supervisor: ["Surveillance", "Supervisor"],
  teacher: ["Enseignant", "Teacher"],
  student: ["Élève", "Student"],
  parent: ["Parent", "Parent"],
};
export { can } from "../../../packages/types/permissions";
export type Choice = [string, string];
export type Field = {
  name: string;
  label: string;
  type?: string;
  options?: Choice[];
  initial?: string;
  optional?: boolean;
  min?: number;
  max?: number;
  step?: string;
  autoComplete?: string;
  minLength?: number;
  maxLength?: number;
};
export type FormSpec = {
  title: string;
  path: string;
  fields: Field[];
  defaults?: Record<string, unknown>;
  onSave?: string;
  description?: string;
};
type Context = {
  d: Workspace;
  en: boolean;
  t: (fr: string, en: string) => string;
  go: (s: Section) => void;
  form: (s: FormSpec) => void;
  act: (path: string, data: unknown) => Promise<void>;
  money: (n: number) => string;
  period: string;
  child: string;
};
export const AppContext = createContext<Context | null>(null);
export const useSchool = () => useContext(AppContext)!;
export function Brand() {
  const school = useContext(AppContext);
  const custom =
    !school?.d.org.useOriginalLogo &&
    school?.d.files.find((f) => f.kind === "logo");
  return (
    <div className="brand">
      <span className="brandMark">
        <img
          alt="Groupe Scolaire Aimée"
          src={custom ? "/api/v1/files/" + custom.id : "/aimee-logo.jpg"}
          width="48"
          height="48"
        />
      </span>
      <span>
        Aimée<small>Groupe scolaire</small>
      </span>
    </div>
  );
}
export const initials = (s: string) =>
  s
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
export function Avatar({ name, index = 0 }: { name: string; index?: number }) {
  return <span className={"avatar tone" + (index % 5)}>{initials(name)}</span>;
}
export function Table({
  headers,
  rows,
}: {
  headers: string[];
  rows: React.ReactNode[][];
}) {
  const { t } = useSchool();
  return (
    <div className="tableScroll">
      <table>
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <p className="empty">
          {t("Aucun élément à afficher.", "No records to display.")}
        </p>
      )}
    </div>
  );
}
export function Pill({ children }: { children: React.ReactNode }) {
  return <span className="pill">{children}</span>;
}
