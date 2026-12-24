let x = NaN;
let y = NaN;
let bouge = false;

/**
 * La souris vient-elle vraiment de bouger ? Quand la scène glisse sous elle, le navigateur envoie les
 * mêmes évènements ; et `movementX`, fait pour cela, vaut toujours zéro sous Safari.
 */
export const sourisBouge = (): boolean => bouge;

addEventListener(
  "pointermove",
  (e) => {
    // Le tout premier évènement ne dit pas qu’elle bouge, seulement où elle est.
    const connue = !Number.isNaN(x);
    bouge = e.pointerType === "mouse" && connue && (e.clientX !== x || e.clientY !== y);
    x = e.clientX;
    y = e.clientY;
  },
  { capture: true, passive: true },
);
