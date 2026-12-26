import { type CSSProperties } from "react";
import { categorieDe } from "../api/chaines";
import { type CategorieId, type ChaineId, type Passage } from "../api/types";
import mireAnimes from "../decor/mire-animes.svg";
import mireDessins from "../decor/mire-dessins-animes.svg";
import mireFilms from "../decor/mire-films.svg";
import mireSeries from "../decor/mire-series.svg";
import mireSpectacles from "../decor/mire-spectacles.svg";
import { type Forme, PINCES } from "./etendre";
import "./tissu.css";

export const MIRES: Record<CategorieId, string> = {
  series: mireSeries,
  animes: mireAnimes,
  "dessins-animes": mireDessins,
  films: mireFilms,
  spectacles: mireSpectacles,
};

export const mireDe = (id: ChaineId): string => MIRES[categorieDe(id)];

/** Sans fond ni affiche, le drap porte l'emblème de la catégorie : jamais un tissu vide. */
export const imageDe = (p: Passage, f?: Forme): string =>
  (f?.startsWith("p")
    ? (p.images.affiche ?? p.images.fond)
    : (p.images.fond ?? p.images.affiche)) ?? mireDe(p.chaine);

/** Un drap et ses pinces : l'image d'un programme imprimée sur du coton. */
export function Tissu({ passage, forme }: { passage: Passage; forme: Forme }) {
  return (
    <span className="tissu" data-forme={forme} aria-hidden="true">
      <span className="tissu-toile">
        <span className="tissu-coupe">
          <img src={imageDe(passage, forme)} alt="" loading="lazy" decoding="async" />
        </span>
      </span>
      {PINCES[forme].map((a) => (
        <i key={a} className="tissu-pince" style={{ "--a": a } as CSSProperties} />
      ))}
    </span>
  );
}
