"""Average the kick-off shape out of the lineup graphics of one window.

Only the matches played in the plan's own shape are read, since those are the
ones the eleven is drawn from. Every graphic of one shape is the same drawing,
so the readings are averaged and then folded about the middle: the drawing is
symmetric by construction, and folding takes the measurement error out of it.
"""
import json, sys, collections
sys.path.insert(0, '.')
import lineup

U = '/mnt/user-data/uploads/'

SRC = {
 'riera-a': ('dark', [
    ('2026-11-29', '26963a81-image.png'),
    ('2026-11-26', '792a7aef-image.png'),
    ('2026-10-31', '8d81a0c6-image.png')]),
 'ferguson-2008': ('light', [
    ('2008-04-29', '0245ab0c-image.png'),
    ('2008-04-23', '6a0e1ea1-image.png'),
    ('2007-12-12', 'be7b14e6-image.png'),
    ('2007-11-07', '2a3489d1-image.png'),
    ('2007-10-23', '6803a728-image.png')]),
 'enrique-433': ('dark', [
    ('2026-05-30', 'e3e08a1f-image.png'),
    ('2026-05-17', '5bdeb015-image.png'),
    ('2026-05-13', 'd66cbb81-image.png'),
    ('2026-05-10', 'd75e11c2-image.png'),
    ('2026-05-06', '31c666ce-image.png'),
    ('2026-05-02', '5b85f28d-image.png'),
    ('2026-04-28', 'dd67dd46-image.png'),
    ('2026-04-25', 'c4e3255d-image.png'),
    ('2026-04-22', 'b8741ff0-image.png'),
    ('2026-04-19', 'c6b0aaae-image.png')]),
 'paunovic-srb': ('dark', [
    ('2026-06-05', '6f567e42-image.png', 'right'),
    ('2026-05-31', '40970f56-image.png', 'right'),
    ('2026-03-31', 'baf20754-image.png', 'left'),
    ('2026-03-27', '24e21029-image.png', 'right'),
    ('2025-11-16', 'dbbf5c9c-image.png', 'left')]),
 'flick-433': ('dark', [
    ('2026-03-18', '3abe1df8-image.png'),
    ('2026-03-15', '667caa97-image.png'),
    ('2026-03-10', '2c191f9e-image.png'),
    ('2026-03-07', 'a86cb549-image.png'),
    ('2026-03-03', 'ef5ef352-image.png'),
    ('2026-02-28', '93c71d5f-image.png'),
    ('2026-02-22', '66fb8a9d-image.png'),
    ('2026-02-16', '9d1ea832-image.png'),
    ('2026-02-12', 'e0405ed7-image.png'),
    ('2026-02-07', 'ea9d7e52-image.png')]),
}


def shape_of(pid, logs):
    forms = {}
    for m in logs[pid]['matches']:
        forms[m['d']] = m.get('form') or '-'.join(str(len(l)) for l in m['xi'][1:])
    c = collections.Counter(forms.values())
    best = max(c.values()); tied = [f for f, n in c.items() if n == best]
    return max(tied, key=lambda f: max(d for d, ff in forms.items() if ff == f)), forms


def main():
    logs = json.load(open('match_logs.json'))
    out = {}
    for pid, (layout, files) in SRC.items():
        shape, forms = shape_of(pid, logs)
        sizes = [int(x) for x in shape.split('-')]
        reads = []; raw = []
        for entry in files:
            d, f = entry[0], entry[1]
            # Most windows are one club drawn on the same half every time; a
            # national team is at home in some of its matches and away in
            # others, so which half it is drawn on is given per graphic.
            side = entry[2] if len(entry) > 2 else 'right'
            if forms.get(d) != shape:
                print('  skip %s %s (%s, not %s)' % (pid, d, forms.get(d), shape))
                continue
            try:
                r = lineup.read(U + f, side, layout, sizes)
            except RuntimeError as e:
                # An advertisement drawn over the foot of the pitch can hide a
                # disc and put a brighter one of its own in its place. Every
                # graphic of one shape is the same drawing, so a graphic that
                # cannot be read is dropped and said so rather than guessed at.
                print('  LOST %s %s: %s' % (pid, d, e))
                continue
            # back to front, then across
            r.sort(key=lambda p: (-p[0], p[1]))
            lines, i = [], 0
            while i < len(r):
                j = i
                while j + 1 < len(r) and abs(r[j + 1][0] - r[i][0]) < 3.0:
                    j += 1
                lines.append(r[i:j + 1]); i = j + 1
            lines = lines[::-1]            # keeper first
            if [len(l) for l in lines[1:]] != sizes:
                raise RuntimeError('%s %s reads %s, the log says %s'
                                   % (pid, d, [len(l) for l in lines[1:]], sizes))
            reads.append(lines); raw.append({'d': d, 'lines': [[list(q) for q in l] for l in lines]})
        if not reads:
            continue
        dep = [sum(r[li][0][0] for r in reads) / len(reads)
               for li in range(1, len(sizes) + 1)]
        wid = []
        for li in range(1, len(sizes) + 1):
            n = sizes[li - 1]
            w = [sum(r[li][i][1] for r in reads) / len(reads) for i in range(n)]
            w = [(w[i] + 100.0 - w[n - 1 - i]) / 2.0 for i in range(n)]
            wid.append(w)
        out[pid] = {'raw': raw, 'shape': shape, 'n': len(reads),
                    'dates': [e[0] for e in files if forms.get(e[0]) == shape],
                    'dep': dep, 'wid': wid}
        print('%-14s %-8s from %d graphics' % (pid, shape, len(reads)))
        for li in range(len(sizes)):
            print('   dep %5.1f   wid %s' % (dep[li],
                  ' '.join('%5.1f' % x for x in wid[li])))
    json.dump(out, open('kickoff.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
