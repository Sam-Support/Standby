import { describe, expect, it } from "vitest";
import { stripImageMetadata } from "./image-meta";

// Métadonnées retirées des photos publiées (position GPS des photos de téléphone)

const segment = (marker: number, payload: Buffer) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
};

const pngChunk = (type: string, data: Buffer) => {
  const b = Buffer.alloc(12 + data.length);
  b.writeUInt32BE(data.length, 0);
  b.write(type, 4, "ascii");
  data.copy(b, 8);
  return b;
};

const webpChunk = (type: string, data: Buffer) => {
  const head = Buffer.alloc(8);
  head.write(type, 0, "ascii");
  head.writeUInt32LE(data.length, 4);
  return Buffer.concat([head, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
};

describe("stripImageMetadata", () => {
  it("JPEG : retire EXIF, IPTC et commentaires, garde l'image", () => {
    const jpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      segment(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "binary")),
      segment(0xe1, Buffer.from("Exif\0\0GPS48.8566N2.3522E", "binary")),
      segment(0xfe, Buffer.from("appareil secret")),
      segment(0xdb, Buffer.alloc(67, 1)),
      Buffer.from([0xff, 0xda, 0x00, 0x08, 1, 2, 3, 4, 5, 6, 0x42, 0x42, 0xff, 0xd9]),
    ]);
    const out = stripImageMetadata(jpeg, "jpg");
    expect(out.includes(Buffer.from("GPS48"))).toBe(false);
    expect(out.includes(Buffer.from("appareil secret"))).toBe(false);
    expect(out.includes(Buffer.from("JFIF"))).toBe(true);
    expect(out.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(out.subarray(-4)).toEqual(Buffer.from([0x42, 0x42, 0xff, 0xd9]));
  });

  it("PNG : retire les blocs de texte et la date", () => {
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      pngChunk("IHDR", Buffer.alloc(13, 1)),
      pngChunk("tEXt", Buffer.from("Comment\0position 48.85N")),
      pngChunk("eXIf", Buffer.from("GPSDATA")),
      pngChunk("IDAT", Buffer.alloc(10, 2)),
      pngChunk("IEND", Buffer.alloc(0)),
    ]);
    const out = stripImageMetadata(png, "png");
    expect(out.includes(Buffer.from("position"))).toBe(false);
    expect(out.includes(Buffer.from("GPSDATA"))).toBe(false);
    expect(out.includes(Buffer.from("IHDR"))).toBe(true);
    expect(out.includes(Buffer.from("IDAT"))).toBe(true);
    expect(out.length).toBe(png.length - (12 + 23) - (12 + 7));
  });

  it("WebP : retire EXIF et XMP, met à jour les drapeaux et la taille", () => {
    const vp8x = Buffer.alloc(10);
    vp8x[0] = 0x08 | 0x04 | 0x10; // EXIF + XMP + transparence
    const body = Buffer.concat([webpChunk("VP8X", vp8x), webpChunk("EXIF", Buffer.from("GPS48")), webpChunk("XMP ", Buffer.from("<x:xmpmeta/>")), webpChunk("VP8L", Buffer.alloc(6, 3))]);
    const head = Buffer.alloc(12);
    head.write("RIFF", 0, "ascii");
    head.writeUInt32LE(body.length + 4, 4);
    head.write("WEBP", 8, "ascii");
    const out = stripImageMetadata(Buffer.concat([head, body]), "webp");
    expect(out.includes(Buffer.from("GPS48"))).toBe(false);
    expect(out.includes(Buffer.from("xmpmeta"))).toBe(false);
    expect(out.readUInt32LE(4)).toBe(out.length - 8);
    expect(out[20] & 0x0c).toBe(0);
    expect(out[20] & 0x10).toBe(0x10);
  });

  it("rend tel quel un fichier à la structure inattendue", () => {
    const junk = Buffer.from("pas une image");
    expect(stripImageMetadata(junk, "jpg")).toBe(junk);
  });
});
