import { describe, expect, it } from "vitest";
import { fleche } from "../corde/fil";
import { grille, NEUF_HEURES as T, passage } from "../essais/fabrique";
import { type Cotes, etendre, forme, PROPORTIONS } from "./etendre";

const COTES: Cotes = {
  h: 200,
  dit: 80,
  ecart: 30,
  marge: 60,
  largeurMin: 1440,
  haut: 34,
  creux: 9,
  lourd: 0.026,
  lMin: 118,
};

describe("la forme d'un drap", () => {
  it("suit la durée du programme", () => {
    expect(forme(passage(1, T, 22))).toMatch(/^p/);
    expect(forme(passage(1, T, 45))).toBe("l2");
    expect(forme(passage(1, T, 110))).toBe("l1");
  });
  it("devient une affiche quand il n'y a pas de fond", () => {
    const images = { fond: null, affiche: "/images/1/affiche", logo: null };
    expect(forme(passage(1, T, 110, { images }))).toMatch(/^p/);
  });
});

describe("la corde à linge", () => {
  const minutes = [22, 110, 45, 22, 110, 95, 22, 22, 45, 110, 90];
  it("ne laisse jamais deux draps se toucher", () => {
    const { draps, largeur } = etendre(grille(minutes), COTES);
    draps.forEach((d, i) => {
      const suivant = draps[i + 1];
      if (suivant) expect(suivant.x - d.x - d.l).toBeGreaterThanOrEqual(COTES.ecart - 0.01);
    });
    const dernier = draps.at(-1)!;
    expect(dernier.x + dernier.l).toBeLessThan(largeur);
  });
  it("garde les proportions des tissus peints", () => {
    for (const d of etendre(grille(minutes), COTES).draps)
      expect(d.l / COTES.h).toBeCloseTo(PROPORTIONS[d.forme]);
  });
  it("va d'un bord à l'autre même avec un seul programme", () => {
    expect(etendre(grille([20]), COTES).largeur).toBe(1440);
    expect(etendre([], COTES).draps).toEqual([]);
  });
  it("reste assez tendue pour que onze draps tiennent à l'écran", () => {
    const { draps } = etendre(grille(minutes), COTES);
    expect(Math.max(...draps.map((d) => d.y))).toBeLessThan(COTES.haut + 30);
  });
});

describe("la flèche d'une corde", () => {
  it("est nulle aux poulies et descend sous un poids", () => {
    const poids = [{ a: 0.3, p: 10 }];
    expect(fleche(0, 9, poids)).toBe(0);
    expect(fleche(1, 9, poids)).toBe(0);
    expect(fleche(0.3, 9, poids)).toBeGreaterThan(fleche(0.3, 9, []));
  });
});
