import { describe, expect, it } from "vitest";
import { chaines, grille, MIN, NEUF_HEURES as T } from "../essais/fabrique";
import {
  aVenir,
  corde,
  dansLeTampon,
  enCours,
  estAPreparer,
  fixeDe,
  positionDirecte,
  situer,
} from "./grille";

const G = grille([60, 30, 90, 20]);
const [film, serie, long] = G;

describe("ce qui passe", () => {
  it("change de programme à la milliseconde de la fin", () => {
    expect(enCours(G, T + 60 * MIN - 1)?.seq).toBe(100);
    expect(enCours(G, T + 60 * MIN)?.seq).toBe(101);
  });

  it("ne trouve rien hors de la grille", () => {
    expect(enCours(G, T - 1)).toBeNull();
    expect(enCours(G, T + 200 * MIN)).toBeNull();
    expect(enCours([], T)).toBeNull();
  });

  it("ne montre pas l'image du programme d'avant, sauf s'il n'y a rien à mettre à la place", () => {
    const fixe = (min: number) => ({
      url: "/fixes/a",
      prise_ms: T + min * MIN,
      couleur: [9, 9, 9] as [number, number, number],
    });
    const { films } = chaines([60, 30]);
    const prise = (min: number) => fixeDe({ ...films, fixe: fixe(min) }, T + 61 * MIN);
    expect(prise(59)).toBeNull();
    expect(prise(60)?.url).toBe("/fixes/a");
    const sansFond = films.passages.map((p) => ({ ...p, images: { ...p.images, fond: null } }));
    const nu = { ...films, passages: sansFond, fixe: fixe(59) };
    expect(fixeDe(nu, T + 61 * MIN)?.url).toBe("/fixes/a");
    expect(fixeDe({ ...films, passages: [], fixe: fixe(59) }, T)?.url).toBe("/fixes/a");
  });

  it("annonce la suite sans le programme en cours", () => {
    expect(aVenir(G, T + 5 * MIN).map((p) => p.seq)).toEqual([101, 102, 103]);
    expect(aVenir(G, T + 5 * MIN, 1).map((p) => p.seq)).toEqual([101]);
  });
});

describe("la situation du spectateur", () => {
  it("est en direct malgré quelques secondes de retard", () => {
    const s = situer(film!, 20 * MIN - 4000, T + 20 * MIN);
    expect(s.enDirect).toBe(true);
    expect(s.depasse).toBe(false);
  });

  it("mesure le retard sur le direct", () => {
    const s = situer(film!, 0, T + 48 * MIN);
    expect(s).toMatchObject({ enDirect: false, retard_ms: 48 * MIN, vous: 0, depasse: false });
    expect(s.direct).toBeCloseTo(0.8);
  });

  it("dit quand le direct est passé à un autre programme", () => {
    const s = situer(film!, 50 * MIN, T + 70 * MIN);
    expect(s).toMatchObject({ depasse: true, direct: 1, enDirect: false, retard_ms: 20 * MIN });
  });

  it("borne une position absurde", () => {
    expect(situer(film!, -5000, T).vous).toBe(0);
    expect(situer(film!, 999 * MIN, T).vous).toBe(1);
  });

  it("place le direct dans le programme, jamais au-delà de sa fin", () => {
    expect(positionDirecte(film!, T + 5 * MIN)).toBe(5 * MIN);
    expect(positionDirecte(film!, T + 500 * MIN)).toBe(60 * MIN);
    expect(positionDirecte(film!, T - MIN)).toBe(0);
  });
});

describe("la corde de la suite", () => {
  it("en direct, commence par le programme suivant", () => {
    const c = corde(G, film!, T + 10 * MIN);
    expect(c.map((x) => [x.passage.seq, x.enCeMoment])).toEqual([
      [101, false],
      [102, false],
      [103, false],
    ]);
  });

  it("en différé d'un programme, montre d'abord celui qui passe en ce moment", () => {
    const c = corde(G, film!, T + 65 * MIN);
    expect(c[0]).toEqual({ passage: serie, enCeMoment: true });
    expect(c[1]).toEqual({ passage: long, enCeMoment: false });
  });

  it("en différé dans le programme en cours, ne le répète pas", () => {
    expect(corde(G, serie!, T + 65 * MIN).map((x) => x.passage.seq)).toEqual([102, 103]);
  });
});

describe("le tampon et la préparation", () => {
  it("n'accepte un saut que s'il reste de quoi jouer derrière", () => {
    const plages = [
      [10, 40],
      [100, 130],
    ] as const;
    expect(dansLeTampon(plages, 12_000)).toBe(true);
    expect(dansLeTampon(plages, 39_800)).toBe(false);
    expect(dansLeTampon(plages, 60_000)).toBe(false);
    expect(dansLeTampon([], 0)).toBe(false);
  });

  it("prépare le suivant dans les vingt dernières secondes, pas avant ni après", () => {
    expect(estAPreparer(film!, T + 60 * MIN - 25_000)).toBe(false);
    expect(estAPreparer(film!, T + 60 * MIN - 15_000)).toBe(true);
    expect(estAPreparer(film!, T + 60 * MIN)).toBe(false);
  });
});
