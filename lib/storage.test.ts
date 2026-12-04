import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { deleteFile, getFile, putFile } from "@/lib/storage";

/**
 * Stockage Supabase simulé, avec le routage de l'API Storage qui nous concerne : « GET /object/public/<bucket>/… »
 * est l'adresse publique d'un fichier, même quand elle a été construite comme un téléchargement du bucket « public ».
 */
const BASE = "https://exemple.supabase.co";
const objects = new Map<string, Buffer>(); // « bucket/chemin »

async function fakeStorage(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const route = decodeURIComponent(new URL(String(input)).pathname).replace("/storage/v1/object/", "");
  if (method === "GET") {
    const isPublicRoute = route.startsWith("public/");
    const key = isPublicRoute ? route.slice("public/".length) : route;
    // l'adresse publique n'ouvre que le bucket « public », le seul public
    const data = isPublicRoute && !key.startsWith("public/") ? undefined : objects.get(key);
    return data ? new Response(new Uint8Array(data)) : Response.json({ message: "Bucket not found" }, { status: 400 });
  }
  if (method === "DELETE") {
    const { prefixes } = JSON.parse(String(init?.body)) as { prefixes: string[] };
    for (const p of prefixes) objects.delete(`${route}/${p}`);
    return Response.json([]);
  }
  objects.set(route, Buffer.from(init?.body as Uint8Array));
  return Response.json({ Key: route });
}

describe("stockage Supabase", () => {
  beforeEach(() => {
    objects.clear();
    vi.stubEnv("SUPABASE_URL", BASE);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "cle-de-test");
    vi.stubGlobal("fetch", vi.fn(fakeStorage));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test.each(["public/avatars/photo.jpg", "public/events/logo.png", "private/freelancers/abc/piece.pdf"])(
    "un fichier envoyé se relit : %s",
    async (key) => {
      await putFile(key, Buffer.from("contenu"), key);
      expect((await getFile(key))?.toString()).toBe("contenu");
    },
  );

  test("un fichier absent donne null", async () => {
    expect(await getFile("public/avatars/absent.jpg")).toBeNull();
  });

  test.each(["%2e%2e", "%2E.", "..", ".", ".. ", ".\t.", "a?b", "a#b", "a\\b", ""])(
    "un segment douteux est refusé avant tout appel : %j",
    async (segment) => {
      const key = `private/freelancers/abc/${segment}/piece.pdf`;
      await expect(getFile(key)).rejects.toThrow("Clé de stockage invalide");
      await expect(putFile(key, Buffer.from("x"), "piece.pdf")).rejects.toThrow("Clé de stockage invalide");
      await expect(deleteFile(key)).rejects.toThrow("Clé de stockage invalide");
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  test("les noms avec espaces, accents et parenthèses restent acceptés", async () => {
    const key = "private/companies/abc/Plaquette été (v2).pdf";
    await putFile(key, Buffer.from("pdf"), "p.pdf");
    expect((await getFile(key))?.toString()).toBe("pdf");
  });

  test("les anciennes clés « public/public/… » désignent le même fichier, en lecture comme au retrait", async () => {
    await putFile("public/events/logo.png", Buffer.from("logo"), "logo.png");
    expect((await getFile("public/public/events/logo.png"))?.toString()).toBe("logo");
    await deleteFile("public/public/events/logo.png");
    expect(objects.size).toBe(0);
  });
});
