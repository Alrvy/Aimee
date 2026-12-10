import { translate } from "./language";
import "reflect-metadata";
import "dotenv/config";
import { NestFactory } from "@nestjs/core";
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Module,
} from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import helmet from "helmet";
import { AuthController } from "./auth";
import { SchoolController } from "./school";
import { ActionsController } from "./actions";
import { PrintController } from "./print";
import { ExtraController } from "./extra";
import { Prisma } from "@prisma/client";
import { HistoricalController } from "./historical";
import { FilesController } from "./files";
@Catch()
class Errors implements ExceptionFilter {
  catch(e: unknown, h: ArgumentsHost) {
    const res = h.switchToHttp().getResponse<Response>();
    const status =
      e instanceof ZodError
        ? 400
        : e instanceof HttpException
          ? e.getStatus()
          : e instanceof Prisma.PrismaClientKnownRequestError
            ? e.code === "P2025"
              ? 404
              : e.code === "P2002"
                ? 409
                : 400
            : 500;
    if (status === 500)
      console.error(e instanceof Error ? e.name : "Internal error");
    res.status(status).json({
      message: translate(
        h.switchToHttp().getRequest<Request>(),
        e instanceof ZodError
          ? "Champs invalides · " +
              e.issues.map((i) => i.path.join(".")).join(", ")
          : e instanceof HttpException
            ? e.message
            : status === 404
              ? "Ressource introuvable"
              : status === 409
                ? "Doublon"
                : status === 400
                  ? "Référence invalide"
                  : "Erreur interne",
      ),
      status,
    });
  }
}
@Module({
  controllers: [
    AuthController,
    SchoolController,
    ActionsController,
    FilesController,
    PrintController,
    ExtraController,
    HistoricalController,
  ],
})
class App {}
async function main() {
  const app = await NestFactory.create(App);
  app.use(helmet());
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.set("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers["x-aimee-request"] !== "1"
    ) {
      res.status(403).json({ message: "En-tête de sécurité requis" });
      return;
    }
    next();
  });
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new Errors());
  if (process.env.NODE_ENV !== "production")
    SwaggerModule.setup(
      "api/docs",
      app,
      SwaggerModule.createDocument(
        app,
        new DocumentBuilder()
          .setTitle("Aimée School Management")
          .setVersion("1")
          .addCookieAuth("aimee_session")
          .build(),
      ),
    );
  await app.listen(
    Number(process.env.PORT || 3001),
    process.env.API_BIND_HOST || "0.0.0.0",
  );
}
main();
