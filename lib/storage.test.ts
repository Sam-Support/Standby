import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Lecture des fichiers sur Supabase Storage : le bucket « public » porte le nom de la route publique de Supabase
// (/object/public/<bucket>/…), download() y échoue ; ses objets sont lus par leur adresse publique.

const SUPABASE = "https://exemple.supabase.co";
const fetchMock = vi.fn<typeof fetch>();

vi.mock("@/lib/integrations/supabase", () => ({
  supabaseEnabled: () => true,
  supabaseAdmin: () => createClient(SUPABASE, "cle-de-test", { global: { fetch: (...a: Parameters<typeof fetch>) => fetchMock(...a) } }),
}));

const { getFile, storageLocation } = await import("./storage");

const urlOf = (call: Parameters<typeof fetch>) => (call[0] instanceof Request ? call[0].url : String(call[0]));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", (...a: Parameters<typeof fetch>) => fetchMock(...a));
});
afterEach(() => vi.unstubAllGlobals());

describe("clés de stockage", () => {
  it("sépare le bucket et le chemin ; l'ancienne forme « public/public/… » désigne le même objet", () => {
    expect(storageLocation("public/events/a.png")).toEqual({ bucket: "public", objectPath: "events/a.png" });
    expect(storageLocation("public/public/events/a.png")).toEqual({ bucket: "public", objectPath: "events/a.png" });
    expect(storageLocation("private/public/x.pdf")).toEqual({ bucket: "private", objectPath: "public/x.pdf" });
  });

  it("refuse un autre bucket, un segment vide ou « .. »", () => {
    for (const key of ["autre/x.png", "public/../x.png", "public//x.png", "public"]) {
      expect(() => storageLocation(key), key).toThrow("Clé de stockage invalide");
    }
  });
});

describe("getFile avec Supabase", () => {
  it("lit un objet du bucket public par son adresse publique, pour les deux formes de clé", async () => {
    for (const key of ["public/events/logo.png", "public/public/events/logo.png"]) {
      fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
      expect(await getFile(key)).toEqual(Buffer.from([1, 2, 3]));
      expect(urlOf(fetchMock.mock.calls.at(-1)!)).toBe(`${SUPABASE}/storage/v1/object/public/public/events/logo.png`);
    }
  });

  it("renvoie null si l'objet public est introuvable ou si le réseau échoue", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 400 }));
    expect(await getFile("public/avatars/absent.jpg")).toBeNull();
    fetchMock.mockRejectedValueOnce(new Error("réseau"));
    expect(await getFile("public/avatars/absent.jpg")).toBeNull();
  });

  it("lit un objet privé par le client authentifié (/object/private/…)", async () => {
    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([9]), { status: 200 }));
    expect(await getFile("private/bookings/b1/devis.pdf")).toEqual(Buffer.from([9]));
    const call = fetchMock.mock.calls.at(-1)!;
    expect(urlOf(call)).toBe(`${SUPABASE}/storage/v1/object/private/bookings/b1/devis.pdf`);
  });
});
