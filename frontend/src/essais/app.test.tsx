import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type DemandeSeance } from "../api/types";
import { etatInitial, useMagasin } from "../etat/magasin";
import type * as Immeuble from "../immeuble";
import { heure } from "../temps/mots";
import { chaines, NEUF_HEURES as T, seance } from "./fabrique";
import { creerImmeubleEssai, dire, montree } from "./immeuble";

/* Ce que jsdom n'a pas. La page entière tourne, avec des rectangles pour décor et des vidéos muettes. */
vi.mock("../immeuble", async () => ({
  ...(await vi.importActual<typeof Immeuble>("../immeuble")),
  creerImmeuble: creerImmeubleEssai,
  creerImmeubleFixe: creerImmeubleEssai,
}));
vi.mock("../lecteur/hls", () => {
  class Hls {
    static Events = { ERROR: "erreur" };
    static ErrorTypes = {};
    on = () => undefined;
    loadSource = () => undefined;
    readonly position: number;
    constructor(position: number) {
      this.position = position;
    }
    attachMedia = (v: HTMLVideoElement) => {
      v.currentTime = this.position;
      setTimeout(() => v.dispatchEvent(new Event("canplay")), 5);
    };
    destroy = () => undefined;
  }
  return { Hls, saitLire: () => true, creerHls: (position: number) => new Hls(position) };
});

let source: EventTarget & { onerror?: () => void };
const GRILLE = chaines([60, 30, 90, 45]);
const maintenant = T + 20 * 60_000;

beforeEach(() => {
  vi.useFakeTimers({
    now: maintenant,
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => undefined }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = () => undefined;
      disconnect = () => undefined;
    },
  );
  vi.stubGlobal(
    "EventSource",
    class extends EventTarget {
      constructor() {
        super();
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        source = this;
      }
      close = () => undefined;
    },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, o?: RequestInit) => {
      if (url === "/api/seances") {
        const d = JSON.parse(o?.body as string) as DemandeSeance;
        const p = GRILLE[d.chaine].passages.find((x) => x.seq === (d.seq ?? 100))!;
        return Promise.resolve(
          Response.json(seance(p, d.position_ms ?? maintenant - p.debut_ms), { status: 201 }),
        );
      }
      return Promise.resolve(
        Response.json({
          id: "1",
          prenom: "Camille",
          nom: "",
          admin: false,
          reglages: etatInitial.reglages,
        }),
      );
    }),
  );
  Object.defineProperty(navigator, "sendBeacon", { value: () => true, configurable: true });
  const v = HTMLMediaElement.prototype;
  vi.spyOn(v, "play").mockResolvedValue();
  vi.spyOn(v, "pause").mockReturnValue();
  vi.spyOn(v, "load").mockReturnValue();
  vi.spyOn(v, "readyState", "get").mockReturnValue(4);
  // jsdom ne fait pas avancer les vidéos : la position suit l'horloge du test.
  const calages = new WeakMap<HTMLMediaElement, number>();
  vi.spyOn(v, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, s) {
    calages.set(this, Date.now() / 1000 - s);
  });
  vi.spyOn(v, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
    return Date.now() / 1000 - (calages.get(this) ?? 0);
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  Element.prototype.checkVisibility = () => true;
  Object.defineProperty(document, "fonts", {
    value: { ready: Promise.resolve() },
    configurable: true,
  });
  localStorage.clear();
  localStorage.setItem("sousoutoon.arrivee", new Date(maintenant).toDateString());
  history.replaceState(null, "", "/");
  useMagasin.setState(etatInitial, true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Le temps du test avance, et les réponses, qui ont leur propre horloge, ont le temps d'arriver. */
const vraiDelai = setTimeout;
const laisser = (ms = 500) =>
  act(async () => {
    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(ms / 5);
      await new Promise((ok) => {
        vraiDelai(ok, 0);
      });
    }
  });

const antenne = (t = Date.now(), grille = GRILLE) => {
  act(() => {
    source.dispatchEvent(
      new MessageEvent("antenne", {
        data: JSON.stringify({ maintenant_ms: t, version: 1, chaines: Object.values(grille) }),
      }),
    );
  });
};
const allumer = async () => {
  const { App } = await import("../App");
  render(<App />);
  antenne();
  await laisser();
};
const entrer = async (nom: RegExp) => {
  fireEvent.click(screen.getByRole("button", { name: nom }));
  await laisser();
};
const seances = () =>
  vi
    .mocked(fetch)
    .mock.calls.filter(([url]) => url === "/api/seances")
    .map(([, o]) => JSON.parse(o?.body as string) as DemandeSeance);

describe("la page entière", () => {
  it("va de la façade au film, à la suite, et retour", async () => {
    await allumer();

    const films = screen.getByRole("button", { name: /^Films.1/ });
    expect(films.getAttribute("aria-label")).toMatch(/Programme 100, commencé à 21.h.00/);
    // La toile est trop étroite pour la phrase longue : la viser ne doit pas la lui rendre.
    expect(films.closest(".paire")?.classList).toContain("courte");
    fireEvent.pointerEnter(films);
    expect(films.querySelector(".large")?.textContent).toMatch(
      /^Ensuite à 22.h.00, Programme 101$/,
    );
    expect(films.closest(".paire")?.classList).toContain("courte");
    fireEvent.click(films);
    await laisser();
    expect(location.pathname).toBe("/films");
    const film = screen.getByRole("main", { name: "L’écran" });
    expect(within(film).getByRole("heading", { level: 1 }).textContent).toBe("Programme 100");
    expect(within(film).getByText(/En direct, encore 40.min/)).toBeTruthy();
    expect(useMagasin.getState().lecture?.etat.quoi).toBe("lecture");

    fireEvent.click(within(film).getByRole("button", { name: "Revenir au début" }));
    await laisser();
    expect(within(film).getByText(/20.min derrière le direct/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Le direct continue sans vous.");
    expect(within(film).getByRole("button", { name: "Revenir au direct" })).toBeTruthy();

    fireEvent.click(within(film).getByRole("button", { name: /^La suite/ }));
    await laisser();
    expect(location.pathname).toBe("/films/suite");
    const suite = screen.getByRole("main", { name: "La suite" });
    const draps = within(suite).getAllByRole("button", { name: /^\d/ });
    expect(draps).toHaveLength(3);
    fireEvent.click(draps[1]!);
    expect(within(suite).getByRole("heading").textContent).toBe("Programme 102");
    expect(within(suite).queryByRole("button", { name: "Voir depuis le début" })).toBeNull();

    fireEvent.keyDown(document.body, { key: "Escape" });
    await laisser();
    expect(location.pathname).toBe("/films");
    fireEvent.keyDown(document.body, { key: "2" });
    await laisser(1000);
    expect(location.pathname).toBe("/animes");
    fireEvent.keyDown(document.body, { key: "Backspace" });
    await laisser();
    expect(location.pathname).toBe("/");
    expect(screen.queryByRole("main", { name: "L’écran" })).toBeNull();
  });

  it("en chemin d'une chaîne à l'autre, la fenêtre ne se vide pas", async () => {
    await allumer();
    const ecran = document.querySelector<HTMLElement>(".ecran");
    expect(ecran?.hidden).toBe(true);
    await entrer(/^Films.1/);
    // La caméra passe par l'échelle de la façade, la fenêtre d'arrivée est déjà ouverte.
    act(() => {
      dire({ avancee: 0 });
    });
    expect(ecran?.hidden).toBe(false);
  });
});

describe("à la télécommande", () => {
  const touche = (key: string, code = "") => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key, code });
  };
  const ici = () => document.activeElement?.closest("label")?.textContent;

  it("parcourt tout un panneau aux flèches, ne choisit qu'à Entrée, et en sort par Retour", async () => {
    await allumer();
    fireEvent.click(screen.getByRole("button", { name: "Réglages" }));
    expect(ici()).toBe("En français");
    const vus = Array.from({ length: 9 }, () => {
      touche("ArrowDown");
      return ici();
    });
    expect(vus).toEqual([
      "En version originale",
      "Quand on ne parle pas français",
      "Toujours",
      "Jamais",
      "En longeant la façade",
      "Sans voyageun fondu bref",
      "Sans voyageun fondu bref",
      "Sans voyageun fondu bref",
      "Sans voyageun fondu bref",
    ]);
    const envois = () => vi.mocked(fetch).mock.calls.filter(([, o]) => o?.method === "PUT").length;
    expect(envois()).toBe(0);
    for (let i = 0; i < 4; i++) touche("ArrowUp");
    touche("Enter");
    expect(useMagasin.getState().reglages.sous_titres).toBe("auto");
    touche("ArrowDown");
    touche("Enter");
    expect(envois()).toBe(1);
    expect(useMagasin.getState().reglages.sous_titres).toBe("toujours");
    for (let i = 0; i < 9; i++) touche("ArrowLeft");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Fermer");
    touche("GoBack");
    expect(useMagasin.getState().panneau).toBeNull();
  });

  it("change de chaîne aux chiffres d'un clavier français", async () => {
    await allumer();
    await entrer(/^Films.1/);
    fireEvent.keyDown(document.body, { key: "&", code: "Digit1" });
    await laisser(1000);
    expect(location.pathname).toBe("/series");
    fireEvent.keyDown(document.body, { key: "2", code: "Numpad2" });
    await laisser(1000);
    expect(location.pathname).toBe("/animes");
    // La même touche encore : l'autre fenêtre sous le même store.
    fireEvent.keyDown(document.body, { key: "2", code: "Numpad2" });
    await laisser(1000);
    expect(location.pathname).toBe("/animes-2");
  });
});

describe("une touche tenue", () => {
  const tenir = async (key: string, code = "") => {
    fireEvent.keyDown(document.body, { key, code });
    for (let i = 0; i < 5; i++) fireEvent.keyDown(document.body, { key, code, repeat: true });
    await laisser(1000);
  };

  it("ne passe qu'une fois à l'autre fenêtre du store", async () => {
    await allumer();
    await entrer(/^Films.1/);
    await tenir("&", "Digit1");
    expect(location.pathname).toBe("/series");
    await tenir("&", "Digit1");
    expect(location.pathname).toBe("/series-2");
  });

  it("ne coupe et ne recule qu'une fois, mais continue de changer de chaîne", async () => {
    await allumer();
    await entrer(/^Films.1/);
    await tenir("m");
    expect(useMagasin.getState().muet).toBe(true);
    await tenir("ChannelUp");
    expect(location.pathname).toBe("/animes");
    const { tele } = await import("../tele/poste");
    act(() => {
      tele.voirSuite();
    });
    await laisser();
    await tenir("Backspace");
    expect(location.pathname).toBe("/animes");
  });
});

describe("un store, deux fenêtres", () => {
  it.each([
    ["d'un ordinateur", 1440, 900, ["Séries", "Films"]],
    ["d'un téléphone debout", 390, 844, ["Films", "Séries"]],
  ])("sur la façade %s, le tabulateur suit ce qu'on voit", async (_, l, h, haut) => {
    vi.stubGlobal("innerWidth", l);
    vi.stubGlobal("innerHeight", h);
    await allumer();
    const facade = screen.getByRole("main", { name: "L’immeuble" });
    const dits = within(facade)
      .getAllByRole("button")
      .map((b) => (b.getAttribute("aria-label") ?? b.textContent).split(/\s:/)[0]);
    const stores = [...haut, "Animés", "Dessins animés", "Spectacles"];
    expect(dits.map((d) => d?.replace(/\s/g, " "))).toEqual([
      "Réglages",
      ...stores.flatMap((s) => [`${s} 1`, `${s} 2`]),
    ]);
  });

  it("sur la façade, écrit le nom une fois, et nomme chaque fenêtre à qui ne voit pas", async () => {
    await allumer();
    const paires = within(screen.getByRole("main", { name: "L’immeuble" })).getAllByRole("region");
    expect(paires).toHaveLength(5);
    for (const p of paires) {
      const nom = within(p).getByRole("heading").textContent;
      const dits = within(p)
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label")?.split(/\s:/)[0]?.replace(/\s/g, " "));
      expect(dits).toEqual([`${nom} 1`, `${nom} 2`]);
    }
  });

  it("devant l'écran, dit laquelle on regarde et mène aux neuf autres", async () => {
    await allumer();
    await entrer(/^Films.2/);
    expect(location.pathname).toBe("/films-2");
    expect(document.title).toMatch(/Films.2/);
    const stores = screen.getByRole("navigation", { name: "Chaînes" });
    const films = within(stores).getByRole("region", { name: "Films" });
    expect(within(films).getByRole("heading").textContent).toMatch(/^Films.2$/);
    expect(within(stores).getByRole("heading", { name: "Séries" })).toBeTruthy();
    const antennes = within(stores).getAllByRole("button");
    expect(antennes).toHaveLength(10);
    expect(antennes.filter((b) => b.getAttribute("aria-current") === "true")).toEqual([
      within(films).getByRole("button", { name: /^Films.2/ }),
    ]);
    fireEvent.click(within(films).getByRole("button", { name: /^Films.1/ }));
    await laisser(1000);
    expect(location.pathname).toBe("/films");
  });

  it("d'un serveur qui n'a que cinq chaînes, laisse éteintes celles qu'il ne connaît pas", async () => {
    const { App } = await import("../App");
    render(<App />);
    const cinq = Object.values(GRILLE).filter((c) => c.numero === 1);
    antenne(maintenant, Object.fromEntries(cinq.map((c) => [c.id, c])) as typeof GRILLE);
    await laisser();
    const deux = screen.getByRole("button", { name: /^Films.2$/ });
    expect(deux.textContent).toBe("");
    // Éteinte pour de bon : sans couleur, la scène l'éclairerait en gris, comme une image qui tarde.
    expect(montree("films-2")).toMatchObject({ image: null, couleur: [0, 0, 0] });
    expect(montree("films")).toMatchObject({ couleur: null });
    await entrer(/^Films.1/);
    expect(useMagasin.getState().lecture?.etat.quoi).toBe("lecture");
  });
});

describe("l'écriteau « trop de monde »", () => {
  it("ne compte pas les secondes à voix haute", async () => {
    await allumer();
    await entrer(/^Films.1/);
    const { lecture } = useMagasin.getState();
    act(() => {
      useMagasin.setState({
        lecture: { ...lecture!, etat: { quoi: "complet", reprise: Date.now() + 9000 } },
      });
    });
    const dit = () => {
      const copie = screen.getByRole("alert").cloneNode(true) as HTMLElement;
      for (const e of copie.querySelectorAll("[aria-hidden]")) e.remove();
      return copie.textContent;
    };
    const avant = dit();
    expect(avant).toContain("La télé réessaie toute seule.");
    expect(screen.getByRole("alert").textContent).toMatch(/toute seule dans 9.s\./);
    await laisser(3000);
    expect(screen.getByRole("alert").textContent).toMatch(/toute seule dans 6.s\./);
    expect(dit()).toBe(avant);
  });
});

describe("une image finie avant l'heure", () => {
  it("dit quand vient la suite, tant qu'on est devant l'écran", async () => {
    await allumer();
    await entrer(/^Films.1/);
    const { lecture } = useMagasin.getState();
    const { fin_ms } = lecture!.passage!;
    const dit = () => document.querySelector(".annonces")?.textContent ?? "";
    expect(dit()).not.toContain("La suite");
    act(() => {
      useMagasin.setState({ lecture: { ...lecture!, etat: { quoi: "entracte" } } });
    });
    expect(dit()).toContain(`La suite à ${heure(fin_ms)}.`);
    act(() => {
      useMagasin.setState({ vue: "facade" });
    });
    expect(dit()).not.toContain("La suite");
  });
});

describe("la suite, téléphone debout", () => {
  beforeEach(() => {
    vi.stubGlobal("innerWidth", 390);
    vi.stubGlobal("innerHeight", 844);
    Element.prototype.scrollIntoView = () => undefined;
  });
  const PROGRAMME = {
    titre: "Capitaine Pastèque",
    saison: 2,
    episode: 25,
    sous_titre: "La Carte mouillée",
    resume: "La carte au trésor est tombée à l’eau.",
    resume_langue: "fr",
  } as const;
  const episodes = () => {
    const [p, ...reste] = GRILLE["dessins-animes"].passages;
    const dessins = { ...GRILLE["dessins-animes"], passages: [{ ...p!, ...PROGRAMME }, ...reste] };
    return { ...GRILLE, "dessins-animes": dessins };
  };

  it("dit d'abord ce qu'on regarde, avec sa fiche", async () => {
    await allumer();
    antenne(maintenant, episodes());
    await entrer(/^Dessins animés.1/);
    const film = screen.getByRole("main", { name: "L’écran" });
    act(() => {
      const { lecture } = useMagasin.getState();
      const passage = { ...lecture!.passage!, ...PROGRAMME };
      useMagasin.setState({ lecture: { ...lecture!, passage } });
    });
    expect(within(film).getByText(/^Saison.2, épisode.25$/)).toBeTruthy();
    const { tele } = await import("../tele/poste");
    act(() => {
      tele.voirSuite();
    });
    await laisser();
    const suite = screen.getByRole("main", { name: "La suite" });
    const [premier] = within(suite).getAllByRole("listitem");
    expect(premier?.textContent).toMatch(
      /^Vous regardezCapitaine PastèqueSaison.2, épisode.25.: La Carte mouillée, 1.h.00En direct, encore/,
    );
    expect(premier?.textContent).toContain("La carte au trésor est tombée à l’eau.");
    fireEvent.click(within(premier!).getByRole("button", { name: "Revenir au début" }));
    await laisser();
    expect(seances().at(-1)).toMatchObject({ position_ms: 0 });
    expect(within(premier!).getByRole("button", { name: "Revenir au direct" })).toBeTruthy();
  });

  it("en différé, propose de rejoindre le programme qui passe, pas seulement de le reprendre", async () => {
    await allumer();
    await entrer(/^Films.1/);
    const { tele } = await import("../tele/poste");
    act(() => {
      tele.auDebut();
    });
    await laisser();
    // Une heure plus tard, l'antenne est passée au programme suivant.
    antenne(maintenant + 45 * 60_000);
    act(() => {
      tele.voirSuite();
    });
    await laisser(2000);
    const suite = screen.getByRole("main", { name: "La suite" });
    fireEvent.click(within(suite).getByRole("button", { name: /^En ce moment/ }));
    const ligne = within(suite).getAllByRole("listitem")[1]!;
    const gestes = within(ligne).getAllByRole("button").slice(1);
    expect(gestes.map((b) => b.textContent)).toEqual([
      expect.stringMatching(/^Revenir au direct.:Programme 101/),
      "Voir depuis le début",
    ]);
    fireEvent.click(gestes[0]!);
    await laisser();
    expect(location.pathname).toBe("/films");
    expect(seances().at(-1)).toMatchObject({ chaine: "films", seq: null, position_ms: null });
  });
});

describe("un hors-série", () => {
  const HORS_SERIE = {
    titre: "Gardiens de phare",
    saison: 0,
    episode: 1,
    sous_titre: "La Relève",
  } as const;
  /** Rien de la saison 0, étiquettes des lecteurs d'écran et titre de l'onglet compris. */
  const jamaisDeSaison = () => {
    expect(document.body.outerHTML).toContain("Gardiens de phare");
    expect(document.body.outerHTML).not.toMatch(/saison|épisode/i);
    expect(document.title).not.toMatch(/saison|épisode/i);
  };

  it.each([
    ["sur une grande fenêtre", 1280, 800],
    ["sur un téléphone debout", 390, 844],
  ])("se dit « Hors-série », jamais « saison 0 », %s", async (_, l, h) => {
    vi.stubGlobal("innerWidth", l);
    vi.stubGlobal("innerHeight", h);
    Element.prototype.scrollIntoView = () => undefined;
    await allumer();
    const passages = GRILLE.series.passages.map((p) => ({ ...p, ...HORS_SERIE }));
    antenne(maintenant, { ...GRILLE, series: { ...GRILLE.series, passages } });
    jamaisDeSaison();

    await entrer(/^Séries.1/);
    act(() => {
      const { lecture } = useMagasin.getState();
      const passage = { ...lecture!.passage!, ...HORS_SERIE };
      useMagasin.setState({ lecture: { ...lecture!, passage } });
    });
    const film = screen.getByRole("main", { name: "L’écran" });
    expect(within(film).getByText(/^Hors-série/)).toBeTruthy();
    jamaisDeSaison();

    const { tele } = await import("../tele/poste");
    act(() => {
      tele.voirSuite();
    });
    await laisser();
    const suite = screen.getByRole("main", { name: "La suite" });
    expect(within(suite).getAllByText(/Hors-série.: La Relève/)).toBeTruthy();
    // Un drap ou une ligne de la liste : les deux disent quoi, avec l'heure et le titre.
    expect(
      within(suite).getAllByRole("button", { name: /^\d.*Gardiens de phare.*Hors-série/ }),
    ).toHaveLength(3);
    jamaisDeSaison();
  });
});
