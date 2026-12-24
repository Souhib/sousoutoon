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
  expect(ambiance(a(14))).toEqual({ soleil: true, clair: true });
  expect(ambiance(a(7, 45))).toEqual({ soleil: false, clair: true });
  expect(ambiance(a(20, 45))).toEqual({ soleil: true, clair: false });
  expect(ambiance(a(1, 30))).toEqual({ soleil: false, clair: false });
});
