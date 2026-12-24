import { expect, it } from "vitest";
import { projeter } from "./camera";
import { disposer, partager } from "./disposition";
import { MONDES } from "./mondes";

it("partage la hauteur sans jamais dépasser, et sert le nécessaire d'abord", () => {
  const bandes = [
    { min: 70, ideal: 90, max: 100 },
    { min: 30, ideal: 60, max: 200 },
  ];
  expect(partager(50, bandes)).toEqual([70, 30]);
  expect(partager(150, bandes)).toEqual([90, 60]);
  expect(partager(900, bandes)).toEqual([100, 200]);
  expect(partager(125, bandes).reduce((a, b) => a + b)).toBeCloseTo(125);
});

it("sur téléphone debout, le film va d'un bord à l'autre et la corde tient à l'écran", () => {
  for (const [l, h] of [
    [390, 844],
    [390, 664],
    [375, 667],
    [360, 640],
    [430, 932],
    [820, 1180],
  ] as const) {
    const d = disposer(MONDES.telephone.pres, { l, h });
    const image = projeter(d.image, d.camera);
    const volet = projeter(d.volet, d.camera);
    const corde = projeter(d.corde, d.camera);
    expect(image.x).toBeCloseTo(0);
    expect(image.l).toBeCloseTo(l);
    expect(volet.y).toBeGreaterThan(image.y + image.h);
    expect(volet.h).toBeGreaterThanOrEqual(231.9);
    expect(corde.y).toBeGreaterThan(volet.y + volet.h);
    expect(corde.y + corde.h).toBeLessThanOrEqual(h + 0.01);
    expect(corde.h).toBeGreaterThan(80);
  }
});

it("sur téléphone couché, le volet prend la largeur en trop", () => {
  const large = disposer(MONDES.bureau.pres, { l: 844, h: 390 });
  const bureau = disposer(MONDES.bureau.pres, { l: 1440, h: 900 });
  expect(large.volet.l).toBeGreaterThan(bureau.volet.l);
  const volet = projeter(large.volet, large.camera);
  expect(volet.x + volet.l).toBeLessThanOrEqual(844);
});
