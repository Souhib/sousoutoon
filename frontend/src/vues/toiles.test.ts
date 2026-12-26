import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { accorder } from "./toiles";

/* jsdom ne met rien en page. Ici, une lettre fait la moitié de son corps, et une ligne se coupe où il faut. */
const LARGEUR = 200;
const LIGNE = 1.06;
const lettres = (e: Element) =>
  parseFloat(e.closest<HTMLElement>(".paire")!.style.getPropertyValue("--lettres"));
const longueur = (e: Element) => (e.textContent.length * lettres(e)) / 2;
const surDeux = (e: Element) => e.closest(".fenetre")!.classList.contains("long");
const lignes = (e: Element) => Math.ceil(longueur(e) / LARGEUR);

beforeEach(() => {
  const mesurer = (nom: string, f: (e: Element) => number) => {
    vi.spyOn(Element.prototype, nom as "scrollWidth", "get").mockImplementation(function (
      this: Element,
    ) {
      return f(this);
    });
  };
  mesurer("clientWidth", () => LARGEUR);
  mesurer("scrollWidth", (e) => (surDeux(e) ? LARGEUR : Math.max(LARGEUR, longueur(e))));
  mesurer("clientHeight", (e) => Math.min(2, lignes(e)) * LIGNE * lettres(e));
  mesurer("scrollHeight", (e) => lignes(e) * LIGNE * lettres(e));
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** Une paire de toiles de 90 px, comme à 1440 × 900 : un titre de 24 px, ou deux lignes de 22 px. */
const paire = (titres: readonly [string, string], classe = "") => {
  const e = document.createElement("section");
  e.className = `paire ${classe}`;
  e.innerHTML = titres
    .map((t) => {
      const heure = `<span class="quand"> 1 h 28</span>`;
      return `<button class="fenetre"><span class="dit"><span class="titre">${t}</span>${heure}</span></button>`;
    })
    .join("");
  e.style.setProperty("--titre", "24px");
  e.style.setProperty("--long", "22px");
  return e;
};
const vu = (e: HTMLElement) => {
  accorder(e);
  return {
    lettres: parseFloat(e.style.getPropertyValue("--lettres")),
    longs: [...e.querySelectorAll(".fenetre")].map((b) => b.classList.contains("long")),
    deux: e.classList.contains("deux"),
  };
};
const COURT = "Colosse 7";
const UN_PEU_LONG = "Le Club des lézards";
const LONG = "L’Académie des pâtissiers";
const TRES_LONG = "Les Mésaventures de Capuchon à la mer";
/** La taille où ce titre remplit tout juste ses lignes. */
const juste = (titre: string, sur: 1 | 2) => (2 * sur * LARGEUR) / titre.length;

it("deux titres courts restent en grand", () => {
  expect(vu(paire([COURT, COURT]))).toEqual({ lettres: 24, longs: [false, false], deux: false });
});

it("un titre à peine trop long serre un peu les deux, au lieu de rapetisser seul", () => {
  const { lettres: l, longs, deux } = vu(paire([COURT, UN_PEU_LONG]));
  expect({ longs, deux }).toEqual({ longs: [false, false], deux: false });
  expect(l).toBeLessThan(24);
  expect(l).toBeCloseTo(juste(UN_PEU_LONG, 1), 0);
});

it("un titre qui se serrerait trop passe à deux lignes, et sa voisine garde les mêmes lettres", () => {
  expect(vu(paire([COURT, LONG]))).toEqual({ lettres: 22, longs: [false, true], deux: true });
  expect(vu(paire([LONG, LONG]))).toEqual({ lettres: 22, longs: [true, true], deux: true });
});

it("sur deux lignes, ne rapetisse que ce qu'il faut", () => {
  const { lettres: l, longs } = vu(paire([COURT, TRES_LONG]));
  expect(longs).toEqual([false, true]);
  expect(l).toBeLessThanOrEqual(juste(TRES_LONG, 2));
  expect(l).toBeGreaterThan(juste(TRES_LONG, 2) * 0.94);
});

it("ne descend jamais sous seize pixels : il prend deux lignes, puis se coupe", () => {
  expect(vu(paire([COURT, "x".repeat(80)])).lettres).toBe(16);
  // Au téléphone, on part de 19 px : se serrer d'un cinquième passerait dessous.
  const e = paire([COURT, "x".repeat(26)]);
  e.style.setProperty("--titre", "19px");
  e.style.setProperty("--long", "18px");
  expect(vu(e)).toEqual({ lettres: 18, longs: [false, true], deux: true });
});

it("retrouve ses grandes lettres au programme suivant", () => {
  const e = paire([COURT, LONG]);
  accorder(e);
  e.querySelectorAll(".titre")[1]!.textContent = COURT;
  expect(vu(e)).toEqual({ lettres: 24, longs: [false, false], deux: false });
});

it("sur une toile basse, garde l'horaire au bout d'un titre long, ou l'efface plutôt que de le couper", () => {
  const e = paire(["x".repeat(30), "x".repeat(46)], "basse");
  e.style.setProperty("--titre", "17px");
  e.style.setProperty("--long", "16px");
  expect(vu(e)).toMatchObject({ lettres: 16, longs: [true, true] });
  const muettes = [...e.querySelectorAll(".fenetre")].map((b) => b.classList.contains("muette"));
  expect(muettes).toEqual([false, true]);
});
