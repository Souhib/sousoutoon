import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { type Passage } from "../api/types";
import { Icone } from "../decor/icones";
import { type Instant, useCadre, useHeure, useInstant, usePassages } from "../etat/crochets";
import { useForme } from "../etat/forme";
import { ecrire, useMagasin } from "../etat/magasin";
import { Linge } from "../linge/Linge";
import { imageDe } from "../linge/Tissu";
import { corde, duree } from "../temps/grille";
import {
  dureeDite,
  genresDits,
  heure,
  ligneEtat,
  quoi,
  quoiCourt,
  reste as resteDit,
} from "../temps/mots";
import { tele } from "../tele/poste";
import { BoutonDirect, HAUT_BRIN } from "./Regarder";
import "./suite.css";

const viserOuLacher = (seq: number) => {
  ecrire((e) => ({ vise: e.vise === seq ? null : seq }));
};

/** Un résumé en anglais n'aide personne à choisir : à défaut du français, les genres. */
const resumeDe = (p: Passage): string =>
  p.resume && p.resume_langue === "fr" ? p.resume : genresDits(p.genres);

/** Quand passe ce programme, en une phrase. */
function quand(p: Passage, t: number): string {
  if (p.debut_ms > t) return `${heure(p.debut_ms)}, dans ${dureeDite(p.debut_ms - t)}`;
  return `En ce moment, ${resteDit(p, t)}`;
}

const revenirALEcran = () => {
  tele.revenirAuFilm();
};

function RetourALEcran() {
  return (
    <button type="button" className="geste fort" onClick={revenirALEcran}>
      <Icone nom="lire" />
      Retour à l’écran
    </button>
  );
}

function RevenirAuDebut() {
  return (
    <button
      type="button"
      className="geste"
      onClick={() => {
        tele.auDebut();
      }}
    >
      <Icone nom="debut" />
      Revenir au début
    </button>
  );
}

/** Ce qu'on peut faire d'un programme visé : à venir, rien ; à l'antenne, le rejoindre où il en est, ou au début. */
function GestesDuVise({ passage, instant }: { passage: Passage; instant: Instant }) {
  if (passage.debut_ms > instant.t) return null;
  return (
    <>
      {!instant.enDirect && <BoutonDirect instant={instant} apres={revenirALEcran} />}
      <DepuisLeDebut passage={passage} />
    </>
  );
}

function DepuisLeDebut({ passage }: { passage: Passage }) {
  return (
    <button
      type="button"
      className="geste"
      onClick={() => {
        tele.depuisDebut(passage);
        revenirALEcran();
      }}
    >
      <Icone nom="debut" />
      Voir depuis le début
    </button>
  );
}

/** Le résumé défile quand il est long ; sa dernière ligne pâlit tant qu'il en reste. */
function Resume({ texte }: { texte: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [reste, dire] = useState(false);
  useEffect(() => {
    const e = ref.current;
    if (!e) return;
    const voir = () => {
      dire(e.scrollTop + e.clientHeight < e.scrollHeight - 4);
    };
    const o = new ResizeObserver(voir);
    o.observe(e);
    e.addEventListener("scroll", voir, { passive: true });
    return () => {
      o.disconnect();
      e.removeEventListener("scroll", voir);
    };
  }, []);
  return (
    <p ref={ref} className={reste ? "reste" : ""}>
      {texte}
    </p>
  );
}

/** La fiche : le programme visé, sinon celui qui joue dans la fenêtre. */
function Fiche({ vise, instant }: { vise: Passage | null; instant: Instant }) {
  const p = vise ?? instant.passage;
  const { t } = instant;
  const resume = resumeDe(p);
  return (
    <>
      <h2 className={p.titre.length > 22 ? "long" : ""}>{p.titre}</h2>
      <p className="quoi">
        {quoi(p)}, {dureeDite(duree(p))}
      </p>
      <p className={`quand${vise ? "" : instant.enDirect ? " direct" : ""}`}>
        {vise ? quand(p, t) : ligneEtat(p, instant, t)}
      </p>
      <div className="resume">{resume && <Resume key={p.seq} texte={resume} />}</div>
      <div className="rang">
        {vise && <GestesDuVise passage={p} instant={instant} />}
        <RetourALEcran />
        {!vise && (instant.enDirect ? <RevenirAuDebut /> : <BoutonDirect instant={instant} />)}
      </div>
    </>
  );
}

function useSuite() {
  const chaine = useMagasin((e) => e.chaine);
  const passages = usePassages(chaine);
  const regarde = useMagasin((e) => e.lecture?.passage ?? null);
  const t = useHeure(5000);
  return useMemo(() => corde(passages, regarde, t), [passages, regarde, t]);
}

/* ---------------------------------------------------------------- grand écran, téléphone couché */

function ALaCorde({ couche }: { couche: boolean }) {
  const volet = useCadre("volet");
  const brin = useCadre("corde");
  const suite = useSuite();
  const instant = useInstant();
  const vise = useMagasin((e) => e.vise);
  const [survol, survoler] = useState<number | null>(null);
  const montre = survol ?? vise;
  const k = Math.min(innerWidth / 1440, innerHeight / 900);
  const cotes = useMemo(
    () =>
      couche
        ? { h: 78, dit: 40, ecart: 26, marge: 48, haut: HAUT_BRIN, creux: 4, lourd: 0.02, lMin: 96 }
        : {
            h: 200 * k,
            dit: Math.max(84 * k, 74),
            ecart: 34 * k,
            marge: 74 * k,
            haut: HAUT_BRIN,
            creux: 9 * k,
            lourd: 0.026,
            lMin: Math.max(118 * k, 104),
          },
    [couche, k],
  );
  return (
    <>
      <section className="volet" ref={volet} aria-label="Le programme" aria-live="polite">
        {instant && (
          <Fiche
            vise={suite.find((s) => s.passage.seq === montre)?.passage ?? null}
            instant={instant}
          />
        )}
      </section>
      <section className="brin-suite" ref={brin} aria-label="Les programmes à venir">
        <div className="brin-cadre">
          <Linge
            suite={suite}
            cotes={cotes}
            vise={vise}
            montre={montre}
            surViser={viserOuLacher}
            surSurvoler={survoler}
            entree
          />
        </div>
      </section>
    </>
  );
}

/* ---------------------------------------------------------------- téléphone debout */

/** Une ligne de la liste, et sa fiche dessous quand elle est ouverte. */
function Ligne({
  passage,
  dit,
  ambre,
  quoi,
  ouvert,
  faire,
  children,
}: {
  passage: Passage;
  dit: string;
  ambre?: boolean;
  quoi: string;
  ouvert: boolean;
  faire: () => void;
  children: ReactNode;
}) {
  return (
    <li className={ouvert ? "ouvert" : ""} data-seq={passage.seq}>
      <button type="button" aria-expanded={ouvert} onClick={faire}>
        <img src={imageDe(passage)} alt="" loading="lazy" />
        <span className="dit">
          <b className={ambre ? "en-ce-moment" : ""}>{dit}</b>
          <span className="titre">{passage.titre}</span>
          <span className="quoi">
            {quoi}, {dureeDite(duree(passage))}
          </span>
        </span>
      </button>
      {ouvert && <div className="fiche">{children}</div>}
    </li>
  );
}

/** Un écran étroit et haut se lit de haut en bas : ce qu'on regarde, puis la suite, en une liste. */
function EnListe() {
  const suite = useSuite();
  const instant = useInstant();
  const vise = useMagasin((e) => e.vise);
  /** Venu pour un autre programme, on trouve celui-ci replié. */
  const [deplie, deplier] = useState(vise === null);
  const liste = useRef<HTMLOListElement>(null);
  const premier = useRef(true);
  useEffect(() => {
    const e = vise !== null && liste.current?.querySelector(`[data-seq="${vise}"]`);
    if (e) e.scrollIntoView({ block: "nearest", behavior: premier.current ? "auto" : "smooth" });
    premier.current = false;
  }, [vise]);
  const regarde = instant?.passage;
  const resume = regarde && resumeDe(regarde);
  return (
    <section className="liste" aria-label="Les programmes à venir">
      <header>
        <h2>La suite</h2>
        <RetourALEcran />
      </header>
      <ol ref={liste}>
        {instant && regarde && (
          <Ligne
            passage={regarde}
            dit="Vous regardez"
            quoi={quoi(regarde)}
            ouvert={deplie}
            faire={() => {
              deplier(!deplie);
            }}
          >
            <p className={`quand${instant.enDirect ? " direct" : ""}`}>
              {ligneEtat(regarde, instant, instant.t)}
            </p>
            {resume && <p>{resume}</p>}
            {instant.enDirect ? <RevenirAuDebut /> : <BoutonDirect instant={instant} />}
          </Ligne>
        )}
        {suite.map(({ passage: p, enCeMoment }) => {
          const detail = resumeDe(p);
          return (
            <Ligne
              key={p.seq}
              passage={p}
              dit={enCeMoment ? "En ce moment" : heure(p.debut_ms)}
              ambre={enCeMoment}
              quoi={quoiCourt(p)}
              ouvert={vise === p.seq}
              faire={() => {
                viserOuLacher(p.seq);
              }}
            >
              {detail && <p>{detail}</p>}
              {instant && p.debut_ms > instant.t && (
                <p className="quand">Commence dans {dureeDite(p.debut_ms - instant.t)}</p>
              )}
              {instant && <GestesDuVise passage={p} instant={instant} />}
            </Ligne>
          );
        })}
      </ol>
    </section>
  );
}

export function Suite({ part }: { part: boolean }) {
  const forme = useForme();
  const chaine = useMagasin((e) => e.chaine);
  return (
    <main
      className={`suite ${forme}${part ? " part" : ""}`}
      aria-label="La suite"
      inert={part}
      key={chaine}
    >
      {/* La fenêtre elle-même ramène à l'écran. */}
      <button
        type="button"
        className="fenetre-pres"
        aria-label="Retour à l’écran"
        tabIndex={-1}
        onClick={revenirALEcran}
      />
      {forme === "debout" ? <EnListe /> : <ALaCorde couche={forme === "couche"} />}
    </main>
  );
}
