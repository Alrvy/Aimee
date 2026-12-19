import { chromium } from "@playwright/test";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const nav = (name) =>
  page.locator("nav").getByRole("button", { name, exact: true }).click();
const button = (name) => page.getByRole("button", { name, exact: true });
async function switchRole(role) {
  await page.locator(".profile").click();
  await button("Changer de compte").click();
  await page.locator(".signInDemo summary").click();
  await page
    .locator(".demoList")
    .getByRole("button", { name: role, exact: true })
    .click();
  await page.locator(".welcome").waitFor();
}
async function confirm() {
  const modal = page.getByRole("dialog");
  await modal.getByRole("button", { name: "Confirmer", exact: true }).click();
  await modal.waitFor({ state: "hidden", timeout: 15000 });
}
try {
  const signInContext = await browser.newContext({
    viewport: { width: 320, height: 844 },
  });
  const signIn = await signInContext.newPage();
  await signIn.addInitScript(() => localStorage.setItem("aimee-logout", "1"));
  await signIn.goto("http://127.0.0.1:3102");
  await signIn.getByRole("button", { name: "English", exact: true }).click();
  await signIn.getByRole("heading", { name: "Sign in", exact: true }).waitFor();
  await signIn.getByText("Learning today, thriving tomorrow.").waitFor();
  await signIn.reload();
  await signIn.getByRole("heading", { name: "Sign in", exact: true }).waitFor();
  await signIn.setViewportSize({ width: 1536, height: 864 });
  await signIn.getByRole("button", { name: "Français", exact: true }).click();
  await signIn
    .getByRole("heading", { name: "Connexion", exact: true })
    .waitFor();
  await signInContext.close();

  await page.goto("http://127.0.0.1:3102");
  await page.getByText("Évolution des inscriptions").waitFor();
  console.log("Dashboard rendered");
  const sidebar = page.locator("#main-sidebar");
  const expandedWidth = await sidebar.evaluate((el) => el.offsetWidth);
  await button("Réduire le menu").click();
  assert.ok((await sidebar.evaluate((el) => el.offsetWidth)) < expandedWidth);
  const studentsNav = sidebar.getByRole("button", {
    name: "Élèves",
    exact: true,
  });
  assert.equal(await studentsNav.locator("span").isVisible(), false);
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Menu").click();
  assert.equal(await studentsNav.locator("span").isVisible(), true);
  await page.goBack();
  await page.locator(".appShell:not(.mobileOpen)").waitFor();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await button("Développer le menu").click();
  assert.equal(await sidebar.evaluate((el) => el.offsetWidth), expandedWidth);

  const workspace = await (
    await page.request.get("http://127.0.0.1:3102/api/v1/workspace")
  ).json();
  const enrolment = workspace.enrollments[0].id;
  const paymentId = workspace.invoices.flatMap((invoice) => invoice.payments)[0]
    .id;
  const disabled = await page.request.get(
    "http://127.0.0.1:3102/api/v1/documents/card/" + enrolment,
  );
  assert.equal(disabled.status(), 404);
  await nav("Paramètres");
  await button("Année scolaire").click();
  await page.getByRole("heading", { name: "Année et périodes" }).waitFor();
  assert.equal(await button("Configurer la carte scolaire").count(), 0);
  await button("Établissement").click();
  await button("Configurer la carte scolaire").click();
  await page
    .getByRole("dialog")
    .getByLabel("Mode", { exact: true })
    .selectOption("individual");
  await confirm();
  const documents = {
    certificate: "documents/certificate/" + enrolment,
    card: "documents/card/" + enrolment,
    receipt: "documents/receipt/" + paymentId,
    class: "print/class",
    attendance: "print/attendance",
    finance: "print/finance",
    timetable: "print/timetable",
  };
  for (const [kind, path] of Object.entries(documents)) {
    const download = await page.request.get(
      "http://127.0.0.1:3102/api/v1/" + path,
    );
    assert.equal(download.status(), 200, kind);
    const bytes = await download.body();
    const pdf = bytes.toString("latin1");
    assert.match(pdf, /\/Subtype \/Image/, kind);
    const pages = pdf.match(/\/Type \/Page\b/g)?.length;
    if (["certificate", "card", "receipt"].includes(kind))
      assert.equal(pages, 1, kind);
    if (kind === "class") assert.ok(pages > 1);
    if (process.env.DOCUMENT_PREVIEW_DIR) {
      const { writeFile } = await import("node:fs/promises");
      await writeFile(
        process.env.DOCUMENT_PREVIEW_DIR + "/" + kind + ".pdf",
        bytes,
      );
    }
  }
  await nav("Classes");
  await button("Créer une classe").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nom", { exact: true }).fill("Classe temporaire");
  await dialog.getByLabel("Niveau").selectOption({ index: 1 });
  await confirm();
  let classRow = page.getByRole("row").filter({ hasText: "Classe temporaire" });
  await classRow.getByRole("button", { name: "Modifier" }).click();
  assert.equal(
    await dialog.getByLabel("Nom", { exact: true }).inputValue(),
    "Classe temporaire",
  );
  await dialog.getByLabel("Nom", { exact: true }).fill("Classe renommée");
  await confirm();
  classRow = page.getByRole("row").filter({ hasText: "Classe renommée" });
  await classRow.getByRole("button", { name: "Supprimer" }).click();
  await page.keyboard.press("Escape");
  await classRow.getByRole("button", { name: "Supprimer" }).click();
  await confirm();
  assert.equal(await classRow.count(), 0);
  await nav("Paramètres");
  await button("Déposer un fichier").click();
  await dialog.getByLabel("Titre", { exact: true }).fill("Logo de recette");
  await dialog
    .locator("input[type=file]")
    .setInputFiles("apps/web/public/aimee-logo.jpg");
  await confirm();
  assert.match(await page.locator(".brand img").getAttribute("src"), /files/);
  await button("Rétablir le logo d’origine").click();
  await confirm();
  assert.equal(
    await page.locator(".brand img").getAttribute("src"),
    "/aimee-logo.jpg",
  );
  await nav("Utilisateurs");
  const permissions = page.locator(".modulePanel").filter({
    has: page.getByRole("heading", { name: "Habilitations par rôle" }),
  });
  assert.equal(await permissions.locator("tbody tr").count(), 7);
  await permissions.getByRole("button", { name: "Page suivante" }).click();
  assert.match(await permissions.locator(".tablePages").innerText(), /2 \/ /);
  await button("Créer un compte").click();
  await dialog.getByLabel("Nom complet").fill("Utilisateur du parcours");
  await dialog
    .getByLabel("Email", { exact: true })
    .fill(randomUUID() + "@example.invalid");
  await dialog.getByLabel("Rôle", { exact: true }).selectOption("supervisor");
  await dialog.getByLabel("Mot de passe initial").fill(randomUUID());
  await confirm();
  const users = page.locator("main .modulePanel").first();
  assert.equal(await users.locator("tbody tr").count(), 10);
  await users.getByRole("button", { name: "Page suivante" }).click();
  assert.match(await users.locator(".tablePages").innerText(), /^2 /);
  assert.match(await permissions.locator(".tablePages").innerText(), /^2 /);
  await page.getByRole("searchbox").fill("Utilisateur du parcours");
  const testAccount = page
    .getByRole("row")
    .filter({ hasText: "Utilisateur du parcours" });
  await testAccount.getByRole("button", { name: "Modifier" }).click();
  await dialog.getByLabel("Nom complet").fill("Compte temporaire à retirer");
  await confirm();
  await page.getByRole("searchbox").fill("temporaire à retirer");
  const changedAccount = page
    .getByRole("row")
    .filter({ hasText: "Compte temporaire à retirer" });
  await changedAccount.getByRole("button", { name: "Supprimer" }).click();
  await confirm();
  assert.equal(await changedAccount.count(), 0);
  console.log(
    "Class editing and deletion, logo restoration, user search and deletion passed",
  );
  // Exercise a newly issued password through the public login, including an existing session on reload.
  const email = randomUUID() + "@example.invalid";
  const password = randomUUID();
  const replacement = randomUUID();
  const newUser = await page.request.post(
    "http://127.0.0.1:3102/api/v1/users",
    {
      headers: { "x-aimee-request": "1" },
      data: { name: "Compte de recette", role: "secretary", email, password },
    },
  );
  assert.ok(newUser.ok());
  await page.locator(".profile").click();
  await button("Changer de compte").click();
  await page.locator("#login-email").waitFor();
  if (process.env.LOGIN_PREVIEW_DIR) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: process.env.LOGIN_PREVIEW_DIR + "/connexion-ordinateur.png",
      animations: "disabled",
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await page
      .locator(".signInBody")
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  if (process.env.LOGIN_PREVIEW_DIR)
    await page.screenshot({
      path: process.env.LOGIN_PREVIEW_DIR + "/connexion-mobile.png",
    });
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.locator("#login-password").fill(password);
  await button("Afficher le mot de passe").click();
  assert.equal(
    await page.locator("#login-password").getAttribute("type"),
    "text",
  );
  await button("Se connecter").click();
  await page.locator(".welcome").waitFor();
  await button("Masquer le rappel").click();
  await page.reload();
  await page.locator(".welcome").waitFor();
  assert.equal(await page.locator(".passwordReminder").count(), 0);
  for (const loginNumber of [2, 3, 4]) {
    await page.locator(".profile").click();
    await button("Changer de compte").click();
    await page.getByLabel("Adresse e-mail").fill(email);
    await page.locator("#login-password").fill(password);
    await button("Se connecter").click();
    await page.locator(".welcome").waitFor();
    assert.equal(
      await page.locator(".passwordReminder").count(),
      loginNumber <= 3 ? 1 : 0,
    );
  }
  await page.locator(".profile").click();
  await button("Changer le mot de passe").click();
  const passwordForm = page.getByRole("dialog");
  await passwordForm.getByLabel("Mot de passe actuel").fill("incorrect");
  await passwordForm
    .getByLabel("Nouveau mot de passe", { exact: false })
    .fill(replacement);
  await passwordForm.getByRole("button", { name: "Confirmer" }).click();
  await passwordForm.getByRole("alert").waitFor();
  await passwordForm.getByLabel("Mot de passe actuel").fill(password);
  await confirm();
  await page.locator(".signInSuccess").waitFor();
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.locator("#login-password").fill(replacement);
  await button("Se connecter").click();
  await page.locator(".welcome").waitFor();
  assert.equal(await page.locator(".passwordReminder").count(), 0);
  assert.equal(
    (
      await (
        await page.request.get("http://127.0.0.1:3102/api/v1/auth/me")
      ).json()
    ).mustChange,
    false,
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  console.log(
    "Three password reminders, password change and mobile login passed",
  );
  await switchRole("Secrétariat");
  await button("Inscrire un élève").click();
  let modal = page.getByRole("dialog");
  await modal.getByLabel("Prénom").fill("Lina");
  await modal.getByLabel("Nom", { exact: true }).fill("Parcours");
  await modal.getByLabel("Date de naissance").fill("2022-03-02");
  await modal
    .getByLabel("Classe", { exact: true })
    .selectOption({ label: "Petite section A" });
  await modal
    .getByLabel("Parent associé", { exact: false })
    .selectOption({ label: "Assa Coulibaly" });
  await confirm();
  await nav("Élèves");
  await page.getByRole("textbox", { name: "Recherche" }).fill("Parcours Lina");
  await page.getByRole("row").filter({ hasText: "Lina Parcours" }).waitFor();
  await page.getByLabel("Statut", { exact: true }).selectOption("active");
  await page.getByRole("row").filter({ hasText: "Lina Parcours" }).waitFor();
  await button("Profils").click();
  await page
    .locator(".studentProfile")
    .filter({ hasText: "Lina Parcours" })
    .waitFor();
  await button("Inscriptions").click();
  await page.getByText("Importer des inscriptions", { exact: true }).waitFor();
  {
    const response = await page.request.post(
      "http://127.0.0.1:3102/api/v1/enrollments/import",
      {
        headers: { "x-aimee-request": "1" },
        data: {
          classId: workspace.classes.find((c) => c.name === "Petite section A")
            .id,
          csv: "Dossier temporaire;Recette;",
          commit: true,
        },
      },
    );
    assert.ok(response.ok(), await response.text());
    await page
      .getByRole("textbox", { name: "Recherche" })
      .fill("Dossier temporaire");
    const row = page
      .getByRole("row")
      .filter({ hasText: "Dossier temporaire Recette" });
    await row.getByRole("button", { name: "Modifier", exact: true }).click();
    assert.equal(await modal.getByLabel("Date de naissance").inputValue(), "");
    await modal.getByLabel("Date de naissance").fill("2022-03-02");
    await confirm();
    await row.getByRole("button", { name: "Supprimer", exact: true }).click();
    await confirm();
    await row.waitFor({ state: "hidden" });
  }

  await nav("Emploi du temps");
  await page
    .getByLabel("Classe de l’emploi du temps")
    .selectOption({ label: "Petite section A" });
  await page
    .locator(".lessonTile")
    .filter({ hasText: "Salle 1" })
    .first()
    .waitFor();
  assert.equal(await page.locator("button.lessonTile").count(), 0);
  await switchRole("Direction");
  await nav("Emploi du temps");
  await page.getByLabel("Classe de l’emploi du temps").selectOption({ label: "Petite section A" });
  const editableLesson = page.locator("button.lessonTile").filter({ hasText: "Salle 1" }).first();
  await editableLesson.click();
  const lessonEditor = page.getByRole("dialog");
  await lessonEditor.getByRole("heading", { name: "Modifier le cours" }).waitFor();
  assert.equal(await lessonEditor.getByLabel("Salle").inputValue(), "Salle 1");
  assert.ok(await lessonEditor.getByLabel("Début", { exact: true }).inputValue());
  assert.ok(await lessonEditor.getByLabel("Enseignant affecté").inputValue());
  const originalSubject = await lessonEditor.getByLabel("Matière du créneau").inputValue();
  await lessonEditor.getByLabel("Matière du créneau").fill("Éveil corrigé");
  await confirm();
  await page.locator("button.lessonTile").filter({ hasText: "Éveil corrigé" }).click();
  await page.getByRole("dialog").getByLabel("Matière du créneau").fill(originalSubject);
  await confirm();
  // Reproduce the administrator's exact use case: imported primary lesson,
  // horizontally scrolling mobile timetable and a real touchscreen tap.
  const adminContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  try {
    const phone = await adminContext.newPage();
    phone.on("pageerror", (e) => errors.push(e.message));
    await phone.goto("http://127.0.0.1:3102");
    await phone.locator(".welcome").waitFor();
    const member = await (await phone.request.get("http://127.0.0.1:3102/api/v1/auth/me")).json();
    assert.equal(member.role, "admin");
    await phone.getByRole("button", { name: "Menu", exact: true }).tap();
    await phone.locator("nav").getByRole("button", { name: "Emploi du temps", exact: true }).tap();
    await phone.getByLabel("Année scolaire", { exact: true }).selectOption({ label: "2026 / 2027" });
    const classSelect = phone.getByLabel("Classe de l’emploi du temps");
    await classSelect.locator("option").filter({ hasText: /^4e année$/ }).waitFor({ state: "attached" });
    await classSelect.selectOption({ label: "4e année" });
    const course = phone.getByRole("button", { name: "Modifier Géographie · Mardi 14:30", exact: true });
    await course.scrollIntoViewIfNeeded();
    await course.tap();
    const editor = phone.getByRole("dialog");
    await editor.getByRole("heading", { name: "Modifier le cours" }).waitFor();
    assert.equal(await editor.getByLabel("Matière du créneau").inputValue(), "Géographie");
    assert.equal(await editor.getByLabel("Début", { exact: true }).inputValue(), "14:30");
    await editor.getByLabel("Matière du créneau").fill("Géographie corrigée");
    await editor.getByRole("button", { name: "Confirmer", exact: true }).tap();
    await editor.waitFor({ state: "hidden" });
    const changed = phone.getByRole("button", { name: "Modifier Géographie corrigée · Mardi 14:30", exact: true });
    await changed.waitFor();
    const choice = phone.getByLabel("Cours à modifier");
    await choice.selectOption(await changed.getAttribute("data-lesson-id"));
    await phone.getByRole("button", { name: "Modifier", exact: true }).tap();
    await editor.getByLabel("Matière du créneau").fill("Géographie");
    await editor.getByRole("button", { name: "Confirmer", exact: true }).tap();
    await editor.waitFor({ state: "hidden" });
    await course.waitFor();
    assert.equal(await phone.getByRole("button", { name: /^Modifier Récréation/ }).count(), 0);
  } finally {
    await adminContext.close();
  }
  await page
    .getByRole("heading", { name: "Calendrier scolaire", exact: true })
    .waitFor();
  const calendarMonth = await page
    .locator(".calendarControls strong")
    .innerText();
  await button("Mois suivant").click();
  assert.notEqual(
    await page.locator(".calendarControls strong").innerText(),
    calendarMonth,
  );
  console.log(
    "Student profiles, enrolments, timetable and school calendar passed",
  );
  await switchRole("Enseignant");
  await nav("Présences");
  await button("Faire l’appel").click();
  await page
    .getByLabel("Classe de l’appel")
    .selectOption({ label: "Petite section A" });
  await button("Marquer les autres présents").click();
  const linaRoll = page.getByRole("group", {
    name: "Lina Parcours",
    exact: true,
  });
  await linaRoll.getByRole("radio", { name: "En retard" }).check();
  await linaRoll
    .getByLabel("Justification · Lina Parcours")
    .fill("Motif de recette");
  await button("Valider l’appel").click();
  await page.getByText("Appel enregistré.", { exact: true }).waitFor();
  const attendanceRow = page
    .getByRole("row")
    .filter({ hasText: "Motif de recette" });
  await attendanceRow
    .getByRole("button", { name: "Retirer le pointage" })
    .click();
  await page
    .getByRole("dialog")
    .getByText(/Lina Parcours/)
    .waitFor();
  await confirm();
  await attendanceRow.waitFor({ state: "hidden" });
  assert.equal(
    await linaRoll.getByRole("radio", { name: "En retard" }).isChecked(),
    false,
  );

  await nav("Évaluations");
  await button("Nouvelle évaluation").click();
  modal = page.getByRole("dialog");
  await modal.getByLabel("Intitulé").fill("Compétences du langage");
  await modal
    .getByLabel("Affectation")
    .selectOption({ label: "Éveil · Petite section A" });
  await modal.getByLabel("Période").selectOption({ index: 1 });
  await confirm();
  let row = page.getByRole("row").filter({ hasText: "Compétences du langage" });
  await page
    .locator(".classEntry")
    .getByRole("heading", { name: "Compétences du langage" })
    .waitFor();
  await page
    .getByLabel("Appréciation · Lina Parcours", { exact: true })
    .fill("Acquis");
  await page
    .locator(".classEntry")
    .getByRole("row")
    .filter({ hasNotText: "Lina Parcours" })
    .getByLabel(/^État · /)
    .first()
    .selectOption("absent");
  await button("Enregistrer l’évaluation").click();
  await page.getByText("Fiches enregistrées · 2", { exact: true }).waitFor();
  await button("Fermer la grille").click();
  await row.getByText("Soumettre").click();
  await confirm();
  await switchRole("Direction");
  await nav("Évaluations");
  row = page
    .getByRole("row")
    .filter({ hasText: "Compétences du langage" })
    .first();
  await row.getByText("Valider").click();
  await confirm();
  await row.getByText("Publier").click();
  await confirm();
  const sharedTab = await context.newPage();
  await sharedTab.goto("http://127.0.0.1:3102/#finance");
  await sharedTab
    .getByRole("heading", { name: "Finances", exact: true, level: 1 })
    .waitFor();
  await switchRole("Parent");
  await sharedTab.locator(".welcome").waitFor();
  await sharedTab
    .locator("nav")
    .getByRole("button", { name: "Frais de mes enfants", exact: true })
    .waitFor();
  assert.equal(
    await sharedTab
      .locator("nav")
      .getByRole("button", { name: "Finances", exact: true })
      .count(),
    0,
  );
  await sharedTab.close();
  const familyNav = page.locator("nav");
  assert.equal(
    await familyNav
      .getByRole("button", { name: "Finances", exact: true })
      .count(),
    0,
  );
  assert.equal(
    await page.getByText("Recettes encaissées", { exact: true }).count(),
    0,
  );
  await nav("Frais de mes enfants");
  await page
    .getByRole("heading", { name: "Factures de mes enfants" })
    .waitFor();
  for (const label of ["Dépenses", "Salaires", "Encaisser", "Justificatifs"]) {
    assert.equal(await page.getByText(label, { exact: true }).count(), 0);
  }
  await page.goto("http://127.0.0.1:3102/#finance");
  await page.reload();
  await page
    .getByRole("heading", { name: "Tableau de bord", exact: true })
    .waitFor();

  await page
    .locator(".filterGroup select")
    .selectOption({ label: "Lina Parcours" });
  await nav("Documents");
  const report = page
    .getByRole("row")
    .filter({ hasText: "Lina Parcours" })
    .filter({ hasText: "Télécharger" });
  const url = await report.getByRole("link").getAttribute("href");
  const pdf = await page.request.get("http://127.0.0.1:3102" + url);
  const reportBytes = await pdf.body();
  assert.equal(reportBytes.subarray(0, 4).toString(), "%PDF");
  assert.match(reportBytes.toString("latin1"), /\/Subtype \/Image/);
  if (process.env.REPORT_PREVIEW_FILE)
    await (
      await import("node:fs/promises")
    ).writeFile(process.env.REPORT_PREVIEW_FILE, reportBytes);
  console.log("Secretary → teacher → director → parent PDF passed");
  await switchRole("Comptabilité");
  await nav("Finances");
  await button("Cantine").click();
  await page.getByRole("heading", { name: "Tarifs de cantine" }).waitFor();
  await page.getByRole("heading", { name: "Détail des paiements repris d’Excel" }).waitFor();
  await button("Ajouter un tarif de cantine").click();
  const mealDialog = page.getByRole("dialog");
  const mealEnrollment = workspace.enrollments.find((entry) => entry.active && !entry.student.archived);
  assert.ok(mealEnrollment);
  await mealDialog.getByLabel("Niveau").selectOption(mealEnrollment.classroom.levelId);
  await mealDialog.getByLabel("Type de frais").fill("Cantine de recette navigateur");
  await mealDialog.getByLabel("FCFA", { exact: true }).fill("500");
  await mealDialog.getByLabel("État du tarif").selectOption("true");
  await mealDialog.getByLabel("Échéance").fill("2027-01-05");
  await confirm();
  await button("Attribuer la cantine").click();
  await mealDialog.getByRole("searchbox", { name: "Rechercher un élève" }).fill(mealEnrollment.student.matricule);
  await mealDialog.getByLabel("Élève", { exact: true }).selectOption(mealEnrollment.id);
  const mealTariff = mealDialog.getByLabel("Tarif validé");
  await mealTariff.selectOption(await mealTariff.locator("option").filter({ hasText: "Cantine de recette navigateur" }).getAttribute("value"));
  await confirm();
  await page.getByRole("row").filter({ hasText: "Cantine de recette navigateur" }).getByRole("button", { name: "Encaisser la cantine" }).click();
  await mealDialog.getByLabel("Montant XOF").fill("200");
  await mealDialog.getByLabel("Mode de paiement").selectOption("Wave");
  await confirm();
  await page.getByRole("row").filter({ hasText: "Cantine de recette navigateur" }).filter({ hasText: /300/ }).waitFor();
  await button("Frais et services").click();
  assert.equal(await page.getByText("Cantine de recette navigateur").count(), 0);
  await button("Encaissements").click();
  await button("Nouvel encaissement").click();
  modal = page.getByRole("dialog");
  const searchableStudent = workspace.enrollments.find((entry) =>
    entry.active && !entry.student.archived &&
    workspace.invoices.some((invoice) => invoice.enrollmentId === entry.id && invoice.balance >= 100),
  );
  assert.ok(searchableStudent);
  await modal.getByRole("searchbox", { name: "Rechercher un élève" }).fill(searchableStudent.student.matricule);
  const paymentSelect = modal.getByLabel("Élève", { exact: true });
  assert.equal(await paymentSelect.locator("option").count(), 2);
  await paymentSelect.selectOption(searchableStudent.id);
  await modal.getByLabel("Montant XOF").fill("100");
  await modal.getByLabel("Mode de paiement").selectOption("Wave");
  await confirm();
  await button("Encaissements").click();
  const receipt = await page
    .getByRole("link", { name: "Reçu", exact: true })
    .first()
    .getAttribute("href");
  const payment = await page.request.get("http://127.0.0.1:3102" + receipt);
  assert.equal((await payment.body()).subarray(0, 4).toString(), "%PDF");
  await button("Historique").click();
  await page
    .getByRole("heading", { name: "Reprise de l’historique Excel" })
    .waitFor();
  assert.equal(
    await page.getByRole("heading", { name: "Paiements récents" }).count(),
    0,
  );
  await page.getByLabel("Choisir un fichier JSON").setInputFiles({
    name: "historique-recette.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        yearId: workspace.year.id,
        source: "recette-navigateur",
        workbookHash: randomUUID().replaceAll("-", "").repeat(2),
        rows: [
          {
            kind: "payment",
            category: "scolarite",
            sheet: "Scolarité",
            coordinate: "B2",
            amount: 12500,
            enrollmentId: enrolment,
            period: "octobre",
          },
          {
            kind: "transfer",
            sheet: "Versements",
            coordinate: "A1",
            amount: 15000,
            date: workspace.year.periods[0].start.slice(0, 10),
            description: "Test d’aperçu",
            person: "Comptabilité",
            destination: "Caisse",
          },
        ],
      }),
    ),
  });
  const previewResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/v1/finance/historical"),
  );
  await button("Prévisualiser le lot").click();
  const preview = await previewResponse;
  assert.ok(preview.ok(), await preview.text());
  await button("Valider et enregistrer l’historique").waitFor();
  assert.equal(
    await page.locator(".historyPreview strong").first().innerText(),
    "2",
  );
  await button("Valider et enregistrer l’historique").click();
  await page.getByText("Le lot a été enregistré.", { exact: true }).waitFor();
  await button("Vue d’ensemble").click();
  const importedTotal = page.locator(".summaryNums > div", {
    hasText: "Encaissements repris d’Excel",
  });
  assert.equal(
    (await importedTotal.locator("strong").innerText()).replace(/\s/g, ""),
    "12500XOF",
  );
  await button("Voir les paiements importés").click();
  const importedList = page.getByRole("table");
  const importedStudent = workspace.enrollments[0].student;
  const importedRow = importedList.getByRole("row").filter({
    hasText: `${importedStudent.firstName} ${importedStudent.lastName}`,
  });
  await importedRow.getByText("octobre", { exact: true }).waitFor();
  const financeViewport = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await importedList.evaluate(
      (table) => table.scrollWidth <= table.parentElement.clientWidth,
    ),
  );
  await page.setViewportSize(financeViewport);
  await page
    .getByRole("searchbox", { name: "Nom, prénom, matricule ou classe" })
    .fill("sans résultat");
  await page.getByText("Aucun élément à afficher.", { exact: true }).waitFor();
  await button("Paiements récents").click();
  await page.getByRole("link", { name: "Reçu", exact: true }).first().waitFor();
  console.log(
    "Cashier → payment → receipt PDF and historical batch preview passed",
  );
  let sectionsChecked = 0;
  for (const role of [
    "Super administrateur",
    "Direction",
    "Secrétariat",
    "Comptabilité",
    "Surveillance",
    "Enseignant",
    "Parent",
    "Élève",
  ]) {
    await switchRole(role);
    const titles = await page
      .locator("nav button")
      .evaluateAll((items) => items.map((button) => button.title));
    assert.ok(titles.length > 0);
    for (const title of titles) {
      await nav(title);
      const pageTitle = title === "Élèves" ? "Gestion des élèves" : title;
      await page
        .getByRole("heading", { name: pageTitle, exact: true, level: 1 })
        .waitFor();
      sectionsChecked++;
    }
  }
  console.log(sectionsChecked + " role-specific navigation entries opened");
  await nav("Tableau de bord");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const logo = page.locator("aside .brand img");
  assert.ok(await logo.isVisible());
  assert.ok(
    await logo.evaluate((image) => image.complete && image.naturalWidth > 0),
  );
  await nav("Devoirs");
  await page.getByRole("heading", { level: 1, name: "Devoirs" }).waitFor();
  await button("Menu").click();
  await nav("Documents");
  await button("Retour").click();
  await page.getByRole("heading", { level: 1, name: "Devoirs" }).waitFor();
  await page.goBack();
  await page.locator(".welcome").waitFor();
  await page.goForward();
  await page.getByRole("heading", { level: 1, name: "Devoirs" }).waitFor();
  await button("Menu").click();
  await page.goBack();
  await page.locator(".appShell:not(.mobileOpen)").waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await page.locator(".profile").click();
  await button("English").click();
  await page.getByRole("heading", { level: 1, name: "Homework" }).waitFor();
  await button("Dark mode").click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  assert.deepEqual(errors, []);
  console.log("Student mobile, language and theme passed");
} catch (e) {
  console.error((await page.locator("body").innerText()).slice(-2500));
  throw e;
} finally {
  await browser.close();
}
