"""Ce qu'une œuvre donne à voir : son fond, ses plans et son affiche."""

from collections.abc import Callable
from dataclasses import dataclass

from trait import planche


@dataclass
class Oeuvre:
    scene: Callable[[int], str]
    affiche: Callable[[], str]
    # Ce que la caméra cadre dans la scène, plan par plan : (x, y, largeur). Un film de vingt minutes n'est pas une image fixe.
    cadres: tuple[tuple[float, float, float], ...] = ((0, 0, 1600),)
    # Un film large ou une vieille série en 4:3 : l'image diffusée n'a pas la forme du fond.
    rapport: float = 16 / 9

    def images(self, nom):
        large = abs(self.rapport - 16 / 9) > 0.01
        sorties = {
            f"{nom}-fond.webp": (lambda: planche(1600, 900, self.scene(0)), 960, 540),
            f"{nom}-affiche.webp": (lambda: planche(800, 1200, self.affiche(), sortie=320), 320, 480),
        }
        for i, (x, y, l) in enumerate(self.cadres):
            if i == 0 and not large:
                continue
            suffixe = ("fond" if i == 0 else f"plan{i + 1}") + ("-cadre" if large else "")
            h = l / self.rapport
            pl, ph = (960, round(960 / self.rapport / 2) * 2) if self.rapport > 1.5 else (720, 540)
            sorties[f"{nom}-{suffixe}.webp"] = (
                lambda i=i, z=(x, y, l, h): planche(1600, 900, self.scene(i), cadre=z, sortie=pl),
                pl,
                ph,
            )
        return sorties
