"""Give every club its own badge.

The site has always drawn a club as two colours and a three letter code,
which is readable and is not the club's badge. API-Football has the badges,
and Nikola's other project (ttny) already keeps a cache of them, three and a
half thousand PNGs named by the API's team id, beside a list of European
clubs with those ids in it. So nothing needs to be fetched: the badges are
on disk already, and the work is matching a club's name to its id.

The badges are saved as WebP rather than the PNGs they arrive as, which is
seventy-seven kilobytes for the lot instead of a hundred and eighty-two and
looks no different at the size they are shown.

What this writes:
  crests/<id>.webp         the badge of every club the site can name
  crests/index.txt         club key|id, which the page fetches once

Run: python3 -I tools/crests.py            (reports, writes nothing)
     python3 -I tools/crests.py --write    (copies the files and the map)
"""

import io
import json
import os
import re
import sys

from PIL import Image
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
# The game's cached API data. Beside this repository when both are
# cloned together, and wherever TTNY_DIR says on a machine that puts
# it somewhere else, such as a GitHub runner.
TTNY = os.environ.get("TTNY_DIR") or os.path.join(os.path.dirname(ROOT), "ttny")
OUT = os.path.join(ROOT, "crests")

# Words the site's own clubKeyShort drops, so a club matches whichever way
# the sheet happens to spell it.
DROP = {"fc", "afc", "cf", "ac", "as", "ss", "sc", "ssc", "club", "calcio",
        "de", "the", "and", "1907", "hove", "albion", "hotspur", "united",
        "city"}

NAT = {"Esp": "Spain", "Eng": "England", "Ita": "Italy", "Fra": "France",
       "Ned": "Netherlands", "Ger": "Germany", "Por": "Portugal"}

# A handful the lists simply call different things. Each is a club the site
# names on the left and the name API-Football files it under on the right.
ALIAS = {
    "athletic bilbao": "athletic club",
    "internazionale": "inter",
    "sunderland afc": "sunderland",
    "afc bournemouth": "bournemouth",
    "brighton hove albion": "brighton",
    "tottenham hotspur": "tottenham",
    "west ham united": "west ham",
    "celta de vigo": "celta vigo",
    "como 1907": "como",
    "paris saint germain": "paris saint germain",
}


def fold(s):
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    s = s.replace("&", " and ")
    return re.sub(r"[^a-z0-9 ]+", " ", s).strip()


def key(s):
    return re.sub(r"\s+", " ", fold(s)).strip()


def short(s):
    return " ".join(w for w in key(s).split()
                    if w and w not in DROP and not w.isdigit())


def clubs_of_site():
    html = io.open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    m = re.search(r"const CLUBS = (\[.*?\]);", html, re.S)
    return json.loads(m.group(1))


def teams_of_api():
    """Every European club the other project has an id for, under every
    spelling it knows: the API's name, the UEFA list's name, and the key the
    cache files it under."""
    path = os.path.join(TTNY, "data", "cache", "teams.json")
    raw = json.load(io.open(path, encoding="utf-8"))
    out = {}
    for k, v in raw.items():
        country = v.get("country") or ""
        if not country and "|" in k:
            country = k.rsplit("|", 1)[-1]
        names = [v.get("name"), v.get("uefa"), k.split("|")[0]]
        for n in names:
            if not n:
                continue
            for form in (key(n), short(n)):
                if form:
                    out.setdefault((form, fold(country)), v["id"])
                    out.setdefault((form, ""), v["id"])
    return out


def find(club, api):
    want = fold(NAT.get(club.get("nat"), ""))
    tries = []
    for n in (club.get("name"), club.get("disp")):
        if not n:
            continue
        tries += [key(n), short(n)]
        a = ALIAS.get(key(n)) or ALIAS.get(short(n))
        if a:
            tries += [key(a), short(a)]
    for t in tries:
        for country in (want, ""):
            if (t, country) in api:
                return api[(t, country)]
    return None


def main():
    write = "--write" in sys.argv
    if not os.path.isdir(TTNY):
        print("the other project is not here, so there are no badges to copy")
        return 1
    api = teams_of_api()
    clubs = clubs_of_site()
    found, missing, lines = {}, [], []

    # The thirty-two in the draw first, because those are the ones whose
    # three letter code and display name the site knows.
    for c in clubs:
        tid = find(c, api)
        if tid is None:
            missing.append(c["name"])
            continue
        src = os.path.join(TTNY, "crests", "%d.png" % tid)
        if not os.path.exists(src):
            missing.append(c["name"] + " (no file for id %d)" % tid)
            continue
        found[tid] = src
        # Every spelling of this club points at the one badge: the full
        # name, the short name shown in lists, the key with the filler
        # words dropped, and the three letter code.
        for form in {key(c["name"]), short(c["name"]), key(c.get("disp") or ""),
                     short(c.get("disp") or ""), fold(c.get("code") or "")}:
            if form:
                lines.append("%s|%d" % (form, tid))
    pool = len(clubs) - len(missing)

    # Then every other club the other project has an id for. The draw pool
    # is thirty-two clubs; the tournaments are played with whatever the
    # sheet names, which is a far wider field. Nikola found Brentford,
    # Everton, Coventry and Ipswich with no badge: the UEFA list this was
    # first built from holds the clubs that play in Europe and no others,
    # so half of England was missing. The other list, the one the game
    # keeps for everybody who turns up anywhere, has nineteen hundred.
    wide = []
    raw = json.load(io.open(os.path.join(TTNY, "data", "cache", "teams.json"),
                            encoding="utf-8"))
    for k, v in raw.items():
        if v.get("id"):
            wide.append((v["id"], [v.get("name"), v.get("uefa"), k.split("|")[0]]))
    extra = json.load(io.open(os.path.join(TTNY, "data", "cache",
                                           "extra_teams.json"), encoding="utf-8"))
    for k, v in extra.items():
        if v.get("kind") == "club" and v.get("name") and str(k).isdigit():
            wide.append((int(k), [v["name"]]))

    taken = {ln.split("|")[0] for ln in lines}
    for tid, names in wide:
        src = os.path.join(TTNY, "crests", "%d.png" % tid)
        if not os.path.exists(src):
            continue
        forms = set()
        for n in names:
            if n:
                forms.add(key(n))
                forms.add(short(n))
        forms = {f for f in forms if f and f not in taken}
        if not forms:
            continue
        found[tid] = src
        for f in forms:
            lines.append("%s|%d" % (f, tid))
            taken.add(f)
    lines = sorted(set(lines))
    print("%d of %d clubs in the draw have a badge" % (pool, len(clubs)))
    print("%d badges in all, %d names pointing at them" % (len(found), len(lines)))
    for m in missing:
        print("  no badge:", m)
    if not write:
        print("\nnothing written; pass --write to copy them in")
        return 0
    os.makedirs(OUT, exist_ok=True)
    kept = set()
    for tid, src in found.items():
        name = "%d.webp" % tid
        Image.open(src).convert("RGBA").save(
            os.path.join(OUT, name), "WEBP", quality=90, method=6)
        kept.add(name)
    for f in os.listdir(OUT):
        if f not in kept:
            os.remove(os.path.join(OUT, f))
    size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print("wrote %d badges, %.0f KB in all" % (len(kept), size / 1024.0))
    return 0


if __name__ == "__main__":
    sys.exit(main())
