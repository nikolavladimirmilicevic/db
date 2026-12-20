# Average positions from Sofascore graphics

`avgpos.py` finds the pitch rectangles in a Sofascore average-positions
screenshot, detects the eleven dots, reads the shirt numbers off them and
resolves anything the OCR misses by elimination against the XI already stored
in the match log. `runflick.py` runs it over a whole window and converts the
dots to the same 0-100 depth and width the game plans use, with depth 0 at the
side's own goal line and width read from the attacking side's point of view.

Orientation is taken from the keeper: his dot sits at his own goal, so if he is
at the top of the picture the side attacks down the screen and screen-left is
the side's right. If he is at the bottom it is the other way round.

`flick_avg.json` is one row per player per match for the Flick window.
`flick_phase.json` fits each player's depth against the possession share of the
match it was measured in. The slope is how far he travels as the side sees more
of the ball, and that is what sets his swing between the two fluid phases.

A pitch is found by pairing bright vertical lines, and several pairs can
bracket a region of the right height, including one that runs from the left
pitch across the gap to the right one. A pitch drawn to scale is 68 by 105, so
width over height is about 0.648, and that is what tells the real pitch from
the accident. Rank the candidates by how close their aspect is before dropping
overlapping duplicates, or the wrong rectangle wins and every width comes out
squashed and shifted. Depths survive it, because both rectangles share the same
top and bottom edge, which is why the Riera and Ferguson depths came out
identical once the shapes were fixed.
