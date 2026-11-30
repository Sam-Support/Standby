import { describe, expect, it } from "vitest";
import { assertPublicUrl, checkSvg, fetchRemoteImage, isPrivateAddress, RemoteImageError, sniffImage } from "./remote-image";

// Téléchargement des logos officiels : aucune porte vers le réseau interne (SSRF), type lu dans les octets

describe("adresses des logos", () => {
  it("accepte un site public en https", () => {
    expect(assertPublicUrl("https://www.organisateur.fr/medias/logo.png").hostname).toBe("www.organisateur.fr");
  });

  it.each([
    "http://www.organisateur.fr/logo.png",
    "https://moi:secret@www.organisateur.fr/logo.png",
    "https://www.organisateur.fr:8443/logo.png",
    "https://localhost/logo.png",
    "https://127.0.0.1/logo.png",
    "https://10.0.0.5/logo.png",
    "https://169.254.169.254/latest/meta-data",
    "https://[::1]/logo.png",
    "https://[::ffff:127.0.0.1]/logo.png",
    "https://2130706433/logo.png",
    "https://intranet/logo.png",
    "https://imprimante.local/logo.png",
    "ftp://www.organisateur.fr/logo.png",
    "pas une adresse",
  ])("refuse %s", (url) => {
    expect(() => assertPublicUrl(url)).toThrow(RemoteImageError);
  });

  it("reconnaît les adresses privées, locales et réservées", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.10", "100.64.0.1", "169.254.169.254", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ["8.8.8.8", "151.101.1.69", "2606:4700:4700::1111"]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });

  it("refuse avant toute connexion une adresse interne", async () => {
    await expect(fetchRemoteImage("https://127.0.0.1/logo.png")).rejects.toThrow(/adresse IP/);
  });
});

describe("contenu téléchargé", () => {
  it("lit le type dans les octets, pas dans l'extension", () => {
    expect(sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))).toBe("png");
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe("jpg");
    expect(sniffImage(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "binary"))).toBe("webp");
    expect(sniffImage(Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe("svg");
    expect(sniffImage(Buffer.from("<!DOCTYPE html><html><body>Accès refusé</body></html>"))).toBeNull();
  });

  it("refuse un SVG qui contient du code", () => {
    expect(() => checkSvg('<svg><script>alert(1)</script></svg>')).toThrow(/code/);
    expect(() => checkSvg('<svg onload="alert(1)"></svg>')).toThrow(/code/);
    expect(() => checkSvg('<svg><a href="javascript:alert(1)">x</a></svg>')).toThrow(/code/);
    expect(() => checkSvg('<svg><foreignObject><div/></foreignObject></svg>')).toThrow(/code/);
    expect(() => checkSvg('<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>')).not.toThrow();
  });
});
