import { expect, it } from "vitest";
import { CHAINES } from "../api/chaines";
import {
  cadrer,
  type Camera,
  type Ecran,
  estDebout,
  pleinEcran,
  projeter,
  repos,
  retenir,
  trajet,
} from "./camera";
import { disposer } from "./disposition";
import { MONDES } from "./mondes";

const ECRANS: Ecran[] = [
  { l: 1440, h: 900 },
  { l: 1920, h: 1080 },
  { l: 2560, h: 1080 },
  { l: 820, h: 1180 },
  { l: 390, h: 844 },
  { l: 375, h: 667 },
  { l: 844, h: 390 },
];
const proche = (a: Camera, b: Camera, precision = 6): void => {
  for (const cle of ["x", "y", "k"] as const) expect(a[cle]).toBeCloseTo(b[cle], precision);
};

it("part exactement d'où l'on est et arrive exactement où l'on va", () => {
  const e = { l: 1440, h: 900 };
  const de = { x: 0, y: 0, k: 1 };
  for (const vers of [
    { x: -2400, y: -600, k: 2.8 },
    { x: -30, y: 12, k: 1.02 },
    { x: 0, y: 0, k: 3 },
    { x: -720, y: -450, k: 2 }, // même centre : un zoom pur
    { x: 500, y: 0, k: 1 }, // même échelle : une glissade pure
  ]) {
    const t = trajet(de, vers, e);
    proche(t.a(0), de);
    proche(t.a(1), vers);
    expect(t.longueur).toBeGreaterThan(0);
  }
});

it("recule pour mieux traverser la façade", () => {
  const e = { l: 1440, h: 900 };
  const { fenetres } = MONDES.bureau.facade;
  const de = cadrer(fenetres.films.image, pleinEcran(e));
  const vers = cadrer(fenetres.series.image, pleinEcran(e));
  expect(trajet(de, vers, e, 1.75).a(0.5).k).toBeLessThan(Math.min(de.k, vers.k) / 2);
});

it("ne déplace aucun point d'arrêt : sinon, un saut à l'arrivée", () => {
  for (const e of ECRANS) {
    const { facade, pres } = estDebout(e) ? MONDES.telephone : MONDES.bureau;
    proche(retenir(repos(facade, e), facade, e), repos(facade, e));
    const d = disposer(pres, e);
    for (const id of CHAINES) {
      for (const cadre of [pleinEcran(e), projeter(d.image, d.camera)]) {
        const c = cadrer(facade.fenetres[id].image, cadre);
        proche(retenir(c, facade, e), c);
      }
    }
  }
});

it("garde les dix fenêtres entières à l'écran, ou à portée de doigt", () => {
  for (const e of ECRANS) {
    const { facade } = estDebout(e) ? MONDES.telephone : MONDES.bureau;
    for (const id of CHAINES) {
      const r = projeter(facade.fenetres[id].image, repos(facade, e));
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.l).toBeLessThanOrEqual(e.l);
    }
  }
});
