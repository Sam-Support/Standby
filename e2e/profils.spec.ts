import { crc32, deflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { ACCOUNTS, dismissCookies, expectAccessible, login } from "./helpers";

// Profil public des indépendants (accord dans « Mon profil ») et logo de référence des entreprises (admin).

/** Vrai PNG (bleu uni), affichable par le navigateur. */
const png = (w: number, h: number) => {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // 8 bits par canal
  ihdr[9] = 2; // RVB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, Buffer.from([0x4d, 0x58, 0xee]))]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
};

test("l'indépendant à l'honneur retire puis redonne son accord ; « Vous venez de la part de qui ? » se modifie", async ({ page }) => {
  await dismissCookies(page);
  await login(page, ACCOUNTS.commercial);
  await page.goto("/commercial/profil");
  const panel = page.locator("#profil-public");
  await expect(panel.getByRole("heading", { name: "Profil public" })).toBeVisible();
  await expect(panel.getByText("Votre profil est à l’honneur sur l’accueil et la page des profils vérifiés.")).toBeVisible();
  await expect(panel.getByText("Les logos apparaissent ici après vos missions")).toBeVisible();
  await expectAccessible(page);

  const consent = panel.getByLabel("J’accepte d’apparaître sur les pages publiques de Stand-By");
  await expect(consent).toBeChecked();
  await consent.uncheck();
  await panel.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Accord retiré : votre profil n’apparaît plus sur les pages publiques.")).toBeVisible();
  await expect(panel.getByText("L’équipe a mis votre profil à l’honneur : cochez la case pour qu’il apparaisse.")).toBeVisible();
  await page.goto("/profils");
  await expect(page.getByRole("heading", { name: "Karim B." })).toHaveCount(0);

  await page.goto("/commercial/profil");
  await page.locator("#profil-public").getByLabel("J’accepte d’apparaître sur les pages publiques de Stand-By").check();
  await page.locator("#profil-public").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Accord enregistré : votre profil peut apparaître sur les pages publiques.")).toBeVisible();
  await page.goto("/profils");
  await expect(page.getByRole("heading", { name: "Karim B." })).toBeVisible();

  // parrainage modifiable depuis le profil
  await page.goto("/commercial/profil");
  const referral = page.getByLabel("Vous venez de la part de qui ? (facultatif)");
  await referral.fill("École de commerce de Lyon");
  // le formulaire d'identité demande au moins un réseau (le profil de démonstration n'en a pas)
  await page.getByLabel("Profil LinkedIn").fill("linkedin.com/in/karim-demo");
  await page.locator("form", { has: referral }).getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Profil mis à jour.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Vous venez de la part de qui ? (facultatif)")).toHaveValue("École de commerce de Lyon");
});

test("l'équipe enregistre le logo d'une entreprise et son accord, puis le retire", async ({ page }) => {
  await dismissCookies(page);
  await login(page, ACCOUNTS.admin);
  await page.goto("/admin/inscrits");
  const row = page.locator(".brow", { hasText: "Maison Lumen" }).filter({ hasText: "SIRET" });
  await expect(row.getByText("Pas de logo")).toBeVisible();

  // l'accord sans logo est refusé
  await row.getByLabel("Accord écrit de l’entreprise pour afficher ce logo comme référence").check();
  await row.getByRole("button", { name: "Enregistrer le logo" }).click();
  await expect(page.getByText("Ajoutez d’abord le logo de l’entreprise.")).toBeVisible();

  await row.getByLabel("Logo de Maison Lumen").setInputFiles({ name: "lumen.png", mimeType: "image/png", buffer: png(480, 120) });
  await row.getByLabel("Accord écrit de l’entreprise pour afficher ce logo comme référence").check();
  await row.getByRole("button", { name: "Enregistrer le logo" }).click();
  await expect(page.getByText("Logo de l’entreprise enregistré.")).toBeVisible();
  await expect(row.getByText(/référence autorisée le/)).toBeVisible();
  await expect(row.getByRole("img", { name: "Logo de Maison Lumen" })).toBeVisible();

  await row.getByRole("button", { name: "Retirer le logo" }).click();
  await expect(page.getByText("Logo de l’entreprise retiré.")).toBeVisible();
  await expect(row.getByText("Pas de logo")).toBeVisible();
});
