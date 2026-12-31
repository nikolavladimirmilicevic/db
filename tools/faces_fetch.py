"""Ask API-Football for the men the cache does not hold.

tools/faces.py builds the face lookup out of the cache Nikola's other
project keeps, which covers the leagues that project follows: Europe's.
PES holds the world, so anybody playing in Iran, Japan, Australia, Saudi
Arabia, Brazil or a lower division anywhere is simply not in it, and no
matching rule will conjure him up. Michele Marconi, Memphis Depay,
Cristiano Ronaldo, Arya Yousefi, Bart Ramselaar: all absent.

This asks the API directly for such a name and writes what comes back into
faces/extra.json, which tools/faces.py folds in on its next run. Run it
once with a list of the names the site could not place and they stay
placed.

It needs the key, which is yours and does not belong in a file in the
repository. Put it in the environment:

    export APIFOOTBALL_KEY=...
    python3 -I tools/faces_fetch.py missing.txt
    python3 -I tools/faces.py --write

missing.txt is one name per line, as the sheet writes them. Lines starting
with # are ignored.

For clubs rather than men, which is what a new team in the sheet needs:

    python3 -I tools/faces_fetch.py newclubs.txt --clubs

That one fetches the badge as well as the id, saves it as WebP beside the
others and adds the name to crests/index.txt, so nothing else has to run
afterwards. Nothing is asked twice: a name already in extra.json,
or already known to have no answer, is skipped, so you can run it again
with a longer list and it only asks about what is new.

The free plan allows a hundred calls a day and the Pro plan far more; this
makes one call per name, and tells you how many it has left.
"""

import io
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "faces", "extra.json")
HOST = "https://v3.football.api-sports.io"


def fold(s):
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9 ]+", " ", s).strip()


def ask(path, params, key):
    url = HOST + path + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"x-apisports-key": key})
    with urllib.request.urlopen(req, timeout=30) as r:
        body = json.load(r)
    left = None
    try:
        left = r.headers.get("x-ratelimit-requests-remaining")
    except Exception:
        pass
    return body, left


def nations_named():
    """Every country the sheet names, by the name the API uses for it.

    A row whose club column holds a country is a row about an international,
    and then the man's nationality is a fact the search can be held to. The
    search found an Argentine Alexis Sánchez for a row that said Chile.
    """
    out = set()
    path = os.path.join(ROOT, "crests", "nations.txt")
    if os.path.exists(path):
        for row in io.open(path, encoding="utf-8").read().strip().split(";"):
            if "|" in row:
                out.add(row.split("|", 1)[0])
    return out


def best(name, found, nation=""):
    """The man the name most likely means.

    The API answers a search with everybody whose name contains it, so
    "Lopez" comes back two hundred and fifty strong, and the right man is
    rarely written the way the sheet writes him: Alireza Jahanbakhsh is
    filed as "A. Jahanbakhsh" with the surname "Jahanbakhsh Jirandeh". So
    each answer is scored on how well it fits, and one is taken only if it
    fits better than every other. A wrong face is worse than none, which
    is the rule the whole lookup is built on."""
    want = fold(name).split()
    if not want:
        return None
    first, last = want[0], want[-1]
    # Where the sheet says which country he played for, anybody of another
    # nationality is the wrong man however well his name fits.
    if nation:
        same = [p for p in found if fold(p.get("nationality")) == nation]
        if same:
            found = same

    def score(p):
        nm = fold(p.get("name"))
        fn = fold(p.get("firstname"))
        ln = fold(p.get("lastname"))
        lnFirst = ln.split()[0] if ln else ""
        lnWords = ln.split()
        s = 0
        if nm == " ".join(want):
            s = max(s, 5)
        if fn and ln and (fn + " " + ln) == " ".join(want):
            s = max(s, 5)
        if fn == first and (lnFirst == last or last in lnWords):
            s = max(s, 4)
        if fn and fn[0] == first[0] and (lnFirst == last or last in lnWords):
            s = max(s, 3)
        # "A. Jahanbakhsh" against "Alireza Jahanbakhsh"
        nmW = nm.split()
        if len(nmW) == 2 and len(nmW[0]) == 1 and nmW[0] == first[0] and nmW[1] == last:
            s = max(s, 3)
        if lnFirst == last or last in lnWords:
            s = max(s, 1)
        return s

    ranked = sorted(((score(p), p) for p in found), key=lambda x: -x[0])
    if not ranked or ranked[0][0] < 3:
        return None
    if len(ranked) > 1 and ranked[1][0] == ranked[0][0]:
        # Equal on the rules, so the spelling decides. The API writes
        # Arya Yousefi as Aria, one letter out, and the man he ties with
        # is Amir Mohammad, which is not close to Arya at all. The nearer
        # spelling wins, and only if it is clearly nearer.
        tied = [p for s, p in ranked if s == ranked[0][0]]
        gaps = [(apart(first, fold(p.get("firstname")).split()[0]
                       if fold(p.get("firstname")) else ""), i)
                for i, p in enumerate(tied)]
        # One whose first name is spelt exactly as asked, and no other, is
        # the man: a hundred and eighty Lopezes tie on the rules and only
        # one of them is a Julien. Julián is a letter away and does not
        # count as the same name.
        spot = [i for gap, i in gaps if gap == 0]
        if len(spot) == 1:
            return tied[spot[0]]
        gaps.sort()
        if len(gaps) > 1 and gaps[0][0] <= 2 and gaps[1][0] > gaps[0][0] + 1:
            return tied[gaps[0][1]]
        return None          # two fit equally well, so neither is taken
    return ranked[0][1]


def apart(a, b):
    """How many letters apart two spellings are."""
    if a == b:
        return 0
    if not a or not b:
        return 99
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1,
                           prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


# ---- clubs: a badge for a club or a country the cache never held ----

CLUB_DROP = set("""fc afc ac acf as sc ssc cf cfc cd rcd ud sd rc us ss sv vfb
vfl tsg fsv bsc sk nk hnk fk bk if cp bc ca ad ogc osc losc calcio club de the
olympique stade balompie amsterdam rotterdam enschede alsace almelo""".split())


def club_key(s):
    """The key the page looks a badge up by, spelt the page's way."""
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    s = s.replace("&", " and ")
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def club_key_short(s):
    return " ".join(w for w in club_key(s).split()
                    if w and w not in CLUB_DROP and not w.isdigit())


OTHER_SIDE = re.compile(r"(^|\s)(w|w2|ii|b|u\d{2}|women|youth|reserves?)$",
                        re.I)


def wrong_side(found, asked):
    """A club's women's team, youth team or reserves is not the club.

    API-Football answers "West Bromwich Albion W" to a search for West
    Bromwich Albion, and a badge for the women's side under the men's name
    is simply a wrong badge.
    """
    if OTHER_SIDE.search(club_key(asked)):
        return False            # if that is what was asked for, fine
    return bool(OTHER_SIDE.search(club_key(found)))


def club_terms(ks):
    """What to search for, longest first.

    The API matches a search against the name it holds, and the name it
    holds is often shorter than the sheet's: "Stade Rennais FC" is "Rennes"
    there. So a full name that finds nothing is tried again by its parts.
    """
    words = ks.split()
    out = [ks]
    if len(words) > 2:
        out.append(" ".join(words[:2]))
    if len(words) > 1:
        out.append(max(words, key=len))
        out.append(words[0])
        out.append(words[-1])
    seen, terms = set(), []
    for w in out:
        if len(w) >= 3 and w not in seen:
            seen.add(w)
            terms.append(w)
    return terms


def clubs(path, key):
    """Ask the API for each club or country, and keep its badge.

    A country is a team to API-Football as much as a club is, which is why
    Iran and Japan can be looked up the same way as Brentford. The badge is
    saved under the API's team id, and every spelling the sheet uses is
    pointed at it, because the sheet writes "Turkiye" where the API writes
    "Turkey".
    """
    want = [l.strip() for l in io.open(path, encoding="utf-8")
            if l.strip() and not l.startswith("#")]
    crests = os.path.join(ROOT, "crests")
    os.makedirs(crests, exist_ok=True)
    index = os.path.join(crests, "index.txt")
    have = io.open(index, encoding="utf-8").read().strip() if os.path.exists(index) else ""
    rows = dict(r.split("|", 1) for r in have.split(";") if "|" in r)

    found = 0
    for name in want:
        k, ks = club_key(name), club_key_short(name)
        if k in rows:
            continue
        pick, answers, stop = None, [], False
        for term in club_terms(ks or k):
            try:
                body, _ = ask("/teams", {"search": term}, key)
            except Exception as e:
                print("could not reach the API (%s); stopping" % e)
                stop = True
                break
            answers = [((a.get("team") or {})) for a in (body.get("response") or [])]
            answers = [tm for tm in answers
                       if tm.get("id") and not wrong_side(tm.get("name") or "", name)]
            for tm in answers:
                if club_key_short(tm.get("name") or "") == ks:
                    pick = tm
                    break
            if not pick:
                # A country's own name beats a club that merely contains it,
                # and otherwise the nearest spelling of the lot.
                best_d = 99
                for tm in answers:
                    d = apart(club_key_short(tm.get("name") or ""), ks)
                    if tm.get("national") and d <= 3:
                        best_d, pick = d, tm
                        break
                    if d < best_d:
                        best_d, pick = d, tm
                if pick and best_d > 4:
                    pick = None
            if not pick and len(answers) == 1:
                # One answer to a distinctive word is an answer.
                pick = answers[0]
            if pick:
                break
            time.sleep(0.4)
        if stop:
            break
        if not pick or not pick.get("id"):
            print("  %-34s nothing certain among %d" % (name, len(answers)))
            time.sleep(0.4)
            continue
        tid = str(pick["id"])
        dest = os.path.join(crests, tid + ".webp")
        if not os.path.exists(dest):
            try:
                logo = pick.get("logo") or ""
                raw = urllib.request.urlopen(logo, timeout=40).read()
                im = Image.open(io.BytesIO(raw)).convert("RGBA")
                im.thumbnail((128, 128), Image.LANCZOS)
                im.save(dest, "WEBP", quality=90, method=6)
            except Exception as e:
                print("  %-34s found %s but no badge (%s)" % (name, tid, e))
                time.sleep(0.4)
                continue
        rows[k] = tid
        if ks:
            rows.setdefault(ks, tid)
        found += 1
        print("  %-34s %s (%s)" % (name, tid, pick.get("name")))
        time.sleep(0.4)

    io.open(index, "w", encoding="utf-8").write(
        ";".join("%s|%s" % (k, v) for k, v in sorted(rows.items())))
    io.open(os.path.join(HERE, "crest_map.txt"), "w", encoding="utf-8").write(
        ";".join("%s|%s" % (k, v) for k, v in sorted(rows.items())))
    print("\n%d new badges, %d names pointing at a badge in all"
          % (found, len(rows)))
    return 0


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    key = os.environ.get("APIFOOTBALL_KEY", "").strip()
    if not key:
        # A file outside the repository is the other place it may live, so
        # it is not typed into every command. Never inside: a key in a
        # repository is a key published.
        stash = os.path.expanduser("~/.apifootball_key")
        if os.path.exists(stash):
            key = io.open(stash, encoding="utf-8").read().strip()
    if not key:
        print("the key is yours and does not go in a file in the repository.")
        print("either  export APIFOOTBALL_KEY=...")
        print("or put it in ~/.apifootball_key with chmod 600")
        return 1

    if "--clubs" in sys.argv:
        return clubs(sys.argv[1], key)

    names = []
    for line in io.open(sys.argv[1], encoding="utf-8"):
        line = line.strip()
        if line and not line.startswith("#"):
            # tools/unplaced.mjs writes "name|club"; the club is there to
            # read, not to search on, since a profile search takes a name.
            bits = [b.strip() for b in line.split("|")]
            names.append((bits[0], bits[1] if len(bits) > 1 else ""))

    known = {}
    if os.path.exists(OUT):
        known = json.load(io.open(OUT, encoding="utf-8"))

    asked = 0
    nations = nations_named()
    for name, club in names:
        # "Chile" in the club column is a country, and the API spells its
        # nationality the same way it spells the country.
        nation = fold(club) if fold(club) in nations else ""
        k = fold(name)
        if not k or k in known:
            continue
        # A common surname comes back over several pages, and the man
        # asked about is not always on the first: Julien Lopez was on the
        # second of two hundred and fifty Lopezes.
        found, page, pages, stop = [], 1, 1, False
        while page <= min(pages, 4):
            try:
                body, left = ask("/players/profiles",
                                 {"search": k.split()[-1], "page": page}, key)
            except urllib.error.HTTPError as e:
                print("the API answered %s; stopping" % e.code)
                stop = True
                break
            except Exception as e:
                print("could not reach the API (%s); stopping" % e)
                stop = True
                break
            asked += 1
            pages = ((body.get("paging") or {}).get("total")) or 1
            found += [r.get("player") or {} for r in (body.get("response") or [])]
            page += 1
            if page <= min(pages, 4):
                time.sleep(0.4)
        if stop:
            break
        pick = best(name, found, nation)
        if pick and pick.get("id"):
            known[k] = {"id": str(pick["id"]), "name": pick.get("name"),
                        "asked": time.strftime("%Y-%m-%d")}
            print("  %-26s %s (%s)" % (name, pick["id"], pick.get("name")))
        else:
            # Remember the miss as well, so a second run does not spend a
            # call asking the same question again.
            known[k] = {"id": "", "name": "", "asked": time.strftime("%Y-%m-%d"),
                        "found": len(found)}
            print("  %-26s nobody certain among %d answers" % (name, len(found)))
        if left is not None:
            sys.stdout.flush()
        time.sleep(0.4)      # the API asks for a gap between calls
        if len(known) % 25 == 0:
            os.makedirs(os.path.dirname(OUT), exist_ok=True)
            io.open(OUT, "w", encoding="utf-8").write(
                json.dumps(known, ensure_ascii=False, indent=1, sort_keys=True))

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    io.open(OUT, "w", encoding="utf-8").write(
        json.dumps(known, ensure_ascii=False, indent=1, sort_keys=True))
    got = sum(1 for v in known.values() if v.get("id"))
    print("\nasked about %d, %d names known in all, %d of them placed"
          % (asked, len(known), got))
    print("now run: python3 -I tools/faces.py --write")
    return 0


if __name__ == "__main__":
    sys.exit(main())
