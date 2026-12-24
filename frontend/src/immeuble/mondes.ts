/**
 * La géométrie des décors, en unités de scène. Tout vient de `mondes.json`, écrit par `outils/cartes.py` à
 * partir de la scène 3D : une fenêtre déplacée dans l'atelier l'est aussi ici.
 */
import { CHAINES, type ChaineId } from "../api/types";
import { type Cadre } from "./contrat";
import donnees from "./mondes.json";

interface Canal {
  nom: string;
  /** Lumière la plus forte de la carte ; ses gris vont de 0 à 1 et sont la racine de la lumière. */
  gain: number;
  fichier: string;
}

export interface Cartes {
  fond: { taille: number[]; couleurs: string; alpha: string };
  /** Une entrée par texture, une carte par canal. */
  lumieres: { taille: number[]; canaux: Canal[] }[];
}

/** Un décor : sa zone sûre (l × h, qui tient toujours à l'écran) et ses marges peintes. */
export interface Monde extends Cartes {
  l: number;
  h: number;
  margeX: number;
  margeHaut: number;
  margeBas: number;
}

export interface Facade extends Monde {
  fenetres: Record<ChaineId, { image: Cadre; store: Cadre; panneau: Cadre }>;
  /** Hauteurs où le ciel change de couleur, la dernière au ras du toit. */
  horizon: { haut: number; milieu: number; toit: number };
  fixes: { jour: string; nuit: string };
}

/** La fenêtre vue de près. La corde est la ligne `y` ; `h`, la place libre dessous. */
export interface Pres extends Monde {
  image: Cadre;
  volet: Cadre;
  corde: Cadre;
}

export interface Composition {
  facade: Facade;
  pres: Pres;
}

export const MONDES: { bureau: Composition; telephone: Composition } = donnees;

export const parChaine = <T>(f: (id: ChaineId) => T): Record<ChaineId, T> =>
  Object.fromEntries(CHAINES.map((id) => [id, f(id)])) as Record<ChaineId, T>;

export const adresse = (fichier: string): string =>
  `${import.meta.env.BASE_URL}immeuble/${fichier}`;
