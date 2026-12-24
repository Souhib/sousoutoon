import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CHAINES, type ChaineId } from "../api/types";
import { useCourant, useHeure, usePassages } from "../etat/crochets";
import { ecrire, type Reprise, useMagasin } from "../etat/magasin";
import { ambiance } from "../immeuble";
import { type LieuChaine, type Lieux } from "../immeuble/contrat";
import { Icone } from "../decor/icones";
import { aVenir } from "../temps/grille";
import { heure, reprise, reste, titreCourt, voisins } from "../temps/mots";
import { surLieux, tele } from "../tele/poste";
import "./facade.css";

const poser = (e: HTMLElement | null, x: number, y: number, l: number, h: number) => {
  if (!e) return;
  const s = e.style;
  s.left = `${x.toFixed(1)}px`;
  s.top = `${y.toFixed(1)}px`;
  s.width = `${l.toFixed(1)}px`;
  s.height = `${h.toFixed(1)}px`;
};

/** On ne lit ici que des minutes. */
const PAS_MS = 5000;

/** La toile est-elle assez large pour « commencé à 21 h 29, encore 1 h 03 » ? */
const LARGEUR_LONGUE = 15.6;

/** Pose un bouton de chaîne sur son store, sa fenêtre et sa toile. */
function placer(b: HTMLElement, l: LieuChaine, debout: boolean): void {
  const { image, store, panneau } = l;
  const dans = (nom: string) => b.querySelector<HTMLElement>(nom);
  const x = Math.min(store.x, panneau.x);
  const largeur = Math.max(store.x + store.l, panneau.x + panneau.l) - x;
  const y = store.y - store.h * 0.4;
  poser(b, x, y, largeur, panneau.y + panneau.h - y);
  poser(dans(".nom"), store.x - x, store.y - y, store.l, store.h);
  poser(dans(".cadre"), image.x - x, image.y - y, image.l, image.h);
  poser(dans(".toile"), panneau.x - x, panneau.y - y, panneau.l, panneau.h);
  // Les mesures de la maquette : 34 et 24 px sur une toile de 84 px, celle d'un écran 1080p.
  const grand = panneau.l > innerWidth * 0.7;
  const k = Math.min(1.5, Math.max(1, innerWidth / 480));
  const titre = debout ? (grand ? 25 : 18) * k : Math.min(46, Math.max(17, panneau.h * 0.4));
  const quand = debout ? (grand ? 17.5 : 16) * k : Math.min(34, Math.max(16, panneau.h * 0.285));
  const nom = Math.max(16, Math.min(debout ? 17 * k : 60, store.h * 0.86));
  b.style.setProperty("--nom", `${nom}px`);
  b.style.setProperty("--titre", `${titre}px`);
  b.style.setProperty("--quand", `${quand}px`);
  // React ne touche pas à ces classes : celle qu'il écrit ne change jamais.
  b.classList.toggle("courte", panneau.l < quand * LARGEUR_LONGUE + 24);
  b.classList.toggle("basse", panneau.h < 58);
  ajuster(dans(".titre"));
}

/** Un titre qui ne tient pas sur une ligne en prend deux, plus serrées. */
function ajuster(titre: HTMLElement | null): void {
  if (!titre) return;
  titre.classList.remove("long");
  titre.classList.toggle("long", titre.scrollWidth > titre.clientWidth);
}

/** Écrit la façade au repos ; la caméra fera le reste. */
function ecrireSur(textes: HTMLElement, repos: Lieux["facade"]["repos"], debout: boolean): void {
  for (const b of textes.querySelectorAll<HTMLElement>(".fenetre"))
    placer(b, repos[b.dataset.chaine as ChaineId], debout);
  const films = repos.films.panneau;
  const k = debout ? innerWidth / 390 : films.l / 564.7;
  const ciel = textes.querySelector<HTMLElement>(".ciel");
  if (!ciel) return;
  ciel.style.setProperty("--k", String(Math.max(k, 0.62)));
  ciel.style.top = `${debout ? 0 : repos.series.store.y - 146 * k}px`;
  ciel.style.right = `${debout ? 0 : innerWidth - films.x - films.l}px`;
  ciel.classList.toggle("debout", debout);
}

function Fenetre({ id, reprise: r }: { id: ChaineId; reprise: Reprise | undefined }) {
  const t = useHeure(PAS_MS);
  const nom = useMagasin((e) => e.chaines?.[id].nom ?? "");
  const p = useCourant(id, t);
  const suivant = aVenir(usePassages(id), t, 1)[0];
  const [vise, viser] = useState(false);
  const titre = useRef<HTMLElement>(null);
  const dit = p ? titreCourt(p.titre, 40) : "";
  useLayoutEffect(() => {
    ajuster(titre.current);
    // Nos lettres n'ont pas la largeur de celles qui attendent à leur place.
    void document.fonts.ready.then(() => {
      ajuster(titre.current);
    });
  }, [dit]);

  const eclairer = (oui: boolean) => {
    viser(oui);
    tele.immeuble?.viser(oui ? id : null);
  };

  const avancee = p ? (t - p.debut_ms) / (p.fin_ms - p.debut_ms) : 0;
  const apres = suivant && `à ${heure(suivant.debut_ms)}, ${titreCourt(suivant.titre, 26)}`;
  const encore = p ? reste(p, t) : "";
  const deja = r ? reprise(r, p) : null;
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
      <span className="nom titre-peint">{nom}</span>
      <span className="cadre" />
      <span className="toile">
        {p && (
          <>
            <span className="fil">
              <i style={{ transform: `scaleX(${avancee})` }} />
              <b style={{ left: `${avancee * 100}%` }} />
            </span>
            <span className="titre" ref={titre}>
              {dit}
            </span>
            <span className="quand">
              <span className="large">{vise && apres ? `Ensuite ${apres}` : long}</span>
              <span className="etroit">{vise && apres ? apres : (deja ?? encore)}</span>
            </span>
          </>
        )}
      </span>
    </button>
  );
}

export function Facade({ defileur }: { defileur: React.RefObject<HTMLElement | null> }) {
  const textes = useRef<HTMLDivElement>(null);
  const t = useHeure(PAS_MS);
  const vue = useMagasin((e) => e.vue);
  const pret = useMagasin((e) => e.chaines !== null);
  const reprises = useMagasin((e) => e.reprises);
  const monde = useMagasin((e) =>
    e.chaines ? CHAINES.reduce((n, id) => n + (e.chaines?.[id].spectateurs ?? 0), 0) : 0,
  );
  const { soleil, clair } = ambiance(t);

  useEffect(() => {
    let ecrite: Lieux["facade"]["repos"] | null = null;
    return surLieux(({ facade }) => {
      const e = textes.current;
      if (!e) return;
      if (facade.repos !== ecrite) {
        ecrite = facade.repos;
        ecrireSur(e, ecrite, tele.immeuble?.debout ?? false);
      }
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
          {foule && <p className="foule">{foule}</p>}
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
        {CHAINES.map((id) => (
          <Fenetre key={id} id={id} reprise={reprises[id]} />
        ))}
      </div>
    </main>
  );
}
