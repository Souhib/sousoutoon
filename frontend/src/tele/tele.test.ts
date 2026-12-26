import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Api, ErreurApi } from "../api/client";
import { type CategorieId, type Passage, type Seance } from "../api/types";
import { chaines, grille, MIN, NEUF_HEURES as T, passage, seance } from "../essais/fabrique";
import { type Adresse, FACADE, type Historique, profondeur } from "../etat/adresses";
import { ecrire, ecrireChaine, etatInitial, lire } from "../etat/magasin";
import { type Immeuble } from "../immeuble/contrat";
import { type EvenementsLecteur, type OptionsJouer } from "../lecteur/lecteur";
import { type Demande, ErreurFlux } from "../lecteur/ouverture";

/** Un lecteur qui obéit : il note ce qu'on lui demande et joue aussitôt ce que le test lui donne. */
const { FauxLecteur } = vi.hoisted(() => {
  class FauxLecteur {
    static dernier: FauxLecteur;
    ev: EvenementsLecteur;
    demandes: Demande[] = [];
    options: OptionsJouer[] = [];
    preparees: Demande[] = [];
    active: { demande: Demande; seance: Seance } | null = null;
    elances = 0;
    position = 0;
    dansLeTampon = false;
    muet = false;
    echecs: Error[] = [];
    repondre: (d: Demande) => Seance = () => {
      throw new Error("le test doit dire quoi répondre");
    };
    constructor(_v: unknown, _a: unknown, _m: unknown, ev: EvenementsLecteur) {
      this.ev = ev;
      FauxLecteur.dernier = this;
    }
    jouer(d: Demande, o: OptionsJouer = {}) {
      this.demandes.push(d);
      this.options.push(o);
      const echec = this.echecs.shift();
      if (echec) return Promise.reject(echec);
      const s = this.repondre(d);
      this.active = { demande: d, seance: s };
      this.position = s.position_ms;
      return Promise.resolve(true);
    }
    preparer(d: Demande) {
      this.preparees.push(d);
    }
    elancer() {
      this.elances++;
    }
    chercher(ms: number) {
      if (this.dansLeTampon) this.position = ms;
      return this.dansLeTampon;
    }
    position_ms() {
      return this.position;
    }
    scene() {
      return [];
    }
    arreter() {
      this.active = null;
    }
    pause = vi.fn();
    reprendre = vi.fn();
    congedier = vi.fn();
    baisserLeSon = vi.fn();
    oublierReserve = vi.fn();
    verifier = vi.fn();
  }
  return { FauxLecteur };
});
vi.mock("../lecteur/lecteur", () => ({ Lecteur: FauxLecteur }));
const { Tele } = await import("./tele");

let t = T;
let ici: Adresse = FACADE;
const G = grille([60, 30, 90, 45]);

function monter(programmes: Passage[] = G) {
  const historique = {
    ici: () => ici,
    poser: () => ici,
    avancer: (a: Adresse) => {
      ici = a;
    },
    reculer: vi.fn(),
  };
  let recevoir: (a: Adresse) => void = () => undefined;
  const tele = new Tele({
    api: {
      programmes: (_: string, seq: number) =>
        Promise.resolve(programmes.filter((p) => p.seq >= seq).slice(0, 1)),
    } as unknown as Api,
    videos: [document.createElement("video"), document.createElement("video")],
    maintenant: () => t,
    historique: (sur) => {
      recevoir = sur;
      return historique as unknown as Historique;
    },
    calme: () => true,
  });
  const lecteur = FauxLecteur.dernier;
  lecteur.repondre = (d) => {
    const p =
      d.seq === null
        ? lire().chaines![d.chaine].passages.find((x) => x.debut_ms <= t && t < x.fin_ms)!
        : programmes.find((x) => x.seq === d.seq)!;
    return seance({ ...p, chaine: d.chaine }, d.position_ms ?? t - p.debut_ms);
  };
  return {
    tele,
    lecteur,
    historique,
    revenir: (a: Adresse) => {
      ici = a;
      recevoir(a);
    },
  };
}
const laisser = () => vi.advanceTimersByTimeAsync(0);
/** Le temps passe pour tout le monde : l'antenne, et le film s'il joue. */
const passer = async (ms: number, joue = true) => {
  t += ms;
  if (joue) FauxLecteur.dernier.position += ms;
  await vi.advanceTimersByTimeAsync(ms);
};
const etat = () => lire().lecture?.etat.quoi;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  t = T + 20 * MIN;
  ici = FACADE;
  ecrire({ ...etatInitial, chaines: chaines([60, 30, 90, 45]) }, true);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("entrer et changer de chaîne", () => {
  it("prépare la chaîne survolée, mais pas une seconde fois quand on vient de l'ouvrir", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    tele.survoler("animes");
    await passer(200);
    expect(lecteur.preparees.map((d) => d.chaine)).toEqual(["animes"]);
    // Appuyer donne le focus au bouton, qui dit encore « survolé » ; le clic vient aussitôt.
    tele.survoler("animes");
    await passer(80);
    tele.zapper("animes");
    await passer(400);
    expect(lecteur.demandes.at(-1)).toMatchObject({ chaine: "animes" });
    expect(lecteur.preparees).toHaveLength(1);
  });

  it("rejoint le direct de la chaîne", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    expect(lecteur.demandes[0]).toMatchObject({ chaine: "films", seq: null, position_ms: null });
    expect(lire()).toMatchObject({ vue: "regarder", chaine: "films", lecture: { direct: true } });
    expect(etat()).toBe("lecture");
    expect(ici).toEqual({ vue: "regarder", chaine: "films" });
  });

  it("attend un peu avant d'ouvrir quand on zappe vite", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("series");
    tele.voisine(1);
    tele.voisine(1);
    await laisser();
    expect(lecteur.options.map((o) => o.delai_ms)).toEqual([0, 260, 260]);
    expect(lire().chaine).toBe("animes");
  });

  it("ne congédie l'ancienne vidéo ni avant l'arrivée ni avant la nouvelle image", async () => {
    const { tele, lecteur } = monter();
    let arriver: (oui: boolean) => void = () => undefined;
    const aller = () =>
      new Promise<boolean>((ok) => {
        arriver = ok;
      });
    tele.immeuble = { aller, reposer: vi.fn() } as unknown as Immeuble;
    tele.entrer("films");
    await passer(400);
    expect(lecteur.congedier).not.toHaveBeenCalled();
    arriver(true);
    await laisser();
    expect(lecteur.congedier).toHaveBeenCalledOnce();

    // L'image tarde : elle arrive après la caméra.
    let repondre: () => void = () => undefined;
    const jouer = lecteur.jouer.bind(lecteur);
    lecteur.jouer = (d, o) =>
      new Promise((ok) => {
        repondre = () => {
          ok(jouer(d, o));
        };
      });
    tele.zapper("series");
    arriver(true);
    await passer(1000);
    expect(lecteur.congedier).toHaveBeenCalledOnce();
    repondre();
    await passer(400);
    expect(lecteur.congedier).toHaveBeenCalledTimes(2);
  });

  it("montre les commandes à l'arrivée, et les garde d'une chaîne à l'autre", async () => {
    const { tele } = monter();
    let arriver: (oui: boolean) => void = () => undefined;
    const aller = () =>
      new Promise<boolean>((ok) => {
        arriver = ok;
      });
    tele.immeuble = { aller, reposer: vi.fn() } as unknown as Immeuble;
    tele.entrer("films");
    tele.montrerCommandes();
    expect(lire().commandes).toBe(false);
    arriver(true);
    await laisser();
    expect(lire().commandes).toBe(true);

    tele.zapper("series");
    expect(lire().commandes).toBe(true);
    arriver(true);
    await passer(5000);
    expect(lire().commandes).toBe(false);
  });

  it("fait le tour des dix chaînes dans les deux sens, chaque jumelle après l'autre", () => {
    const { tele } = monter();
    tele.entrer("series");
    const tour = Array.from({ length: 10 }, () => {
      tele.voisine(1);
      return lire().chaine;
    });
    expect(tour).toEqual([
      "series-2",
      "animes",
      "animes-2",
      "dessins-animes",
      "dessins-animes-2",
      "films",
      "films-2",
      "spectacles",
      "spectacles-2",
      "series",
    ]);
    tele.voisine(-1);
    expect(lire().chaine).toBe("spectacles-2");
  });

  it("une touche est une catégorie : la même encore, et l'on passe chez la jumelle", () => {
    const { tele } = monter();
    const composer = (c: CategorieId) => {
      tele.composer(c);
      return lire().chaine;
    };
    // Depuis la façade, on entre toujours par la première, même si l'on y était déjà.
    ecrire({ chaine: "series" });
    expect(composer("series")).toBe("series");
    expect(lire().vue).toBe("regarder");
    expect(composer("series")).toBe("series-2");
    expect(composer("series")).toBe("series");
    expect(composer("films")).toBe("films");
    expect(composer("films")).toBe("films-2");
    expect(composer("series")).toBe("series");
    tele.voirSuite();
    expect(composer("series")).toBe("series-2");
    expect(lire().vue).toBe("suite");
  });

  it("garde la chaîne changée depuis la suite quand on recule", () => {
    const { tele, revenir } = monter();
    tele.voirSuite("films");
    tele.zapper("animes");
    revenir({ vue: "regarder", chaine: "films" });
    expect(lire()).toMatchObject({ vue: "regarder", chaine: "animes" });
    expect(profondeur(ici)).toBe(1);
    expect(ici.chaine).toBe("animes");
  });
});

describe("le différé", () => {
  it("revient au début, puis au direct, par le tampon s'il l'a encore", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    tele.auDebut();
    await laisser();
    expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 100, position_ms: 0 });
    expect(lire().lecture?.direct).toBe(false);
    lecteur.dansLeTampon = true;
    tele.auDirect();
    await laisser();
    expect(lecteur.demandes).toHaveLength(2);
    expect(lecteur.position).toBe(20 * MIN);
    expect(lire().lecture?.direct).toBe(true);
  });

  it("ne dépasse jamais l'ampoule : lâcher la pince près d'elle ramène au direct", async () => {
    const { tele } = monter();
    tele.entrer("films");
    await laisser();
    tele.placer(5 * MIN);
    await laisser();
    expect(lire().lecture?.direct).toBe(false);
    tele.placer(55 * MIN);
    await laisser();
    expect(lire().lecture?.direct).toBe(true);
    expect(tele.position_ms()).toBe(20 * MIN);
  });

  it("devient du différé quand la pause dure", async () => {
    const { tele } = monter();
    tele.entrer("films");
    await laisser();
    tele.basculerPause();
    await passer(5000, false);
    tele.battre();
    expect(lire().lecture?.direct).toBe(true);
    await passer(8000, false);
    tele.battre();
    expect(lire().lecture).toMatchObject({ direct: false, enPause: true });
  });

  it("à la fin, propose deux choix et rejoint le direct tout seul après quinze secondes", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    tele.auDebut();
    await laisser();
    t = T + 70 * MIN;
    lecteur.ev.fin();
    expect(etat()).toBe("fin");
    await passer(14_000, false);
    tele.battre();
    expect(etat()).toBe("fin");
    await passer(2000, false);
    tele.battre();
    await laisser();
    expect(lire().lecture).toMatchObject({ direct: true, passage: { seq: 101 } });
  });

  it("ou enchaîne sur le suivant depuis son début", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    tele.auDebut();
    await laisser();
    t = T + 70 * MIN;
    lecteur.ev.fin();
    await tele.suivantDepuisDebut();
    await laisser();
    expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 101, position_ms: 0 });
    expect(lire().lecture?.direct).toBe(false);
  });

  it("garde la place quand on s'en va, et la rend une seule fois", async () => {
    const { tele, lecteur, revenir } = monter();
    tele.entrer("films");
    await laisser();
    tele.auDebut();
    await laisser();
    await passer(3 * MIN);
    revenir(FACADE);
    expect(lire().reprises.films).toMatchObject({ seq: 100, position_ms: 3 * MIN });
    tele.entrer("films");
    await laisser();
    expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 100, position_ms: 3 * MIN });
    expect(lire().reprises.films).toBeUndefined();
  });
});

describe("quitter une chaîne qui s'ouvre", () => {
  /** Le serveur ne répond qu'au moment voulu. */
  const tarder = (lecteur: InstanceType<typeof FauxLecteur>) => {
    const jouer = lecteur.jouer.bind(lecteur);
    let repondre: () => void = () => undefined;
    lecteur.jouer = (d, o) =>
      new Promise((ok) => {
        repondre = () => {
          ok(jouer(d, o));
        };
      });
    return () => {
      repondre();
    };
  };

  it("rend la place reprise si l'on repart avant la première image", async () => {
    const { tele, lecteur, revenir } = monter();
    tele.entrer("films");
    await laisser();
    tele.auDebut();
    await laisser();
    await passer(3 * MIN);
    revenir(FACADE);
    tarder(lecteur);
    tele.entrer("films");
    await laisser();
    revenir(FACADE);
    expect(lire().reprises.films).toMatchObject({ seq: 100, position_ms: 3 * MIN });
  });

  it("garde la place demandée, pas celle de l'image encore à l'écran", async () => {
    const { tele, lecteur, revenir } = monter();
    tele.entrer("films");
    await laisser();
    tarder(lecteur);
    tele.auDebut();
    revenir(FACADE);
    expect(lire().reprises.films).toMatchObject({ seq: 100, position_ms: 0 });
  });

  it("une pause appuyée pendant l'ouverture tient quand l'image arrive", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    const repondre = tarder(lecteur);
    tele.auDebut();
    tele.basculerPause();
    repondre();
    await laisser();
    expect(etat()).toBe("lecture");
    expect(lire().lecture?.enPause).toBe(true);
    expect(lecteur.options.at(-1)?.enPause?.()).toBe(true);
  });

  it("et une reprise aussi, quand l'ouverture est partie en pause", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    tele.basculerPause();
    const repondre = tarder(lecteur);
    tele.choisirAudio(1);
    tele.basculerPause();
    repondre();
    await laisser();
    expect(lire().lecture?.enPause).toBe(false);
    expect(lecteur.options.at(-1)?.enPause?.()).toBe(false);
  });
});

describe("les pistes ne se reportent pas d'un programme à l'autre", () => {
  /** Des numéros qui n'ont de sens que dans leur fichier. */
  const avecPistes = (d: Demande): Seance => {
    const p = G.find((x) => (d.seq === null ? x.debut_ms <= t && t < x.fin_ms : x.seq === d.seq))!;
    const texte = { langue: "fr", nom: "", force: false, genre: "texte" as const };
    return seance(p, d.position_ms ?? t - p.debut_ms, {
      audio: d.audio ?? 1,
      sous_titres: [
        { ...texte, index: 3, url: "/st-3.vtt", force: true },
        { ...texte, index: 4, url: "/st-4.vtt" },
      ],
      sous_titre_defaut: 3,
    });
  };
  const regarderAvecSousTitre = async () => {
    const m = monter();
    m.lecteur.repondre = avecPistes;
    m.tele.entrer("films");
    await laisser();
    m.tele.choisirAudio(2);
    await laisser();
    m.tele.choisirSousTitre(4);
    return m;
  };

  it("en voyant la suite depuis son début", async () => {
    const { tele, lecteur } = await regarderAvecSousTitre();
    tele.auDebut();
    await laisser();
    expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 100, audio: 2 });
    expect(lire().lecture?.sousTitre).toBe(4);
    t = T + 70 * MIN;
    lecteur.ev.fin();
    await tele.suivantDepuisDebut();
    expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 101, audio: null, incruste: null });
    await laisser();
    expect(lire().lecture?.sousTitre).toBe(3);
  });

  it("quand le direct enchaîne", async () => {
    const { lecteur } = await regarderAvecSousTitre();
    await passer(40 * MIN);
    lecteur.ev.fin();
    expect(lire().lecture).toMatchObject({ passage: { seq: 101 }, seance: null });
    await laisser();
    expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 101, audio: null });
    expect(lire().lecture?.sousTitre).toBe(3);
  });

  it("quand on rejoint un direct passé à autre chose", async () => {
    const { tele, lecteur } = await regarderAvecSousTitre();
    tele.auDebut();
    await laisser();
    t = T + 70 * MIN;
    tele.auDirect();
    await laisser();
    expect(lecteur.demandes.at(-1)).toMatchObject({ seq: null, audio: null });
    expect(lire().lecture).toMatchObject({ passage: { seq: 101 }, sousTitre: 3 });
  });
});

describe("les commandes du système", () => {
  it("reculer depuis le plein écran du téléphone quitte le direct", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    lecteur.position -= 5000;
    lecteur.ev.recul();
    expect(lire().lecture?.direct).toBe(true);
    lecteur.position -= 10 * MIN;
    lecteur.ev.recul();
    expect(lire().lecture?.direct).toBe(false);
    tele.battre();
    expect(lecteur.demandes).toHaveLength(1);
  });

  it("un téléphone rangé une minute revient au direct", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    tele.assoupir();
    lecteur.ev.pause(true);
    await passer(MIN, false);
    tele.battre();
    expect(lire().lecture?.direct).toBe(false);
    tele.reveiller();
    await laisser();
    expect(lire().lecture).toMatchObject({ direct: true, enPause: false });
    expect(lecteur.demandes.at(-1)).toMatchObject({ position_ms: 21 * MIN });
  });

  it("mais pas si l'on avait appuyé sur Pause, ni si l'on était en différé", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    tele.basculerPause();
    tele.assoupir();
    await passer(MIN, false);
    tele.battre();
    tele.reveiller();
    expect(lire().lecture).toMatchObject({ direct: false, enPause: true });
    tele.basculerPause();
    tele.assoupir();
    lecteur.ev.pause(true);
    await passer(MIN, false);
    tele.reveiller();
    expect(lire().lecture).toMatchObject({ direct: false, enPause: false });
    expect(lecteur.demandes).toHaveLength(1);
  });
});

describe("les sous-titres", () => {
  /** Audio 1 français, 2 anglais ; sous-titre 3 français, 4 forcé, 5 français en images. */
  const bilingue = (d: Demande): Seance => {
    const p = G[0]!;
    const texte = { langue: "fr", nom: "", force: false, genre: "texte" as const };
    return seance({ ...p, chaine: d.chaine }, d.position_ms ?? 0, {
      audio: d.audio ?? 1,
      sous_titres: [
        { ...texte, index: 3, url: "/st-3.vtt" },
        { ...texte, index: 4, url: "/st-4.vtt", force: true },
        { ...texte, index: 5, url: null, genre: "image" },
      ],
      sous_titre_defaut: d.audio === 2 ? 3 : 4,
      incruste: d.incruste,
    });
  };

  it("suivent la langue choisie, tant qu'on n'y a pas touché", async () => {
    const { tele, lecteur } = monter();
    lecteur.repondre = bilingue;
    tele.entrer("films");
    await laisser();
    expect(lire().lecture?.sousTitre).toBe(4);
    tele.choisirAudio(2);
    await laisser();
    expect(lire().lecture?.sousTitre).toBe(3);
    tele.choisirSousTitre(null);
    tele.choisirAudio(1);
    await laisser();
    expect(lire().lecture?.sousTitre).toBeNull();
  });

  it("fondus dans l'image, ne sont pas écrits en plus", async () => {
    const { tele, lecteur } = monter();
    lecteur.repondre = (d) => ({ ...bilingue(d), sous_titre_defaut: 5, incruste: 5 });
    tele.entrer("films");
    await laisser();
    expect(lire().lecture).toMatchObject({ sousTitre: null, seance: { incruste: 5 } });
  });
});

describe("la fin d'un programme en direct", () => {
  it("prépare le suivant d'avance, une seule fois, puis l'enchaîne", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    await passer(39 * MIN + 45_000);
    tele.battre();
    tele.battre();
    expect(lecteur.preparees).toHaveLength(1);
    expect(lecteur.preparees[0]).toMatchObject({ seq: 101, position_ms: 0, audio: null });
    await passer(15_000);
    lecteur.ev.fin();
    await laisser();
    expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 101, position_ms: 0 });
    expect(lire().lecture).toMatchObject({ direct: true, passage: { seq: 101 } });
  });

  it("met le suivant en marche un instant avant la fin", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    lecteur.ev.bout();
    await passer(39 * MIN + 45_000);
    tele.battre();
    // L'image finit bien avant l'heure : la suite n'a pas à partir tout de suite.
    lecteur.ev.bout();
    expect(lecteur.elances).toBe(0);
    await passer(14_750);
    lecteur.ev.bout();
    expect(lecteur.elances).toBe(1);
  });

  it("garde la dernière image quand elle finit un peu tôt, et enchaîne à l'heure", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    await passer(39 * MIN);
    lecteur.ev.fin();
    expect(etat()).toBe("entracte");
    // Rien ne se rouvre, rien ne se relance, et l'on reste en direct.
    tele.basculerPause();
    lecteur.ev.perte("seance");
    for (let i = 0; i < 39; i++) {
      await passer(1000, false);
      tele.battre();
    }
    expect(lecteur.demandes).toHaveLength(1);
    expect(lecteur.preparees).toHaveLength(0);
    expect(lire().lecture).toMatchObject({ direct: true, enPause: false });
    expect(tele.position_ms()).toBe(t - T);
    await passer(5000, false);
    tele.battre();
    expect(lecteur.preparees).toMatchObject([{ seq: 101, position_ms: 0 }]);
    await passer(16_000, false);
    tele.battre();
    await laisser();
    expect(etat()).toBe("lecture");
    expect(lire().lecture?.passage?.seq).toBe(101);
    expect(lecteur.demandes).toHaveLength(2);
  });

  it("enchaîné un instant trop tôt, ne revient pas au programme d'avant", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    await passer(40 * MIN - 900);
    lecteur.ev.fin();
    await laisser();
    expect(lire().lecture?.passage?.seq).toBe(101);
    tele.battre();
    await passer(1000);
    tele.battre();
    await laisser();
    expect(lecteur.demandes).toHaveLength(2);
    expect(lire().lecture?.passage?.seq).toBe(101);
  });

  it("ne court pas après un direct que l'image n'a pas", async () => {
    const { tele, lecteur } = monter();
    lecteur.repondre = () => seance(G[0]!, 58 * MIN, { duree_ms: 58 * MIN + 1000 });
    t = T + 59 * MIN;
    tele.entrer("films");
    await laisser();
    tele.battre();
    expect(lecteur.demandes).toHaveLength(1);
  });

  it("ne prend pas la fin de la chaîne quittée pour la sienne", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    lecteur.jouer = () => new Promise(() => undefined);
    tele.zapper("series");
    lecteur.ev.fin();
    expect(etat()).toBe("ouverture");
  });

  it("dit la panne quand le fichier s'arrête bien trop tôt, et repart au programme suivant", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    lecteur.ev.fin();
    expect(etat()).toBe("panne");
    await passer(41 * MIN, false);
    tele.battre();
    await laisser();
    expect(etat()).toBe("lecture");
    expect(lire().lecture?.passage?.seq).toBe(101);
  });

  it("rejoint une fenêtre éteinte dès qu'il y passe quelque chose", async () => {
    const { tele, lecteur } = monter();
    const { passages } = lire().chaines!["films-2"];
    ecrireChaine("films-2", { passages: [] });
    lecteur.echecs = Array.from({ length: 4 }, () => new ErreurApi("inconnu", 404));
    tele.entrer("films-2");
    await passer(30_000, false);
    tele.battre();
    expect(lire().lecture).toMatchObject({ passage: null, etat: { quoi: "panne" } });
    expect(lecteur.demandes).toHaveLength(4);
    ecrireChaine("films-2", { passages });
    tele.battre();
    await laisser();
    expect(etat()).toBe("lecture");
  });

  it("suit une grille refaite par le serveur", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    const refaite = passage(500, T + 15 * MIN, 60);
    ecrire((e) => ({
      chaines: { ...e.chaines!, films: { ...e.chaines!.films, passages: [refaite] } },
    }));
    lecteur.repondre = () => seance(refaite, 5 * MIN);
    tele.battre();
    await laisser();
    expect(lire().lecture?.passage?.seq).toBe(500);
  });
});

describe("quand ça ne va pas", () => {
  it("trop de monde : attend ce que dit le serveur, puis réessaie seul", async () => {
    const { tele, lecteur } = monter();
    lecteur.echecs = [new ErreurApi("complet", 503, 5000)];
    tele.entrer("films");
    await laisser();
    expect(etat()).toBe("complet");
    await passer(4000, false);
    expect(lecteur.demandes).toHaveLength(1);
    await passer(1500, false);
    expect(etat()).toBe("lecture");
  });

  it("fichier illisible : panne, sans s'acharner", async () => {
    const { tele, lecteur } = monter();
    lecteur.echecs = [new ErreurApi("illisible", 502)];
    tele.entrer("films");
    await laisser();
    await passer(60_000, false);
    expect(etat()).toBe("panne");
    expect(lecteur.demandes).toHaveLength(1);
  });

  it("sous l'écriteau de panne, l'ancien programme se tait et ne finit pas", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    lecteur.echecs = [new ErreurApi("illisible", 502)];
    tele.auDebut();
    await laisser();
    expect(etat()).toBe("panne");
    expect(lecteur.pause).toHaveBeenCalledOnce();
    lecteur.ev.pause(true);
    lecteur.ev.fin();
    expect(etat()).toBe("panne");
    // Revenir à la page ne le relance pas.
    tele.reveiller();
    expect(lecteur.reprendre).not.toHaveBeenCalled();
  });

  it("« Réessayer » redemande ce qui a échoué, à la même place", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    tele.auDebut();
    await laisser();
    lecteur.position = 60 * MIN - 1000;
    t = T + 70 * MIN;
    lecteur.ev.fin();
    lecteur.echecs = [new ErreurApi("illisible", 502)];
    await tele.suivantDepuisDebut();
    await laisser();
    expect(etat()).toBe("panne");
    expect(tele.position_ms()).toBe(0);
    lecteur.ev.pause(true);
    tele.relancer();
    await laisser();
    expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 101, position_ms: 0 });
    expect(lire().lecture).toMatchObject({ etat: { quoi: "lecture" }, enPause: false });
  });

  it("trop de monde : la pause agit sur le film qui joue encore, et sur lui seul", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    lecteur.echecs = [new ErreurApi("complet", 503, 5000), new ErreurApi("complet", 503, 5000)];
    tele.auDebut();
    await laisser();
    expect(etat()).toBe("complet");
    tele.basculerPause();
    expect(lecteur.pause).toHaveBeenCalledOnce();
    tele.zapper("series");
    await laisser();
    expect(etat()).toBe("complet");
    tele.basculerPause();
    expect(lecteur.pause).toHaveBeenCalledOnce();
    expect(lire().lecture?.enPause).toBe(false);
    tele.relancer();
    await laisser();
    expect(etat()).toBe("lecture");
    expect(lecteur.demandes.at(-1)).toMatchObject({ chaine: "series", seq: null });
  });

  it("image indécodable : recommence, redemande en plus simple, puis renonce", async () => {
    const { tele, lecteur } = monter();
    lecteur.echecs = Array.from({ length: 3 }, () => new ErreurFlux("decodage"));
    tele.entrer("films");
    await passer(1000, false);
    expect(lecteur.options.map((o) => o.prudent)).toEqual([false, false, true]);
    expect(etat()).toBe("panne");
    // Les autres programmes n'y sont pour rien.
    tele.entrer("series");
    await passer(1000, false);
    expect(lecteur.options.at(-1)?.prudent).toBe(false);
    expect(etat()).toBe("lecture");
  });

  it("décodeur muet : demande tout de suite une conversion, puis renonce", async () => {
    const { tele, lecteur } = monter();
    lecteur.echecs = Array.from({ length: 2 }, () => new ErreurFlux("muet"));
    tele.entrer("films");
    await passer(1000, false);
    expect(lecteur.options.map((o) => o.prudent)).toEqual([false, true]);
    expect(etat()).toBe("panne");
  });

  it("décodeur tombé en cours de route : reprend au même endroit, sans rien convertir", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    for (let i = 1; i <= 2; i++) {
      await passer(MIN);
      lecteur.ev.perte("decodage");
      await laisser();
      expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 100, position_ms: (20 + i) * MIN });
      expect(lecteur.options.at(-1)).toMatchObject({ prudent: false, suite: true });
      expect(etat()).toBe("lecture");
    }
  });

  it("programme déjà passé, que la grille n'a plus : au deuxième échec, on le fait convertir aussi", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    tele.auDebut();
    await laisser();
    t = T + 70 * MIN;
    ecrire((e) => ({
      chaines: { ...e.chaines!, films: { ...e.chaines!.films, passages: G.slice(1) } },
    }));
    for (const prudent of [false, true]) {
      await passer(1000);
      lecteur.ev.perte("decodage");
      await laisser();
      expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 100 });
      expect(lecteur.options.at(-1)).toMatchObject({ prudent, suite: true });
      expect(etat()).toBe("lecture");
    }
    // Même converti, il tombe encore : cette fois, c'est non.
    lecteur.ev.perte("decodage");
    expect(etat()).toBe("panne");
  });

  it("rouvert en silence, il échoue avant sa première image : on convertit, sans insister", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    await passer(MIN);
    lecteur.echecs = [new ErreurFlux("reseau"), new ErreurFlux("decodage")];
    lecteur.ev.perte("decodage");
    // Un réseau qui manque ne dit rien du fichier : même demande, un peu plus tard.
    await passer(500, false);
    expect(lecteur.options.map((o) => o.prudent)).toEqual([false, false, false, true]);
    expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 100, position_ms: 21 * MIN });
    expect(etat()).toBe("lecture");
  });

  it("dernières images illisibles en différé : c'est la fin, pas une panne", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    tele.auDebut();
    await laisser();
    const p = lire().lecture?.passage;
    lecteur.position = (p?.fin_ms ?? 0) - (p?.debut_ms ?? 0) - 1800;
    lecteur.ev.perte("decodage");
    expect(etat()).toBe("fin");
  });

  it("séance perdue : en rouvre une au même endroit sans rien arrêter à l'écran", async () => {
    const { tele, lecteur } = monter();
    tele.entrer("films");
    await laisser();
    await passer(2 * MIN);
    lecteur.ev.perte("seance");
    expect(etat()).toBe("lecture");
    await laisser();
    expect(lecteur.demandes.at(-1)).toMatchObject({ seq: 100, position_ms: 22 * MIN });
    expect(lecteur.options.at(-1)?.suite).toBe(true);
  });

  it("réseau coupé : insiste, et le dit", async () => {
    const { tele, lecteur } = monter();
    lecteur.echecs = Array.from({ length: 3 }, () => new ErreurApi("reseau", 0));
    tele.entrer("films");
    await laisser();
    expect(lire().connexion).toBe(false);
    await passer(4000, false);
    expect(etat()).toBe("lecture");
  });

  it("hors du tailnet : n'insiste pas", async () => {
    const { tele, lecteur } = monter();
    lecteur.echecs = [new ErreurApi("interdit", 403)];
    tele.entrer("films");
    await passer(20_000, false);
    expect(lire().interdit).toBe(true);
    expect(lecteur.demandes).toHaveLength(1);
  });
});
