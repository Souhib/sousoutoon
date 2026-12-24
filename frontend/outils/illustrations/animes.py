"""Animés : de grands ciels, un trait fin, et des bêtes qui travaillent."""

import math
import random

from oeuvre import Oeuvre
from trait import (
    CHAUX, bandes, bloc, etoiles, forme, fuseau, groupe, halo, le_long, ligne, lisse, ovale, poly, titre,
)  # fmt: skip

TRAIT = "#26203a"
FIN = (TRAIT, 5)


def cumulus(x, y, l, clair="#fff8ea", ombre_="#e8a9a0", graine=1, k=0.6):
    """Un nuage d'été : des bouillons empilés, plus petits vers le haut, chacun avec son dessous à l'ombre."""
    r = random.Random(graine)
    boules = []
    for etage in range(5):
        n = 7 - etage
        for i in range(n):
            u = (i + 0.5) / n - 0.5
            boules.append(
                (x + u * l * (1 - etage * 0.17) + r.uniform(-12, 12), y - etage * l * k * 0.2 + r.uniform(-8, 8), l * (0.135 - etage * 0.012) * r.uniform(0.85, 1.2))
            )  # fmt: skip
    s = "".join(forme(ovale(a, b, c), clair, (ombre_, "b", 0.75, 0.55)) for a, b, c in boules)
    return groupe(s, dans=bloc(x - l, y - l * 2, l * 2, l * 2))


def immeuble(x, y, l, h, mur, fonce, graine=1, allumees=0.4, trait=FIN):
    r = random.Random(graine)
    s = [
        forme(bloc(x, y - h, l, h + 60), mur, (fonce, "d", 0.8, 0.8), trait=trait),
        forme(bloc(x - 6, y - h - 10, l + 12, 16), mur, trait=trait),
    ]
    n, m = max(1, int(l // 46)), int(h // 62)
    pas = l / n
    for j in range(m):
        for i in range(n):
            c = "#ffd27a" if r.random() < allumees else fonce
            s.append(forme(bloc(round(x + i * pas + pas / 2 - 12), round(y - h + 24 + j * 62), 24, 32), c))
    return "".join(s)


def habit(genre, x, y, couleur, fonce, k=1.0, penche=6):
    d = {
        "t": lisse(
            [(-22, 0), (22, 0), (54, 16), (42, 44), (26, 36), (28, 100), (-28, 100), (-26, 36), (-42, 44), (-54, 16)],
            tension=0.4,
        ),
        "c": lisse([(-28, 0), (28, 0), (36, 108), (8, 110), (0, 40), (-8, 110), (-36, 108)], tension=0.4),
        "d": lisse([(-60, 0), (60, 0), (66, 120), (0, 126), (-64, 118)], tension=0.3),
        "s": lisse([(-12, 0), (12, 0), (12, 44), (30, 58), (24, 70), (-8, 66), (-12, 44)], tension=0.5),
    }[genre]
    return groupe(
        forme(d, couleur, (fonce, "b", 0.7, 0.8), trait=(TRAIT, 4)),
        *(ligne(f"M{a}-8V8", "#c79a63", 7) for a in ((-16, 16) if genre != "s" else (0,))),
        t=f"translate({x:.0f} {y:.0f}) rotate({penche}) scale({k})",
    )


# ------------------------------------------------------------------ Colosse 7
TOLE = ("#6fa8a0", "#2f5a66", "#4c7f80")


def colosse(x, y, k=1.0):
    """Trente mètres de tôle, de la mousse aux épaules, et toute la lessive du quartier entre les mains."""
    r = random.Random(2)
    a, f, m = TOLE
    bras_g = [(-190, 10), (-330, 120), (-420, 20), (-452, -120)]
    bras_d = [(190, 10), (330, 120), (420, 20), (452, -120)]
    mousse = "".join(
        forme(
            ovale(-206 + r.uniform(-64, 60), -44 + r.uniform(-22, 16), r.uniform(12, 26)),
            "#5f8f4a",
            ("#2c4f33", "b", 0.8),
        )
        for _ in range(16)
    )
    main = [
        forme(fuseau([(0, 10), (s * 16, -40), (s * 6, -78)], 26, 24, 18), a, (f, "b", 0.7), trait=FIN)
        for s in (-2.2, 0, 2.2)
    ]
    return groupe(
        *(forme(fuseau(b, 84, 70, 62, 54), m, (f, "b", 0.8), trait=FIN) for b in (bras_g, bras_d)),
        *(ligne(lisse([(p[1][0] - 42, p[1][1] - 26), (p[1][0], p[1][1] - 8), (p[1][0] + 42, p[1][1] - 26)], ferme=False), TRAIT, 4) for p in (bras_g, bras_d)),
        *(groupe(*main, forme(bloc(-34, 0, 68, 46, 14), a, (f, "b", 0.8), trait=FIN), t=f"translate({s * 452} -128)") for s in (-1, 1)),
        # le torse et son hublot
        forme(lisse([(-190, -30), (-120, -66), (120, -66), (190, -30), (206, 120), (170, 420), (-170, 420), (-206, 120)], tension=0.7), a, (f, "bd", 0.9, 0.85), ("#d7ead6", "hg", 0.6, 0.35), trait=FIN),
        *(forme(ovale(s * 208, 2, 62), m, (f, "b", 0.8), ("#d7ead6", "h", 0.6, 0.3), trait=FIN) for s in (-1, 1)),
        forme(ovale(0, 110, 74), f, trait=FIN) + forme(ovale(0, 110, 52), "#ffb45c", ("#d9542e", "b", 0.9), trait=(TRAIT, 4)),
        *(ligne(f"M{-96 + i * 24} 236V262", f, 9) for i in range(9)),
        *(forme(ovale(s * 150, b, 6), f) for s in (-1, 1) for b in (0, 60, 200, 260)),
        mousse,
        # la tête, une seule lampe pour œil, qui regarde la petite
        forme(bloc(-34, -104, 68, 44), f, trait=FIN),
        forme(lisse([(-104, -110), (-116, -196), (-76, -268), (0, -290), (76, -268), (116, -196), (104, -110), (0, -96)], tension=0.8), a, (f, "bd", 0.85, 0.8), ("#d7ead6", "hg", 0.7, 0.35), trait=FIN),
        forme(bloc(-86, -214, 172, 58, 29), "#1d2338", trait=FIN),
        halo(-34, -184, 80, "#ffcf70", 0.8),
        forme(ovale(-34, -185, 20), "#ffe9a8") + forme(ovale(-40, -191, 6), "#fffdf5"),
        ligne("M-40-132H40", f, 6),
        ligne("M70-268L96-344", TRAIT, 6) + forme(ovale(98, -350, 11), "#d9542e", trait=(TRAIT, 4)),
        # un nid
        ligne([(172, -64), (208, -76), (244, -62)], "#8a5a36", 15),
        forme(lisse([(186, -84), (196, -110), (220, -112), (236, -92), (226, -72), (196, -70)]), CHAUX, trait=(TRAIT, 4)) + forme(poly([(236, -100), (254, -94), (236, -88)]), "#e08a35") + forme(ovale(222, -100, 3.5), TRAIT),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def fille_au_panier(x, y, k=1.0):
    return groupe(
        forme(fuseau([(-8, -60), (-12, 0)], 15, 13), "#e0a27a", trait=(TRAIT, 4)),
        forme(fuseau([(10, -60), (14, 0)], 15, 13), "#e0a27a", trait=(TRAIT, 4)),
        forme(
            lisse([(-18, -132), (18, -132), (40, -52), (-38, -52)], tension=0.5),
            "#d9483a",
            ("#7a1f2b", "b", 0.7),
            trait=(TRAIT, 4),
        ),
        forme(fuseau([(16, -124), (44, -156), (62, -196)], 15, 13, 11), "#e0a27a", trait=(TRAIT, 4)),
        forme(fuseau([(-14, -122), (-40, -92)], 15, 12), "#e0a27a", trait=(TRAIT, 4)),
        forme(ovale(2, -160, 27, 28), "#e0a27a"),
        forme(
            lisse([(-26, -146), (-32, -180), (-6, -200), (26, -190), (32, -162), (16, -172), (-10, -168), (-18, -140)]),
            "#2a1f33",
        ),
        forme(lisse([(-24, -168), (-58, -176), (-64, -146), (-38, -150)]), "#2a1f33"),
        t=f"translate({x} {y}) scale({k})",
    )


def jour_de_lessive(plan):
    corde = [(250, 356), (500, 430), (800, 452), (1100, 430), (1352, 356)]
    genres = [("t", "#fff3dc", "#d9a07a"), ("c", "#3f6fa0", "#22395f"), ("d", "#f2b23a", "#b5561f"), ("t", "#d9483a", "#7a1f2b"), ("s", "#fff3dc", "#d9a07a"), ("s", "#fff3dc", "#d9a07a"),
              ("d", "#fff3dc", "#d9a07a"), ("c", "#7a9a5a", "#3c5535"), ("t", "#3fa39a", "#1f5560"), ("d", "#e58aa0", "#93405f")]  # fmt: skip
    places = list(le_long(corde, 10, 0.08, 0.92))
    return "".join(
        [
            bandes(["#5b6fae", "#8f7fb4", "#cf8fa6", "#f3a98f", "#fcc98a", "#ffe3a3"], -60, 640, creux=20, graine=8),
            forme(ovale(1290, 470, 130), "#fff1bd"),
            cumulus(260, 470, 620, "#fff1dc", "#dc8f9a", 3, 0.62),
            cumulus(1330, 540, 560, "#ffe9cf", "#dc8f9a", 7, 0.4),
            *(immeuble(a, 800, b, c, "#8d7ba6", "#5b5488", g, 0.3, trait=None) for g, (a, b, c) in enumerate(((-20, 150, 250), (150, 110, 180), (1240, 130, 210), (1390, 210, 290)))),
            colosse(800, 470, 1.0),
            ligne(corde, TRAIT, 5),
            *(habit(g, px, py, c, f, 0.94, an) for (g, c, f), (px, py, an) in zip(genres, places)),
            immeuble(40, 900, 300, 210, "#f0c79a", "#b5745f", 11, 0.35),
            immeuble(1220, 900, 330, 180, "#e9b58d", "#a8645a", 12, 0.35),
            immeuble(470, 900, 620, 104, "#f6d8ad", "#c4845f", 13, 0.3),
            # la citerne, l'antenne et le panier
            forme(bloc(530, 742, 92, 52, 10), "#4f8fa6", ("#264d66", "b", 0.8), trait=FIN),
            ligne("M960 786V690M926 700H994M936 716H984", TRAIT, 5),
            forme("M700 786L690 752H764L754 786Z", "#c08a4e", ("#6d4423", "b", 0.8), trait=(TRAIT, 4)),
            forme(lisse([(694, 752), (708, 734), (728, 742), (746, 732), (762, 752)]), "#fff3dc", trait=(TRAIT, 4)),
            fille_au_panier(806, 788, 1.0),
        ]
    )  # fmt: skip


def affiche_colosse():
    corde = [(66, 330), (240, 430), (400, 452), (560, 430), (734, 330)]
    genres = [
        ("t", "#fff3dc", "#d9a07a"),
        ("c", "#3f6fa0", "#22395f"),
        ("d", "#f2b23a", "#b5561f"),
        ("t", "#d9483a", "#7a1f2b"),
        ("c", "#7a9a5a", "#3c5535"),
    ]
    return "".join(
        [
            bandes(
                ["#5b6fae", "#8f7fb4", "#cf8fa6", "#f3a98f", "#fcc98a", "#ffe3a3"], -60, 900, l=800, creux=20, graine=8
            ),
            cumulus(560, 640, 640, "#fff1dc", "#dc8f9a", 3, 0.7),
            colosse(400, 430, 0.74),
            ligne(corde, TRAIT, 5),
            *(
                habit(g, px, py, c, f, 0.92, an)
                for (g, c, f), (px, py, an) in zip(genres, le_long(corde, 5, 0.12, 0.88))
            ),
            immeuble(-20, 960, 300, 190, "#f0c79a", "#b5745f", 11, 0.35),
            immeuble(300, 960, 560, 130, "#f6d8ad", "#c4845f", 13, 0.3),
            fille_au_panier(500, 818, 1.2),
            forme(bloc(-40, 930, 900, 320), "#2f3a66"),
            titre(["COLOSSE 7"], "#ffd27a", bas=1110, maxi=230),
        ]
    )


# ------------------------------------------------------------------ Kitsuné Express
def renard(x, y, k=1.0):
    """Le contrôleur : casquette, poinçon, et une queue qu'il croit cacher."""
    roux, fonce, creme, drap = "#e2743a", "#96391f", "#fff0d8", "#2b3f74"
    queue = fuseau([(120, 330), (300, 300), (380, 120), (310, -40), (250, -90)], 60, 120, 130, 90, 4)
    return groupe(
        forme(queue, roux, (fonce, "bd", 0.8), trait=FIN),
        forme(fuseau([(362, 60), (330, -20), (250, -90)], 60, 78, 4), creme, ("#d9a07a", "b", 0.6)),
        forme(lisse([(-190, 420), (-184, 250), (-120, 160), (0, 130), (120, 160), (184, 250), (190, 420)]), drap, ("#141c3d", "b", 0.9, 0.9), trait=FIN),
        forme(poly([(-52, 146), (52, 146), (0, 236)]), creme),
        forme(poly([(-12, 158), (12, 158), (18, 244), (0, 268), (-18, 244)]), "#d9483a", trait=(TRAIT, 4)),
        ligne([(0, 262), (4, 420)], "#141c3d", 5),
        *(forme(ovale(a, b, 11), "#ffcf70", ("#a8672a", "b", 0.9), trait=(TRAIT, 3)) for a in (-44, 52) for b in (300, 360)),
        # la tête
        *(forme(poly([(s * 60, -96), (s * 142, -220), (s * 158, -36)]), roux, (fonce, "b", 0.8), trait=FIN) for s in (-1, 1)),
        *(forme(poly([(s * 92, -112), (s * 134, -182), (s * 140, -72)]), "#4a2430") for s in (-1, 1)),
        forme(lisse([(-150, -40), (-120, -120), (0, -150), (120, -120), (150, -40), (96, 60), (34, 128), (0, 138), (-34, 128), (-96, 60)]), roux, (fonce, "b", 0.6, 0.6), trait=FIN),
        *(forme(lisse([(s * 146, -26), (s * 80, -10), (s * 26, 44), (s * 14, 128), (s * 36, 126), (s * 96, 60)]), creme) for s in (-1, 1)),
        *(forme(lisse([(s * 92, -34), (s * 62, -56), (s * 32, -28), (s * 62, -18)]), "#fffaf0", trait=(TRAIT, 5)) + forme(ovale(s * 58, -34, 9, 15), TRAIT) + forme(ovale(s * 58 - 4, -40, 4), "#fffaf0") for s in (-1, 1)),
        *(ligne([(s * 96, -80), (s * 62, -92), (s * 36, -78)], fonce, 8) for s in (-1, 1)),
        forme(lisse([(-20, 84), (0, 78), (20, 84), (0, 106)]), TRAIT),
        ligne([(-22, 116), (0, 110), (24, 118)], TRAIT, 5),
        # la casquette
        forme("M-128-116Q-134-208 0-222Q134-208 128-116Z", drap, ("#141c3d", "b", 0.8), trait=FIN),
        forme("M-134-124Q0-164 134-124L128-96Q0-136-128-96Z", "#141c3d", trait=(TRAIT, 4)),
        forme(ovale(0, -168, 22), "#ffcf70", ("#a8672a", "b", 0.9), trait=(TRAIT, 4)) + forme("M-9-160L0-184L9-160L-10-174H10Z", "#a8672a"),
        # la patte et le billet
        forme(fuseau([(-150, 280), (-250, 250), (-262, 140)], 74, 66, 52), drap, ("#141c3d", "b", 0.8), trait=FIN),
        forme(poly([(-340, 20), (-226, -8), (-206, 74), (-320, 104)]), "#ffe9b0", ("#d99a4a", "b", 0.7), trait=(TRAIT, 4)),
        ligne("M-316 40L-240 20M-310 62L-262 50", "#a8672a", 5) + forme(ovale(-236, 56, 8), "#223056"),
        forme(lisse([(-296, 130), (-288, 92), (-258, 82), (-230, 98), (-232, 138), (-262, 152)]), roux, (fonce, "b", 0.7), trait=FIN),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def wagon(l):
    """La voiture de nuit : boiseries, banquettes rouges, et le pays qui dort derrière la vitre."""
    return "".join(
        [
            forme(bloc(-40, -40, l + 80, 1300), "#7a4630", ("#3a1c1c", "b", 0.8), ("#3a1c1c", "h", 0.7, 0.35)),
            *(ligne(f"M{a}-40V900", "#5b3022", 4) for a in range(30, l, 74)),
        ]
    )


def paysage(x, y, l, h):
    r = random.Random(4)
    return groupe(
        groupe(
            bandes(["#141c46", "#1f2c62", "#31447f", "#4d6597"], y, y + h, l=x + l, creux=14, graine=2),
            etoiles(60, (x, y, l, h * 0.7), "#fff3cf"),
            halo(x + l * 0.76, y + h * 0.3, 200, "#fff3cf", 0.6),
            forme(ovale(x + l * 0.76, y + h * 0.3, 58), "#fff3cf", ("#c9b48a", "b", 0.6)),
            forme(f"M{x - 20} {y + h}V{y + h * 0.72}L{x + l * 0.2} {y + h * 0.42}L{x + l * 0.36} {y + h * 0.66}L{x + l * 0.6} {y + h * 0.36}L{x + l} {y + h * 0.7}V{y + h}Z", "#2a3a6b", ("#8fa0c4", "h", 0.6, 0.3)),
            forme(f"M{x - 20} {y + h + 10}V{y + h * 0.8}Q{x + l * 0.3} {y + h * 0.68} {x + l * 0.6} {y + h * 0.82}T{x + l + 20} {y + h * 0.76}V{y + h + 10}Z", "#1a2a4f"),
            *(forme(bloc(round(x + r.uniform(0, l)), round(y + h * r.uniform(0.84, 0.95)), 10, 9), "#ffcf70") for _ in range(14)),
            dans=bloc(x, y, l, h, 26),
        ),
        ligne(bloc(x, y, l, h, 26), "#c98a4a", 22),
        ligne(bloc(x, y, l, h, 26), TRAIT, 4),
    )  # fmt: skip


def controleur(plan):
    return "".join(
        [
            wagon(1600),
            paysage(150, 130, 520, 400),
            paysage(960, 130, 520, 400),
            # le filet à bagages, un parapluie et une valise
            ligne("M-40 84H1640", "#d9a94e", 12) + ligne("M-40 60H1640", "#d9a94e", 6),
            forme(bloc(230, -6, 190, 78, 10), "#4f8fa6", ("#264d66", "b", 0.8), trait=FIN) + ligne("M280-6V72M370-6V72", "#264d66", 6),
            forme(bloc(1130, 10, 150, 62, 10), "#d9483a", ("#7a1f2b", "b", 0.8), trait=FIN),
            # les lampes de cuivre
            *(halo(a, 250, 260, "#ffcf70", 0.6) + forme(f"M{a - 42} 262Q{a - 34} 204 {a} 200Q{a + 34} 204 {a + 42} 262Z", "#ffe3a0", ("#e08a35", "b", 0.7), trait=FIN) + ligne(f"M{a} 200V150", "#d9a94e", 9) for a in (76, 815, 1540)),
            # les banquettes ; quelqu'un s'est endormi
            *(forme(bloc(a, 560, 500, 380, 40), "#b23a3a", ("#54161f", "b", 0.9), ("#f08a6a", "h", 0.5, 0.25), trait=FIN) + "".join(forme(ovale(a + 70 + i * 90, 660, 8), "#54161f") for i in range(5)) for a in (40, 1090)),
            forme(lisse([(1290, 700), (1300, 590), (1370, 540), (1450, 590), (1470, 700)]), "#7d8a6a", ("#3c4a3a", "b", 0.8), trait=FIN),
            forme(lisse([(1300, 560), (1320, 500), (1380, 484), (1436, 506), (1450, 560), (1380, 596)]), "#a88d6a", ("#5b4532", "b", 0.6), trait=FIN),
            *(forme(ovale(a, 498, 18), "#5b4532", trait=FIN) for a in (1326, 1432)),
            *(forme(ovale(a, 546, 28, 18, s * 14), "#4a3628") + ligne([(a - 14, 546), (a, 553), (a + 14, 546)], "#fff0d8", 4) for a, s in ((1346, -1), (1408, 1))),
            forme(ovale(1378, 566, 9, 7), TRAIT),
            forme(bloc(-40, 880, 1700, 80), "#3a1c1c"),
            renard(760, 480, 1.0),
        ]
    )  # fmt: skip


def affiche_kitsune():
    return "".join(
        [
            wagon(800),
            paysage(90, 80, 620, 520),
            halo(400, 420, 460, "#ffcf70", 0.4),
            renard(420, 520, 1.12),
            forme(bloc(-40, 876, 900, 370), "#b23a3a"),
            forme(bloc(-40, 876, 900, 12), "#ffcf70"),
            titre(["KITSUNÉ", "EXPRESS"], "#ffe3a0", bas=1130, maxi=140, serre=0.86),
        ]
    )


# ------------------------------------------------------------------ Le Club des cerfs-volants
def carpe(x, y, k=1.0, angle=-14, couleur="#d9483a", fonce="#7a1f2b"):
    corps = fuseau([(0, 0), (90, -14), (210, 6), (330, -10), (420, 10)], 74, 92, 78, 56, 44)
    ecailles = "".join(
        ligne([(a, b - 14), (a + 14, b), (a, b + 14)], fonce, 4)
        for i, a in enumerate(range(110, 320, 34))
        for b in ((-24, 2, 28) if i % 2 else (-12, 16))
    )
    return groupe(
        forme(poly([(404, -14), (520, -66), (486, 6), (526, 70), (404, 34)]), couleur, (fonce, "d", 0.7), trait=FIN),
        forme(corps, couleur, (fonce, "b", 0.7, 0.7), ("#ffd6a8", "h", 0.6, 0.3), trait=FIN),
        ecailles,
        forme(poly([(150, -52), (240, -96), (262, -34)]), "#ffd27a", ("#c4722a", "b", 0.7), trait=FIN),
        forme(ovale(0, 0, 14, 37), "#5b1a24", trait=FIN),
        forme(ovale(52, -18, 19), "#fffaf0", trait=(TRAIT, 5)) + forme(ovale(55, -18, 9), TRAIT),
        t=f"translate({x} {y}) rotate({angle}) scale({k})",
    )


def losange(x, y, k=1.0, angle=0, c1="#ffd27a", c2="#3fa39a"):
    queue = [(0, 104), (24, 170), (-14, 230), (22, 300), (0, 360)]
    return groupe(
        ligne(queue, TRAIT, 4),
        *(forme(poly([(a - 18, b - 10), (a + 18, b + 10), (a + 18, b - 10), (a - 18, b + 10)]), c, trait=(TRAIT, 3)) for (a, b, _), c in zip(le_long(queue, 4, 0.25, 1), (c2, c1, c2, c1))),
        forme(poly([(0, -92), (74, 0), (0, 104)]), c1, ("#c4722a", "b", 0.5), trait=FIN),
        forme(poly([(0, -92), (-74, 0), (0, 104)]), c2, ("#1f5560", "b", 0.6), trait=FIN),
        t=f"translate({x} {y}) rotate({angle}) scale({k})",
    )  # fmt: skip


def gamin(x, y, k, haut, bas, cheveux, sens=1, saute=False):
    peau = "#e6ad84"
    jambes = (
        (((-6, -84), (-44, -56), (-78, -70)), ((6, -84), (36, -44), (24, 0)))
        if not saute
        else (((-6, -84), (-50, -70), (-40, -30)), ((6, -84), (50, -78), (74, -46)))
    )
    return groupe(
        *(forme(fuseau(j, 24, 18, 14), peau, ("#a8643f", "b", 0.6), trait=(TRAIT, 4)) for j in jambes),
        forme(lisse([(-26, -98), (24, -98), (40, -64), (-34, -62)], tension=0.5), bas, trait=(TRAIT, 4)),
        forme(fuseau([(-14, -146), (-52, -120), (-62, -80)], 18, 15, 12), peau, trait=(TRAIT, 4)),
        forme(lisse([(-24, -164), (22, -166), (30, -92), (-28, -92)], tension=0.5), haut, ("#26203a", "b", 0.45, 0.8), trait=(TRAIT, 4)),
        forme(fuseau([(16, -154), (58, -180), (84, -220)], 18, 15, 12), peau, trait=(TRAIT, 4)),
        forme(ovale(4, -196, 31, 32), peau, trait=(TRAIT, 4)),
        forme(lisse([(-28, -184), (-40, -214), (-14, -242), (22, -240), (38, -214), (22, -222), (-6, -216), (-14, -186)]), cheveux, trait=(TRAIT, 4)),
        ligne([(16, -186), (24, -182)], TRAIT, 4) + forme(ovale(22, -200, 4, 6), TRAIT),
        t=f"translate({x} {y}) scale({k * sens} {k})",
    )  # fmt: skip


def cerfs_volants(plan):
    r = random.Random(9)

    def colline(x):
        return 760 - 190 * math.exp(-(((x - 620) / 460) ** 2))

    brins = "".join(
        ligne(
            [(x, colline(x) + d), (x + 10, colline(x) + d - 26), (x + 30, colline(x) + d - 42)],
            r.choice(("#2f7a4a", "#a9cf62", "#5fa650")),
            5,
        )
        for x, d in ((r.uniform(-20, 1620), r.uniform(4, 200)) for _ in range(190))
    )
    sol = lisse([(-40, 940), *((x, colline(x)) for x in range(-40, 1680, 80)), (1680, 940)], tension=0.6)
    fil = lambda a, b, c, d: ligne([(a, b), ((a + c) / 2 + 20, (b + d) / 2 + 60), (c, d)], TRAIT, 3, opacity=0.75)  # noqa: E731
    return "".join(
        [
            bandes(["#1f7fb8", "#3f9bc8", "#6fb8d6", "#a5d4df", "#d3e9df"], -60, 780, creux=14, graine=3),
            cumulus(1130, 700, 1000, "#fffdf5", "#8fc0da", 5, 0.72),
            cumulus(140, 700, 520, "#fffdf5", "#8fc0da", 8, 0.4),
            fil(716, 380, 900, 250),
            fil(498, 416, 300, 190),
            fil(960, 500, 1290, 470),
            forme(sol, "#6db45a", ("#2f7a4a", "b", 0.8, 0.8), ("#d3e77f", "h", 0.6, 0.25)),
            brins,
            carpe(900, 250, 1.06, -12),
            losange(300, 190, 1.0, 24),
            losange(1290, 470, 0.7, -18, "#e58aa0", "#5b6fae"),
            gamin(630, 584, 1.02, "#fffaf0", "#2b3f74", "#2a1f33"),
            gamin(430, 612, 0.94, "#ffd27a", "#d9483a", "#6d3a24", saute=True),
            gamin(890, 654, 0.86, "#e58aa0", "#3f6fa0", "#2a1f33"),
        ]
    )  # fmt: skip


def affiche_cerfs_volants():
    return "".join(
        [
            bandes(["#1f7fb8", "#3f9bc8", "#6fb8d6", "#a5d4df"], -60, 900, l=800, creux=14, graine=3),
            cumulus(420, 760, 900, "#fffdf5", "#8fc0da", 5, 0.86),
            ligne([(440, 620), (330, 500), (196, 350)], TRAIT, 4, opacity=0.75),
            carpe(190, 330, 1.02, -20),
            losange(620, 480, 0.72, -14),
            ligne([(620, 480), (560, 590), (446, 620)], TRAIT, 4, opacity=0.75),
            forme("M-40 1240V900Q380 760 860 900V1240Z", "#6db45a", ("#d3e77f", "h", 0.6, 0.25)),
            gamin(350, 860, 1.12, "#fffaf0", "#2b3f74", "#2a1f33"),
            forme(bloc(-40, 930, 900, 320), "#1c5f8c"),
            titre(["LE CLUB DES", "CERFS-VOLANTS"], "#ffe9a8", bas=1118, maxi=140, serre=0.86),
        ]
    )


# ------------------------------------------------------------------ Soupe de minuit
def lanterne(x, y, k=1.0):
    return groupe(
        halo(0, 0, 210, "#ff9a4a", 0.75),
        ligne("M0-110V-62", TRAIT, 5),
        forme(
            lisse([(-30, -58), (30, -58), (54, 0), (30, 58), (-30, 58), (-54, 0)]),
            "#e8472f",
            ("#8c1f26", "d", 0.8, 0.8),
            ("#ffc27a", "hg", 0.9, 0.6),
            trait=FIN,
        ),
        *(
            ligne([(-44 + abs(a) * 0.3, a), (0, a + 7), (44 - abs(a) * 0.3, a)], "#a8262a", 4)
            for a in (-34, -14, 8, 30)
        ),
        forme(bloc(-26, -68, 52, 13, 4), TRAIT) + forme(bloc(-26, 55, 52, 13, 4), TRAIT),
        t=f"translate({x} {y}) scale({k})",
    )


def bol(x, y, k=1.0, vapeur=True):
    s = [
        forme("M-62 0H62Q58 48 26 58H-26Q-58 48-62 0Z", "#fff0d8", ("#c98a5a", "b", 0.7), trait=FIN),
        ligne("M-56 16Q0 26 56 16", "#d9483a", 6),
        forme(ovale(0, 0, 62, 13), "#d99a4a", trait=FIN),
        forme(ovale(-18, -4, 15, 8), "#fffaf0") + forme(ovale(-18, -4, 7, 4), "#f2a62e"),
        ligne([(8, -4), (24, -8), (40, -2)], "#fff0d8", 5),
    ]
    if vapeur:
        s += [
            ligne([(a, -24), (a - 16, -56), (a + 12, -90), (a - 8, -126)], "#fff6e6", 8, opacity=0.6) for a in (-20, 16)
        ]
    return groupe(*s, t=f"translate({x} {y}) scale({k})")


def chef(x, y, k=1.0):
    """Le patron, un gros chat calicot, un bandeau sur le front."""
    creme, roux, noir = "#fff0d8", "#e0863a", "#3a2f3f"
    return groupe(
        forme(lisse([(-150, 230), (-140, 100), (-70, 50), (70, 50), (140, 100), (150, 230)]), "#2b3f74", ("#141c3d", "b", 0.8), trait=FIN),
        forme(poly([(-40, 54), (40, 54), (0, 130)]), creme),
        *(forme(poly([(s * 36, -92), (s * 112, -160), (s * 118, -40)]), c, trait=FIN) for s, c in ((-1, roux), (1, noir))),
        forme(lisse([(-126, -10), (-104, -86), (0, -112), (104, -86), (126, -10), (84, 60), (0, 78), (-84, 60)]), creme, ("#d9a07a", "b", 0.6, 0.6), trait=FIN),
        groupe(forme(lisse([(-140, -20), (-120, -110), (-30, -120), (-20, -56), (-70, -14)]), roux, ("#96391f", "g", 0.6)), forme(lisse([(140, -10), (120, -110), (40, -120), (34, -60), (80, -10)]), noir),
               dans=lisse([(-126, -10), (-104, -86), (0, -112), (104, -86), (126, -10), (84, 60), (0, 78), (-84, 60)])),
        forme("M-118-62Q0-108 118-62L112-34Q0-78-112-34Z", "#fffaf0", trait=FIN) + forme(ovale(0, -72, 13), "#d9483a"),
        forme(poly([(112, -56), (164, -92), (150, -46), (172, -14)]), "#fffaf0", trait=(TRAIT, 4)),
        *(ligne([(s * 74, 0), (s * 50, -14), (s * 26, 0)], TRAIT, 7) for s in (-1, 1)),
        forme("M-10 14H10L0 26Z", "#d9728a", trait=(TRAIT, 3)),
        ligne([(0, 26), (-10, 38), (-24, 34)], TRAIT, 5) + ligne([(0, 26), (10, 38), (24, 34)], TRAIT, 5),
        *(ligne([(s * 60, 22 + i * 12), (s * 140, 12 + i * 18)], TRAIT, 3) for s in (-1, 1) for i in (0, 1)),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def client(x, y, k, genre):
    if genre == "heron":
        corps = [
            forme(
                lisse([(-60, 0), (-74, -110), (-30, -170), (40, -160), (70, -80), (60, 0)]),
                "#8fa6b8",
                ("#4a5f7a", "b", 0.8),
                trait=FIN,
            ),
            forme(
                fuseau([(10, -150), (44, -220), (4, -280), (20, -330)], 40, 26, 22, 26),
                "#c7d3d9",
                ("#4a5f7a", "g", 0.7),
                trait=FIN,
            ),
            forme(lisse([(-14, -326), (6, -358), (44, -350), (50, -326), (20, -312)]), "#c7d3d9", trait=FIN),
            forme(poly([(46, -342), (138, -318), (46, -322)]), "#e8a63a", trait=FIN),
            ligne([(8, -348), (-30, -352), (-62, -330)], TRAIT, 8),
            forme(ovale(28, -336, 4.5), TRAIT),
        ]
    else:
        corps = [
            forme(
                lisse([(-84, 0), (-92, -120), (-50, -178), (50, -178), (92, -120), (84, 0)]),
                "#4a4258",
                ("#26203a", "b", 0.8),
                trait=FIN,
            ),
            forme(
                lisse([(-62, -220), (-56, -270), (0, -290), (56, -270), (62, -220), (0, -170)]),
                "#c98a52",
                ("#6d3f20", "b", 0.8),
                trait=FIN,
            ),
            *(
                forme(lisse([(s * 50, -268), (s * 84, -262), (s * 88, -204), (s * 64, -200)]), "#6d3f20", trait=FIN)
                for s in (-1, 1)
            ),
            forme(bloc(-26, -186, 52, 14, 5), "#d9483a", trait=(TRAIT, 4)),
        ]
    tabouret = forme(bloc(-52, 0, 104, 18, 8), "#a8572f", trait=FIN) + ligne(
        "M-34 18L-46 130M34 18L46 130M-42 80H42", "#6d3420", 10
    )
    return groupe(tabouret, *corps, t=f"translate({x} {y}) scale({k})")


def noren(x, y, l, n, h=118):
    p = l / n
    s = [ligne(f"M{x - 30} {y}H{x + l + 30}", "#8a5a36", 14)]
    poisson = "M-26 0Q-4-20 22 0Q-4 20-26 0ZM20 0l18-13v26z"
    for i in range(n):
        a = x + i * p
        s.append(
            forme(
                lisse(
                    [(a + 3, y), (a + p - 3, y), (a + p - 5, y + h), (a + p / 2, y + h + 7), (a + 6, y + h - 4)],
                    tension=0.25,
                ),
                "#c9362f",
                ("#6d1622", "b", 0.8),
                trait=FIN,
            )
        )
        s.append(
            groupe(
                forme(poisson, "#fff0d8"),
                forme(ovale(-14, -2, 3), "#c9362f"),
                t=f"translate({a + p / 2} {y + h * 0.55})",
            )
        )
    return "".join(s)


def soupe(plan):
    r = random.Random(6)
    pluie = "".join(
        ligne(poly([(x, y), (x - 10, y + 52)], ferme=False), "#9fb4d6", 3, opacity=0.4)
        for x, y in ((r.uniform(0, 1640), r.uniform(-40, 820)) for _ in range(110))
    )
    reflets = "".join(
        ligne([(x - l, y), (x + l, y + r.uniform(-3, 3))], c, r.uniform(4, 10), opacity=0.5)
        for x, y, l, c in (
            (r.gauss(800, 330), r.uniform(822, 900), r.uniform(20, 90), r.choice(("#ff9a4a", "#ffcf70", "#e8472f")))
            for _ in range(60)
        )
    )
    return "".join(
        [
            bandes(["#171a38", "#20264c", "#2a3560", "#364772"], -40, 700, creux=12, graine=6),
            *(immeuble(a, 830, b, c, "#2b2f57", "#1b1d3d", g, 0.22, trait=("#14152e", 5)) for g, (a, b, c) in enumerate(((-30, 250, 640), (220, 180, 470), (1180, 200, 520), (1370, 270, 700)))),
            forme(bloc(-40, 810, 1700, 140), "#23264a", ("#0f1026", "b", 0.8)),
            reflets,
            halo(800, 440, 760, "#ff9a4a", 0.5),
            # la roulotte
            forme(bloc(400, 300, 800, 330), "#ffd99a", ("#e0763a", "b", 0.8), trait=FIN),
            *(forme(bloc(a, 336, 70, 90, 6), c, ("#5b1a24", "b", 0.6), trait=(TRAIT, 4)) for a, c in ((430, "#d9a94e"), (1100, "#6da08a"))),
            *(forme(bloc(520 + i * 40, 372, 26, 54, 6), c, trait=(TRAIT, 4)) for i, c in enumerate(("#6da08a", "#d9728a", "#4f8fa6"))),
            ligne("M510 428H650M1086 428H1180M424 428H506", "#8a5a36", 9),
            chef(800, 516, 1.0),
            forme(bloc(380, 616, 840, 40, 6), "#a8572f", ("#5b2418", "b", 0.8), ("#ffc27a", "h", 0.6, 0.4), trait=FIN),
            forme(bloc(410, 656, 780, 150), "#7a3a26", ("#3a1620", "b", 0.9), trait=FIN),
            *(ligne(f"M{a} 660V802", "#5b2418", 4) for a in range(470, 1180, 72)),
            forme("M340 300L400 200H1200L1260 300Z", "#5b3a4a", ("#26203a", "b", 0.8), trait=FIN),
            *(ligne(poly([(400 + i * 80, 204), (340 + i * 92, 296)], ferme=False), "#3a2538", 5) for i in range(1, 10)),
            noren(420, 306, 760, 6, 96),
            lanterne(352, 420, 1.05),
            lanterne(1248, 420, 1.05),
            bol(640, 604, 0.86),
            bol(980, 604, 0.86),
            client(560, 740, 0.92, "chien"),
            client(1060, 740, 0.92, "heron"),
            pluie,
        ]
    )  # fmt: skip


def affiche_soupe():
    return "".join(
        [
            bandes(["#171a38", "#20264c", "#2a3560", "#364772"], -40, 700, l=800, creux=12, graine=6),
            *(
                immeuble(a, 900, b, c, "#2b2f57", "#1b1d3d", g, 0.22, trait=("#14152e", 5))
                for g, (a, b, c) in enumerate(((-30, 200, 760), (640, 200, 620)))
            ),
            halo(400, 500, 620, "#ff9a4a", 0.6),
            forme(bloc(120, 250, 560, 500), "#ffd99a", ("#e0763a", "b", 0.8), trait=FIN),
            chef(400, 520, 1.36),
            noren(130, 250, 540, 4, 126),
            lanterne(88, 420, 1.1),
            lanterne(712, 420, 1.1),
            forme(bloc(40, 780, 720, 48, 8), "#a8572f", ("#5b2418", "b", 0.8), ("#ffc27a", "h", 0.6, 0.4), trait=FIN),
            bol(400, 750, 1.3),
            forme(bloc(-40, 828, 900, 420), "#7a2330", ("#3a1020", "b", 0.8)),
            titre(["SOUPE", "DE MINUIT"], "#ffe3a0", bas=1118, maxi=190, serre=0.78),
        ]
    )


# ------------------------------------------------------------------ La Baleine des nuages
def baleine(x, y, k=1.0):
    dos, ventre, fonce = "#3f6a9a", "#e9e2d2", "#1f3560"
    corps = lisse(
        [
            (-520, 20),
            (-470, -110),
            (-300, -200),
            (-60, -216),
            (190, -150),
            (400, -60),
            (560, -70),
            (590, -30),
            (430, 30),
            (220, 120),
            (-60, 190),
            (-330, 176),
            (-480, 110),
        ]
    )
    ventre_ = lisse(
        [(-512, 44), (-300, 60), (-60, 70), (160, 70), (300, 60), (210, 126), (-60, 196), (-330, 182), (-480, 116)]
    )
    r = random.Random(3)
    return groupe(
        forme(lisse([(540, -46), (640, -150), (730, -190), (742, -130), (680, -60), (752, 10), (740, 60), (650, 30)]), dos, (fonce, "d", 0.8), trait=FIN),
        forme(corps, dos, (fonce, "b", 0.5, 0.6), ("#8fb4d9", "h", 0.7, 0.4), trait=FIN),
        groupe(
            forme(ventre_, ventre, ("#9aa6c0", "b", 0.8)),
            *(ligne([(-500 + i * 8, 70 + i * 19), (-300, 84 + i * 20), (-60, 90 + i * 19), (170, 76 + i * 14)], "#a9b2c6", 5) for i in range(6)),
            *(forme(ovale(r.uniform(-420, 380), r.uniform(-180, -20), r.uniform(4, 12)), "#cfe0ef") for _ in range(46)),
            dans=corps,
        ),
        ligne([(-512, 40), (-400, 58), (-300, 52)], TRAIT, 7),
        forme(ovale(-352, 8, 17, 15), "#fffaf0", trait=(TRAIT, 5)) + forme(ovale(-355, 9, 9), TRAIT),
        ligne([(-384, -16), (-352, -24), (-322, -10)], fonce, 6),
        forme(lisse([(-190, 120), (-90, 130), (-20, 260), (-40, 330), (-120, 280)]), dos, (fonce, "b", 0.8), trait=FIN),
        # sur son dos : un phare, trois maisons, un arbre
        forme(lisse([(-250, -196), (-160, -232), (20, -238), (110, -178), (-60, -204)]), "#5f8f4a", ("#2c4f33", "b", 0.8), trait=FIN),
        *(forme(bloc(a, -b, c, 46), d, ("#a8643f", "d", 0.6), trait=(TRAIT, 4)) + forme(poly([(a - 8, -b), (a + c / 2, -b - 34), (a + c + 8, -b)]), "#d9483a", trait=(TRAIT, 4)) + forme(bloc(a + c / 2 - 7, -b + 14, 14, 18), "#ffcf70") for a, b, c, d in ((-150, 272, 52, "#fff0d8"), (-90, 276, 46, "#f2c79a"), (-30, 270, 50, "#fff0d8"))),
        ligne("M50-230V-270", "#6d4423", 9) + forme(ovale(50, -296, 32, 34), "#6db45a", ("#2c4f33", "b", 0.8), trait=(TRAIT, 4)),
        *(halo(a, -250, 70, "#ffcf70", 0.5) for a in (-124, -66, -4)),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def baleine_des_nuages(plan):
    return "".join(
        [
            bandes(["#151a40", "#1f2960", "#33407f", "#5b5c9a", "#9a7fae", "#d99aa8"], -40, 820, creux=20, graine=5),
            etoiles(110, (0, 0, 1600, 520), "#fff3cf", 4),
            halo(1330, 190, 330, "#fff3cf", 0.5),
            forme(ovale(1330, 190, 84), "#fff3cf", ("#c9b48a", "b", 0.6)),
            cumulus(330, 640, 700, "#c7b6d6", "#5b5c9a", 4, 0.42),
            cumulus(1370, 680, 640, "#d9bcd0", "#6d649f", 9, 0.36),
            baleine(770, 380, 0.98),
            cumulus(840, 740, 760, "#e6c8d2", "#8a78ab", 2, 0.22),
            *(immeuble(a, 930, b, c, "#2a2f5e", "#1b1f45", g, 0.45, trait=None) for g, (a, b, c) in enumerate(((-20, 130, 180), (100, 170, 240), (290, 120, 160), (420, 200, 210), (640, 150, 140), (800, 180, 200), (1000, 120, 150), (1130, 190, 230), (1340, 130, 170), (1480, 160, 250)))),
            # au dernier étage, quelqu'un tend la main
            forme(bloc(300, 746, 100, 10), "#d9a94e"),
            groupe(forme(fuseau([(14, -74), (44, -112), (62, -150)], 13, 11, 9), "#e6ad84", trait=(TRAIT, 3)), forme(lisse([(-20, 0), (-20, -70), (20, -74), (24, 0)], tension=0.5), "#d9483a", trait=(TRAIT, 4)), forme(ovale(2, -94, 23), "#e6ad84", trait=(TRAIT, 4)), forme(lisse([(-22, -88), (-26, -114), (0, -124), (22, -112), (10, -104), (-10, -100)]), "#2a1f33"), t="translate(350 746) scale(1.05)"),
        ]
    )  # fmt: skip


def affiche_baleine():
    return "".join(
        [
            bandes(["#151a40", "#1f2960", "#33407f", "#5b5c9a", "#9a7fae", "#d99aa8"], -40, 980, l=800, creux=20, graine=5),
            etoiles(90, (0, 0, 800, 600), "#fff3cf"),
            halo(600, 170, 280, "#fff3cf", 0.5),
            forme(ovale(600, 170, 90), "#fff3cf", ("#c9b48a", "b", 0.6)),
            cumulus(180, 700, 560, "#c7b6d6", "#5b5c9a", 4, 0.5),
            groupe(baleine(0, 0, 0.62), t="translate(370 490) rotate(-12)"),
            cumulus(560, 840, 620, "#e6c8d2", "#8a78ab", 2, 0.4),
            *(immeuble(a, 960, b, c, "#2a2f5e", "#1b1f45", g, 0.45, trait=None) for g, (a, b, c) in enumerate(((-20, 130, 150), (110, 170, 200), (300, 140, 130), (450, 190, 180), (660, 170, 230)))),
            forme(bloc(-40, 930, 900, 320), "#1b1f45"),
            titre(["LA BALEINE", "DES NUAGES"], "#ffe3b8", bas=1118, maxi=150, serre=0.84),
        ]
    )  # fmt: skip


OEUVRES = [
    Oeuvre(jour_de_lessive, affiche_colosse, ((0, 0, 1600), (420, 120, 820))),
    Oeuvre(controleur, affiche_kitsune, ((0, 0, 1600), (380, 190, 820))),
    Oeuvre(cerfs_volants, affiche_cerfs_volants, ((0, 0, 1600), (330, 150, 860))),
    Oeuvre(soupe, affiche_soupe, ((0, 0, 1600), (440, 280, 720))),
    Oeuvre(baleine_des_nuages, affiche_baleine, ((0, 0, 1600), (180, 80, 900))),
]
