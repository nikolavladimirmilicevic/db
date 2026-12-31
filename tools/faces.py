"""Give the footballers their faces.

API-Football serves a player's photo at a plain URL once you know his id:
media.api-sports.io/football/players/<id>.png. The id is the whole problem,
because the sheet calls a man what PES calls him, "L MESSI", and the API
calls him Lionel Messi.

Nikola's other project keeps the API's people and the current squads of six
hundred clubs, so the ids are here on disk and nothing is fetched to build
this. What comes out is a lookup from the PES form of a name to the id.

It is not one file. Twenty-three thousand names are a hundred and sixty
kilobytes compressed, which is no weight to put on a page that settles at
four hundred, and a page only ever asks after the eleven men it is showing.
So the lookup is split by the first two letters of the key: a page fetches
the handful of small files it needs and nothing else.

What this writes:
  faces/<xx>.txt     key|id lines, for keys beginning <xx>
  faces/index.txt    the shards that exist, so a miss costs no request

Run: python3 -I tools/faces.py            (reports, writes nothing)
     python3 -I tools/faces.py --write    (writes the shards)
"""

import io
import json
import os
import re
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TTNY = "/home/claude/ttny"
# Not players/: that folder is the crew's own photographs and has been
# since the site was built. Writing the shards there once deleted all
# four of them.
OUT = os.path.join(ROOT, "faces")


def fold(s):
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9 ]+", " ", s).strip()


def keys_for(name):
    """The ways the sheet might write a man, given the API's name for him.

    PES writes an initial and a surname, "L MESSI", and writes the short
    ones whole, "PEDRINHO", "VINICIUS JUNIOR". Those are the forms worth
    keeping; a bare surname is not, because surnames collide and the wrong
    man's face is worse than no face."""
    n = fold(name)
    parts = n.split()
    if not parts:
        return []
    if len(parts) == 1:
        return [parts[0]]
    out = [parts[0][0] + parts[-1]]
    if len(parts) == 2 and len(parts[0]) <= 6:
        out.append(parts[0] + parts[1])
    return out


def main():
    write = "--write" in sys.argv
    pp = os.path.join(TTNY, "data", "cache", "people.json")
    sp = os.path.join(TTNY, "data", "cache", "squads.json")
    if not (os.path.exists(pp) and os.path.exists(sp)):
        print("the other project is not here, so there are no ids to read")
        return 1
    people = json.load(io.open(pp, encoding="utf-8"))
    squads = json.load(io.open(sp, encoding="utf-8"))

    ids = set()
    for v in squads.values():
        for p in v.get("p", []):
            ids.add(str(p))

    keys = {}
    def put(k, pid):
        if not k or len(k) < 3:
            return
        if k not in keys:
            keys[k] = pid
        elif keys[k] != pid:
            # Two men answer to it, so nobody does: a face that might be
            # the wrong man is worse than the initials that were there.
            keys[k] = ""

    for pid in ids:
        v = people.get(pid)
        if not v:
            continue
        for k in keys_for(v.get("n", "")):
            put(k, pid)
    keys = {k: v for k, v in keys.items() if v}

    shards = {}
    for k, v in keys.items():
        shards.setdefault(k[:2], []).append("%s|%s" % (k, v))
    sizes = sorted((len(";".join(v)) for v in shards.values()))
    print("%d names, %d of the squads' %d men, in %d shards"
          % (len(keys), len({v for v in keys.values()}), len(ids), len(shards)))
    print("shard bytes: smallest %d, middle %d, largest %d"
          % (sizes[0], sizes[len(sizes) // 2], sizes[-1]))
    if not write:
        print("\nnothing written; pass --write to put them in")
        return 0

    os.makedirs(OUT, exist_ok=True)
    # Only the files this writes, never anything else that may be here.
    for f in os.listdir(OUT):
        if f.endswith(".txt"):
            os.remove(os.path.join(OUT, f))
    for sh, rows in shards.items():
        io.open(os.path.join(OUT, sh + ".txt"), "w", encoding="utf-8").write(
            ";".join(sorted(rows)))
    io.open(os.path.join(OUT, "index.txt"), "w", encoding="utf-8").write(
        ",".join(sorted(shards)))
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print("wrote %d shards, %.0f KB in all" % (len(shards), total / 1024.0))
    return 0


if __name__ == "__main__":
    sys.exit(main())
