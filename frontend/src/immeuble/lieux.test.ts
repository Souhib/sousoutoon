import { describe, expect, it } from "vitest";
import { paireDe } from "../api/chaines";
import { CATEGORIES } from "../api/types";
import { parEtages, priseDe, reposer } from "./lieux";
import { MONDES } from "./mondes";

describe("les boutons de la façade", () => {
  it.each([
    ["sur un ordinateur", MONDES.bureau.facade, { l: 1440, h: 900 }],
    ["sur un petit écran", MONDES.bureau.facade, { l: 1280, h: 720 }],
    ["au téléphone", MONDES.telephone.facade, { l: 390, h: 844 }],
  ])("%s, se partagent le nom par le milieu, sans rien entre les deux", (_, facade, ecran) => {
    const repos = reposer(facade, ecran);
    for (const c of CATEGORIES) {
      const store = repos.stores[c];
      const milieu = store.x + store.l / 2;
      const [une, deux] = paireDe(c).map((id) => priseDe(repos, id)) as [Prise, Prise];
      expect(une.x + une.l, c).toBeCloseTo(milieu, 6);
      expect(deux.x, c).toBeCloseTo(milieu, 6);
      // Un pixel de part et d'autre, sur toute la hauteur du nom : quelqu'un répond.
      for (const [prise, x] of [
        [une, milieu - 1],
        [deux, milieu + 1],
      ] as const) {
        expect(prise.x < x && x < prise.x + prise.l, c).toBe(true);
        expect(prise.y < store.y && store.y + store.h < prise.y + prise.h, c).toBe(true);
      }
    }
  });
});
type Prise = ReturnType<typeof priseDe>;

it("lit les stores comme on les voit : étage par étage, de gauche à droite", () => {
  const dessous = ["animes", "dessins-animes", "spectacles"];
  expect(parEtages(MONDES.bureau.facade)).toEqual(["series", "films", ...dessous]);
  expect(parEtages(MONDES.telephone.facade)).toEqual(["films", "series", ...dessous]);
});
