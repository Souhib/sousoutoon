import { describe, expect, it } from "vitest";
import { categorieDe, CHAINES } from "../api/chaines";
import { type ChaineId } from "../api/types";
import { priseDe, reposer } from "../immeuble/lieux";
import { MONDES } from "../immeuble/mondes";
import { type Boite, plusProche, type Sens } from "./voisinage";

const b = (x: number, y: number, l = 100, h = 40): Boite => ({ x, y, l, h });

describe("la télécommande", () => {
  const rang = [b(0, 500), b(120, 500), b(400, 500)];
  it("va au voisin de la même rangée", () => {
    expect(plusProche(rang[0]!, rang.slice(1), "droite")).toBe(0);
    expect(plusProche(rang[2]!, rang.slice(0, 2), "gauche")).toBe(1);
    expect(plusProche(rang[2]!, rang.slice(0, 2), "droite")).toBe(-1);
  });
  it("ne saute pas d'étage à gauche ni à droite", () => {
    expect(plusProche(b(0, 500), [b(200, 100)], "droite")).toBe(-1);
  });
  it("préfère sa rangée, mais accepte celle qui la touche au bout du chemin", () => {
    const accroche = b(300, 380, 120, 112);
    expect(plusProche(b(0, 500), [accroche, b(600, 500)], "droite")).toBe(1);
    expect(plusProche(b(180, 500), [accroche], "droite")).toBe(0);
  });
  it("trouve une longue corde au-dessus de n'importe quel bouton", () => {
    const corde = b(0, 400, 1200, 60);
    const stores = b(900, 0, 200, 80);
    expect(plusProche(b(1000, 500), [stores, corde], "haut")).toBe(1);
  });
  it("descend au plus en face quand plusieurs éléments s'alignent", () => {
    const dessous = [b(0, 200), b(240, 200), b(480, 200)];
    expect(plusProche(b(250, 100), dessous, "bas")).toBe(1);
  });
});

/** Les fenêtres telles que l'atelier les a posées, et la chaîne où mène chaque flèche. */
describe("les flèches sur la façade", () => {
  const depuis = (debout: boolean, l: number, h: number) => {
    const repos = reposer(MONDES[debout ? "telephone" : "bureau"].facade, { l, h });
    return (id: ChaineId, sens: Sens): ChaineId | undefined => {
      const autres = CHAINES.filter((c) => c !== id);
      const prises = autres.map((c) => priseDe(repos, c));
      return autres[plusProche(priseDe(repos, id), prises, sens)];
    };
  };
  const suivre = (va: ReturnType<typeof depuis>, sens: Sens, depart: ChaineId) => {
    const chemin = [depart];
    for (let id = va(depart, sens); id && chemin.length < 11; id = va(id, sens)) chemin.push(id);
    return chemin.join(" ");
  };

  it.each([
    [1280, 720],
    [1440, 900],
    [2560, 1440],
  ])("à %i × %i, longent les étages, d'une jumelle à l'autre puis à la paire d'à côté", (l, h) => {
    const va = depuis(false, l, h);
    expect(suivre(va, "droite", "series")).toBe("series series-2 films films-2");
    expect(suivre(va, "gauche", "films-2")).toBe("films-2 films series-2 series");
    const bas = "animes animes-2 dessins-animes dessins-animes-2 spectacles spectacles-2";
    expect(suivre(va, "droite", "animes")).toBe(bas);
    expect(suivre(va, "gauche", "spectacles-2")).toBe(bas.split(" ").reverse().join(" "));
  });

  it.each([
    [1280, 720],
    [1440, 900],
    [2560, 1440],
  ])("à %i × %i, changent d'étage au plus en face", (l, h) => {
    const va = depuis(false, l, h);
    const dessous = (["series", "series-2", "films", "films-2"] as const).map((c) => va(c, "bas"));
    expect(dessous).toEqual(["animes", "animes-2", "dessins-animes-2", "spectacles-2"]);
    const dessus = CHAINES.filter((c) => !["series", "films"].includes(categorieDe(c))).map((c) =>
      va(c, "haut"),
    );
    expect(dessus).toEqual(["series", "series-2", "series-2", "films", "films-2", "films-2"]);
    expect(va("films", "haut")).toBeUndefined();
    expect(va("dessins-animes", "bas")).toBeUndefined();
  });

  it("au téléphone, descendent la même colonne, les films en tête", () => {
    const va = depuis(true, 390, 844);
    const rangs = ["films", "series", "animes", "dessins-animes", "spectacles"];
    expect(suivre(va, "bas", "films")).toBe(rangs.join(" "));
    expect(suivre(va, "bas", "films-2")).toBe(rangs.map((c) => `${c}-2`).join(" "));
    expect(va("films", "droite")).toBe("films-2");
    expect(va("films-2", "droite")).toBeUndefined();
  });
});

it("sous les stores du lecteur, garde sa ligne d'une catégorie à l'autre", () => {
  const lignes = [b(0, 40, 240, 36), b(0, 76, 240, 36), b(280, 40, 240, 36), b(280, 76, 240, 36)];
  const [une, deux, ...autres] = lignes as [Boite, Boite, ...Boite[]];
  expect(plusProche(une, autres, "droite")).toBe(0);
  expect(plusProche(deux, autres, "droite")).toBe(1);
  expect(plusProche(une, [autres[0]!, deux], "bas")).toBe(1);
});
