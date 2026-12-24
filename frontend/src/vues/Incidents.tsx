import { useEffect, useState } from "react";
import { type Passage } from "../api/types";
import { api } from "../api/client";
import { Ampoule } from "../decor/Definitions";
import { Icone } from "../decor/icones";
import { useCourant, useHeure, usePassages } from "../etat/crochets";
import { useMagasin } from "../etat/magasin";
import { forme, PROPORTIONS } from "../linge/etendre";
import { Tissu } from "../linge/Tissu";
import { aVenir } from "../temps/grille";
import { dansSecondes, depuis, heure } from "../temps/mots";
import { tele } from "../tele/poste";
import mire from "../decor/mire-films.svg";
import "./incidents.css";

/* ---------------------------------------------------------------- un programme en panne, trop de monde */

/** Compte à rebours en heure locale. */
function useReste(echeance: number): number {
  const [reste, dire] = useState(() => echeance - Date.now());
  useEffect(() => {
    const t = setInterval(() => {
      dire(echeance - Date.now());
    }, 250);
    return () => {
      clearInterval(t);
    };
  }, [echeance]);
  return reste;
}

function VersImmeuble() {
  return (
    <button
      type="button"
      className="geste"
      onClick={() => {
        tele.versFacade();
      }}
    >
      L’immeuble
    </button>
  );
}

function Complet({ reprise }: { reprise: number }) {
  const reste = useReste(reprise);
  return (
    <>
      <h2>Il y a trop de monde.</h2>
      {/* L'écriteau est une alerte : dites à voix haute, les secondes en feraient une par seconde. */}
      <p>
        La télé réessaie toute seule<span aria-hidden="true"> {dansSecondes(reste)}</span>.
      </p>
      <div className="rang">
        <button
          type="button"
          className="geste fort"
          onClick={() => {
            tele.relancer();
          }}
        >
          Réessayer maintenant
        </button>
        <VersImmeuble />
      </div>
    </>
  );
}

function Panne() {
  const t = useHeure();
  const chaine = useMagasin((e) => e.chaine);
  const p = useMagasin((e) => e.lecture?.passage ?? null);
  const suivant = aVenir(usePassages(chaine), Math.max(t, p?.debut_ms ?? t), 1)[0];
  return (
    <>
      <h2>Ce programme ne passe pas.</h2>
      {suivant && (
        <p>
          La suite{"\u00a0"}: {suivant.titre}, à {heure(suivant.debut_ms)}.
        </p>
      )}
      <div className="rang">
        <button
          type="button"
          className="geste fort"
          onClick={() => {
            tele.voirSuite();
          }}
        >
          <Icone nom="suite" />
          Voir la suite
        </button>
        <button
          type="button"
          className="geste"
          onClick={() => {
            tele.relancer();
          }}
        >
          Réessayer
        </button>
        <VersImmeuble />
      </div>
    </>
  );
}

export function Incident() {
  const etat = useMagasin((e) => e.lecture?.etat);
  if (etat?.quoi !== "complet" && etat?.quoi !== "panne") return null;
  return (
    <section className="incident" role="alert">
      {etat.quoi === "complet" ? <Complet reprise={etat.reprise} /> : <Panne />}
    </section>
  );
}

/* ---------------------------------------------------------------- la fin, en différé */

/** Le programme d'après, même s'il est déjà sorti de la grille. */
function useApres(p: Passage | null): Passage | null {
  const connu = usePassages(p?.chaine ?? "films").find((x) => x.seq === (p?.seq ?? -2) + 1);
  const [lu, ranger] = useState<Passage | null>(null);
  const manque = p !== null && !connu;
  useEffect(() => {
    if (!manque) return;
    let fini = false;
    api.programmes(p.chaine, p.seq + 1, 1).then(
      ([x]) => {
        if (!fini) ranger(x ?? null);
      },
      () => undefined,
    );
    return () => {
      fini = true;
    };
  }, [manque, p]);
  return connu ?? lu;
}

function Choix({
  passage,
  titre,
  detail,
  compte,
  direct,
  faire,
}: {
  passage: Passage;
  titre: string;
  detail: string;
  /** Ce qui se passera sans rien faire. */
  compte?: string;
  direct?: boolean;
  faire: () => void;
}) {
  const f = forme(passage);
  return (
    <button
      type="button"
      className={`choix${direct ? " au-direct" : ""}`}
      data-defaut={direct}
      onClick={faire}
    >
      <span className="choix-drap" style={{ aspectRatio: PROPORTIONS[f] }}>
        <Tissu passage={passage} forme={f} />
        {direct && <Ampoule />}
      </span>
      <span className="choix-dit">
        <b className="titre-peint">{titre}</b>
        <span>{detail}</span>
        {compte && <span>{compte}</span>}
      </span>
    </button>
  );
}

export function ChoixFin() {
  const t = useHeure();
  const lecture = useMagasin((e) => e.lecture);
  const chaine = useMagasin((e) => e.chaine);
  const courant = useCourant(chaine, t);
  const fini = lecture?.passage ?? null;
  const apres = useApres(fini);
  const reste = useReste(lecture?.etat.quoi === "fin" ? lecture.etat.echeance : 0);
  if (!fini) return null;
  return (
    <section className="fin" aria-label="C’est la fin">
      <h2>{fini.titre}, c’est fini.</h2>
      <div className="fin-corde">
        <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 1Q50 9 100 1" />
        </svg>
        {courant && (
          <Choix
            passage={courant}
            direct
            titre="Rejoindre le direct"
            detail={`${courant.titre}, ${depuis(courant, t)}`}
            compte={`Automatique ${dansSecondes(reste)}`}
            faire={() => {
              tele.auDirect();
            }}
          />
        )}
        {apres && apres.debut_ms <= t && (
          <Choix
            passage={apres}
            titre="Voir la suite depuis son début"
            detail={apres.titre}
            faire={() => {
              void tele.suivantDepuisDebut();
            }}
          />
        )}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- mots brefs */

/** Ce qui vient de se passer, écrit un instant à l'écran et dit au lecteur d'écran. */
export function Annonces() {
  const annonce = useMagasin((e) => e.annonce);
  const connexion = useMagasin((e) => e.connexion);
  const vue = useMagasin((e) => e.vue);
  const refuse = useMagasin((e) => e.sonRefuse && e.lecture !== null);
  const reprise_ms = useMagasin((e) =>
    e.lecture?.etat.quoi === "entracte" ? (e.lecture.passage?.fin_ms ?? null) : null,
  );
  return (
    <div className="annonces">
      {refuse && vue !== "facade" && (
        <button
          type="button"
          className="geste activer-son"
          onClick={() => {
            tele.basculerSon();
          }}
        >
          <Icone nom="muet" />
          Activer le son
        </button>
      )}
      <div role="status">
        {annonce && (
          <p key={annonce.cle} className="annonce">
            {annonce.texte}
          </p>
        )}
        {/* L'image a fini un peu avant l'heure : sans ce mot, on croirait à un arrêt. */}
        {reprise_ms !== null && vue !== "facade" && (
          <p className="annonce">La suite à {heure(reprise_ms)}.</p>
        )}
        {!connexion && <p className="annonce connexion">Connexion perdue. La télé réessaie.</p>}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- hors du tailnet */

export function Interdit() {
  return (
    <main className="interdit">
      <img src={mire} alt="" />
      <h1>Cette télé est réservée au tailnet</h1>
      <p>Branchez-vous dessus, puis revenez.</p>
      <button
        type="button"
        className="geste fort"
        onClick={() => {
          location.reload();
        }}
      >
        Réessayer
      </button>
    </main>
  );
}
