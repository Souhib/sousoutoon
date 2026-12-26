import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Api } from "../api/client";
import { type Seance } from "../api/types";
import { grille, MIN, NEUF_HEURES as T, seance } from "../essais/fabrique";
import { type Demande } from "./ouverture";

/** Des ouvertures que le test règle à la main : prêtes, ratées ou perdues, quand il le décide. */
const { ouvertes, FausseOuverture } = vi.hoisted(() => {
  const ouvertes: InstanceType<typeof FausseOuverture>[] = [];
  class FausseOuverture {
    video: HTMLVideoElement;
    demande: Demande;
    seance: Seance | null = null;
    morte = false;
    sautable = true;
    vue = false;
    position_ms = 0;
    tampon: [number, number][] = [];
    ok: () => void = () => undefined;
    rater: (e: Error) => void = () => undefined;
    prete: Promise<void>;
    options: { lancer: boolean };
    perdre: (p: string) => void;
    constructor(
      video: HTMLVideoElement,
      demande: Demande,
      _: Api,
      options: { lancer: boolean },
      perdre: (p: string) => void,
    ) {
      this.video = video;
      this.demande = demande;
      this.options = options;
      this.perdre = perdre;
      this.prete = new Promise((ok, ko) => {
        this.ok = ok;
        this.rater = ko;
      });
      this.prete.catch(() => undefined);
      ouvertes.push(this);
    }
    plages() {
      return this.tampon;
    }
    battre() {
      return undefined;
    }
    abandonner() {
      this.morte = true;
    }
  }
  return { ouvertes, FausseOuverture };
});
vi.mock("./ouverture", () => ({ Ouverture: FausseOuverture }));
const { Lecteur } = await import("./lecteur");

const G = grille([60, 30]);
let t = T + 10 * MIN;
const demande = (d: Partial<Demande> = {}): Demande => ({
  chaine: "films",
  seq: null,
  position_ms: null,
  qualite: "auto",
  audio: null,
  incruste: null,
  ...d,
});

function monter() {
  const videos = [document.createElement("video"), document.createElement("video")] as const;
  for (const v of videos) {
    v.play = vi.fn(() => Promise.resolve());
    v.pause = vi.fn();
    v.load = vi.fn();
  }
  const ev = {
    cale: vi.fn(),
    pause: vi.fn(),
    recul: vi.fn(),
    bout: vi.fn(),
    fin: vi.fn(),
    perte: vi.fn(),
    sonRefuse: vi.fn(),
    roles: vi.fn(),
  };
  return { l: new Lecteur([...videos], {} as Api, () => t, ev), ev };
}
/** La première image arrive : la séance est connue, la position aussi. */
const reussir = (i: number, seq = 100, position_ms = t - T) => {
  const o = ouvertes[i]!;
  o.seance = seance(
    G.find((p) => p.seq === seq)!,
    position_ms,
  );
  o.position_ms = position_ms;
  o.vue = true;
  o.ok();
};
const roles = (l: InstanceType<typeof Lecteur>) => l.scene().map((p) => p.role);

beforeEach(() => {
  ouvertes.length = 0;
  t = T + 10 * MIN;
});

describe("les deux vidéos se relaient", () => {
  it("garde l'ancienne image jusqu'à la première de la nouvelle", async () => {
    const { l } = monter();
    const un = l.jouer(demande());
    reussir(0);
    expect(await un).toBe(true);
    const deux = l.jouer(demande({ chaine: "series" }));
    expect(ouvertes[0]?.morte).toBe(false);
    expect(l.active?.demande.chaine).toBe("films");
    reussir(1);
    expect(await deux).toBe(true);
    expect(l.active?.demande.chaine).toBe("series");
    expect(roles(l)).toContain("sortante");
    l.congedier();
    expect(ouvertes[0]?.morte).toBe(true);
  });

  it("abandonne les ouvertures dépassées et n'aboutit qu'à la dernière", async () => {
    const { l } = monter();
    const chaines = ["series", "animes", "dessins-animes", "films"] as const;
    const essais = chaines.map((chaine) => l.jouer(demande({ chaine })));
    ouvertes.forEach((_, i) => {
      reussir(i);
    });
    expect(await Promise.all(essais)).toEqual([false, false, false, true]);
    expect(ouvertes.map((o) => o.morte)).toEqual([true, true, true, false]);
    expect(l.active?.demande.chaine).toBe("films");
  });

  it("laisse l'ancienne image à l'écran quand la nouvelle échoue", async () => {
    const { l } = monter();
    const un = l.jouer(demande());
    reussir(0);
    await un;
    const deux = l.jouer(demande({ chaine: "series" }));
    ouvertes[1]?.rater(new Error("complet"));
    await expect(deux).rejects.toThrow("complet");
    expect(l.active?.demande.chaine).toBe("films");
    expect(ouvertes[0]?.morte).toBe(false);
  });
});

describe("le relais", () => {
  it("lit la pause quand l'image arrive, pas quand on l'a demandée", async () => {
    const { l } = monter();
    let enPause = false;
    const un = l.jouer(demande(), { enPause: () => enPause });
    expect(ouvertes[0]?.options.lancer).toBe(true);
    enPause = true;
    reussir(0);
    await un;
    expect(ouvertes[0]?.video.pause).toHaveBeenCalledOnce();
    expect(ouvertes[0]?.video.play).not.toHaveBeenCalled();
  });

  it("sort du plein écran de l'iPhone, qui resterait sur la vidéo vidée", async () => {
    const { l } = monter();
    const un = l.jouer(demande());
    reussir(0);
    await un;
    const sortir = vi.fn();
    Object.assign(ouvertes[0]!.video, {
      webkitDisplayingFullscreen: true,
      webkitExitFullscreen: sortir,
    });
    const deux = l.jouer(demande({ seq: 101, position_ms: 0 }));
    expect(sortir).not.toHaveBeenCalled();
    reussir(1, 101, 0);
    await deux;
    expect(sortir).toHaveBeenCalledOnce();
  });
});

/** Une vidéo dont le test décide de tout : où elle en est, et si elle joue. */
const animer = (v: HTMLVideoElement, duree_s: number) => {
  const etat = {
    currentTime: 0,
    paused: false,
    seeking: false,
    ended: false,
    error: null as { code: number } | null,
  };
  for (const nom of ["currentTime", "paused", "seeking", "ended", "error"] as const)
    Object.defineProperty(v, nom, { get: () => etat[nom] });
  Object.defineProperty(v, "duration", { value: duree_s });
  return (nom: string, e: Partial<typeof etat>) => {
    Object.assign(etat, e);
    v.dispatchEvent(new Event(nom));
  };
};

describe("la fin et les sauts de l'image", () => {
  const regarder = async () => {
    const m = monter();
    const un = m.l.jouer(demande());
    reussir(0);
    await un;
    return { ...m, dire: animer(ouvertes[0]!.video, 3600) };
  };

  it("voit la fin que Safari oublie de dire, et ne la dit qu'une fois", async () => {
    vi.useFakeTimers();
    const { ev, dire } = await regarder();
    dire("timeupdate", { currentTime: 3599 });
    // L'image traîne un peu : ce n'est pas encore la fin.
    vi.advanceTimersByTime(1300);
    expect(ev.fin).not.toHaveBeenCalled();
    dire("progress", { ended: true, paused: true });
    vi.advanceTimersByTime(3000);
    expect(ev.fin).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it("la voit aussi quand le dernier signe de vie est un `timeupdate` en pause, comme le veut la norme", async () => {
    vi.useFakeTimers();
    const { ev, dire } = await regarder();
    dire("timeupdate", { currentTime: 3599 });
    vi.advanceTimersByTime(1000);
    dire("timeupdate", { currentTime: 3600, ended: true, paused: true });
    dire("pause", {});
    vi.advanceTimersByTime(3000);
    expect(ev.fin).toHaveBeenCalledOnce();
    expect(ev.pause).not.toHaveBeenCalledWith(true);
    vi.useRealTimers();
  });

  it("se tait quand le navigateur a dit la fin lui-même", async () => {
    vi.useFakeTimers();
    const { ev, dire } = await regarder();
    dire("timeupdate", { currentTime: 3599 });
    dire("timeupdate", { currentTime: 3600, ended: true, paused: true });
    dire("ended", {});
    vi.advanceTimersByTime(3000);
    expect(ev.fin).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it("prévient un quart de seconde avant la fin, et la réserve part cachée et muette", async () => {
    vi.useFakeTimers();
    const { l, ev, dire } = await regarder();
    l.preparer(demande({ seq: 101, position_ms: 0 }));
    l.elancer();
    expect(ouvertes[1]?.video.play).not.toHaveBeenCalled();
    reussir(1, 101, 0);
    dire("timeupdate", { currentTime: 3500 });
    dire("timeupdate", { currentTime: 3599 });
    vi.advanceTimersByTime(700);
    expect(ev.bout).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60);
    expect(ev.bout).toHaveBeenCalledOnce();
    l.elancer();
    expect(ouvertes[1]?.video.play).toHaveBeenCalledOnce();
    expect(ouvertes[1]?.video.muted).toBe(true);
    expect(roles(l)).toEqual(["active", "reserve"].reverse());
    // Une pause au dernier moment l'arrête aussi.
    dire("pause", { paused: true });
    expect(ouvertes[1]?.video.pause).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it("ne prend pas pour une pause l'arrêt d'une vidéo dont le décodeur tombe", async () => {
    const { ev, dire } = await regarder();
    dire("pause", { paused: true });
    expect(ev.pause).toHaveBeenCalledExactlyOnceWith(true);
    dire("playing", { paused: false });
    ev.pause.mockClear();
    // Chrome : d'abord l'erreur, puis une pause que personne n'a demandée.
    dire("error", { error: { code: 3 } });
    dire("pause", { paused: true });
    expect(ev.pause).not.toHaveBeenCalled();
  });

  it("ne prend pas pour un recul les petits sauts de hls.js", async () => {
    const { ev, dire } = await regarder();
    dire("timeupdate", { currentTime: 600 });
    dire("seeking", { currentTime: 600.2 });
    dire("seeking", { currentTime: 640 });
    dire("seeking", { currentTime: 639.8 });
    expect(ev.recul).not.toHaveBeenCalled();
    dire("seeking", { currentTime: 624.8 });
    expect(ev.recul).toHaveBeenCalledOnce();
  });
});

describe("la réserve", () => {
  it("sert le programme préparé au lieu d'en ouvrir un autre", async () => {
    const { l } = monter();
    const un = l.jouer(demande());
    reussir(0);
    await un;
    l.preparer(demande({ seq: 101, position_ms: 0 }));
    expect(ouvertes[1]?.options.lancer).toBe(false);
    reussir(1, 101, 0);
    expect(await l.jouer(demande({ seq: 101, position_ms: 0 }))).toBe(true);
    expect(ouvertes).toHaveLength(2);
    expect(l.active?.seance?.passage.seq).toBe(101);
  });

  it("ne remplace jamais ce qu'on attend", () => {
    const { l } = monter();
    void l.jouer(demande({ chaine: "series" }));
    l.preparer(demande({ chaine: "animes" }));
    l.oublierReserve();
    expect(ouvertes).toHaveLength(1);
    expect(ouvertes[0]?.morte).toBe(false);
  });

  it("ne ressert pas un direct préparé qui a changé de programme entre-temps", async () => {
    const { l } = monter();
    l.preparer(demande());
    reussir(0);
    t = T + 61 * MIN;
    void l.jouer(demande());
    await Promise.resolve();
    expect(ouvertes).toHaveLength(2);
    expect(ouvertes[0]?.morte).toBe(true);
  });
});

describe("un flux où l'on ne peut pas sauter", () => {
  it("se rouvre au lieu de chercher, et n'est repris de la réserve que s'il est frais", async () => {
    const { l } = monter();
    l.preparer(demande());
    ouvertes[0]!.sautable = false;
    ouvertes[0]!.tampon = [[590, 640]];
    reussir(0);
    t += 2000;
    expect(await l.jouer(demande())).toBe(true);
    expect(ouvertes).toHaveLength(1);
    expect(ouvertes[0]?.video.currentTime).toBe(0);
    expect(l.chercher(600_000)).toBe(false);

    l.oublierReserve();
    l.congedier();
    l.preparer(demande({ chaine: "series" }));
    ouvertes[1]!.sautable = false;
    reussir(1);
    t += 5000;
    void l.jouer(demande({ chaine: "series" }));
    expect(ouvertes).toHaveLength(3);
  });
});

describe("se déplacer", () => {
  it("cherche dans le tampon quand il a l'endroit, sinon le dit", async () => {
    const { l } = monter();
    const un = l.jouer(demande());
    reussir(0);
    await un;
    ouvertes[0]!.tampon = [[580, 640]];
    expect(l.chercher(600_000)).toBe(true);
    expect(ouvertes[0]?.video.currentTime).toBe(600);
    expect(l.chercher(0)).toBe(false);
  });

  it("ne signale que la perte du flux à l'écran", async () => {
    const { l, ev } = monter();
    const un = l.jouer(demande());
    reussir(0);
    await un;
    l.preparer(demande({ chaine: "series" }));
    ouvertes[1]?.perdre("reseau");
    expect(ev.perte).not.toHaveBeenCalled();
    ouvertes[0]?.perdre("seance");
    expect(ev.perte).toHaveBeenCalledWith("seance");
  });
});
