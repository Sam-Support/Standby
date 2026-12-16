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
    for (const name of ["Hôtesse", "Traducteur", "Commercial", "Démonstrateur", "Consultant·e RP", "Commercial détaché"]) {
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

  test("visiteur qui a déjà un compte : « Se connecter » dans l'en-tête, qui tient sur toute la largeur", async ({ page }) => {
    await dismissCookies(page);
    for (const width of [1181, 1240, 1280, 1440]) {
      await page.setViewportSize({ width, height: 860 });
      await page.goto("/");
      const nav = page.getByRole("navigation", { name: "Navigation principale" });
      await expect(nav.getByRole("link", { name: "Se connecter" })).toBeVisible();
      await expect(nav.getByRole("link", { name: "Créer un compte" })).toBeVisible();
      await headerFits(page);
    }
    await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(/\/connexion$/);
    await expect(page.getByLabel("Adresse e-mail")).toBeVisible();

    // téléphone : l'icône seule, avec son nom pour les lecteurs d'écran
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    const login = page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Se connecter" });
    await expect(login).toBeVisible();
    expect((await login.boundingBox())!.width).toBeLessThanOrEqual(44);
    await headerFits(page);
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

test("page « À propos » : depuis le pied de page, le texte de l'associé, la source des chiffres, sur téléphone aussi", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await dismissCookies(page);
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "À propos" }).click();
  await expect(page).toHaveURL(/\/a-propos$/);
  const main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1, name: "À propos de Stand-By" })).toBeVisible();
  for (const name of ["Qui sommes-nous ?", "Un marché qui évolue, des besoins qui grandissent", "Deux entrepreneurs, une ambition commune"]) {
    await expect(main.getByRole("heading", { level: 2, name })).toBeVisible();
  }
  // quatre bénéfices, chacun avec son icône
  await expect(main.getByRole("heading", { level: 3 })).toHaveCount(4);
  await expect(main.locator(".about-benefits .icon-chip .ico")).toHaveCount(4);
  await expect(main.getByText("Derrière Stand-By, il y a Samuel et Julien.")).toBeVisible();
  await expect(main.getByRole("link", { name: /Observatoire UNIMEV/ })).toHaveAttribute("href", /^https:\/\/www\.unimev\.fr\//);
  await expect(main.getByRole("link", { name: "Réserver mon équipe" })).toHaveAttribute("href", "/reserver/nouveau");
  await expectAccessible(page);

  // téléphone : rien ne dépasse de l'écran
  await page.setViewportSize({ width: 375, height: 812 });
  const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: document.documentElement.clientWidth }));
  expect(scroll).toBeLessThanOrEqual(width);

  // versions anglaise et espagnole
  await page.goto("/en/a-propos");
  await expect(page.getByRole("heading", { level: 1, name: "About Stand-By" })).toBeVisible();
  await page.goto("/es/a-propos");
  await expect(page.getByRole("heading", { level: 1, name: "Acerca de Stand-By" })).toBeVisible();
});

test("page introuvable : message clair et liens utiles, en 404, plutôt qu'une page d'erreur brute", async ({ page }) => {
  await dismissCookies(page);
  const res = await page.goto("/une-page-qui-n-existe-pas");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Cette page n’existe pas ou n’est plus disponible" })).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Retour à l’accueil" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
  await expectAccessible(page);
  await page.goto("/en/une-page-qui-n-existe-pas");
  await expect(page.getByRole("heading", { level: 1, name: "This page doesn’t exist or is no longer available" })).toBeVisible();
});

test("offre Consultant·e RP : menu, section des offres avec son tarif plancher, simulateur et traductions", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await dismissCookies(page);
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  await nav.getByRole("button", { name: "Nos offres" }).click();
  await nav.getByRole("link", { name: "Consultant·e RP", exact: true }).click();
  await expect(page).toHaveURL(/\/offres#consultant-rp$/);
  const offer = page.locator("#consultant-rp");
  await expect(offer.getByRole("heading", { level: 2, name: "Consultant·e RP (relations presse)" })).toBeVisible();
  await expect(offer.getByText("Chasse aux journalistes en salle de presse")).toBeVisible();
  await expect(offer.getByText(/à partir de 35\s?€/)).toBeVisible();
  await expect(offer.getByRole("link", { name: "Réserver" })).toHaveAttribute("href", "/reserver/nouveau");
  await expectAccessible(page);

  // le simulateur de l'accueil propose le poste parmi les profils plus rares
  await page.goto("/");
  await expect(page.getByText("Consultant·e RP", { exact: true }).first()).toBeAttached();

  await page.goto("/en/offres");
  await expect(page.locator("#consultant-rp").getByRole("heading", { level: 2, name: "PR consultant (press relations)" })).toBeVisible();
  await page.goto("/es/offres");
  await expect(page.locator("#consultant-rp").getByRole("heading", { level: 2, name: "Consultor/a de prensa (relaciones con la prensa)" })).toBeVisible();
  await page.goto("/offres?lang=fr");
});

test("indépendant·e sans SIRET : lien « Créer mon auto-entreprise » vers le guichet unique de l'INPI", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await dismissCookies(page);
  for (const path of ["/", "/independants", "/comptes", "/aide"]) {
    await page.goto(path);
    const link = page.getByRole("link", { name: /créer mon auto-entreprise/i }).first();
    await expect(link, path).toBeVisible();
    await expect(link).toHaveAttribute("href", "https://procedures.inpi.fr/login");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  await page.goto("/independants");
  await expect(page.getByText("Pas encore de SIRET ?").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Comment ça marche pour les indépendants" })).toBeVisible();
  await expectAccessible(page);
  await page.goto("/en/comptes");
  await expect(page.getByRole("link", { name: /register as self-employed/i })).toHaveAttribute("href", "https://procedures.inpi.fr/login");
  await page.goto("/es/comptes");
  await expect(page.getByRole("link", { name: /darme de alta como autónomo/i })).toHaveAttribute("href", "https://procedures.inpi.fr/login");
  await page.goto("/comptes?lang=fr");
});
