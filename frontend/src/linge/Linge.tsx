import { type CSSProperties, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { type Passage } from "../api/types";
import { trace } from "../corde/fil";
import { Ampoule } from "../decor/Definitions";
import { duree } from "../temps/grille";
import { dureeDite, heure, quoiCourt, titreCourt } from "../temps/mots";
import { calme } from "../tele/poste";
import { sourisBouge } from "../tele/souris";
import { type Cotes, etendre } from "./etendre";
import { Tissu } from "./Tissu";
import "./linge.css";

export interface Pendu {
  passage: Passage;
  enCeMoment: boolean;
}

interface Props {
  suite: readonly Pendu[];
  /** Les cotes, sauf la largeur, que la corde mesure elle-même. `h` : le plus grand drap voulu. */
  cotes: Omit<Cotes, "largeurMin">;
  vise: number | null;
  /** Celui que la fiche décrit, visé ou seulement survolé. */
  montre?: number | null;
  surViser: (seq: number) => void;
  /** Un passage de la souris : la fiche change, sans rien retenir. */
  surSurvoler?: (seq: number | null) => void;
  /** Les draps arrivent en glissant le long de la corde. */
  entree?: boolean;
}

/** Un drap plus petit ne montre plus rien : on renonce plutôt au titre, et il ne reste que l'heure. */
const DRAP_MIN = 56;
const HEURE_SEULE = 36;

/** Taille d'un élément, suivie. */
function useTaille(ref: RefObject<HTMLElement | null>): { l: number; h: number } {
  const [taille, dire] = useState({ l: 0, h: 0 });
  useEffect(() => {
    const e = ref.current;
    if (!e) return;
    const o = new ResizeObserver(() => {
      dire({ l: Math.round(e.clientWidth), h: Math.round(e.clientHeight) });
    });
    o.observe(e);
    return () => {
      o.disconnect();
    };
  }, [ref]);
  return taille;
}

/** Les programmes à venir, pendus à la corde ; elle coulisse sur ses poulies. */
export function Linge({ suite, cotes, vise, montre = vise, surViser, surSurvoler, entree }: Props) {
  const defile = useRef<HTMLDivElement>(null);
  const taille = useTaille(defile);
  // La corde pend plus ou moins bas selon l'écran : les draps prennent la place qui reste.
  const libre = taille.h - cotes.haut;
  const serre = taille.h > 0 && libre < DRAP_MIN + cotes.dit;
  const h = Math.min(cotes.h, Math.max(DRAP_MIN, libre - (serre ? HEURE_SEULE : cotes.dit)));
  const linge = useMemo(
    () =>
      etendre(
        suite.map((s) => s.passage),
        { ...cotes, h, largeurMin: taille.l },
      ),
    [suite, cotes, h, taille.l],
  );
  const [bouts, mesurer] = useState({ avant: false, apres: false });

  useEffect(() => {
    const e = defile.current;
    if (!e) return;
    const voir = () => {
      mesurer({ avant: e.scrollLeft > 4, apres: e.scrollLeft < e.scrollWidth - e.clientWidth - 4 });
    };
    // La molette d'une souris va de haut en bas ; la corde, de gauche à droite.
    const rouler = (m: WheelEvent) => {
      if (Math.abs(m.deltaY) <= Math.abs(m.deltaX)) return;
      m.preventDefault();
      e.scrollLeft += m.deltaY;
    };
    voir();
    e.addEventListener("scroll", voir, { passive: true });
    e.addEventListener("wheel", rouler, { passive: false });
    return () => {
      e.removeEventListener("scroll", voir);
      e.removeEventListener("wheel", rouler);
    };
  }, [linge]);

  const coulisser = (sens: 1 | -1) => {
    const e = defile.current;
    e?.scrollBy({ left: sens * e.clientWidth * 0.7, behavior: calme() ? "auto" : "smooth" });
  };

  const d = trace(linge.largeur, cotes.haut, linge.creux, linge.poids);
  return (
    <div className={`linge${serre ? " serre" : ""}`}>
      <div className="linge-defile" ref={defile}>
        <div className="linge-corde" style={{ width: linge.largeur }}>
          <svg
            className="linge-brin"
            width={linge.largeur}
            height={cotes.haut + 60}
            aria-hidden="true"
          >
            <path d={d} className="ombre" />
            <path d={d} className="ame" />
            <path d={d} stroke="url(#torsade)" />
          </svg>
          <ol>
            {suite.map(({ passage: p, enCeMoment }, i) => {
              const e = linge.draps[i];
              if (!e) return null;
              return (
                <li key={p.seq}>
                  <button
                    type="button"
                    className={`drap${montre === p.seq ? " vise" : ""}${entree ? " entre" : ""}`}
                    data-defaut={i === 0 || undefined}
                    style={
                      {
                        left: e.x,
                        top: e.y,
                        width: e.l,
                        height: h,
                        rotate: `${e.angle}rad`,
                        "--droit": `${-e.angle}rad`,
                        "--rang": Math.min(i, 8),
                      } as CSSProperties
                    }
                    aria-pressed={vise === p.seq}
                    aria-label={`${enCeMoment ? "En ce moment" : heure(p.debut_ms)} : ${p.titre}, ${quoiCourt(p)}, ${dureeDite(duree(p))}`}
                    onClick={() => {
                      surViser(p.seq);
                    }}
                    onFocus={(ev) => {
                      if (ev.currentTarget.matches(":focus-visible")) surSurvoler?.(p.seq);
                    }}
                    onPointerMove={() => {
                      // Un vrai mouvement : un drap qui glisse sous la souris n'est pas visé.
                      if (sourisBouge()) surSurvoler?.(p.seq);
                    }}
                    onPointerLeave={() => surSurvoler?.(null)}
                  >
                    <Tissu passage={p} forme={e.forme} />
                    <span className="drap-dit" aria-hidden="true">
                      {enCeMoment ? (
                        <b className="en-ce-moment">En ce moment</b>
                      ) : (
                        <b>{heure(p.debut_ms)}</b>
                      )}
                      <span>{titreCourt(p.titre, e.forme.startsWith("p") ? 24 : 40)}</span>
                    </span>
                    {enCeMoment && <Ampoule />}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      {/* Pour la souris : au clavier et au doigt, la corde défile d'elle-même. */}
      <button
        type="button"
        className="linge-poulie g"
        tabIndex={-1}
        aria-hidden="true"
        disabled={!bouts.avant}
        onClick={() => {
          coulisser(-1);
        }}
      />
      <button
        type="button"
        className="linge-poulie d"
        tabIndex={-1}
        aria-hidden="true"
        disabled={!bouts.apres}
        onClick={() => {
          coulisser(1);
        }}
      />
    </div>
  );
}
