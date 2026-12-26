#!/usr/bin/env python3
"""Write pics.txt from whatever is in pics/.

The gallery used to learn its own contents by asking the GitHub API for a
directory listing at page load. That works until it does not: the
unauthenticated API allows sixty calls an hour from an address, and a
visitor who is over that, or offline, or opening the site from anywhere
that is not github.io, is told the gallery "fills in automatically once the
site is live" while seventy-seven pictures sit in the repository beside the
page saying it.

The listing is a fact about the repository, so it is written down in the
repository. Run this after adding or removing pictures; check_data.py fails
if the file and the folder disagree.
"""

import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PICS = os.path.join(ROOT, "pics")
OUT = os.path.join(ROOT, "pics.txt")
EXT = (".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif")


def listing():
    if not os.path.isdir(PICS):
        return []
    return sorted(n for n in os.listdir(PICS)
                  if n.lower().endswith(EXT) and not n.startswith("."))


def main():
    names = listing()
    if not names:
        print("no pictures found in pics/", file=sys.stderr)
        return 1
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("\n".join(names) + "\n")
    print(f"{len(names)} pictures written to pics.txt")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
