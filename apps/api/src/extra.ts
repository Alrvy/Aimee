import { capabilities } from "../../../packages/types/permissions";
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Request, Response } from "express";
import { z } from "zod";
import {
  actor,
  allow,
  assigned,
  atomic,
  audit,
  enrollAccess,
  yearAccess,
  expenseAccess,
  finance,
  management,
  scope,
} from "./access";
import { enrol, enrollmentInput, studentIdentity } from "./actions";
import { db } from "../../../packages/config/db";
import { schoolData } from "./school";
const str = z.string().trim().min(1).max(180);
@Controller()
export class ExtraController {
  @Post("attendance/batch") async roll(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "teacher", "supervisor");
    const v = z
      .object({
        classId: str,
        date: z.iso.date(),
        slot: str,
        entries: z
          .array(
            z.object({
              enrollmentId: str,
              status: z.enum(["present", "absent", "late"]),
              reason: z.string().max(500).optional(),
            }),
          )
          .min(1)
          .max(500),
      })
      .parse(body);
    return atomic(async (t) => {
      const allowed = await t.enrollment.findMany({
        where: { ...scope(u), classId: v.classId, active: true },
        select: { id: true },
      });
      const ids = new Set(v.entries.map((e) => e.enrollmentId));
      if (
        ids.size !== v.entries.length ||
        allowed.length !== ids.size ||
        allowed.some((e) => !ids.has(e.id))
      )
        throw new ForbiddenException("Liste de classe invalide");
      for (const e of v.entries) {
        const key = {
          enrollmentId: e.enrollmentId,
          date: v.date,
          slot: v.slot,
        };
        await t.attendance.upsert({
          where: { enrollmentId_date_slot: key },
          update: { status: e.status, reason: e.reason },
          create: { ...key, status: e.status, reason: e.reason },
        });
      }
      await audit(t, u, "appel.classe", v.classId);
      return { count: ids.size };
    });
  }
  @Post("enrollments/:id/transfer") async transfer(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, ...management);
    const { classId } = z.object({ classId: str }).parse(body);
    return atomic(async (t) => {
      const old = await t.enrollment.findUniqueOrThrow({
        where: { ...scope(u), id },
      });
      const c = await t.classroom.findUniqueOrThrow({
        where: { id: classId, year: { orgId: u.orgId } },
      });
      if (!old.active || old.classId === classId || old.yearId !== c.yearId)
        throw new BadRequestException("Transfert incompatible");
      if (
        c.capacity &&
        (await t.enrollment.count({ where: { classId, active: true } })) >=
          c.capacity
      )
        throw new BadRequestException("Classe complète");
      await t.enrollment.update({ where: { id }, data: { active: false } });
      const e = await t.enrollment.upsert({
        where: { studentId_classId: { studentId: old.studentId, classId } },
        update: { active: true },
        create: { studentId: old.studentId, classId, yearId: c.yearId },
      });
      await audit(t, u, "transfert", e.id);
      return e;
    });
  }
  @Post("enrollments/import") async intake(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, ...management);
    const v = z
      .object({
        classId: str,
        csv: z.string().min(1).max(20000),
        commit: z.boolean().default(false),
      })
      .parse(body);
    const records = v.csv.trim().split(/\r?\n/);
    if (records.length > 100)
      throw new BadRequestException("100 lignes maximum");
    return atomic(async (t) => {
      const c = await t.classroom.findUniqueOrThrow({
        where: { id: v.classId, year: { orgId: u.orgId } },
      });
      const used = await t.enrollment.count({
        where: { classId: c.id, active: true },
      });
      const errors: string[] = [];
      const valid = [];
      const seen = new Map<string, Set<string>>();
      for (const [i, line] of records.entries()) {
        const parts = line.split(";").map((s) => s.trim());
        const [firstName, lastName, birthDate = ""] = parts;
        const row = enrollmentInput.safeParse({
          firstName,
          lastName,
          birthDate: birthDate || undefined,
          classId: c.id,
        });
        if (
          parts.length < 2 ||
          parts.length > 3 ||
          !row.success ||
          birthDate > new Date().toISOString().slice(0, 10)
        ) {
          errors.push("Ligne " + (i + 1) + " : identité ou date invalide");
          continue;
        }
        const key = JSON.stringify([
          firstName.toLowerCase(),
          lastName.toLowerCase(),
        ]);
        const dates = seen.get(key) ?? new Set<string>();
        if (
          dates.has(birthDate) ||
          dates.has("") ||
          (!birthDate && dates.size > 0) ||
          (await t.student.count({
            where: studentIdentity(u, firstName, lastName, birthDate),
          }))
        ) {
          errors.push("Ligne " + (i + 1) + " : doublon ou homonyme à vérifier");
          continue;
        }
        dates.add(birthDate);
        seen.set(key, dates);
        valid.push(row.data);
      }
      if (c.capacity && used + valid.length > c.capacity)
        errors.push("Capacité de la classe dépassée");
      if (v.commit) {
        if (errors.length) throw new BadRequestException(errors.join(" · "));
        for (const row of valid) await enrol(t, u, row);
      }
      return { valid: valid.length, errors, committed: v.commit };
    });
  }
  @Post("finance/schedules") async scheduleFee(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "accountant");
    const v = z
      .object({
        levelId: str,
        yearId: str,
        title: str,
        amount: z.coerce.number().int().min(0).max(1e9),
        due: z.iso.date(),
        validated: z.enum(["true", "false"]).default("false"),
        category: z
          .enum(["inscription", "scolarite", "cantine", "livres"])
          .default("scolarite"),
      })
      .parse(body);
    return atomic(async (t) => {
      await yearAccess(u, v.yearId, t);
      const data = {
        ...v,
        due: new Date(v.due),
        validated: v.validated === "true",
      };
      const existing = await t.feeSchedule.findUnique({
        where: {
          levelId_yearId_title: { levelId: v.levelId, yearId: v.yearId, title: v.title },
        },
      });
      if (existing && existing.category !== v.category &&
          (existing.category === "cantine" || v.category === "cantine"))
        throw new BadRequestException("Ce nom de tarif est déjà utilisé dans une autre catégorie");
      const f = await t.feeSchedule.upsert({
        where: {
          levelId_yearId_title: {
            levelId: v.levelId,
            yearId: v.yearId,
            title: v.title,
          },
        },
        update: data,
        create: data,
      });
      await audit(t, u, "barème.frais", f.id);
      return f;
    });
  }
  @Post("finance/salaries") async salary(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director", "accountant");
    const v = z
      .object({
        staffId: str,
        month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
        yearId: str,
        amount: z.coerce.number().int().positive().max(1e9),
      })
      .parse(body);
    return atomic(async (t) => {
      const employee = await t.user.findFirstOrThrow({
        where: {
          id: v.staffId,
          orgId: u.orgId,
          role: { notIn: ["parent", "student"] },
        },
      });
      await yearAccess(u, v.yearId, t);
      const e = await t.expense.create({
        data: {
          yearId: v.yearId,
          title: "Salaire " + v.month + " · " + employee.name,
          category: "Salaire",
          amount: v.amount,
        },
      });
      const sal = await t.salary.create({
        data: { staffId: v.staffId, month: v.month, expenseId: e.id },
      });
      await audit(t, u, "salaire", sal.id);
      return sal;
    });
  }
  @Post("staff/profiles") async profile(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const v = z
      .object({ userId: str, contract: str, availability: str })
      .parse(body);
    if (
      !(await db.user.count({
        where: {
          id: v.userId,
          deletedAt: null,
          orgId: u.orgId,
          role: { notIn: ["student", "parent"] },
        },
      }))
    )
      throw new BadRequestException("Personnel invalide");
    return atomic(async (t) => {
      const p = await t.staffProfile.upsert({
        where: { userId: v.userId },
        update: v,
        create: v,
      });
      await audit(t, u, "contrat", p.id);
      return p;
    });
  }
  @Post("settings/permissions") async permission(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin");
    const v = z
      .object({
        role: str,
        capability: z.enum(
          Object.keys(capabilities) as [
            keyof typeof capabilities,
            ...(keyof typeof capabilities)[],
          ],
        ),
        access: z.enum(["on", "off"]),
      })
      .parse(body);
    if (!(capabilities[v.capability] as readonly string[]).includes(v.role))
      throw new BadRequestException("Permission incompatible avec le rôle");
    return atomic(async (t) => {
      const key = { orgId: u.orgId, role: v.role, capability: v.capability };
      const rule = await t.permissionOverride.upsert({
        where: { orgId_role_capability: key },
        create: { ...key, denied: v.access === "off" },
        update: { denied: v.access === "off" },
      });
      await audit(t, u, "permission." + v.access, rule.id);
      return rule;
    });
  }
  @Post("settings/grading") async grading(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const v = z
      .object({
        precision: z.coerce.number().int().min(0).max(2),
        competencies: str,
      })
      .parse(body);
    const values = [
      ...new Set(
        v.competencies
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ];
    if (!values.length) throw new BadRequestException("Niveaux requis");
    return atomic(async (t) => {
      const org = await t.organization.findUniqueOrThrow({
        where: { id: u.orgId },
      });
      await t.organization.update({
        where: { id: org.id },
        data: {
          settings: {
            ...(org.settings as Record<string, string>),
            precision: v.precision,
            competencies: values,
          },
        },
      });
      return audit(t, u, "règles.évaluation", org.id);
    });
  }
  @Post("settings/levels") async level(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const u = await actor(req);
    allow(u, "admin", "director");
    const v = z
      .object({
        id: str.optional(),
        name: str,
        cycle: z.enum(["Crèche", "Maternelle", "Primaire", "Collège"]),
        fee: z.coerce.number().int().min(0).max(1e9),
      })
      .parse(body);
    const { id, ...data } = v;
    return id
      ? db.gradeLevel.update({ where: { id }, data })
      : db.gradeLevel.create({ data });
  }
  @Post("files")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 2097152, files: 1, fields: 3 },
    }),
  )
  async upload(
    @Req() req: Request,
    @Body() body: unknown,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    const u = await actor(req);
    const v = z
      .object({
        kind: z.enum(["logo", "course", "photo", "expense"]),
        ownerId: str,
        title: str,
      })
      .parse(body);
    if (v.kind === "logo") {
      allow(u, "admin", "director");
      if (v.ownerId !== u.orgId) throw new ForbiddenException();
    }
    if (v.kind === "course") {
      allow(u, "teacher", "admin", "director");
      await assigned(u, v.ownerId);
    }
    if (v.kind === "photo") {
      allow(u, ...management);
      await enrollAccess(u, v.ownerId);
    }
    if (v.kind === "expense") {
      allow(u, "admin", "director", "accountant");
      await expenseAccess(u, v.ownerId);
    }
    const b = file?.buffer;
    if (!b || !b.length) throw new BadRequestException("Fichier requis");
    const mime = b
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      ? "image/png"
      : b[0] === 255 && b[1] === 216 && b[2] === 255
        ? "image/jpeg"
        : b.subarray(0, 5).toString() === "%PDF-"
          ? "application/pdf"
          : "";
    if (
      !mime ||
      (["photo", "logo"].includes(v.kind) && !mime.startsWith("image/"))
    )
      throw new BadRequestException(
        "Utilisez un PDF, PNG ou JPEG compatible (2 Mo maximum)",
      );
    return atomic(async (t) => {
      if (v.kind === "logo")
        await t.organization.update({
          where: { id: u.orgId },
          data: { useOriginalLogo: false },
        });
      const f = await t.privateFile.create({
        data: { ...v, mime, bytes: new Uint8Array(b) },
        select: { id: true },
      });
      await audit(t, u, "fichier.dépôt", f.id);
      return f;
    });
  }
  @Get("files/:id") async download(
    @Req() req: Request,
    @Res() res: Response,
    @Param("id") id: string,
  ) {
    const u = await actor(req);
    const f = await db.privateFile.findUniqueOrThrow({
      where: { id },
      select: { kind: true, ownerId: true, mime: true },
    });
    if (!["logo", "expense", "course", "photo"].includes(f.kind))
      throw new ForbiddenException();
    if (f.kind === "logo" && f.ownerId !== u.orgId)
      throw new ForbiddenException();
    if (f.kind === "expense") {
      allow(u, "admin", "accountant", "director");
      await expenseAccess(u, f.ownerId);
    }
    if (f.kind === "course") {
      allow(u, "admin", "director", "teacher", "parent", "student");
      const a = await assigned(u, f.ownerId);
      if (
        ["student", "parent"].includes(u.role) &&
        !(await db.enrollment.count({
          where: {
            AND: [
              scope(u),
              {
                classId: a.classId,
                active: true,
                student: { archived: false },
              },
            ],
          },
        }))
      )
        throw new ForbiddenException();
    }
    if (f.kind === "photo") {
      allow(u, ...management, "parent", "student");
      await enrollAccess(u, f.ownerId);
    }
    const file = await db.privateFile.findUniqueOrThrow({
      where: { id },
      select: { bytes: true },
    });
    res.set(
      "Content-Disposition",
      (f.kind === "logo" ? "inline" : "attachment") +
        '; filename="Aimée-' +
        id +
        "." +
        (f.mime === "application/pdf"
          ? "pdf"
          : f.mime === "image/png"
            ? "png"
            : "jpg") +
        '"',
    );
    res.type(f.mime).send(Buffer.from(file.bytes));
  }
  @Get("enrollments") async enrollments(@Req() req: Request) {
    const u = await actor(req);
    allow(u, ...management, "teacher", "supervisor", "student", "parent");
    return db.enrollment.findMany({
      where: scope(u),
      select: {
        id: true,
        classId: true,
        yearId: true,
        studentId: true,
        active: true,
      },
    });
  }
  @Get(":resource") async resource(
    @Req() req: Request,
    @Param("resource") r: string,
    @Query("year") year?: string,
    @Query("period") period?: string,
  ) {
    const u = await actor(req);
    const allowed: Record<string, string[]> = {
      classes: [...management, "teacher", "student", "parent", "supervisor"],
      attendance: [
        "admin",
        "director",
        "teacher",
        "parent",
        "student",
        "supervisor",
      ],
      assessments: ["admin", "director", "teacher", "parent", "student"],
      grades: ["admin", "director", "teacher", "parent", "student"],
      invoices: [...finance, "parent"],
      payments: [...finance, "parent"],
      reports: ["admin", "director", "parent", "student"],
      announcements: [
        "admin",
        "director",
        "secretary",
        "supervisor",
        "teacher",
        "student",
        "parent",
        "accountant",
      ],
      settings: ["admin"],
    };
    if (!Object.hasOwn(allowed, r)) throw new NotFoundException();
    allow(u, ...allowed[r]);
    const d = await schoolData(u, year, period);
    switch (r) {
      case "classes":
        return d.classes;
      case "attendance":
        return d.attendance;
      case "assessments":
        return d.assessments;
      case "grades":
        return d.assessments.flatMap((a) => a.grades);
      case "invoices":
        return d.invoices;
      case "payments":
        return d.invoices.flatMap((i) => i.payments);
      case "reports":
        return d.reports;
      case "announcements":
        return d.news;
      case "settings":
        return d.org;
    }
  }
}
