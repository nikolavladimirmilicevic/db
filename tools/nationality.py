"""Does the man on the screen hold the passport the sheet says he does.

Reads tools/nationality.json, which tools/nationality.mjs writes by asking
the page itself which face it gives each man the sheet names for a country,
and asks API-Football what nationality that man has. Where the two disagree
the face is somebody else's: the search found an Argentine Alexis Sánchez
for a row that said Chile, and nothing on the site could tell.

    python3 -I tools/nationality.py            report
    python3 -I tools/nationality.py --fix      and forget the wrong ones,
                                               so the next fetch looks again

One call a man, and only for men named for a country, so a few hundred at
most. The answers are kept in tools/nationality_seen.json and not asked for
twice.
"""

import io
import json
import os
import re
import sys
import time
import unicodedata
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SEEN = os.path.join(HERE, "nationality_seen.json")
HOST = "https://v3.football.api-sports.io"

# What the API calls a country where the sheet calls it something else.
SAME = {
    "usa": "united states",
    "turkey": "turkiye",
    "macedonia": "north macedonia",
    "congo dr": "democratic republic of the congo",
    "czech republic": "czechia",
    "cote d ivoire": "ivory coast",
    "korea republic": "south korea",
    "korea dpr": "north korea",
    "ireland": "republic of ireland",
    "china pr": "china",
    "bosnia and herzegovina": "bosnia",
}


# Men whose passport and whose national side are different countries, each
# one checked by hand against the API's own record. The face is right; it is
# the question that is wrong for them, so they are not asked again.
# A man belongs here only once somebody has looked.
DUAL = {
    "alban lafont": "France-born, named for Ivory Coast in the sheet",
    "giorgi chakvetadze": "Georgian, named under Uzbekistan in the sheet",
    "jean kevin duverne": "France-born, plays for Haiti",
    "luca zidane": "France-born, plays for Algeria",
    "niko sigur": "Croatia-born, plays for Canada",
    "riechedly bazoer": "Netherlands-born, plays for Curaçao",
    "tahith chong": "Netherlands-born, plays for Curaçao",
    "mohamed toure": "Guinea-born, plays for Australia",
}


def fold(s):
    s = unicodedata.normalize("NFKD", str(s or "").lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", s)).strip()


def same_country(api, sheet):
    a, b = fold(api), fold(sheet)
    return a == b or SAME.get(a) == b or SAME.get(b) == a


def main():
    fix = "--fix" in sys.argv
    key = os.environ.get("APIFOOTBALL_KEY", "").strip()
    stash = os.path.expanduser("~/.apifootball_key")
    if not key and os.path.exists(stash):
        key = io.open(stash, encoding="utf-8").read().strip()
    if not key:
        print("no key: export APIFOOTBALL_KEY, or ~/.apifootball_key")
        return 1

    path = os.path.join(HERE, "nationality.json")
    if not os.path.exists(path):
        print("run node tools/nationality.mjs first")
        return 1
    rows = json.load(io.open(path, encoding="utf-8"))
    seen = {}
    if os.path.exists(SEEN):
        seen = json.load(io.open(SEEN, encoding="utf-8"))

    asked = 0
    wrong = []
    for name, country, pid in rows:
        if pid not in seen:
            try:
                rq = urllib.request.Request(
                    HOST + "/players/profiles?player=" + str(pid),
                    headers={"x-apisports-key": key})
                with urllib.request.urlopen(rq, timeout=45) as r:
                    body = json.loads(r.read().decode("utf-8"))
                asked += 1
            except Exception as e:
                print("could not reach the API (%s); stopping" % e)
                break
            got = ((body.get("response") or [{}])[0].get("player") or {})
            seen[pid] = {"nat": got.get("nationality") or "",
                         "name": got.get("name") or ""}
            time.sleep(0.4)
            if asked % 25 == 0:
                io.open(SEEN, "w", encoding="utf-8").write(
                    json.dumps(seen, ensure_ascii=False, sort_keys=True))
        got = seen[pid]
        if fold(name) in DUAL:
            continue
        if got.get("nat") and not same_country(got["nat"], country):
            wrong.append((name, country, pid, got["nat"], got.get("name")))

    io.open(SEEN, "w", encoding="utf-8").write(
        json.dumps(seen, ensure_ascii=False, sort_keys=True))

    print("%d men checked, %d calls asked for" % (len(rows), asked))
    if not wrong:
        print("every one of them holds the passport the sheet gives him")
        return 0
    print("\n%d wearing somebody else's face:" % len(wrong))
    for name, country, pid, nat, who in wrong:
        print("   %-26s sheet says %-18s API has %s as %s" %
              (name, country, pid, nat))

    if fix:
        ex = os.path.join(ROOT, "faces", "extra.json")
        known = json.load(io.open(ex, encoding="utf-8")) if os.path.exists(ex) else {}
        gone = 0
        for name, country, pid, nat, who in wrong:
            if fold(name) in known:
                del known[fold(name)]
                gone += 1
        io.open(ex, "w", encoding="utf-8").write(
            json.dumps(known, ensure_ascii=False, indent=1, sort_keys=True))
        print("\n%d forgotten from faces/extra.json; the next fetch will look "
              "again, and it checks nationality now" % gone)
    else:
        print("\nnothing changed; pass --fix to forget them")
    return 0


if __name__ == "__main__":
    sys.exit(main())
