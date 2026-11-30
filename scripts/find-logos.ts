/**
 * Cherche le logo officiel des salons du fichier `scripts/data/salons-2027.json` qui n'en ont pas encore :
 * lit la page d'accueil du site officiel, repère les images marquées « logo » (en-tête en priorité), télécharge
 * chaque candidat avec les mêmes protections que l'import (`fetchRemoteImage`) et garde le premier qui respecte
 * LOGO_RULES. Écrit `logoUrl` dans le fichier (à relire : le logo trouvé peut être celui de l'organisateur).
 *
 *   npx tsx scripts/find-logos.ts            # cherche et écrit
 *   npx tsx scripts/find-logos.ts --dry-run  # affiche seulement
 */
import fs from "node:fs";
import path from "node:path";
import { imageSize, logoFits } from "../lib/logo";
import { assertPublicUrl, fetchRemoteImage } from "../lib/remote-image";

type Salon = { name: string; site: string | null; logoUrl: string | null; [k: string]: unknown };

const FILE = path.join(__dirname, "data", "salons-2027.json");
const DRY = process.argv.includes("--dry-run");
const UA = "Mozilla/5.0 (compatible; StandBy-logo-finder/1.0)";

async function page(url: string): Promise<{ html: string; base: string } | null> {
  try {
    assertPublicUrl(url.replace(/^http:/, "https:"));
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(12000) });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return null;
    const html = (await res.text()).slice(0, 1_500_000);
    return { html, base: res.url };
  } catch {
    return null;
  }
}

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#x2F;/gi, "/").replace(/&#47;/g, "/").trim();

function candidates(html: string, base: string): string[] {
  const headerEnd = Math.max(html.search(/<\/header>/i), 0);
  const found = new Map<string, number>();
  const add = (raw: string | undefined, score: number) => {
    if (!raw) return;
    const v = decode(raw.split(/\s*,\s*/)[0].split(/\s+/)[0]);
    if (!v || v.startsWith("data:")) return;
    let abs: string;
    try {
      abs = new URL(v, base).toString().replace(/^http:/, "https:");
    } catch {
      return;
    }
    if (!/^https:/.test(abs) || /favicon|sprite|icon-|\/icons?\//i.test(abs)) return;
    found.set(abs, Math.max(found.get(abs) ?? -99, score));
  };
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const idx = m.index ?? 0;
    // le lien vers l'accueil qui entoure l'image (classe, titre) dit souvent « logo »
    const around = html.slice(Math.max(0, idx - 300), idx);
    let score = 0;
    if (/logo/i.test(tag)) score += 5;
    if (/class="[^"]*(logo|brand)[^"]*"[^<]*$/i.test(around) || /href="\/"[^<]*$/i.test(around)) score += 3;
    if (headerEnd && idx < headerEnd) score += 3;
    if (idx < html.length * 0.25) score += 1;
    // logos du parc d'exposition, de l'organisateur ou d'un partenaire, pas du salon
    if (/partenaire|partner|sponsor|footer|exposant|organis|viparis|comexposium|micropolis|unimev|esperluette|rx-|gl-events|qr|app-?store|google-?play/i.test(tag)) score -= 6;
    // version blanche (pour fond sombre) : invisible sur les cartes claires du site
    if (/white|blanc|negati|inverse/i.test(tag) && !/fd-blanc|fond-blanc/i.test(tag)) score -= 4;
    if (score < 4) continue;
    const src = tag.match(/\s(?:data-src|data-lazy-src|src)="([^"]+)"/i)?.[1] ?? tag.match(/\ssrcset="([^"]+)"/i)?.[1];
    add(src, score);
  }
  for (const m of html.matchAll(/<meta[^>]+(?:property|name)="og:image"[^>]*>/gi)) {
    const c = m[0].match(/content="([^"]+)"/i)?.[1];
    if (c && /logo/i.test(c)) add(c, 4);
  }
  return [...found.entries()].sort((a, b) => b[1] - a[1]).map(([u]) => u).slice(0, 4);
}

async function findLogo(site: string): Promise<{ url: string; size: string } | { error: string }> {
  const p = await page(site);
  if (!p) return { error: "page inaccessible" };
  const list = candidates(p.html, p.base);
  if (!list.length) return { error: "aucune image « logo »" };
  const problems: string[] = [];
  for (const url of list) {
    try {
      const img = await fetchRemoteImage(url);
      const size = imageSize(img.data, img.ext);
      if (logoFits(size)) return { url, size: size!.vector ? "vectoriel" : `${size!.width}×${size!.height}` };
      problems.push(size ? `${size.width}×${size.height}` : "illisible");
    } catch (e) {
      problems.push(e instanceof Error ? e.message.slice(0, 40) : "erreur");
    }
  }
  return { error: `hors format (${problems.join(", ")})` };
}

async function main() {
  const data: Salon[] = JSON.parse(fs.readFileSync(FILE, "utf8"));
  // `logoNote` : logo déjà trouvé puis refusé au contrôle visuel (version blanche, logo d'un partenaire…)
  const todo = data.filter((e) => e.site && !e.logoUrl && !e.logoNote);
  const bySite = new Map<string, Promise<Awaited<ReturnType<typeof findLogo>>>>();
  let found = 0;
  const queue = [...todo];
  const worker = async () => {
    for (let e = queue.shift(); e; e = queue.shift()) {
      const site = e.site!;
      if (!bySite.has(site)) bySite.set(site, findLogo(site));
      const r = await bySite.get(site)!;
      if ("url" in r) {
        found++;
        e.logoUrl = r.url;
        console.log(`✓ ${e.name} — ${r.size} — ${r.url}`);
      } else console.log(`✗ ${e.name} — ${r.error}`);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  console.log(`\n${found} logos trouvés sur ${todo.length} salons avec site et sans logo ; ${data.filter((e) => e.logoUrl).length}/${data.length} au total.`);
  if (!DRY) fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
}

main();
