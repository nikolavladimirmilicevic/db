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
# The game's cached API data. Beside this repository when both are
# cloned together, and wherever TTNY_DIR says on a machine that puts
# it somewhere else, such as a GitHub runner.
TTNY = os.environ.get("TTNY_DIR") or os.path.join(os.path.dirname(ROOT), "ttny")
# Not players/: that folder is the crew's own photographs and has been
# since the site was built. Writing the shards there once deleted all
# four of them.
OUT = os.path.join(ROOT, "faces")


# A letter that is not a letter with an accent on it survives NFKD intact
# and is then thrown away with the punctuation: Sørloth, Ødegaard, Mæhle,
# Płacheta and Sigurðsson all lost their photographs that way. The page
# folds names with the same table, in faceKeys, and the two must agree
# letter for letter or nothing it asks for is ever found here.
LETTER_FOR = {"ø": "o", "æ": "ae", "å": "a", "ł": "l", "ð": "d",
              "þ": "th", "ß": "ss", "đ": "d", "ı": "i", "œ": "oe", "ç": "c"}


def fold(s):
    s = str(s or "").lower()
    s = "".join(LETTER_FOR.get(c, c) for c in s)
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9 ]+", " ", s).strip()


def club_key(s):
    """clubKey() in the page, so a club is found under the same spelling."""
    s = unicodedata.normalize("NFD", str(s or "").lower())
    s = "".join(c for c in s if not "\u0300" <= c <= "\u036f")
    s = re.sub(r"[^a-z0-9 ]", " ", s.replace("&", " and "))
    return " ".join(s.split())


def page_keys(name):
    """The forms the page itself asks for, and only those.

    faceKeys() in the page tries the whole name run together and then the
    first initial with the last word, or the single word if that is all
    there is. A shard holding every other way a name could be written is
    75,000 lines for a sheet that names 1,889 men, so with --only the
    shards are cut to what can actually be asked for.
    """
    parts = [p for p in fold(name).split() if p]
    if not parts:
        return []
    if len(parts) == 1:
        return [parts[0]]
    return ["".join(parts), parts[0][0] + parts[-1]]


def keys_for(name):
    """The ways the sheet might write a man, given one of the API's names.

    Taking the last word as the surname is wrong often enough to matter:
    the API files Mbappé as "Kylian Mbappé Lottin", Solanke as "Dominic
    Solanke-Mitchell" and Richarlison as "Richarlison de Andrade", so the
    last word is Lottin, Mitchell and Andrade. Every word after the first
    is treated as a possible surname instead, and the bare surname goes in
    too. A key two men answer to is thrown away later, so a wide net costs
    nothing but the ones it catches."""
    n = fold(name)
    parts = [p for p in n.split() if p]
    if not parts:
        return []
    if len(parts) == 1:
        return [parts[0]]
    # The whole name run together first, which is the one form that tells
    # Andrew Robertson from Alexander Robertson: both are "a robertson"
    # and only one is "andrewrobertson".
    out = ["".join(parts)]
    for w in parts[1:]:
        if len(w) < 3:
            continue
        out.append(parts[0][0] + w)   # l messi, k mbappe, d solanke
        # sergioramos, out of Sergio Ramos García: the first name joined to
        # the FIRST of the surnames and no further. Joined to every later
        # word it reads a second surname as a surname of its own, and Luis
        # Alberto Suárez Díaz answered to "luisdiaz".
        if w == parts[1]:
            out.append(parts[0] + w)
        out.append(w)                 # messi, mbappe, solanke
    # The first word as well. Brazilians play under theirs: the sheet says
    # ALISSON and the API says Alisson Becker. It collides often, with
    # every other Kylian and Dominic, and a collision is thrown away, which
    # is the point: better nobody than the wrong Alisson.
    if len(parts[0]) >= 4:
        out.append(parts[0])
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

    # Everybody the cache holds, not only the men in a current squad. A
    # tournament is played with whoever is in the game, and a squad list
    # goes out of date the moment somebody moves.
    ids = set(people)
    inSquad = set()
    for v in squads.values():
        for p in v.get("p", []):
            inSquad.add(str(p))

    # Which club each man is in, so a name two men answer to can still be
    # settled: the sheet says who was playing as well as who played.
    club = {}
    for cid, v in squads.items():
        if not str(cid).isdigit():
            continue
        for p in v.get("p", []):
            club.setdefault(str(p), str(cid))

    keys = {}
    def put(k, pid):
        if not k or len(k) < 3:
            return
        if k not in keys:
            keys[k] = [pid]
        elif pid not in keys[k]:
            # Two men answer to it. Keep them both with their clubs beside
            # them: the page knows which club it is asking about, and if
            # that does not settle it either then nobody gets the face,
            # because the wrong man's face is worse than none.
            keys[k].append(pid)

    # Two names each: the full legal one the API files him under, and the
    # short one it puts on a team sheet. The second is the one that
    # matters, because it is the name he plays under and the name PES and
    # Nikola's sheet use: Raphael Dias Belloli is Raphinha there, and
    # Richarlison de Andrade is Richarlison.
    # Anybody fetched from the API by hand, for the men the cache has
    # never heard of: see tools/faces_fetch.py. Their names go in as they
    # were asked for, which is how the sheet writes them.
    extra_path = os.path.join(ROOT, "faces", "extra.json")
    # A man looked up by hand was looked up because the sheet names him,
    # and under the spelling the sheet uses. That spelling is pinned: the
    # cache holds eleven other Adriáns and a name eleven men share is
    # thrown away below, which would lose the one man actually asked for.
    # Only the exact spelling is pinned, never a bare surname from it, so
    # pinning Claudio Bravo cannot take the face of another Bravo.
    pinned = {}
    if os.path.exists(extra_path):
        for asked, got in json.load(io.open(extra_path, encoding="utf-8")).items():
            if got.get("id"):
                for k in keys_for(asked):
                    put(k, got["id"])
                exact = "".join(fold(asked).split())
                if exact:
                    pinned[exact] = got["id"]
                people.setdefault(got["id"], {"n": got.get("name") or asked})
                ids.add(got["id"])

    # Sorted, because ids is a set and Python walks a set of strings in a
    # different order in every process. Two runs over the same data wrote
    # the same men in a different order and the nightly job committed
    # sixty-six shards of pure churn.
    for pid in sorted(ids):
        v = people.get(pid)
        if not v:
            continue
        for field in ("sq", "n"):
            for k in keys_for(v.get(field, "")):
                put(k, pid)
        # The two names crossed. Brentford's striker is "Igor Nascimento
        # Rodrigues" by his full name and "Thiago" by his playing one, and
        # the sheet calls him Igor Thiago, which is in neither: it is the
        # first name of one and the whole of the other. Brazilians are
        # written that way often enough to be worth the two extra keys.
        short_name = fold(v.get("sq", ""))
        full = fold(v.get("n", "")).split()
        if short_name and " " not in short_name and full and full[0] != short_name:
            put(full[0] + short_name, pid)
            put(full[0][0] + short_name, pid)
    # A name nobody shares is written plainly. A name a few men share
    # carries their clubs, so the page can settle it by who was playing;
    # and they are written in order of how much football the cache has
    # on them, because when the clubs do not agree the man with eight
    # seasons behind him is the one the sheet means and the man with none
    # is somebody's reserve keeper.
    #
    # The clubs disagree more often than you would think. This cache has
    # Salah at Trabzonspor and Robertson at Tottenham, and the sheet has
    # them where PES does, so insisting on the club would lose both faces.
    def weight(pid):
        v = people.get(pid) or {}
        return (len(v.get("ss") or {}), 1 if v.get("no") else 0)

    out = {}
    for k, ids in keys.items():
        if k in pinned:
            out[k] = pinned[k]
        elif len(ids) == 1:
            out[k] = ids[0]
        elif len(ids) <= 8:
            # The id breaks a tie, for the same reason: two men with the
            # same weight must come out in the same order every time.
            ids = sorted(ids, key=lambda p: (weight(p), -int(p)), reverse=True)
            out[k] = ",".join("%s:%s" % (i, club.get(i, "")) for i in ids)
    for k, pid in pinned.items():
        out.setdefault(k, pid)
    # A man settled by hand for one club: faces/pins.json, name to club to
    # id. The sheet's Luis Suárez is the Uruguayan at Atlético and the
    # Colombian at Almería, and its Mário Fernandes is nobody the cache has,
    # so the first initial and the surname handed him another man's face.
    # These win over anything worked out above, each at the club it is for.
    crest = {}
    for listing in ("index.txt", "nations.txt"):
        path = os.path.join(ROOT, "crests", listing)
        if os.path.exists(path):
            for row in io.open(path, encoding="utf-8").read().strip().split(";"):
                if "|" in row:
                    crest.setdefault(*row.split("|", 1))
    pins_path = os.path.join(ROOT, "faces", "pins.json")
    if os.path.exists(pins_path):
        for man, at in json.load(io.open(pins_path, encoding="utf-8")).items():
            mine = {}
            for where, pid in at.items():
                cid = crest.get(club_key(where))
                if cid:
                    mine[cid] = pid
                else:
                    print("pinned at a club with no badge: %s, %s" % (man, where))
            k = page_keys(man)[0]
            rest = [(x + ":").split(":")[:2] for x in out.get(k, "").split(",") if x]
            rest = [(i, "" if c in mine else c) for i, c in rest]
            out[k] = ",".join("%s:%s" % p for p in
                              rest + [(pid, cid) for cid, pid in mine.items()])
    keys = out

    # --only <sheet_names.json>: keep the keys the sheet can ask for. A
    # name that turns up later is fetched by the job that watches the
    # sheet, which is what makes this safe.
    only = None
    if "--only" in sys.argv:
        at = sys.argv.index("--only") + 1
        if at < len(sys.argv) and os.path.exists(sys.argv[at]):
            names = json.load(io.open(sys.argv[at], encoding="utf-8"))
            only = set()
            for row in names.get("men", []):
                for k in page_keys(row[0] if isinstance(row, list) else row):
                    if k:
                        only.add(k)
            keys = {k: v for k, v in keys.items() if k in only}
            print("kept %d keys of the %d the sheet can ask for" %
                  (len(keys), len(only)))
        else:
            print("--only needs a sheet_names.json; keeping every key")

    shards = {}
    for k, v in keys.items():
        shards.setdefault(k[:2], []).append("%s|%s" % (k, v))
    sizes = sorted((len(";".join(v)) for v in shards.values()))
    shared = sum(1 for v in keys.values() if "," in v)
    print("%d names, %d of them shared and settled by club, in %d shards"
          % (len(keys), shared, len(shards)))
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
