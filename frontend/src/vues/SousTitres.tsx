import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useMagasin } from "../etat/magasin";
import { aLInstant, lireVtt, type Replique } from "../lecteur/sous-titres";
import { tele } from "../tele/poste";
import "./sous-titres.css";

const AUCUNE: Replique[] = [];

/** Un quart d'heure d'essais : le serveur lit le fichier en entier avant de rendre ses sous-titres. */
const ESSAIS = 64;

/** Le texte de la piste choisie. Un échec est réessayé : l'extraction peut finir après l'ouverture. */
function useRepliques(url: string | null): Replique[] {
  const [lues, ranger] = useState<{ url: string; repliques: Replique[] } | null>(null);
  useEffect(() => {
    if (!url) return;
    let fini = false;
    let essai: ReturnType<typeof setTimeout> | undefined;
    const charger = (n: number) => {
      api.texte(url).then(
        (t) => {
          if (!fini) ranger({ url, repliques: lireVtt(t) });
        },
        () => {
          if (!fini && n < ESSAIS)
            essai = setTimeout(
              () => {
                charger(n + 1);
              },
              Math.min(2000 * n, 15_000),
            );
        },
      );
    };
    charger(1);
    return () => {
      fini = true;
      clearTimeout(essai);
    };
  }, [url]);
  return lues?.url === url ? lues.repliques : AUCUNE;
}

/** En plein écran, l'iPhone ne montre que la vidéo : on lui confie alors les répliques. */
function useSecours(repliques: Replique[]): void {
  useEffect(() => {
    const surPlein = (e: Event) => {
      const v = e.target;
      if (!(v instanceof HTMLVideoElement)) return;
      const piste =
        [...v.textTracks].find((t) => t.label === "sousoutoon") ??
        v.addTextTrack("subtitles", "sousoutoon", "fr");
      for (const c of [...(piste.cues ?? [])]) piste.removeCue(c);
      const plein = e.type === "webkitbeginfullscreen";
      piste.mode = plein ? "showing" : "disabled";
      if (!plein) return;
      for (const r of repliques) {
        const texte = r.lignes.map((l) => l.map((m) => m.texte).join("")).join("\n");
        piste.addCue(new VTTCue(r.debut, r.fin, texte));
      }
    };
    const options = { capture: true };
    document.addEventListener("webkitbeginfullscreen", surPlein, options);
    document.addEventListener("webkitendfullscreen", surPlein, options);
    return () => {
      document.removeEventListener("webkitbeginfullscreen", surPlein, options);
      document.removeEventListener("webkitendfullscreen", surPlein, options);
    };
  }, [repliques]);
}

export function SousTitres() {
  const url = useMagasin(
    ({ lecture: l }) => l?.seance?.sous_titres.find((s) => s.index === l.sousTitre)?.url ?? null,
  );
  const ailleurs = useMagasin((e) => e.vue === "facade" || e.route !== null);
  const lisible = useMagasin((e) => {
    const q = e.lecture?.etat.quoi;
    return q === "lecture" || q === "cale";
  });
  const repliques = useRepliques(url);
  const [ici, dire] = useState<Replique[]>(AUCUNE);
  useSecours(repliques);

  useEffect(() => {
    if (!url) return;
    const t = setInterval(() => {
      const la = aLInstant(repliques, tele.lecteur.position_ms() / 1000);
      dire((avant) =>
        avant.length === la.length && avant.every((r, i) => r === la[i]) ? avant : la,
      );
    }, 80);
    return () => {
      clearInterval(t);
    };
  }, [url, repliques]);

  if (!url || !lisible || ailleurs) return null;
  const ecrire = (haut: boolean) =>
    ici
      .filter((r) => r.haut === haut)
      .map((r) => (
        <p key={`${r.debut}/${r.fin}/${r.lignes[0]?.[0]?.texte ?? ""}`}>
          {r.lignes.map((l, i) => (
            <span key={i}>
              {l.map((m, k) => (m.italique ? <i key={k}>{m.texte}</i> : m.texte))}
            </span>
          ))}
        </p>
      ));
  return (
    <div className="mots">
      <div className="sous-titres en-haut">{ecrire(true)}</div>
      <div className="sous-titres en-bas">{ecrire(false)}</div>
    </div>
  );
}
