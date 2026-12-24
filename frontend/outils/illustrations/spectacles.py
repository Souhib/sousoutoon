"""Spectacles : une salle dans le noir, et ce que la lumière va chercher."""

import math
import random

from oeuvre import Oeuvre
from trait import (
    CHAUX, bandes, bloc, etoiles, faisceau, forme, fuseau, groupe, halo, le_long, lettres, ligne, lisse, ovale, poly, titre,
)  # fmt: skip

NOIR = "#140c10"


def rideau(x0, x1, couleur, fonce, bas=900, retrousse=0):
    """Un pan de velours ; `retrousse` le tire vers le bord, noué d'une embrasse."""
    n = max(3, int(abs(x1 - x0) / 46))
    sens = 1 if x1 > x0 else -1
    s = []
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        ta, tb = (x0 + (v - x0) * (1 - retrousse) for v in (a, b))
        d = f"M{a} -40H{b}C{b} 260 {tb} 380 {tb} 560S{b - sens * 10} 780 {b - sens * 6} {bas}H{a}C{a} 780 {ta} 700 {ta} 560S{a} 260 {a} -40Z"
        s.append(forme(d, couleur, (fonce, "d" if sens > 0 else "g", 0.95, 0.85)))
    if retrousse:
        larg = (x1 - x0) * (1 - retrousse)
        s.append(ligne([(x0 - sens * 10, 548), (x0 + larg / 2, 576), (x0 + larg + sens * 8, 552)], "#d9a94e", 15))
    return "".join(s)


def lambrequin(l, couleur, fonce, h=110, pas=200):
    s = []
    for i in range(int(l / pas) + 1):
        x = i * pas - pas * 0.1
        s.append(
            forme(
                f"M{x} -40V{h * 0.5}Q{x + pas / 2} {h * 1.5} {x + pas} {h * 0.5}V-40Z", couleur, (fonce, "b", 0.6, 0.6)
            )
        )
        s += [
            ligne([(x + 8, h * 0.5 - 4 + j * 0), (x + pas / 2, h - j * 24), (x + pas - 8, h * 0.5 - 4)], fonce, 4)
            for j in (1, 2, 3)
        ]
        s.append(ligne([(x, h * 0.5), (x + pas / 2, h), (x + pas, h * 0.5)], "#d9a94e", 9))
        s.append(
            forme(
                poly([(x - 9, h * 0.5), (x + 9, h * 0.5), (x + 14, h * 0.5 + 54), (x - 14, h * 0.5 + 54)]),
                "#d9a94e",
                ("#7a4a1c", "b", 0.8),
            )
        )
    return "".join(s)


def plancher(y, couleur, fonce, l=1600, bas=940):
    s = [forme(bloc(-40, y, l + 80, bas - y + 300), couleur, (fonce, "b", 0.8, 0.9))]
    s += [
        ligne(poly([(l / 2 + (x - l / 2) * 0.72, y), (l / 2 + (x - l / 2) * 1.35, bas)], ferme=False), fonce, 4)
        for x in range(-300, l + 301, 96)
    ]
    return "".join(s)


def public(y, l=1600, graine=4, couleur=NOIR, n=17):
    """Les têtes du premier rang, une par une : un chignon, un crâne, un chapeau qu'on n'a pas voulu ôter."""
    r = random.Random(graine)
    s = [forme(bloc(-40, y + 40, l + 80, 400), couleur)]
    for i in range(n):
        x, k = (i + 0.5) * l / n + r.uniform(-12, 12), r.uniform(0.85, 1.12)
        yy = y + r.uniform(-8, 22)
        s.append(
            forme(
                f"M{x - 52 * k} {yy + 90}Q{x - 50 * k} {yy + 34} {x - 16 * k} {yy + 26}H{x + 16 * k}Q{x + 50 * k} {yy + 34} {x + 52 * k} {yy + 90}Z",
                couleur,
            )
        )
        s.append(forme(ovale(round(x), round(yy), 25 * k, 30 * k), couleur))
        genre = i % 6
        if genre == 1:
            s.append(forme(ovale(round(x), round(yy - 36 * k), 14 * k), couleur))
        elif genre == 3:
            s.append(
                forme(
                    lisse(
                        [
                            (x - 34 * k, yy + 16),
                            (x - 36 * k, yy - 24),
                            (x, yy - 42 * k),
                            (x + 36 * k, yy - 24),
                            (x + 34 * k, yy + 16),
                        ]
                    ),
                    couleur,
                )
            )
        elif genre == 5:
            s.append(
                forme(
                    f"M{x - 42 * k} {yy - 12}H{x + 42 * k}L{x + 26 * k} {yy - 20}V{yy - 46 * k}H{x - 26 * k}V{yy - 20}Z",
                    couleur,
                )
            )
    return "".join(s)


# ------------------------------------------------------------------ Cyrano de Bergerac (Edmond Rostand)
def cyrano(x, y, k=1.0):
    """Le nez d'abord, le panache ensuite."""
    n, r = "#1b1220", "#a8322f"
    return groupe(
        forme(fuseau([(-14, -190), (-24, -100), (-20, 0)], 60, 44, 32), n) + forme(fuseau([(22, -190), (54, -96), (60, 0)], 60, 44, 32), n),
        *(forme(lisse([(a - 24, -74), (a + 22, -74), (a + 18, -14), (a + 46, -4), (a + 46, 8), (a - 20, 8)], tension=0.5), "#3a2420", (n, "b", 0.8)) for a in (-20, 60)),
        ligne([(-6, -200), (-110, -120), (-190, -96)], "#c9c2b0", 7) + forme(ovale(-6, -200, 17, 12, 30), "#d9a94e"),
        forme(lisse([(-20, -400), (-90, -330), (-150, -190), (-170, -60), (-60, -80), (30, -110), (60, -240), (40, -390)]), r, ("#4a0f18", "bg", 0.95, 0.9)),
        forme(lisse([(-40, -390), (30, -394), (66, -300), (56, -180), (-34, -178), (-50, -290)]), "#5b4a3a", (n, "g", 0.9, 0.8)),
        forme(fuseau([(26, -366), (90, -330), (160, -400), (206, -440)], 46, 40, 30, 22), "#5b4a3a", (n, "b", 0.8)),
        forme(ovale(212, -446, 16, 14), "#e0a878"),
        forme(poly([(214, -500), (268, -476), (238, -420), (186, -444)]), CHAUX, ("#b9a98a", "b", 0.7)) + ligne([(214, -480), (246, -466)], "#7a4a3a", 4) + ligne([(206, -464), (236, -450)], "#7a4a3a", 4),
        forme(lisse([(-60, -400), (0, -424), (62, -396), (46, -372), (0, -384), (-44, -374)]), CHAUX, ("#b9a98a", "b", 0.7)),
        # le profil
        forme(lisse([(-38, -410), (-44, -470), (-10, -500), (34, -492), (44, -470), (118, -446), (122, -434), (52, -428), (50, -414), (28, -396), (-6, -392)]), "#e0a878", ("#b87850", "bg", 0.8, 0.8)),
        forme(fuseau([(48, -424), (72, -428), (90, -444)], 11, 8, 2), "#2a1a16") + forme(poly([(26, -404), (44, -406), (36, -380)]), "#2a1a16"),
        forme(ovale(30, -462, 4, 5), "#2a1a16") + ligne([(18, -476), (40, -478)], "#2a1a16", 6),
        forme(lisse([(-46, -484), (-54, -430), (-40, -396), (-20, -420), (-22, -470)]), "#2a1a16"),
        forme(lisse([(-104, -470), (-50, -500), (0, -508), (60, -498), (112, -506), (70, -478), (0, -482), (-60, -470)]), n),
        forme(lisse([(-44, -496), (-34, -550), (10, -562), (44, -544), (48, -498)]), n),
        forme(fuseau([(-30, -520), (-110, -590), (-210, -580), (-270, -510)], 18, 50, 46, 2), CHAUX, ("#c98a7a", "b", 0.8)),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def balcon(x, y, k=1.0):
    r = random.Random(6)
    lierre = "".join(
        forme(
            ovale(
                r.uniform(-190, -110) + (j > 60) * r.uniform(0, 300),
                r.uniform(-30, 480) if j <= 60 else r.uniform(20, 70),
                15,
                11,
                r.uniform(-60, 60),
            ),
            r.choice(("#3f7d4d", "#2f5d49", "#5f8f4a")),
        )
        for j in range(96)
    )
    roxane = groupe(
        forme(lisse([(-70, 0), (-58, -110), (-26, -160), (26, -160), (58, -110), (70, 0)]), "#f2d9a0", ("#c4722a", "b", 0.8)),
        forme(fuseau([(-34, -140), (-76, -90), (-90, -26)], 28, 24, 18), "#eab98e", ("#a8643f", "b", 0.6)),
        forme(fuseau([(0, -170), (0, -150)], 24, 28), "#d99a6c"),
        forme(ovale(-4, -202, 32, 37), "#eab98e", ("#a8643f", "d", 0.6)),
        forme(lisse([(-28, -216), (-22, -250), (10, -256), (40, -230), (46, -176), (30, -150), (24, -200), (0, -226)]), "#6d2f1f"),
        *(ligne([(a, -200), (a + 9, -196)], "#2a1a16", 5) for a in (-26, -8)) , ligne([(-22, -180), (-12, -178)], "#a8322f", 6),
        t="translate(24 0)",
    )  # fmt: skip
    return groupe(
        forme(bloc(-150, -330, 460, 860), "#8f86a0", ("#3a3350", "d", 0.9), ("#3a3350", "b", 0.7)),
        *(ligne(f"M{a} {b}h54", "#5d5673", 4) for a, b in ((-130, 200), (40, 260), (180, 180), (-60, 360), (120, 420), (200, 320), (-120, 440), (220, 60), (-130, -240), (210, -200))),
        forme("M-90 0V-190Q-86-280 20-286Q126-280 130-190V0Z", "#ffcf70", ("#e0763a", "b", 0.8)),
        ligne("M-90 0V-190Q-86-280 20-286Q126-280 130-190V0", "#d9cfc0", 17),
        roxane,
        *(forme(f"M{a} 0Q{a - 14} 44 {a - 2} 70V92H{a + 18}V70Q{a + 30} 44 {a + 16} 0Z", "#d9cfc0", ("#5d5673", "d", 0.8)) for a in range(-150, 200, 48)),
        forme(bloc(-180, -16, 400, 22, 5), "#eee4d2", ("#5d5673", "b", 0.6)) + forme(bloc(-190, 88, 420, 34, 5), "#d9cfc0", ("#3a3350", "b", 0.9)),
        lierre,
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def scene_cyrano(plan):
    return "".join(
        [
            bandes(["#1a2350", "#24316a", "#33458a", "#4a5fa3"], -40, 720, creux=16, graine=7),
            etoiles(70, (200, 40, 1200, 480), "#fff3cf"),
            halo(560, 260, 380, "#fff3cf", 0.6),
            forme(ovale(560, 260, 100), "#fff3cf", ("#c9b48a", "bd", 0.7)),
            # la lune tient à un fil : on est au théâtre
            ligne("M560-20V160", "#8f98c4", 3),
            forme("M-40 700V560Q90 500 200 560T420 540Q520 480 620 560T860 590V700Z", "#1f4a4a", ("#0f2430", "b", 0.8)),
            plancher(700, "#a8683f", "#4a2418"),
            forme(ovale(660, 764, 300, 44), "#ffe3a0", opacity=0.35),
            balcon(1130, 420, 1.0),
            faisceau([(300, -60), (360, -60), (900, 780), (460, 780)], "#fff3cf", 0.5),
            cyrano(650, 764, 0.98),
            rideau(-60, 250, "#a8262f", "#3f0a18", retrousse=0.45),
            rideau(1660, 1390, "#a8262f", "#3f0a18", retrousse=0.45),
            lambrequin(1640, "#b82c34", "#4a0c1a"),
            # la rampe
            *(halo(a, 846, 90, "#ffcf70", 0.6) + forme(f"M{a - 26} 860Q{a} 816 {a + 26} 860Z", "#d9a94e", ("#5b3118", "b", 0.8)) for a in range(200, 1500, 150)),
            forme(bloc(-40, 856, 1700, 100), "#3a1a18"),
            public(850),
        ]
    )  # fmt: skip


def affiche_cyrano():
    return "".join(
        [
            bandes(["#1a2350", "#24316a", "#33458a", "#4a5fa3"], -40, 900, l=800, creux=16, graine=7),
            etoiles(60, (0, 0, 800, 700), "#fff3cf"),
            halo(420, 420, 440, "#fff3cf", 0.5),
            forme(ovale(420, 420, 250), "#fff3cf", ("#c9b48a", "bd", 0.7)),
            cyrano(400, 960, 1.42),
            rideau(-60, 90, "#a8262f", "#3f0a18", 1240),
            rideau(860, 710, "#a8262f", "#3f0a18", 1240),
            forme(bloc(-40, 930, 900, 320), "#7a1a26", ("#3f0a18", "b", 0.8)),
            titre(["CYRANO"], "#fff3cf", bas=1068, maxi=220),
            lettres("DE BERGERAC", 400, 1132, 78, "#d9a94e"),
        ]
    )


# ------------------------------------------------------------------ Le Lac des cygnes (Tchaïkovski)
def danseuse(x, y, k=1.0, tutu="#f6f2ea", ombre_="#8fa3cf", peau="#e6b894"):
    """En arabesque, et sur la pointe."""
    r = random.Random(4)
    plumes = []
    for i in range(15):
        a = math.pi * (0.94 + 1.12 * i / 14)
        plumes.append(
            forme(
                fuseau(
                    [
                        (0, -300),
                        (math.cos(a) * 90, -300 + math.sin(a) * 34),
                        (math.cos(a) * r.uniform(150, 176), -306 - math.sin(a) * 46),
                    ],
                    26,
                    48,
                    10,
                ),
                tutu,
                (ombre_, "b", 0.6),
            )
        )
    return groupe(
        forme(fuseau([(0, -300), (4, -160), (-4, -20)], 42, 28, 17), peau, ("#c98f68", "d", 0.7)),
        forme(poly([(-14, -44), (8, -44), (2, 4), (-6, 4)]), "#f2b8b0"),
        forme(fuseau([(10, -304), (140, -340), (270, -420)], 42, 29, 14), peau, ("#c98f68", "b", 0.7)),
        forme(fuseau([(250, -406), (290, -434), (316, -462)], 17, 13, 3), "#f2b8b0"),
        *plumes,
        forme(lisse([(-150, -306), (-60, -340), (0, -346), (70, -338), (160, -314), (110, -286), (0, -272), (-100, -282)]), tutu, (ombre_, "b", 0.8, 0.7)),
        forme(lisse([(-28, -330), (-46, -410), (-60, -450), (-20, -460), (14, -440), (28, -390), (30, -326)]), tutu, (ombre_, "d", 0.8)),
        # les bras sont des ailes
        forme(fuseau([(-44, -444), (-120, -500), (-190, -590), (-196, -640)], 24, 18, 14, 7), peau, ("#c98f68", "b", 0.5)),
        forme(fuseau([(-6, -446), (80, -480), (170, -560), (214, -556)], 24, 18, 14, 7), peau, ("#c98f68", "b", 0.5)),
        forme(fuseau([(-38, -450), (-50, -500)], 21, 18), peau),
        forme(ovale(-58, -524, 25, 30, -14), peau, ("#c98f68", "d", 0.6)),
        forme(lisse([(-70, -552), (-40, -560), (-26, -530), (-34, -500), (-46, -524)]), "#2a1a26") + forme(ovale(-24, -552, 15), "#2a1a26"),
        forme(lisse([(-84, -546), (-60, -566), (-34, -560), (-58, -550)]), tutu),
        ligne([(-74, -524), (-64, -522)], "#2a1a26", 4),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def cygne(x, y, k=1.0, couleur="#0c1436", **kw):
    return groupe(
        forme(
            lisse(
                [
                    (-150, 0),
                    (-190, -70),
                    (-150, -60),
                    (-110, -110),
                    (-60, -90),
                    (0, -130),
                    (60, -70),
                    (110, -30),
                    (90, 0),
                ]
            ),
            couleur,
        ),
        forme(fuseau([(70, -30), (150, -80), (120, -170), (90, -230), (130, -270)], 54, 34, 24, 21, 24), couleur),
        forme(lisse([(112, -286), (140, -290), (156, -270), (196, -252), (150, -250), (120, -254)]), couleur),
        t=f"translate({x} {y}) scale({k})",
        **kw,
    )


def lac(plan):
    r = random.Random(9)
    reflets = "".join(
        ligne([(x, y), (x + r.uniform(30, 120), y)], "#c9d6f2", 4, opacity=0.5)
        for x, y in ((r.gauss(1090, 90), r.uniform(506, 574)) for _ in range(24))
    )
    return "".join(
        [
            bandes(["#0d1540", "#152057", "#20306f", "#304788", "#4a68a3"], -40, 540, creux=14, graine=3),
            etoiles(80, (0, 0, 1600, 420), "#e6ecff"),
            halo(1090, 250, 430, "#e6ecff", 0.55),
            forme(ovale(1090, 250, 130), "#eef0e6", ("#9aa9cf", "bd", 0.7)),
            forme("M-40 520V370L60 300L150 360L240 270L360 380L470 320L600 440L760 480V520Z", "#16244f", ("#304788", "b", 0.8)),
            forme("M1640 520V340L1560 280L1460 370L1390 340L1300 440L1200 480V520Z", "#16244f", ("#304788", "b", 0.8)),
            forme(bloc(-40, 496, 1700, 120), "#2a4480", ("#0d1540", "b", 0.7)),
            reflets,
            # roseaux et arbres découpés, comme des coulisses
            *(ligne([(a, 620), (a + b * 0.1, 540 - c * 0.3), (a + b, 500 - c)], "#0d1540", 7) + forme(ovale(a + b, 500 - c, 9, 26, 12), "#0d1540") for a, b, c in ((250, -20, 60), (286, 8, 110), (320, 26, 50), (1300, 20, 90), (1340, -14, 40), (1380, 24, 70))),
            forme("M-40 940V-40H130Q60 120 150 220Q70 260 140 400Q90 520 170 700V940Z", "#0a1033"),
            forme("M1640 940V-40H1490Q1550 140 1450 240Q1540 300 1470 440Q1530 560 1440 700V940Z", "#0a1033"),
            plancher(586, "#33508f", "#0d1540"),
            # le corps de ballet
            *(groupe(danseuse(0, 0, 0.42, "#c3cfee", "#4a5fa3", "#b9a3b0"), t=f"translate({a} 628) scale({s} 1)") for a, s in ((330, 1), (490, 1), (1110, -1), (1270, -1))),
            faisceau([(900, -60), (960, -60), (1060, 720), (560, 720)], "#f3f6ff", 0.6),
            forme(ovale(806, 726, 300, 44), "#e6ecff", opacity=0.5),
            # son reflet a déjà choisi
            groupe(cygne(0, 0, 1.12, "#eef0e6"), t="translate(800 744) scale(1 -.55)", opacity=0.6),
            danseuse(790, 724, 0.96),
        ]
    )  # fmt: skip


def affiche_lac():
    return "".join(
        [
            bandes(["#0d1540", "#152057", "#20306f", "#304788", "#4a68a3"], -40, 860, l=800, creux=14, graine=3),
            etoiles(70, (0, 0, 800, 500), "#e6ecff"),
            halo(400, 360, 420, "#e6ecff", 0.5),
            forme(ovale(400, 360, 240), "#eef0e6", ("#9aa9cf", "bd", 0.7)),
            forme(bloc(-40, 760, 900, 300), "#2a4480", ("#0d1540", "b", 0.7)),
            danseuse(380, 770, 1.06),
            groupe(cygne(0, 0, 1.2, "#eef0e6"), t="translate(410 790) scale(1 -.62)", opacity=0.55),
            forme(bloc(-40, 926, 900, 320), "#0a1033"),
            titre(["LE LAC", "DES CYGNES"], "#eef0e6", bas=1128, maxi=120, serre=0.88),
        ]
    )


# ------------------------------------------------------------------ La Funambule du cinquième (inventé)
def funambule(x, y, k=1.0):
    peau, rouge = "#d99a6c", "#d9382f"
    return groupe(
        ligne([(-420, -176), (-120, -218), (0, -222), (130, -214), (430, -150)], "#c99b5f", 13),
        forme(fuseau([(-6, -150), (-30, -80), (-10, -4)], 34, 26, 15), peau, ("#b06f45", "g", 0.8)),
        forme(fuseau([(8, -150), (50, -90), (46, -8)], 34, 26, 15), peau, ("#b06f45", "d", 0.8)),
        forme(lisse([(-30, -10), (10, -4), (8, 6), (-30, 4)]), rouge) + forme(lisse([(28, -14), (68, -6), (66, 5), (28, 2)]), rouge),
        forme(lisse([(-28, -262), (28, -262), (34, -200), (112, -130), (60, -118), (20, -128), (-20, -114), (-60, -128), (-104, -118), (-36, -200)]), rouge, ("#6d1220", "b", 0.9, 0.8)),
        forme(fuseau([(-22, -256), (-70, -236), (-96, -212)], 20, 17, 13), peau, ("#b06f45", "b", 0.7)),
        forme(fuseau([(22, -256), (70, -236), (98, -208)], 20, 17, 13), peau, ("#b06f45", "b", 0.7)),
        forme(fuseau([(0, -284), (0, -258)], 19, 24), "#b87b4e"),
        forme(ovale(0, -306, 25, 28), peau, ("#b06f45", "d", 0.6)),
        forme(lisse([(-27, -300), (-26, -332), (0, -344), (26, -332), (27, -300), (14, -322), (-12, -320)]), "#1b1220") + forme(ovale(6, -350, 15, 13), "#1b1220"),
        ligne([(-14, -304), (-6, -302)], "#1b1220", 4) + ligne([(6, -302), (14, -304)], "#1b1220", 4) + ligne([(-7, -290), (0, -287), (8, -291)], "#8c1f26", 4),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def voisin_au_balcon(x, y, genre, k=1.0):
    n = "#1b1018"
    tetes = {
        "calvitie": forme(ovale(0, -78, 23, 27), n),
        "chignon": forme(ovale(0, -78, 23, 27), n) + forme(ovale(2, -112, 14), n),
        "boucles": "".join(
            forme(ovale(28 * math.cos(a), -84 + 28 * math.sin(a), 14), n) for a in [i * 0.7 for i in range(9)]
        )
        + forme(ovale(0, -78, 24, 27), n),
        "enfant": forme(ovale(0, -50, 19, 21), n),
    }[genre]
    h = 30 if genre == "enfant" else 54
    return groupe(
        forme(f"M-42 0Q-40-{h - 8} -10-{h}H10Q40-{h - 8} 42 0Z", n),
        tetes,
        *(
            ligne([(s * 30, -h + 20), (s * 44, -h - 24), (s * 16, -h - 58)], n, 13)
            for s in ((-1, 1) if genre == "boucles" else ())
        ),
        t=f"translate({x} {y}) scale({k})",
    )


def facade_en_coin(x, l, sens, mur, fonce, graine, fenetres):
    s = [forme(bloc(x, -40, l, 1300), mur, (fonce, "b", 0.85), (fonce, "g" if sens > 0 else "d", 0.8, 0.8))]
    for fx, fy, c, qui in fenetres:
        eteinte = c == "#1f2748"
        s += [
            forme(bloc(x + fx - 12, fy - 12, 124, 174), "#d9c4a0", (fonce, "b", 0.8)),
            forme(bloc(x + fx, fy, 100, 150), c, ("#d9642e" if not eteinte else "#0d1228", "b", 0.7)),
            "" if eteinte else halo(x + fx + 50, fy + 70, 190, c, 0.35),
            voisin_au_balcon(x + fx + 50, fy + 150, qui)
            if qui
            else ligne(f"M{x + fx + 50} {fy}v150M{x + fx} {fy + 56}h100", "#6d5a4a", 6),
            forme(bloc(x + fx - 22, fy + 150, 144, 14, 3), "#eadcc0", (fonce, "b", 0.6)),
            *(ligne(f"M{x + fx - 14 + i * 16} {fy + 164}v44", "#17131f", 4) for i in range(9)),
            ligne(f"M{x + fx - 20} {fy + 164}h140M{x + fx - 20} {fy + 208}h140", "#17131f", 6),
        ]
    return "".join(s)


def scene_funambule(plan):
    J, O, B, N = "#ffd98a", "#ffb45c", "#9fd0cd", "#1f2748"
    corde = [(330, 560), (560, 590), (800, 600), (1040, 590), (1270, 560)]
    pinces = "".join(
        groupe(
            forme(d, c, ("#141a3a", "b", 0.5)),
            *(forme(bloc(p - 4, -13, 8, 24), "#c79a63") for p in pp),
            t=f"translate({a} {b}) rotate({r})",
        )
        for a, b, r, d, c, pp in (
            (
                420,
                574,
                6,
                lisse(
                    [
                        (-34, 0),
                        (34, 0),
                        (60, 20),
                        (44, 42),
                        (28, 36),
                        (30, 108),
                        (-30, 108),
                        (-28, 36),
                        (-44, 42),
                        (-60, 20),
                    ],
                    tension=0.4,
                ),
                "#efe2c6",
                (-18, 18),
            ),
            (560, 590, 4, lisse([(-50, 0), (50, 0), (54, 96), (0, 102), (-54, 94)], tension=0.3), "#4d7f8f", (-36, 36)),
            (
                1080,
                588,
                -5,
                lisse([(-30, 0), (30, 0), (36, 110), (8, 112), (0, 42), (-8, 112), (-36, 110)], tension=0.4),
                "#d99a2b",
                (-18, 18),
            ),
            (
                1200,
                570,
                -8,
                lisse(
                    [
                        (-34, 0),
                        (34, 0),
                        (60, 20),
                        (44, 42),
                        (28, 36),
                        (30, 108),
                        (-30, 108),
                        (-28, 36),
                        (-44, 42),
                        (-60, 20),
                    ],
                    tension=0.4,
                ),
                "#b4452f",
                (-18, 18),
            ),
        )
    )
    return "".join(
        [
            bandes(["#141a3a", "#1c2550", "#273468", "#38487f", "#55628f", "#8a7a94"], -40, 900, creux=16, graine=11),
            etoiles(80, (330, 0, 940, 520), "#fff3cf"),
            halo(800, 330, 420, "#fff3cf", 0.6),
            forme(ovale(800, 330, 196), "#fff3cf", ("#c9b48a", "bd", 0.7)),
            *(forme(ovale(a, b, c, c * 0.8), "#e6d5a4") for a, b, c in ((730, 260, 26), (880, 400, 34), (860, 240, 14), (720, 410, 18))),
            # la ville, tout en bas
            *(forme(bloc(a, b, c, 300), "#1a2148") + "".join(forme(bloc(a + 12 + i * 24, b + 18 + j * 34, 10, 14), "#ffcf70") for i in range(int(c / 26)) for j in range(3) if (i * 3 + j * 5 + a) % 4 == 0) for a, b, c in ((330, 790, 120), (450, 830, 90), (540, 770, 110), (650, 820, 130), (780, 790, 90), (870, 840, 120), (990, 780, 120), (1110, 820, 160))),
            facade_en_coin(-40, 380, 1, "#c98f6d", "#3a2238", 1, ((60, 90, J, "calvitie"), (220, 60, N, None), (60, 370, O, "boucles"), (224, 340, J, "enfant"), (60, 650, N, None), (224, 640, B, "chignon"))),
            facade_en_coin(1260, 380, -1, "#a87a72", "#33203a", 2, ((50, 60, O, "chignon"), (212, 90, J, None), (50, 340, B, "enfant"), (212, 370, J, "calvitie"), (50, 640, J, "boucles"), (212, 660, N, None))),
            forme(bloc(330, 520, 24, 66, 4), "#23282b") + forme(bloc(1250, 520, 24, 66, 4), "#23282b"),
            faisceau([(286, 420), (286, 440), (930, 720), (800, 160)], "#ffe9b0", 0.42),
            faisceau([(1312, 420), (1312, 440), (670, 720), (800, 160)], "#ffe9b0", 0.42),
            ligne(corde, "#f2e6cc", 7),
            pinces,
            funambule(800, 596, 1.12),
            # un pigeon l'attend, un autre la suit
            *(groupe(forme(lisse([(-34, -4), (-10, -30), (14, -46), (28, -40), (24, -18), (6, 0), (-14, 0)]), "#8f98b4", ("#33406f", "b", 0.8)), forme(poly([(28, -38), (42, -32), (28, -30)]), "#e08a35"), t=f"translate({a} {b}) scale({s} 1)") for a, b, s in ((972, 586, -1), (650, 590, 1))),
        ]
    )  # fmt: skip


def affiche_funambule():
    J, O, B = "#ffd98a", "#ffb45c", "#9fd0cd"
    return "".join(
        [
            bandes(
                ["#141a3a", "#1c2550", "#273468", "#38487f", "#55628f", "#8a7a94"],
                -40,
                1000,
                l=800,
                creux=16,
                graine=11,
            ),
            etoiles(70, (0, 0, 800, 800), "#fff3cf"),
            halo(400, 420, 440, "#fff3cf", 0.6),
            forme(ovale(400, 420, 250), "#fff3cf", ("#c9b48a", "bd", 0.7)),
            facade_en_coin(-190, 260, 1, "#c98f6d", "#3a2238", 1, ((110, 200, J, "boucles"), (110, 520, O, "enfant"))),
            facade_en_coin(730, 260, -1, "#a87a72", "#33203a", 2, ((40, 260, B, "chignon"), (40, 580, J, "calvitie"))),
            ligne([(60, 760), (250, 790), (400, 798), (550, 790), (740, 760)], "#f2e6cc", 8),
            funambule(400, 794, 1.42),
            forme(bloc(-40, 940, 900, 310), "#8c1f2c"),
            titre(["LA FUNAMBULE", "DU CINQUIÈME"], "#ffe9b0", bas=1116, maxi=130, serre=0.86),
        ]
    )


# ------------------------------------------------------------------ Jazz au balcon (inventé)
def contrebassiste(x, y, k=1.0):
    n = "#17101c"
    return groupe(
        forme(fuseau([(-50, -160), (-66, -80), (-60, 0)], 44, 34, 26), n) + forme(fuseau([(-26, -160), (-10, -80), (-14, 0)], 44, 34, 26), n),
        forme(lisse([(-80, -300), (-6, -300), (4, -160), (-80, -160)], tension=0.5), n) + forme(ovale(-40, -338, 27, 32), n),
        forme("M-84-354H8L-10-362V-386H-62V-362Z", n),
        forme(lisse([(20, -16), (-22, -60), (-4, -120), (4, -150), (-10, -200), (30, -236), (72, -200), (58, -150), (66, -120), (86, -60), (46, -16)]), "#b5622c", ("#4a1d14", "d", 0.9, 0.85), trait=(n, 6)),
        ligne([(33, -100), (39, -420)], n, 13) + forme(ovale(41, -430, 13, 19), n) + ligne("M10-420h30M44-436h28", n, 6),
        *(ligne([(a, -40), (a + 5, -410)], "#f2d9a0", 2) for a in (28, 34, 40)),
        ligne("M34-16V6", n, 7) + ligne("M14-110h40", n, 7),
        forme(fuseau([(-16, -286), (40, -290), (42, -340)], 26, 21, 14), n) + forme(fuseau([(-10, -250), (30, -200), (34, -160)], 26, 21, 14), n),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def trompettiste(x, y, k=1.0):
    n = "#17101c"
    return groupe(
        forme(fuseau([(-20, -160), (-32, -80), (-30, 0)], 44, 32, 24), n) + forme(fuseau([(14, -160), (36, -80), (34, 0)], 44, 32, 24), n),
        forme(lisse([(-46, -300), (30, -310), (40, -160), (-40, -154)], tension=0.5), n) + forme(ovale(2, -346, 27, 31), n),
        *(forme(ovale(2 + 26 * math.cos(a), -360 + 22 * math.sin(a), 12), n) for a in [math.pi + i * 0.52 for i in range(7)]),
        ligne([(26, -338), (150, -384)], "#e8b23a", 10) + forme(poly([(146, -394), (206, -440), (222, -396), (152, -374)]), "#e8b23a", ("#8a4f1a", "b", 0.8)),
        ligne("M70-352L76-318L124-336L118-370", "#e8b23a", 7),
        forme(fuseau([(20, -290), (70, -280), (88, -334)], 26, 20, 14), n) + forme(fuseau([(-20, -290), (40, -262), (76, -322)], 24, 19, 14), n),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def saxophoniste(x, y, k=1.0):
    n = "#17101c"
    return groupe(
        forme(fuseau([(-20, -160), (-40, -80), (-36, 0)], 44, 32, 24), n) + forme(fuseau([(10, -160), (24, -80), (24, 0)], 44, 32, 24), n),
        forme(lisse([(-50, -300), (26, -304), (36, -160), (-46, -154)], tension=0.5), n) + forme(ovale(-6, -344, 27, 32), n),
        forme(lisse([(-36, -352), (-44, -300), (-40, -250), (-20, -270), (-14, -330)]), n),
        forme(fuseau([(16, -334), (54, -330), (70, -270), (76, -200), (108, -176), (138, -206), (146, -254)], 8, 13, 19, 25, 32, 40, 56), "#e8b23a", ("#8a4f1a", "b", 0.8)),
        *(forme(ovale(a, b, 7), "#8a4f1a") for a, b in ((66, -290), (72, -262), (74, -234))),
        forme(fuseau([(14, -286), (60, -262), (78, -276)], 25, 19, 14), n) + forme(fuseau([(-20, -280), (30, -210), (76, -216)], 24, 19, 14), n),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def batteuse(x, y, k=1.0):
    n = "#17101c"
    return groupe(
        forme(lisse([(-46, -260), (44, -260), (60, -120), (-60, -120)], tension=0.5), n) + forme(ovale(0, -304, 27, 32), n),
        forme(lisse([(20, -320), (70, -330), (96, -290), (60, -300), (24, -296)]), n) + forme(ovale(18, -326, 14), n),
        forme(fuseau([(-40, -250), (-96, -220), (-80, -178)], 24, 19, 13), n) + forme(fuseau([(40, -250), (100, -270), (124, -320)], 24, 19, 13), n),
        ligne([(-84, -178), (-30, -160)], "#f2d9a0", 7) + ligne([(124, -320), (170, -260)], "#f2d9a0", 7),
        forme(ovale(0, -64, 70), "#c9382f", ("#4a0f18", "b", 0.8), trait=(n, 7)) + forme(ovale(0, -64, 52), CHAUX, ("#b9a98a", "b", 0.6)),
        *(forme(bloc(a, -150, 78, 52, 8), "#c9382f", ("#4a0f18", "b", 0.9), trait=(n, 6)) for a in (-88, 10)),
        *(ligne([(a, b), (a, 4)], n, 6) + forme(ovale(a, b, 54, 9, c), "#e8b23a", trait=(n, 4)) for a, b, c in ((-140, -190, -12), (150, -236, 14))),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def loge(x, y, l, h, lumiere, chaude, toile, qui):
    """Un balcon, sa fenêtre et son store : le même immeuble que d'habitude, un soir de fête."""
    rayures = "".join(
        forme(
            poly(
                [
                    (x - 20 + i * (l + 40) / 9, y - 60),
                    (x - 20 + (i + 1) * (l + 40) / 9, y - 60),
                    (x - 40 + (i + 1) * (l + 80) / 9, y - 2),
                    (x - 40 + i * (l + 80) / 9, y - 2),
                ]
            ),
            toile if i % 2 == 0 else CHAUX,
            ("#17101c", "h", 0.35, 0.8),
        )
        for i in range(9)
    )
    feston = "".join(f"a{(l + 80) / 18:.1f} 16 0 0 1 {-(l + 80) / 9:.1f} 0" for _ in range(9))
    n = int((l + 60) / 24)
    return "".join(
        [
            halo(x + l / 2, y + h / 2, l * 0.95, chaude, 0.45),
            forme(bloc(x - 16, y - 16, l + 32, h + 16), "#e6d3b0", ("#3a2238", "b", 0.6)),
            groupe(
                forme(bloc(x, y, l, h), lumiere, (chaude, "b", 0.9), (chaude, "hg", 0.4)),
                qui,
                dans=bloc(x, y - 60, l, h + 60),
            ),
            rayures,
            forme(f"M{x + l + 40} {y - 4}v14{feston}v-14z", toile, ("#17101c", "b", 0.5)),
            forme(bloc(x - 44, y + h, l + 88, 26, 4), "#cbb591", ("#3a2238", "b", 0.9)),
            *(ligne(f"M{x - 28 + i * (l + 56) / n:.0f} {y + h}v-92", "#17101c", 5) for i in range(n + 1)),
            ligne(f"M{x - 34} {y + h - 94}h{l + 68}", "#17101c", 10),
        ]
    )


def jazz(plan):
    r = random.Random(2)
    guirlande = [(-40, 470), (260, 520), (560, 486), (820, 520), (1080, 486), (1340, 520), (1640, 470)]
    return "".join(
        [
            forme(bloc(-40, -40, 1700, 1000), "#6d4a5e", ("#241630", "b", 0.8), ("#241630", "h", 0.7, 0.4)),
            *(forme(bloc(r.uniform(0, 1560), r.uniform(0, 860), r.uniform(26, 60), 16, 3), "#5b3c52") for _ in range(46)),
            loge(150, 130, 330, 310, "#ffd98a", "#e0682e", "#2f6a94", contrebassiste(330, 440, 0.72)),
            loge(640, 130, 330, 310, "#ffb98a", "#c9382f", "#8c3426", trompettiste(760, 440, 0.67)),
            loge(1130, 130, 330, 310, "#bfe3d6", "#2f8f94", "#c98a2a", saxophoniste(1260, 440, 0.76)),
            loge(400, 620, 330, 300, "#e8c2f0", "#8a4fa8", "#2f7a5c", batteuse(566, 920, 0.72)),
            loge(890, 620, 330, 300, "#ffe58a", "#e08a2e", "#a8325f", groupe(
                # le voisin qui n'a pas d'instrument a trouvé deux couvercles
                forme(lisse([(970, 940), (976, 800), (1010, 760), (1070, 760), (1104, 800), (1110, 940)]), "#17101c"), forme(ovale(1040, 716, 28, 33), "#17101c"), forme(fuseau([(990, 790), (944, 740), (960, 690)], 24, 19, 14), "#17101c"), forme(fuseau([(1090, 790), (1136, 740), (1120, 690)], 24, 19, 14), "#17101c"),
                forme(ovale(962, 676, 46, 14, -60), "#c9c2b0", ("#5d5673", "b", 0.8), trait=("#17101c", 5)), forme(ovale(1118, 676, 46, 14, 60), "#c9c2b0", ("#5d5673", "b", 0.8), trait=("#17101c", 5)))),
            ligne(guirlande, "#17101c", 5),
            *(halo(a, b + 18, 54, "#ffcf70", 0.8) + forme(ovale(a, b + 16, 10, 13), c) for (a, b, _), c in zip(le_long(guirlande, 25, 0.02, 0.98), ("#ffe08a", "#ff9a6a", "#9fe0d0", "#ffe08a", "#f2a0c0") * 5)),
            # le chat du premier n'aime pas le jazz
            groupe(forme(lisse([(-40, 0), (-44, -44), (-10, -64), (40, -52), (60, 0)]), "#17101c"), forme(ovale(-34, -66, 25, 22), "#17101c"), forme(poly([(-56, -78), (-54, -110), (-34, -88), (-18, -110), (-12, -76)]), "#17101c"), ligne([(56, -6), (96, 6), (92, 60)], "#17101c", 11), *(ligne([(a, -66), (a + 9, -64)], "#ffe08a", 4) for a in (-46, -30)), t="translate(236 900)"),
            forme(bloc(110, 898, 200, 22, 4), "#cbb591", ("#3a2238", "b", 0.9)),
        ]
    )  # fmt: skip


def affiche_jazz():
    guirlande = [(-40, 560), (200, 610), (400, 584), (600, 610), (840, 560)]
    return "".join(
        [
            forme(bloc(-40, -40, 900, 1300), "#6d4a5e", ("#241630", "b", 0.8), ("#241630", "h", 0.7, 0.4)),
            loge(80, 130, 280, 350, "#ffb98a", "#c9382f", "#8c3426", trompettiste(170, 480, 0.74)),
            loge(450, 130, 280, 350, "#bfe3d6", "#2f8f94", "#c98a2a", saxophoniste(570, 480, 0.8)),
            loge(80, 690, 280, 300, "#ffd98a", "#e0682e", "#2f6a94", contrebassiste(236, 990, 0.74)),
            loge(450, 690, 280, 300, "#e8c2f0", "#8a4fa8", "#2f7a5c", batteuse(590, 990, 0.8)),
            ligne(guirlande, "#17101c", 5),
            *(halo(a, b + 18, 54, "#ffcf70", 0.8) + forme(ovale(a, b + 16, 10, 13), c) for (a, b, _), c in zip(le_long(guirlande, 13, 0.02, 0.98), ("#ffe08a", "#ff9a6a", "#9fe0d0", "#ffe08a", "#f2a0c0") * 3)),
            forme(bloc(-40, 950, 900, 300), "#241630"),
            titre(["JAZZ AU BALCON"], "#ffe08a", bas=1096, maxi=160, l=680),
        ]
    )  # fmt: skip


# ------------------------------------------------------------------ Seule avec mon canapé (inventé)
def canape(x, y, k=1.0):
    r, f = "#d9382f", "#5b0f1c"
    return groupe(
        *(forme(poly([(a - 13, -40), (a + 13, -40), (a + 8, 0), (a - 8, 0)]), "#6d3420") for a in (-290, 290)),
        forme(lisse([(-300, -100), (-304, -290), (-250, -336), (0, -346), (250, -336), (304, -290), (300, -100)], tension=0.7), r, (f, "b", 0.8, 0.8), ("#ff9a7a", "h", 0.6, 0.3)),
        *(forme(ovale(a, b, 7), f) + "".join(ligne([(a, b), (a + 26 * math.cos(q), b + 20 * math.sin(q))], f, 3) for q in (0.6, 2.5, 3.8, 5.6)) for a in (-190, -66, 66, 190) for b in (-276, -210)),
        *(forme(bloc(a, -160, 268, 84, 26), r, (f, "b", 0.85), ("#ff9a7a", "h", 0.7, 0.4)) for a in (-272, 4)),
        forme(bloc(-300, -92, 600, 56, 12), r, (f, "b", 0.95)),
        *(forme(lisse([(s * 260, -40), (s * 256, -200), (s * 290, -236), (s * 350, -226), (s * 366, -180), (s * 346, -40)], tension=0.7), r, (f, "b", 0.9), ("#ff9a7a", "h", 0.7, 0.35)) + ligne(ovale(s * 308, -190, 20), f, 6) for s in (-1, 1)),
        # un coussin, une télécommande, et la place de quelqu'un
        groupe(forme(lisse([(-60, -50), (0, -42), (60, -52), (52, 0), (60, 52), (0, 44), (-60, 50), (-52, 0)]), "#f2b322", ("#a8541a", "b", 0.8)), t="translate(-190 -190) rotate(-14)"),
        forme(bloc(150, -174, 62, 19, 6), "#17101c") + "".join(forme(ovale(a, -165, 3.5), "#d9382f" if a == 160 else "#8f8a80") for a in (160, 174, 188, 200)),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def micro(x, y, k=1.0):
    return groupe(
        ligne("M0 0V-400L-34-470", "#c9c2b0", 10) + forme(ovale(0, 0, 66, 13), "#c9c2b0", ("#4a4258", "b", 0.8)),
        groupe(forme(bloc(-13, 0, 26, 74, 9), "#2b2733", ("#8f8a9a", "g", 0.6)), forme(ovale(0, -14, 25, 29), "#8f8a9a", ("#2b2733", "bd", 0.8)), *(ligne(f"M-20 {a}H20", "#4a4258", 3) for a in (-26, -14, -2)), t="translate(-38 -486) rotate(-28)"),
        ligne([(-26, -420), (30, -250), (16, -60), (90, 4), (260, 10)], "#17101c", 7),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def comedienne(x, y, k=1.0):
    """Elle parle au canapé. Il ne répond pas, c'est tout le sujet."""
    peau, robe = "#c98c5e", "#2f7f8f"
    return groupe(
        forme(fuseau([(-18, -170), (-34, -90), (-28, -10)], 34, 27, 17), peau, ("#9a5f3a", "b", 0.7)) + forme(fuseau([(16, -170), (30, -90), (26, -10)], 34, 27, 17), peau, ("#9a5f3a", "b", 0.7)),
        *(forme(lisse([(a - 14, -18), (a + 10, -18), (a + 34, -2), (a + 34, 8), (a - 16, 8)], tension=0.6), "#f2b322") for a in (-28, 26)),
        forme(lisse([(-44, -372), (40, -372), (48, -290), (78, -150), (0, -134), (-80, -150), (-48, -290)]), robe, ("#103844", "g", 0.9, 0.85)),
        forme(fuseau([(-34, -358), (-86, -290), (-62, -226)], 29, 24, 17), peau, ("#9a5f3a", "b", 0.7)),
        forme(fuseau([(34, -358), (110, -380), (172, -440)], 29, 24, 17), peau, ("#9a5f3a", "b", 0.7)),
        *(ligne([(172, -440), (172 + a, -440 + b)], peau, 9) for a, b in ((8, -30), (26, -22), (30, -4))),
        forme(fuseau([(0, -396), (0, -366)], 26, 32), "#a86d44"),
        *(forme(ovale(4 + 52 * math.cos(q), -448 + 48 * math.sin(q), 25), "#2a1720") for q in [2.2 + i * 0.52 for i in range(10)]),
        forme(ovale(6, -438, 36, 41), peau, ("#9a5f3a", "g", 0.7)),
        *(ligne([(a, -450), (a + 11, -447)], "#1b1018", 6) + ligne([(a - 3, -466), (a + 12, -468)], "#1b1018", 5) for a in (8, 30)),
        forme(lisse([(10, -424), (24, -420), (38, -425), (28, -408), (18, -408)]), "#7a1a26"),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def scene_canape(plan):
    return "".join(
        [
            forme(bloc(-40, -40, 1700, 760), "#23162e", (NOIR, "h", 0.9, 0.7)),
            *(rideau(a, a + 230, "#3a2148", "#170d20", 700) for a in range(-60, 1660, 230)),
            plancher(690, "#7a4a34", "#2a1420"),
            forme(ovale(930, 770, 520, 74), "#ffe3a0", opacity=0.5),
            canape(1010, 776, 1.0),
            micro(610, 806, 0.94),
            comedienne(500, 804, 0.94),
            faisceau([(860, -60), (930, -60), (1460, 800), (270, 800)], "#fff0c4", 0.55),
            forme("M850-20H940L926 26H864Z", "#17101c"),
            public(850, graine=12),
        ]
    )  # fmt: skip


def affiche_canape():
    return "".join(
        [
            forme(bloc(-40, -40, 900, 1300), "#23162e", (NOIR, "h", 0.9, 0.7)),
            *(rideau(a, a + 220, "#3a2148", "#170d20", 720) for a in range(-60, 860, 220)),
            forme(bloc(-40, 700, 900, 560), "#7a4a34", ("#2a1420", "b", 0.8)),
            forme(ovale(400, 830, 380, 76), "#ffe3a0", opacity=0.5),
            canape(480, 850, 0.82),
            comedienne(180, 890, 1.16),
            faisceau([(360, -60), (430, -60), (820, 860), (-80, 860)], "#fff0c4", 0.5),
            forme(bloc(-40, 940, 900, 310), "#f2b322"),
            titre(["SEULE AVEC", "MON CANAPÉ"], "#23162e", bas=1142, maxi=124, serre=0.88),
        ]
    )


OEUVRES = [
    Oeuvre(scene_cyrano, affiche_cyrano, ((0, 0, 1600), (420, 130, 900))),
    Oeuvre(lac, affiche_lac, ((0, 0, 1600), (420, 160, 900))),
    Oeuvre(scene_funambule, affiche_funambule, ((0, 0, 1600), (340, 170, 920))),
    Oeuvre(jazz, affiche_jazz, ((0, 0, 1600), (600, 40, 920))),
    Oeuvre(scene_canape, affiche_canape, ((0, 0, 1600), (300, 260, 900))),
]
