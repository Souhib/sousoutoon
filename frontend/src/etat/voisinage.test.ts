import { describe, expect, it } from "vitest";
import { type Boite, plusProche } from "./voisinage";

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
