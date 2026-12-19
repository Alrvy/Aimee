import test from "node:test";
import { db } from "../packages/config/db";
import assert from "node:assert/strict";
import { hash } from "bcryptjs";
import { fcfaWords } from "../apps/api/src/money-words";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { average, balance } from "../packages/utils/school";
import type { Workspace } from "../packages/types/view";
const base = process.env.TEST_API!;
async function call(cookie: string, path: string, body?: unknown) {
  return fetch(base + "/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "content-type": "application/json",
      "x-aimee-request": "1",
      cookie,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function login(role: string) {
  const r = await call("", "auth/login", {
    email: role + "@demo.aimee.test",
    demo: true,
  });
  assert.equal(r.status, 201);
  return r.headers.get("set-cookie")!.split(";")[0];
}
async function success(cookie: string, path: string, body?: unknown) {
  const r = await call(cookie, path, body);
  const data = await r.json();
  assert.ok(r.ok, path + " " + JSON.stringify(data).slice(0, 150));
  return data;
}
test("normalisation des barèmes et pondération, absence et dispense exclues", () => {
  assert.equal(
    average([
      { score: 5, scale: 10, weight: 2, state: "scored" },
      { score: 20, scale: 20, weight: 1, state: "scored" },
      { score: null, scale: 20, weight: 5, state: "absent" },
    ]),
    13.33,
  );
  assert.equal(
    average([{ score: null, scale: 10, weight: 1, state: "exempt" }]),
    null,
  );
  assert.equal(
    balance({ amount: 25000, discount: 0, payments: [{ amount: 10000 }] }),
    15000,
  );
});
test("recette sur PostgreSQL", async (t) => {
  t.after(() => db.$disconnect());
  const [admin, sec, tea, other, stu, parent, parent2, dir, cash] =
    await Promise.all(
      [
        "admin",
        "secretary",
        "teacher",
        "teacher2",
        "student",
        "parent",
        "parent2",
        "director",
        "accountant",
      ].map(login),
    );
  const view = async (c: string): Promise<Workspace> => success(c, "workspace");
  const d = await view(admin),
    family = await view(parent),
    child = (await view(stu)).enrollments[0];
  const c = d.classes.find((x) => x.id === child.classId)!;
  const a = d.assignments.find((x) => x.classId === c.id)!;
  const guardian = d.users.find((u) => u.email.startsWith("parent@"))!,
    invoice = d.invoices.find((x) => x.enrollmentId === child.id)!;
  const created = await success(sec, "enrollments", {
    firstName: "Fictive",
    lastName: "Recette",
    birthDate: "2021-02-01",
    classId: c.id,
    parentId: guardian.id,
  });
  await t.test(
    "inscription, liste de classe, créance unique et contrôle du parent",
    async () => {
      assert.ok((await view(tea)).enrollments.some((e) => e.id === created.id));
      assert.ok(
        (await view(parent)).enrollments.some((e) => e.id === created.id),
      );
      assert.ok(
        !(await view(parent2)).enrollments.some((e) => e.id === created.id),
      );
      assert.equal(
        (await call(parent2, "documents/certificate/" + created.id)).status,
        403,
      );
      assert.equal(
        (
          await call(sec, "enrollments", {
            studentId: created.studentId,
            classId: c.id,
          })
        ).status,
        400,
      );
      assert.equal(
        (await view(admin)).invoices.filter(
          (i) => i.enrollmentId === created.id,
        ).length,
        1,
      );
    },
  );
  await t.test(
    "import sans date de naissance, correction et suppression du pointage de test",
    async () => {
      const intake = { classId: c.id, csv: "Prénom provisoire;Recette;" };
      const preview = await success(sec, "enrollments/import", intake);
      assert.deepEqual(preview, { valid: 1, errors: [], committed: false });
      await success(sec, "enrollments/import", { ...intake, commit: true });
      const list = await success(sec, "students?q=Prénom+provisoire");
      const e = list.items[0];
      assert.equal(e.student.birthDate, null);
      const duplicate = await success(sec, "enrollments/import", {
        ...intake,
        csv: "Prénom provisoire;Recette;2021-04-15",
      });
      assert.equal(duplicate.valid, 0);
      const edit = "students/" + e.student.id + "/edit";
      const remove = "students/" + e.student.id + "/delete";
      const change = {
        firstName: "Dossier provisoire",
        lastName: "Recette",
        birthDate: "2021-04-15",
      };
      assert.equal((await call(tea, edit, change)).status, 403);
      await success(sec, edit, change);
      const revised = await db.student.findUniqueOrThrow({
        where: { id: e.student.id },
      });
      assert.equal(revised.firstName, change.firstName);
      assert.equal(
        revised.birthDate?.toISOString().slice(0, 10),
        change.birthDate,
      );
      await success(admin, "attendance", {
        enrollmentId: e.id,
        date: "2026-12-14",
        slot: "Matin",
        status: "present",
      });
      assert.equal((await call(tea, remove, {})).status, 403);
      assert.equal(
        (await call(admin, "students/" + created.studentId + "/delete", {}))
          .status,
        400,
      );
      await success(admin, remove, {});
      assert.equal(await db.student.count({ where: { id: e.student.id } }), 0);
      assert.equal(
        await db.attendance.count({ where: { enrollmentId: e.id } }),
        0,
      );
      assert.equal(
        await db.invoice.count({ where: { enrollmentId: e.id } }),
        0,
      );
    },
  );
  await t.test(
    "correction de deux homonymes déjà inscrits dans des classes différentes",
    async () => {
      const names = { firstName: "Fictive", lastName: "Recette" };
      const otherClass = d.classes.find((classroom) => classroom.id !== c.id)!;
      const homonym = await db.student.create({
        data: {
          ...names,
          matricule: "RECETTE-" + randomUUID(),
          enrollments: {
            create: { classId: otherClass.id, yearId: d.year.id },
          },
        },
      });
      try {
        const edit = "students/" + homonym.id + "/edit";
        await success(sec, edit, { ...names, sex: "F" });
        await success(sec, edit, { ...names, birthDate: "2021-02-02" });
        assert.equal(
          (await call(sec, edit, { ...names, birthDate: "2021-02-01" })).status,
          400,
        );
        await success(sec, edit, { ...names, birthDate: null });
      } finally {
        await db.enrollment.deleteMany({ where: { studentId: homonym.id } });
        await db.student.delete({ where: { id: homonym.id } });
      }
    },
  );
  await t.test(
    "recherche des élèves par prénom, nom complet ou matricule",
    async () => {
      const student = (await view(sec)).enrollments.find(
        (item) => item.id === created.id,
      );
      assert.ok(student);
      for (const query of [
        "Fictive",
        "Recette",
        "  fictive   RECETTE ",
        "Recette Fictive",
        student.student.matricule,
      ]) {
        const path =
          "students?" +
          new URLSearchParams({ q: query, class: c.id, status: "active" });
        const result = await success(sec, path);
        assert.ok(
          result.items.some((item: { id: string }) => item.id === created.id),
          query,
        );
      }
      const unmatched =
        "students?" + new URLSearchParams({ q: "Fictive zzzzz", class: c.id });
      assert.equal((await success(sec, unmatched)).total, 0);
      const privateSearch =
        "students?" + new URLSearchParams({ q: "Recette Fictive" });
      assert.equal((await success(parent2, privateSearch)).total, 0);
    },
  );
  await t.test("droits de la direction et dossier PDF", async () => {
    for (const directionScope of ["maternelle", "primaire-college"]) {
      const email = directionScope + "@recette.example";
      const password = randomUUID();
      await db.user.create({
        data: {
          orgId: d.org.id,
          email,
          hash: await hash(password, 4),
          name: "Direction fictive",
          role: "director",
          directionScope,
          mustChange: false,
        },
      });
      const session = await call("", "auth/login", { email, password });
      assert.equal(session.status, 201);
      const cookie = session.headers.get("set-cookie")!.split(";")[0];
      const portal = await view(cookie);
      assert.ok(portal.classes.some((item) => item.level.cycle === "Primaire"));
      assert.ok(
        portal.classes.some((item) => item.level.cycle === "Maternelle"),
      );
      assert.equal(portal.users.length, 0);
      assert.equal(portal.audit.length, 0);
      assert.equal((await call(cookie, "audit")).status, 403);
      assert.equal((await call(cookie, "users", {})).status, 403);
      assert.equal(
        (await call(cookie, "users/" + portal.user.id + "/toggle", {})).status,
        403,
      );
      await success(cookie, "settings/school-card", { mode: "individual" });
      await success(cookie, "settings/school-card", { mode: "disabled" });
      const payment = await success(cookie, "payments", {
        invoiceId: portal.invoices.find((invoice) => invoice.balance > 0)!.id,
        amount: 1,
        method: "Wave",
        requestKey: randomUUID(),
      });
      await success(cookie, "payments/" + payment.id + "/reverse", {});
      assert.equal(
        (await call(cookie, "documents/dossier/" + created.id)).status,
        200,
      );
    }
    await success(sec, "enrollments/" + created.id + "/guardians", {
      relationship: "Responsable",
      firstName: "Prénom fictif",
      lastName: "Nom fictif",
    });
    const care = {
      enrollmentId: child.id,
      date: "2026-11-05",
      meal: "Repas de recette",
    };
    assert.equal((await call(other, "attendance/care", care)).status, 404);
    const careNote = await success(tea, "attendance/care", care);
    assert.equal(
      (
        await success(tea, "attendance/care", {
          ...care,
          rest: "Repos de recette",
        })
      ).id,
      careNote.id,
    );
    assert.equal(
      (await view(parent)).dailyCare.find((entry) => entry.id === careNote.id)
        ?.meal,
      care.meal,
    );
    assert.ok(
      !(await view(parent2)).dailyCare.some(
        (entry) => entry.id === careNote.id,
      ),
    );
    const cardPath = "documents/card/" + created.id;
    assert.equal((await call(admin, cardPath)).status, 404);
    await success(admin, "settings/school-card", { mode: "individual" });
    const card = await call(admin, cardPath);
    assert.equal(card.status, 200);
    assert.equal(
      Buffer.from(await card.arrayBuffer())
        .subarray(0, 4)
        .toString(),
      "%PDF",
    );
    await success(admin, "settings/school-card", { mode: "disabled" });
    const doc = await call(sec, "documents/dossier/" + created.id);
    assert.equal(doc.status, 200);
    assert.equal(
      Buffer.from(await doc.arrayBuffer())
        .subarray(0, 4)
        .toString(),
      "%PDF",
    );
    assert.equal(
      fcfaWords(81_201),
      "quatre-vingt-un mille deux cent un francs CFA",
    );
  });

  await t.test(
    "tarif validé, affectation du paiement et dépenses distinctes des versements",
    async () => {
      const email = "agent-recette@example.test";
      const password = randomUUID();
      await db.user.create({
        data: {
          orgId: d.org.id,
          email,
          hash: await hash(password, 4),
          name: "Agent fictif",
          role: "admin",
          mustChange: false,
        },
      });
      const session = await call("", "auth/login", { email, password });
      assert.equal(session.status, 201);
      const cookie = session.headers.get("set-cookie")!.split(";")[0];
      const tariff = {
        yearId: d.year.id,
        levelId: c.levelId,
        title: "Frais fictifs",
        category: "scolarite",
        amount: 1600,
        due: "2027-01-15",
      };
      await success(cookie, "finance/schedules", tariff);
      const without = await success(cookie, "enrollments", {
        firstName: "Dossier sans tarif",
        lastName: "Fictif",
        birthDate: "2021-01-01",
        classId: c.id,
      });
      assert.equal(
        await db.invoice.count({ where: { enrollmentId: without.id } }),
        0,
      );
      await success(cookie, "enrollments/import", {
        classId: c.id,
        csv: "Reprise;Recherche;2021-01-02",
        commit: true,
      });
      const pending = await db.enrollment.findFirstOrThrow({
        where: {
          classId: c.id,
          student: { firstName: "Reprise", lastName: "Recherche" },
        },
      });
      assert.ok((await view(cash)).paymentStudents.some((e) => e.id === pending.id));
      assert.equal((await view(parent)).paymentStudents.length, 0);
      const pendingPayment = {
        enrollmentId: pending.id,
        amount: 400,
        method: "Espèces",
        requestKey: randomUUID(),
      };
      assert.equal((await call(cash, "payments", pendingPayment)).status, 400);
      assert.equal(await db.invoice.count({ where: { enrollmentId: pending.id } }), 0);
      await success(cookie, "finance/schedules", {
        ...tariff,
        validated: "true",
      });
      const withFee = await success(cookie, "enrollments", {
        firstName: "Dossier avec tarif",
        lastName: "Fictif",
        birthDate: "2021-01-01",
        classId: c.id,
      });
      const bill = await db.invoice.findUniqueOrThrow({
        where: { enrollmentId: withFee.id },
      });
      assert.equal(bill.amount, 1600);
      const payment = await success(cookie, "payments", {
        invoiceId: bill.id,
        requestKey: randomUUID(),
        method: "Espèces",
        amount: 600,
        payer: "Payeur fictif",
      });
      assert.equal(
        (
          await db.paymentAllocation.findFirstOrThrow({
            where: { paymentId: payment.id },
          })
        ).amount,
        600,
      );
      assert.equal(
        (await view(cookie)).invoices.find((x) => x.id === bill.id)?.balance,
        1000,
      );
      const credit = await success(cookie, "payments", {
        invoiceId: bill.id,
        requestKey: randomUUID(),
        method: "Espèces",
        amount: 1100,
        advance: "true",
      });
      assert.equal(
        (
          await db.paymentAllocation.findFirstOrThrow({
            where: { paymentId: credit.id },
          })
        ).amount,
        1000,
      );
      assert.equal(
        (await view(cookie)).invoices.find((x) => x.id === bill.id)?.balance,
        -100,
      );
      await success(cookie, "payments/" + credit.id + "/reverse", {});
      assert.equal(
        (await view(cookie)).invoices.find((x) => x.id === bill.id)?.balance,
        1000,
      );
      const expense = await success(cookie, "expenses", {
        yearId: d.year.id,
        title: "Fourniture fictive",
        category: "École",
        quantity: 3,
        unitPrice: 700,
        eventDate: "2027-01-15",
      });
      assert.equal(expense.amount, 2100);
      const transfer = await success(cookie, "finance/transfers", {
        yearId: d.year.id,
        date: "2027-01-15",
        reason: "Test",
        person: "Agent fictif",
        destination: "Destination de test",
        amount: 2000,
      });
      const portal = await view(cookie);
      assert.ok(portal.transfers.some((x) => x.id === transfer.id));
      assert.ok(!portal.expenses.some((x) => x.id === transfer.id));
      const serviceTariff = await success(cookie, "finance/schedules", {
        ...tariff,
        title: "Cantine de recette",
        category: "cantine",
        validated: "true",
        amount: 500,
      });
      const assignment = {
        enrollmentId: without.id,
        scheduleId: serviceTariff.id,
      };
      const service = await success(cookie, "finance/services", assignment);
      assert.equal(
        (await success(cookie, "finance/services", assignment)).id,
        service.id,
      );
      assert.equal(
        (
          await db.invoice.findUniqueOrThrow({
            where: { enrollmentId: without.id },
          })
        ).amount,
        500,
      );
      const mealPayment = {
        invoiceId: (await db.invoice.findUniqueOrThrow({ where: { enrollmentId: without.id } })).id,
        mealLineId: service.invoiceLineId,
        amount: 200,
        method: "Wave",
        requestKey: randomUUID(),
      };
      const paidMeals = await success(cookie, "payments", mealPayment);
      assert.equal((await success(cookie, "payments", mealPayment)).id, paidMeals.id);
      assert.equal((await db.paymentAllocation.findFirstOrThrow({ where: { paymentId: paidMeals.id } })).invoiceLineId, service.invoiceLineId);
      assert.equal((await call(cookie, "payments", { ...mealPayment, amount: 301, requestKey: randomUUID() })).status, 400);
      await success(cookie, "payments/" + paidMeals.id + "/reverse", {});
      assert.equal((await call(cookie, "documents/export/meals?format=xlsx")).status, 200);
      await success(cookie, "finance/services/" + service.id + "/fulfil", {});
      assert.ok(
        (await view(cookie)).services.find((s) => s.id === service.id)
          ?.fulfilledAt,
      );
      assert.equal(
        (await call(cookie, "documents/export/services?format=xlsx")).status,
        200,
      );

      const payload = JSON.stringify({
        yearId: d.year.id,
        source: "source-test",
        workbookHash: "a".repeat(64),
        rows: [
          {
            kind: "payment",
            category: "cantine",
            sheet: "Cantine",
            coordinate: "E3",
            amount: 200,
            enrollmentId: without.id,
            period: "octobre",
          },
        ],
      });
      const historical = "finance/historical";
      assert.equal(
        (await call(sec, historical, { payload, action: "preview" })).status,
        403,
      );
      const preview = await success(cookie, historical, {
        payload,
        action: "preview",
      });
      assert.equal(preview.totals.payment, 200);
      assert.equal(
        (await call(cookie, historical, { payload, action: "apply" })).status,
        400,
      );
      const command = {
        payload,
        action: "apply",
        confirmation: preview.fingerprint,
      };
      const imported = await success(cookie, historical, command);
      assert.equal(
        (await success(cookie, historical, command)).id,
        imported.id,
      );
      const records = await db.historicalFinanceEntry.findMany({
        where: { batchId: imported.id },
      });
      assert.equal(records.length, 1);
      assert.equal(records[0].date, null);
      const importedPayments = (await view(cash)).historicalPayments;
      assert.equal(importedPayments.length, 1);
      assert.equal(importedPayments[0].amount, 200);
      assert.equal(importedPayments[0].period, "octobre");
      assert.ok(importedPayments[0].enrollment?.student.matricule);
      assert.equal((await view(sec)).historicalPayments.length, 0);
      assert.equal((await view(parent)).historicalPayments.length, 0);
      const pendingBatch = await db.historicalFinanceBatch.create({
        data: {
          yearId: d.year.id,
          source: "lot-a-rapprocher-test",
          fingerprint: "b".repeat(64),
          workbookHash: "b".repeat(64),
          approvedBy: d.user.id,
          rows: {
            create: {
              sheet: "Cantine",
              coordinate: "E14",
              category: "a_rapprocher",
              amount: 15000,
              description: "Identité à rapprocher",
            },
          },
        },
      });
      const historyWithPending = await view(cash);
      assert.equal(historyWithPending.historicalPayments.length, 1);
      assert.equal(historyWithPending.pendingHistoricalPayments.length, 1);
      assert.equal(
        historyWithPending.pendingHistoricalPayments[0].amount,
        15000,
      );
      assert.equal(
        historyWithPending.pendingHistoricalPayments[0].coordinate,
        "E14",
      );
      assert.equal(
        historyWithPending.pendingHistoricalPayments[0].enrollment,
        null,
      );
      assert.equal((await view(sec)).pendingHistoricalPayments.length, 0);
      await success(
        cookie,
        historical + "/" + pendingBatch.id + "/reverse",
        {},
      );
      assert.equal((await view(cash)).pendingHistoricalPayments.length, 0);
      assert.equal(
        (
          await db.invoice.findUniqueOrThrow({
            where: { enrollmentId: without.id },
          })
        ).amount,
        500,
      );
      await success(cookie, historical + "/" + imported.id + "/reverse", {});
      assert.ok(
        (await view(cookie)).historicalBatches.find((b) => b.id === imported.id)
          ?.reversedAt,
      );
      assert.equal((await view(cash)).historicalPayments.length, 0);

      // Imported dossier: historical receipts reduce the balance without
      // producing duplicate live payments. Rejected payments are atomic.
      const resumed = await db.historicalFinanceBatch.create({
        data: {
          yearId: d.year.id,
          source: "reprise-recette-" + randomUUID(),
          fingerprint: randomUUID(),
          workbookHash: randomUUID().replace(/-/g, "").repeat(2),
          approvedBy: d.user.id,
          rows: {
            create: {
              sheet: "Scolarité",
              coordinate: "E2",
              category: "scolarite",
              amount: 600,
              enrollmentId: pending.id,
              period: "octobre",
            },
          },
        },
      });
      assert.equal((await call(cash, "payments", {
        ...pendingPayment, amount: 1100,
      })).status, 400);
      assert.equal(await db.invoice.count({ where: { enrollmentId: pending.id } }), 0);
      const received = await success(cash, "payments", pendingPayment);
      assert.equal((await success(cash, "payments", pendingPayment)).id, received.id);
      const resumedInvoice = await db.invoice.findUniqueOrThrow({
        where: { enrollmentId: pending.id },
      });
      assert.equal(resumedInvoice.amount, 1600);
      assert.equal(await db.payment.count({ where: { invoiceId: resumedInvoice.id } }), 1);
      assert.equal((await view(cash)).invoices.find((i) => i.id === resumedInvoice.id)?.balance, 600);
      assert.equal((await db.paymentAllocation.findFirstOrThrow({
        where: { paymentId: received.id },
      })).amount, 400);
      await success(cash, "payments/" + received.id + "/reverse", {});
      assert.equal((await view(cash)).invoices.find((i) => i.id === resumedInvoice.id)?.balance, 1000);
      await success(cookie, historical + "/" + resumed.id + "/reverse", {});
      assert.equal((await view(cash)).invoices.find((i) => i.id === resumedInvoice.id)?.balance, 1600);
      await db.feeSchedule.delete({
        where: {
          levelId_yearId_title: {
            levelId: tariff.levelId,
            yearId: tariff.yearId,
            title: tariff.title,
          },
        },
      });
    },
  );
  await t.test(
    "les rubriques et données correspondent au rôle et à la famille",
    async () => {
      for (const cookie of [parent, parent2]) {
        const portal = await view(cookie);
        const children = new Set(portal.children.map((s) => s.id));
        const linked = new Set(portal.enrollments.map((e) => e.id));
        assert.ok(children.size && linked.size);
        assert.ok(portal.enrollments.every((e) => children.has(e.studentId)));
        assert.ok(portal.invoices.every((i) => linked.has(i.enrollmentId)));
        for (const rows of [
          portal.expenses,
          portal.salaries,
          portal.payrollStaff,
          portal.schedules,
          portal.staff,
          portal.audit,
          portal.users,
        ])
          assert.equal(rows.length, 0);
        assert.equal((await call(cookie, "print/finance")).status, 403);
        assert.equal(
          (await call(cookie, "documents/export/finance")).status,
          403,
        );
      }
      const otherChild = (await view(parent2)).children[0];
      const unrelated = await success(
        parent,
        "workspace?child=" + otherChild.id,
      );
      for (const rows of [
        unrelated.invoices,
        unrelated.enrollments,
        unrelated.reports,
        unrelated.assessments,
        unrelated.classes,
      ])
        assert.equal(rows.length, 0);
      for (const cookie of [stu, tea, sec, await login("supervisor")]) {
        const portal = await view(cookie);
        assert.equal(portal.invoices.length, 0);
        assert.equal(portal.expenses.length, 0);
        assert.equal((await call(cookie, "invoices")).status, 403);
      }
      const accounting = await view(cash);
      assert.ok(accounting.invoices.length);
      for (const rows of [
        accounting.lessons,
        accounting.assignments,
        accounting.homework,
        accounting.reports,
        accounting.attendance,
        accounting.assessments,
      ])
        assert.equal(rows.length, 0);
      assert.equal((await call(cash, "students")).status, 403);
    },
  );
  await t.test(
    "les contrats, horaires provisoires et rapports respectent les droits du personnel",
    async () => {
      const supervisor = await login("supervisor");
      await success(dir, "staff/profiles", {
        userId: a.teacherId,
        contract: "Contrat fictif confidentiel",
        availability: "Mercredi",
      });
      const timetable = await db.timetable.create({
        data: {
          assignmentId: a.id,
          day: 7,
          room: "Salle de recette",
          start: 120,
          end: 180,
          published: false,
        },
      });
      for (const cookie of [admin, dir]) {
        const portal = await view(cookie);
        assert.ok(
          portal.profiles.some(
            (p) => p.contract === "Contrat fictif confidentiel",
          ),
        );
        assert.ok(portal.lessons.some((lesson) => lesson.id === timetable.id));
      }
      const secretaryProfile = (await view(sec)).profiles.find(
        (p) => p.userId === a.teacherId,
      )!;
      assert.equal(secretaryProfile.availability, "Mercredi");
      assert.equal("contract" in secretaryProfile, false);
      for (const cookie of [sec, supervisor, cash, tea, stu, parent]) {
        const portal = await view(cookie);
        if (cookie !== sec) assert.equal(portal.profiles.length, 0);
        assert.ok(!portal.lessons.some((lesson) => lesson.id === timetable.id));
      }
      const exportRule = { role: "secretary", capability: "export" };
      await success(admin, "settings/permissions", {
        ...exportRule,
        access: "off",
      });
      try {
        for (const path of ["print/class", "documents/export/students"])
          assert.equal((await call(sec, path)).status, 403);
        assert.equal((await call(dir, "print/class")).status, 200);
        assert.equal(
          (await call(sec, "documents/certificate/" + created.id)).status,
          200,
        );
      } finally {
        await success(admin, "settings/permissions", {
          ...exportRule,
          access: "on",
        });
      }
      assert.equal((await call(sec, "print/class")).status, 200);
    },
  );
  await t.test(
    "les annonces, dossiers, pièces de dépense et journaux restent rattachés à leur école",
    async () => {
      const org = await db.organization.create({
        data: {
          name: "École de recette",
          address: "Adresse fictive",
          phone: "000",
          settings: {},
        },
      });
      const year = await db.academicYear.create({
        data: { name: "Année extérieure", orgId: org.id },
      });
      const cls = await db.classroom.create({
        data: {
          name: "Classe extérieure",
          yearId: year.id,
          levelId: c.levelId,
        },
      });
      const enrol = await db.enrollment.create({
        data: {
          yearId: year.id,
          classroom: { connect: { id: cls.id } },
          student: {
            create: {
              firstName: "Élève",
              lastName: "Extérieur",
              matricule: randomUUID(),
              birthDate: new Date("2020-01-01"),
            },
          },
          invoice: { create: { amount: 10 } },
        },
        include: { invoice: true },
      });
      const user = await db.user.create({
        data: {
          orgId: org.id,
          name: "Compte extérieur",
          role: "secretary",
          email: randomUUID() + "@example.invalid",
          hash: "unused",
        },
      });
      const record = await db.auditLog.create({
        data: { actor: user.id, resource: cls.id, action: "recette" },
      });
      const note = await db.announcement.create({
        data: { orgId: org.id, title: "Avis privé", body: "Recette" },
      });
      await db.permissionOverride.create({
        data: {
          orgId: org.id,
          role: "secretary",
          capability: "export",
          denied: true,
        },
      });
      assert.equal((await call(sec, "print/class")).status, 200);
      const expense = await db.expense.create({
        data: {
          yearId: year.id,
          title: "Frais extérieurs",
          amount: 10,
          category: "Test",
        },
      });
      const file = await db.privateFile.create({
        data: {
          kind: "expense",
          ownerId: expense.id,
          mime: "application/pdf",
          bytes: Buffer.from("%PDF-"),
          title: "Pièce externe",
        },
      });
      for (const cookie of [admin, dir, sec]) {
        const portal = await view(cookie);
        assert.ok(!portal.records.some((r) => r.id === enrol.studentId));
        assert.ok(!portal.news.some((n) => n.id === note.id));
        assert.ok(!portal.audit.some((r) => r.id === record.id));
      }
      assert.ok(
        !(await success(admin, "audit")).some(
          (row: { id: string }) => row.id === record.id,
        ),
      );
      assert.equal((await call(cash, "files/" + file.id)).status, 404);
      assert.equal(
        (
          await call(cash, "payments", {
            invoiceId: enrol.invoice!.id,
            amount: 1,
            method: "Wave",
            requestKey: randomUUID(),
          })
        ).status,
        404,
      );
      assert.equal(
        (await call(admin, "users/" + user.id + "/toggle", {})).status,
        404,
      );
      assert.equal(
        (await call(sec, "announcements/" + note.id + "/read", {})).status,
        404,
      );
    },
  );
  const exam = await success(tea, "assessments", {
    title: "Calcul",
    assignmentId: a.id,
    periodId: d.year.periods[0].id,
    scale: 10,
    weight: 2,
  });
  const grade = {
    assessmentId: exam.id,
    enrollmentId: child.id,
    state: "scored",
    score: 8,
  };
  await t.test(
    "barème, affectation enseignant et confidentialité du brouillon",
    async () => {
      assert.equal((await call(other, "grades", grade)).status, 403);
      assert.equal(
        (await call(tea, "grades", { ...grade, score: 11 })).status,
        400,
      );
      await success(tea, "grades", grade);
      const batch = {
        assessmentId: exam.id,
        entries: [
          { enrollmentId: child.id, state: "scored", score: 9 },
          { enrollmentId: created.id, state: "scored", score: 11 },
        ],
      };
      assert.equal((await call(other, "grades/batch", batch)).status, 403);
      assert.equal((await call(tea, "grades/batch", batch)).status, 400);
      const stored = await db.grade.findMany({
        where: { assessmentId: exam.id },
      });
      assert.deepEqual(
        stored.map(({ enrollmentId, score }) => ({ enrollmentId, score })),
        [{ enrollmentId: child.id, score: 8 }],
      );
      assert.ok(!(await view(stu)).assessments.some((x) => x.id === exam.id));
    },
  );
  const transition = (cookie: string, status: string) =>
    success(cookie, "assessments/" + exam.id + "/status", { status });
  await t.test("publication, PDF et correction historisée", async () => {
    await transition(tea, "submitted");
    await transition(dir, "validated");
    await transition(dir, "published");
    const published = await view(stu);
    assert.equal(
      published.assessments.find((x) => x.id === exam.id)?.grades[0].score,
      8,
    );
    const report = published.reports[0];
    const pdf = await call(parent, "documents/report/" + report.id);
    assert.equal(pdf.status, 200);
    assert.equal(
      Buffer.from(await pdf.arrayBuffer())
        .subarray(0, 4)
        .toString(),
      "%PDF",
    );
    assert.equal(
      (await call(parent2, "documents/report/" + report.id)).status,
      404,
    );
    await transition(dir, "draft");
    await success(tea, "grades", { ...grade, score: 9 });
    await transition(tea, "submitted");
    await transition(dir, "validated");
    await transition(dir, "published");
    const reports = (await view(stu)).reports;
    assert.equal(reports[0].revision, 2);
    assert.deepEqual(
      reports.find((r) => r.id === report.id)?.snapshot,
      report.snapshot,
    );
  });
  await t.test(
    "paiement partiel concurrent, reçu, solde et contrepassation",
    async () => {
      const p = {
        invoiceId: invoice.id,
        amount: 10000,
        method: "Wave",
        requestKey: randomUUID(),
      };
      assert.equal((await call(sec, "payments", p)).status, 403);
      assert.equal((await call(tea, "documents/export/students")).status, 403);
      const [x, y] = await Promise.all([
        success(cash, "payments", p),
        success(cash, "payments", p),
      ]);
      assert.equal(x.id, y.id);
      assert.equal(
        (await view(parent)).invoices.find((i) => i.id === invoice.id)?.balance,
        15000,
      );
      assert.equal(
        (await call(parent, "documents/receipt/" + x.id)).status,
        200,
      );
      assert.equal(
        (await call(parent2, "documents/receipt/" + x.id)).status,
        404,
      );
      assert.equal(
        (
          await call(cash, "payments", {
            ...p,
            amount: 16000,
            requestKey: randomUUID(),
          })
        ).status,
        400,
      );
      await success(cash, "payments/" + x.id + "/reverse", {});
      assert.equal(
        (await view(parent)).invoices.find((i) => i.id === invoice.id)?.balance,
        25000,
      );
    },
  );
  await t.test("présence sans doublon, refus de conflit horaire", async () => {
    const att = {
      enrollmentId: child.id,
      date: "2026-11-20",
      slot: "Matin",
      status: "late",
    };
    await success(tea, "attendance", att);
    const marked = await success(tea, "attendance", {
      ...att,
      status: "absent",
    });
    assert.equal(
      (await view(parent)).attendance.filter(
        (e) =>
          e.enrollmentId === child.id &&
          e.date === att.date &&
          e.slot === "Matin",
      ).length,
      1,
    );
    const deletePath = "attendance/" + marked.id + "/delete";
    assert.equal((await call(parent, deletePath, {})).status, 403);
    assert.equal((await call(other, deletePath, {})).status, 403);
    await success(tea, deletePath, {});
    assert.equal(await db.attendance.count({ where: { id: marked.id } }), 0);
    assert.equal(await db.enrollment.count({ where: { id: child.id } }), 1);
    const lesson = d.lessons[0];
    assert.equal((await call(dir, "timetable", lesson)).status, 400);
    assert.equal(
      lesson.subject,
      d.assignments.find((assignment) => assignment.id === lesson.assignmentId)
        ?.subject,
    );
    const polyvalent = await success(dir, "assignments", {
      teacherId: a.teacherId,
      classId: c.id,
      subject: "Toutes les matières",
    });
    const slot = {
      assignmentId: polyvalent.id,
      room: "Salle de recette",
      day: 7,
      start: 720,
      end: 750,
    };
    const first = await success(dir, "timetable", {
      ...slot,
      subject: "Mathématiques",
    });
    const second = await success(dir, "timetable", {
      ...slot,
      start: 750,
      end: 780,
      subject: "Lecture en bambara",
    });
    assert.equal(
      (await call(dir, "timetable", { ...slot, subject: "Éveil" })).status,
      400,
    );
    const parentLessons = (await view(parent)).lessons;
    assert.equal(
      parentLessons.find((item) => item.id === first.id)?.subject,
      "Mathématiques",
    );
    assert.equal(
      parentLessons.find((item) => item.id === second.id)?.subject,
      "Lecture en bambara",
    );
  });
  await t.test(
    "import contrôlé, transfert sans double facturation",
    async () => {
      const body = { classId: c.id, csv: "Prénom;Nom;2020-01-01" };
      assert.equal((await success(sec, "enrollments/import", body)).valid, 1);
      await success(sec, "enrollments/import", { ...body, commit: true });
      assert.equal(
        (await success(sec, "enrollments/import", body)).errors.length,
        1,
      );
      const email = randomUUID() + "@example.invalid",
        password = randomUUID();
      await success(admin, "users", {
        name: "Élève transféré",
        email,
        password,
        role: "student",
        studentId: created.studentId,
      });
      const studentSession = await call("", "auth/login", { email, password });
      assert.ok(studentSession.ok);
      const studentCookie = studentSession.headers
        .get("set-cookie")!
        .split(";")[0];
      const material = await db.privateFile.create({
        data: {
          kind: "course",
          ownerId: a.id,
          title: "Support fictif",
          mime: "application/pdf",
          bytes: Buffer.from("%PDF-"),
        },
      });
      assert.equal(
        (await call(studentCookie, "files/" + material.id)).status,
        200,
      );
      const target = d.classes.find((x) => x.id !== c.id)!;
      await success(sec, "enrollments/" + created.id + "/transfer", {
        classId: target.id,
      });
      const moved = await view(studentCookie);
      assert.deepEqual(
        moved.classes.map((cls) => cls.id),
        [target.id],
      );
      assert.ok(moved.enrollments.some((e) => e.id === created.id));
      assert.ok(!moved.homework.some((h) => h.assignmentId === a.id));
      assert.ok(!moved.files.some((f) => f.id === material.id));
      assert.equal(
        (await call(studentCookie, "files/" + material.id)).status,
        403,
      );
      const v = await view(admin);
      assert.equal(
        v.enrollments.filter(
          (e) => e.studentId === created.studentId && e.active,
        ).length,
        1,
      );
      assert.equal(
        v.enrollments.filter((e) => e.studentId === created.studentId).length,
        2,
      );
    },
  );
  await t.test(
    "gestion des classes, des utilisateurs et restauration des paramètres",
    async () => {
      const cls = await success(dir, "classes", {
        name: "Atelier fictif",
        levelId: c.levelId,
        yearId: d.year.id,
        capacity: 10,
      });
      const edit = "classes/" + cls.id + "/edit",
        drop = "classes/" + cls.id + "/delete";
      const changes = {
        name: "Atelier corrigé",
        levelId: c.levelId,
        capacity: null,
      };
      assert.equal((await call(sec, edit, changes)).status, 403);
      await success(dir, edit, changes);
      const updated = (await view(dir)).classes.find(
        (row) => row.id === cls.id,
      )!;
      assert.equal(updated.name, changes.name);
      assert.equal(updated.capacity, null);
      assert.equal((await call(sec, drop, {})).status, 403);
      await success(dir, drop, {});
      assert.ok(!(await view(dir)).classes.some((row) => row.id === cls.id));
      assert.equal(
        (await call(dir, "classes/" + c.id + "/delete", {})).status,
        400,
      );
      assert.equal(
        (
          await call(dir, "classes/" + c.id + "/edit", {
            ...changes,
            capacity: 1,
          })
        ).status,
        400,
      );
      const email = randomUUID() + "@example.invalid",
        password = randomUUID();
      const createdUser = await success(admin, "users", {
        name: "Compte de démo",
        email,
        password,
        role: "secretary",
      });
      const route = "users/" + createdUser.id;
      const cookie = (await call("", "auth/login", { email, password })).headers
        .get("set-cookie")!
        .split(";")[0];
      assert.equal(
        (
          await call(admin, "users", {
            name: "Doublon",
            email: randomUUID() + "@example.invalid",
            password,
            role: "student",
            studentId: child.studentId,
          })
        ).status,
        400,
      );
      assert.ok((await view(stu)).enrollments.some((e) => e.id === child.id));
      const editedEmail = randomUUID() + "@example.invalid";
      await success(admin, route + "/edit", {
        name: "Secrétaire de recette",
        email: editedEmail,
      });
      assert.equal(
        (await success(cookie, "auth/me")).name,
        "Secrétaire de recette",
      );
      assert.equal((await call(dir, route + "/delete", {})).status, 403);
      assert.equal(
        (await call(admin, "users/" + d.user.id + "/delete", {})).status,
        400,
      );
      await success(admin, route + "/delete", {});
      assert.equal((await call(cookie, "auth/me")).status, 401);
      assert.equal((await call(admin, route + "/toggle", {})).status, 404);
      assert.ok(
        !(await view(admin)).users.some((row) => row.id === createdUser.id),
      );
      await success(admin, "users", {
        name: "Nouvel utilisateur",
        email: editedEmail,
        password,
        role: "secretary",
      });
      const defaults = {
        name: d.org.name,
        address: d.org.address,
        phone: d.org.phone,
      };
      await success(admin, "settings", {
        name: "Démonstration",
        address: "Adresse temporaire",
        phone: "000",
      });
      assert.equal(
        (await call(sec, "settings/restore-school", {})).status,
        403,
      );
      await success(admin, "settings/restore-school", {});
      const restored = (await view(admin)).org;
      for (const key of ["name", "address", "phone"] as const)
        assert.equal(restored[key], defaults[key]);
      assert.equal((await call(sec, "settings/restore-logo", {})).status, 403);
      await success(dir, "settings/restore-logo", {});
      assert.equal((await view(admin)).org.useOriginalLogo, true);
    },
  );
  await t.test("session révoquée, contrôle CSRF appliqué", async () => {
    const p = d.users.find((u) => u.email.startsWith("parent2@"))!;
    await success(admin, "users/" + p.id + "/toggle", {});
    assert.equal((await call(parent2, "auth/me")).status, 401);
    assert.equal(
      (
        await fetch(base + "/auth/logout", {
          method: "POST",
          headers: { cookie: sec },
        })
      ).status,
      403,
    );
  });
  await t.test(
    "barème 2026–2027 et solde annuel avec reprise Excel",
    async () => {
      const year = await db.academicYear.upsert({
        where: { name: "2026 – 2027" },
        create: { name: "2026 – 2027", orgId: d.org.id },
        update: {},
      });
      const level = d.levels.find((item) => item.name === "Petite section")!;
      const room = await db.classroom.create({
        data: {
          name: "Salle de recette du barème",
          levelId: level.id,
          yearId: year.id,
        },
      });
      const enrollment = await db.enrollment.create({
        data: {
          yearId: year.id,
          classroom: { connect: { id: room.id } },
          student: {
            create: {
              firstName: "Recette",
              lastName: "Barème",
              matricule: "RECETTE-BAREME",
            },
          },
        },
      });
      const migration = await readFile(
        "prisma/migrations/202612160001_aimee_school_fees/migration.sql",
        "utf8",
      );
      await db.$executeRawUnsafe(migration);
      await db.$executeRawUnsafe(migration);
      const batch = await db.historicalFinanceBatch.create({
        data: {
          yearId: year.id,
          source: "reprise-jardin-2026-2027-scolarite",
          fingerprint: randomUUID(),
          workbookHash: randomUUID(),
          approvedBy: d.user.id,
          rows: {
            create: [
              {
                enrollmentId: enrollment.id,
                sheet: "Jardin",
                coordinate: "D3",
                category: "inscription",
                amount: 20000,
              },
              {
                enrollmentId: enrollment.id,
                sheet: "Jardin",
                coordinate: "E3",
                category: "scolarite",
                amount: 30000,
              },
              {
                enrollmentId: enrollment.id,
                sheet: "Cantine",
                coordinate: "E3",
                category: "cantine",
                amount: 45000,
              },
            ],
          },
        },
      });
      const workspace = "workspace?year=" + year.id;
      const report = async (cookie: string): Promise<Workspace["tuition"]> =>
        (await success(cookie, workspace)).tuition;
      const studentBalance = async () =>
        (await report(cash))?.students.find(
          (student) => student.matricule === "RECETTE-BAREME",
        );
      const plans = (await report(cash))?.plans;
      assert.equal(plans?.length, 12);
      assert.ok(
        plans?.every((plan) => plan.meals.join() === "45000,45000,45000"),
      );
      assert.deepEqual(
        plans?.find((plan) => plan.levelId === level.id)?.tuition,
        [100000, 50000, 50000],
      );
      assert.equal((await studentBalance())?.importedPaid, 50000);
      assert.equal((await studentBalance())?.balance, 150000);
      assert.equal(await report(sec), null);
      const invoice = await db.invoice.create({
        data: {
          enrollmentId: enrollment.id,
          amount: 200000,
          lines: {
            create: {
              title: "Scolarité",
              category: "scolarite",
              amount: 200000,
              due: new Date("2026-10-01"),
            },
          },
        },
      });
      const payment = {
        invoiceId: invoice.id,
        amount: 10000,
        method: "Espèces",
      };
      const older = await success(cash, "payments", {
        ...payment,
        requestKey: randomUUID(),
      });
      await db.payment.update({
        where: { id: older.id },
        data: { createdAt: new Date(0) },
      });
      assert.equal((await studentBalance())?.needsReview, true);
      assert.equal((await studentBalance())?.balance, null);
      await success(cash, "payments/" + older.id + "/reverse", {});
      await success(cash, "payments", { ...payment, requestKey: randomUUID() });
      assert.equal((await studentBalance())?.balance, 140000);
      await success(cash, "finance/historical/" + batch.id + "/reverse", {});
      assert.equal((await studentBalance())?.balance, 190000);
    },
  );

  await t.test("horaires de classe Aimée 2026-2027 sans affectations inventées", async () => {
    const year = await db.academicYear.create({
      data: { name: "2026 / 2027", orgId: d.org.id },
    });
    const levels = await db.gradeLevel.findMany({
      where: { name: { in: ["1re année", "2e année"] } },
    });
    assert.equal(levels.length, 2);
    const first = await db.classroom.create({
      data: { name: "1re année", levelId: levels.find((l) => l.name === "1re année")!.id, yearId: year.id },
    });
    const second = await db.classroom.create({
      data: { name: "2e année", levelId: levels.find((l) => l.name === "2e année")!.id, yearId: year.id },
    });
    const otherClass = await db.classroom.create({
      data: { name: "Autre classe", levelId: first.levelId, yearId: year.id },
    });
    const sql = await readFile("prisma/migrations/202612170002_aimee_primary_timetable/migration.sql", "utf8");
    const insert = sql.slice(sql.indexOf("WITH source_slots"));
    await db.$executeRawUnsafe(insert);
    await db.$executeRawUnsafe(insert);
    assert.equal(await db.classScheduleSlot.count({ where: { classId: first.id } }), 57);
    assert.equal(await db.classScheduleSlot.count({ where: { classId: second.id } }), 55);
    assert.equal(await db.classScheduleSlot.count({ where: { classId: otherClass.id } }), 0);
    const portal: Workspace = await success(admin, "workspace?year=" + year.id);
    assert.ok(portal.lessons.some((l) => l.classId === first.id && l.subject === "EPS" && l.day === 2 && l.start === 480 && l.end === 540 && l.assignmentId === null));
    assert.ok(portal.lessons.some((l) => l.classId === second.id && l.subject === "Anglais" && l.day === 1 && l.start === 660 && l.end === 720));
    assert.ok(portal.lessons.some((l) => l.classId === second.id && l.subject === "Libre" && l.day === 3 && l.start === 900 && l.end === 990));
    assert.equal((await success(cash, "workspace?year=" + year.id)).lessons.length, 0);
    assert.equal((await call(admin, "print/timetable?year=" + year.id + "&class=" + first.id)).status, 200);
    const extraClasses = new Map<number, string>();
    for (const level of [3, 4, 5, 6]) {
      const grade = await db.gradeLevel.findUniqueOrThrow({ where: { name: level + "e année" } });
      const classroom = await db.classroom.create({
        data: { name: level + "e année", levelId: grade.id, yearId: year.id },
      });
      extraClasses.set(level, classroom.id);
    }
    const extraSql = await readFile("prisma/migrations/202612170003_aimee_primary_timetable_3_4_6/migration.sql", "utf8");
    await db.$executeRawUnsafe(extraSql.slice(extraSql.indexOf("WITH source_slots")));
    await db.$executeRawUnsafe(extraSql.slice(extraSql.indexOf("WITH source_slots")));
    assert.equal(await db.classScheduleSlot.count({ where: { classId: extraClasses.get(3)! } }), 50);
    assert.equal(await db.classScheduleSlot.count({ where: { classId: extraClasses.get(4)! } }), 55);
    assert.equal(await db.classScheduleSlot.count({ where: { classId: extraClasses.get(6)! } }), 59);
    assert.equal(await db.classScheduleSlot.count({ where: { classId: extraClasses.get(5)! } }), 0);
    const fifthClassId = extraClasses.get(5)!;
    const fifthSql = await readFile("prisma/migrations/202612170004_aimee_primary_timetable_5/migration.sql", "utf8");
    const fifthInsert = fifthSql.slice(fifthSql.indexOf("WITH source_slots"));
    await db.$executeRawUnsafe(fifthInsert);
    await db.$executeRawUnsafe(fifthInsert);
    const fifthSlots = await db.classScheduleSlot.findMany({ where: { classId: fifthClassId }, orderBy: [{ day: "asc" }, { start: "asc" }] });
    assert.equal(fifthSlots.length, 36);
    assert.equal(fifthSlots.filter((s) => s.kind === "course").length, 31);
    assert.equal(fifthSlots.filter((s) => s.kind === "break").length, 5);
    assert.ok(fifthSlots.some((s) => s.day === 4 && s.subject === "Dictée de contrôle" && s.start === 480 && s.end === 540));
    assert.ok(fifthSlots.some((s) => s.day === 1 && s.subject === "Devoir de numération" && s.start === 585 && s.end === 600));
    assert.ok(fifthSlots.some((s) => s.day === 2 && s.subject === "Informatique" && s.start === 870 && s.end === 930));
    assert.ok(!fifthSlots.some((s) => s.day === 5 && s.start === 585));
    for (let i = 1; i < fifthSlots.length; i++) {
      const before = fifthSlots[i - 1], after = fifthSlots[i];
      assert.ok(before.day !== after.day || before.end <= after.start);
    }
    const fifthWorkspace: Workspace = await success(admin, "workspace?year=" + year.id);
    const fifthCourse = fifthWorkspace.lessons.find((l) => l.classId === fifthClassId && l.subject === "Rédaction")!;
    assert.ok(fifthCourse);
    await success(admin, "timetable/" + fifthCourse.id + "/edit", {
      source: "class", subject: "Rédaction corrigée", day: fifthCourse.day, start: fifthCourse.start, end: fifthCourse.end,
    });
    await db.$executeRawUnsafe(fifthInsert);
    assert.equal((await db.classScheduleSlot.findUniqueOrThrow({ where: { id: fifthCourse.id } })).subject, "Rédaction corrigée");
    assert.equal(await db.classScheduleSlot.count({ where: { classId: fifthClassId } }), 36);
    await success(admin, "timetable/" + fifthCourse.id + "/edit", {
      source: "class", subject: "Rédaction", day: fifthCourse.day, start: fifthCourse.start, end: fifthCourse.end,
    });
    assert.equal(await db.classScheduleSlot.count({ where: { classId: extraClasses.get(3)! } }), 50);
    assert.equal(await db.classScheduleSlot.count({ where: { classId: extraClasses.get(4)! } }), 55);
    assert.equal(await db.classScheduleSlot.count({ where: { classId: extraClasses.get(6)! } }), 59);

    assert.equal(await db.classScheduleSlot.count({ where: { classId: first.id } }), 57);
    assert.equal(await db.classScheduleSlot.count({ where: { classId: second.id } }), 55);
    assert.ok(await db.classScheduleSlot.findFirst({ where: { classId: extraClasses.get(3)!, day: 2, subject: "ECM", start: 480, end: 520 } }));
    assert.ok(await db.classScheduleSlot.findFirst({ where: { classId: extraClasses.get(4)!, day: 2, subject: "Géographie", start: 870, end: 930 } }));
    assert.ok(await db.classScheduleSlot.findFirst({ where: { classId: extraClasses.get(6)!, day: 5, subject: "Dictée de contrôle", start: 690, end: 720 } }));
    const assignment = await db.teachingAssignment.create({
      data: { teacherId: a.teacherId, classId: first.id, subject: "Toutes les matières" },
    });
    const withTitular: Workspace = await success(admin, "workspace?year=" + year.id);
    assert.ok(withTitular.lessons.filter((l) => l.classId === first.id && l.kind === "course").every((l) => l.teacherId === a.teacherId));
    assert.ok(withTitular.lessons.filter((l) => l.classId === first.id && l.kind === "break").every((l) => l.teacherId === null));
    assert.ok(withTitular.lessons.filter((l) => l.classId === second.id).every((l) => l.teacherId === null));
    const lesson = {
      assignmentId: assignment.id,
      room: "Salle de recette",
      day: 2,
      start: 480,
      end: 540,
      subject: "EPS",
    };
    assert.equal((await call(dir, "timetable", { ...lesson, subject: "Lecture" })).status, 400);
    const planned = await success(dir, "timetable", lesson);
    const updated: Workspace = await success(admin, "workspace?year=" + year.id);
    assert.ok(updated.lessons.some((l) => l.id === planned.id && l.assignmentId === assignment.id));
    assert.equal(await db.classScheduleSlot.count({ where: { classId: first.id } }), 57-1);

    const edit = { ...lesson, source: "assigned", subject: "Sport" };
    assert.equal((await call(tea, "timetable/" + planned.id + "/edit", edit)).status, 403);
    assert.equal((await call(dir, "timetable/" + planned.id + "/edit", { ...edit, start: 525, end: 555 })).status, 400);
    const edited = await success(dir, "timetable/" + planned.id + "/edit", edit);
    assert.equal(edited.id, planned.id);
    assert.equal(edited.subject, "Sport");
    const imported = updated.lessons.find((l) => l.classId === second.id && l.kind === "course" && l.assignmentId === null)!;
    const importedEdit = {
      source: "class", subject: "Lecture corrigée", day: imported.day,
      start: imported.start, end: imported.end,
    };
    await success(admin, "timetable/" + imported.id + "/edit", importedEdit);
    assert.equal((await db.classScheduleSlot.findUniqueOrThrow({ where: { id: imported.id } })).subject, "Lecture corrigée");
    const pause = updated.lessons.find((l) => l.classId === second.id && l.kind === "break")!;
    assert.equal((await call(admin, "timetable/" + pause.id + "/delete", { source: "class" })).ok, false);
    assert.equal((await call(tea, "timetable/" + imported.id + "/delete", { source: "class" })).status, 403);
    await success(admin, "timetable/" + imported.id + "/delete", { source: "class" });
    assert.equal(await db.classScheduleSlot.count({ where: { id: imported.id } }), 0);
    await success(dir, "timetable/" + planned.id + "/delete", { source: "assigned" });
    assert.equal(await db.timetable.count({ where: { id: planned.id } }), 0);
  });
});
