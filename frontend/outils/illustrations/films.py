"""Films : de grandes images larges, chacune dans la teinte de sa pellicule."""

import math
import random

from oeuvre import Oeuvre
from trait import (
    CHAUX, bandes, bloc, etoiles, faisceau, forme, fuseau, groupe, halo, le_long, lettres, ligne, lisse, nuage,
    ombre, ovale, poly, titre,
)  # fmt: skip

LARGE = 1600 / 669

# ------------------------------------------------------------------ Le Voyage dans la Lune (Georges Méliès, 1902)
NUIT, LUNE, CREUX = "#0f3440", "#f3dfae", "#b98a4e"


def obus(x, y, angle, k=1.0):
    corps = lisse(
        [(-150, -58), (-40, -66), (70, -58), (150, -26), (178, 0), (150, 26), (70, 58), (-40, 66), (-150, 58)]
    )
    return groupe(
        forme(corps, "#c9833f", ("#3d1d12", "b", 0.95, 0.75), ("#ffe3a0", "h", 0.7, 0.35)),
        forme(bloc(-168, -70, 40, 140, 8), "#7b3f22", ("#2a120c", "b", 0.9, 0.7)),
        *(ligne([(a, -62 + abs(a) * 0.02), (a + 7, 0), (a, 62 - abs(a) * 0.02)], "#5b2b19", 5) for a in (-88, 20, 92)),
        *(forme(ovale(a, b, 4), "#5b2b19") for a in (-108, 0, 40) for b in (-40, -14, 14, 40)),
        forme(ovale(-34, 0, 30), "#5b2b19"),
        forme(ovale(-34, 0, 22), "#ffd98a"),
        # l'astronome, son haut-de-forme et sa barbe
        forme("M-46 20q-2-16 12-16t12 16zM-41-2h14v-12h-14zM-46-3h24v4h-24z", "#17110e"),
        t=f"translate({x} {y}) rotate({angle}) scale({k})",
    )  # fmt: skip


def lune(x, y, r, plan):
    """Une vraie face de lune : des joues, un nez, et l'air de celle qui voit arriver quelque chose."""
    visage = [
        forme(ovale(0, 0, 100), LUNE, (CREUX, "bd", 0.62, 0.75), ("#fff7dc", "hg", 0.6, 0.4)),
        *(forme(ovale(a, b, c, c * 0.8, 20), "#e0c385", (CREUX, "hg", 0.8, 0.9)) for a, b, c in
          ((-70, -38, 9), (62, -58, 12), (78, 4, 8), (-48, 66, 10), (30, 80, 7), (-8, -84, 8), (70, 44, 6), (-84, 14, 6))),
        # joues et arcades
        ombre(ovale(-44, 24, 24, 18), "#c8703f", "b", 0.7),
        ombre(ovale(46, 26, 24, 18), "#c8703f", "b", 0.7),
    ]  # fmt: skip
    nez = lisse([(-6, -18), (-9, 6), (-19, 20), (-9, 28), (3, 27), (9, 20), (5, 8), (5, -12)])
    visage.append(forme(nez, "#ecd29a", (CREUX, "d", 0.9, 0.8)))
    if plan == 0:
        for a, s in ((-36, -1), (32, 1)):
            visage += [
                forme(lisse([(a - 20, -14), (a - 2, -28), (a + 19, -13), (a, -4)]), "#fffaf0"),
                forme(ovale(a - 9, -15, 8.5, 9.5), "#2a1a12"),
                forme(ovale(a - 12, -18, 2.6), "#fffaf0"),
                ligne([(a - 23, -13), (a - 2, -30), (a + 21, -12)], "#6d4524", 4),
                ligne([(a - 20, -40 - 6 * (s < 0)), (a, -50), (a + 20, -42 - 6 * (s > 0))], "#8c5d30", 7),
            ]
        visage += [
            forme(ovale(-2, 52, 15, 18), "#6b2a1c", ("#1d0b08", "b", 0.9, 0.8)),
            ligne(ovale(-2, 52, 17, 20), "#a8673a", 4),
        ]
    else:
        visage += [
            ligne([(12, -14), (32, -5), (54, -15)], "#6d4524", 6),
            ligne([(14, -4), (22, 0)], "#6d4524", 3),
            ligne([(-56, -36), (-38, -42), (-16, -32)], "#8c5d30", 7),
            ligne([(12, -40), (32, -50), (56, -46)], "#8c5d30", 7),
            ligne([(-34, 60), (-14, 50), (6, 58), (28, 49)], "#6b2a1c", 6),
            *(forme(lisse([(28 + a, 4 + b), (34 + a, 14 + b), (28 + a, 24 + b), (22 + a, 14 + b)]), "#fffaf0", ("#d9b46a", "b", 0.8)) for a, b in ((-66, 6), (-74, 30), (6, 2))),
        ]  # fmt: skip
    return groupe(*visage, t=f"translate({x} {y}) scale({r / 100})")


def toits_de_paris():
    r = random.Random(4)
    s = [
        forme("M-40 940V800L60 770H200L230 740H420L470 790H640L700 768H900L960 800H1180L1240 772H1640V940Z", "#0a2028")
    ]
    for x in range(20, 1600, 74):
        h = r.uniform(24, 60)
        y = 790 if 420 < x < 700 or x > 900 else 768
        s.append(forme(bloc(x, y - h, 20, h + 30), "#0a2028"))
        s.append(forme(bloc(x - 3, y - h - 5, 26, 7), "#17414c"))
    # les savants, leurs chapeaux pointus et leur grande lunette
    for x, k in ((560, 1.0), (612, 0.86), (664, 1.05), (730, 0.9)):
        s.append(groupe(forme("M-26 60Q-28 4 0-6Q28 4 26 60Z", "#061519"), forme(ovale(0, -14, 11), "#061519"),
                        forme("M-20-18L2-84L18-16Q0-26-20-18Z", "#061519"), forme(ovale(2, -84, 4), "#f0c35a"),
                        t=f"translate({x} 762) scale({k})"))  # fmt: skip
    return "".join(s)


def voyage(plan):
    ciel = bandes(["#0c2730", "#0f323d", "#154450", "#1d5661"], 0, 780, graine=6)
    if plan == 0:
        vol = [
            *(nuage(x, y, l, c, ("#a99a72", "b", 0.8, 0.8), graine=i, ventre=0.5)
              for i, (x, y, l, c) in enumerate(((250, 800, 240, "#8f8a6f"), (330, 700, 190, "#b7ab84"), (420, 610, 140, "#d6c697"), (500, 545, 90, "#eadcb0")))),
            obus(690, 440, -24, 0.92),
        ]  # fmt: skip
    else:
        vol = [obus(846, 346, 24, 0.8)]
    decor = [
        # le ciel est une toile de théâtre : les étoiles pendent à des fils
        *(ligne([(x, -20), (x, y)], "#3f7079", 2) + groupe(forme(etoile(26), "#f0c35a", ("#a8672a", "b", 0.8, 0.8)), t=f"translate({x} {y})")
          for x, y in ((150, 230), (360, 150), (560, 270), (1420, 250), (1500, 520))),
        ligne([(262, -20), (262, 340)], "#3f7079", 2),
        groupe(forme(ovale(0, 0, 42), "#cf8b4a", ("#6b2f1c", "b", 0.9, 0.8)), ligne(ovale(0, 0, 74, 18, -18), "#f3dfae", 8), t="translate(262 372)"),
        halo(1070, 440, 560, "#f3dfae", 0.55),
        lune(1070, 440, 290, plan),
        *vol,
        nuage(1230, 800, 460, "#2e6d76", ("#0f3440", "b", 0.9, 0.8), graine=9, ventre=0.3),
        ligne([(1240, 798), (1690, 798)], "#d8c793", 5),
        nuage(820, 830, 420, "#24606a", ("#0f3440", "b", 0.9, 0.8), graine=12, ventre=0.26),
        toits_de_paris(),
    ]  # fmt: skip
    return ciel + etoiles(90, (0, 100, 1600, 560), graine=3) + "".join(decor)


def etoile(r, branches=5, creux=0.45):
    p = []
    for i in range(branches * 2):
        a, q = math.pi * i / branches - math.pi / 2, r if i % 2 == 0 else r * creux
        p.append((q * math.cos(a), q * math.sin(a)))
    return poly(p)


def affiche_voyage():
    return "".join(
        [
            bandes(["#0c2730", "#0f323d", "#154450", "#1d5661"], 0, 1200, l=800, graine=2),
            etoiles(80, (0, 0, 800, 800)),
            halo(420, 420, 460, "#f3dfae", 0.6),
            lune(420, 430, 280, 1),
            obus(206, 340, 24, 0.78),
            nuage(-60, 880, 560, "#2e6d76", ("#0f3440", "b", 0.9), graine=9),
            nuage(420, 900, 520, "#24606a", ("#0f3440", "b", 0.9), graine=11),
            forme(bloc(-40, 880, 900, 400), "#0a2028"),
            titre(["LE VOYAGE", "DANS LA LUNE"], "#f3dfae", bas=1120, maxi=170),
        ]
    )


# ------------------------------------------------------------------ Nosferatu (F. W. Murnau, 1922)
MUR, SOIR = "#d9c98a", "#171610"


def griffe(x, y, angle, k=1.0, couleur=SOIR):
    """Une main trop longue : cinq doigts, cinq ongles."""
    doigts = [((0, 0), (46, -62), (120, -86), (176, -70)), ((8, 4), (80, -36), (168, -34), (226, -4)),
              ((6, 12), (86, 2), (166, 14), (214, 54)), ((0, 20), (66, 34), (124, 66), (150, 112)),
              ((-14, -6), (0, -70), (40, -118), (84, -128))]  # fmt: skip
    return groupe(
        forme(lisse([(-60, -26), (0, -36), (34, 0), (12, 38), (-50, 30)]), couleur),
        *(forme(fuseau(d, 36, 26, 20, 1), couleur) for d in doigts),
        t=f"translate({x} {y}) rotate({angle}) scale({k})",
    )


def comte(x, y, k=1.0, couleur=SOIR):
    """L'ombre du comte : le crâne, l'oreille en pointe, le nez, et le dos voûté."""
    tete = lisse([(-70, 90), (-96, 20), (-88, -60), (-30, -112), (44, -104), (84, -60), (96, -22), (128, 14), (138, 34),
                  (108, 42), (104, 58), (112, 72), (96, 82), (92, 108), (50, 118), (20, 150), (-40, 150)])  # fmt: skip
    oreille = lisse([(-30, 62), (-80, 34), (-176, -44), (-104, -30), (-40, -22), (-8, 26)])
    corps = lisse([(-40, 110), (30, 120), (96, 190), (124, 330), (116, 620), (110, 900), (-240, 900), (-236, 600), (-214, 330), (-170, 190)])  # fmt: skip
    return groupe(
        forme(corps, couleur), forme(tete, couleur), forme(oreille, couleur), t=f"translate({x} {y}) scale({k})"
    )


def escalier(y0, x0=-40, marches=13, l=128, h=36):
    d, x, y = f"M{x0} {y0 + 700}V{y0}", x0, y0
    for _ in range(marches):
        x, y = x + l, y - h
        d += f"H{x}V{y}"
    return d + f"H{x + 400}V{y0 + 700}Z", [(x0 + l * (i + 0.5), y0 - h * i) for i in range(marches + 1)]


def nosferatu(plan):
    marches, pieds = escalier(960)
    fenetre = poly([(520, 40), (1330, -30), (1420, 640), (600, 830)])
    grille = [
        ligne(poly([(792, 10), (884, 770)], ferme=False), "#a58f55", 16),
        ligne(poly([(1064, -14), (1160, 706)], ferme=False), "#a58f55", 16),
        ligne(poly([(540, 268), (1370, 170)], ferme=False), "#a58f55", 16),
        ligne(poly([(570, 520), (1400, 390)], ferme=False), "#a58f55", 16),
    ]
    porte = [
        forme(bloc(1370, 60, 250, 640), "#4d4122", ("#171610", "d", 0.9)),
        forme(bloc(1400, 96, 200, 640), "#37301a", ("#0d0c08", "b", 0.8)),
        forme(ovale(1424, 380, 13), "#e9d58e"),
    ]
    rampe = [ligne(poly([(x, y - 10), (x, y - 150)], ferme=False), "#0d0c08", 12) for x, y in pieds[:-1]]
    rampe.append(
        ligne(
            poly([(pieds[0][0] - 60, pieds[0][1] - 122), (pieds[-1][0], pieds[-1][1] - 152)], ferme=False),
            "#0d0c08",
            24,
        )
    )
    bras = fuseau([(760, 440), (900, 480), (1000, 400), (1070, 300)], 110, 76, 48, 34)
    bras2 = fuseau([(700, 500), (850, 610), (1000, 580), (1090, 500)], 110, 76, 46, 32)
    return "".join(
        [
            forme(bloc(-40, -40, 1700, 1000), "#5b5231", ("#171610", "g", 0.95, 0.6), ("#171610", "b", 0.7, 0.6)),
            forme(fenetre, MUR, ("#8f7a42", "bg", 0.7, 0.8)),
            *grille,
            *porte,
            groupe(
                comte(690, 270, 1.0),
                forme(bras, SOIR),
                griffe(1076, 292, -22, 0.95),
                forme(bras2, SOIR),
                griffe(1096, 492, -6, 0.9),
                opacity=0.93,
            ),
            forme(marches, "#28241a", ("#0d0c08", "b", 0.9)),
            *(ligne(poly([(x - 64, y), (x + 64, y)], ferme=False), "#8f7a42", 6) for x, y in pieds),
            *rampe,
        ]
    )


def affiche_nosferatu():
    return "".join(
        [
            forme(bloc(-40, -40, 900, 1300), "#5b5231", ("#171610", "g", 0.9, 0.6)),
            forme(poly([(110, 70), (720, 20), (760, 860), (170, 900)]), MUR, ("#8f7a42", "b", 0.7, 0.8)),
            ligne(poly([(410, 40), (460, 880)], ferme=False), "#a58f55", 14),
            ligne(poly([(130, 440), (740, 390)], ferme=False), "#a58f55", 14),
            comte(330, 330, 1.12),
            forme(fuseau([(380, 560), (520, 640), (600, 560), (610, 450)], 110, 80, 50, 40), SOIR),
            griffe(612, 440, -62, 0.96),
            forme(bloc(-40, 880, 900, 400), "#171610"),
            titre(["NOSFERATU"], "#e9d58e", bas=1050, maxi=220),
            lettres("une symphonie de l’horreur", 400, 1118, 52, "#a58f55", nom="Beiruti"),
        ]
    )


# ------------------------------------------------------------------ Vingt mille lieues sous les mers (1916)
def tentacule(points, e, couleur="#b8482e", dos="#6d1f22"):
    ventouses = [
        forme(ovale(x + e * 0.0, y, max(2.5, e * 0.16 * (1 - 0.8 * i / 11))), "#f2c39a", trait=("#7e2a22", 2))
        for i, (x, y, _) in enumerate(le_long(points, 12, 0.08, 0.92))
    ]
    return forme(fuseau(points, e, e * 0.72, e * 0.42, 4), couleur, (dos, "b", 0.9, 0.8)) + groupe(*ventouses)


def pieuvre(x, y, k=1.0):
    tete = lisse(
        [(-120, 90), (-168, -20), (-150, -170), (-60, -262), (40, -262), (134, -180), (160, -40), (120, 90), (0, 120)]
    )
    yeux = []
    for a in (-64, 62):
        yeux += [
            forme(ovale(a, 26, 40, 34), "#8f2c26"),
            forme(ovale(a, 28, 30, 25), "#ffd76a", ("#c8742a", "b", 0.8)),
            forme(bloc(a - 22, 22, 44, 11, 5), "#17110e"),
        ]
    return groupe(
        forme(tete, "#c9553a", ("#6d1f22", "bg", 0.95, 0.8), ("#f59a6a", "hd", 0.7, 0.4)),
        *(forme(ovale(a, b, c, c * 0.8), "#a83c2e") for a, b, c in ((-70, -150, 22), (-20, -200, 14), (60, -170, 18), (-96, -80, 13), (96, -100, 12), (20, -120, 10))),
        *yeux,
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def nautilus(x, y, k=1.0):
    coque = lisse(
        [
            (-430, 4),
            (-320, -48),
            (-120, -92),
            (120, -92),
            (310, -52),
            (420, 0),
            (310, 52),
            (120, 92),
            (-120, 92),
            (-320, 48),
        ]
    )
    crete = "M-250-66L-216-106L-190-78L-156-126L-128-86L-94-142L-64-92L-30-150L4-94L36-138L64-90L98-118L124-86Z"
    rivets = "".join(
        forme(ovale(a, s * (78 - abs(a) * 0.105 * (1 + abs(a) / 900)), 4), "#8fb0a4")
        for a in range(-300, 320, 44)
        for s in (-1, 1)
    )
    return groupe(
        forme("M392-14L500-96L470 0L500 96L392 14Z", "#2c5a58", ("#0a2a30", "b", 0.9)),
        forme(crete, "#2c5a58", ("#0a2a30", "b", 0.8)),
        forme(coque, "#4d8178", ("#0a2a30", "b", 0.95, 0.75), ("#bfe0c4", "h", 0.6, 0.3)),
        *(ligne([(a, -86 + abs(a) * 0.12), (a + 10, 0), (a, 86 - abs(a) * 0.12)], "#24504f", 4) for a in (-250, 130, 250)),
        rivets,
        forme(ovale(-60, -2, 66), "#24504f"),
        forme(ovale(-60, -2, 54), "#ffdf8e", ("#e08a35", "b", 0.8)),
        ligne("M-60-56V52M-114-2H-6", "#24504f", 7),
        # quelqu'un regarde, une main sur la vitre
        forme("M-92 50Q-90 6-66 2Q-40 6-36 50ZM-80-18a14 16 0 1 0 28 0a14 16 0 1 0-28 0Z", "#17110e"),
        *(forme(ovale(a, -2, 20), "#ffdf8e", trait=("#24504f", 7)) for a in (190, 72)),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def algue(x, h, couleur, sens=1):
    p = [(x + sens * 26 * math.sin(i * 1.1), 940 - h * i / 6) for i in range(7)]
    feuilles = [
        forme(fuseau([(a, b), (a + s * 40, b - 24), (a + s * 66, b - 66)], 6, 24, 1), couleur)
        for i, (a, b, _) in enumerate(le_long(p, 9, 0.1, 0.95))
        for s in ((-1, 1)[i % 2],)
    ]
    return forme(fuseau(p, 18, 12, 3), couleur) + "".join(feuilles)


def sous_les_mers(plan):
    r = random.Random(8)
    bulles = "".join(
        ligne(ovale(r.uniform(60, 1500), r.uniform(140, 780), r.uniform(4, 15)), "#a9dcd0", 3, opacity=0.6)
        for _ in range(34)
    )
    derriere = [
        ([(1130, 420), (1000, 300), (820, 210), (640, 230), (560, 330)], 78),
        ([(1290, 430), (1450, 330), (1560, 200), (1500, 110), (1420, 150)], 80),
        ([(1270, 500), (1430, 560), (1540, 700), (1470, 800), (1380, 760)], 84),
    ]
    devant = [
        ([(1120, 480), (1010, 560), (860, 640), (700, 640), (620, 560), (660, 480)], 86),
        ([(1170, 520), (1120, 660), (1000, 780), (840, 800), (760, 730)], 80),
        ([(1100, 440), (960, 420), (850, 330), (800, 250), (860, 190), (920, 230)], 70),
    ]
    return "".join(
        [
            bandes(["#5fb3a4", "#3f968f", "#267a7c", "#165f69", "#0d4654", "#09323f"], -60, 860, creux=34, graine=4),
            *(faisceau([(a, -40), (a + 90, -40), (a + 30 + b, 760), (a - 260 + b, 760)], "#d9f5dc", 0.28) for a, b in ((330, -40), (620, 0), (1000, 60), (1380, 120))),
            # un banc de poissons s'écarte
            *(groupe(forme("M-22 0Q-4-14 20 0Q-4 14-22 0ZM18 0l16-11v22z", "#0f5560"), t=f"translate({a} {b}) scale({k})")
              for a, b, k in ((180, 250, 1), (240, 220, 0.8), (260, 280, 1.1), (320, 246, 0.9), (150, 310, 0.8), (380, 290, 0.7), (330, 200, 0.7), (90, 262, 0.9))),
            forme("M-40 940V770Q160 720 330 780T720 800T1100 770T1640 790V940Z", "#0a3a48", ("#062029", "b", 0.9)),
            *(tentacule(p, e, "#a03a2c") for p, e in derriere),
            pieuvre(1210, 440, 1.0),
            faisceau([(282, 464), (282, 478), (-60, 700), (-60, 270)], "#fff1b8", 0.8),
            nautilus(640, 470, 0.86),
            *(tentacule(p, e) for p, e in devant),
            bulles,
            forme("M-40 940V840Q260 800 520 850T1080 840T1640 860V940Z", "#072a35"),
            *(algue(x, h, "#0b4a4a", s) for x, h, s in ((40, 420, 1), (120, 300, -1), (1440, 190, 1), (1580, 260, -1))),
        ]
    )  # fmt: skip


def affiche_sous_les_mers():
    bras = [
        ([(330, 420), (170, 470), (70, 620), (110, 780), (220, 800)], 80),
        ([(480, 420), (640, 470), (740, 620), (700, 790), (590, 810)], 80),
        ([(350, 460), (280, 600), (300, 720), (420, 760), (520, 720)], 74),
        ([(460, 470), (560, 590), (600, 700), (560, 800)], 70),
        ([(320, 360), (160, 320), (70, 200), (130, 90), (220, 120)], 66),
        ([(490, 360), (650, 320), (740, 200), (690, 80), (600, 110)], 66),
    ]
    return "".join(
        [
            bandes(["#5fb3a4", "#3f968f", "#267a7c", "#165f69", "#0d4654", "#09323f"], -60, 1100, l=800, graine=5),
            *(faisceau([(a, -40), (a + 70, -40), (a + 20, 900), (a - 160, 900)], "#d9f5dc", 0.28) for a in (240, 460, 700)),
            *(tentacule(p, e, "#a03a2c") for p, e in bras[4:]),
            pieuvre(405, 330, 0.92),
            faisceau([(202, 660), (202, 668), (-60, 830), (-60, 510)], "#fff1b8", 0.8),
            nautilus(420, 664, 0.52),
            *(tentacule(p, e) for p, e in bras[:4]),
            forme("M-40 1240V900Q200 860 420 900T860 890V1240Z", "#072a35"),
            titre(["VINGT MILLE LIEUES", "SOUS LES MERS"], "#ffdf8e", bas=1120, maxi=150, serre=0.84),
        ]
    )  # fmt: skip


# ------------------------------------------------------------------ L'Homme qui repassait la mer (inventé)
MER = ("#0f7f8c", "#0b6472", "#dff0dc")


def vagues(zone, pas=92):
    """La mer froissée : des rangs d'écailles, comme sur une estampe."""
    x0, y0, x1, y1 = zone
    s, rang, y = [], 0, y0
    while y < y1:
        for x in range(int(x0 - pas), int(x1 + pas), pas):
            cx = x + (rang % 2) * pas / 2
            for r, c in (
                (0.5, MER[2]),
                (0.45, MER[0]),
                (0.34, MER[2]),
                (0.29, "#1a93a0"),
                (0.17, MER[2]),
                (0.12, MER[1]),
            ):
                s.append(
                    f'<ellipse cx="{cx}" cy="{y + pas * 0.5:.0f}" rx="{r * pas:.1f}" ry="{r * pas:.1f}" fill="{c}"/>'
                )
        rang, y = rang + 1, y + pas * 0.27
    return "".join(s)


def fer(x, y, k=1.0):
    semelle = "M-250 60Q-200-70 40-78H236Q252-78 252-60V60Z"
    poignee = fuseau([(-70, -70), (-84, -150), (-10, -196), (100, -196), (172, -150), (160, -70)], 28, 24, 24, 28)
    return groupe(
        forme(poignee, "#23282b", ("#0b0d0e", "b", 0.8)),
        forme(
            fuseau([(-34, -196), (44, -208), (126, -196)], 44, 50, 44),
            "#b9572f",
            ("#5e2214", "b", 0.9),
            ("#ffb27a", "h", 0.7, 0.4),
        ),
        forme(semelle, "#4a5458", ("#1a1f22", "b", 0.95, 0.8), ("#c4d3d2", "h", 0.7, 0.35)),
        forme("M-262 60H254V84H-270Q-272 70-262 60Z", "#e6e2d3", ("#87908d", "b", 0.8)),
        *(forme(ovale(a, 6, 11), "#1a1f22") + forme(ovale(a, 4, 5), "#ff9d4a") for a in (-120, -60, 0, 60, 120, 180)),
        t=f"translate({x} {y}) scale({k})",
    )


def repasseur(x, y, k=1.0):
    """En maillot de corps, les bretelles sur les hanches, penché sur l'ouvrage."""
    peau, pantalon = "#c98c5e", "#3b3140"
    return groupe(
        forme(fuseau([(66, -6), (84, 96), (120, 190), (134, 268)], 84, 66, 50, 40), "#2c2431"),
        forme(fuseau([(40, -6), (14, 96), (30, 190), (22, 268)], 92, 72, 54, 42), pantalon, ("#17110e", "d", 0.8)),
        forme(lisse([(-14, 262), (44, 260), (46, 286), (-34, 286)]), "#17110e"),
        forme(lisse([(104, 262), (160, 260), (162, 286), (84, 286)]), "#17110e"),
        forme(lisse([(0, 10), (-32, -90), (-40, -190), (14, -216), (76, -176), (106, -80), (100, 16)]), CHAUX, ("#b9a98a", "d", 0.8)),
        ligne([(92, 10), (128, 60), (96, 84)], "#8c3426", 9),
        forme(fuseau([(8, -188), (-52, -122), (-118, -84), (-196, -70)], 54, 46, 38, 32), peau, ("#a06a42", "b", 0.8)),
        forme(ovale(-200, -70, 22, 18), peau),
        # la tête, la moustache, la casquette
        forme(fuseau([(-4, -196), (-18, -236)], 46, 44), "#b87b4e"),
        forme(lisse([(-60, -262), (-52, -306), (-8, -318), (30, -290), (26, -246), (-6, -222), (-44, -228)]), peau, ("#a06a42", "d", 0.7)),
        forme(lisse([(-56, -272), (-76, -254), (-56, -250)]), peau),
        forme(fuseau([(-66, -244), (-46, -240), (-30, -246)], 4, 13, 4), "#2a1a12"),
        forme("M-84-290Q-60-352-4-350Q48-346 42-292Q0-306-84-290Z", "#255580", ("#0d2c4a", "d", 0.9)),
        forme(ovale(18, -262, 9, 12), "#b87b4e"),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def repassait(plan):
    lisse_ = "M560 470H1660V940H470Q640 700 560 470Z"
    return "".join(
        [
            bandes(["#f7c9a4", "#f9d6ae", "#fbe3bd", "#fdeecd"], 0, 470, creux=20, graine=3),
            forme(ovale(1200, 300, 96), "#e9603c", ("#b83a26", "b", 0.8)),
            nuage(120, 330, 380, "#fff6e0", ("#e9a88a", "b", 0.7, 0.7), graine=5),
            nuage(1290, 250, 250, "#fff6e0", ("#e9a88a", "b", 0.7, 0.7), graine=8, ventre=0.26),
            # la mer de demain, déjà pliée, rangée au phare
            forme(bloc(1390, 408, 200, 70), "#7a6250"),
            forme("M1440 410L1452 250H1508L1520 410Z", CHAUX, ("#a58f76", "d", 0.8)),
            *(groupe(forme(bloc(1440, y, 90, 26), "#8c3426"), dans="M1440 410L1452 250H1508L1520 410Z") for y in (292, 356)),
            forme(bloc(1452, 214, 56, 38), "#ffdf8e", trait=("#23282b", 5)),
            forme("M1444 216L1480 180L1516 216Z", "#8c3426"),
            groupe(vagues((-60, 440, 900, 940)), dans="M-40 470H900V940H-40Z"),
            forme(lisse_, "#58b8b4", ("#1c8791", "b", 0.8, 0.9), ("#c8ebdc", "h", 0.8, 0.5)),
            # les plis bien marqués
            *(ligne(poly([(a, 474), (b, 930)], ferme=False), "#8ed3c8", 5) for a, b in ((900, 960), (1190, 1330), (1470, 1690))),
            *(ligne(poly([(a, c), (1640, c)], ferme=False), "#8ed3c8", 4) for a, c in ((640, 570), (620, 712))),
            # la vapeur
            *(ligne([(a, 520), (a - 26, 470), (a + 16, 420), (a - 18, 360), (a + 10, 310)], "#fff6e0", 11, opacity=0.75) for a in (420, 480, 546)),
            fer(640, 590, 0.86),
            repasseur(940, 548, 0.92),
            # un poisson passé au fer, tout surpris
            groupe(forme(bloc(-70, -8, 116, 15, 7), "#e9603c"), forme("M40-6L82-26V24L40 7Z", "#e9603c"), forme(ovale(-46, -1, 5), "#17110e"), t="translate(1290 668)"),
        ]
    )  # fmt: skip


def affiche_repassait():
    return "".join(
        [
            bandes(["#f7c9a4", "#f9d6ae", "#fbe3bd", "#fdeecd"], 0, 620, l=800, graine=3),
            forme(ovale(560, 230, 120), "#e9603c", ("#b83a26", "b", 0.8)),
            nuage(20, 230, 300, "#fff6e0", ("#e9a88a", "b", 0.7, 0.7), graine=5),
            groupe(vagues((-60, 560, 560, 1240)), dans="M-40 590H600V1240H-40Z"),
            forme(
                "M260 590H860V1240H210Q380 900 260 590Z", "#58b8b4", ("#1c8791", "b", 0.8), ("#c8ebdc", "h", 0.8, 0.5)
            ),
            fer(300, 730, 0.78),
            repasseur(560, 670, 0.96),
            forme(bloc(-40, 940, 900, 300), "#0b6472"),
            titre(["L’HOMME QUI", "REPASSAIT LA MER"], "#fdeecd", bas=1120, maxi=130, serre=0.84),
        ]
    )


# ------------------------------------------------------------------ Le Taxi aux citrons (inventé)
def citron(x, y, angle=0, k=1.0):
    d = lisse([(-34, 0), (-24, -16), (0, -23), (24, -16), (36, -2), (24, 16), (0, 23), (-24, 16)])
    return groupe(
        forme(d, "#ffd23f", ("#c77b16", "b", 0.9, 0.7), ("#fff3a8", "h", 0.7, 0.4)),
        t=f"translate({x} {y}) rotate({angle}) scale({k})",
    )


def taxi(x, y, k=1.0):
    """Une vieille berline de taxi, de profil, chargée jusqu'au ciel."""
    caisse = "M12-62Q4-112 24-132Q60-150 196-160L262-240Q278-256 306-256H446Q474-256 494-238L566-166Q660-160 686-146Q704-130 700-62Z"
    vitres = ["M222-160L276-226Q284-234 300-234H338V-160Z", "M354-234H440Q458-234 470-222L524-160H354Z"]
    galerie = [ligne(poly([(270, -268), (500, -268)], ferme=False), "#23282b", 8)]
    galerie += [ligne(poly([(a, -268), (a, -250)], ferme=False), "#23282b", 6) for a in (290, 385, 480)]
    caisses = []
    r = random.Random(3)
    for rang, (a, n) in enumerate(((264, 3), (300, 2))):
        for i in range(n):
            cx, cy = a + i * 84, -340 - rang * 70
            caisses += [citron(cx + 12 + j * 20, cy + 4 - (j % 2) * 9, r.uniform(-50, 50), 0.62) for j in range(4)]
            caisses += [
                forme(bloc(cx, cy + 6, 80, 62), "#a86d3a", ("#5b3118", "b", 0.8)),
                ligne(f"M{cx + 4} {cy + 26}h72M{cx + 4} {cy + 46}h72", "#6d3f20", 5),
            ]
    roues = [
        forme(ovale(a, -56, 54), "#23211f")
        + forme(ovale(a, -56, 29), "#d8cbb0", ("#6d6250", "b", 0.8))
        + forme(ovale(a, -56, 9), "#23211f")
        for a in (150, 566)
    ]
    return groupe(
        forme(ovale(356, 2, 400, 20), "#3b1d14", opacity=0.45),
        *caisses,
        *galerie,
        ligne("M262-262Q300-450 380-452T500-262", "#23282b", 5),
        forme(caisse, "#f2b322", ("#a4541a", "b", 0.9, 0.6), ("#fff0a0", "h", 0.6, 0.3)),
        forme("M12-62Q9-88 13-108H698Q704-90 700-62Z", "#8c3426", ("#4a150f", "b", 0.8)),
        *(forme(v, "#2b4a55", ("#9fd0cd", "hg", 0.8, 0.6)) for v in vitres),
        # le chauffeur, coude à la portière, et la chèvre qui voyage derrière
        forme("M262-160Q262-190 280-194Q272-222 292-224Q312-222 304-194Q326-188 328-160Z", "#17110e"),
        forme("M400-160L404-190Q396-206 412-212L406-230L420-216L432-232L432-212L456-196Q456-186 440-184L444-160Z", CHAUX),
        ligne("M346-240V-70M530-160V-70", "#a4541a", 4),
        forme(bloc(362, -142, 34, 8, 4), "#6d3f20"),
        forme(bloc(226, -142, 34, 8, 4), "#6d3f20"),
        forme(ovale(26, -118, 13, 15), "#fff3c4", trait=("#6d3f20", 4)),
        forme(bloc(330, -284, 62, 24, 5), CHAUX, trait=("#23282b", 4)),
        lettres("TAXI", 361, -265, 22, "#8c3426"),
        *roues,
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def figuier(x, y, k=1.0):
    raquettes = [
        (0, -60, 34, 62, 0),
        (-46, -150, 28, 48, -28),
        (40, -146, 30, 52, 24),
        (-6, -196, 27, 46, 4),
        (-84, -216, 22, 38, -40),
        (78, -224, 24, 40, 30),
    ]
    s = [forme(ovale(a, b, c, d, r), "#4f7d4a", ("#1f4034", "bd", 0.9, 0.8)) for a, b, c, d, r in raquettes]
    s += [
        forme(ovale(a, b, 9, 13), "#d9483a")
        for a, b in ((-96, -256), (-70, -258), (92, -266), (70, -262), (0, -246), (58, -196))
    ]
    return groupe(*s, t=f"translate({x} {y}) scale({k})")


def route_du_sud(plan):
    return "".join(
        [
            bandes(["#2f9aa3", "#58b3ac", "#8fcbb3", "#cfe0b6", "#f6e2ae"], -60, 560, creux=22, graine=7),
            forme(ovale(1220, 330, 120), "#fff0b8"),
            forme("M-40 600L90 470L170 520L330 360L450 470L560 400L720 560L900 470L1040 560L1220 440L1330 520L1480 410L1640 520V640H-40Z", "#c2653f", ("#7a2f2a", "g", 0.85, 0.7)),
            forme("M-40 640L140 560L300 610L470 540L640 620L860 570L1100 620L1330 560L1640 620V700H-40Z", "#a5492f", ("#5e2024", "b", 0.8)),
            forme("M-40 640Q400 600 800 628T1640 626V940H-40Z", "#e3a457", ("#b0602f", "b", 0.8, 0.8)),
            # un village blanc, deux palmiers, au pied de la montagne
            *(forme(bloc(a, b, c, 640 - b), "#fbeed2", ("#c99b73", "d", 0.8)) for a, b, c in ((1130, 596, 44), (1170, 580, 34), (1200, 600, 52), (1248, 588, 30))),
            forme("M1170 580a17 17 0 0 1 34 0Z", "#fbeed2"),
            *(ligne([(a, 640), (a + 5, 600), (a + 2, b)], "#5a3a24", 6) + "".join(ligne([(a + 2, b), (a + 2 + 20 * c, b - 10 + 4 * abs(c)), (a + 2 + 34 * c, b + 12)], "#2f5d49", 6) for c in (-1, -0.5, 0.4, 1)) for a, b in ((1100, 548), (1300, 556))),
            forme("M-40 760Q500 716 1000 742T1640 730V838Q1100 850 600 846T-40 880Z", "#6d5a5e", ("#3d2c33", "b", 0.8)),
            *(ligne([(a, 806 - a * 0.012), (a + 92, 804 - a * 0.012)], "#f6e2ae", 8) for a in range(-10, 1600, 190)),
            # la poussière, et les citrons qu'on sème
            *(nuage(a, b, c, "#f3cf93", ("#c98a4e", "b", 0.7, 0.8), graine=i, ventre=0.42, opacity=0.92) for i, (a, b, c) in enumerate(((1180, 800, 210), (1330, 806, 260), (1500, 800, 200)))),
            *(citron(a, b, c, d) for a, b, c, d in ((1168, 700, 24, 0.9), (1262, 776, -30, 1.0), (1420, 812, 60, 1.05), (1120, 600, 100, 0.8))),
            taxi(440, 806, 1.0),
            figuier(150, 860, 1.05),
            figuier(1560, 900, 0.8),
        ]
    )  # fmt: skip


def affiche_taxi():
    return "".join(
        [
            bandes(["#2f9aa3", "#58b3ac", "#8fcbb3", "#cfe0b6", "#f6e2ae"], -60, 700, l=800, graine=7),
            forme(ovale(400, 420, 210), "#fff0b8"),
            forme(
                "M-40 760L120 560L230 650L380 500L520 640L640 540L860 720V900H-40Z",
                "#c2653f",
                ("#7a2f2a", "g", 0.85, 0.7),
            ),
            forme("M-40 760Q400 700 860 750V1240H-40Z", "#e3a457", ("#b0602f", "b", 0.8, 0.8)),
            forme("M-40 850Q400 800 860 846V930H-40Z", "#6d5a5e", ("#3d2c33", "b", 0.8)),
            taxi(76, 900, 0.92),
            citron(700, 640, 30, 0.9),
            forme(bloc(-40, 940, 900, 300), "#8c3426"),
            titre(["LE TAXI", "AUX CITRONS"], "#ffd23f", bas=1128, maxi=122, serre=0.84),
        ]
    )


BANDE = (0, 115, 1600)
OEUVRES = [
    Oeuvre(voyage, affiche_voyage, (BANDE, (560, 190, 1060)), LARGE),
    Oeuvre(nosferatu, affiche_nosferatu, (BANDE, (820, 130, 800)), LARGE),
    Oeuvre(sous_les_mers, affiche_sous_les_mers, (BANDE, (860, 220, 740)), LARGE),
    Oeuvre(repassait, affiche_repassait, (BANDE, (560, 200, 900)), LARGE),
    Oeuvre(route_du_sud, affiche_taxi, (BANDE, (380, 330, 860)), LARGE),
]
