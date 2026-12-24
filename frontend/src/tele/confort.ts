/** Ce que l'appareil offre autour de la vidéo : veille, touches multimédia, plein écran, réveil. */
import { type ChaineId } from "../api/types";
import { ecrire, lire, useMagasin } from "../etat/magasin";
import { type Tele } from "./tele";

/** L'écran ne s'éteint pas pendant un film. */
function garderAllume(): () => void {
  let verrou: WakeLockSentinel | null = null;
  const suivre = async () => {
    const l = lire().lecture;
    const joue = l !== null && !l.enPause && !document.hidden;
    if (joue && !verrou && "wakeLock" in navigator) {
      try {
        verrou = await navigator.wakeLock.request("screen");
        verrou.addEventListener("release", () => {
          verrou = null;
        });
      } catch {
        // Batterie faible ou page cachée : l'appareil décide.
      }
    } else if (!joue && verrou) void verrou.release();
  };
  const arret = useMagasin.subscribe((e, avant) => {
    if (e.lecture?.enPause !== avant.lecture?.enPause || !e.lecture !== !avant.lecture)
      void suivre();
  });
  const surPage = () => void suivre();
  document.addEventListener("visibilitychange", surPage);
  return () => {
    arret();
    document.removeEventListener("visibilitychange", surPage);
    void verrou?.release();
  };
}

/** Écran verrouillé, casque, clavier : titre, image, pause et chaînes voisines. */
function direAuSysteme(tele: Tele): () => void {
  if (!("mediaSession" in navigator)) return () => undefined;
  const { mediaSession } = navigator;
  const gestes: [MediaSessionAction, () => void][] = [
    [
      "play",
      () => {
        if (lire().lecture?.enPause) tele.basculerPause();
      },
    ],
    [
      "pause",
      () => {
        if (!lire().lecture?.enPause) tele.basculerPause();
      },
    ],
    [
      "previoustrack",
      () => {
        tele.voisine(-1);
      },
    ],
    [
      "nexttrack",
      () => {
        tele.voisine(1);
      },
    ],
  ];
  for (const [nom, faire] of gestes) mediaSession.setActionHandler(nom, faire);
  let dit = "";
  const arret = useMagasin.subscribe(({ lecture: l, chaines }) => {
    mediaSession.playbackState = !l ? "none" : l.enPause ? "paused" : "playing";
    const p = l?.passage;
    const cle = p ? `${p.chaine}/${p.seq}` : "";
    if (cle === dit) return;
    dit = cle;
    const nom = (id: ChaineId) => chaines?.[id].nom ?? "sousoutoon+";
    const image = p?.images.fond ?? p?.images.affiche;
    mediaSession.metadata = p
      ? new MediaMetadata({
          title: p.titre,
          artist: nom(p.chaine),
          album: "sousoutoon+",
          artwork: image ? [{ src: image }] : [],
        })
      : null;
  });
  return () => {
    arret();
    for (const [nom] of gestes) mediaSession.setActionHandler(nom, null);
    mediaSession.metadata = null;
  };
}

type VideoIos = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

/** Le plein écran de la page ; sur iPhone, seule la vidéo sait le faire. */
export function basculerPleinEcran(tele: Tele): void {
  if (document.fullscreenElement) void document.exitFullscreen();
  else if (document.fullscreenEnabled)
    document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
  else (tele.lecteur.active?.video as VideoIos | undefined)?.webkitEnterFullscreen?.();
}

/** Y a-t-il un plein écran, d'une façon ou d'une autre ? */
export const saitPleinEcran = (): boolean =>
  document.fullscreenEnabled || "webkitEnterFullscreen" in HTMLVideoElement.prototype;

/** Retour de veille, d'arrière-plan ou de réseau ; adieu quand la page se ferme. */
function suivreLaPage(tele: Tele, relancerFil: () => void): () => void {
  let cachee = 0;
  const surVisible = () => {
    if (document.hidden) {
      cachee = Date.now();
      tele.assoupir();
      return;
    }
    if (Date.now() - cachee > 15_000) relancerFil();
    tele.reveiller();
  };
  const surReseau = () => {
    relancerFil();
    tele.reveiller();
  };
  const surAdieu = () => {
    tele.eteindre();
  };
  // Une page ressortie du cache du navigateur a perdu ses séances : on repart à neuf.
  const surRetour = (e: PageTransitionEvent) => {
    if (e.persisted) location.reload();
  };
  const surPlein = () => {
    ecrire({ pleinEcran: document.fullscreenElement !== null });
  };
  const surGeste = () => {
    tele.lecteur.reveiller();
  };
  document.addEventListener("visibilitychange", surVisible);
  document.addEventListener("fullscreenchange", surPlein);
  addEventListener("online", surReseau);
  addEventListener("pagehide", surAdieu);
  addEventListener("pageshow", surRetour);
  addEventListener("pointerup", surGeste, { once: true, capture: true });
  addEventListener("keydown", surGeste, { once: true, capture: true });
  return () => {
    document.removeEventListener("visibilitychange", surVisible);
    document.removeEventListener("fullscreenchange", surPlein);
    removeEventListener("online", surReseau);
    removeEventListener("pagehide", surAdieu);
    removeEventListener("pageshow", surRetour);
  };
}

export function brancherConfort(tele: Tele, relancerFil: () => void): () => void {
  const fins = [garderAllume(), direAuSysteme(tele), suivreLaPage(tele, relancerFil)];
  return () => {
    for (const f of fins) f();
  };
}
