#!/usr/bin/env python3
"""Build thumbs/ from pics/.

The gallery was serving the originals: seventy-seven photographs straight
off a phone, 76 MB of them, one of them 7 MB on its own. The grid is lazy,
so you only pay for what you scroll past, but scrolling past all of it on a
phone costs more than every other thing on the site put together, and the
same file was loaded again full size when you opened one.

A thumbnail is 600px on its long side, which is twice the widest a grid
tile ever is, WebP at quality 72. The whole grid comes to a couple of
megabytes. The original is still what opens in the lightbox, which is the
one place somebody actually wants it.

EXIF orientation is baked in: a browser rotates a JPEG by its tag when it
displays it, and a thumbnail written without that step comes out on its
side.

Run after adding pictures; check_data.py fails if a picture has no thumb.
"""

import os
import sys

from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PICS = os.path.join(ROOT, "pics")
OUT = os.path.join(ROOT, "thumbs")
EXT = (".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif")
LONG = 600
QUALITY = 72


def thumb_name(name):
    return os.path.splitext(name)[0] + ".webp"


def main():
    if not os.path.isdir(PICS):
        print("no pics/ folder", file=sys.stderr)
        return 1
    os.makedirs(OUT, exist_ok=True)
    names = sorted(n for n in os.listdir(PICS)
                   if n.lower().endswith(EXT) and not n.startswith("."))
    want = set()
    made = 0
    for n in names:
        out = thumb_name(n)
        want.add(out)
        dst = os.path.join(OUT, out)
        src = os.path.join(PICS, n)
        if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
            continue
        with Image.open(src) as im:
            im = ImageOps.exif_transpose(im)
            im = im.convert("RGB")
            im.thumbnail((LONG, LONG), Image.LANCZOS)
            im.save(dst, "WEBP", quality=QUALITY, method=6)
        made += 1
    # a thumbnail whose picture is gone is just weight
    for n in os.listdir(OUT):
        if n.endswith(".webp") and n not in want:
            os.remove(os.path.join(OUT, n))
    total = sum(os.path.getsize(os.path.join(OUT, n)) for n in os.listdir(OUT))
    print(f"{len(want)} thumbs ({made} rebuilt), {total/1048576:.1f} MB in all")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
