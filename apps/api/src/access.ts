import { capability, can } from "../../../packages/types/permissions";
import {
  ForbiddenException,
  UnauthorizedException,
  BadRequestException,
} from "@nestjs/common";
import { Prisma, User } from "@prisma/client";
import { Request } from "express";
import { createHash } from "node:crypto";
import { db } from "../../../packages/config/db";
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export function token(req: Request) {
  return (
    (req.headers.cookie || "")
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith("aimee_session="))
      ?.slice("aimee_session=".length) || ""
  );
}
export async function authenticatedSession(req: Request) {
  const s = await db.session.findUnique({
    where: { token: digest(token(req)) },
    include: { user: true },
  });
  if (
    !s ||
    s.expires < new Date() ||
    !s.user.active ||
    (s.user.demo && process.env.NODE_ENV === "production")
  )
    throw new UnauthorizedException("Session expirée");
  if (!can("dashboard", s.user.role))
    throw new ForbiddenException("Accès refusé");
  if (s.user.role === "director" && !s.user.demo) {
    const route = req.path.replace(/^.*?api\/v1\//i, "");
    const readable =
      /^(?:workspace|students|print\/(?:class|attendance|timetable)|documents\/(?:report|certificate|card|dossier|receipt|export)\/[^/]+|files\/[^/]+)$/;
    if (!s.user.directionScope || req.method !== "GET" || !readable.test(route))
      throw new ForbiddenException("Opération hors du périmètre de direction");
  }
  const action = capability(
    req.method,
    req.path.replace(/^.*?api\/v1\//i, ""),
    req.body?.status,
  );
  if (
    action &&
    (await db.permissionOverride.count({
      where: {
        orgId: s.user.orgId,
        role: s.user.role,
        capability: action,
        denied: true,
      },
    }))
  )
    throw new ForbiddenException("Permission désactivée");
  return s;
}
export async function actor(req: Request) {
  return (await authenticatedSession(req)).user;
}
export function allow(u: User, ...roles: string[]) {
  if (!roles.includes(u.role)) throw new ForbiddenException("Accès refusé");
}
export const management = ["admin", "director", "secretary"];
export const finance = ["admin", "director", "accountant"];
export function family(u: User) {
  return ["student", "parent"].includes(u.role);
}
export function directorCycles(u: User) {
  if (u.role !== "director" || u.demo) return undefined;
  if (u.directionScope === "maternelle") return ["Maternelle"];
  if (u.directionScope === "primaire-college") return ["Primaire", "Collège"];
  return [];
}
export function scope(u: User): Prisma.EnrollmentWhereInput {
  const classroom: Prisma.ClassroomWhereInput = { year: { orgId: u.orgId } };
  const cycles = directorCycles(u);
  if (cycles) classroom.level = { cycle: { in: cycles } };
  if (u.role === "teacher")
    classroom.assignments = { some: { teacherId: u.id } };
  if (u.role === "student") return { classroom, student: { userId: u.id } };
  if (u.role === "parent")
    return { classroom, student: { parents: { some: { parentId: u.id } } } };
  if (u.role === "accountant") return { classroom, invoice: { isNot: null } };
  return { classroom };
}
export async function enrollAccess(u: User, id: string) {
  const e = await db.enrollment.findFirst({ where: { id, ...scope(u) } });
  if (!e) throw new ForbiddenException("Dossier inaccessible");
  return e;
}
export async function assigned(u: User, id: string) {
  const a = await db.teachingAssignment.findFirst({
    where: {
      id,
      classroom: scope(u).classroom,
      ...(u.role === "teacher" ? { teacherId: u.id } : {}),
    },
  });
  if (!a) throw new ForbiddenException("Affectation inaccessible");
  return a;
}
export async function atomic<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await db.$transaction(fn, {
        isolationLevel: "Serializable",
        timeout: 30000,
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === "P2034" && i < 3) continue;
        if (e.code === "P2002" || e.code === "P2003")
          throw new BadRequestException("Doublon ou référence invalide");
      }
      throw e;
    }
  }
}
export const audit = (
  t: Prisma.TransactionClient,
  u: User,
  action: string,
  resource: string,
) => t.auditLog.create({ data: { actor: u.id, action, resource } });
export const safeUser = (u: User) => ({
  id: u.id,
  name: u.name,
  role: u.role,
  mustChange: u.mustChange,
  directionScope: u.directionScope,
});

export async function yearAccess(
  u: User,
  id: string,
  client: Prisma.TransactionClient = db,
) {
  return client.academicYear.findUniqueOrThrow({
    where: { id, orgId: u.orgId },
    select: { id: true },
  });
}
export async function expenseAccess(u: User, id: string) {
  const expense = await db.expense.findUniqueOrThrow({
    where: { id },
    select: { yearId: true },
  });
  await yearAccess(u, expense.yearId);
}
export async function schoolAudit(u: User) {
  const staff = await db.user.findMany({
    where: { orgId: u.orgId },
    select: { id: true },
  });
  return db.auditLog.findMany({
    where: { actor: { in: staff.map((person) => person.id) } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}
