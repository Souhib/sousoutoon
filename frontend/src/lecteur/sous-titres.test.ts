import { describe, expect, it } from "vitest";
import { aLInstant, lireVtt } from "./sous-titres";

const ecrire = (texte: string) =>
  lireVtt(texte).map((r) => r.lignes.map((l) => l.map((m) => m.texte).join("")).join("|"));

describe("un fichier WebVTT", () => {
  it("se lit avec ou sans numéros, heures, réglages et fins de ligne de Windows", () => {
    const r = lireVtt(
      "WEBVTT\r\n\r\n1\r\n00:01.500 --> 00:03.000 align:middle\r\nBonjour.\r\n\r\n01:00:02.000 --> 01:00:04.250\r\nEncore\r\nlà ?",
    );
    expect(r.map((x) => [x.debut, x.fin])).toEqual([
      [1.5, 3],
      [3602, 3604.25],
    ]);
    expect(r[1]?.lignes).toHaveLength(2);
  });

  it("garde l'italique, même à cheval sur deux lignes, et jette le reste", () => {
    const [r] = lireVtt(
      "WEBVTT\n\n00:00.000 --> 00:02.000\n<font color=red>Il dit</font> <i>viens\navec moi</i>.",
    );
    expect(r?.lignes[0]?.map((m) => [m.texte, m.italique])).toEqual([
      ["Il dit", false],
      [" ", false],
      ["viens", true],
    ]);
    expect(r?.lignes[1]?.map((m) => [m.texte, m.italique])).toEqual([
      ["avec moi", true],
      [".", false],
    ]);
  });

  it("nettoie les ordres ASS et les entités", () => {
    expect(
      ecrire("WEBVTT\n\n00:00.000 --> 00:02.000\n{\\an8\\pos(1,2)}Toi &amp; moi &lt;3"),
    ).toEqual(["Toi & moi <3"]);
  });

  it("écrit en haut ce qui doit l'être", () => {
    const haut = (t: string) => lireVtt(`WEBVTT\n\n00:00.000 --> 00:02.000${t}`)[0]?.haut;
    expect(haut("\n{\\an8}Gare de l'Est")).toBe(true);
    expect(haut(" line:5%\nGare")).toBe(true);
    expect(haut(" line:90%\nGare")).toBe(false);
    expect(haut("\nGare")).toBe(false);
  });

  it("ignore les notes, les styles et les répliques vides", () => {
    expect(
      ecrire(
        "WEBVTT\n\nNOTE rien\n\nSTYLE\n::cue { color: red }\n\n00:01.000 --> 00:02.000\n\n00:03.000 --> 00:03.000\nJamais\n\n00:04.000 --> 00:05.000\nOui",
      ),
    ).toEqual(["Oui"]);
  });
});

describe("la réplique à l'écran", () => {
  const r = lireVtt(
    "WEBVTT\n\n00:01.000 --> 00:04.000\nA\n\n00:02.000 --> 00:03.000\nB\n\n00:10.000 --> 00:12.000\nC",
  );
  const a = (t: number) => aLInstant(r, t).map((x) => x.lignes[0]?.[0]?.texte);
  it("peut être double, et disparaît à sa fin", () => {
    expect(a(0.5)).toEqual([]);
    expect(a(1)).toEqual(["A"]);
    expect(a(2.5)).toEqual(["A", "B"]);
    expect(a(3)).toEqual(["A"]);
    expect(a(4)).toEqual([]);
    expect(a(11)).toEqual(["C"]);
  });
});
