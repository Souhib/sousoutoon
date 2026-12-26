/** Les programmes de la carte graphique. Coordonnées : pixels d'écran, origine en haut à gauche. */

const TETE = "#version 300 es\nprecision highp float;\n";

/** Un seul triangle couvre l'écran ; `scene` est le point de la scène vu à travers chaque pixel. */
const PLEIN = `${TETE}
uniform vec3 camera;
uniform vec2 ecran;
out vec2 scene;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
  scene = (vec2(p.x, 1. - p.y) * ecran - camera.xy) / camera.z;
}`;

const RECTANGLE = `${TETE}
uniform vec4 cadre;
uniform vec2 ecran;
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 p = (cadre.xy + uv * cadre.zw) / ecran;
  gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.);
}`;

/** Un grain d'un demi-niveau : sans lui, les dégradés sombres font des marches. */
const GRAIN = `
float grain() { return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; }`;

export const MUR = {
  sommets: PLEIN,
  /**
   * Le mur : sa couleur nue, multipliée par la somme des lampes. Chaque canal des cartes A à D
   * est ce que pose une lampe (sa racine carrée) ; chaque colonne des matrices, la couleur de cette lampe.
   */
  pixels: `${TETE}
uniform sampler2D fond, carteA, carteB, carteC, carteD;
uniform mat4x3 lampesA, lampesB, lampesC, lampesD;
uniform vec4 bords, reflets;
uniform vec3 pliX, pliY;
uniform float opacite;
in vec2 scene;
out vec4 pixel;
${GRAIN}
float deplier(float p, vec3 pli) {
  if (p <= pli.x) return p;
  if (p >= pli.z) return p - pli.z + pli.y;
  return pli.x + (p - pli.x) * (pli.y - pli.x) / (pli.z - pli.x);
}
/* Au-delà du mur peint, une bande de son bord se reflète, encore et encore : l'immeuble continue. */
vec2 continuer(vec2 p) {
  vec2 dehors = max(-p, p - bords.zw);
  vec2 bande = mix(reflets.xy, reflets.zw, step(0., p));
  vec2 d = mod(dehors, 2. * bande);
  d = min(d, 2. * bande - d);
  return mix(p, mix(d, bords.zw - d, step(0., p)), step(0., dehors));
}
void main() {
  vec2 uv = continuer(vec2(deplier(scene.x, pliX), deplier(scene.y, pliY)) + bords.xy) / bords.zw;
  vec4 mur = texture(fond, uv);
  vec4 a = texture(carteA, uv), b = texture(carteB, uv), c = texture(carteC, uv), d = texture(carteD, uv);
  vec3 lumiere = lampesA * (a * a) + lampesB * (b * b) + lampesC * (c * c) + lampesD * (d * d);
  vec3 k = 1. - exp(-pow(mur.rgb, vec3(2.2)) * lumiere * 2.25);
  k = mix(12.92 * k, 1.055 * pow(max(k, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, k));
  pixel = vec4((k + grain()) * mur.a, mur.a) * opacite;
}`,
};

export const CIEL = {
  sommets: PLEIN,
  pixels: `${TETE}
uniform vec3 haut, milieu, bas;
uniform vec3 paliers;
uniform float etoiles;
in vec2 scene;
out vec4 pixel;
${GRAIN}
float hasard(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 c = mix(haut, milieu, clamp((scene.y - paliers.x) / (paliers.y - paliers.x), 0., 1.));
  c = mix(c, bas, clamp((scene.y - paliers.y) / (paliers.z - paliers.y), 0., 1.));
  vec2 case_ = floor(scene / 26.);
  float tirage = hasard(case_);
  vec2 place = (case_ + .2 + .6 * vec2(hasard(case_ + 7.), hasard(case_ + 13.))) * 26.;
  float etoile = step(.62, tirage) * smoothstep(1.15, .2, distance(scene, place)) * (.25 + .75 * hasard(case_ + 3.));
  c += etoile * etoiles * smoothstep(paliers.z, paliers.x - 20., scene.y) * vec3(1., .95, .85);
  pixel = vec4(c + grain(), 1.);
}`,
};

/** L'image d'une télé, en fondu depuis la précédente ; chacune a son propre serrage. */
export const VIGNETTE = {
  sommets: RECTANGLE,
  pixels: `${TETE}
uniform sampler2D avant, apres;
uniform vec4 cadrage;
uniform vec2 serrages;
uniform float fondu, ombre, opacite;
in vec2 uv;
out vec4 pixel;
void main() {
  vec2 p = clamp((uv - cadrage.xy) / cadrage.zw, 0., 1.) - .5;
  vec3 a = texture(avant, p / serrages.x + .5).rgb;
  vec3 b = texture(apres, p / serrages.y + .5).rgb;
  vec3 c = mix(a, b, fondu) * (1. - ombre);
  pixel = vec4(c * opacite, opacite);
}`,
};

/** Une image à transparence déjà multipliée : les gens sur le canapé. */
export const CALQUE = {
  sommets: RECTANGLE,
  pixels: `${TETE}
uniform sampler2D image;
uniform float opacite;
in vec2 uv;
out vec4 pixel;
void main() { pixel = texture(image, uv) * opacite; }`,
};

/** Une couleur unie, déjà multipliée par son opacité. */
export const APLAT = {
  sommets: RECTANGLE,
  pixels: `${TETE}
uniform vec4 couleur;
out vec4 pixel;
void main() { pixel = couleur; }`,
};

/** Range une carte grise dans un canal de sa texture. */
export const RANGER = {
  sommets: `${TETE}
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`,
  pixels: `${TETE}
uniform sampler2D image;
uniform float gris;
in vec2 uv;
out vec4 pixel;
void main() { vec4 c = texture(image, uv); pixel = mix(vec4(c.rgb, 0.), c.gggg, gris); }`,
};
