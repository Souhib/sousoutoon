import { expect, it } from "vitest";
import { ambiance, ciel, estJour } from "./ciel";

const a = (h: number, m = 0): number => new Date(2026, 6, 18, h, m).getTime();

it("fait jour à quatorze heures, nuit à une heure et demie", () => {
  expect(estJour(ciel(a(14)))).toBe(true);
  expect(estJour(ciel(a(20, 15)))).toBe(true);
  expect(estJour(ciel(a(22, 17)))).toBe(false);
  expect(estJour(ciel(a(1, 30)))).toBe(false);
  expect(ciel(a(1, 30)).soleil).toBe(0);
  expect(ciel(a(14)).lampes).toBeLessThan(0.05);
});

it("ne change jamais d'un coup, minuit compris", () => {
  let avant = ciel(a(0));
  for (let m = 1; m <= 24 * 60; m++) {
    const c = ciel(a(0, m));
    for (const cle of ["dome", "soleil", "lampes"] as const)
      expect(Math.abs(c[cle] - avant[cle])).toBeLessThan(0.04);
    for (const i of [0, 1, 2] as const)
      for (const j of [0, 1, 2] as const)
        expect(Math.abs(c.couleurs[i][j] - avant.couleurs[i][j])).toBeLessThan(6);
    avant = c;
  }
});

it("dit quand un texte posé sur le ciel ou sur les stores doit être sombre", () => {
  const vrai = (h: number, m = 0) => ambiance(a(h, m), false);
  expect(vrai(14)).toEqual({ soleil: true, clair: true });
  expect(vrai(7, 45)).toEqual({ soleil: false, clair: true });
  expect(vrai(20, 45)).toEqual({ soleil: true, clair: false });
  expect(vrai(1, 30)).toEqual({ soleil: false, clair: false });
});

it("sur l'immeuble fixe, n'écrit sombre que sur l'image de jour", () => {
  // À 20 h 50 le soleil donne encore, mais c'est déjà l'image de nuit.
  expect(ambiance(a(20, 50), false).soleil).toBe(true);
  expect(ambiance(a(20, 50), true).soleil).toBe(false);
  for (let m = 0; m < 24 * 60; m++)
    expect(ambiance(a(0, m), true).soleil).toBe(estJour(ciel(a(0, m))));
});
