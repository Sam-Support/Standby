import dns from "node:dns";
import https from "node:https";
import net from "node:net";

/**
 * Téléchargement d'une image distante (logos officiels des salons, importés par l'équipe) sans ouvrir de porte vers
 * le réseau interne (SSRF) :
 * - https sur le port 443 seulement, pas d'identifiants dans l'adresse, pas d'adresse IP ni d'hôte local ;
 * - le nom est résolu ici et l'adresse épinglée : toute adresse privée, locale ou réservée est refusée, y compris
 *   après une redirection (3 au plus, chacune recontrôlée) ;
 * - 10 secondes et 2 Mo au plus, pas de compression ;
 * - le type est lu dans les octets (PNG, JPEG, WebP ou SVG), pas dans l'extension ; un SVG qui contient du code est refusé.
 */

export class RemoteImageError extends Error {}

export type RemoteImage = { data: Buffer; ext: "png" | "jpg" | "webp" | "svg" };

const BLOCKED = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  BLOCKED.addSubnet(address, prefix, "ipv4");
}
for (const [address, prefix] of [
  ["::", 128],
  ["::1", 128],
  // pas de « ::ffff:0:0/96 » ici : Node l'applique aussi aux adresses IPv4 (toutes bloquées) ; les adresses IPv4
  // mappées sont refusées plus bas par leur préfixe
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  BLOCKED.addSubnet(address, prefix, "ipv6");
}

/** Adresse privée, locale, réservée ou illisible ? */
export function isPrivateAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return BLOCKED.check(ip, "ipv4");
  if (family === 6) {
    if (/^::ffff:/i.test(ip)) return true; // IPv4 mappée : jamais utile pour un logo public
    return BLOCKED.check(ip, "ipv6");
  }
  return true;
}

/** Contrôle l'adresse avant toute connexion. */
export function assertPublicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new RemoteImageError("Adresse du logo invalide.");
  }
  if (url.protocol !== "https:") throw new RemoteImageError("Adresse du logo refusée : https uniquement.");
  if (url.username || url.password) throw new RemoteImageError("Adresse du logo refusée : identifiants interdits.");
  if (url.port && url.port !== "443") throw new RemoteImageError("Adresse du logo refusée : port non standard.");
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (net.isIP(host)) throw new RemoteImageError("Adresse du logo refusée : utilisez le nom du site, pas une adresse IP.");
  if (!host.includes(".") || /(^|\.)(localhost|local|internal|lan|home|corp)$/.test(host)) {
    throw new RemoteImageError("Adresse du logo refusée : site non public.");
  }
  return url;
}

/** Type d'image d'après les premiers octets ; null si ce n'est pas une image acceptée. */
export function sniffImage(b: Buffer): RemoteImage["ext"] | null {
  if (b.length >= 8 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG") return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  const head = b.subarray(0, 4096).toString("utf8").replace(/^﻿/, "").trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(head)) return "svg";
  return null;
}

/** Un SVG ne doit contenir ni script, ni gestionnaire d'événement, ni contenu HTML embarqué, ni entité XML. */
export function checkSvg(text: string) {
  if (/<script|<foreignObject|<!ENTITY|javascript:|\son[a-z]+\s*=/i.test(text)) {
    throw new RemoteImageError("SVG refusé : il contient du code.");
  }
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void;

/** Résolution DNS épinglée : toutes les adresses du nom doivent être publiques. */
function pinnedLookup(hostname: string, options: dns.LookupOptions, callback: LookupCallback) {
  dns.lookup(hostname, { all: true, verbatim: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) {
      return callback(Object.assign(new RemoteImageError("Adresse du logo refusée : réseau privé."), { code: "EPRIVATE" }), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

function get(url: URL, deadline: number, maxBytes: number): Promise<{ redirect?: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return reject(new RemoteImageError("Délai dépassé."));
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const req = https.request(
      url,
      {
        method: "GET",
        lookup: pinnedLookup as unknown as net.LookupFunction,
        headers: { "User-Agent": "StandBy-Logos/1.0", Accept: "image/*", "Accept-Encoding": "identity" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return finish(() => resolve({ redirect: res.headers.location, body: Buffer.alloc(0) }));
        }
        if (status !== 200) {
          res.resume();
          return finish(() => reject(new RemoteImageError(`Le site a répondu ${status}.`)));
        }
        if (Number(res.headers["content-length"] ?? 0) > maxBytes) {
          res.destroy();
          return finish(() => reject(new RemoteImageError("Logo trop lourd (2 Mo au maximum).")));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            res.destroy();
            finish(() => reject(new RemoteImageError("Logo trop lourd (2 Mo au maximum).")));
          } else chunks.push(chunk);
        });
        res.on("end", () => finish(() => resolve({ body: Buffer.concat(chunks) })));
        res.on("error", (e) => finish(() => reject(new RemoteImageError(`Téléchargement interrompu : ${e.message}`))));
      },
    );
    const timer = setTimeout(() => {
      req.destroy();
      finish(() => reject(new RemoteImageError("Délai dépassé.")));
    }, remaining);
    req.on("error", (e) => finish(() => reject(e instanceof RemoteImageError ? e : new RemoteImageError(`Téléchargement impossible : ${e.message}`))));
    req.end();
  });
}

export async function fetchRemoteImage(raw: string, opts: { maxBytes?: number; timeoutMs?: number; maxRedirects?: number } = {}): Promise<RemoteImage> {
  const maxBytes = opts.maxBytes ?? 2_000_000;
  const deadline = Date.now() + (opts.timeoutMs ?? 10_000);
  const maxRedirects = opts.maxRedirects ?? 3;
  let url = assertPublicUrl(raw);
  for (let hop = 0; ; hop++) {
    const res = await get(url, deadline, maxBytes);
    if (res.redirect) {
      if (hop >= maxRedirects) throw new RemoteImageError("Trop de redirections.");
      url = assertPublicUrl(new URL(res.redirect, url).toString());
      continue;
    }
    const ext = sniffImage(res.body);
    if (!ext) throw new RemoteImageError("Le fichier n’est pas une image PNG, JPG, WebP ou SVG.");
    if (ext === "svg") checkSvg(res.body.toString("utf8"));
    return { data: res.body, ext };
  }
}
