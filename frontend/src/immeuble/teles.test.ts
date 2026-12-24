import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type Peintre } from "./rendu";
import { Teles } from "./teles";

beforeEach(() => {
  const dessin = new Proxy({}, { get: () => () => undefined, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(dessin as never);
  vi.stubGlobal(
    "Image",
    class {
      src = "";
      naturalWidth = 1280;
      naturalHeight = 720;
      decode = () => Promise.resolve();
    },
  );
  vi.stubGlobal(
    "Path2D",
    class {
      readonly vide = true;
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("fond une image dans la suivante, mais ne sort pas la première du noir", async () => {
  const peintre = { vignette: vi.fn(), gens: vi.fn() } as unknown as Peintre;
  const teles = new Teles(peintre, () => undefined);
  const montrer = async (image: string) => {
    teles.regler("films", { image, couleur: [90, 60, 30] });
    await vi.waitFor(() => {
      expect(teles.estPosee("films")).toBe(true);
    });
    return teles.de("films").fondu;
  };
  expect(await montrer("/fixes/un")).toBe(1);
  expect(await montrer("/fixes/deux")).toBe(0);
  // Les images ont été rendues pendant un long film : la prochaine est de nouveau la première.
  teles.oublier();
  expect(await montrer("/fixes/trois")).toBe(1);
});
