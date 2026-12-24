/**
 * À injecter dans toute page d'essai (`contexte.addInitScript({ path })`) : aucun son ne sort, quel que soit le navigateur.
 * WebKit n'a pas d'option pour se taire, et le lecteur remet `volume` à 1 après chaque fondu : on retient ce que la page
 * demande, sans jamais le transmettre. `muted` n'est pas touché, la page se comporte donc comme avec le son.
 */
(() => {
  const media = HTMLMediaElement.prototype;
  const volume = Object.getOwnPropertyDescriptor(media, "volume");
  const jouer = media.play;
  const voulu = new WeakMap();
  const taire = (m) => volume.set.call(m, 0);
  Object.defineProperty(media, "volume", {
    configurable: true,
    enumerable: true,
    get() {
      return voulu.get(this) ?? 1;
    },
    set(v) {
      voulu.set(this, v);
      taire(this);
    },
  });
  media.play = function () {
    taire(this);
    return jouer.call(this);
  };
  for (const e of ["loadstart", "loadedmetadata", "play", "playing"])
    addEventListener(e, (x) => x.target instanceof HTMLMediaElement && taire(x.target), true);
  /** Le volume vraiment appliqué, pour vérifier. */
  window.volumeReel = (m) => volume.get.call(m);
})();
