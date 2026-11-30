/**
 * Retire les métadonnées d'une photo avant de la publier (position GPS, appareil, date, auteur…), sans
 * bibliothèque d'images : on recopie le fichier en sautant les blocs de métadonnées.
 * - JPEG : segments APP1 (EXIF, XMP), APP13 (IPTC) et COM ;
 * - PNG : blocs eXIf, tEXt, iTXt, zTXt et tIME ;
 * - WebP : blocs EXIF et « XMP  » (et les drapeaux correspondants de VP8X).
 * Un fichier à la structure inattendue est rendu tel quel (il a déjà passé le contrôle de imageSize).
 */
export function stripImageMetadata(data: Buffer, ext: string): Buffer {
  const e = ext.toLowerCase();
  if (e === "jpg" || e === "jpeg") return stripJpeg(data);
  if (e === "png") return stripPng(data);
  if (e === "webp") return stripWebp(data);
  return data;
}

const JPEG_DROP = new Set([0xe1, 0xed, 0xfe]);

function stripJpeg(d: Buffer): Buffer {
  if (d.length < 4 || d[0] !== 0xff || d[1] !== 0xd8) return d;
  const parts: Buffer[] = [d.subarray(0, 2)];
  let i = 2;
  while (i + 2 <= d.length) {
    if (d[i] !== 0xff) return d;
    const marker = d[i + 1];
    if (marker === 0xff) {
      i += 1; // octet de bourrage
      continue;
    }
    if (marker === 0xda) {
      // début des données d'image : le reste est recopié tel quel
      parts.push(d.subarray(i));
      return Buffer.concat(parts);
    }
    if ((marker >= 0xd0 && marker <= 0xd9) || marker === 0x01) {
      parts.push(d.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 4 > d.length) return d;
    const len = d.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > d.length) return d;
    if (!JPEG_DROP.has(marker)) parts.push(d.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return d;
}

const PNG_DROP = new Set(["eXIf", "tEXt", "iTXt", "zTXt", "tIME"]);

function stripPng(d: Buffer): Buffer {
  if (d.length < 8 || d.toString("ascii", 1, 4) !== "PNG") return d;
  const parts: Buffer[] = [d.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= d.length) {
    const len = d.readUInt32BE(i);
    const type = d.toString("ascii", i + 4, i + 8);
    const end = i + 12 + len;
    if (end > d.length) return d;
    if (!PNG_DROP.has(type)) parts.push(d.subarray(i, end));
    i = end;
    if (type === "IEND") break;
  }
  return Buffer.concat(parts);
}

function stripWebp(d: Buffer): Buffer {
  if (d.length < 12 || d.toString("ascii", 0, 4) !== "RIFF" || d.toString("ascii", 8, 12) !== "WEBP") return d;
  const parts: Buffer[] = [];
  let i = 12;
  while (i + 8 <= d.length) {
    const type = d.toString("ascii", i, i + 4);
    const size = d.readUInt32LE(i + 4);
    if (i + 8 + size > d.length) return d;
    const end = Math.min(d.length, i + 8 + size + (size % 2));
    if (type !== "EXIF" && type !== "XMP ") {
      let chunk = d.subarray(i, end);
      if (type === "VP8X" && size >= 1) {
        chunk = Buffer.from(chunk);
        chunk[8] &= ~0x0c; // plus de drapeaux EXIF (0x08) ni XMP (0x04)
      }
      parts.push(chunk);
    }
    i = end;
  }
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(12);
  head.write("RIFF", 0, "ascii");
  head.writeUInt32LE(body.length + 4, 4);
  head.write("WEBP", 8, "ascii");
  return Buffer.concat([head, body]);
}
