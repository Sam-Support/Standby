import { expect, test, type Page } from "@playwright/test";
import { ACCOUNTS, dismissCookies, expectAccessible, login } from "./helpers";

// Page d'accueil : simulateur de coût, blocs de réassurance alignés, « Nos meilleurs profils ».

const featuredBadge = "à l’honneur sur l’accueil";

/** Fiche d'un commercial dans /admin/inscrits (les autres panneaux de la page citent aussi des noms). */
const adminCard = (page: Page, name: string) => page.locator("section.panel").filter({ hasText: name }).filter({ hasText: "inscrit le" });

test.describe("page d'accueil", () => {
  test("le simulateur chiffre l'équipe et suit les réglages", async ({ page }) => {
    await dismissCookies(page);
    await page.goto("/");
    await page.getByRole("link", { name: "Estimer mon budget" }).click();
    await expect(page).toHaveURL(/#simulateur$/);

    // par défaut : 2 commerciaux (27 €/h) + 1 accueil (19 €/h), 3 jours de 8 h facturées, 12 % de frais de service
    const total = page.getByTestId("sim-total");
    await expect(total).toHaveText(/^1\s962\s€$/);
    await expect(page.getByText("8 h facturées par jour et par personne, une heure de pause déduite.")).toBeVisible();

    await page.getByRole("button", { name: "Ajouter un·e Commercial·e de stand" }).click();
    await expect(total).toHaveText(/^2\s688\s€$/);
    await page.getByRole("button", { name: "Ajouter un jour" }).click();
    await expect(total).toHaveText(/^3\s584\s€$/); // 100 €/h × 8 h × 4 jours, + 12 %

    // horaires inversés : pas de prix, un message
    await page.getByLabel("Fermeture du stand").fill("08:00");
    await expect(total).toHaveText("—");
    await expect(page.getByText("L’heure de fermeture doit être après l’heure d’ouverture.").first()).toBeVisible();

    // demi-journée : pas de pause déduite
    await page.getByLabel("Fermeture du stand").fill("13:00");
    await expect(total).toHaveText(/^1\s792\s€$/); // 100 €/h × 4 h × 4 jours, + 12 %
    await expect(page.getByText("4 h facturées par jour et par personne.")).toBeVisible();

    await expect(page.locator("#simulateur").getByRole("link", { name: "Réserver cette équipe" })).toHaveAttribute("href", "/reserver/nouveau");
    await expectAccessible(page);
  });

  test("réassurance : boutons à la même hauteur, arguments chiffrés", async ({ page }) => {
    await dismissCookies(page);
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto("/");
    const blocks = page.locator(".audiences");
    const company = await blocks.getByRole("link", { name: "Créer mon compte entreprise" }).boundingBox();
    const freelancer = await blocks.getByRole("link", { name: "Créer mon compte indépendant" }).boundingBox();
    expect(Math.abs(company!.y - freelancer!.y)).toBeLessThan(1);
    expect(Math.abs(company!.width - freelancer!.width)).toBeLessThan(1);
    expect(Math.abs(company!.height - freelancer!.height)).toBeLessThan(1);

    // chiffres tirés des réglages en vigueur (/admin/tarification)
    await expect(blocks.getByText("plus 12 % de frais de service")).toBeVisible();
    await expect(blocks.getByText("Annulation sans frais jusqu’à 14 jours avant le salon.")).toBeVisible();
    await expect(blocks.getByText("à partir de 27 €/h")).toBeVisible();
    await expect(blocks.getByText("Aucune commission : vous touchez 100 % de votre tarif.")).toBeVisible();
  });

  test("haut de page : accroche, bouton indépendant·e, flèches du carrousel des événements", async ({ page }) => {
    await dismissCookies(page);
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto("/");
    await expect(page.getByText("Salons pros et foires", { exact: true })).toBeVisible();
    await expect(page.locator(".hero-lead b")).toHaveText("Votre équipe au complet sur votre stand.");
    await expect(page.locator(".hero-lead")).toContainText("une seule facture, une équipe performante et une remontée des leads directement dans votre CRM");
    await expect(page.locator(".hero-cta").getByRole("link", { name: "Je suis indépendant·e" })).toHaveAttribute("href", "/inscription/commercial");

    const carousel = page.getByRole("region", { name: "Prochains événements" }).or(page.locator('[aria-roledescription="carrousel"]'));
    const counter = carousel.getByText(/^1 \/ \d+$/);
    await expect(counter).toBeVisible();
    await carousel.getByRole("button", { name: "Événement suivant" }).click();
    await expect(carousel.getByText(/^2 \/ \d+$/)).toBeVisible();
    await carousel.getByRole("button", { name: "Événement précédent" }).click();
    await carousel.getByRole("button", { name: "Événement précédent" }).click();
    await expect(carousel.getByText(/^(\d+) \/ \1$/)).toBeVisible(); // retour au dernier

    await expect(page.getByText("Comment ça marche pour les entreprises")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Trois étapes, zéro stress" })).toBeVisible();
    await expect(page.getByText("Choisissez l’événement, composez l’équipe, recevez un devis et des profils vérifiés.")).toBeVisible();
  });

  test("salons à staffer : bande qui défile avec les flèches", async ({ page }) => {
    await dismissCookies(page);
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto("/");
    const band = page.getByRole("region", { name: "Prochains salons à staffer" });
    const track = band.locator(".scroller-track");
    await expect(band.locator("article.salon").first()).toBeVisible();
    expect(await band.locator("article.salon").count()).toBeGreaterThan(3);
    const left = band.getByRole("button", { name: "Défiler vers la gauche" });
    const right = band.getByRole("button", { name: "Défiler vers la droite" });
    await expect(left).toBeDisabled();
    await right.click();
    await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
    await expect(left).toBeEnabled();
    await expectAccessible(page);
  });

  test("nos meilleurs profils : plusieurs profils, avec l'accord de chacun, sans nom complet", async ({ page }) => {
    await dismissCookies(page);
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto("/");
    const top = page.getByRole("region", { name: "Nos meilleurs profils" });
    await expect(page.getByRole("heading", { name: "Nos meilleurs profils" })).toBeVisible();
    await expect(top.getByRole("heading", { name: "Karim B." })).toBeVisible();
    // poste et villes sur deux lignes, chacune avec son icône
    await expect(top.locator(".meta-line", { hasText: "Commercial·e de stand" }).first()).toBeVisible();
    await expect(top.locator(".meta-line", { hasText: "Paris" }).first()).toBeVisible();
    await expect(top.getByRole("button", { name: "Défiler vers la droite" })).toBeEnabled();
    await top.getByRole("button", { name: "Défiler vers la droite" }).click();
    await expect(top.getByRole("heading", { name: "Sarah B." })).toBeInViewport();
    expect(await page.content()).not.toMatch(/Benali|Benhamou/);

    // « Voir d'autres profils vérifiés » : la page publique des profils
    await page.getByRole("link", { name: "Voir d’autres profils vérifiés" }).click();
    await expect(page).toHaveURL(/\/profils$/);
    await expect(page.getByRole("heading", { level: 1, name: "Profils vérifiés" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Karim B." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sarah B." })).toBeVisible();
    await expectAccessible(page);

    // Chloé mise à l'honneur sans son accord : rien de public tant qu'elle n'a pas coché la case
    await login(page, ACCOUNTS.admin);
    await page.goto("/admin/inscrits?tous=1");
    await adminCard(page, "Chloé Vidal").getByRole("button", { name: "Mettre à l’honneur" }).click();
    await expect(adminCard(page, "Chloé Vidal").getByText("à l’honneur, en attente de son accord")).toBeVisible();
    await expect(adminCard(page, "Karim Benali").getByText(featuredBadge)).toBeVisible();
    await page.goto("/profils");
    await expect(page.getByRole("heading", { name: "Chloé V." })).toHaveCount(0);

    // retirer Karim : il disparaît de l'accueil, Sarah reste
    await page.goto("/admin/inscrits?tous=1");
    await adminCard(page, "Karim Benali").getByRole("button", { name: "Retirer de l’accueil" }).click();
    await expect(adminCard(page, "Karim Benali").getByText(featuredBadge)).toHaveCount(0);
    await page.goto("/");
    await expect(top.getByRole("heading", { name: "Karim B." })).toHaveCount(0);
    await expect(top.getByRole("heading", { name: "Sarah B." })).toBeVisible();

    // état de départ pour les autres tests
    await page.goto("/admin/inscrits?tous=1");
    await adminCard(page, "Chloé Vidal").getByRole("button", { name: "Retirer de l’accueil" }).click();
    await adminCard(page, "Karim Benali").getByRole("button", { name: "Mettre à l’honneur" }).click();
    await expect(adminCard(page, "Karim Benali").getByText(featuredBadge)).toBeVisible();
  });
});
