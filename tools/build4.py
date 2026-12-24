# -*- coding: utf-8 -*-
"""Build a plan from its window: eleven, kick-off, the two measured shapes.

The kick-off comes from kickoff.json, which is read off the Sofascore
formation graphics; everything else follows the rules in index.html.
"""
import sys, json, collections
sys.path.insert(0, '/home/claude/db/tools')
import derive, derive2

DEFP = {'CB', 'LB', 'RB'}
FWD = {'CF', 'SS', 'LWF', 'RWF'}
MINROW, MINCOL = 5, 13
lane_of = lambda c: 'L' if c <= 17 else 'R' if c >= 85 else 'C'


def build(pid, LOGS, AVG, KICK):
    shape, dates, lines, out, hist, SQ, by = derive2.pick_eleven(LOGS, pid)
    sizes = [int(x) for x in shape.split('-')]
    K = KICK[pid]
    if K['shape'] != shape:
        raise RuntimeError('kick-off is for %s, the window says %s' % (K['shape'], shape))
    raw = derive.kick_rows(K['dep'])
    cols = [derive.kick_cols(w) for w in K['wid']]
    perline = [n for n in sizes]
    klay, kexact = derive.anchor_on([raw[li] for li, n in enumerate(sizes)
                                     for _ in range(n)])
    krow = derive.kick_rows(K['dep'], klay)
    S = []
    for li, n in enumerate(sizes):
        for i in range(n):
            num, cnt, last, how = out[(li + 1, i)]
            played = [d for d in dates
                      if derive2.name_in(LOGS[pid], by[d], by[d]['xi'][li + 1][i]) == num]
            S.append(dict(line=li, idx=i, num=num, name=SQ[num], how=how,
                          kick=(krow[li], cols[li][i]),
                          kexact=kexact(raw[li]), played=played))
    # Each graphic is one match's picture of the shape, and how high the side
    # stood as a whole changes with the opponent: on this page the mean
    # outfield depth of one side runs from 37 per cent of the pitch in Munich
    # to 60 in Doha. Where the eleven is settled every man is averaged over
    # much the same matches and that difference cancels itself out. Where it
    # is not, a man whose only match was a deep one comes out deeper than a
    # man who played the high ones, which is the match talking and not the
    # shape. So every reading is taken against its own match's outfield mean
    # before the matches are averaged, and the window's own mean is added
    # back, which leaves the scale where it was. Width is left alone: a side
    # does not drift sideways the way it drifts up and down the pitch.
    gkname = {d: derive2.name_in(LOGS[pid], by[d], by[d]['xi'][0][0]) for d in dates}
    MDEP, MWID = {}, {}
    for d in dates:
        men = [x for x in AVG[pid] if x['d'] == d and x['name'] != gkname[d]]
        MDEP[d] = sum(x['dep'] for x in men) / len(men)
        MWID[d] = sum(x['wid'] for x in men) / len(men)
    GLOB = sum(MDEP.values()) / len(MDEP)
    GLOBW = sum(MWID.values()) / len(MWID)

    SIDE = derive.sides(sizes, [s['kick'][1] for s in S])
    for g, s in enumerate(S):
        s['role'], s['side'] = SIDE[g]
        a = [x for x in AVG[pid] if x['name'] == s['num'] and x['d'] in s['played']]
        s['proxy'] = False
        if not a:
            who = [(d, derive2.name_in(LOGS[pid], by[d], by[d]['xi'][s['line'] + 1][s['idx']]))
                   for d in dates]
            a = [x for x in AVG[pid] for d, num in who if x['d'] == d and x['name'] == num]
            s['proxy'] = True
        s['n'] = len(a)
        s['mdep'] = (sum(x['dep'] - MDEP[x['d']] for x in a) / len(a) + GLOB) if a else None
        s['mwid'] = (sum(x['wid'] - MWID[x['d']] for x in a) / len(a) + GLOBW) if a else None
    # The kick-off graphic draws one half of the pitch, so it is pinned: its
    # first and last lines go on the game's own first and last lines and the
    # widths come straight off it. The average-positions graphic is a whole
    # pitch, so it needs none of that. Every man goes exactly where Sofascore
    # drew him, up and across, in the proportions of the PES pitch and nothing
    # else: no anchoring onto the kick-off's outermost men, no stretching to
    # its widest. What the shape loses by not being pinned, it gains in being
    # true, and where the result leaves the game short of its two defenders or
    # its forward, the minimum vertical move is made later, to the deepest two
    # and the highest one, and to nobody else.
    for g, s in enumerate(S):
        s['meas'] = (derive.to_row(s['mdep']), derive.to_col(s['mwid']))
        s['mexact'] = (1 + (derive.TOPDEP - s['mdep']) / derive.STEP
                       if s['mdep'] is not None else None)
        Kk, M = s['kick'], s['meas']
        if M[0] is None or M[0] == Kk[0]:
            s['att'] = s['dfn'] = Kk
        elif M[0] < Kk[0]:
            s['att'], s['dfn'] = M, Kk
        else:
            s['att'], s['dfn'] = Kk, M
        s['pts'] = [Kk] if s['att'] == s['dfn'] == Kk else [Kk, s['att'] if s['att'] != Kk else s['dfn']]
    for s in S:
        s['exact'] = {k: (s['kexact'] if s[k] == s['kick'] else s['mexact'])
                      for k in ('kick', 'att', 'dfn')}
    for s in S:
        # anchoring each formation on its own can leave a man on three
        # different spots, so the label has to suit all of them
        s['pts'] = []
        for q in (s['kick'], s['att'], s['dfn']):
            if q not in s['pts']:
                s['pts'].append(q)
    res = []
    for s in S:
        lab, _ = derive.pick_label(s['role'], s['side'], s['pts'])
        m = dict(zip(s['pts'], lab))
        res.append({'name': s['name'], 'num': s['num'], 'role': s['role'],
                    'side': s['side'], 'how': s['how'], 'n': s['n'],
                    'proxy': s['proxy'], 'meas': list(s['meas']),
                    'kick': [m[s['kick']], s['kick'][0], s['kick'][1]],
                    'att': [m[s['att']], s['att'][0], s['att'][1]],
                    'def': [m[s['dfn']], s['dfn'][0], s['dfn'][1]],
                    'exact': {'kick': s['exact']['kick'], 'att': s['exact']['att'],
                              'def': s['exact']['dfn']},
                    # the column before legalising, so the gap between badge
                    # and measurement can be read across as well as up
                    'cols': {'kick': s['kick'][1], 'att': s['att'][1],
                             'def': s['dfn'][1]},
                    'held': {'kick': True, 'att': s['att'] == s['kick'],
                             'def': s['dfn'] == s['kick']}})
    forwards(S, res, len(sizes))
    halves(res)
    return {'shape': shape, 'dates': dates, 'players': res}


HALF = 20          # the halfway line falls between 20 and 21
BOTH = ('CMF', 'LMF', 'RMF')   # the midfield positions whose band crosses it
ONE = ('AMF', 'DMF')           # and the two that stay on one side of it


def halves(res):
    """Which halves of the pitch a man stands in across the three formations
       decides which midfield position describes him.

       AMF is allowed from 13 to 20, which is the opposition half, and DMF
       from 21 to 29, which is his own, while CMF, LMF and RMF run the whole
       way from 13 to 29 and so say nothing about which half he is in. A man
       above the halfway line in all three formations is therefore an
       attacking midfielder, one below it in all three a defensive midfielder,
       and one who stands in both a central midfielder.

       A name is only changed where the game allows the new one on that spot,
       which is what keeps a wide man wide: AMF and DMF may only stand between
       columns 18 and 84, so a left or right midfielder out on the touchline
       keeps his name whatever halves he visits."""
    for p in res:
        rows = [p[k][1] for k in ('kick', 'att', 'def')]
        want = ('AMF' if max(rows) <= HALF else
                'DMF' if min(rows) > HALF else 'CMF')
        for k in ('kick', 'att', 'def'):
            here = p[k][0]
            if here not in (ONE if want == 'CMF' else BOTH):
                continue
            if derive.legal(want, p[k][1], p[k][2]):
                p[k][0] = want


def forwards(S, res, nlines):
    """The front line of the kick-off is named by how many stand in it.

       One forward is a centre-forward. Two are both central, and the one who
       really plays deeper of the pair is the second striker. Three put a
       centre-forward in the middle and a winger on either side.

       The graphic draws any three-man line on the same three widths, so its
       wingers come out just inside the lane the game keeps for a winger. The
       name is the measurement here and the width is the schematic, so the
       winger is moved out to the edge of his lane rather than losing the
       name."""
    idx = [i for i, s in enumerate(S) if s['line'] == nlines - 1]
    if not idx:
        return
    idx.sort(key=lambda i: S[i]['kick'][1])
    n = len(idx)
    if n == 1:
        lab = {idx[0]: 'CF'}
    elif n == 2:
        deep = min(idx, key=lambda i: S[i]['mdep'] if S[i]['mdep'] is not None else 1e9)
        lab = {i: ('SS' if i == deep else 'CF') for i in idx}
    elif n == 3:
        lab = {idx[0]: 'LWF', idx[1]: 'CF', idx[2]: 'RWF'}
    else:
        return
    for i, name in lab.items():
        lo, hi = derive.BAND[name]
        row = S[i]['kick'][0]
        if not lo <= row <= hi:
            continue
        xl, xh = derive.hzone(name)
        col = min(xh, max(xl, S[i]['kick'][1]))
        old = res[i]['kick'][0]; was = tuple(S[i]['kick'])
        res[i]['kick'][0] = name; res[i]['kick'][2] = col
        for key in ('att', 'def'):
            if tuple(res[i][key][1:]) == was and res[i][key][0] == old:
                res[i][key][0] = name
                res[i][key][2] = col
            elif derive.legal(name, *res[i][key][1:]):
                # the other formation keeps the position the front line gave
                # him wherever the spot he was measured at still allows it
                res[i][key][0] = name


def legalise(r, rep, pid):
    """The game wants two defenders and a forward in every formation, and
       keeps every pair of badges apart."""
    pl = r['players']
    for key, lab in (('kick', 'kick-off'), ('att', 'in possession'), ('def', 'out of possession')):
        for i in sorted(range(len(pl)), key=lambda i: -pl[i]['exact'][key]):
            if sum(1 for p in pl if p[key][0] in DEFP) >= 2:
                break
            p = pl[i]
            if p[key][0] in DEFP:
                continue
            old = tuple(p[key]); s = lane_of(p[key][2])
            p[key] = ['LB' if s == 'L' else 'RB' if s == 'R' else 'CB',
                      max(derive.BAND['CB'][0], p[key][1]), p[key][2]]
            rep.append('%-14s %-16s %s %s %d -> %s %d  (two defenders needed)'
                       % (pid, lab, p['name'], old[0], old[1], p[key][0], p[key][1]))
        if not any(p[key][0] in FWD for p in pl):
            i = min(range(len(pl)), key=lambda i: pl[i]['exact'][key]); p = pl[i]
            old = tuple(p[key]); nr = min(derive.BAND['SS'][1], max(1, p[key][1])); s = lane_of(p[key][2])
            p[key] = ['LWF' if s == 'L' else 'RWF' if s == 'R' else ('CF' if nr <= 7 else 'SS'),
                      nr, p[key][2]]
            rep.append('%-14s %-16s %s %s %d -> %s %d  (a forward needed)'
                       % (pid, lab, p['name'], old[0], old[1], p[key][0], p[key][1]))
        # Nikola's rule: never two men on one flank position in a single
        # shape, so no formation reads as having two left-backs or two right
        # wingers. The flank offers three bands and they are ordered, so the
        # higher of the pair is lifted into the band above and the deeper one
        # dropped into the band below, whichever is the shorter move that the
        # game still allows. Only the label and the row move; nobody crosses
        # the pitch, because the lane is what makes him a flank player.
        LADDER = {'L': ('LWF', 'LMF', 'LB'), 'R': ('RWF', 'RMF', 'RB')}
        for side, chain in LADDER.items():
            for pos in chain:
                while True:
                    men = [p for p in pl if p[key][0] == pos]
                    if len(men) < 2:
                        break
                    men.sort(key=lambda p: p[key][1])          # highest first
                    k = chain.index(pos)
                    up = chain[k - 1] if k > 0 else None       # nearer the goal
                    down = chain[k + 1] if k + 1 < len(chain) else None
                    moves = []
                    if up:
                        p = men[0]
                        moves.append((abs(p[key][1] - derive.BAND[up][1]), p, up,
                                      derive.BAND[up][1]))
                    if down:
                        p = men[-1]
                        moves.append((abs(derive.BAND[down][0] - p[key][1]), p, down,
                                      derive.BAND[down][0]))
                    moves = [m for m in moves if derive.legal(m[2], m[3], m[1][key][2])]
                    # A man whose position in this shape is the one he holds
                    # from kick-off was there first and does not move, here as
                    # everywhere else. The one who arrives is the one who goes.
                    arriving = [m for m in moves if not m[1]['held'][key]]
                    if arriving:
                        moves = arriving
                    if not moves:
                        rep.append('%-14s %-16s two %s and nowhere to put the second'
                                   % (pid, lab, pos))
                        break
                    _, p, newpos, newrow = min(moves)
                    rep.append('%-14s %-16s %s %s %d -> %s %d  (two %s in one shape)'
                               % (pid, lab, p['name'], p[key][0], p[key][1],
                                  newpos, newrow, pos))
                    p[key] = [newpos, newrow, p[key][2]]

        # The man standing on his kick-off spot was there first and never
        # moves. The one who arrives with his real position takes the nearest
        # place the game allows him: nearest counting a position up the pitch
        # as worth the thirteen columns across that match the five up it, and
        # only a place his own position is legal on.
        placed = [(p[key][1], p[key][2]) for p in pl if p['held'][key]]
        clear = lambda r, c: all(abs(c - pc) >= MINCOL or abs(r - pr) >= MINROW
                                 for pr, pc in placed)
        for p in pl:
            if p['held'][key]:
                continue
            r0, c0 = p[key][1], p[key][2]
            if not clear(r0, c0):
                best = None
                for dr in range(-14, 15):
                    r = r0 + dr
                    if not 1 <= r <= 40:
                        continue
                    for dc in range(-60, 61):
                        c = c0 + dc
                        if not 1 <= c <= 101 or not clear(r, c):
                            continue
                        if not derive.legal(p[key][0], r, c):
                            continue
                        d = (dr * float(MINCOL) / MINROW) ** 2 + dc * dc
                        if best is None or d < best[0]:
                            best = (d, r, c)
                if best:
                    if best[1] != r0 or best[2] != c0:
                        rep.append('%-14s %-16s %s %s %d/%d -> %d/%d  (the spot was taken)'
                                   % (pid, lab, p['name'], p[key][0], r0, c0, best[1], best[2]))
                    p[key][1], p[key][2] = best[1], best[2]
            placed.append((p[key][1], p[key][2]))


def main():
    LOGS = json.load(open('/home/claude/db/tools/match_logs.json'))
    KICK = json.load(open('/home/claude/db/tools/kickoff.json'))
    pids = sys.argv[1:] or ['riera-a', 'ferguson-2008', 'flick-433', 'enrique-433', 'paunovic-srb']
    AVG = {p: json.load(open('/home/claude/db/tools/%s_avg.json' % p)) for p in pids}
    allr, rep = {}, []
    for pid in pids:
        r = build(pid, LOGS, AVG, KICK)
        legalise(r, rep, pid)
        allr[pid] = r
        print('== %s  %s  from %d matches' % (pid, r['shape'], len(r['dates'])))
        for p in r['players']:
            print('   %-14s kick %-4s %2d/%3d   att %-4s %2d/%3d   def %-4s %2d/%3d  (n=%d%s)'
                  % (p['name'], p['kick'][0], p['kick'][1], p['kick'][2],
                     p['att'][0], p['att'][1], p['att'][2],
                     p['def'][0], p['def'][1], p['def'][2], p['n'],
                     ', slot average' if p['proxy'] else ''))
    bad = 0
    for pid, r in allr.items():
        for key in ('kick', 'att', 'def'):
            pl = r['players']
            for i, p in enumerate(pl):
                if not derive.legal(p[key][0], p[key][1], p[key][2]):
                    print('ILLEGAL', pid, key, p['name'], p[key]); bad += 1
                for j in range(i + 1, len(pl)):
                    if abs(p[key][2] - pl[j][key][2]) < MINCOL and abs(p[key][1] - pl[j][key][1]) < MINROW:
                        print('TOO CLOSE', pid, key, p['name'], pl[j]['name']); bad += 1
    json.dump(allr, open('/home/claude/db/tools/plan_raw.json', 'w'),
              ensure_ascii=False, indent=1)
    print(); print('\n'.join(rep)); print('problems:', bad)


if __name__ == '__main__':
    main()
