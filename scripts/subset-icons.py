"""Builds public/fonts/material-symbols-outlined.woff2 containing only the icons used in the app.
Run after adding new icons:  pip install fonttools brotli && python scripts/subset-icons.py"""
import re, glob, os
from fontTools.ttLib import TTFont
from fontTools import subset

SRC = "node_modules/material-symbols/material-symbols-outlined.woff2"
OUT = "public/fonts/material-symbols-outlined.woff2"
f = TTFont(SRC)
cmap = f.getBestCmap(); rev = {v: chr(k) for k, v in cmap.items()}
ligs = {}
for lookup in f["GSUB"].table.LookupList.Lookup:
    for st in lookup.SubTable:
        if st.LookupType == 7: st = st.ExtSubTable
        if getattr(st, "LookupType", None) != 4: continue
        for first, lst in st.ligatures.items():
            for l in lst:
                try: ligs[rev[first] + "".join(rev[c] for c in l.Component)] = l.LigGlyph
                except KeyError: pass
text = "".join(open(p, encoding="utf-8").read() for p in glob.glob("app/**/*.tsx", recursive=True) + glob.glob("components/*.tsx"))
used = sorted(set(re.findall(r'["\'`]([a-z][a-z0-9_]{2,})["\'`]', text)) & set(ligs))
glyphs = {g for c, g in cmap.items() if c < 0x80} | {ligs[n] for n in used} | {".notdef"}
o = subset.Options(); o.layout_closure = False; o.layout_features = ["*"]; o.flavor = "woff2"; o.notdef_outline = True
s = subset.Subsetter(o); s.populate(glyphs=list(glyphs)); s.subset(f)
os.makedirs(os.path.dirname(OUT), exist_ok=True); f.flavor = "woff2"; f.save(OUT)
print(f"{len(used)} icons -> {OUT} ({os.path.getsize(OUT)//1024} KB)")
print(" ".join(used))
