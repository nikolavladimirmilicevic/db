"""Who and what the site cannot put a picture to.

Reads every tab of the real sheet, collects every footballer named and
every club named, and asks the lookups whether each one resolves. What
comes out are two lists: names for tools/faces_fetch.py to look up, and
clubs for the same tool with --clubs.

This is the whole point of being able to read the sheet: instead of
Nikola finding a bare row and reporting it, the gap is listed in one go.

Run: python3 -I tools/unplaced.py
     python3 -I tools/unplaced.py --write    (writes the two lists)
"""

import io
import json
import os
import re
import sys
import unicodedata
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

PUB = ("2PACX-1vRcuN1Z2cgPC9e4sx3j-8eR1wu0_SCIkJMXT8ysHhK2p3moGSD5tpY"
       "IuX6rZRgleylELTmRryB6pIsI")
SEASONS = {
    2027: ["528457305", "1812145198", "160889214", "493895695"],
    2026: ["1388852135", "1786756482", "2032154872", "2091593950"],
    2025: ["524448624", "1951291892", "158409025", "222006103"],
    2024: ["1653159394", "594423722", "1748337977", "357683424"],
    2023: ["888824251", "1833206681", "267862956", "20642164"],
    2022: ["66499520", "1395917262", "934274190", "285537155"],
    2021: ["1513973413", "1005506799", "1401607330", "969172742"],
    2020: ["1895303171", "0", "176368166", "606585396"],
}
LEGACY = ["1592260423", "1888339853"]
ADHOC = "279143934"


def fold(s):
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9 ]+", " ", s).strip()


def grab(gid):
    url = ("https://docs.google.com/spreadsheets/d/e/%s/pub?gid=%s"
           "&single=true&output=csv" % (PUB, gid))
    try:
        with urllib.request.urlopen(url, timeout=60) as r:
            return r.read().decode("utf-8", "replace")
    except Exception as e:
        print("  could not read tab %s (%s)" % (gid, e))
        return ""


def rows(csv_text):
    """Enough CSV for this: quoted fields with commas in them."""
    out, row, cell, q = [], [], [], False
    i = 0
    while i < len(csv_text):
        c = csv_text[i]
        if q:
            if c == '"':
                if i + 1 < len(csv_text) and csv_text[i + 1] == '"':
                    cell.append('"'); i += 1
                else:
                    q = False
            else:
                cell.append(c)
        elif c == '"':
            q = True
        elif c == ",":
            row.append("".join(cell)); cell = []
        elif c == "\n":
            row.append("".join(cell)); out.append(row); row, cell = [], []
        elif c != "\r":
            cell.append(c)
        i += 1
    if cell or row:
        row.append("".join(cell)); out.append(row)
    return out


def crest_map():
    path = os.path.join(ROOT, "crests", "index.txt")
    m = {}
    if os.path.exists(path):
        for row in io.open(path, encoding="utf-8").read().strip().split(";"):
            if "|" in row:
                k, v = row.split("|", 1)
                m[k] = v
    return m


def face_has(key):
    sh = os.path.join(ROOT, "faces", key[:2] + ".txt")
    if not os.path.exists(sh):
        return False
    for row in io.open(sh, encoding="utf-8").read().split(";"):
        if row.startswith(key + "|"):
            return True
    return False


def face_keys(name):
    parts = [p for p in fold(name).split() if p]
    if not parts:
        return []
    if len(parts) == 1:
        return [parts[0]]
    return [parts[0] + "".join(parts[1:]), "".join(parts),
            parts[0][0] + parts[-1]]


def club_known(name, m, words):
    k = re.sub(r"\s+", " ", fold(name))
    if k in m:
        return True
    seen = {words[w] for w in k.split() if w in words}
    return len(seen) == 1


def main():
    write = "--write" in sys.argv
    men, clubs = {}, set()

    gids = [(y, g) for y, gg in SEASONS.items() for g in gg] + \
           [(2019, LEGACY[0]), (2018, LEGACY[1]), (0, ADHOC)]
    print("reading %d tabs" % len(gids))
    for year, gid in gids:
        txt = grab(gid)
        if not txt:
            continue
        iP = iC = None
        best = []
        for row in rows(txt):
            head = [fold(c) for c in row]
            first = head[0] if head else ""
            # Any header row starts a new block, so the columns of the last
            # one must not be read into the rows of this one. A date row
            # under "Datum" is the commonest way that goes wrong.
            if first in ("datum", "deaf boys", "rang", "tim", "igrac", "") or \
               first.startswith("deaf boys"):
                iP = iC = None
                best = []
                if "igrac" in head:
                    iP = head.index("igrac")
                if "tim" in head:
                    iC = head.index("tim")
                # A tournaments header: the best man in each line of the team.
                best = [i for i, h in enumerate(head) if h.startswith("najbolji")]
                if iP is None and iC is None and not best:
                    continue
                continue
            club = ""
            if iC is not None and iC < len(row) and row[iC].strip():
                club = row[iC].strip()
                clubs.add(club)
            if iP is not None and iP < len(row) and row[iP].strip():
                men.setdefault(row[iP].strip(), (club, year))
            for i in best:
                if i < len(row) and row[i].strip():
                    men.setdefault(row[i].strip(), (club, year))

    print("the sheet names %d men and %d clubs" % (len(men), len(clubs)))

    out = {"men": [[n, c, y] for n, (c, y) in sorted(men.items())],
           "clubs": sorted(clubs)}
    io.open(os.path.join(HERE, "sheet_names.json"), "w",
            encoding="utf-8").write(json.dumps(out, ensure_ascii=False))
    print("written to tools/sheet_names.json")
    print("tools/unplaced.mjs asks the site which of these it cannot show")
    return 0


if __name__ == "__main__":
    sys.exit(main())
