import { expect, it } from "vitest";
import { CHAINES } from "../api/chaines";
import { MONDES } from "./mondes";
import { Canape, enjamber, FENETRE, hauteurPour } from "./silhouettes";

it("tient dans le quart bas de la fenêtre, et plus bas encore dans une petite", () => {
  const { bureau, telephone } = MONDES;
  const hauteurs = (f: typeof bureau.facade) =>
    CHAINES.map((id) => hauteurPour(f.fenetres[id].image.l));
  for (const h of [...hauteurs(bureau.facade), ...hauteurs(telephone.facade)])
    expect(h).toBeLessThanOrEqual(FENETRE.h / 4);
  const { films, animes } = bureau.facade.fenetres;
  expect(hauteurPour(films.image.l)).toBeGreaterThan(hauteurPour(animes.image.l));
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
