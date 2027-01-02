"""The round avatars, cut from the crew's wide photographs.

    python3 -I tools/avatars.py

A circle cut by CSS from the middle of a 680x382 picture could not centre
four heads that stand in four different places. Each head is measured here
by hand, crown to chin and ear to ear, and the square is cut round its
middle with the same margin for everybody, so the heads come out the same
size. All four stand close to the top edge of their picture; the few
missing rows of background are the top row carried upwards.

A new photograph, or a new man: put his head's box in HEADS and run it.
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
#        left, top, right, bottom of the head, in the photograph's pixels
HEADS = {"mili": (225, 5, 405, 260), "golrance": (270, 8, 425, 228),
         "nino": (225, 7, 402, 250), "pedja": (225, 2, 353, 175)}
ROOM = 1.24      # the square against the height of the head
SIZE = 240

for name, (l, t, r, b) in HEADS.items():
    im = Image.open(os.path.join(ROOT, "players", name + ".jpg")).convert("RGB")
    # what the page reads each man's colour from
    im.resize((56, 56), Image.BOX).save(os.path.join(ROOT, "players", name + "-tone.webp"), lossless=True)
    side = round((b - t) * ROOM)
    x, y = round((l + r) / 2 - side / 2), round((t + b) / 2 - side / 2)
    up = max(0, -y)
    if up:
        big = Image.new("RGB", (im.width, im.height + up))
        big.paste(im.crop((0, 0, im.width, 1)).resize((im.width, up)), (0, 0))
        big.paste(im, (0, up))
        im, y = big, y + up
    out = im.crop((x, y, x + side, y + side)).resize((SIZE, SIZE), Image.LANCZOS)
    out.save(os.path.join(ROOT, "players", name + "-head.webp"), quality=88, method=6)
    print(name, side, "px square")
