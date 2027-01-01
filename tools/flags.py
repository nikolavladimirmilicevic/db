"""A flag for every country the sheet names, and the same flag everywhere.

Two things were wrong with countries.

The badges came from API-Football's team logo, and for a national side that
logo is sometimes the flag and sometimes the federation's crest: Japan and
Brazil were flags, Serbia was the crest of the football association. Side by
side in a tournament card they did not look like the same kind of thing.
A flag is also what an amateur league means when it writes "Serbia" next to a
player: the country, not its federation. So every country now wears its flag,
rendered to one size from one source.

And the page's badge lookup has a last resort: a club whose name contains a
word nobody else uses owns that word. With no entry of its own, Chile fell
through to it and wore the crest of Universidad de Chile. Every country the
sheet names now has an entry of its own, which the lookup finds first.

    python3 -I tools/flags.py           # say what would change
    python3 -I tools/flags.py --write   # change it

Needs rsvg-convert or the cairosvg package (the flags are SVG) and the API
key for anything the cached squad data does not already name. A flag already
on disk at the right size is left alone; --force draws every one again.
"""

import io
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
# The game's cached API data. Beside this repository when both are
# cloned together, and wherever TTNY_DIR says on a machine that puts
# it somewhere else, such as a GitHub runner.
TTNY = os.environ.get("TTNY_DIR") or os.path.join(os.path.dirname(ROOT), "ttny")
HOST = "https://v3.football.api-sports.io"

# A flag is 4:3 everywhere it comes from, and keeping it 4:3 is what makes
# twenty of them in a row look like one set rather than twenty cut-outs.
FLAG_W, FLAG_H = 128, 96

# What the sheet calls a country, where that is not what the API calls it.
ALIAS = {
    "turkiye": "turkey",
    "north macedonia": "macedonia",
    "united states": "usa",
    "czechia": "czech republic",
    "democratic republic of the congo": "congo dr",
}


def fold(s):
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", s)).strip()


def key_of(path):
    rows = {}
    if os.path.exists(path):
        for row in io.open(path, encoding="utf-8").read().strip().split(";"):
            if "|" in row:
                k, v = row.split("|", 1)
                rows[k] = v
    return rows


def ask(path, params, key):
    url = HOST + path + "?" + urllib.parse.urlencode(params)
    rq = urllib.request.Request(url, headers={"x-apisports-key": key})
    with urllib.request.urlopen(rq, timeout=45) as r:
        return json.loads(r.read().decode("utf-8"))


def to_png(svg, png):
    """The flag is SVG and has to be rasterised by something.

    rsvg-convert is what this was written against, but a GitHub runner has
    no librsvg on it and the nightly job died on the first country. cairosvg
    is a pip install away and does the same job, so whichever is there is
    used and the message says what to install when neither is."""
    try:
        subprocess.run(["rsvg-convert", "-w", str(FLAG_W * 2),
                        "-h", str(FLAG_H * 2), svg, "-o", png], check=True)
        return
    except (FileNotFoundError, subprocess.CalledProcessError):
        pass
    try:
        import cairosvg
    except ImportError:
        raise SystemExit(
            "no way to turn an SVG into a picture: install either "
            "librsvg2-bin (rsvg-convert) or the cairosvg package")
    cairosvg.svg2png(url=svg, write_to=png,
                     output_width=FLAG_W * 2, output_height=FLAG_H * 2)


def main():
    write = "--write" in sys.argv
    # Every country is fetched and rendered again only when asked. The
    # nightly job runs this with nothing new in the sheet most nights, and
    # redrawing seventy flags that have not changed is seventy downloads
    # and seventy conversions for no reason.
    force = "--force" in sys.argv
    key = os.environ.get("APIFOOTBALL_KEY", "").strip()
    stash = os.path.expanduser("~/.apifootball_key")
    if not key and os.path.exists(stash):
        key = io.open(stash, encoding="utf-8").read().strip()
    if not key:
        print("no key: export APIFOOTBALL_KEY, or ~/.apifootball_key")
        return 1

    names = json.load(io.open(os.path.join(HERE, "sheet_names.json"),
                              encoding="utf-8"))["clubs"]
    index = os.path.join(ROOT, "crests", "index.txt")
    rows = key_of(index)

    # The API's own list of countries is what decides whether a name in the
    # club column is a country at all, and it carries the flag with it.
    countries = ask("/countries", {}, key).get("response") or []
    flags = {fold(c["name"]): c for c in countries if c.get("flag")}
    # A key that has been regenerated still answers, with an error in the
    # body and an empty list. Without this the tool printed "but no flag"
    # seventy times and finished as though all was well.
    if not flags:
        print("the API returned no countries at all: the key is probably "
              "wrong or spent. Nothing was changed.")
        return 1

    # The ids: from the game's cache where it has them, since that costs
    # nothing, and from the API for the rest.
    cache = {}
    ex = os.path.join(TTNY, "data", "cache", "extra_teams.json")
    if os.path.exists(ex):
        for tid, v in json.load(io.open(ex, encoding="utf-8")).items():
            if v.get("kind") == "nat":
                cache[fold(v.get("name"))] = tid

    want = []
    for n in names:
        f = fold(n)
        a = ALIAS.get(f, f)
        if a in flags or f in cache or a in cache:
            want.append((n, f, a))
    print("%d of the sheet's %d club names are countries" % (len(want), len(names)))

    done = skipped = asked = 0
    nations = {}
    kept = 0
    for name, f, a in want:
        tid = cache.get(a) or cache.get(f) or rows.get(f)
        # An id already in the index may be a club the word fallback found,
        # which is the Chile bug, so anything not known to be a national
        # side is confirmed before it is trusted.
        if tid and not (cache.get(a) or cache.get(f)):
            try:
                body = ask("/teams", {"id": tid}, key)
                asked += 1
                tm = ((body.get("response") or [{}])[0].get("team") or {})
                if not tm.get("national"):
                    tid = None
            except Exception as e:
                print("  %-34s could not check %s (%s)" % (name, tid, e))
                tid = None
            time.sleep(0.4)
        if not tid:
            try:
                body = ask("/teams", {"search": a}, key)
                asked += 1
            except Exception as e:
                print("could not reach the API (%s); stopping" % e)
                break
            for r in (body.get("response") or []):
                tm = r.get("team") or {}
                if tm.get("national") and fold(tm.get("name")) in (a, f):
                    tid = str(tm["id"])
                    break
            time.sleep(0.4)
        if not tid:
            print("  %-34s no national side found" % name)
            continue

        fl = flags.get(a) or flags.get(f)
        if not fl:
            print("  %-34s %-7s but no flag" % (name, tid))
            continue

        dest = os.path.join(ROOT, "crests", tid + ".webp")
        was = ""
        if os.path.exists(dest):
            try:
                im = Image.open(dest)
                was = "%dx%d" % im.size
            except Exception:
                was = "?"
        here = was == "%dx%d" % (FLAG_W, FLAG_H)
        if write:
            # The name as the sheet writes it, and the folded one, both point
            # here: an entry of its own is what keeps the word fallback from
            # handing Chile to Universidad de Chile. That is written whether
            # or not the picture itself had to be drawn again.
            rows[f] = tid
            nations[f] = tid
        if write and (force or not here):
            raw = urllib.request.urlopen(fl["flag"], timeout=45).read()
            tmp = "/tmp/flag.svg"
            io.open(tmp, "wb").write(raw)
            png = "/tmp/flag.png"
            to_png(tmp, png)
            im = Image.open(png).convert("RGBA")
            im = im.resize((FLAG_W, FLAG_H), Image.LANCZOS)
            im.save(dest, "WEBP", quality=92, method=6)
            done += 1
            print("  %-34s %-7s %s -> flag %dx%d" % (name, tid, was or "new",
                                                     FLAG_W, FLAG_H))
        elif write:
            kept += 1
        else:
            skipped += 1
            print("  %-34s %-7s %s -> flag %dx%d" % (name, tid, was or "new",
                                                     FLAG_W, FLAG_H))

    if write:
        # The countries and their ids, written down so a check can hold the
        # page to them: Chile wore the crest of Universidad de Chile for
        # weeks and nothing noticed, because a badge was shown and only a
        # human could see it was the wrong one.
        io.open(os.path.join(ROOT, "crests", "nations.txt"), "w",
                encoding="utf-8").write(
            ";".join("%s|%s" % (k, v) for k, v in sorted(nations.items())))
        io.open(index, "w", encoding="utf-8").write(
            ";".join("%s|%s" % (k, v) for k, v in sorted(rows.items())))
        print("\n%d flags written, %d already there, %d calls asked for, "
              "index holds %d names" % (done, kept, asked, len(rows)))
    else:
        print("\n%d would be written, %d calls asked for; pass --write"
              % (skipped, asked))
    return 0


if __name__ == "__main__":
    sys.exit(main())
