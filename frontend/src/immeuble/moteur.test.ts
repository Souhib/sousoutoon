import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type Lieux } from "./contrat";
import { Moteur } from "./moteur";
import { type Peintre, type Tableau } from "./rendu";

/** Un navigateur en carton : l'horloge et les images n'avancent que quand on le dit. */
let instant = 0;
let images: ((t: number) => void)[] = [];
let tableaux: Tableau[] = [];
const avancer = async (ms: number, pas = 16): Promise<void> => {
  for (let reste = ms; reste > 0; reste -= pas) {
    instant += pas;
    vi.advanceTimersByTime(pas);
    const lot = images;
    images = [];
    for (const f of lot) f(instant);
    await Promise.resolve();
  }
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  instant = 1000;
  images = [];
  tableaux = [];
  vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => images.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {
        /* la taille ne change pas */
      }
      disconnect(): void {
        /* rien à lâcher */
      }
    },
  );
  const dessin = new Proxy({}, { get: () => () => undefined, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(dessin as never);
  vi.stubGlobal(
    "Path2D",
    class {
      readonly vide = true;
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const peintre = (): Peintre => ({
  charger: () => Promise.resolve(),
  estPret: () => true,
  liberer: vi.fn(),
  vignette: vi.fn(),
  gens: vi.fn(),
  peindre: (t) => tableaux.push(t),
  replier: vi.fn(),
  detruire: vi.fn(),
});

const monter = async (
  l = 1440,
  h = 900,
): Promise<{ m: Moteur; p: Peintre; toile: HTMLCanvasElement }> => {
  const toile = document.createElement("canvas");
  Object.defineProperties(toile, { clientWidth: { value: l }, clientHeight: { value: h } });
  const defileur = document.createElement("div");
  document.body.append(toile, defileur);
  const p = peintre();
  const m = new Moteur(
    toile,
    { maintenant: () => new Date(2026, 6, 18, 22, 17).getTime(), defileur },
    { ouvrir: () => p, webgl: true },
  );
  await m.pret;
  return { m, p, toile };
};

/** Le plus grand déplacement d'une fenêtre entre deux images, en part de l'écran. */
const ecart = (a: Lieux, b: Lieux): number =>
  Math.max(
    ...(["films", "series"] as const).map((id) =>
      Math.max(
        Math.abs(a.images[id].x - b.images[id].x),
        Math.abs(a.images[id].y - b.images[id].y),
      ),
    ),
  );

it("va, change de chaîne en 1,15 s, et revient", async () => {
  const { m } = await monter();
  await expect(m.aller("facade", null)).resolves.toBe(true);
  const entree = m.aller("regarder", "films");
  await avancer(1600);
  await expect(entree).resolves.toBe(true);
  expect(m.lieux().ecran.l).toBeCloseTo(1440);
  expect(m.lieux().avancee).toBe(1);

  let fini = false;
  void m.aller("regarder", "series").then(() => (fini = true));
  await avancer(1100);
  expect(fini).toBe(false);
  await avancer(100);
  expect(fini).toBe(true);
  expect(m.lieux().ecran.l).toBeCloseTo(1440);

  const retour = m.aller("facade", null);
  await avancer(1600);
  await expect(retour).resolves.toBe(true);
  expect(m.lieux().avancee).toBe(0);
});

it("passe chez la jumelle d'un pas de côté, en 0,7 s et sans s'éloigner du mur", async () => {
  const { m } = await monter();
  await m.aller("regarder", "films");
  let recul = 0;
  m.surLieux((l) => (recul = Math.max(recul, 1 - l.images["films-2"].l / 1440)));
  let fini = false;
  void m.aller("regarder", "films-2").then(() => (fini = true));
  await avancer(640);
  expect(fini).toBe(false);
  await avancer(100);
  expect(fini).toBe(true);
  expect(m.lieux().ecran.l).toBeCloseTo(1440);
  // De quoi voir le montant entre les deux fenêtres, pas l'immeuble.
  expect(recul).toBeGreaterThan(0.05);
  expect(recul).toBeLessThan(0.4);
});

it("porte les textes de la façade avec le mur, et les éteint avec lui", async () => {
  const { m } = await monter();
  await m.aller("facade", null);
  await avancer(600); // le rideau se lève
  const depart = m.lieux().facade;
  expect(depart).toMatchObject({ x: 0, y: 0, echelle: 1, opacite: 1 });
  const ecarts: number[] = [];
  m.surLieux(({ facade: f, images }) => {
    // Le coin d'une image, vu par les textes, tombe où la scène le peint.
    for (const id of ["series", "films"] as const) {
      const { image } = f.repos.fenetres[id];
      ecarts.push(Math.abs(image.x * f.echelle + f.x - images[id].x));
      ecarts.push(Math.abs(image.y * f.echelle + f.y - images[id].y));
      ecarts.push(Math.abs(image.l * f.echelle - images[id].l));
    }
  });
  void m.aller("regarder", "films");
  await avancer(1600);
  expect(m.lieux().facade.opacite).toBe(0);
  void m.aller("suite", "series");
  await avancer(800);
  const { facade, pres } = m.lieux();
  expect(facade.opacite).toBe(1);
  expect(facade.repos).toBe(depart.repos);
  expect(pres?.opacite ?? 0).toBe(0);
  await avancer(800);
  expect(m.lieux().facade.opacite).toBe(0);
  expect(m.lieux().pres?.opacite).toBe(1);
  expect(Math.max(...ecarts)).toBeLessThan(1e-6);
});

it("quatre ordres en une seconde : seul le dernier aboutit, et rien ne saute", async () => {
  const { m } = await monter();
  await m.aller("regarder", "films");
  const sauts: number[] = [];
  let avant = m.lieux();
  m.surLieux((l) => {
    sauts.push(ecart(avant, l));
    avant = l;
  });
  const ordres = [];
  for (const id of ["series", "animes", "spectacles", "dessins-animes"] as const) {
    ordres.push(m.aller("regarder", id));
    const depart = m.lieux();
    sauts.push(ecart(avant, depart));
    await avancer(240);
  }
  await avancer(1200);
  await expect(Promise.all(ordres)).resolves.toEqual([false, false, false, true]);
  expect(Math.max(...sauts)).toBeLessThan(0.2 * 1440);
  expect(m.lieux().ecran).toMatchObject({ x: 0, l: 1440 });
});

it("ne peint plus rien une fois arrivé", async () => {
  const { m, toile } = await monter();
  await m.aller("facade", null);
  await avancer(3000);
  const peints = tableaux.length;
  await avancer(5000);
  expect(tableaux.length).toBe(peints);
  void m.aller("regarder", "films");
  await avancer(2000);
  expect(toile.style.visibility).toBe("hidden");
  expect(tableaux.at(-1)?.effacement).toBe(1);
});

it("l'arrivée s'interrompt au premier geste", async () => {
  const { m } = await monter();
  const arrivee = m.aller("facade", "films");
  expect(m.lieux().avancee).toBe(1);
  await avancer(900);
  m.terminer();
  await expect(arrivee).resolves.toBe(true);
  expect(m.lieux().avancee).toBe(0);
});

it("sans voyage, la caméra ne passe par aucun point intermédiaire", async () => {
  const { m } = await monter();
  await m.aller("facade", null);
  const avancees = new Set<number>();
  m.surLieux((l) => avancees.add(l.avancee));
  const arrive = m.aller("suite", "animes", { sansVoyage: true });
  await avancer(400);
  await expect(arrive).resolves.toBe(true);
  expect([...avancees]).toEqual([0, 1]);
  expect(tableaux.some((t) => t.rideau > 0.8)).toBe(true);
});

it("survit à la perte du contexte graphique", async () => {
  const { m, toile } = await monter();
  await m.aller("facade", null);
  await avancer(1000); // le rideau d'ouverture est levé : plus rien ne bouge
  // Ceux qui écrivent sur la façade l'apprennent aussitôt : l'image fixe n'a pas la même lumière.
  const fixes: boolean[] = [];
  m.surLieux(() => fixes.push(m.fixe));
  toile.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  await avancer(100);
  expect(toile.style.visibility).toBe("hidden");
  expect((toile.nextElementSibling as HTMLElement).style.background).toContain("facade-bureau");
  expect(fixes[0]).toBe(false);
  expect(fixes.at(-1)).toBe(true);
  const entree = m.aller("suite", "films");
  await avancer(1600);
  await expect(entree).resolves.toBe(true);
  const peints = tableaux.length;
  toile.dispatchEvent(new Event("webglcontextrestored"));
  await avancer(600);
  expect(toile.style.visibility).toBe("visible");
  expect(fixes.at(-1)).toBe(false);
  expect(tableaux.length).toBeGreaterThan(peints);
});

it("se repose pendant le film, jamais sur la façade", async () => {
  const { m, p } = await monter();
  await m.aller("facade", null);
  m.reposer();
  expect(p.liberer).not.toHaveBeenCalled();
  void m.aller("regarder", "films");
  await avancer(1600);
  m.reposer();
  expect(p.liberer).toHaveBeenCalledTimes(2);
  expect(p.replier).toHaveBeenCalledOnce();
});

it("téléphone debout : on regarde et on voit la suite au même endroit", async () => {
  const { m } = await monter(390, 844);
  expect(m.debout).toBe(true);
  await m.aller("regarder", "films");
  const regarder = m.lieux();
  expect(regarder.pres).not.toBeNull();
  const suite = m.aller("suite", "films");
  await avancer(1000);
  await suite;
  expect(m.lieux().ecran).toEqual(regarder.ecran);
});
