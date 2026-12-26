import { beforeEach, describe, expect, it } from "vitest";
import { type Adresse, ecrireChemin, Historique, lireChemin, marches } from "./adresses";

describe("les adresses", () => {
  it("se lisent et se réécrivent", () => {
    for (const chemin of [
      "/",
      "/films",
      "/films-2",
      "/films-2/suite",
      "/dessins-animes/suite",
      "/dessins-animes-2/suite",
    ])
      expect(ecrireChemin(lireChemin(chemin))).toBe(chemin);
  });
  it("ramènent à la façade quand elles ne veulent rien dire", () => {
    for (const chemin of ["/inconnue", "/films-3", "/films-1"])
      expect(lireChemin(chemin)).toEqual({ vue: "facade", chaine: null });
    expect(lireChemin("/films/autre")).toEqual({ vue: "regarder", chaine: "films" });
  });
  it("connaissent les marches qui mènent à la suite", () => {
    expect(marches({ vue: "suite", chaine: "films" }).map(ecrireChemin)).toEqual(["/", "/films"]);
  });
});

/** Un historique de navigateur, sans navigateur. */
class FausseFenetre {
  pile: { etat: unknown; chemin: string }[];
  i = 0;
  sur: () => void = () => undefined;
  constructor(chemin: string) {
    this.pile = [{ etat: null, chemin }];
  }
  get location() {
    return { pathname: this.pile[this.i]!.chemin };
  }
  addEventListener(_: string, f: () => void) {
    this.sur = f;
  }
  history = ((fenetre: FausseFenetre) => ({
    get state() {
      return fenetre.pile[fenetre.i]!.etat;
    },
    pushState(etat: unknown, _: string, chemin: string) {
      fenetre.pile = [...fenetre.pile.slice(0, fenetre.i + 1), { etat, chemin }];
      fenetre.i++;
    },
    replaceState(etat: unknown, _: string, chemin: string) {
      fenetre.pile[fenetre.i] = { etat, chemin };
    },
    go(n: number) {
      fenetre.i = Math.max(0, fenetre.i + n);
      fenetre.sur();
    },
  }))(this);
  get chemins() {
    return this.pile.map((p) => p.chemin);
  }
}

describe("l'historique", () => {
  let recues: Adresse[] = [];
  const ouvrir = (chemin: string) => {
    const f = new FausseFenetre(chemin);
    const h = new Historique(f as unknown as Window, (a) => recues.push(a));
    return { f, h };
  };
  beforeEach(() => {
    recues = [];
  });

  it("pose les marches sous un lien direct vers la suite", () => {
    const { f, h } = ouvrir("/animes/suite");
    expect(h.poser()).toEqual({ vue: "suite", chaine: "animes" });
    expect(f.chemins).toEqual(["/", "/animes", "/animes/suite"]);
    f.history.go(-1);
    expect(recues).toEqual([{ vue: "regarder", chaine: "animes" }]);
  });

  it("n'empile rien quand on change de chaîne", () => {
    const { f, h } = ouvrir("/");
    h.poser();
    h.avancer({ vue: "regarder", chaine: "films" });
    h.avancer({ vue: "regarder", chaine: "series" });
    h.avancer({ vue: "regarder", chaine: "animes" });
    expect(f.chemins).toEqual(["/", "/animes"]);
    h.reculer(1);
    expect(recues).toEqual([{ vue: "facade", chaine: null }]);
  });

  it("ne repose pas les marches après un rechargement", () => {
    const { f, h } = ouvrir("/films");
    h.poser();
    new Historique(f as unknown as Window, () => undefined).poser();
    expect(f.chemins).toEqual(["/", "/films"]);
  });
});
