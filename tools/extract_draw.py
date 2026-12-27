#!/usr/bin/env python3
"""Lift the group draw out of index.html into a module Node can import, so
it can be run tens of thousands of times without a browser. Regenerate it
whenever the draw changes; never edit the output.

    python3 tools/extract_draw.py && node tools/draw_fairness.mjs 2500
"""
import io, re
t = io.open('/home/claude/db/index.html', encoding='utf-8').read()
a = t.index('const CLUBS = [')
b = t.index('function checks(groups)')
core = t[a:b]
rnd_a = t.index('function rndInt(n){')
rnd_b = t.index('function rndId(len)')
rnd = t[rnd_a:rnd_b]
io.open('draw_core.mjs', 'w', encoding='utf-8').write(
    "/* Lifted verbatim out of index.html so the draw can be run a hundred\n"
    "   thousand times without a browser. If this file and the page ever\n"
    "   disagree, the file is the stale one: it is regenerated, not edited. */\n"
    + rnd + "\n" + core +
    "\nexport { CLUBS, POTS, NG, MIXED, solve, solveOnce, shapeOf, shuffle };\n")
print('extracted', len(core) + len(rnd), 'bytes')
