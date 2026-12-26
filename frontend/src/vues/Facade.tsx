import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CHAINES, paireDe } from "../api/chaines";
import { type CategorieId, type ChaineId } from "../api/types";
import { useCourant, useHeure, usePassages } from "../etat/crochets";
import { ecrire, type Reprise, useMagasin } from "../etat/magasin";
import { useForme } from "../etat/forme";
import { ambiance, ETAGES } from "../immeuble";
import { type Repos } from "../immeuble/contrat";
import { Icone } from "../decor/icones";
import { aVenir } from "../temps/grille";
import { dureeDite, heure, nomNumerote, reprise, reste, titreCourt, voisins } from "../temps/mots";
import { surLieux, tele } from "../tele/poste";
import { accorder, placer } from "./toiles";
import "./facade.css";

/** On ne lit ici que des minutes. */
const PAS_MS = 5000;
const MIN = 60_000;
/** À cette échelle, la seconde ligne du ciel tombe dans la bande pâle au ras du toit. */
const PETIT_CIEL = 0.62;

/** Écrit la façade au repos ; la caméra fera le reste. */
function ecrireSur(textes: HTMLElement, repos: Repos, debout: boolean): void {
  const { echelle, toit, stores } = repos;
  for (const paire of textes.querySelectorAll<HTMLElement>(".paire"))
    placer(paire, paire.dataset.categorie as CategorieId, repos);
  const ciel = textes.querySelector<HTMLElement>(".ciel");
  if (!ciel) return;
  ciel.style.setProperty("--k", String(Math.max(echelle, PETIT_CIEL)));
  ciel.style.top = `${debout ? 0 : toit - 108 * echelle}px`;
  ciel.style.right = `${debout ? 0 : innerWidth - stores.films.x - stores.films.l}px`;
  ciel.classList.toggle("debout", debout);
  ciel.classList.toggle("petit", !debout && echelle < PETIT_CIEL);
}

function Fenetre({ id, reprise: r }: { id: ChaineId; reprise: Reprise | undefined }) {
  const t = useHeure(PAS_MS);
  const nom = useMagasin((e) => nomNumerote(e.chaines?.[id].nom ?? "", id));
  const p = useCourant(id, t);
  const suivant = aVenir(usePassages(id), t, 1)[0];
  const [vise, viser] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  const titre = p ? titreCourt(p.titre, 40) : "";
  const deja = r ? reprise(r, p) : null;
  const minutes = p ? dureeDite(Math.max(MIN, p.fin_ms - t)) : "";
  useLayoutEffect(() => {
    const ajuster = () => {
      const paire = bouton.current?.closest<HTMLElement>(".paire");
      if (paire) accorder(paire);
    };
    ajuster();
    // Nos lettres n'ont pas la largeur de celles qui attendent à leur place.
    void document.fonts.ready.then(ajuster);
  }, [titre, deja, minutes]);

  const eclairer = (oui: boolean) => {
    viser(oui);
    tele.immeuble?.viser(oui ? id : null);
  };

  const avancee = p ? (t - p.debut_ms) / (p.fin_ms - p.debut_ms) : 0;
  const apres = suivant ? `à ${heure(suivant.debut_ms)}, ${titreCourt(suivant.titre, 26)}` : null;
  const ensuite = vise ? apres : null;
  const encore = p ? reste(p, t) : "";
  const long = deja ?? (p ? `commencé à ${heure(p.debut_ms)}, ${encore}` : "");
  const voix = [
    p ? `${nom} : ${p.titre}, ${long}` : nom,
    deja ? encore : null,
    apres ? `Ensuite ${apres}` : null,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <button
      type="button"
      ref={bouton}
      className="fenetre"
      data-chaine={id}
      aria-label={voix}
      onClick={() => {
        eclairer(false);
        tele.entrer(id);
      }}
      onFocus={(e) => {
        if (e.currentTarget.matches(":focus-visible")) eclairer(true);
      }}
      onBlur={() => {
        eclairer(false);
      }}
      onPointerEnter={() => {
        eclairer(true);
      }}
      onPointerLeave={() => {
        eclairer(false);
      }}
      onPointerCancel={() => {
        eclairer(false);
      }}
    >
      <span className="cadre" />
      <span className={ensuite ? "toile vise" : "toile"}>
        {p && (
          <>
            <span className="fil">
              <i style={{ transform: `scaleX(${avancee})` }} />
              <b style={{ left: `${avancee * 100}%` }} />
            </span>
            <span className="dit">
              <span className="titre">{titre}</span>{" "}
              <span className="quand">
                <span className="large">{ensuite ? `Ensuite ${ensuite}` : long}</span>
                <span className="etroit">{ensuite ?? deja ?? reste(p, t, true)}</span>
                <span className="bref">
                  {deja ?? (
                    <>
                      <span className="encore">encore </span>
                      {minutes}
                    </>
                  )}
                </span>
              </span>
            </span>
          </>
        )}
      </span>
    </button>
  );
}

/** Un store et les deux fenêtres qu'il abrite. */
function Paire({ categorie }: { categorie: CategorieId }) {
  const nom = useMagasin((e) => e.chaines?.[categorie].nom ?? "");
  const reprises = useMagasin((e) => e.reprises);
  return (
    <section className="paire" data-categorie={categorie} aria-label={nom}>
      <h2 className="nom">{nom}</h2>
      {paireDe(categorie).map((id) => (
        <Fenetre key={id} id={id} reprise={reprises[id]} />
      ))}
    </section>
  );
}

export function Facade({ defileur }: { defileur: React.RefObject<HTMLElement | null> }) {
  const textes = useRef<HTMLDivElement>(null);
  const t = useHeure(PAS_MS);
  const vue = useMagasin((e) => e.vue);
  const pret = useMagasin((e) => e.chaines !== null);
  const monde = useMagasin((e) =>
    e.chaines ? CHAINES.reduce((n, id) => n + (e.chaines?.[id].spectateurs ?? 0), 0) : 0,
  );
  const etages = ETAGES[useForme() === "debout" ? "debout" : "large"];
  const [fixe, figer] = useState(false);
  const { soleil, clair } = ambiance(t, fixe);

  useEffect(() => {
    let ecrite: Repos | null = null;
    return surLieux(({ facade }) => {
      const e = textes.current;
      if (!e) return;
      if (facade.repos !== ecrite) {
        ecrite = facade.repos;
        ecrireSur(e, ecrite, tele.immeuble?.debout ?? false);
      }
      figer(tele.immeuble?.fixe ?? false);
      // Peints sur le mur : ils avancent avec lui, et disparaissent avec lui.
      const { x, y, echelle, opacite } = facade;
      e.style.transform = `translate(${x}px,${y}px) scale(${echelle})`;
      e.style.opacity = String(opacite);
      e.style.visibility = opacite > 0 ? "visible" : "hidden";
    });
  }, []);

  const foule = voisins(monde);
  return (
    <main ref={defileur} className="rue" aria-label="L’immeuble" inert={vue !== "facade"}>
      <h1 className="lecteur-seul">sousoutoon+</h1>
      <div ref={textes} className={`textes${soleil ? " soleil" : ""}${clair ? " clair" : ""}`}>
        <div className="ciel">
          <p className="horloge titre-peint">{pret ? heure(t) : ""}</p>
          {foule && (
            <p className="foule">
              {foule} <span className="ou">devant la télé</span>
            </p>
          )}
          <button
            type="button"
            className="geste reglages"
            onClick={() => {
              ecrire({ panneau: "reglages" });
            }}
          >
            <Icone nom="reglages" />
            <span>Réglages</span>
          </button>
        </div>
        {etages.map((c) => (
          <Paire key={c} categorie={c} />
        ))}
      </div>
    </main>
  );
}
