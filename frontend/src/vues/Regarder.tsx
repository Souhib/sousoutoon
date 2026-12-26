import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { categorieDe, numeroDe, paireDe } from "../api/chaines";
import { CATEGORIES, type CategorieId, type ChaineId } from "../api/types";
import { Corde } from "../corde/Corde";
import { Icone, type NomIcone } from "../decor/icones";
import {
  type Instant,
  useCadre,
  useCourant,
  useHeure,
  useInstant,
  usePassages,
} from "../etat/crochets";
import { useForme } from "../etat/forme";
import { ecrire, useMagasin } from "../etat/magasin";
import { Linge } from "../linge/Linge";
import { Tissu } from "../linge/Tissu";
import { forme as formeDrap, PROPORTIONS } from "../linge/etendre";
import { aVenir, corde } from "../temps/grille";
import { depuis, heure, ligneEtat, nomNumerote, quoi, quoiCourt, titreCourt } from "../temps/mots";
import { basculerPleinEcran, saitPleinEcran } from "../tele/confort";
import { tele } from "../tele/poste";
import { sourisBouge } from "../tele/souris";
import { ChoixFin, Incident } from "./Incidents";
import "./regarder.css";

/* ---------------------------------------------------------------- les stores, en haut */

/** Une chaîne sous le store de sa catégorie : ce qui y passe, et où ça en est. */
function Antenne({ id }: { id: ChaineId }) {
  const t = useHeure(5000);
  const nom = useMagasin((e) => nomNumerote(e.chaines?.[id].nom ?? "", id));
  const ici = useMagasin((e) => e.chaine === id);
  const p = useCourant(id, t);
  const avancee = p ? (t - p.debut_ms) / (p.fin_ms - p.debut_ms) : 0;
  return (
    <button
      type="button"
      className="antenne"
      data-chaine={id}
      aria-current={ici}
      aria-label={p ? `${nom} : ${p.titre}, jusqu’à ${heure(p.fin_ms)}` : nom}
      onClick={() => {
        tele.zapper(id);
      }}
      onPointerEnter={() => {
        tele.survoler(id);
      }}
      onPointerLeave={() => {
        tele.survoler(null);
      }}
      onFocus={() => {
        tele.survoler(id);
      }}
      onBlur={() => {
        tele.survoler(null);
      }}
    >
      <span className="numero titre-peint">{numeroDe(id)}</span>
      {!p && <span className="dit">{nom}</span>}
      {p && (
        <>
          <span className="dit">
            <span className="titre">{titreCourt(p.titre, 32)}</span>
            <span className="jusque">fin {heure(p.fin_ms)}</span>
          </span>
          <span className="fil">
            <i style={{ transform: `scaleX(${avancee})` }} />
            <b style={{ left: `${avancee * 100}%` }} />
          </span>
        </>
      )}
    </button>
  );
}

/** Un store par catégorie, ses deux chaînes dessous. Le nôtre descend plus bas et dit laquelle on regarde. */
function Store({ categorie }: { categorie: CategorieId }) {
  const nom = useMagasin((e) => e.chaines?.[categorie].nom ?? "");
  const ici = useMagasin((e) => (categorieDe(e.chaine) === categorie ? e.chaine : null));
  return (
    <section className={`store${ici ? " ici" : ""}`} data-categorie={categorie} aria-label={nom}>
      <h2 className="nom">
        {nom}
        {ici && (
          <span>
            {"\u00a0"}
            {numeroDe(ici)}
          </span>
        )}
      </h2>
      {paireDe(categorie).map((id) => (
        <Antenne key={id} id={id} />
      ))}
    </section>
  );
}

function Stores() {
  return (
    <nav className="stores" aria-label="Chaînes">
      {CATEGORIES.map((c) => (
        <Store key={c} categorie={c} />
      ))}
    </nav>
  );
}

/* ---------------------------------------------------------------- les commandes, en bas */

interface Geste {
  icone: NomIcone;
  nom: string;
  faire: () => void;
  /** Sans texte à l'écran ; le nom reste pour les lecteurs d'écran et la bulle. */
  muet?: boolean;
  classe?: string;
}

function Bouton({ icone, nom, faire, muet, classe, ...reste }: Geste & { "data-defaut"?: true }) {
  return (
    <button
      type="button"
      className={`geste ${classe ?? ""}${muet ? " seul" : ""}`}
      aria-label={muet ? nom : undefined}
      title={muet ? nom : undefined}
      onClick={faire}
      {...reste}
    >
      <Icone nom={icone} />
      {!muet && <span>{nom}</span>}
    </button>
  );
}

/** Le seul bouton ambre : il mène au direct, et dit où si le direct a changé de programme. */
export function BoutonDirect({ instant, apres }: { instant: Instant; apres?: () => void }) {
  const courant = useCourant(instant.passage.chaine, instant.t);
  const ailleurs = courant && courant.seq !== instant.passage.seq;
  return (
    <button
      type="button"
      className="geste direct"
      onClick={() => {
        tele.auDirect();
        apres?.();
      }}
    >
      <Icone nom="ampoule" />
      {ailleurs ? (
        <span className="deux-lignes">
          <span>Revenir au direct{"\u00a0"}:</span>
          <small>
            <span>{titreCourt(courant.titre, 24)}</span>
            <i className="depuis">
              ,{"\u00a0"}
              {depuis(courant, instant.t)}
            </i>
          </small>
        </span>
      ) : (
        <span>Revenir au direct</span>
      )}
    </button>
  );
}

/**
 * Quand la rangée déborde, des boutons se réduisent à leur dessin : d'abord les deux derniers, puis tous
 * sauf celui du direct, qui seul peut s'allonger d'un titre.
 */
function useSerrage(cle: string) {
  const rang = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const e = rang.current;
    if (!e) return;
    const serrer = () => {
      for (const cran of ["0", "1", "2"]) {
        e.dataset.serre = cran;
        if (e.scrollWidth <= e.clientWidth) return;
      }
    };
    serrer();
    addEventListener("resize", serrer);
    return () => {
      removeEventListener("resize", serrer);
    };
  }, [cle]);
  return rang;
}

function Rang({
  instant,
  compact,
}: {
  instant: Instant | null;
  compact: "debout" | "couche" | null;
}) {
  const enPause = useMagasin((e) => e.lecture?.enPause ?? false);
  const muet = useMagasin((e) => e.muet || e.sonRefuse);
  const plein = useMagasin((e) => e.pleinEcran);
  const differe = instant !== null && !instant.enDirect;
  const serre = compact !== null;
  const direct = useCourant(
    useMagasin((e) => e.chaine),
    instant?.t ?? 0,
  );
  const rang = useSerrage(`${differe}/${direct?.seq}`);
  return (
    <div className="rang" ref={rang}>
      <Bouton
        icone={enPause ? "lire" : "pause"}
        nom={enPause ? "Reprendre" : "Pause"}
        muet={serre}
        data-defaut
        faire={() => {
          tele.basculerPause();
        }}
      />
      {differe && serre ? null : (
        <Bouton
          icone="debut"
          nom="Revenir au début"
          classe={differe ? "" : "fort"}
          faire={() => {
            tele.auDebut();
          }}
        />
      )}
      {differe && <BoutonDirect instant={instant} />}
      {differe && serre && (
        <Bouton
          icone="debut"
          nom="Revenir au début"
          muet
          faire={() => {
            tele.auDebut();
          }}
        />
      )}
      <i className="ressort" />
      <Bouton
        icone="langue"
        nom="Langue et sous-titres"
        muet={serre}
        classe="discret"
        faire={() => {
          ecrire({ panneau: "langue" });
        }}
      />
      {compact !== "debout" && (
        <Bouton
          icone={muet ? "muet" : "son"}
          nom={muet ? "Rétablir le son" : "Couper le son"}
          muet
          faire={() => {
            tele.basculerSon();
          }}
        />
      )}
      {(compact !== "debout" || innerWidth > 600) && saitPleinEcran() && (
        <Bouton
          icone={plein ? "petit" : "plein"}
          nom={plein ? "Quitter le plein écran" : "Plein écran"}
          muet
          faire={() => {
            basculerPleinEcran(tele);
          }}
        />
      )}
      {compact === "couche" && (
        <Bouton
          icone="suite"
          nom="La suite"
          faire={() => {
            tele.voirSuite();
          }}
        />
      )}
      <Bouton
        icone="immeuble"
        nom="L’immeuble"
        muet={serre}
        classe="discret"
        faire={() => {
          tele.versFacade();
        }}
      />
    </div>
  );
}

/** Le programme suivant, pendu juste après la poulie : la suite commence là. */
function Prochain({ instant }: { instant: Instant }) {
  const passages = usePassages(instant.passage.chaine);
  const suivant =
    passages.find((p) => p.debut_ms === instant.passage.fin_ms) ??
    aVenir(passages, instant.t, 1)[0];
  if (!suivant) return null;
  const f = formeDrap(suivant);
  const commence = suivant.debut_ms <= instant.t;
  return (
    <button
      type="button"
      className="prochain"
      aria-label={`La suite : ${suivant.titre}, ${commence ? "déjà commencé" : `à ${heure(suivant.debut_ms)}`}`}
      onClick={() => {
        tele.voirSuite();
      }}
    >
      <span className="prochain-dit">
        <span>{commence ? "Ensuite, déjà commencé" : `Ensuite à ${heure(suivant.debut_ms)}`}</span>
        <b>{suivant.titre}</b>
      </span>
      <svg
        className="prochain-brin"
        preserveAspectRatio="none"
        viewBox="0 0 100 20"
        aria-hidden="true"
      >
        <path d="M0 4Q46 16 100 8" />
      </svg>
      <span className="prochain-drap" style={{ aspectRatio: PROPORTIONS[f] }}>
        <Tissu passage={suivant} forme={f} />
      </span>
      <span className="prochain-lien">
        <Icone nom="suite" />
        Voir la suite
      </span>
    </button>
  );
}

function Tete({ instant, arrete }: { instant: Instant | null; arrete: boolean }) {
  const nom = useMagasin((e) => nomNumerote(e.chaines?.[e.chaine].nom ?? "", e.chaine));
  if (!instant) return <h1>{nom}</h1>;
  const { passage: p } = instant;
  return (
    <div className="tete">
      <h1
        className={p.titre.length > 30 ? "long" : ""}
        style={{ "--n": p.titre.length } as CSSProperties}
      >
        {p.titre}
      </h1>
      <p className="quoi">{innerWidth > 600 ? quoi(p) : quoiCourt(p)}</p>
      {!arrete && (
        <p className={`etat${instant.enDirect ? " direct" : ""}`}>
          {ligneEtat(p, instant, instant.t)}
        </p>
      )}
    </div>
  );
}

/** Au-dessus de cette hauteur libre sous le film, les commandes y descendent en entier. */
const marge = 14;

/** Mesure où tient le bloc du bas : dans le film ou dessous, jamais à cheval sur son bord. */
function useAssise(actif: boolean) {
  const bas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = bas.current;
    if (!e || !actif) return;
    const racine = document.documentElement.style;
    const mesurer = () => {
      const film = Math.min(innerHeight, (innerWidth * 9) / 16);
      const bande = (innerHeight - film) / 2;
      const h = e.offsetHeight;
      const dessous = bande >= h + 2 * marge;
      const pied = dessous ? (bande - h) / 2 : bande + Math.max(marge, innerHeight * 0.018);
      e.style.bottom = `${pied}px`;
      e.parentElement?.classList.toggle("dessous", dessous);
      racine.setProperty("--bande", `${bande}px`);
      // Les répliques montent juste au-dessus du titre, et mesurent depuis le haut du film.
      const haut = innerHeight - pied - h - bande;
      racine.setProperty("--haut-commandes", `${Math.min(haut, film * 0.94)}px`);
    };
    const o = new ResizeObserver(mesurer);
    o.observe(e);
    addEventListener("resize", mesurer);
    return () => {
      o.disconnect();
      removeEventListener("resize", mesurer);
    };
  }, [actif]);
  return bas;
}

function Bas({ arrete = false }: { arrete?: boolean }) {
  const forme = useForme();
  const instant = useInstant();
  const bas = useAssise(forme !== "debout");
  const compact = forme === "large" ? null : forme;
  return (
    <div className="bas" ref={bas}>
      <Tete instant={instant} arrete={arrete} />
      <div className="ligne">
        {instant && !arrete && <Corde passage={instant.passage} />}
        {forme === "large" && instant && <Prochain instant={instant} />}
      </div>
      {arrete ? <Incident /> : <Rang instant={instant} compact={compact} />}
    </div>
  );
}

/* ---------------------------------------------------------------- téléphone debout */

/** La place des pinces au-dessus de la corde. */
export const HAUT_BRIN = 34;
const COTES_BRIN = {
  h: 190,
  dit: 76,
  ecart: 22,
  marge: 40,
  haut: HAUT_BRIN,
  creux: 5,
  lourd: 0.018,
  lMin: 112,
} as const;

/** Sous le film : les commandes sur le volet, et la suite qui pend déjà dessous. */
function Debout({ arrete }: { arrete: boolean }) {
  const volet = useCadre("volet");
  const brin = useCadre("corde");
  const chaine = useMagasin((e) => e.chaine);
  const passages = usePassages(chaine);
  const regarde = useMagasin((e) => e.lecture?.passage ?? null);
  const t = useHeure(5000);
  const suite = useMemo(() => corde(passages, regarde, t), [passages, regarde, t]);
  return (
    <>
      <div className="volet-debout" ref={volet}>
        <Bas arrete={arrete} />
      </div>
      <section className="brin-debout" ref={brin} aria-label="La suite">
        <div className="brin-cadre">
          <Linge
            suite={suite}
            cotes={COTES_BRIN}
            vise={null}
            surViser={(seq) => {
              tele.voirSuite();
              ecrire({ vise: seq });
            }}
          />
        </div>
      </section>
    </>
  );
}

/* ---------------------------------------------------------------- la vue */

/** La surface du film : un doigt qui glisse change de chaîne, un appui montre les commandes. */
function Film() {
  const depart = useRef<{ x: number; y: number } | null>(null);
  const commandes = useMagasin((e) => e.commandes);
  const lever = (e: PointerEvent) => {
    const d = depart.current;
    depart.current = null;
    if (!d) return;
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) tele.voisine(dx < 0 ? 1 : -1);
    else if (Math.abs(dx) + Math.abs(dy) > 12) return;
    else if (e.pointerType === "mouse") tele.basculerPause();
    else if (commandes) tele.taireCommandes();
    else tele.montrerCommandes();
  };
  return (
    <div
      className={`film${commandes ? " la" : ""}`}
      onPointerDown={(e) => {
        if (e.isPrimary && e.button === 0) depart.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={lever}
      onPointerCancel={() => {
        depart.current = null;
      }}
      onDoubleClick={() => {
        basculerPleinEcran(tele);
      }}
    />
  );
}

export function Regarder({ part }: { part: boolean }) {
  const forme = useForme();
  const etat = useMagasin((e) => e.lecture?.etat.quoi);
  /** Rien ne joue : l'écriteau dit pourquoi et propose la suite, à la place des commandes. */
  const arrete = etat === "panne" || etat === "complet";
  const route = useMagasin((e) => e.route);
  // En entrant, les commandes attendent que la caméra soit posée.
  const la = useMagasin((e) => e.commandes) || (route !== "vue" && (forme === "debout" || arrete));
  const commandes = la && etat !== "fin";
  return (
    <main
      className={`regarder ${forme}${commandes ? " la" : ""}${route ? " en-route" : ""}${part ? " part" : ""}`}
      aria-label="L’écran"
      onPointerMove={() => {
        if (sourisBouge()) tele.montrerCommandes();
      }}
    >
      <Film />
      <div className="commandes" inert={!commandes || part}>
        {forme !== "couche" && <Stores />}
        {forme === "debout" ? (
          <Debout arrete={arrete} />
        ) : (
          !arrete && (
            <div className="pied">
              <div className="ombre" />
              <Bas />
            </div>
          )
        )}
      </div>
      {arrete && forme !== "debout" && <Incident />}
      {etat === "fin" && <ChoixFin />}
    </main>
  );
}
