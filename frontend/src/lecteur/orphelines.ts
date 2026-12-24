/**
 * Les images orphelines du HEVC (« RASL »). Écrites juste après une image clé mais montrées juste avant
 * elle, elles s'appuient sur le segment d'avant. Qui commence à lire ici ne peut ni les décoder ni les
 * montrer : les autres navigateurs les sautent, Firefox sur Mac déclare le flux illisible (jusqu'à sa
 * version 163, bug 2065822). On les retire du premier segment d'une lecture ; les suivants les gardent.
 */

interface Boite {
  nom: string;
  debut: number;
  corps: number;
  fin: number;
}

const HEVC = /^(hvc1|hev1)$/;

function* boites(v: DataView, debut: number, fin: number): Generator<Boite> {
  let a = debut;
  while (a + 8 <= fin) {
    const taille = v.getUint32(a);
    const long = taille === 1;
    const n = taille === 0 ? fin - a : long ? Number(v.getBigUint64(a + 8)) : taille;
    const nom = String.fromCharCode(...new Uint8Array(v.buffer, v.byteOffset + a + 4, 4));
    if (n < 8 || a + n > fin) return;
    yield { nom, debut: a, corps: a + (long ? 16 : 8), fin: a + n };
    a += n;
  }
}

function trouver(v: DataView, dans: Boite, ...chemin: string[]): Boite | undefined {
  let ici: Boite | undefined = dans;
  for (const nom of chemin)
    ici = ici && [...boites(v, ici.corps, ici.fin)].find((b) => b.nom === nom);
  return ici;
}

const tout = (v: DataView): Boite => ({ nom: "", debut: 0, corps: 0, fin: v.byteLength });

/** Dans `init.mp4`, le numéro de la piste HEVC, ou `null` s'il n'y en a pas. */
export function pisteHevc(init: ArrayBuffer): number | null {
  const v = new DataView(init);
  const moov = trouver(v, tout(v), "moov");
  if (!moov) return null;
  for (const trak of boites(v, moov.corps, moov.fin)) {
    const stsd = trouver(v, trak, "mdia", "minf", "stbl", "stsd");
    const tkhd = trouver(v, trak, "tkhd");
    if (!stsd || !tkhd) continue;
    const [image] = boites(v, stsd.corps + 8, stsd.fin);
    if (image && HEVC.test(image.nom))
      return v.getUint32(tkhd.corps + (v.getUint8(tkhd.corps) === 1 ? 20 : 12));
  }
  return null;
}

/** Le genre d'une image : celui de sa première tranche, après les en-têtes. */
function genre(v: DataView, debut: number, fin: number): number {
  for (let a = debut; a + 5 <= fin; a += 4 + v.getUint32(a)) {
    const g = (v.getUint8(a + 4) >> 1) & 63;
    if (g < 32) return g;
  }
  return -1;
}

interface Coupe {
  debut: number;
  fin: number;
}

/** Ce qu'il faut ôter d'un `moof` et de ses données, et la durée que cela représente. */
function orphelines(v: DataView, moof: Boite, piste: number) {
  for (const traf of boites(v, moof.corps, moof.fin)) {
    const tfhd = trouver(v, traf, "tfhd");
    const tfdt = trouver(v, traf, "tfdt");
    const trun = trouver(v, traf, "trun");
    if (!tfhd || !tfdt || !trun || v.getUint32(tfhd.corps + 4) !== piste) continue;
    const options = v.getUint32(trun.corps) & 0xffffff;
    // Sans décalages d'affichage, aucune image n'est montrée avant celle qu'elle suit.
    if ((options & 0xa01) !== 0xa01) return null;
    // Une entrée : la durée, la taille, les drapeaux et le décalage d'affichage, chacun s'il est écrit.
    const duree1 = options & 0x100 ? 4 : 0;
    const decalage = duree1 + 4 + (options & 0x400 ? 4 : 0);
    const largeur = decalage + 4;
    const entree = (i: number) => trun.corps + (options & 4 ? 16 : 12) + i * largeur;
    const taille = (i: number) => v.getUint32(entree(i) + duree1);
    // La durée par défaut est écrite dans `tfhd`, après les champs facultatifs qui la précèdent.
    const o = v.getUint32(tfhd.corps);
    const defaut = o & 8 ? v.getUint32(tfhd.corps + 8 + (o & 1 ? 8 : 0) + (o & 2 ? 4 : 0)) : 0;
    const dureeDe = (i: number) => (duree1 ? v.getUint32(entree(i)) : defaut);

    const entrees: Coupe[] = [];
    const donnees: Coupe[] = [];
    let duree = 0;
    let a = moof.debut + v.getInt32(trun.corps + 8) + taille(0);
    for (let i = 1; i < v.getUint32(trun.corps + 4); i++) {
      const g = genre(v, a, a + taille(i));
      // Les images montrées avant l'image clé la suivent toutes aussitôt : 6 et 7 se décodent, 8 et 9 non.
      if (g < 6 || g > 9) break;
      if (g >= 8) {
        entrees.push({ debut: entree(i), fin: entree(i + 1) });
        donnees.push({ debut: a, fin: a + taille(i) });
        duree += dureeDe(i);
      }
      a += taille(i);
    }
    const cle = entree(0) + decalage;
    return entrees.length ? { traf, tfdt, trun, entrees, donnees, duree, cle } : null;
  }
  return null;
}

const poids = (coupes: readonly Coupe[], avant = Infinity): number =>
  coupes.reduce((n, c) => (c.debut < avant ? n + c.fin - c.debut : n), 0);

/** Le même segment, sans ses images orphelines. Rend l'original s'il n'en a pas. */
export function sansOrphelines(segment: ArrayBuffer, piste: number): ArrayBuffer {
  const v = new DataView(segment);
  const trouvees = [...boites(v, 0, v.byteLength)]
    .filter((b) => b.nom === "moof")
    .flatMap((moof) => {
      const o = orphelines(v, moof, piste);
      return o ? [{ moof, ...o }] : [];
    });
  if (!trouvees.length) return segment;

  const neuf = segment.slice(0);
  const w = new DataView(neuf);
  const moins = (a: number, n: number) => {
    w.setUint32(a, w.getUint32(a) - n);
  };
  const coupes: Coupe[] = [];
  for (const { moof, traf, tfdt, trun, entrees, donnees, duree, cle } of trouvees) {
    coupes.push(...entrees, ...donnees);
    const enTete = poids(entrees);
    for (const b of [moof, traf, trun]) moins(b.debut, enTete);
    moins(trun.corps + 4, entrees.length);
    for (const t of boites(v, moof.corps, moof.fin))
      for (const b of boites(v, t.corps, t.fin))
        if (b.nom === "trun" && v.getUint32(b.corps) & 1)
          moins(b.corps + 8, enTete + poids(donnees, moof.debut + v.getInt32(b.corps + 8)));
    const mdat = [...boites(v, moof.fin, v.byteLength)].find((b) => b.nom === "mdat");
    if (!mdat || mdat.corps - mdat.debut !== 8) return segment;
    moins(mdat.debut, poids(donnees));
    // Tout ce qui suit garde son heure de décodage : c'est l'image clé qui se décode plus tard, et elle
    // garde son heure d'affichage.
    const pas = Math.max(0, Math.min(duree, v.getInt32(cle)));
    if (v.getUint8(tfdt.corps) === 1)
      w.setBigUint64(tfdt.corps + 4, v.getBigUint64(tfdt.corps + 4) + BigInt(pas));
    else w.setUint32(tfdt.corps + 4, v.getUint32(tfdt.corps + 4) + pas);
    w.setInt32(cle, v.getInt32(cle) - pas);
  }
  return retirer(neuf, coupes);
}

function retirer(de: ArrayBuffer, coupes: readonly Coupe[]): ArrayBuffer {
  const vers = new Uint8Array(de.byteLength - poids(coupes));
  let a = 0;
  let ecrit = 0;
  for (const c of [...coupes, { debut: de.byteLength, fin: de.byteLength }]) {
    vers.set(new Uint8Array(de, a, c.debut - a), ecrit);
    ecrit += c.debut - a;
    a = c.fin;
  }
  return vers.buffer;
}
