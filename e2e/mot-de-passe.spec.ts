import { expect, test } from "@playwright/test";
import { dismissCookies, expectAccessible } from "./helpers";

// Bouton « œil » des champs de mot de passe : affiche puis masque les caractères, sans changer le libellé du champ.

test("connexion : l'œil affiche puis masque le mot de passe", async ({ page }) => {
  await dismissCookies(page);
  await page.goto("/connexion");
  const field = page.getByLabel("Mot de passe", { exact: true });
  await field.fill("un-mot-de-passe");
  await expect(field).toHaveAttribute("type", "password");

  const eye = page.getByRole("button", { name: "Afficher les caractères" });
  await expect(eye).toHaveAttribute("aria-pressed", "false");
  await eye.click();
  await expect(field).toHaveAttribute("type", "text");
  await expect(eye).toHaveAttribute("aria-pressed", "true");
  await expect(field).toHaveValue("un-mot-de-passe");
  await expectAccessible(page);

  await eye.click();
  await expect(field).toHaveAttribute("type", "password");
});

test("inscription : un œil par champ, indépendants l'un de l'autre", async ({ page }) => {
  await dismissCookies(page);
  await page.goto("/inscription/entreprise");
  const password = page.getByLabel("Mot de passe (10 caractères minimum) *");
  const confirm = page.getByLabel("Confirmation *");
  const eyes = page.getByRole("button", { name: "Afficher les caractères" });
  await expect(eyes).toHaveCount(2);
  await eyes.first().click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(confirm).toHaveAttribute("type", "password");
});
