import { beforeEach, describe, expect, it } from "vitest";
import { CHAINES } from "../api/chaines";
import { type Chaine, type ChaineId } from "../api/types";
import { chaines } from "../essais/fabrique";
import { ecrire, ecrireChaine, etatInitial, lire, rangerChaines } from "./magasin";

const TOUTES = Object.values(chaines());
/** Ce que dit un serveur d'avant les dix chaînes : cinq, sans catégorie ni numéro. */
const CINQ = TOUTES.filter((c) => c.numero === 1).map(
  ({ categorie: _c, numero: _n, ...reste }) => reste as Chaine,
);

describe("ranger la grille du serveur", () => {
  it("prend les dix, quel que soit leur ordre", () => {
    const r = rangerChaines([...TOUTES].reverse(), null)!;
    expect(Object.keys(r)).toEqual(CHAINES);
    expect(r["films-2"]).toBe(TOUTES.find((c) => c.id === "films-2"));
  });

  it("d'un ancien serveur, montre cinq fenêtres et éteint leurs jumelles", () => {
    const r = rangerChaines(CINQ, null)!;
    expect(r.films.passages).not.toHaveLength(0);
    expect(r["films-2"]).toMatchObject({ nom: "Films", numero: 2, passages: [], spectateurs: 0 });
  });

  it("d'une grille incomplète, garde ce qu'on savait déjà", () => {
    const avant = rangerChaines(TOUTES, null)!;
    const r = rangerChaines(
      TOUTES.filter((c) => c.id !== "animes-2"),
      avant,
    )!;
    expect(r["animes-2"]).toBe(avant["animes-2"]);
  });

  it("ignore une chaîne inconnue, et ne se laisse pas vider par une réponse sans aucune des nôtres", () => {
    const docs = { ...TOUTES[0]!, id: "docs" as ChaineId };
    expect(Object.keys(rangerChaines([...TOUTES, docs], null)!)).toEqual(CHAINES);
    expect(rangerChaines([docs], null)).toBeNull();
    expect(rangerChaines([], null)).toBeNull();
  });
});

describe("une nouvelle d'une seule chaîne", () => {
  beforeEach(() => {
    ecrire({ ...etatInitial, chaines: chaines() }, true);
  });
  it("ne change que celle-là, et rien si l'on ne la connaît pas", () => {
    ecrireChaine("films-2", { spectateurs: 3 });
    expect(lire().chaines!["films-2"].spectateurs).toBe(3);
    expect(lire().chaines!.films.spectateurs).toBe(0);
    const avant = lire().chaines;
    ecrireChaine("docs" as ChaineId, { spectateurs: 3 });
    expect(lire().chaines).toBe(avant);
  });
});
