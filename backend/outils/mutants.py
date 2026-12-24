"""Casse volontairement la logique, une faute à la fois, et vérifie que les tests le voient. Il faut `blood` dans le PATH."""
import os, shutil, subprocess, tempfile
racine = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
copie = os.path.join(tempfile.gettempdir(), "sousoutoon-mutants")
MUTANTS = [
  ("tirage.blood", "if !vus.contains(catalogue[i])]", "]", "déjà vus repris"),
  ("tirage.blood", "{ n / 2 }", "{ n * 0 }", "aucun écart entre cycles"),
  ("tirage.blood", "alea.below(permis.len())", "0", "toujours le premier"),
  ("tirage.blood", "c.precedents = std.mem.take(mut c.vus)", "c.vus.clear()", "cycle précédent oublié"),
  ("grille.blood", "let debut = maintenant_ms ", "let debut = if journal.is_empty() { maintenant_ms } else { journal[journal.len() - 1].fin_ms } ", "rattrapage en rafale"),
  ("grille.blood", "if p.debut_ms != journal[gardes - 1].fin_ms || duree != p.fin_ms - p.debut_ms { break }", "if duree == -7 { break }", "retraits et trous ignorés"),
  ("grille.blood", "journal[bas - 1].fin_ms <= t", "journal[bas - 1].fin_ms < t", "borne de fin"),
  ("grille.blood", "a_venir + ajouts.len() < voulus", "false", "minimum ignoré"),
  ("grille.blood", "while debut < but ||", "while", "horizon ignoré"),
  ("grille.blood", "if maintenant_ms < HORLOGE_MIN_MS { fail .HorlogeFausse }", "", "horloge non vérifiée"),
  ("grille.blood", "std.rand.splitmix_word(graine, seq)", "graine", "aléa figé"),
  ("grille.blood", "m.items.with_value_mut(i) { mut c => c.noter(p.item, p.cycle_item) }", "let _ = i", "épisodes vus oubliés"),
  ("catalogue.blood", "ordre.sort_by { (a: u64, b: u64) -> Ordering => titres[a].id.cmp(titres[b].id) }", "", "catalogue non trié"),
]
for f, avant, apres, nom in MUTANTS:
    shutil.rmtree(copie, ignore_errors=True); os.makedirs(copie)
    shutil.copytree(f"{racine}/programmation", f"{copie}/programmation")
    open(f"{copie}/workspace.blood", "w").write('Workspace { members: ["programmation"] }\n')
    p = f"{copie}/programmation/{f}"; s = open(p).read()
    assert s.count(avant) == 1, (nom, s.count(avant))
    open(p, "w").write(s.replace(avant, apres))
    subprocess.run(["blood", "pkg", "lock"], cwd=copie, capture_output=True)
    r = subprocess.run(["blood", "test", "programmation", "--release"], cwd=copie, capture_output=True, text=True)
    fin = (r.stdout + r.stderr).strip().splitlines()
    tue = " failed=0 " not in fin[-1] and " refused=0" in fin[-1]
    print(("TUÉ    " if tue else "SURVIT ") + nom + " | " + fin[-1])
shutil.rmtree(copie, ignore_errors=True)
