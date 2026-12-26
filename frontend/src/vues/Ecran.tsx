import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type ChaineId } from "../api/types";
import { useCourant, useHeure } from "../etat/crochets";
import { useMagasin } from "../etat/magasin";
import { type Cadre, type Lieux } from "../immeuble/contrat";
import { mireDe } from "../linge/Tissu";
import { fixeDe } from "../temps/grille";
import { surLieux, tele, videos } from "../tele/poste";
import "./ecran.css";

/** Les vidéos gardent cette taille ; un zoom les pose, sans jamais refaire la mise en page. */
const BASE = 1600;

const poser = (e: HTMLElement, c: Cadre) => {
  e.style.transform = `translate(${c.x}px,${c.y}px) scale(${c.l / BASE})`;
};

/** Le temps que la fenêtre quittée se referme, ou que la nouvelle vidéo ait paru. */
const SOUVENIR_MS = 450;
/** Assez fin pour un instant, assez petit pour ne rien coûter. */
const LARGEUR_SOUVENIR = 1280;
/** Au bout de ce temps sans image, la fenêtre montre la mire de la chaîne. */
const PATIENCE_MS = 1500;

function Attente({ chaine }: { chaine: ChaineId }) {
  const [la, montrer] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      montrer(true);
    }, PATIENCE_MS);
    return () => {
      clearTimeout(t);
    };
  }, []);
  if (!la) return null;
  return (
    <div className="mire">
      <img src={mireDe(chaine)} alt="" />
      <p className="titre-peint">L’image arrive</p>
    </div>
  );
}

/** Ce que la chaîne montrait il y a un instant, sous la vidéo : jamais de noir en attendant. */
function Fixe({ id, la }: { id: ChaineId; la: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const t = useHeure(5000);
  const fixe = useMagasin((e) => e.chaines && fixeDe(e.chaines[id], t)?.url);
  const fond = useCourant(id, t)?.images.fond;
  const image = fixe ?? fond;
  useLayoutEffect(
    () =>
      surLieux(({ images }) => {
        if (ref.current) poser(ref.current, images[id]);
      }),
    [id],
  );
  return (
    <div className={`ecran-fixe${la ? " la" : ""}`} ref={ref} aria-hidden="true">
      {/* L'image fixe a le cadrage du film ; une image de programme, elle, remplit la fenêtre. */}
      {image && <img src={image} className={fixe ? "" : "fond"} alt="" />}
    </div>
  );
}

const recopier = (video: HTMLVideoElement, toile: HTMLCanvasElement): void => {
  const k = Math.min(1, LARGEUR_SOUVENIR / video.videoWidth);
  toile.width = video.videoWidth * k;
  toile.height = video.videoHeight * k;
  toile.getContext("2d")?.drawImage(video, 0, 0, toile.width, toile.height);
};

/**
 * Pose la vidéo à sa fenêtre, à chaque image du voyage. Dit si la chaîne choisie a la sienne.
 *
 * Une seule vidéo est affichée à la fois : sitôt que deux se croisent, même arrêtées, Chromium passe toute la
 * page à trente images par seconde et l'y laisse. De celle qu'on quitte, il reste donc une copie de sa
 * dernière image.
 */
function useProjection(racine: RefObject<HTMLDivElement | null>): boolean {
  const [vivante, vivre] = useState(false);
  useEffect(() => {
    const r = racine.current;
    const toile = r?.querySelector("canvas");
    if (!r || !toile) return;
    r.prepend(...videos);
    let lieux: Lieux | null = null;
    let film = "";
    let montree: { video: HTMLVideoElement; chaine: ChaineId } | null = null;
    let souvenir: ChaineId | null = null;
    let oubli: ReturnType<typeof setTimeout> | undefined;

    const retenir = (video: HTMLVideoElement, chaine: ChaineId) => {
      if (video.readyState < 2) return;
      recopier(video, toile);
      souvenir = chaine;
      toile.hidden = false;
      clearTimeout(oubli);
      oubli = setTimeout(() => {
        souvenir = null;
        toile.hidden = true;
        toile.width = toile.height = 0;
      }, SOUVENIR_MS);
    };

    const placer = () => {
      if (!lieux) return;
      const { images, ecran, avancee } = lieux;
      const { vue, chaine } = useMagasin.getState();
      // D'une chaîne à l'autre, la caméra peut reculer jusqu'à la façade : la fenêtre d'arrivée s'ouvre déjà.
      r.hidden = avancee === 0 && vue === "facade";
      const scene = tele.lecteur.scene();
      const active = scene.find((p) => p.role === "active" && p.chaine === chaine);
      if (montree && montree.video !== active?.video) retenir(montree.video, montree.chaine);
      montree = active ? { video: active.video, chaine } : null;
      for (const { video } of scene) video.hidden = video !== montree?.video;
      if (montree) poser(montree.video, images[chaine]);
      if (souvenir) poser(toile, images[souvenir]);
      vivre(montree !== null);
      // Ce qui se cale sur le film, en CSS : les sous-titres, les écriteaux, la liste.
      const cle = `${ecran.x},${ecran.y},${ecran.l},${ecran.h}`;
      if (vue === "facade" || cle === film) return;
      film = cle;
      const { style } = document.documentElement;
      for (const [nom, v] of Object.entries(ecran) as [string, number][])
        style.setProperty(`--film-${nom}`, `${v.toFixed(1)}px`);
    };

    tele.surRoles = placer;
    const arrets = [
      surLieux((l) => {
        lieux = l;
        placer();
      }),
      useMagasin.subscribe((e, avant) => {
        if (e.chaine !== avant.chaine || e.vue !== avant.vue) placer();
      }),
    ];
    return () => {
      for (const a of arrets) a();
      clearTimeout(oubli);
      tele.surRoles = () => undefined;
    };
  }, [racine]);
  return vivante;
}

/** Ce qui se voit à travers la fenêtre, derrière la toile de l'immeuble. */
export function Ecran() {
  const racine = useRef<HTMLDivElement>(null);
  const vivante = useProjection(racine);
  const vue = useMagasin((e) => e.vue);
  const chaine = useMagasin((e) => e.chaine);
  const etat = useMagasin((e) => e.lecture?.etat.quoi);
  const depuis = useMagasin((e) => {
    const l = e.lecture?.etat;
    return l?.quoi === "ouverture" || l?.quoi === "cale" ? l.depuis : 0;
  });
  /** La chaîne choisie, et celle qu'on vient de quitter : sa fenêtre met un instant à se refermer. */
  const [fenetres, ouvrir] = useState([chaine]);
  if (fenetres[0] !== chaine) ouvrir([chaine, ...fenetres.slice(0, 1)]);

  const attend = depuis > 0 && vue !== "facade";
  return (
    <div className="ecran" ref={racine} hidden>
      {fenetres.map((id) => (
        <Fixe key={id} id={id} la={id !== chaine || !vivante} />
      ))}
      <canvas hidden aria-hidden="true" />
      <div className={`ecran-devant${vivante ? " vivante" : ""}`} hidden={vue === "facade"}>
        {attend && <Attente key={`${chaine}/${depuis}`} chaine={chaine} />}
        {etat === "panne" && (
          <div className="mire pleine">
            <img src={mireDe(chaine)} alt="" />
          </div>
        )}
      </div>
    </div>
  );
}
