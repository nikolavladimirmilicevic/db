"""Read the eleven kick-off positions out of a Sofascore lineup graphic.

The lineup graphic draws both teams on one horizontal pitch, each on its own
half, so a team's shape is a picture on half a pitch. Every player is an avatar
disc with a rating badge hanging under it; the disc is the position marker, the
badge is not, so the reader looks for discs and ignores what hangs off them.

Two layouts are handled, the dark one and the light one, by measuring every
pixel against the pitch's own colour rather than against a fixed green.
"""
import cv2, numpy as np

RAD = {'dark': 19, 'light': 34}


def _runs(m, axis):
    """The longest unbroken run of line pixels along each row or column."""
    if axis == 0:
        m = m.T
    out = []
    for i, line in enumerate(m):
        best = (0, 0, 0); cur = 0
        for j, v in enumerate(line):
            if v:
                cur += 1
                if cur > best[0]: best = (cur, j - cur + 1, j)
            else:
                cur = 0
        out.append((i, best[0], best[1], best[2]))
    return out


def pitch(im):
    """The pitch rectangle and the halfway line.

    A browser screenshot is full of straight edges, so the pitch is not looked
    for as the longest lines on the page but as the one rectangle whose two
    sides and halfway line all run between the same two heights."""
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    dark = g.mean() < 110
    if not dark:
        # the light page draws no touchline: the pitch is simply the green
        # card, and only the halfway line inside it is painted on
        hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
        gr = cv2.inRange(hsv, (35, 40, 40), (90, 255, 220))
        gr = cv2.morphologyEx(gr, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
        n, lab, st, ce = cv2.connectedComponentsWithStats(gr, 8)
        best = max(range(1, n), key=lambda i: st[i][4]) if n > 1 else None
        if best is None or st[best][4] < g.size * 0.02:
            return None
        x, y, w, h, _ = st[best]
        return dict(top=y, bot=y + h, left=x, right=x + w,
                    half=x + w / 2.0, dark=False)
    k = cv2.getStructuringElement(cv2.MORPH_RECT, (9, 9))
    th = cv2.morphologyEx(g, cv2.MORPH_TOPHAT, k)
    m = th > (10 if dark else 18)
    h, w = g.shape
    cols = [r for r in _runs(m, 0) if r[1] > h * 0.22]
    best = None
    for x, ln, y0, y1 in cols:
        grp = [c for c in cols if abs(c[2] - y0) < 15]
        if len(grp) < 3:
            continue
        left, right = grp[0][0], grp[-1][0]
        span = right - left
        mid = [c for c in grp if abs(c[0] - (left + right) / 2) < span * 0.02]
        if not mid or span < w * 0.3:
            continue
        if best is None or span > best[0]:
            best = (span, left, right, y0, sum(c[0] for c in mid) / len(mid))
    if best is None:
        return None
    span, left, right, top, half = best
    # the foot of the pitch is often hidden under a banner, and the drawing
    # keeps one shape, so where no bottom line shows the height is taken from
    # the width.
    rows = [r for r in _runs(m, 1)
            if r[1] > span * 0.95 and abs(r[2] - left) < 6 and r[0] > top + 200]
    bot = rows[0][0] if rows else top + round(span * 0.6120)
    return dict(top=top, bot=bot, left=left, right=right, half=half, dark=dark)


def discs(im, box, rad, ladder=(26, 32, 22, 40, 18, 46, 14)):
    """Every avatar disc on the pitch, by its centre.

    A disc is found twice over: first as a seed, by eroding away everything
    thinner than a disc, and then re-centred on the widest point of its own
    neighbourhood, so that a badge hanging off the bottom cannot drag the
    reading sideways."""
    P = im[box['top']:box['bot'], box['left']:box['right']]
    med = np.median(P.reshape(-1, 3), axis=0)
    diff = np.abs(P.astype(int) - med).max(axis=2)
    # A kit the colour of the grass hides a disc at one threshold and a shadow
    # invents one at another, so every threshold is read and the readings are
    # pooled: a disc found twice at the same spot is one disc, and the widest
    # twenty-two of the pool are the players.
    pool = []
    for th in ladder:
        m = ((diff > th) * 255).astype(np.uint8)
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
        e = cv2.erode(m, np.ones((rad - 6, rad - 6), np.uint8))
        n, lab, st, ce = cv2.connectedComponentsWithStats(e, 8)
        seeds = [(float(ce[i][0]), float(ce[i][1])) for i in range(1, n)
                 if st[i][4] > rad * 6]
        dt = cv2.distanceTransform(m, cv2.DIST_L2, 5)
        for sx, sy in seeds:
            x0, y0 = max(int(sx) - rad, 0), max(int(sy) - rad, 0)
            win = dt[y0:int(sy) + rad, x0:int(sx) + rad]
            if win.size == 0:
                continue
            _, mx, _, loc = cv2.minMaxLoc(win)
            if mx < rad * 0.55:
                continue
            cx, cy = x0 + loc[0], y0 + loc[1]
            # nothing is drawn half off the pitch, so a peak on the line is a
            # mark of the drawing, not a player
            if not (rad * 0.8 < cx < diff.shape[1] - rad * 0.8
                    and rad * 0.8 < cy < diff.shape[0] - rad * 0.8):
                continue
            pool.append((cx, cy, float(mx)))
    merged = []
    for x, y, r in sorted(pool, key=lambda t: -t[2]):
        for i, (a, b, s, c) in enumerate(merged):
            if abs(x - a) < rad and abs(y - b) < rad:
                merged[i] = ((a * c + x) / (c + 1), (b * c + y) / (c + 1), s, c + 1)
                break
        else:
            merged.append((float(x), float(y), r, 1))
    merged.sort(key=lambda t: (-t[3], -t[2]))
    keep = [(x, y) for x, y, s, c in merged[:22]]
    if len(keep) == 22:
        yield [(x + box['left'], y + box['top']) for x, y in keep]


def _sizes(team, side, box):
    """How many players stand on each drawn line, back to front."""
    xs = sorted((p[0] for p in team), reverse=(side == 'right'))
    out, i = [], 0
    while i < len(xs):
        j = i
        while j + 1 < len(xs) and abs(xs[j + 1] - xs[i]) < (box['right'] - box['left']) * 0.015:
            j += 1
        out.append(j + 1 - i)
        i = j + 1
    return out[1:] if out and out[0] == 1 else out


def read(path, side, layout='dark', sizes=None):
    """The eleven of one side, as (depth, width) in that side's own frame.

    depth runs 0 at the team's own goal line to 100 at the halfway line, width
    0 to 100 across the pitch with the team attacking away from its own goal.
    Players that the graphic draws on one line share a depth exactly, so the
    readings are clustered and each cluster takes its mean."""
    im = cv2.imread(path)
    box = pitch(im)
    if box is None:
        raise RuntimeError('no pitch in ' + path)
    half = box['half']
    team = None
    for d in discs(im, box, RAD[layout]):
        for s in ('left', 'right'):
            t = [p for p in d if (p[0] < half) == (s == 'left')]
            if len(t) != 11:
                continue
            if sizes and _sizes(t, s, box) != list(sizes):
                continue
            if team is None or s == side:
                team, side = t, s
        if team is not None:
            break
    if team is None:
        raise RuntimeError('no eleven that stands in %s on %s' % (sizes, path))
    W = box['right'] - box['left']
    H = box['bot'] - box['top']
    halfw = W / 2.0
    out = []
    for x, y in team:
        if side == 'left':
            dep = (x - box['left']) / halfw * 100.0
            wid = (y - box['top']) / H * 100.0
        else:
            dep = (box['right'] - x) / halfw * 100.0
            wid = (box['bot'] - y) / H * 100.0
        out.append([dep, wid])
    # every line the graphic draws is symmetric about the middle, so the
    # eleven together mark the centre far more steadily than any one disc,
    # and the drawing is not centred on the pitch rectangle anyway.
    mid = sum(p[1] for p in out) / len(out)
    for p in out:
        p[1] += 50.0 - mid
    # a drawn line shares one depth: cluster and flatten
    out.sort(key=lambda p: p[0])
    i = 0
    while i < len(out):
        j = i
        while j + 1 < len(out) and out[j + 1][0] - out[i][0] < 3.0:
            j += 1
        mean = sum(p[0] for p in out[i:j + 1]) / (j + 1 - i)
        for p in out[i:j + 1]:
            p[0] = mean
        i = j + 1
    return out
