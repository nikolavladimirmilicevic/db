"""Write everything derived back into index.html, in one pass.

Until now the splice was done by hand each time a rule changed, which is how
five fields once got deleted from four plans. Everything the tools work out
goes through here instead: the three shapes, the playing styles and the
fourteen setting values. Nothing else in the page is touched.

Two things are deliberately left alone. The note beside each setting is prose
rather than output, so the script never writes one; when a value changes it
says so and the note is rewritten by hand. And the two screen-read plans have
their styles printed on the photograph they came from, so those are data and
not something to derive.

    python3 -I apply.py          what would change
    python3 -I apply.py --write  change it
"""
import io, json, os, re, sys

D = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, D)
import settings as S
import styles as STY

PAGE = os.path.join(os.path.dirname(D), 'index.html')
DERIVED = ('riera-a', 'ferguson-2008', 'flick-433', 'enrique-433', 'paunovic-srb')
STATIC = ('meta-4213', 'diamond-4312')
ROW = re.compile(r"P\('([^']*)','([^']*)',"
                 r"\['(\w+)',([\d.]+),([\d.]+)\],"
                 r"\['(\w+)',([\d.]+),([\d.]+)\],"
                 r"\['(\w+)',([\d.]+),([\d.]+)\]\)")


def blocks(t):
    """Where each plan object starts and ends. Found by counting brackets,
       because searching for the next ']},' lands on the end of some inner
       array instead and takes four fields of the plan with it."""
    out = {}
    for m in re.finditer(r"\{id:'([a-z0-9-]+)'", t):
        i, d = m.start(), 0
        for j in range(i, len(t)):
            if t[j] == '{':
                d += 1
            elif t[j] == '}':
                d -= 1
                if d == 0:
                    out[m.group(1)] = (i, j + 1)
                    break
    return out


def rows_of(blk):
    return [m for m in ROW.finditer(blk)]


def want_rows(pid, raw, page_rows):
    """The eleven P() rows this plan should carry. The keeper has no derived
       shape, so he keeps the one the page already holds."""
    st = STY.of_plan(raw['players'])
    by = {p['name']: p for p in raw['players']}
    out = []
    for m in page_rows:
        name = m.group(1)
        if name not in by:                      # the goalkeeper
            out.append(m.group(0))
            continue
        p, s = by[name], st[name]
        out.append("P('%s','%s',['%s',%d,%d],['%s',%d,%d],['%s',%d,%d])" % (
            name, s,
            p['kick'][0], p['kick'][1], p['kick'][2],
            p['att'][0], p['att'][1], p['att'][2],
            p['def'][0], p['def'][1], p['def'][2]))
    return out


def main(write):
    t = io.open(PAGE, encoding='utf-8').read()
    logs = json.load(open(os.path.join(D, 'match_logs.json')))
    raws = json.load(open(os.path.join(D, 'plan_raw.json')))
    statics = json.load(open(os.path.join(D, 'static_rows.json')))
    changes, notes = [], []

    for pid in DERIVED + STATIC:
        i, j = blocks(t)[pid]
        blk = t[i:j]
        new = blk

        # the three shapes and the playing style
        pr = rows_of(blk)
        if pid in DERIVED:
            fresh = want_rows(pid, raws[pid], pr)
        else:
            fresh, k = [], 0
            for m in pr:
                if m.group(3) == 'GK':
                    fresh.append(m.group(0))
                    continue
                g, s = m.groups(), statics[pid][k]; k += 1
                fresh.append("P('%s','%s',['%s',%d,%d],['%s',%d,%d],['%s',%d,%d])" % (
                    g[0], g[1], s['pos'], s['row'], s['col'],
                    s['pos'], s['row'], s['col'], s['pos'], s['row'], s['col']))
        for m, f in zip(pr, fresh):
            if m.group(0) != f:
                changes.append('%-14s %s' % (pid, m.group(1)))
                new = new.replace(m.group(0), f)

        # the fourteen setting values, notes left as they are
        if pid in DERIVED:
            a = S.agg(logs[pid]['matches'])
            want = dict(S.settings(a))
            want.update(S.advanced(a, raws[pid]))
            for k, v in want.items():
                pat = re.compile(r"\['%s','([^']*)'" % re.escape(k))
                m = pat.search(new)
                if m and m.group(1) != str(v):
                    notes.append('%-14s %-12s %r -> %r' % (pid, k, m.group(1), str(v)))
                    new = new[:m.start()] + "['%s','%s'" % (k, v) + new[m.end():]

        t = t[:i] + new + t[j:]

    # The window line tells the reader how many of the ten matches were
    # actually started in the plan's formation, because the badges rest on
    # those and every figure on the page rests on all ten. A new match can
    # make that sentence a lie, so it is checked here rather than trusted.
    import collections
    WORD = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five',
            6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten'}
    stale = []
    for pid in DERIVED:
        i, j = blocks(t)[pid]
        w = re.search(r"window:'([^']*)'", t[i:j]).group(1)
        n = collections.Counter(m['form'] for m in logs[pid]['matches'])[raws[pid]['shape']]
        said = WORD[n] + ' of the ten' if n < 10 else 'All ten'
        if said.lower() not in w.lower():
            stale.append('%-14s window should say %r (%d of %d in %s)'
                         % (pid, said, n, len(logs[pid]['matches']), raws[pid]['shape']))
    print('window lines out of date:', len(stale))
    for s in stale:
        print('  ', s)

    # Any field a setting reads that is not on every match in the window.
    # Averaging over whatever is present is reasonable, hiding it is not.
    thin = []
    for pid in DERIVED:
        a = S.agg(logs[pid]['matches'])
        for k, n in sorted(a['n'].items()):
            if n < a['n_all']:
                thin.append('%-14s %-5s on %d of %d matches' % (pid, k, n, a['n_all']))
    print('fields a setting reads that are not on every match:', len(thin))
    for s in thin:
        print('  ', s)

    # A badge does not always sit where the man was measured: the bands clamp
    # him, a position may be held by someone who was there first, and two men
    # cannot stand within five rows and thirteen columns of each other. Small
    # gaps are rounding. A gap of three rows or more changes how the shape
    # reads and belongs in the prose, so it is listed on every run.
    far = []
    for pid in DERIVED:
        for p in raws[pid]['players']:
            for k in ('kick', 'att', 'def'):
                g = abs(int(round(p['exact'][k])) - p[k][1])
                if g >= 3:
                    far.append('%-14s %-20s %-4s measured row %2d, badge %s %2d  (%d rows)'
                               % (pid, p['name'], k, int(round(p['exact'][k])),
                                  p[k][0], p[k][1], g))
                # and the same across, because a dimension is never checked
                # alone: five rows and thirteen columns are the same distance
                # to the spacing rule, so three rows match eight columns
                c = abs(p.get('cols', {}).get(k, p[k][2]) - p[k][2])
                if c >= 8:
                    far.append('%-14s %-20s %-4s measured col %2d, badge %s %2d  (%d columns)'
                               % (pid, p['name'], k, p['cols'][k], p[k][0], p[k][2], c))
    # Which two men the game's minimum pulls back is decided by measured
    # depth alone, so it need not be the centre-backs: a full-back standing
    # deeper takes the badge instead and reads LB or RB by his lane. Where
    # the second and third deepest are close the choice is fragile, and one
    # more match can hand the badge to a different man, so the margin is
    # reported rather than left to be discovered.
    close = []
    for pid in DERIVED:
        for k, lab in (('att', 'in possession'), ('def', 'out of possession')):
            o = sorted(raws[pid]['players'], key=lambda p: -p['exact'][k])
            if len(o) < 3:
                continue
            m = o[1]['exact'][k] - o[2]['exact'][k]
            pulled = o[1][k][1] - int(round(o[1]['exact'][k])) >= 1
            if m < 1.0 and pulled:
                close.append('%-14s %-16s %s keeps the last line by %.1f of a '
                             'position over %s (%s)'
                             % (pid, lab, o[1]['name'], m, o[2]['name'],
                                o[2]['kick'][0]))
    print('fragile choices for the two defenders the game needs:', len(close))
    for c in close:
        print('  ', c)

    print('badges far from the measurement:', len(far))
    for f in far:
        print('  ', f)

    print('shape or style changed:', len(changes))
    for c in changes:
        print('  ', c)
    print('setting values changed:', len(notes), '(each one needs its note rewritten)')
    for n in notes:
        print('  ', n)
    if write:
        io.open(PAGE, 'w', encoding='utf-8').write(t)
        print('written')
    else:
        print('dry run, nothing written')


if __name__ == '__main__':
    main('--write' in sys.argv)
