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

## Rebuilding every plan from nothing

`mkstatic.py` turns `static.json`, the two Game Plan screens read off the
picture, into grid positions, and `build4.py` derives the two fluid plans from
`kickoff.json`, `match_logs.json` and the average-position files. Between them
they regenerate all four plans with no reference to what the app already holds,
which is how the layout is re-checked after a rule changes.

The rules they follow:

- Position 1 sits 14.90 per cent down the pitch and each further position is
  worth 1.800 per cent, so position 40 falls on 85.10 and the keeper on 44.31.
  Every one of those numbers is measured on the online meta's own screen and on
  nothing else.
- Where a line falls exactly between two positions, as the meta's holding line
  does, it is read as the higher of the two.
- In each of the two fluid shapes the most advanced man stands on 5 and the
  second deepest on 33, and everyone else keeps his measured proportion between
  them. A man deeper than that second one keeps his proportion as well.
- Every kick-off line the drawing puts between the back one and the front one
  is a midfield line, so one that lands outside 13 to 29 is held at the edge.
- The real shape's widest men on each side are set to the kick-off's widest, and
  the rest keep their proportion across.
- A man whose real height is above his kick-off height changes position in the
  shape with the ball, one below it in the shape without.
- A man already standing on his kick-off spot never moves for another, and a
  newcomer who cannot stand there takes the nearest free position instead.
- A wide man who changes line keeps a wide position where the band allows one,
  a central man a central one.
- A winger the front line names keeps that name in the other two formations
  wherever the spot he was measured at still allows it.

## Where the grid comes from

Position 3 sits 14.90 per cent of the pitch from the far goal line and
position 35 sits 78.20, both read off the online meta's own Game Plan screen.
One position is therefore 1.978125 per cent: position 1 falls on 10.94, 
position 40 on 88.09, the halfway line between 20 and 21, and the keeper, who
cannot be moved, on 42.

Across, two Edit Position screens settle it the same way: one of them puts a
man at each end of the grid, and both agree that column 1 sits on 7.5 per cent
of the width and column 101 on 92.5, so a column is worth 0.85 per cent of it.
The grid stops short of both touchlines exactly as it stops short of both goal
lines. Every other number in the app follows from those four readings.
