import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  BadRequestException,
  HttpException,
  UnauthorizedException,
} from "@nestjs/common";
import { Request, Response } from "express";
import { randomBytes } from "node:crypto";
import { compare, hash } from "bcryptjs";
import { z } from "zod";
import { db } from "../../../packages/config/db";
import { actor, authenticatedSession, digest, token, safeUser } from "./access";
const PASSWORD_REMINDER_LIMIT = 3;
const attempts = new Map<string, { n: number; until: number }>();
const demo = () =>
  process.env.DEMO_MODE === "true" && process.env.NODE_ENV !== "production";
@Controller("auth")
export class AuthController {
  @Get("ready") async ready() {
    if (!(await db.organization.findFirst({ select: { id: true } })))
      throw new HttpException("Établissement indisponible", 503);
    return { ready: true };
  }
  @Get("mode") mode() {
    return { demo: demo() };
  }
  @Get("me") async me(@Req() req: Request) {
    const { user, showPasswordReminder } = await authenticatedSession(req);
    return { ...safeUser(user), showPasswordReminder };
  }
  @Post("login") async login(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const data = z
      .object({
        email: z.email(),
        password: z.string().max(128).optional(),
        demo: z.boolean().optional(),
      })
      .parse(body);
    const key = req.ip || "local";
    const now = Date.now();
    for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
    const rate = attempts.get(key) || { n: 0, until: now + 600000 };
    if (rate.n >= 15) throw new HttpException("Réessayez plus tard", 429);
    const u = await db.user.findUnique({
      where: { email: data.email.toLowerCase() },
    });
    if (
      !u?.active ||
      (u.demo && process.env.NODE_ENV === "production") ||
      !(data.demo
        ? demo() && u.demo
        : await compare(data.password || "", u.hash))
    ) {
      rate.n++;
      attempts.set(key, rate);
      throw new UnauthorizedException("Identifiants invalides");
    }
    const value = randomBytes(32).toString("hex");
    const session = await db.$transaction(async (t) => {
      const reminder = u.mustChange
        ? await t.user.updateMany({
            where: {
              id: u.id,
              mustChange: true,
              passwordReminderCount: { lt: PASSWORD_REMINDER_LIMIT },
            },
            data: { passwordReminderCount: { increment: 1 } },
          })
        : null;
      return t.session.create({
        data: {
          userId: u.id,
          token: digest(value),
          expires: new Date(now + 8 * 3600000),
          showPasswordReminder: reminder?.count === 1,
        },
        select: { showPasswordReminder: true },
      });
    });
    res.cookie("aimee_session", value, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 8 * 3600000,
    });
    return {
      ...safeUser(u),
      showPasswordReminder: session.showPasswordReminder,
    };
  }
  @Post("logout") async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await db.session.deleteMany({ where: { token: digest(token(req)) } });
    res.clearCookie("aimee_session", { path: "/" });
    return { ok: true };
  }
  @Post("password") async password(@Req() req: Request, @Body() body: unknown) {
    const u = await actor(req);
    const v = z
      .object({ password: z.string().min(12).max(72), oldPassword: z.string() })
      .parse(body);
    if (!(await compare(v.oldPassword, u.hash)))
      throw new BadRequestException("Mot de passe incorrect");
    await db.$transaction([
      db.user.update({
        where: { id: u.id },
        data: { hash: await hash(v.password, 12), mustChange: false },
      }),
      db.session.deleteMany({ where: { userId: u.id } }),
    ]);
    return { ok: true };
  }
}
