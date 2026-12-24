import { describe, expect, it } from "vitest";
import { pisteHevc, sansOrphelines } from "./orphelines";

const u32 = (...n: number[]) =>
  n.flatMap((x) => [x >>> 24, (x >> 16) & 255, (x >> 8) & 255, x & 255]);
const boite = (nom: string, ...corps: number[][]) => {
  const c = corps.flat();
  return [...u32(c.length + 8), ...new TextEncoder().encode(nom), ...c];
};
const tampon = (...o: number[][]) => new Uint8Array(o.flat()).buffer;

/** Une image d'une seule tranche du genre voulu, remplie de `n` octets reconnaissables. */
const image = (genre: number, marque: number, n = 6) => [
  ...u32(n),
  genre << 1,
  1,
  ...Array<number>(n - 2).fill(marque),
];
const CRA = 21;
const RASL = 8;
const RADL = 6;
const SUITE = 1;

/** Un morceau comme ffmpeg les écrit : la vidéo, puis le son, chacun avec sa position dans `mdat`. */
function morceau(genres: number[], son: number[]): number[] {
  const images = genres.map((g, i) => image(g, i + 1, 6 + i));
  const video = images.flat();
  const faire = (tete: number) =>
    boite(
      "moof",
      boite(
        "traf",
        boite("tfhd", u32(0x020038, 1, 40, 0, 0)),
        boite("tfdt", u32(0x01000000, 0, 1000)),
        boite(
          "trun",
          u32(0xb05, images.length, tete + 8, 0),
          images.flatMap((x, i) => u32(40, x.length, i === 0 ? 200 : 10)),
        ),
      ),
      boite(
        "traf",
        boite("tfhd", u32(0x020038, 2, 40, 0, 0)),
        boite("tfdt", u32(0x01000000, 0, 900)),
        boite("trun", u32(0x201, 1, tete + 8 + video.length, son.length)),
      ),
    );
  return [...faire(faire(0).length), ...boite("mdat", video, son)];
}

/** Ce qu'un lecteur y trouve : les données de chaque piste, là où le `trun` dit qu'elles sont. */
function lire(b: ArrayBuffer) {
  const v = new DataView(b);
  const o = new Uint8Array(b);
  const nom = (a: number) => String.fromCharCode(...o.slice(a + 4, a + 8));
  const pistes: { genres: number[]; tailles: number[]; debut: string; dts: number; pts: number }[] =
    [];
  let fin = 0;
  for (let m = 0; m < b.byteLength; m += v.getUint32(m)) {
    fin = m + v.getUint32(m);
    if (nom(m) !== "moof") continue;
    for (let t = m + 8; t < fin; t += v.getUint32(t)) {
      const tfhd = t + 8;
      const tfdt = tfhd + v.getUint32(tfhd);
      const trun = tfdt + v.getUint32(tfdt);
      expect(trun + v.getUint32(trun)).toBe(t + v.getUint32(t));
      const complet = (v.getUint32(trun + 8) & 0x800) !== 0;
      const dts = v.getUint32(tfdt + 16);
      let a = m + v.getUint32(trun + 16);
      const p = { genres: [] as number[], tailles: [] as number[], debut: "", dts, pts: dts };
      p.debut = [...o.slice(a, a + 3)].join();
      for (let i = 0; i < v.getUint32(trun + 12); i++) {
        const e = trun + (complet ? 24 + i * 12 : 20 + i * 4);
        const n = v.getUint32(complet ? e + 4 : e);
        if (complet && i === 0) p.pts = dts + v.getUint32(e + 8);
        p.genres.push((o[a + 4] ?? 0) >> 1);
        p.tailles.push(n);
        a += n;
      }
      pistes.push(p);
    }
  }
  expect(fin).toBe(b.byteLength);
  return pistes;
}

describe("les images orphelines", () => {
  it("s'en vont du début, et rien d'autre ne bouge", () => {
    const avant = tampon(
      boite("styp", u32(1)),
      morceau([CRA, RASL, RADL, RASL, SUITE], [7, 8, 9, 10, 11]),
    );
    const [film, son] = lire(sansOrphelines(avant, 1));
    expect(film!.genres).toEqual([CRA, RADL, SUITE]);
    expect(film!.tailles).toEqual([10, 12, 14]);
    // Deux images de 40 en moins : l'image clé se décode plus tard, et s'affiche à la même heure.
    expect([film!.dts, film!.pts]).toEqual([1080, 1200]);
    expect(son!.debut).toBe("7,8,9");
    expect(son!.tailles).toEqual([5]);
    expect(son!.dts).toBe(900);
  });

  it("s'en vont de chaque morceau d'un segment qui en a plusieurs", () => {
    const [a, sonA, b, sonB] = lire(
      sansOrphelines(
        tampon(morceau([CRA, RASL, SUITE], [1, 2, 3]), morceau([CRA, RASL, RASL], [4, 5, 6])),
        1,
      ),
    );
    expect(a!.genres).toEqual([CRA, SUITE]);
    expect(b!.genres).toEqual([CRA]);
    expect([sonA!.debut, sonB!.debut]).toEqual(["1,2,3", "4,5,6"]);
  });

  it("laissent intact un segment qui n'en a pas, ou une autre piste", () => {
    const sans = tampon(morceau([CRA, SUITE, SUITE], [1, 2, 3]));
    expect(sansOrphelines(sans, 1)).toBe(sans);
    const autre = tampon(morceau([CRA, RASL], [1, 2, 3]));
    expect(sansOrphelines(autre, 3)).toBe(autre);
  });

  it("ne se cherchent que dans une piste HEVC", () => {
    const init = (image: string) =>
      tampon(
        boite(
          "moov",
          boite(
            "trak",
            boite("tkhd", u32(0, 0, 0, 4)),
            boite(
              "mdia",
              boite("minf", boite("stbl", boite("stsd", u32(0, 1), boite(image, u32(0))))),
            ),
          ),
        ),
      );
    expect(pisteHevc(init("hvc1"))).toBe(4);
    expect(pisteHevc(init("avc1"))).toBeNull();
  });
});
