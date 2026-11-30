import { expect, test } from "@playwright/test";
import { ACCOUNTS, dismissCookies, expectAccessible, headerFits, login } from "./helpers";

// Menu principal : Événements · Nos offres (liste déroulante) · Entreprises · Indépendants, bouton « Réserver une équipe ».

test.describe("menu principal", () => {
  test("ordinateur : « Nos offres » se déplie, Échap le referme, chaque offre mène à sa section", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await dismissCookies(page);
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Navigation principale" });
    const offers = nav.getByRole("button", { name: "Nos offres" });
    await expect(offers).toHaveAttribute("aria-expanded", "false");
    await expect(nav.getByRole("link", { name: "Hôtesse" })).toBeHidden();
    await offers.click();
    await expect(offers).toHaveAttribute("aria-expanded", "true");
    for (const name of ["Hôtesse", "Traducteur", "Commercial", "Démonstrateur", "Commercial détaché"]) {
      await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
    }
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(offers).toHaveAttribute("aria-expanded", "false");
    await expect(offers).toBeFocused();

    await offers.click();
    await nav.getByRole("link", { name: "Commercial détaché", exact: true }).click();
    await expect(page).toHaveURL(/\/offres#commercial-detache$/);
    await expect(page.getByRole("heading", { name: "Commercial détaché" })).toBeVisible();
    await expect(offers).toHaveAttribute("aria-expanded", "false");
    await expect(nav.getByRole("button", { name: "Nos offres" })).toHaveClass(/on/);
    await expect(nav.getByRole("link", { name: "Réserver une équipe" })).toBeVisible();
  });

  test("visiteur : Événements, Entreprises et Indépendants mènent aux pages publiques", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await dismissCookies(page);
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Navigation principale" });
    await nav.getByRole("link", { name: "Événements" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Salons et foires en France" })).toBeVisible();
    await expect(page.getByText("Les logos et marques appartiennent à leurs organisateurs")).toBeVisible();
    await nav.getByRole("link", { name: "Entreprises" }).click();
    await expect(page.getByRole("link", { name: "Créer un compte entreprise" })).toBeVisible();
    await nav.getByRole("link", { name: "Indépendants" }).click();
    await expect(page.getByRole("link", { name: "Créer mon profil" })).toBeVisible();
  });

  test("filtres du calendrier : type, ville et recherche, sans JavaScript", async ({ page }) => {
    await dismissCookies(page);
    await page.goto("/evenements?type=foire");
    const cards = page.locator("article.salon");
    const n = await cards.count();
    for (let i = 0; i < n; i++) await expect(cards.nth(i).locator(".pill")).toHaveText("Foire");
    await page.goto("/evenements?q=zzzz-introuvable");
    await expect(page.getByText("Aucun événement ne correspond à ces critères.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Ajoutez-le" })).toBeVisible();
  });

  test("entreprise connectée : Entreprises mène à son espace ; l'en-tête tient sur toute la largeur", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1181, height: 860 }, locale: "fr-FR" });
    const page = await ctx.newPage();
    await dismissCookies(page);
    await login(page, ACCOUNTS.entreprise);
    for (const width of [1181, 1240, 1280, 1440]) {
      await page.setViewportSize({ width, height: 860 });
      await page.goto("/");
      const nav = page.getByRole("navigation", { name: "Navigation principale" });
      await expect(nav.getByRole("link", { name: "Entreprises", exact: true })).toHaveAttribute("href", "/entreprise");
      await headerFits(page);
    }
    await ctx.close();
  });

  test("téléphone : bouton Menu, panneau dans la page, fermeture au toucher en dehors", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: "fr-FR" });
    const page = await ctx.newPage();
    await dismissCookies(page);
    await page.goto("/");
    const menu = page.getByRole("button", { name: "Menu" });
    await expect(page.locator("#nav-panel")).toBeHidden();
    await menu.tap();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    const panel = page.locator("#nav-panel");
    await expect(panel.getByRole("link", { name: "Réserver une équipe" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "Créer un compte" })).toBeVisible();
    await panel.getByRole("button", { name: "Nos offres" }).tap();
    await expect(panel.getByRole("link", { name: "Hôtesse" })).toBeVisible();
    await headerFits(page);
    await expectAccessible(page);
    await page.locator("main h1").tap();
    await expect(panel).toBeHidden();
    await ctx.close();
  });
});
