/** Une seule caméra pour tout l'immeuble : où elle se pose, et par où elle passe. */
import { type Cadre } from "./contrat";
import { type Monde } from "./mondes";

/** Un point `p` de la scène tombe à l'écran en `p × k + (x, y)`. */
export interface Camera {
  x: number;
  y: number;
  k: number;
}

export interface Ecran {
  l: number;
  h: number;
}

export const borne = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));
export const mele = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0 avant `a`, 1 après `b`, en douceur entre les deux. */
export const rampe = (a: number, b: number, t: number): number => {
  const u = borne((t - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

/** Un téléphone couché : trop peu de hauteur pour montrer l'immeuble entier sans perdre les textes. */
export const estCouche = (e: Ecran): boolean => e.h < 520 && e.l > e.h;
export const estDebout = (e: Ecran): boolean => e.l / e.h < 0.8;

export const projeter = (r: Cadre, c: Camera): Cadre => ({
  x: r.x * c.k + c.x,
  y: r.y * c.k + c.y,
  l: r.l * c.k,
  h: r.h * c.k,
});

/** La caméra qui fait tomber le rectangle `r` de la scène sur le cadre `cible` de l'écran. */
export const cadrer = (r: Cadre, cible: Cadre): Camera => {
  const k = cible.l / r.l;
  return { k, x: cible.x - r.x * k, y: cible.y - r.y * k };
};

/** Le film en plein écran : le plus grand 16:9 qui tient. */
export const pleinEcran = (e: Ecran): Cadre => {
  const l = Math.min(e.l, (e.h * 16) / 9);
  const h = (l * 9) / 16;
  return { x: (e.l - l) / 2, y: (e.h - h) / 2, l, h };
};

/** Au moins cette échelle, tant que l'écran n'est pas plus large que le mur peint. */
const echelleMin = (m: Monde, e: Ecran): number => Math.min(e.l / (m.l + 2 * m.margeX), e.h / m.h);

/** La façade tenue en largeur : elle défile alors en hauteur. */
export const defile = (e: Ecran): boolean => estDebout(e) || estCouche(e);

/** Hauteur de façade à faire défiler, en pixels d'écran. */
export const hauteurDefilee = (m: Monde, e: Ecran): number =>
  (m.h + m.margeBas - (estDebout(e) ? 12 : 32)) * (e.l / m.l);

/** Le repos d'un décor : la zone sûre tient entière, les marges remplissent le reste. */
export const repos = (m: Monde, e: Ecran, defilement = 0): Camera => {
  if (defile(e)) return { k: e.l / m.l, x: 0, y: -defilement };
  const k = Math.min(e.l / m.l, e.h / m.h);
  const reste = e.h - m.h * k;
  const y = reste > 0 ? Math.max(reste / 2, e.h - (m.h + m.margeBas) * k) : reste / 2;
  return { k, x: (e.l - m.l * k) / 2, y };
};

/**
 * Pendant un voyage, la caméra ne descend pas sous le mur peint et ne recule pas au-delà. Au-dessus il y a le
 * ciel, et sur les côtés l'immeuble continue : rien à borner.
 */
export const retenir = (c: Camera, m: Monde, e: Ecran): Camera => {
  const k = Math.max(c.k, echelleMin(m, e), e.h / (m.h + m.margeBas + 60));
  const r = (c.k - k) / c.k;
  const x = c.x + r * (e.l / 2 - c.x);
  const y = c.y + r * (e.h / 2 - c.y);
  return {
    k,
    x,
    y: Math.max(y, e.h - (m.h + m.margeBas) * k),
  };
};

export interface Trajet {
  /** Longueur ressentie, qui donne la durée. */
  longueur: number;
  /** La caméra à la fraction `t` du chemin. */
  a(t: number): Camera;
}

/**
 * Van Wijk et Nuij, « Smooth and efficient zooming and panning » (2003) : le chemin le plus doux entre deux
 * cadrages. Il recule tout seul pour mieux traverser. `recul` règle combien.
 */
export const trajet = (de: Camera, vers: Camera, e: Ecran, recul = 1.12): Trajet => {
  const vue = (c: Camera) => ({
    x: (e.l / 2 - c.x) / c.k,
    y: (e.h / 2 - c.y) / c.k,
    w: e.l / c.k,
  });
  const camera = (x: number, y: number, w: number): Camera => {
    const k = e.l / w;
    return { k, x: e.l / 2 - x * k, y: e.h / 2 - y * k };
  };
  const A = vue(de);
  const B = vue(vers);
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-3 * Math.min(A.w, B.w)) {
    // presque sur place : un zoom pur, la formule générale diviserait par zéro
    const longueur = Math.abs(Math.log(B.w / A.w)) / recul;
    return {
      longueur,
      a: (t) => camera(A.x + dx * t, A.y + dy * t, A.w * (B.w / A.w) ** t),
    };
  }
  const r2 = recul * recul;
  const angle = (w: number, signe: number): number => {
    const b = (B.w ** 2 - A.w ** 2 + signe * r2 * r2 * d * d) / (2 * w * r2 * d);
    return -Math.asinh(b);
  };
  const r0 = angle(A.w, 1);
  const r1 = angle(B.w, -1);
  const longueur = (r1 - r0) / recul;
  return {
    longueur,
    a: (t) => {
      const s = recul * t * longueur + r0;
      const u = (A.w / (r2 * d)) * (Math.cosh(r0) * Math.tanh(s) - Math.sinh(r0));
      return camera(A.x + u * dx, A.y + u * dy, (A.w * Math.cosh(r0)) / Math.cosh(s));
    },
  };
};
