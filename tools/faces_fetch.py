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
with # are ignored. Nothing is asked twice: a name already in extra.json,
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


def best(name, found):
    """The man the name most likely means.

    The API answers a search with everybody whose name contains it, so
    "Lopez" comes back forty strong. Prefer an exact match on the name as
    written, then on the surname, and give up rather than guess: a wrong
    face is worse than none, which is the rule the whole lookup is built
    on."""
    want = fold(name)
    wantLast = want.split()[-1] if want.split() else ""
    exact = [p for p in found if fold(p.get("name")) == want]
    if len(exact) == 1:
        return exact[0]
    full = [p for p in found
            if fold("%s %s" % (p.get("firstname") or "", p.get("lastname") or "")) == want]
    if len(full) == 1:
        return full[0]
    bySur = [p for p in found if fold(p.get("lastname")) == wantLast]
    if len(bySur) == 1:
        return bySur[0]
    return None


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    key = os.environ.get("APIFOOTBALL_KEY", "").strip()
    if not key:
        print("set APIFOOTBALL_KEY in the environment first; it is yours and")
        print("it does not go in a file in the repository")
        return 1

    names = []
    for line in io.open(sys.argv[1], encoding="utf-8"):
        line = line.strip()
        if line and not line.startswith("#"):
            names.append(line)

    known = {}
    if os.path.exists(OUT):
        known = json.load(io.open(OUT, encoding="utf-8"))

    asked = 0
    for name in names:
        k = fold(name)
        if not k or k in known:
            continue
        try:
            body, left = ask("/players/profiles", {"search": k.split()[-1]}, key)
        except urllib.error.HTTPError as e:
            print("the API answered %s; stopping" % e.code)
            break
        except Exception as e:
            print("could not reach the API (%s); stopping" % e)
            break
        asked += 1
        found = [r.get("player") or {} for r in (body.get("response") or [])]
        pick = best(name, found)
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
