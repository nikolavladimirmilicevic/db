"""Drop the pictures and the lookups nothing on the site asks for.

The badges came in as a job lot: 1,886 clubs, 7.8MB, because the cache they
were taken from holds every club in Europe. The sheet names 377 clubs. The
name shards had the same shape of problem, holding 75,000 footballers for a
sheet that names 1,889.

So this keeps what the site actually resolves to and removes the rest. What
is kept is not a guess: tools/unplaced.mjs opens the real page, asks its own
crestSrc() and faceId() about every name in the sheet, and writes down the
answers in tools/used.json. Anything not in that list is reachable by
nothing.

That is only safe because a new club or a new footballer no longer has to be
in the repository already: .github/workflows/pictures.yml reads the sheet,
notices what the site cannot show, and fetches it. Pruning without that job
would mean a new man silently has no photograph until somebody notices.

    python3 -I tools/prune.py           # say what would go
    python3 -I tools/prune.py --write   # remove it

Run tools/unplaced.py and tools/unplaced.mjs first: this reads what they
wrote.
"""

import io
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def kb(n):
    return "%.1f MB" % (n / 1048576.0) if n >= 1048576 else "%d KB" % (n / 1024)


def main():
    write = "--write" in sys.argv
    used_path = os.path.join(HERE, "used.json")
    if not os.path.exists(used_path):
        print("tools/used.json is not here: run tools/unplaced.py then"
              " tools/unplaced.mjs first")
        return 1
    used = json.load(io.open(used_path, encoding="utf-8"))
    keep = set(used.get("crests") or [])
    # The countries are kept whether or not a name in the sheet reached them
    # this time: they are a fixed set and a flag is what the site shows for
    # any of them.
    nations = os.path.join(ROOT, "crests", "nations.txt")
    if os.path.exists(nations):
        for row in io.open(nations, encoding="utf-8").read().strip().split(";"):
            if "|" in row:
                keep.add(row.split("|", 1)[1])
    print("%d badges are reachable from the sheet" % len(keep))

    crests = os.path.join(ROOT, "crests")
    files = [f for f in os.listdir(crests) if f.endswith(".webp")]
    gone = [f for f in files if f[:-5] not in keep]
    freed = sum(os.path.getsize(os.path.join(crests, f)) for f in gone)
    print("  %d badge files, %d of them reachable, %d to remove (%s)"
          % (len(files), len(files) - len(gone), len(gone), kb(freed)))

    # The index may point at a badge that is about to go, and an index entry
    # with no file behind it is worse than no entry: the page believes it has
    # a badge, and tools/unplaced.mjs believes the club is covered.
    index = os.path.join(crests, "index.txt")
    rows = {}
    if os.path.exists(index):
        for row in io.open(index, encoding="utf-8").read().strip().split(";"):
            if "|" in row:
                k, v = row.split("|", 1)
                rows[k] = v
    kept_rows = {k: v for k, v in rows.items() if v in keep}
    # Every club the sheet names gets an entry of its own, pointing at the
    # badge it resolved to before anything was removed. The page has a last
    # resort where a club owns any word no other club uses, and thinning the
    # index changes which words those are: "Real Sociedad B" found its badge
    # through the word "sociedad" and lost it the moment "real" stopped
    # being ambiguous. An explicit entry does not move under it.
    for k, v in (used.get("clubs") or {}).items():
        if v in keep:
            kept_rows[k] = v
    print("  index: %d names, %d of them still pointing at a badge"
          % (len(rows), len(kept_rows)))

    faces = os.path.join(ROOT, "faces")
    before = sum(os.path.getsize(os.path.join(faces, f))
                 for f in os.listdir(faces) if f.endswith(".txt"))
    print("  name shards: %s on disk (tools/faces.py --only trims these)" % kb(before))

    if not write:
        print("\nnothing removed; pass --write")
        return 0

    for f in gone:
        os.remove(os.path.join(crests, f))
    io.open(index, "w", encoding="utf-8").write(
        ";".join("%s|%s" % (k, v) for k, v in sorted(kept_rows.items())))
    io.open(os.path.join(HERE, "crest_map.txt"), "w", encoding="utf-8").write(
        ";".join("%s|%s" % (k, v) for k, v in sorted(kept_rows.items())))
    left = sum(os.path.getsize(os.path.join(crests, f))
               for f in os.listdir(crests) if f.endswith(".webp"))
    print("\nremoved %d badges, %s freed, %s left in crests/"
          % (len(gone), kb(freed), kb(left)))
    print("the git history still holds them: nothing here rewrites it")
    return 0


if __name__ == "__main__":
    sys.exit(main())
