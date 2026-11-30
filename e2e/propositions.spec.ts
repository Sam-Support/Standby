import { expect, test } from "@playwright/test";
import { ACCOUNTS, dismissCookies, expectAccessible, login } from "./helpers";

// « Ajouter un événement » : l'entreprise propose un salon absent, il reste privé jusqu'à la validation de l'équipe.

test("une entreprise ajoute un salon absent, l'équipe le valide, il rejoint le calendrier", async ({ page }) => {
  const name = `Salon E2E de la Boulangerie ${Date.now()}`;
  await dismissCookies(page);
  await login(page, ACCOUNTS.entreprise);
  await page.goto("/reserver/nouveau");
  const draft = page.url().replace(/\/[a-z]+$/, "");
  await page.goto(`${draft}/evenement`);
  await page.getByRole("link", { name: "Ajouter un événement" }).click();
  await expect(page.getByRole("heading", { name: "Ajouter un salon ou une foire" })).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel("Nom de l’événement *").fill(name);
  await page.getByLabel("Ville *").fill("Angers");
  await page.getByLabel("Premier jour d’ouverture *").fill("2027-10-12");
  await page.getByLabel("Dernier jour *").fill("2027-10-14");
  await page.getByRole("button", { name: "Ajouter l’événement" }).click();

  // retour au choix du salon : le salon proposé est choisi, en attente de validation
  await expect(page.getByText("Salon ajouté : vous pouvez continuer votre réservation.")).toBeVisible();
  await expect(page.locator("label", { hasText: name }).getByText("En attente de validation")).toBeVisible();

  // invisible du public tant que l'équipe ne l'a pas validé
  await page.goto(`/evenements?q=${encodeURIComponent("Boulangerie")}`);
  await expect(page.getByRole("heading", { name })).toHaveCount(0);
  await page.goto("/entreprise");
  await expect(page.locator("section", { hasText: "Salons proposés" }).getByText(name)).toBeVisible();

  await login(page, ACCOUNTS.admin);
  await page.goto("/admin/salons/propositions");
  const card = page.locator("section.panel", { hasText: name });
  await expect(card).toBeVisible();
  await expectAccessible(page);
  await card.getByRole("button", { name: "Valider et publier" }).click();
  await expect(page.getByText("Salon validé et publié")).toBeVisible();

  await page.goto(`/evenements?q=${encodeURIComponent("Boulangerie")}`);
  await expect(page.getByRole("heading", { name })).toBeVisible();
});
