import { useEffect, useRef } from "react";
import { Definitions } from "./decor/Definitions";
import { usePresence } from "./etat/crochets";
import { useForme } from "./etat/forme";
import { useMagasin } from "./etat/magasin";
import { brancherClavier } from "./tele/clavier";
import { nomNumerote } from "./temps/mots";
import { allumer } from "./tele/poste";
import { Ecran } from "./vues/Ecran";
import { Facade } from "./vues/Facade";
import { Annonces, Interdit } from "./vues/Incidents";
import { Panneaux } from "./vues/Panneaux";
import { Regarder } from "./vues/Regarder";
import { SousTitres } from "./vues/SousTitres";
import { Suite } from "./vues/Suite";

/** Le titre de l'onglet dit la chaîne et le programme. */
function useTitre(): void {
  const titre = useMagasin(({ vue, chaine, chaines, lecture }) => {
    if (vue === "facade" || !chaines) return "sousoutoon+";
    const p = lecture?.passage?.titre;
    return `${p ? `${p}, ` : ""}${nomNumerote(chaines[chaine].nom, chaine)} · sousoutoon+`;
  });
  useEffect(() => {
    document.title = titre;
  }, [titre]);
}

export function App() {
  const toile = useRef<HTMLCanvasElement>(null);
  const rue = useRef<HTMLElement>(null);
  const interdit = useMagasin((e) => e.interdit);
  const vue = useMagasin((e) => e.vue);
  // Au téléphone debout, elles sont sous le film : rien à leur céder dans l'image.
  const forme = useForme();
  const commandes = useMagasin((e) => e.vue === "regarder" && e.commandes) && forme !== "debout";
  const regarder = usePresence(vue === "regarder", 220);
  // Le volet et la corde partent avec le mur : ils restent le temps du voyage.
  const suite = usePresence(vue === "suite", 800);
  useTitre();

  useEffect(
    () => (toile.current && rue.current ? allumer(toile.current, rue.current) : undefined),
    [],
  );
  useEffect(() => brancherClavier(), []);

  if (interdit) return <Interdit />;
  return (
    <div className={`site${commandes ? " avec-commandes" : ""}`}>
      <Definitions />
      <canvas className="immeuble" ref={toile} aria-hidden="true" />
      <Facade defileur={rue} />
      <Ecran />
      {regarder && <Regarder part={regarder === "part"} />}
      {suite && <Suite part={suite === "part"} />}
      <SousTitres />
      <Annonces />
      <Panneaux />
    </div>
  );
}
