import { afterEach, describe, expect, it, vi } from "vitest";
import { passage, seance } from "../essais/fabrique";
import { api, ErreurApi } from "./client";

const repondre = (corps: unknown, status = 200, entetes: Record<string, string> = {}) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(corps), { status, headers: entetes }))),
  );
const refus = async (): Promise<ErreurApi> => {
  try {
    await api.moi();
  } catch (e) {
    if (e instanceof ErreurApi) return e;
  }
  throw new Error("aucun refus");
};
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("les refus du serveur", () => {
  it("gardent leur code et l'attente demandée", async () => {
    repondre({ status: 503, code: "complet", detail: "" }, 503, { "Retry-After": "8" });
    expect(await refus()).toMatchObject({ code: "complet", status: 503, attendre_ms: 8000 });
  });
  it("sans code, un 403 reste un refus d'entrer", async () => {
    repondre("Forbidden", 403);
    expect(await refus()).toMatchObject({ code: "interdit" });
  });
  it("un 502 du proxy est une coupure, pas un fichier en panne", async () => {
    repondre("Bad gateway", 502);
    expect(await refus()).toMatchObject({ code: "reseau" });
    repondre({ status: 502, code: "illisible", detail: "" }, 502);
    expect(await refus()).toMatchObject({ code: "illisible" });
  });

  it("un serveur qui démarre est absent, pas en panne", async () => {
    repondre({ status: 503, code: "interne", detail: "" }, 503, { "Retry-After": "5" });
    expect(await refus()).toMatchObject({ code: "reseau" });
    repondre({ status: 500, code: "interne", detail: "" }, 500);
    expect(await refus()).toMatchObject({ code: "interne" });
  });
  it("le silence aussi", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    expect(await refus()).toMatchObject({ code: "reseau", status: 0 });
  });
});

describe("une séance", () => {
  it("laisse au serveur le temps d'essayer la copie, puis la conversion", async () => {
    const delai = vi.spyOn(AbortSignal, "timeout");
    repondre(seance(passage(1, 0, 90), 0));
    await api.ouvrir({
      chaine: "films",
      seq: null,
      position_ms: null,
      codecs: [],
      qualite: "auto",
      audio: null,
      incruste: null,
    });
    // Examen 10 s, index 3 s, copie 4 s, conversion 15 s.
    expect(delai.mock.calls[0]?.[0]).toBeGreaterThan(32_000);
  });

  it("arrive avec un titre soigné", async () => {
    repondre(seance(passage(1, 0, 90, { titre: "L'Homme qui repassait la mer: le retour" }), 0));
    const s = await api.ouvrir({
      chaine: "films",
      seq: null,
      position_ms: null,
      codecs: [],
      qualite: "auto",
      audio: null,
      incruste: null,
    });
    expect(s.passage.titre).toBe("L’Homme qui repassait la mer : le retour");
  });
});
