import { expect, it } from "vitest";
import { Canape, enjamber, FENETRE, HAUTEUR } from "./silhouettes";

it("tient dans le quart bas de la fenêtre, et plus bas encore sur téléphone", () => {
  expect(HAUTEUR.grande).toBeLessThanOrEqual(FENETRE.h / 4);
  expect(HAUTEUR.petite).toBeLessThan(HAUTEUR.grande);
});

it("finit toujours par se tenir tranquille, même avec trop de monde", () => {
  const canape = new Canape("films");
  for (const n of [3, 0, 40, 1, 6]) {
    canape.asseoir(n);
    let images = 0;
    while (canape.avancer(16)) expect(++images).toBeLessThan(200);
  }
});

it("s'efface quand l'image remplit l'écran", () => {
  expect(enjamber(0)).toEqual({ opacite: 1, echelle: 1, baisse: 0 });
  expect(enjamber(1).opacite).toBeCloseTo(0);
});
