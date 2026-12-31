"""The men a name search cannot settle, found through their club's squad.

A search for "Gabi" or "Arthur" or "Claudio Bravo" comes back with dozens of
answers and no way to choose between them, so tools/faces_fetch.py rightly
refuses to guess. But the sheet says which club the man played for, and a
club's squad is a list of thirty men: inside it a single name is usually
unambiguous.

So this asks the API for the squad of each club that still has a man without
a photograph, and matches within it. Where two men in the same squad answer
to the name, it takes neither, because that is a coin toss.

Reads tools/unplaced_men.txt ("name|club" a line) and the badge index for
club ids. Writes into faces/extra.json, the same place the search writes.

    python3 -I tools/faces_squads.py
    python3 -I tools/faces_squads.py --write
"""

import io
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "faces", "extra.json")
HOST = "https://v3.football.api-sports.io"

CLUB_DROP = set("""fc afc ac acf as sc ssc cf cfc cd rcd ud sd rc us ss sv vfb
vfl tsg fsv bsc sk nk hnk fk bk if cp bc ca ad ogc osc losc calcio club de the
olympique stade balompie amsterdam rotterdam enschede alsace almelo""".split())


def fold(s):
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", s)).strip()


def club_key(s):
    s = fold(str(s or "").replace("&", " and "))
    return s


def club_key_short(s):
    return " ".join(w for w in club_key(s).split()
                    if w not in CLUB_DROP and not w.isdigit())


def crest_words(m):
    """The page's last resort, spelt the same way here.

    The index names Flamengo but not "CR Flamengo", and the page still finds
    the badge because one key and only one has the word "flamengo" in it.
    This tool asked for an exact key and so could not reach a quarter of the
    men it was looking for.
    """
    seen, own = {}, {}
    for k, v in m.items():
        if " " not in k:
            own[k] = v
        for w in k.split():
            if len(w) < 3:
                continue
            if w not in seen:
                seen[w] = v
            elif seen[w] != v:
                seen[w] = ""
    seen.update(own)
    return {w: v for w, v in seen.items() if v}


def club_id(club, m, words):
    k, ks = club_key(club), club_key_short(club)
    tid = m.get(k) or m.get(ks)
    if tid:
        return tid
    hits = {words[w] for w in ks.split() if w in words}
    return list(hits)[0] if len(hits) == 1 else None


def crest_ids():
    path = os.path.join(ROOT, "crests", "index.txt")
    m = {}
    if os.path.exists(path):
        for row in io.open(path, encoding="utf-8").read().strip().split(";"):
            if "|" in row:
                k, v = row.split("|", 1)
                m[k] = v
    return m


def ask(path, params, key):
    url = HOST + path + "?" + urllib.parse.urlencode(params)
    rq = urllib.request.Request(url, headers={"x-apisports-key": key})
    with urllib.request.urlopen(rq, timeout=45) as r:
        return json.loads(r.read().decode("utf-8"))


def matches(asked, man):
    """Is this squad member the man the sheet means?

    A one-word name is the commonest case here, and in a squad it is enough:
    Flamengo have one Allan. The whole name, the surname alone and the
    initial-and-surname form all count.
    """
    a = fold(asked)
    full = fold(man)
    if not a or not full:
        return False
    if a == full:
        return True
    aw, fw = a.split(), full.split()
    if len(aw) == 1:
        # One word: his first name, his last name, or the whole of a
        # one-word playing name.
        return aw[0] == fw[0] or aw[0] == fw[-1]
    if aw[-1] == fw[-1] and (aw[0] == fw[0] or aw[0][0] == fw[0][0]):
        return True
    # "Arthur Melo" where the API writes "Arthur": every word asked for is
    # in the name held, or the other way round.
    return set(aw) <= set(fw) or set(fw) <= set(aw)


def main():
    write = "--write" in sys.argv
    key = os.environ.get("APIFOOTBALL_KEY", "").strip()
    if not key:
        stash = os.path.expanduser("~/.apifootball_key")
        if os.path.exists(stash):
            key = io.open(stash, encoding="utf-8").read().strip()
    if not key:
        print("no key: export APIFOOTBALL_KEY, or ~/.apifootball_key")
        return 1

    want = []
    for line in io.open(os.path.join(HERE, "unplaced_men.txt"), encoding="utf-8"):
        line = line.strip()
        if line and not line.startswith("#"):
            bits = [b.strip() for b in line.split("|")]
            name = bits[0]
            club = bits[1] if len(bits) > 1 else ""
            # The league year runs September to August, so its 2027 is the
            # API's 2026 season.
            year = int(bits[2]) - 1 if len(bits) > 2 and bits[2].isdigit() else 0
            want.append((name, club, year))

    ids = crest_ids()
    known = {}
    if os.path.exists(OUT):
        known = json.load(io.open(OUT, encoding="utf-8"))

    # One call a club, however many of its men are missing.
    # A row from the 2021 season can name a man who joined in January or
    # left in the summer, and the API files him under the season he played
    # the league in. So the season either side is tried too, newest first,
    # and a man found in one is not looked for in the next.
    spread = [0, -1, 1]
    if "--here" in sys.argv:
        spread = [0]
    byClub = {}
    words = crest_words(ids)
    for name, club, year in want:
        tid = club_id(club, ids, words)
        if not tid:
            continue
        for d in spread:
            byClub.setdefault((tid, year + d if year else 0), []).append((name, club))
    print("%d men at %d clubs the API knows" %
          (sum(len(v) for v in byClub.values()), len(byClub)))

    found = unsure = 0
    found_names = set()
    # Newest season first, so a man who appears in two is taken from the
    # one the sheet actually named.
    def order(item):
        (tid, year), _ = item
        return (tid, -year)

    for (tid, year), men in sorted(byClub.items(), key=order):
        squad, stop = [], False
        if year:
            # The men in that club in that season, which is the only list
            # that can settle a row from years ago.
            page, pages = 1, 1
            while page <= min(pages, 3):
                try:
                    body = ask("/players", {"team": tid, "season": year,
                                            "page": page}, key)
                except Exception as e:
                    print("could not reach the API (%s); stopping" % e)
                    stop = True
                    break
                pages = ((body.get("paging") or {}).get("total")) or 1
                squad += [r.get("player") or {} for r in (body.get("response") or [])]
                page += 1
                if page <= min(pages, 3):
                    time.sleep(0.4)
            if stop:
                break
        if not squad:
            try:
                body = ask("/players/squads", {"team": tid}, key)
            except Exception as e:
                print("could not reach the API (%s); stopping" % e)
                break
            for r in (body.get("response") or []):
                squad += (r.get("players") or [])
        for name, club in men:
            if fold(name) in found_names:
                continue
            hits, seen = [], set()
            for p in squad:
                full = " ".join(x for x in [p.get("firstname"), p.get("lastname")] if x)
                if (matches(name, p.get("name")) or (full and matches(name, full))) \
                        and p.get("id") not in seen:
                    seen.add(p.get("id"))
                    hits.append(p)
            if len(hits) == 1 and hits[0].get("id"):
                known[fold(name)] = {"id": str(hits[0]["id"]),
                                     "name": hits[0].get("name"),
                                     "asked": time.strftime("%Y-%m-%d"),
                                     "via": "squad of " + club}
                found += 1
                found_names.add(fold(name))
                print("  %-26s %-7s %s (%s)" % (name, hits[0]["id"],
                                                hits[0].get("name"), club))
            elif len(hits) > 1:
                unsure += 1
                print("  %-26s %d men in the squad answer to that" % (name, len(hits)))
        time.sleep(0.4)

    asked_for = len({n for v in byClub.values() for n, _ in v})
    print("\n%d of %d found, %d too ambiguous to call"
          % (found, asked_for, unsure))
    if write:
        io.open(OUT, "w", encoding="utf-8").write(
            json.dumps(known, ensure_ascii=False, indent=1, sort_keys=True))
        print("written to faces/extra.json; now run tools/faces.py --write")
    else:
        print("nothing written; pass --write to keep these")
    return 0


if __name__ == "__main__":
    sys.exit(main())
