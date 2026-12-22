import { describe, expect, it } from "vitest";
import type { DocSection } from "@/components/doc-page";
import { filled, formatSiren, PUBLISHER, publisherLegalName } from "@/lib/publisher";
import { legalContent } from "./index";

// Textes légaux : identité de l'éditeur (lib/publisher.ts), franchise de TVA, clause de non-contournement.

const text = (sections: DocSection[]) => JSON.stringify(sections);
const section = (sections: DocSection[], title: string) => sections.find((s) => s.title === title);

describe("identité de l'éditeur", () => {
  it("formate le SIREN et le SIRET, et signale une valeur à compléter", () => {
    expect(formatSiren("123456789")).toBe("123\u00a0456\u00a0789");
    expect(formatSiren("12345678900012")).toBe("123\u00a0456\u00a0789\u00a000012");
    expect(filled("", "adresse")).toBe("[adresse]");
    expect(filled("12 rue de la Paix", "adresse")).toBe("12 rue de la Paix");
    expect(publisherLegalName()).toBe(`${PUBLISHER.name} EI (${PUBLISHER.tradeName})`);
  });

  it("figure dans les mentions légales, le mandat et la politique de confidentialité, dans les trois langues", () => {
    for (const lang of ["fr", "en", "es"] as const) {
      const c = legalContent(lang);
      expect(text(c.MENTIONS)).toContain(PUBLISHER.name);
      expect(text(c.MENTIONS)).toContain(PUBLISHER.tradeName);
      expect(text(c.MANDAT_FACTURATION)).toContain(`${PUBLISHER.name} EI`);
      expect(text(c.CONFIDENTIALITE)).toContain(`${PUBLISHER.name} EI`);
      // SIREN, SIRET et adresse de l'entreprise individuelle (registre des entreprises)
      // numéros avec espaces insécables (\s couvre l'espace insécable)
      expect(text(c.MENTIONS)).toMatch(/502\s822\s547/);
      expect(text(c.MENTIONS)).toMatch(/502\s822\s547\s00027/);
      expect(text(c.MENTIONS)).toContain("153 boulevard Brune, 75014 Paris");
      expect(text(c.MANDAT_FACTURATION)).toMatch(/502\s822\s547/);
      // contact : e-mail de Stand-By et téléphone de l'entrepreneur ; aussi dans la confidentialité et l'accessibilité
      expect(text(c.MENTIONS)).toContain("contact@stand-by.fr");
      expect(text(c.MENTIONS)).toMatch(/06\s11\s46\s43\s37/);
      expect(text(c.CONFIDENTIALITE)).toContain("contact@stand-by.fr");
      expect(text(c.ACCESSIBILITE)).toContain("contact@stand-by.fr");
      // plus aucune trace des anciens gabarits de société (capital, RCS)
      expect(text(c.MENTIONS)).not.toMatch(/\[raison sociale\]|\[company name\]|\[razón social\]|RCS de \[ville\]/);
    }
  });

  it("annonce la franchise de TVA quand l'éditeur en relève", () => {
    expect(PUBLISHER.vatFranchise).toBe(true);
    expect(text(legalContent("fr").MENTIONS)).toContain("TVA non applicable, art. 293 B du CGI");
    expect(text(legalContent("en").MENTIONS)).toContain("VAT not applicable, art. 293 B");
  });
});

describe("conditions générales", () => {
  it("CGU et CGV : indemnité de 950 € par profil en cas de contournement, dans les trois langues", () => {
    const titles = { fr: "Non-contournement de la plateforme", en: "No circumvention of the platform", es: "No elusión de la plataforma" };
    for (const lang of ["fr", "en", "es"] as const) {
      const c = legalContent(lang);
      for (const doc of [c.CGU, c.cgv("15 %", ["a"])]) {
        const clause = section(doc, titles[lang]);
        expect(clause, `${lang} : ${titles[lang]}`).toBeDefined();
        expect(text([clause!])).toMatch(/950/);
        expect(text([clause!])).toMatch(/12 (mois|months|meses)/);
      }
    }
  });

  it("CGV : la TVA s'ajoute, ou la mention de franchise remplace la TVA", () => {
    const price = (vatExempt: boolean) => text([section(legalContent("fr").cgv("15 %", ["a"], vatExempt), "Prix")!]);
    expect(price(false)).toContain("la TVA au taux en vigueur s’ajoute");
    expect(price(true)).toContain("TVA non applicable, art. 293 B du CGI");
    expect(price(true)).not.toContain("la TVA au taux en vigueur s’ajoute");
    expect(text(legalContent("fr").cgv("15 %", ["a"], true))).toContain("le cas échéant, de la TVA");
  });
});

describe("textes légaux complets", () => {
  const strings = (v: unknown): string[] =>
    typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === "object" ? Object.values(v).flatMap(strings) : [];

  it("aucune mention « à compléter » entre crochets (surlignée en jaune), dans les trois langues", () => {
    for (const lang of ["fr", "en", "es"] as const) {
      const c = legalContent(lang);
      const docs = [c.MENTIONS, c.MANDAT_FACTURATION, c.CGU, c.cgv("15 %", ["a"]), c.cgv("15 %", ["a"], true), c.CONFIDENTIALITE, c.ACCESSIBILITE];
      for (const s of strings(docs)) expect(s, lang).not.toMatch(/\[[^\]|]+\]/);
    }
  });
});
