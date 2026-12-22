"""Average-position graphics as the browser draws them in these screenshots:
two portrait pitches side by side, one team on each, every man a filled disc
with his shirt number in it."""
import cv2, numpy as np, pytesseract


def pitches(img):
    """The two pitches are thin light rectangles on the dark page."""
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    m = ((g > 110) * 255).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    cs, _ = cv2.findContours(m, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    out = []
    for c in cs:
        x, y, w, h = cv2.boundingRect(c)
        if 180 < w < 400 and 300 < h < 520 and 1.2 < h / float(w) < 2.0:
            out.append((x, y, w, h))
    out.sort(key=lambda r: r[0])
    keep = []
    for r in out:
        if not any(abs(r[0] - k[0]) < 60 and abs(r[1] - k[1]) < 60 for k in keep):
            keep.append(r)
    return keep


def discs(img, rect):
    """Every disc on the pitch. They are drawn as circles of one size, about
       thirty-two pixels across, so the circle finder picks them out and leaves
       the halfway line, the centre circle and the arrow alone."""
    x, y, w, h = rect
    sub = img[y:y + h, x:x + w]
    g = cv2.medianBlur(cv2.cvtColor(sub, cv2.COLOR_BGR2GRAY), 3)
    c = cv2.HoughCircles(g, cv2.HOUGH_GRADIENT, dp=1, minDist=20, param1=90,
                         param2=18, minRadius=12, maxRadius=19)
    out = []
    if c is not None:
        for px, py, pr in np.round(c[0]).astype(int):
            out.append({'x': int(px), 'y': int(py), 'r': float(pr)})
    return out, sub


def read(sub, d, hard=False):
    """The number inside one disc, voted over several crops and settings."""
    g = cv2.cvtColor(sub, cv2.COLOR_BGR2GRAY)
    votes = {}
    pads = [int(d['r']) - k for k in (1, 2, 3)]
    if hard:
        pads = [int(d['r']) - k for k in (0, 1, 2, 3, 4, 5)]
    for pad in pads:
        if pad < 4:
            continue
        c = g[max(0, d['y'] - pad):d['y'] + pad, max(0, d['x'] - pad):d['x'] + pad]
        if c.size == 0:
            continue
        for sc in ((6, 8, 10, 12, 16, 20) if hard else (8, 12, 16)):
            c2 = cv2.resize(c, None, fx=sc, fy=sc, interpolation=cv2.INTER_CUBIC)
            if c2.mean() < 128:
                c2 = 255 - c2
            c2 = cv2.threshold(c2, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]
            c2 = cv2.copyMakeBorder(c2, 40, 40, 40, 40, cv2.BORDER_CONSTANT, value=255)
            for psm in ('7', '8', '10', '13'):
                t = pytesseract.image_to_string(
                    c2, config='--psm ' + psm + ' -c tessedit_char_whitelist=0123456789').strip()
                if t.isdigit() and 1 <= int(t) <= 99:
                    votes[int(t)] = votes.get(int(t), 0) + 1
    return votes


def extract(path, want, gk):
    img = cv2.imread(path)
    best = None
    for rect in pitches(img):
        ds, sub = discs(img, rect)
        if len(ds) < 9:
            continue
        for d in ds:
            d['votes'] = read(sub, d)
        sc = sum(max([v for k, v in d['votes'].items() if k in want], default=0) for d in ds)
        if best is None or sc > best[0]:
            best = (sc, rect, ds)
    if best is None:
        return None
    sc, rect, ds = best
    pairs = sorted(((v, k, i) for i, d in enumerate(ds)
                    for k, v in d['votes'].items() if k in want), reverse=True)
    used, taken = set(), set()
    for v, k, i in pairs:
        if k in used or i in taken:
            continue
        ds[i]['n'] = k; used.add(k); taken.add(i)
    for d in ds:
        d.setdefault('n', None); d.pop('votes', None)
    missing = sorted(want - used)
    blanks = [d for d in ds if d['n'] is None]
    # Second pass over the discs still unread, looking only for the numbers
    # still missing: two or three candidates instead of ninety-nine, which is
    # a far easier question to put to the reader.
    if missing and blanks:
        img2 = cv2.imread(path)
        x, y, w, h = rect
        sub = img2[y:y + h, x:x + w]
        for d in blanks:
            v = read(sub, d, hard=True)
            d['second'] = {k: n for k, n in v.items() if k in missing}
        pairs = sorted(((n, k, i) for i, d in enumerate(blanks)
                        for k, n in d.get('second', {}).items()), reverse=True)
        for n, k, i in pairs:
            if k in used or blanks[i]['n'] is not None:
                continue
            blanks[i]['n'] = k; used.add(k)
        missing = sorted(want - used)
        blanks = [d for d in ds if d['n'] is None]
    for d in ds:
        d.pop('second', None)
    if len(missing) == 1 and len(blanks) == 1:
        blanks[0]['n'] = missing[0]; missing = []
    return {'rect': rect, 'w': rect[2], 'h': rect[3], 'dots': ds,
            'missing': missing, 'blanks': len([d for d in ds if d['n'] is None])}
