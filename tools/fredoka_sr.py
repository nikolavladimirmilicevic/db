#!/usr/bin/env python3
"""Fredoka has no č, ć or đ. This puts them together out of its own parts:
the c with the caron off its š and the acute off its é, the d with a bar cut
from its hyphen, and Đ, which is drawn exactly like its Ð. The weight axis
works on them as on any other letter. Needs fonttools and brotli.

    python3 tools/fredoka_sr.py <fredoka-latin.woff2> <fredoka-latin-ext.woff2>
"""
import os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools import subset

LATIN, EXT = sys.argv[1:3]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "fonts", "fredoka-sr.woff2")
LIGHT, HEAVY = 300, 700

def at(path, w):
    return instancer.instantiateVariableFont(TTFont(path), {"wght": w}, overlap=False)

def contours(font, ch):
    """The outline of one letter, a list of pen calls per contour."""
    gs, name = font.getGlyphSet(), font.getBestCmap()[ord(ch)]
    pen = DecomposingRecordingPen(gs); gs[name].draw(pen)
    out, cur = [], []
    for op, a in pen.value:
        cur.append((op, a))
        if op in ("closePath", "endPath"): out.append(cur); cur = []
    return out, font["hmtx"][name][0]

def box(cs):
    p = [q for c in cs for _, a in c for q in a if q]
    return min(x for x, _ in p), min(y for _, y in p), max(x for x, _ in p), max(y for _, y in p)

def move(cs, dx, dy, sx=1):
    return [[(op, tuple((round(x * sx + dx), round(y + dy)) for x, y in a)) for op, a in c] for c in cs]

def built(w):
    la, ex = at(LATIN, w), at(EXT, w)
    def over(base, marked, font, plain):
        """the base letter with the mark that sits on another one"""
        b, adv = contours(la, base)
        m, _ = contours(font, marked)
        top = box(contours(la, plain)[0])
        mark = [c for c in m if box([c])[1] > top[3] - 40]
        assert mark, (base, marked)
        bb, mb = box(b), box(mark)
        return b + move(mark, (bb[0] + bb[2]) / 2 - (mb[0] + mb[2]) / 2, bb[3] - top[3]), adv
    d, dadv = contours(la, "d"); hy, _ = contours(la, "-")
    db, hb = box(d), box(hy)
    thick = hb[3] - hb[1]
    want = (db[2] - db[0]) * .62
    sx = want / (hb[2] - hb[0])
    bar = move(hy, db[2] + thick * .55 - hb[2] * sx, db[3] - thick * 1.75 - hb[1], sx)
    return {"č": over("c", "š", ex, "s"), "Č": over("C", "Š", ex, "S"),
            "ć": over("c", "é", la, "e"), "Ć": over("C", "É", la, "E"),
            "đ": (d + bar, dadv), "Đ": contours(la, "Ð")}

def glyph(cs):
    pen = TTGlyphPen(None)
    for c in cs:
        for op, a in c: getattr(pen, op)(*a)
    return pen.glyph()

lo, hi = built(LIGHT), built(HEAVY)
font = TTFont(LATIN)
opt = subset.Options(); opt.layout_features = []; opt.notdef_outline = True
sub = subset.Subsetter(opt); sub.populate(unicodes=[ord("c")]); sub.subset(font)
order, glyf, gvar = font.getGlyphOrder(), font["glyf"], font["gvar"]
for ch in lo:
    name = "uni%04X" % ord(ch)
    a, b = glyph(lo[ch][0]), glyph(hi[ch][0])
    assert len(a.coordinates) == len(b.coordinates), ch
    glyf[name] = a
    a.recalcBounds(glyf)
    font["hmtx"][name] = (lo[ch][1], a.xMin)
    d = [(x2 - x1, y2 - y1) for (x1, y1), (x2, y2) in zip(a.coordinates, b.coordinates)]
    grow = hi[ch][1] - lo[ch][1]
    gvar.variations[name] = [TupleVariation({"wght": (0, 1, 1)}, d + [(0, 0), (grow, 0), (0, 0), (0, 0)])]
    for t in font["cmap"].tables: t.cmap[ord(ch)] = name
for t in font["cmap"].tables: t.cmap = {k: v for k, v in t.cmap.items() if k > 255}
for t in ("HVAR", "GSUB", "GPOS", "GDEF", "MVAR"):
    if t in font: del font[t]
font.flavor = "woff2"; font.save(OUT)
print(OUT, os.path.getsize(OUT), "bytes")
