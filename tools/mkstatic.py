"""The two plans with no fluid formation, straight off their Game Plan screen.

A line's height on the picture is turned into a grid position with the one
scale the whole app uses: position 3 sits 14.90 per cent down the pitch,
position 35 sits 78.20, and each position between them is worth 1.978125 per
cent.  A width is read the same way, one per cent of the pitch to a column."""
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import derive

ANCHOR_ROW, ANCHOR_PCT, STEPPCT = 3, 14.90, 1.978125


def row_of(top):
    """Where a line falls exactly between two positions, as the meta's holding
       line does, it is read as the higher of the two."""
    x = round(ANCHOR_ROW + (top - ANCHOR_PCT) / STEPPCT, 6)
    whole = int(x // 1)
    return whole + (0 if x - whole <= 0.5 else 1)


def col_of(left):
    return int(round(left)) + 1


def build(pid, src):
    out = []
    for ln in src['lines']:
        r = row_of(ln['top'])
        for i, w in enumerate(ln['left']):
            pos = ln['pos']
            if pos == 'LBRB':
                pos = 'LB' if i == 0 else 'RB'
            out.append({'pos': pos, 'row': r, 'col': col_of(w)})
    return out


if __name__ == '__main__':
    S = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                    'static.json')))
    res = {}
    for pid, src in S.items():
        if pid.startswith('_'):
            continue
        res[pid] = build(pid, src)
        print('==', pid, src['shape'])
        for p in res[pid]:
            print('   %-4s %3d / %3d' % (p['pos'], p['row'], p['col']))
    json.dump(res, open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                     'static_rows.json'), 'w'), indent=1)
