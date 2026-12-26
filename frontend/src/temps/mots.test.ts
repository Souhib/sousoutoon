import { describe, expect, it } from "vitest";
import { MIN, NEUF_HEURES as T, passage } from "../essais/fabrique";
import { situer } from "./grille";
import {
  chrono,
  depuis,
  dureeDite,
  genresDits,
  heure,
  ligneEtat,
  nomNumerote,
  nomPiste,
  quoi,
  quoiCourt,
  reprise,
  reste,
  soigner,
  titreCourt,
  voisins,
} from "./mots";

const dit = (s: string | null) => s?.replaceAll(" ", " ");

describe("le temps en toutes lettres", () => {
  it("écrit les heures et les durées comme sur la maquette", () => {
    expect(dit(heure(T + 7 * MIN))).toBe("21 h 07");
    expect(dit(dureeDite(62 * MIN))).toBe("1 h 02");
    expect(dit(dureeDite(48 * MIN))).toBe("48 min");
    expect(dit(dureeDite(20_000))).toBe("moins d’une minute");
    expect(dit(chrono(48 * MIN + 12_400))).toBe("48 min 12 s");
    expect(dit(chrono(3661_000))).toBe("1 h 01 min 01 s");
  });

  it("ne coupe jamais une heure en fin de ligne", () => {
    expect(heure(T)).not.toContain(" ");
    expect(dureeDite(62 * MIN)).not.toContain(" ");
  });
});

describe("le nom d'une chaîne", () => {
  it("se numérote là où celui de la catégorie ne suffit pas", () => {
    expect(dit(nomNumerote("Séries", "series"))).toBe("Séries 1");
    expect(dit(nomNumerote("Dessins animés", "dessins-animes-2"))).toBe("Dessins animés 2");
    expect(nomNumerote("Films", "films-2")).not.toContain(" ");
  });
});

describe("l'état", () => {
  const p = passage(1, T, 90, { titre: "Nosferatu" });
  it("en direct, dit ce qui reste", () => {
    const t = T + 28 * MIN;
    expect(dit(ligneEtat(p, situer(p, 28 * MIN, t), t))).toBe("En direct, encore 1 h 02");
  });
  it("sous la minute, ne dit pas « encore moins »", () => {
    const t = T + 90 * MIN - 20_000;
    expect(dit(ligneEtat(p, situer(p, 90 * MIN - 20_000, t), t))).toBe(
      "En direct, moins d’une minute avant la fin",
    );
    expect(dit(reste(p, t))).toBe("moins d’une minute avant la fin");
    expect(dit(reste(p, t, true))).toBe("moins d’une minute");
    expect(dit(reste(p, T, true))).toBe("encore 1 h 30");
    expect(dit(reste(p, t - 20_000))).toBe("encore 1 min");
  });
  it("en différé, dit le retard", () => {
    const t = T + 50 * MIN;
    expect(dit(ligneEtat(p, situer(p, 2 * MIN, t), t))).toBe("Vous êtes 48 min derrière le direct");
  });
  it("dit depuis quand un programme passe", () => {
    expect(dit(depuis(p, T + 12 * MIN))).toBe("depuis 12 min");
    expect(depuis(p, T + 5000)).toBe("à l’instant");
  });
  it("rappelle où l'on en était, et de quoi si le programme a changé", () => {
    const r = { seq: 1, titre: "Nosferatu", position_ms: 12 * MIN };
    expect(dit(reprise(r, p))).toBe("vous en étiez à 12 min");
    expect(dit(reprise(r, passage(2, T, 30)))).toBe("vous en étiez à 12 min de Nosferatu");
  });
  it("ne compte les voisins que s'il y en a", () => {
    expect(voisins(0)).toBeNull();
    expect(dit(voisins(1))).toBe("1 voisin");
    expect(dit(voisins(3))).toBe("3 voisins");
  });
});

describe("les titres", () => {
  it("reçoivent leurs apostrophes et leurs espaces insécables", () => {
    expect(soigner("L'Homme qui repassait la mer")).toBe("L’Homme qui repassait la mer");
    expect(soigner("Palier 4: le retour")).toBe("Palier 4 : le retour");
    expect(soigner("Cerf-Volant : le concours")).toBe("Cerf-Volant : le concours");
    expect(soigner("Qui est là ?...")).toBe("Qui est là ?…");
  });
  it("gardent leurs deux-points collés quand ils sont dans un mot", () => {
    expect(soigner("Ré:veil à 12:30")).toBe("Ré:veil à 12:30");
  });
  it("s'abrègent à leur première partie quand la place manque", () => {
    const long = soigner("La Funambule du cinquième : un fil et des pinces");
    expect(titreCourt(long, 30)).toBe("La Funambule du cinquième");
    expect(titreCourt(long, 80)).toBe(long);
    expect(titreCourt(soigner("Zoé et Max – Le spectacle"), 20)).toBe("Zoé et Max");
    expect(titreCourt("Un titre long sans aucune coupure", 10)).toBe(
      "Un titre long sans aucune coupure",
    );
  });
  it("décrivent un épisode ou un film", () => {
    const ep = { chaine: "series", saison: 2, episode: 25, sous_titre: "Le Paillasson" } as const;
    expect(dit(quoi(passage(1, T, 20, ep)))).toBe("Saison 2, épisode 25 : Le Paillasson");
    expect(dit(quoi(passage(1, T, 20, { annee: 1922 })))).toBe("Film de 1922");
    expect(genresDits(["Science-Fiction", "Action"])).toBe("Science-Fiction, action");
    expect(genresDits([])).toBe("");
    expect(quoi(passage(1, T, 20, { chaine: "spectacles" }))).toBe("Spectacle");
  });
  it("disent « Hors-série », jamais « saison 0 »", () => {
    const hs = { chaine: "series", saison: 0, episode: 1, annee: 2023 } as const;
    const nomme = passage(1, T, 20, { ...hs, sous_titre: "La Baleine des nuages" });
    expect(dit(quoi(nomme))).toBe("Hors-série : La Baleine des nuages");
    expect(quoiCourt(nomme)).toBe("Hors-série");
    expect(quoi(passage(1, T, 20, hs))).toBe("Hors-série");
    // Sans numéro d'épisode, c'est encore un hors-série, pas une série de 2023.
    expect(quoi(passage(1, T, 20, { ...hs, episode: null }))).toBe("Hors-série");
  });
  it("gardent l'année et le genre quand un épisode n'a pas de numéro", () => {
    const sans = { chaine: "series", saison: 1, episode: null, sous_titre: "Pilote" } as const;
    expect(dit(quoi(passage(1, T, 20, { ...sans, annee: 2023 })))).toBe("Série de 2023");
  });
});

describe("les pistes", () => {
  it("se nomment par leur langue, puis par ce qui les distingue", () => {
    expect(nomPiste({ langue: "fr", nom: "" })).toBe("Français");
    expect(nomPiste({ langue: "ja", nom: "Stéréo" })).toBe("Japonais (Stéréo)");
    expect(nomPiste({ langue: "fr", nom: "Français (image)" })).toBe("Français (image)");
    expect(nomPiste({ langue: null, nom: "" })).toBe("Langue inconnue");
  });
});
