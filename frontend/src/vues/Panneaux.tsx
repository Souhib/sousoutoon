import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { type Qualite, type Reglages } from "../api/types";
import { Icone } from "../decor/icones";
import { ecrire, useMagasin } from "../etat/magasin";
import { nomPiste } from "../temps/mots";
import { tele } from "../tele/poste";
import "./panneaux.css";

const fermer = () => {
  ecrire({ panneau: null });
};

function Panneau({ titre, children }: { titre: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // La boîte doit se fermer encore en place : c'est là que le navigateur rend le focus au bouton qui l'a ouverte.
  useLayoutEffect(() => {
    const d = ref.current;
    d?.showModal();
    d?.querySelector<HTMLElement>("input:checked")?.focus();
    return () => d?.close();
  }, []);
  return (
    // Un appui à côté du panneau le ferme, comme Échap ; le clavier a son bouton.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events
    <dialog
      ref={ref}
      className="panneau"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        fermer();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) fermer();
      }}
    >
      <div className="panneau-dedans">
        <header>
          <h2 id={id}>{titre}</h2>
          <button type="button" className="geste seul" aria-label="Fermer" onClick={fermer}>
            <Icone nom="fermer" />
          </button>
        </header>
        <div className="panneau-corps">{children}</div>
      </div>
    </dialog>
  );
}

interface Option<T> {
  valeur: T;
  nom: string;
  detail?: string;
  ferme?: boolean;
}

function Groupe<T extends string | number | boolean | null>({
  titre,
  options,
  choix,
  surChoix,
}: {
  titre: string;
  options: readonly Option<T>[];
  choix: T;
  surChoix: (v: T) => void;
}) {
  const nom = useId();
  return (
    <fieldset>
      <legend>{titre}</legend>
      {options.map((o) => (
        <label key={String(o.valeur)} className={o.ferme ? "ferme" : ""}>
          <input
            type="radio"
            name={nom}
            checked={o.valeur === choix}
            disabled={o.ferme}
            onChange={() => {
              surChoix(o.valeur);
            }}
          />
          <Icone nom="coche" />
          <span>
            {o.nom}
            {o.detail && <small>{o.detail}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

const QUALITES: readonly Option<Qualite>[] = [
  { valeur: "auto", nom: "La meilleure pour cet écran" },
  { valeur: "1080", nom: "Très nette" },
  { valeur: "720", nom: "Nette", detail: "pour une connexion moyenne" },
  { valeur: "480", nom: "Légère", detail: "pour une connexion lente" },
];

function PanneauLangue() {
  const seance = useMagasin((e) => e.lecture?.seance ?? null);
  const sousTitre = useMagasin((e) => e.lecture?.sousTitre ?? null);
  const qualite = useMagasin((e) => e.qualite);
  const pistes = seance?.sous_titres ?? [];
  return (
    <Panneau titre="Langue et sous-titres">
      {seance ? (
        <>
          {seance.audios.length > 0 && (
            <Groupe
              titre="Langue"
              choix={seance.audio ?? seance.audios[0]?.index ?? 0}
              surChoix={(i) => {
                tele.choisirAudio(i);
              }}
              options={seance.audios.map((a) => ({ valeur: a.index, nom: nomPiste(a) }))}
            />
          )}
          <Groupe
            titre="Sous-titres"
            choix={sousTitre ?? seance.incruste}
            surChoix={(i) => {
              tele.choisirSousTitre(i);
            }}
            options={[
              { valeur: null, nom: "Aucun" },
              ...pistes.map((s) => ({
                valeur: s.index,
                nom: nomPiste(s),
                ...(s.force && !/étrang/i.test(s.nom)
                  ? { detail: "seulement les passages en langue étrangère" }
                  : {}),
                ...(s.genre === "texte" && !s.url
                  ? { ferme: true, detail: "ne se lit pas ici" }
                  : {}),
              })),
            ]}
          />
        </>
      ) : (
        <p>Le programme n’a pas encore commencé à jouer.</p>
      )}
      <Groupe
        titre="Qualité de l’image"
        choix={qualite}
        surChoix={(q) => {
          tele.choisirQualite(q);
        }}
        options={QUALITES}
      />
    </Panneau>
  );
}

const LANGUES: readonly Option<Reglages["langue"]>[] = [
  { valeur: "vf", nom: "En français" },
  { valeur: "vo", nom: "En version originale" },
];
const SOUS_TITRES: readonly Option<Reglages["sous_titres"]>[] = [
  { valeur: "auto", nom: "Quand on ne parle pas français" },
  { valeur: "toujours", nom: "Toujours" },
  { valeur: "jamais", nom: "Jamais" },
];
const VOYAGES: readonly Option<boolean>[] = [
  { valeur: true, nom: "En longeant la façade" },
  { valeur: false, nom: "Sans voyage", detail: "un fondu bref" },
];

function PanneauReglages() {
  const moi = useMagasin((e) => e.moi);
  const { langue, sous_titres, voyage } = useMagasin((e) => e.reglages);
  const regler = (r: Partial<Reglages>) => void tele.regler(r);
  return (
    <Panneau titre="Réglages">
      {moi && <p className="pour">Gardés pour {moi.prenom}, sur tous ses écrans.</p>}
      <Groupe
        titre="Langue"
        choix={langue}
        surChoix={(v) => {
          regler({ langue: v });
        }}
        options={LANGUES}
      />
      <Groupe
        titre="Sous-titres"
        choix={sous_titres}
        surChoix={(v) => {
          regler({ sous_titres: v });
        }}
        options={SOUS_TITRES}
      />
      <Groupe
        titre="Changer de chaîne"
        choix={voyage}
        surChoix={(v) => {
          regler({ voyage: v });
        }}
        options={VOYAGES}
      />
    </Panneau>
  );
}

export function Panneaux() {
  const panneau = useMagasin((e) => e.panneau);
  if (panneau === "langue") return <PanneauLangue />;
  return panneau === "reglages" ? <PanneauReglages /> : null;
}
