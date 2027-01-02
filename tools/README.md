# What is in this folder

Two bodies of work share it, and these notes run in the order things were
done, newest at the bottom. If you are looking for something specific:

**The site's checks.** `check.mjs` is the suite: it runs the page in a real
browser against a fake sheet and asserts what a reader should see. `node
tools/check.mjs` runs everything, `node tools/check.mjs live` runs only the
group that needs a browser session of its own. `check_data.py` is the
cheaper pass over the file itself: dead CSS, page weight, names typed by
hand, em dashes. `fake-sheet.mjs` is the sheet the browser gets instead of
Google's: `serveFakeSheet(target, mangle, opts)`, where `mangle` corrupts a
reply to see what the page does with it and `opts.until` stops the season
partway so the tournaments still to come can be tested.

**Looking for trouble.** Three sweeps walk every page and ask one kind of
question of everything on it: `clipping.mjs` whether text is cut off, a box
sticks out past the page, or a card has a strip of nothing at the bottom;
`contrast.mjs` whether the words have the contrast to be read;
`tapping.mjs` whether what you tap is big enough, goes somewhere, and can
be spoken. Each runs on its own and prints what it finds; the check suite
imports all three and walks the pages once, asking all of them at each
stop. Beside them, `monkey.mjs` clicks about the site at random,
`css_audit.mjs` reads the stylesheet two ways, `draw_fairness.mjs` runs the
draw thousands of times and counts what comes out, on a copy of the draw's
own code that `extract_draw.py` lifts out of the page, and `clock.mjs`
moves the clock to see what the page says on a different day.

**The PES game plans.** Everything else, and most of the notes above the
line below: reading average-position graphics (`avgpos*.py`, `run*.py`),
working out the shapes and settings from them (`derive*.py`, `bands.py`,
`styles.py`, `settings.py`), rebuilding every plan from nothing
(`rebuild.py`, `build*.py`, `verify_plan.py`), and writing the result back
into the page in one pass (`apply.py`). The `*_avg.json` and `*.json` files
beside them are the readings and the derived plans.

A check is only worth having if it fails when the thing it watches breaks,
so every one of them here was proved by breaking that thing on purpose and
watching it go red. Where a fault proved nothing, the notes say so.

---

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
- Which halves a man stands in across the three formations decides his
  midfield position. AMF runs 13 to 20, which is the opposition half, DMF 21
  to 29, which is his own, and CMF, LMF and RMF the whole way from 13 to 29,
  saying nothing about which half. Above the line in all three he is an
  attacking midfielder, below it in all three a defensive one, in both a
  central one. The name changes only where the game allows it on that spot,
  which keeps a wide man wide: AMF and DMF may only stand between columns 18
  and 84.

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

## Where the settings come from

`instructions.json` holds the two Advanced Instructions lists exactly as the
game names them, read off five photographs of the menu. Defensive is an
attacking instruction and Counter Target a defending one, which is the
opposite of what the app said before, and there is no instruction called Out
Wide at all.

`settings.py` works the ten basic settings and the four advanced slots out of
the ten matches behind a plan, one or two figures to a setting, so two plans
with the same figures get the same answer:

- Attacking Style: possession at 55 per cent or more.
- Build Up: long balls under a tenth of all passes.
- Attacking Area and Containment Area: crosses against touches in the box.
- Support range: touches in the opposition box, five to a notch.
- Defensive Style and Defensive Line: clearances a match.
- Pressuring: tackles and interceptions together.
- Compactness: shots conceded a match.
- Attacking 1: Tiki-Taka where the side keeps the ball and passes it short,
  Centring Targets where it attacks wide with two men up.
- Attacking 2: Attacking Full Backs where both full-backs climb a line with
  the ball, Hug the Touchline where the kick-off puts its widest men outside
  column 12 or 90.
- Defending 1: Gegenpress where the ball comes back high, Counter Target where
  the side sits deep.
- Defending 2: Swarm the Box at twelve shots conceded a match or more.

The meta and Klompa are read off their own screens, so for those two only the
slot and the spelling were corrected, never a value.

## Reading the average-position graphic

`avgpos4.py` reads the version of the graphic these screenshots show: two
portrait pitches side by side, one team on each, every man a filled disc with
his shirt number in it. The pitches are the two light rectangles on the dark
page; the discs are found with a circle finder rather than by colour, because
they come in white, navy, red and yellow and a circle is a circle whatever it
is filled with; and the pitch chosen is the one whose numbers match the eleven
in the log. `runenrique.py` drives it for the Enrique window, ten matches, a hundred and ten readings, eleven of eleven in each.

Two weaknesses of that reader came out on the Serbia window and are now fixed. A man drawn underneath two others shows too little of his outline for the circle finder at its strict setting, so the settings come in a ladder: a looser rung is climbed to only when the strict one came up short of eleven, and it may only ADD circles, never within nineteen pixels of one already accepted, which is closer than the drawing ever puts two men. And the page smooths these numbers by sub-pixel, so a white digit on a red disc is fringed in orange and violet and the ordinary grey conversion turned a 4 into a 7; the second pass now also reads each pixel's strongest channel, which collapses the fringe to white. Re-reading two of the published Enrique graphics gives the same twenty-two numbers as before, to within a twentieth of a per cent.

## National-team windows

Up to Paunović every window was one club, and a club keeps its shirt numbers
all season, so the number named the man and the whole derivation counted
numbers. A national side hands the numbers out again at every camp: inside
this one window the 9 is Joveljić, Mitrović and Milošević, the 3 is Pavlović
and Bukinac, the 25 is Stanković and Bukinac. So the identity is now the man
himself. A match may carry its own `sq`, a number-to-name map that wins over
the window's standing one, and `pick_eleven`, `build4` and `verify_plan` all
count names. For a club window, where no match carries `sq`, the two are the
same thing and the four published plans come out unchanged, field for field.

Two more things a national team brought with it. Sofascore draws each side on
its own half of the lineup graphic, so a side drawn on the right half has its
lines written right to left; a club is on the same half every time and a
country is not, so `mkkick` takes the side per graphic and the log's own lines
are written left to right from the team's point of view. And where an
advertisement covers the foot of the pitch it can hide a disc and put a
brighter one of its own in its place: every graphic of one shape is the same
drawing, so such a graphic is dropped with a line saying so rather than
guessed at, and the verifier checks the readings come from the shape's own
matches without demanding all of them.

## Reading a man against his own match

An average-position graphic is one match's picture of the shape, and how high
a side stands as a whole changes with the opponent: on this page the mean
outfield depth of one side runs from 37 per cent of the pitch in Munich to 60
in Doha. Where the eleven is settled every man is averaged over much the same
matches and that difference cancels itself out, which is why it went unnoticed
through four club windows. Where it is not settled it does not cancel: in the
Serbia window Dragojević had one match and it was a deep one, and he came out
the deepest man in the real shape although he was only the sixth deepest in
the match he actually played.

So every reading is now taken against its own match's outfield mean, the
keeper excluded, before the matches are averaged, and the window's own mean is
added back so the scale is unchanged. This is done in both dimensions.
Sideways the drift is smaller, a standard deviation of one to three points
against four to eight up and down the pitch, but it is not nothing: Ferguson's
side has matches with a mean width of 43.6 and matches with 53.6, which is a
whole match spent attacking down one flank, and whatever is done along one
dimension is done along the other.

Riera's plan comes through the depth correction untouched and moves a column
or two on the width one. The other four move on both. Two advanced
instructions move with them: Flick's and Paunović's second attacking slot goes
from Attacking Full Backs to Hug the Touchline, because on the corrected
reading Kounde and Eraković no longer climb with the ball.

## Where the real shape is pinned, edge by edge

Nikola's rule, stated edge by edge. In front, on the left and on the right,
the outermost man of the real shape goes where the kick-off's outermost man
stands. At the back he does not: there the SECOND deepest goes on the
kick-off's back line, 33, and the deepest is free to stand behind it.
Everyone else falls in proportion between the two ends.

The back edge is the one that is treated differently on purpose, and it was
tested the other way before being left as it is. Taking the true deepest man
at the back makes the real shape fit exactly inside the kick-off's own box,
which means nobody can ever be shown deeper than the back line: Cubarsi's drop
to 40 behind Flick's line becomes 33, Bernal stops dropping into the back line
at all, and in the Serbia window the compression lifts the whole measured set
two or three positions, which flips Dragojević and Stanković from the
defensive shape into the attacking one. A side that leaves a man behind its
line really does that, so the second deepest is what says where the line is.

## Rebuilding every plan from the readings

Everything downstream of the average-position readings is regenerated by
re-running `mkkick.py`, `build4.py` and `settings.py`; `verify_plan.py` then
rebuilds each plan a second time from the rules as stated, without reusing
`derive.py`, and compares it with what the page holds.

The readings themselves are the boundary. They were not all taken with the
same reader: Riera, Ferguson and Flick were read with `avgpos`, `avgpos2` and
`avgpos3`, Enrique and Paunović with `avgpos4`, and the 2008 pages use a page
layout `avgpos4`'s pitch finder does not handle. Re-reading all five windows
with one reader is therefore not available. What was done instead: every
upload was scanned for the two-pitch average-position page, 56 were found, and
each was matched back to its match by the geometry of its discs alone, no
OCR. Where a page could be read both ways the fresh reading and the stored one
agree to within 1.32 points of the pitch, which is under half a grid position.
`avg_sources.json` records which upload each stored reading came from, for 38
of the 50 matches; the rest had no page the finder recognised.

Two fields are not derived from the window and are not regenerated with it.
Playing styles are a judgement per player, which is why Vidić is The Destroyer
and Ronaldo a Dummy Runner rather than whatever their kick-off role would
default to; the fallback map in `pipeline.py` is only for a man who has none
yet. And the two static plans, the online meta and Klompa, are read off Game
Plan screens and have no window to derive anything from, so their empty stats
and substitution notes are correct and not a gap.

## Playing styles, derived

Styles used to be the one thing on the page picked by hand. `styles.py`
derives them instead, from the same three shapes as everything else, with the
thresholds stated once and applied to every plan.

What the rule reads. A centre-back: whoever stands highest with the ball
builds, and where the pair stands level, which is usual, the one who drops
least without it builds and the one left covering destroys. A full-back: into
the forward band is a Full-back Finisher, up four or more is Offensive, no
climb is Defensive. A holding midfielder: dropping four into the line is an
Anchor Man, climbing three is Box-to-Box, travelling twenty columns is an
Orchestrator. A central midfielder: into the attacking band and eight columns
infield is a Creative Playmaker, a span of five is Box-to-Box, otherwise an
Orchestrator. A wide midfielder: coming twenty-five columns inside is looked
at before getting high, because a wide man who finishes in the middle of the
front line is not a winger however far up he ends. A forward counts as
deep-lying only if he drops off WITH the ball; dropping without it is what
every forward does. The goalkeeper follows the plan's own Defensive Line.

Three of these say something the hand-picked styles did not. Kounde is a
Defensive Full-back where Balde is Offensive, because Kounde does not leave
the line and Balde climbs five. Eraković is Defensive too, because he comes
infield rather than up. And van der Sar is a Defensive Goalkeeper, the only
one on the page, because Ferguson's Defensive Line is 2.

The two static plans keep their hand-picked styles. They are read off a Game
Plan screen, a man there has one position and no movement at all, and the
rule has nothing to work from that the hand-picks do not already say better.

## The game's own spelling

Read off the Attacking and Defensive Instructions help screens, photographed
in the game.
Build Up is `Short-pass` and `Long-pass`, both hyphenated and both lower case
after the hyphen; the page had `Short Pass` and `Long Ball`, and `Long Ball`
was not a value the game offers at all. The fourth slider is `Support range`,
with a small r, not `Support Range`. The rest check out as written: Attacking
Style, Build Up, Attacking Area, Positioning, and the values Possession Game,
Counter Attack, Wide, Centre, Flexible and Maintain Formation.

What the game says each one does, in its own words, so a note on the page
never contradicts it:

- Possession Game: players look to retain possession when there is little
  space, and available teammates provide the necessary support.
- Counter Attack: on the ball, players burst forward looking to get themselves
  into threatening areas.
- Short-pass: break the opposition down by out-passing them all the way up the
  pitch, players keeping a certain distance to make space for passes.
- Long-pass: a direct style of long balls to the front line; players pull
  opponents away to make space, and once a long ball finds its target they
  turn to supporting the attackers ahead of them.
- Wide: the team attacks mainly from out wide, with more links and
  combinations in the wings during build up.
- Centre: the same through the middle.
- Flexible: free-flowing football, players exchanging positions to cover for
  teammates.
- Maintain Formation: players try to hold the team's overall shape.
- Support range: the higher the level, the more players spread out when
  looking to receive passes.

The defensive side had two of its own, and one of them was the same kind of
mistake as `Long Ball`. Containment Area offers `Centre` and `Wide`; the page
had `Middle`, which is not in the menu, in five plans. And the style is
`All-out Defence`, with a small o, not `All-Out Defence`. `Frontline
Pressure`, `Pressuring` with `Aggressive` and `Conservative`, `Defensive Line`
and `Compactness` all check out as written.

What the game says the defensive settings do:

- Frontline Pressure: when possession is lost, players apply pressure from the
  front, looking to win the ball high up the pitch.
- All-out Defence: when possession is lost, players drop back into their own
  half and form a defensive wall.
- Containment Area Centre: form a defensive line that cuts out all avenues for
  forward passes, then force the opposition towards the centre, where the team
  can defend in numbers.
- Containment Area Wide: shepherd the opposition out wide, then defend in
  numbers when they try to play forward passes.
- Pressuring Aggressive: the first defender moves in and closes the attacker
  down, trying to win the ball back.
- Pressuring Conservative: the first defender holds the attacker up at arm's
  length rather than moving in and risking being beaten.
- Defensive Line: the higher the level, the further up the pitch the line sits.
- Compactness: the higher the level, the more compact the shape when defending.

Worth keeping in mind when a note is written: Containment Area Centre is not
about having bodies in the middle, it is about cutting the forward pass and
herding play there. Pressuring is about the FIRST defender only, not about how
hard the whole side presses, which is what Defensive Style decides.

## The advanced instructions in the game's own words

Photographed off the Advanced Instructions help screens, attacking and
defending. Every one of the eighteen names already matched; what the
descriptions changed was the reasoning behind three rules.

Attacking: Anchoring holds a man in his horizontal position. False Winger
takes the wide men inside and sends the full-back on that side up. Defensive
keeps the named players from pushing forward. Hug the Touchline keeps the
flank players near their touchline even when the ball is on the far side.
Attacking Full Backs sends both full-backs forward with midfielders dropping
to cover AND the wingers coming towards the centre. Wing Rotation sends a
teammate to the touchline to give the man on the wing an option. Tiki-Taka
prioritises passing and makes players TEND NOT to dash into the space behind
the defence. False No. 9 drops the striker into the hole and pushes the others
into the space he leaves. Centring Targets puts the forwards in front of goal
to wait for the cross. False Full Backs takes the full-backs out of their
traditional positions and into the CENTRE.

Defending: Wing Back drops the wide midfielders or wingers back to cover.
Tight Marking marks certain men much tighter, and space opens up as they track
their man. Deep Defensive Line drops the team to guard against through balls,
and because nobody is tightly marked it is easier to pass to feet. Swarm the
Box groups players in front of goal WHEN THE OPPONENT IS PUSHING UP THE WING,
and makes it easier for them to shoot from distance. Counter Target keeps
certain forwards near the opposition box rather than dropping back, and saves
their energy. Gegenpress wins it back at once with several men, and demands a
lot of stamina.

Three rules changed because of this.

False Full Backs is a full-back going inside rather than forward, which is
Eraković exactly: column 93 to 78 with the ball, still in the back line. His
slot had been Hug the Touchline, and that instruction claims a flank player
stays near his touchline, which he plainly does not. The rule now tries
Attacking Full Backs, then False Full Backs, then Hug the Touchline.

Attacking Full Backs turns out to describe a whole shape rather than two
players, since the game says the wingers come inside as the full-backs go.
That is Ferguson's plan in one line and it is why one instruction covers it.

The defending pair was the bigger fault. Counter Target had been the
else-branch of a test about recoveries, so Serbia carried it without a single
forward who stays up; Swarm the Box had been keyed on shots conceded, which is
not what the game says it is for. Each of the four is now its own test, in
this order, and what is not evidenced stays Off:

- Gegenpress: recoveries at least 45 on clearances under 25.
- Counter Target: a forward whose off-the-ball row is no deeper than his
  kick-off row plus one.
- Wing Back: a wide man who drops three rows or more off the ball.
- Swarm the Box: at least 5 corners conceded a match, the only wing-pressure
  signal these match pages carry.

Riera and Ferguson came out unchanged. Flick gains Wing Back on Yamal, PSG
gains Counter Target on Dembélé, and Serbia loses Counter Target it was never
entitled to, keeping Swarm the Box alone.

The costs the game states are now in the notes: Tiki-Taka suppressing runs in
behind, Swarm the Box conceding the long shot, Gegenpress demanding stamina.

## Rebuilding everything from scratch, 22 Dec 2026

Run after the four batches of help-screen photographs had been worked through,
to see whether the published page can still be produced from the evidence
rather than from its own history. It can. Every step was re-run and every
output came back byte for byte the same:

- `mkkick.py` over the lineup graphics: kickoff.json identical.
- `runpaunovic.py` over the ten Serbia graphics: all 110 readings identical.
- `runenrique.py` over the PSG graphics: the 55 readings it covers identical.
- `build4.py`: plan_raw.json identical, 0 illegal positions, 0 collisions.
- `mkstatic.py`: static_rows.json identical.
- `apply.py`: 0 shapes or styles changed, 0 setting values changed, across all
  seven plans.

Where the boundary of "from scratch" sits. Riera, Ferguson and Flick were read
with avgpos, avgpos2 and avgpos3, and the 2008 Sofascore pages use a layout
that avgpos4's pitch finder does not handle, so those windows cannot be put
through the current reader. And runenrique.py lists only five of the ten PSG
graphics; the other five were read in a later batch whose file list was not
kept with the script. Those readings all stand, they simply cannot be
regenerated by running one file. Everything downstream of the stored readings
regenerates in full.

`apply.py` is the splice that was missing. It writes the three shapes, the
playing styles and the fourteen setting values into index.html by locating
each plan object with a bracket count, and it never writes a note: when a
value changes it prints the change so the prose beside it gets rewritten by
hand. It replaces the hand-made edits that once deleted five fields from four
plans at a stroke.

## How much evidence each shape actually rests on

Every window holds ten matches and all five now have the average positions
read for all ten, 110 readings each. But the three shapes are built only from
the matches the coach STARTED in that plan's formation, because averaging a
4-4-2 together with a 4-2-3-1 smears the badges into a shape he never used.
That is deliberate, and it means the badges and the figures can rest on
different populations:

    plan            formation   started in   the rest
    riera-a         3-4-2-1       3 of 10    3-3-1-3 x2, five others once
    ferguson-2008   4-4-2         5 of 10    4-3-3 x2, three others once
    flick-433       4-3-3         6 of 10    4-2-3-1 x4
    enrique-433     4-3-3        10 of 10    none
    paunovic-srb    4-2-3-1       5 of 10    5-4-1 x2, three others once

The page said nothing about this, so a reader would take the badges for an
average of ten matches. Each window line now states the count, and Riera's
says plainly that no coach on the page changes shape more often: his plan is
the modal one at three, with a second shape at two behind it. PSG is the only
window where the badges and the figures come from exactly the same ten.

apply.py checks the sentence against the data, so adding an eleventh match
cannot quietly leave a wrong count on the page.

## What the five windows actually hold

Asked plainly: do we have everything for all ten matches of all five coaches?
Measured rather than assumed.

Complete everywhere: ten matches each, the starting eleven recorded for every
one of the fifty, and the average positions read for every one of them, eleven
men a match, 110 readings a window, 550 in all. No match is missing its shape.

The match pages carry thirty statistical fields between them and not every
page carries all thirty. Of the fifteen the fourteen settings read, one single
gap exists in the whole page: Flick's touches in the opposition box come from
eight of his ten, because two of those Sofascore pages do not carry the
figure. It changes nothing. Support range is 7 on the eight and 7 on all ten,
Containment Area is Centre either way. The note beside it now says which eight
it is, and apply.py prints every such field on every run so the next one
cannot hide.

The gaps outside those fifteen are read-only and already handled where they
show. The 2008 pages carry no xG, no big chances and no distance covered, so
Ferguson's tile shows shots and clearances instead. Serbia has xG on nine of
ten and the tile says so in words. Distance and sprints are thin for Serbia
and Flick and are not used for anything. Red cards appear only where one was
shown, which is what absence means there.

One ratio was quietly unsound and is now fixed: Containment Area divides
crosses attempted by touches in the box, and it was dividing an average of ten
by an average of eight. It is taken over the matches that carry both. Flick
goes from 0.546 to 0.451, still Centre.

## Putting all fifty graphics back through the reader

The page asserts a shape for fifty matches on the strength of readings taken
over months by four different versions of the reader. Until now that assertion
could not be re-tested except where a run script happened to exist. reread.py
does it properly: it walks avg_sources.json, puts every graphic whose source is
recorded back through the current reader, and compares. It writes nothing, so
it can be left running, which matters after a background re-read once
overwrote a window with half of one.

Provenance first. The run scripts knew three sources the record did not, so
avg_sources.json is now 41 of 50. The nine still missing are six of Ferguson's
ten, two of Flick's and one of Riera's.

Of the 41, 41 were re-read. The result splits in three.

Enrique and Paunovic, 20 graphics, 220 readings: every one reproduced to 0.0.
Those windows were read with the current reader, so they must, and they do.

Riera and Flick, 17 graphics: every man found on every graphic, agreeing to
within 1.3 points of the pitch, which is two thirds of one grid position. Both
were read with earlier readers, so the two instruments were made to derive the
plans side by side in a sandbox. Flick's badges came out IDENTICAL, all
thirty-three. Riera moved three: Nakayama and Abu Fani by one column in
possession, and Lucic by two rows. Nothing was changed on the page; the right
conclusion is that Riera's in-possession badges carry about a position of
reader uncertainty on those three men, and that Flick's carry none.

Ferguson is the exception and it runs the other way. On 2008-04-29 the current
reader swapped two shirt numbers, putting van der Sar at depth 39 out on the
right touchline and Hargreaves in the goalmouth. The STORED reading has it
right. The 2008 pages are older and smaller and avgpos4 is not safe on them,
so the earlier reader's values stand and must not be replaced. The sandbox
showed eight of his badges moving, including Hargreaves from a right midfielder
to a right-back, but that is the bad graphic propagating through four matches,
not a fault in what is published.

So: nothing on the page changed, and that is the finding. The claim that was
being tested held everywhere it could be tested.

## Never two men on one flank position

Nikola's rule, and it is about how a formation READS, not about where the
measurement puts people. A shape with two left midfielders in it is not a
shape anyone would set up in the game, whatever the average positions say.
So within each of the three shapes no flank position may be held twice:
not two left-backs, not two right midfielders, not two wingers.

Only one case existed on the whole page. Serbia in possession had Terzic
climbing off the left touchline to row 25 and Lucic already standing at row
14, and both came out LMF, because the left lane offers nothing else between
rows 13 and 29.

Which of the two moves is decided by the rule that was already there and
outranks this one: the man holding the position he had at kick-off was there
first and never moves, and the one who ARRIVES in the shape is the one who
goes. Lucic is a left midfielder at kick-off and stays exactly where he was.
Terzic arrives from left-back, so he is the one pulled back, down the flank
ladder to LB at row 30. Each flank is that ladder, LWF above LMF above LB, and
the man who has to move goes to the nearer band, up or down, whichever is the
shorter legal step. Nobody crosses the pitch: the lane is what makes him a
flank player, so only his label and his row move.

That left a second fault behind it. Terzic measures row 25 with the ball,
eight positions up, which is an offensive full-back; with his badge pulled
back to 30 the style rule read a three-row climb and called him defensive. A
playing style says how a man plays, so it is now read off the measurement
rather than off the badge, and the two are allowed to disagree: the badge is
what you set on the pitch, the style is what he does. Across all seven plans
that changes exactly one style, Terzic's, back to Offensive Full-back.

verify_plan.py carries the flank rule and the kick-off precedence too, written
separately, and the check for a doubled flank position runs with the others.

## When the badge is not where the man stands

Terzic's case was not the only one of its kind, so it is now measured rather
than noticed. A badge can sit away from the measurement for three reasons: the
band clamps him, the position is held by someone who was there first, or two
men cannot stand within five rows and thirteen columns of one another.

Across all five derived plans, six badges differ from the measured row and
none by more than five. Four differ by one or two, which is rounding and
clamping and not worth a word. Two are large enough to change how the shape
reads, and both are now stated on the page:

- Riera, in possession: Abu Fani measures row 12, his badge sits at 8. He and
  Handel converge on the same column with the ball, Handel at 13 holding the
  position he had at kick-off, and the game will not hold two badges that
  close, so Abu Fani is lifted clear. The tip now says to read him as a second
  ten level with Handel and not as a second striker.
- Serbia, in possession: Terzic measures row 25, his badge sits at 30, for the
  flank rule and the kick-off precedence above.

The check runs in apply.py on every pass, across and up: three rows or eight
columns, which are the same distance to the spacing rule. build4.py now keeps
each man's pre-legalisation column alongside his pre-legalisation row so the
sideways half of that check is possible at all. No column gap currently
reaches eight.

## The real shape is no longer anchored, 24 Dec 2026

Nikola's change, and it undoes the biggest piece of machinery on the page.

The kick-off graphic draws one half of a pitch, so it has to be pinned: its
front and back lines go on the game's own first and last lines and the widths
come straight off the drawing. That stays.

The average-positions graphic draws a whole pitch, so it needs none of that.
Every man now goes exactly where Sofascore put him, up and across, translated
into the proportions of the PES pitch. The anchoring that used to lay the real
shape onto the kick-off's outermost men is gone, and so is the stretch that
used to pull its widest onto the kick-off's widest. Where the result leaves
the game short of its two defenders or its forward, the minimum vertical move
is made to the deepest two or the highest one and to nobody else, which is the
rule that was already there.

It moves a great deal: 62 badges across the five derived plans, 43 of them by
three rows or eight columns or more, and seven of the fourteen settings
followed because the settings read the badges. Every summary, note and tip
that quoted a number had to be rewritten.

What it reveals is worth the disruption, because the old anchoring was
flattering the shapes. Three examples. Riera's back three measures as a
midfield three with the ball, rows 26, 24 and 23, and only two of them carry a
badge on the last line, because the game refuses a formation with fewer than
two defenders. Ferguson's Ronaldo and Tevez cross halves of the pitch off the
ball, forty-two columns and nineteen, where the anchored version had Ronaldo
standing still. And Serbia's Erakovic leaves right-back for the holding line
rather than shuffling fifteen columns inside it, which is a different player
entirely.

verify_plan.py was rewritten to the same model, separately, and agrees on all
five.

## Everything from scratch again, on the new model, 24 Dec 2026

Run straight after the anchoring was removed, because a model that cannot be
rebuilt is not a model. Every step was re-run and every output came back
identical to what is published: kickoff.json from mkkick, plan_raw.json from
build4 with 0 illegal positions and 0 collisions, static_rows.json from
mkstatic, and apply reporting 0 shapes, 0 styles and 0 setting values changed
across all seven plans. verify_plan, rewritten separately to the same model,
agrees on all five.

The 41 graphics with a recorded source went back through the reader at the
same time. Enrique and Paunovic, 20 graphics and 220 readings, reproduced to
0.0 again. Riera, Ferguson and Flick came back inside 1.3 points of the pitch,
two thirds of a grid position, which is the two readers disagreeing and not
the data moving; the one exception is still 2008-04-29, where the current
reader swaps van der Sar and Hargreaves and the stored reading is the correct
one.

What the new model costs is honesty about the badges, and that is now written
on the page. Ten badges sit away from the measurement, and nine of the ten
have the same cause: with the ball the centre-backs measure in MIDFIELD, rows
23 to 27, and the game refuses a formation with fewer than two defenders, so
two of them are held on the last line. Riera's Gudelj and Veljkovic, Flick's
Eric Garcia and Cubarsi, Enrique's Marquinhos, Serbia's Pavlovic and Terzic,
Ferguson's Hargreaves. Every one of those plans now says so in its own words.
The tenth is Doue, whose badge sits twelve columns from where he stands
because two badges cannot be that close.

## It need not be a centre-back the minimum pulls back

Asked directly: does the game's two-defender minimum always have to take the
centre-backs? It does not. The rule sorts the eleven by measured depth and
pulls the deepest men who are not already defenders, whoever they are, and the
label follows the lane they stand in, so a full-back standing deeper than his
centre-backs takes the badge and reads LB or RB.

In the five windows the two deepest with the ball happen to be the two
centre-backs every time, which is why the page reads as though the rule
prefers them. It does not, and in one case it was nearly decided the other
way: Flick's Eric Garcia measures 22.8 and Kounde 22.6, so the last line is
his by a TENTH of a position. One more match in that window could hand the
badge to the right-back, and the shape would show an RB on the last line with
Eric Garcia in midfield where he actually stands. Flick's page now says so.

apply.py reports any such choice decided by less than a position, but only
where the rule actually had to pull somebody back; a tie between two
centre-backs who are both already on the line is not a fragile choice, it is
just a tie.

## Two readings of the same page

The tactics page was carrying two jobs at once: the values to type into PES,
and the evidence behind every one of them. With a pad in your hands only the
first matters, and the second was burying it, so the page now has a picker at
the top and opens on Just what to set. The choice is kept on the device.

Lean hides what explains rather than instructs: the summary paragraph, the
five statistic tiles, the long notes under each setting, the how-to-play list,
the substitutions, the explanatory paragraphs under each heading, the position
ranges and the source line. What is left is the three pitches, the zone check,
the placement table and the checklist. On Serbia that takes the page from
6296 pixels to 3499, a cut of forty-four per cent, with nothing removed from
the file: the other reading is one select away.

Three real duplications were cut outright rather than hidden.

The Line-up step listed the eleven names, which the Positions step and the
placement table both already carry; it is gone. The Positions step used to
repeat all eleven spots in its note, where the table states them properly; it
now points at the table. And the source line ended by repeating the date that
the byline gives two lines above it.

Two more were reshaped. In the placement table a shape that never leaves the
kick-off said its position in full three times across the row, and now says
unchanged; and the grid reading under each cell is the precise form of the
sentence above it, so lean keeps the sentence. In the fluid steps the players
who move were in the note, which lean hides, so the names moved into the value
where they belong and the full man-by-man distances stayed in the note.

## One place for each fact about a player

Tapping a man on a pitch opens a panel with his playing style and his three
placements, which the page was then printing twice more: once in the placement
table and once as eleven rows of styles at the foot of the checklist. Three
copies of the same eleven facts.

The table is now the one place a player's facts live, because it is the only
one that shows all eleven at once, which is what you want while entering a
formation. His playing style sits under his name there. The checklist keeps a
single line saying there are eleven styles to set and where to read them,
which takes it from 31 items to 21.

The panel earns its place by being the precise reading: it keeps the grid
numbers, position 25 of 40 and column 72 of 101, which the lean table drops in
favour of the sentence. Inside the panel a shape that never left the kick-off
no longer prints those numbers either, since the line above it has just said
it did not move.

Lean is now 3254 pixels on Serbia against the 6296 it started at, a cut of
forty-eight per cent, with every word still one select away.

## The placement table is not needed to set a formation

Asked, and the answer is no. Tapping a man on a pitch opens a panel with his
playing style and his three placements, in stripes and in grid positions, so
the table below was an eleven-fold copy of it and the largest block on the
lean page.

It is gone from the lean view and still there in full. What only it carried
has moved: the eleven playing styles are now a single wrapped line in the
checklist, where they belong, since setting them is a step and reading them is
a glance. The Positions step points at the pitches rather than at a table that
may not be on screen, and the panel's prompt says to tap a man on a pitch.

The trade is real and worth naming: entering eleven positions from the panel
is eleven taps where the table was one list. The pitches carry the shape, the
panel carries the exact reading of whichever man you are unsure about, and the
table is one select away for anyone who wants to read straight down it.

Lean is 2348 pixels on Serbia against the 6296 this page began the day at, a
cut of sixty-three per cent, and 21 things to tick instead of 31.

## The page on the device it is used on

The tactics page had never been looked at on a phone, which is where someone
holding a pad reads it. Two things were wrong, and one of them was wrong
everywhere.

Names were printed through each other. Serbia in possession rendered
A. Stankovicojevic, because Dragojevic and Stankovic stand thirteen columns
apart, which is the game's own minimum distance, and thirteen columns is
narrower than either name. An SVG scales a collision along with everything
else, so this was on every screen, not just the small one. Names are now laid
out before anything is drawn: each starts on its own line under its badge and
drops a line at a time until it clears the names already placed, with a hair
line back to the badge when it has moved. Nobody is shifted sideways, so a
name always sits over its own man.

And three pitches stacked vertically put 1300 pixels between the first and
the third, which is not side by side in any useful sense. On a phone they are
now one row that snaps as you flick through it, the next shape a thumb away
instead of a scroll away, with the edge of the next pitch showing so it is
clear there is one. The desktop layout is untouched.

Serbia on a 390-pixel screen goes from 3880 pixels to 2929.

## When the sheet does not answer

The league tables come from a published Google Sheet, and this workspace
cannot reach docs.google.com, which turned out to be the best possible test
rig: it shows exactly what a visitor sees when they are offline or the sheet
is down.

The site already refused to invent data, which is right. Three things around
that were not.

The race chart said the chart appears once tournaments are played. That is a
statement about the season and it was being shown when the truth was that
nothing had loaded. A visitor would read it as the season not having started.
It now distinguishes the two cases.

Every failure said to try the refresh button, which is a small icon in the
header, several screens up on a phone. Each message now carries its own Try
again, and one listener on the document picks up buttons written into
messages long after the page was built.

And the retry was reloading the entire document, half a megabyte, to re-fetch
a few CSV files, losing the reader's place on the page. Try again now asks the
sheet again in place: it moves the cache-buster on, clears the success flags,
puts the loading cells back, re-runs the five loaders and re-arms the report.
Measured: no navigation, sixteen fresh requests, scroll position kept. The
header icon still does the full reload, which is what it is for.

## A broad pass over the whole site

Four things, found by measuring the file and by opening every page at 1180 and
390 pixels.

Sixty-four kilobytes were being shipped to produce one date. The page carried
the full match logs for all five derived plans, every statistic of every one
of the fifty matches, and the only thing any of it was used for was labelling
and ordering the dropdown by each coach's most recent match. The logs live in
tools/match_logs.json, where the pipeline reads them; the page now carries the
five dates. index.html goes from 504 KB to 442 KB, and the dropdown is
character for character what it was.

showSeason() called with nothing, or with a year the site has no sheet for,
printed "Season undefined" over an empty page. Routing guards against it, but
the function is global and did not guard itself. It now falls back to the
current season.

The draws page said "Loading competitors" for as long as the page was open
when the sheet was down, because its state only ever moved from loading to ok
and the failure line beneath it could never be reached. It now gives up after
3.8 seconds and says so, with a Try again that puts it back to waiting.

And its tournament pool reported "no unplayed ad hoc tournaments in the pool"
when nothing had loaded, which is the same lie the race chart was telling: a
statement about the calendar standing in for a failed request. It only counts
as loaded when it loaded.

## Every empty state on the site, audited

Having found the same fault four times by accident, I went looking for it
properly: every message the site shows when a list comes back empty, checked
against what it would be shown for. The fault is always the same shape, a
sentence about the league standing in for a request that failed, and the
visitor cannot tell the difference.

The season page was the worst of it, and it had no failure handling at all.
With its sheet unreachable, four of its five sections stayed blank under their
headings for as long as the page was open, and the fifth said there had been
no performances that season. Worse, loadSeason CACHED that emptiness, so even
a working retry would have served the same nothing back without asking again.
It now counts what actually arrived, caches only a real answer, and names the
failure in all five sections with a retry. The legacy-season branch had the
same hole and is covered too.

The latest-result block on the home page was only ever filled once tournaments
arrived, so when they did not it was an empty hole under its heading. It says
which of the two it is now.

The draws page said Loading competitors forever, and its tournament pool
claimed there were no unplayed tournaments. Both fixed in the previous pass.

What survived the audit: the all-time table falls back to the figures held in
the page, which is deliberate; "the table fills up once the first tournament
is played" is only shown after a successful fetch returned an empty table, so
it is true; and "No career data" comes from a list that ships with the page.

## One look for having nothing to show

The site is now honest in a dozen places where it used to be silent or wrong,
and all twelve of them looked like a page that had failed to finish loading:
a line of grey text, sometimes centred, sometimes stranded on the left,
sometimes a bare button hanging off the end of a sentence.

They share one treatment now. A mark, the sentence, the way out, stacked and
centred with the same spacing wherever it lands. The mark is a ring that turns
while something is still coming and stops, with a line struck through it, once
there is a retry to offer: a visitor can tell waiting from stopped without
reading a word.

Three details were in the way. A table cell cannot be a flex box, so the
standings messages now carry the panel inside the cell instead of on it. In a
grid or a flex container the block was shrinking to its text and sitting off
to one side, so it claims the whole row. And the global reduced-motion rule
already stops the ring from turning, which leaves a static mark rather than
nothing.

While there, the ad hoc block was left as a heading, a rule and empty space
when its tab did not answer. It says what happened now, like the rest.

## What the site says about itself, and to a screen reader

Two kinds of thing nobody had looked at.

Shared in a chat, the link carried no picture, only a line of text, which for
a league whose results get passed around on a phone is the one place the site
is seen most. There is now a card, 1200 by 630, built from the site's own
assets: the photograph behind the hero, washed in the page's ink with the same
cyan glow it has, the logo over it and the line about ten seasons underneath.
og:url, og:site_name, image dimensions and alt text, and the Twitter tags go
with it, so the preview is a picture and not a sentence.

And the page had no h1 at all. Every heading on it was an h2 or lower, which
leaves anyone moving by headings with no top of the page to land on. The logo
IS the title, so it is wrapped in one now.

Six Show-all buttons were announced as nothing but "button", and three selects
had no label at all: the tournament player filter and both head-to-head
pickers. All nine have names now. Twelve decorative icons were being read out
as images beside the words they illustrate; they are marked as decoration, and
the pitch drawings that carry a real label were left alone, as were the player
badges inside them, which are controls.

Audit after: no unnamed button, no unlabelled control, no unmarked icon, h1
first.

## The installed app was worse than no app

The service worker cached nothing on purpose, which kept results perfectly
fresh, and answered every request with a bare fetch. That second part made
the installed app worse than not installing it: with no signal the fetch
rejects, respondWith hands the page a network error, and nothing opens at
all. Without a worker the browser would have served its own copy.

Network first, then the cupboard. Online, every answer still comes from the
network and is exactly what it was. Offline, the shell opens from a copy kept
here and the page says for itself that the table could not be loaded, which
after this week it does properly in every section.

The sheet is never cached, and not by rule but by structure: anything that is
not our own origin is not touched at all. Results are the one thing that must
never be served stale, because a visitor reading last week's table without
being told is worse off than one reading no table.

Both halves were measured rather than assumed, against a local server:

- with the network cut entirely, a reload still opens the page, title and
  hero intact
- with a change published while the worker was active, the next load showed
  the change, so nothing goes stale

The manifest gained an id, a language, categories, the share card as its
screenshot, and two shortcuts, to the game plans and to the draws, both
pointing at routes the page actually has.

## The checks live in the repo now

Every check in this file grew as a throwaway script in a scratch folder, which
meant each session reinvented them, none of them were ever run as a set, and
nothing stopped one from quietly rotting. They are two commands now.

    node tools/check.mjs        the site as a visitor meets it
    python3 -I tools/check_data.py   what is written into it

check.mjs serves the repo from a throwaway local server rather than opening
the file, because a service worker will not run on file:// and the offline
check is the reason for having one. Six groups, and any can be run alone:
page (every script block parses, nothing throws on any of the five pages),
layout (nothing escapes 1180 or 390, with boxes that scroll sideways on
purpose excluded), a11y (one h1 and it comes first, every button named, every
control labelled, every icon marked, no decorative drawing swallowing a
control, a picture when the link is shared), states (every block admits a
failure instead of claiming the league is empty, and a retry asks again
without reloading), offline (the worker takes over, the page opens with the
network cut, and a published change is NOT served stale), tactics (the zone
check passes for all seven, no flank position held twice, eleven men on every
pitch drawn).

check_data.py covers the other half: the fourteen settings against the rules,
every playing style, every badge against the derivation, ten matches and a
hundred and ten readings a window, the sentence in each window about how many
matches its shape rests on, every field and eleven rows in every plan, and
verify_plan run as a separate re-derivation rather than reimplemented.

Both write nothing. Together: 37 checks and 12, all passing at the time of
writing.

## The stylesheet, and a measurement not to trust

122 kilobytes of CSS looked worth auditing, so I had the browser walk every
page and report which selectors never matched anything. It said 391 of 657
were unused, and that number is worthless here: this workspace cannot reach
the sheet, so every style for a table row, a scorer, a tournament card looks
unused for want of data. A destructive change on the back of a measurement
that cannot be trusted is how live CSS gets deleted, so nothing was removed on
those grounds.

What can be trusted is static: a class no markup and no code can ever produce
cannot ever apply. The trap is that plenty are produced by joining strings,
'p'+place, `bd-m${i}`, "cat-"+code, and a search for the whole name misses
every one of them. Taking that into account, 424 class names come down to 11
that nothing can create, and 16 rules in which every selector is made only of
those: the squad card's old rating and attribute bars, a mini scorers list, a
Player of the Season badge, the editable order list the draws page used to
have, and tc-upd, which I orphaned myself this week by removing the duplicated
date from the tactics page.

Sixteen rules, 1676 bytes, four tenths of one per cent. The point is not the
size. Rendered before and after at full page height, the home page differs by
zero pixels out of seven million, which is what a rule that can never apply
means.

check_data.py carries the test now, so the next orphan announces itself. It is
proved in both directions: it passes on the file as it stands and fails on a
planted dead rule. Its first version passed the planted rule too, because a
one-letter stem followed by a quote matches somewhere in half a megabyte of
anything; a joined class now has to be a stem plus at most two characters, or
a stem ending in a hyphen.

## Code nothing can reach

The same question asked of the JavaScript: of 170 functions, two are mentioned
exactly once in the whole file, which is their own declaration.

nearestFreeHue, nine lines of the kit-colour machinery, and plCls, one line
that returned pm-1, pm-2 or pm-3. plCls was the only thing in the site that
could ever produce those three classes, so removing it killed three stylesheet
rules at the same time, .dr .pm-1 and its pair. pm-x survives: it is written
out in the head-to-head duels.

Those three rules were taken out by hand rather than by the check, and the
reason is worth keeping. The check only condemns a rule when EVERY class in
EVERY part of its selector is unreachable. .dr .pm-1 has a live class in it,
so it is spared. Condemning a rule as soon as ANY of its classes is
unreachable would be logically correct and would have caught these, but it
turns one wrong answer about reachability into a deleted live rule, and the
first version of that reachability test was wrong. Conservative at the gate,
by hand where the proof is in front of me.

Rendered before and after: zero differing pixels out of seven million, again.
check_data.py now also fails on any function nothing can call.

## The hole check had a hole in it

Team of the Season sat under its heading with nothing beneath it, on the home
page, in plain sight, and the check written the day before to find exactly
that had passed. Two reasons, and both were in the check.

The list of containers was written by hand, and tots-pitch was not on it. It
is read out of the page now: every id the code fills, by innerHTML, by
textContent, through put or fail, as a render target or through a local, kept
only if the markup really has an element with that id. Sixty-one of them
instead of seventeen.

Worse, the home page was never actually being looked at. The check visits the
five pages in turn and asked for home by clearing the hash, but the hash was
already empty, no hashchange fires, the router never runs and home stays
hidden behind whichever page came last. Everything on it was skipped as
off-screen, which is to say every home check after the first was passing
because it was looking at nothing. It asks the router directly now.

With both fixed it found tots-pitch and upcoming, and neither is written by
the thing I had just added: both are drawn only when the tournaments arrive,
so when they do not, nothing had ever put a word in either. The failure
report now draws them itself.

The lesson is the one from the badge count and the verifier pattern earlier:
a check that cannot fail is worse than no check, because it is also a claim
that something was tested.

## Making the checks prove their own premises

A check that runs against a page which never opened passes while looking at
nothing. That is how Team of the Season stayed broken under a green tick, so
every page visit now has to prove itself: each page names an element that must
be on screen once it is open, and the visit fails if that element never
appeared. Demonstrated by crippling showDraws, which turns one quiet pass into
"the draws page actually opens: #draw-page never appeared".

The draws page then turned out to have four panels of which only the first had
ever been looked at. All four are opened now and each is asked whether it says
anything at all. The first measurement of that was itself too weak: it counted
the words on the whole page rather than in the panel, so an empty panel would
have passed on its neighbours' text. It measures the panel.

What the sweep found: pressing Draw Tournament with nothing loaded answered
"No unplayed ad hoc tournaments to draw", two lines under a panel that had
just said the tournaments could not be loaded. Two messages contradicting each
other on one screen. It says which it is now, and a check fails on any draw
button that claims the league is empty when nothing loaded.

Nothing throws when the buttons are pressed with no data, which is worth
knowing and is now asserted rather than assumed.

40 site checks, 14 data checks.

## Two lightboxes, one of which could never open

Walking the site with a keyboard turned up something else entirely. The page
declared openLightbox and closeLightbox TWICE, in the same scope, the later
pair silently replacing the earlier. The dead pair worked on a div with
id="lightbox" that sat in the markup doing nothing, because nothing could ever
open it; the live pair works on id="img-lightbox". A click listener was
attached to the dead element and a second identical Escape handler sat beside
the first.

Gone: the element, the two shadowed functions, the listener, the duplicate
Escape handler and the three stylesheet rules that dressed an element which no
longer exists. 802 bytes, and the page renders identically, zero differing
pixels out of seven million.

The check that would have caught it taught its own lesson. Counting braces to
decide whether two declarations share a scope accused three innocent pairs,
shuffle, render and draw, which live in scopes of their own; the browser
settled it in one question, by reporting which implementation is actually on
window. So the check uses a real parser now, acorn, walking each script block
and comparing declarations only within the scope that can see both. Proved by
planting a duplicate: it names it.

What the keyboard walk found otherwise: all 33 player badges on the tactics
pitches are reachable and focusable, every element with a button role can be
tabbed to, :focus-visible is styled, and Escape closes the lightbox. The one
thing missing is a skip link, which is still missing.

41 site checks, 14 data checks.

## A way past the navigation

The one thing the keyboard walk found missing. Five thousand pixels of page
sit behind a header full of links, and reaching the table meant tabbing
through every one of them, on every page, every time. There is a skip link
now: out of sight at minus sixty pixels, sliding to the top on focus in the
site's own cyan with a white outline, the very first thing a Tab reaches.

Checking it taught a small lesson of its own. The first version focused the
link and read its position in the same breath, and failed: the link slides in
over 160 milliseconds and was still off screen when measured. A check that
fails for a reason that has nothing to do with the thing it is checking is as
bad as one that cannot fail at all. It waits for the slide now.

While there: no link on the site opens a new tab without noopener, which is
an old hole and is now asserted rather than hoped for.

43 site checks, 14 data checks.

## One shape on the screen, and badges that do not cover each other

Nikola, on the phone: flicking between the three formations showed a sliver
of the next pitch, or the edge of its zone strip. I had set that deliberately,
88 per cent of the width, so it would be obvious there was another one. He
wants the shape he is looking at and nothing else, which is the right call for
something you read while holding a pad. Each pitch takes the full width now,
the gap between them is gone, the snap is to the start and stops on every one,
and the scrollbar is hidden. Measured at all three stops: 342 pixels of the
current pitch visible, 0 and 0 of the other two.

That cleaner frame showed up something underneath. The position badge was one
fixed width whatever it said, so CF took exactly as much room as DMF, and two
men standing at the game's own minimum of thirteen columns have only about
nine units of pitch between their centres while the badge wanted thirteen.
They overlapped, and Serbia in possession read DMFDMF and LBCB.

The badge is the position, so it does not move: it is cut to the length of its
own label, and where a pair still will not fit, both shrink by exactly as much
as it takes, with a floor where the text is still readable. Only the crowded
pair shrinks, which also makes the crowding visible, and it is the same at
every screen size because an SVG scales the problem with everything else.

A check now fails on any badge covering another, proved by turning the
shrinking off: flick-433 has a pair that overlaps without it.

## A name against its badge, and the eleven arriving

Two things on the tactics page, one a fix and one new.

**The name.** A name used to be dropped a line at a time until it was clear of
the other names, and a hairline was run down from the badge to say whose it
was. A name that far from its badge needs a line to explain itself, which is
the admission that it is in the wrong place; and the test looked only at other
names, so a dropped name could still land across somebody else's badge. The
room under the badge is now only the first place tried. Taken, the name goes
beside the badge, right or left, level with it, which is as close as it can
sit. Only when both sides are taken does it go above, or drop. It is tested
against every badge on the pitch as well as the names already placed, and
nothing is joined by a line any more, because nothing ends up far enough away
to need one.

**The arrival.** A shape that is not the kick-off is a set of moves away from
it, and the page drew the destination with a dashed line back to where each
man started. The move is the thing being described, so the second and third
pitches now make it: each is laid out with its eleven still standing in the
kick-off shape, and when it comes onto the screen the men walk down their own
dashed lines into position, reletter themselves on arrival, and stop. The
relettering waits for the arrival because a man is not yet a midfielder while
he is still walking out of defence.

On a phone the three pitches are one row you flick through, and a pitch does
it every time it is flicked back to: it is re-armed the moment it is wholly
off the side of the row. A pitch is measured against the row and not against
the window, because the row is narrower than the screen and cuts off what
hangs over its edge; taking the window for the answer said the next pitch was
partly in view when nothing of it could be seen, and it never re-armed. On a
wide screen all three are in view at once and there is nothing to flick, so
they walk in when the plan is chosen.

Tapping a man, on any screen and anywhere on the page, sends that one back to
his kick-off spot and walks him in again on both of the other pitches, with
the gold ring travelling with him. Ten men standing still while one walks is
the clearest way to say what he does, and it can be asked for as many times
as it takes. Anyone whose device asks for less motion gets the shapes as they
are. There is no button for any of this: the pitch does it when it is looked
at, which is the only moment it is worth doing.

Checked: no name lands on a badge or another name across all seven plans, no
name is joined to its badge by a line, the kick-off pitch stands still while
the other two walk their men in, everybody has arrived a second later, they
are relettered on arrival, tapping a man walks that one and nobody else and
everything settles again, and on a phone a pitch you have not reached waits,
walks in when flicked to, arms again when flicked away, and walks in every
time you flick back. Four failure modes were proved by planting them.

57 site checks, 14 data checks.

## Two things off the tactics page

**The career table.** It had two columns with the whole width of the page
between them: a year on the left, a finishing place on the right, and five
hundred pixels of nothing in the middle that the eye had to cross on every
row. The gap now carries the field he finished in: one slot for every man who
played that season, his own lit up, gold for a win and bronze for a third.
A third of eight and a third of four stop looking like the same result, and
reading down the column gives the career its shape without a word of
explanation. The table is capped at 760 pixels so the three sit together.
The ladder is hidden from screen readers, which get "3rd of 8" in the Finish
cell instead.

Checked: every season draws its field, exactly one rung is lit, it is the
place the row claims, and the field is never smaller than the place. Proved
by planting an off-by-one.

**One failure, said once.** A season comes off a single sheet, so when that
sheet cannot be reached every section fails at the same moment for the same
reason. The page said so six times over, with six Try again buttons that all
did the one thing, which made a single outage look like six and left the
reader hunting for which button was his. It now says it once, at the top,
with one button, and puts the sections it cannot fill away: the page went
from 2291 pixels of repeated apology to 1300. The retry brings them back with
their loading cells, and a season that loads hides the banner.

Checked: the failure is admitted once at the top, there is one Try again and
not six, and no section is left open with nothing in it. Both proved by
planting them.

63 site checks, 14 data checks.

## Where the ideal eleven stands

A line on the Team of the Season pitch was a flex row spread evenly over a
width that grew with the number of men in it. Nobody stood where his position
says he belongs: three central midfielders were spread until the outer two
were on the touchlines, a full back in a back three stood no wider than a
centre back, and a front two sat in the middle of the pitch with the wings
empty.

Every line is the same width either side of the halfway line, whoever happens
to be in it. The width depends on how many men are in the line: two at a
third and two thirds, three inside the width of the centre circle, four and
five across the whole pitch the way a back four and a five-man midfield
stand. A line reaches both touchlines when both of its ends are held by men
who play out there; otherwise it takes the width its size is given, with the
outermost man on each side standing at the end of it.

That rule is the third attempt, and the two before it both hung a line off to
one side. The first counted the width off the men in the line who play
centrally, so a back four with a left back and no right back was given the
narrow width of three and the right of the pitch stood empty. The second kept
the width honest but stretched one end of the line out to its touchline when
a man there played on that side, which moved the middle of the line off the
middle of the pitch wherever only one flank was held: a left winger and a
centre forward came out at 11 and 68. The width is symmetric now and the
checks read it straight out of the function, so neither can come back
unnoticed.

The cost, stated plainly: a lone flank man is the outermost man of his line
rather than pinned to the paint. A left winger with nobody on the right
stands at 32 in a front two and 22 in a midfield three. A line that is the
same on both sides is worth more than one man standing on the touchline.
Nobody is called a right back by standing on the right either: the badge
carries his rating and the tooltip his position.

Up the pitch, the attack goes as high as it goes, the keeper as deep, and
whatever lines a formation has are laid out between them at equal distances.
The depths used to be four fixed numbers which left the attack short of the
box and made the gap from midfield to defence almost twice the one from the
attack to midfield: 21, 38 and 15 for a four-line shape, which reads as a
team standing in the wrong half of its own shape. A four-line shape now has
three gaps of 28.7 and a five-line shape four of 21.5, so an extra line makes
every gap smaller rather than squeezing one of them.

The ends are set by the room a badge and its name need. Every name hangs
under its own badge, the keeper's with the rest. His used to hang off the
bottom of the pitch and be cut in half by it, so for a while it sat above his
shirt instead: that solved the clipping and left one man of eleven labelled
the other way round, which reads as a mistake rather than as a decision. He
comes up by exactly the room his name needs and no more, three per cent of
the pitch, and still stands inside his six-yard box. A name long enough to
wrap onto a second line was the one thing that could still push past the goal
line, so on the deepest line a name stays on one line; he is in the middle,
with half a pitch either side of him.

The harness that feeds shapes to these checks was reading the two ends of the
pitch off its own copy of the formula, and drifted the moment the real one
changed. It gets them out of xiRows now, through a shape with two lines in
it, so it cannot say one thing while the page does another.

Checked on a wide screen and a phone, over six shapes fed in by hand, since
the real eleven comes off a sheet this harness cannot reach and a hand-fed
shape covers lines a season may not produce for months: no two names overlap,
nobody is drawn off the pitch, every line is the same width either side of
the middle, a flank man stands at the end of his line, a line held on both
flanks reaches both touchlines, the lines are evenly spaced up the pitch with
the attack at the top and the keeper at the bottom, every name hangs under
its own badge and a name long enough to wrap still stays on the pitch, a centre
man never stands on the touchline, a centre man in a line with wingers stays
inside them, and the keeper stands in his goal. Proved by planting the old
even spread, which fails three of them.

## Two smaller things

Team of the Season is worked out from the tournaments rather than fetched, so
nothing wrote to it until they arrived: its heading stood over an empty space
for as long as the fetch took, and for four seconds of it when the fetch
failed, while every section around it said Loading. It says Loading too now.

And three of the messages the standings table shows spanned nine columns in
an eight-column table, which added a phantom ninth and widened the table
under every one of them.

86 site checks, 14 data checks.

## The whole game, in a file of its own

pes-players.txt holds every player in PES 2021: 15,907 of them under 14,000
names, each with the position the game gives him, the positions it also marks
him for and how it rates him in each of those, and his club where his name is
not his alone. 343 KB on disk, 150 over the wire, fetched once and cached. tools/mkplayers.py builds it from the
database export, which stays out of the repo.

It lives beside the page rather than inside it. It is a refinement and not
the thing the page is for: the eleven is complete without it and every man
simply stands in the middle of his own line, so nothing waits for it and
nothing breaks if it never arrives. The page went from 480 KB to 408 on the
first load of every visit, whether or not the reader ever opens the Team of
the Season. It is asked for once at the start, so it is in flight while the
sheets are, and whatever is on the screen when it lands is drawn again. The
service worker precaches it.

**Finding a man.** The name as the game writes it is tried first and usually
lands. Behind it are the older forms, for a sheet that writes a name its own
way: an initial and a surname, the same reversed when the last token really
is an initial, and the name with its first token dropped, which finds a man
the game keeps under one name only. Only the first token is ever dropped, and
the reversed form is only built from a real initial, because both of the
other shapes build a forename into a key and a forename is a name in this
file: it read Igor Thiago as a left back called IGOR and Michael Kayode as a
midfielder called MICHAEL, neither of whom he is.

**Telling two men apart.** Six hundred and ninety-three names belong to more
than one player: two J HENDERSONs, two L MARTINEZes, four D SANCHEZes. The
club a man was picked with is the only other thing the page knows about him,
so it is what parts them, as written first and then loosely, since the game's
own club names are not always the real ones. When the club settles it, it
settles it: Lautaro is the L MARTINEZ at Inter and a centre forward, Lisandro
the one at Ajax and a defensive midfielder. When it does not, the answer is
refused rather than guessed and he stays the plain middle of his own line,
which is what not knowing looks like. Every one of the 15,828 players whose
name and club are his alone is read back out of the file as a check.

**Two men after one flank.** The better season wins it. The one who loses it
crosses to the other flank if the game marks him for it and nobody is
standing there, and otherwise takes a middle position of his own if the game
gives him one. Two left backs draw as a back four rather than as two men
leaning on the same touchline.

**Men who are after nothing of each other's.** Four centre backs are not
competing for a side, so the order they stand in across the middle is not a
matter of who had the better season. The game marks most of them for
something off-centre, and that is which way a man leans: a centre back it
also marks at left back stands on the left of them, one it marks at right
back on the right. The lean is every sided mark he has, each pulling by how
well the game rates him there, so a man marked on both sides leans the way it
rates him better. When nobody leans, the old order stands and the best man of
them takes the middle.

Laporte and Alaba in a back four with Van Dijk and David Luiz: Laporte at 11
per cent, Alaba at 89, the other two inside them, and the same whichever way
round the four are listed. Putting the old order back fails all four of those
checks.

**On hover.** A man is called what the game calls him, whatever the drawing
did with him: a left back who crossed over reads "LB, drawn at RB". The page
source is read as a check, because a tooltip built by hand in a test proves
nothing about the one the page builds.

**An answer from another line** is taken when it has a side to it, or when
the club had to agree before the man was accepted.

A sided one is the whole reason to look outside a man's line: it is what puts
Cucurella, a left midfielder picked among the defenders, out on the left. One
with no side moves nobody, so the only thing it can do is write a position on
a badge, and that is the one thing it is most likely to get wrong. The file
holds an M SANGARE and he is a centre forward; ours is somebody else of that
name whom the game has never heard of, and his name being unique in the file
is exactly why there is no club to part them. Nothing can tell those two
apart, but refusing an answer that was going to change nothing anyway costs
nothing.

The club agreeing is a good deal more than a name that happened to be the
only one of its kind. Lisandro Martinez is one of two L MARTINEZes and it was
his club that picked him out, so the game calling him a defensive midfielder
is about him and not about somebody who shares his name. His badge says DMF
among the defenders, and it should.

The rule that threw away an answer two lines off is gone, and so is the one
that distrusted a sided answer from the line next door. Both were standing in
for something the data now says itself.

**A second striker** stands behind the man he plays off, the way an attacking
midfielder has always stood ahead of the men he plays off. The attack had no
such split, so a 4-4-1-1 drew as a flat 4-4-2. Two plain forwards still stand
level, and so do wingers either side of a centre forward.

Not one player carries a position of his own, and two checks hold that.

## Three dead ends on the home and draw pages

**A gold button that did nothing.** The draw page keeps Draw order, Draw
pairs and Draw tournament live whatever state its pool is in, so with the
sheet down a reader pressed a big gold button and nothing he could see
happened. Worse, pressing it answered "Select at least two competitors",
which blames him for an outage and asks for something he cannot do: there
were no competitors to select. The three draws that need the sheet are
turned off while their pool is empty, with the reason on the button, and the
panel above already says what went wrong. Pressing one anyway now blames the
sheet. The group draw needs no sheet and stays live.

**The first thing anybody sees.** Leader, Top Scorer and Top Assists sit at
the top of the home page beside a pulsing LIVE dot, and they sat at a dash
whatever happened. A dash reads as nobody has scored yet, not as the sheet
never answered. They say "not loaded" when that is what happened.

**A question mark the page could answer itself.** The History card for the
season being played carried a question mark against Leader, written into the
data because nobody knew the answer when it was written. The table two
sections above knows it. The card asks the table now, and a completed year
keeps its champion.

All three are checked, and all three were proved by planting them back:
the button comes back live and says "Select at least two competitors", the
three cells come back as dashes, and the card stays at a question mark.

101 site checks, 14 data checks.

## A wheel that turns says something is coming

The spinner was what every one of these cells had by default, and the two
kinds that are not a wait had to take it off again: a message carrying a
Try again button stopped it and drew a crossed circle instead. Nothing
stopped it for the third kind, the settled and perfectly ordinary answer.
So "Nothing is scheduled yet. The next tournaments appear here" sat under a
wheel turning for as long as the page was open, promising something that was
never going to arrive, and so did "No performances yet this season", "The
table fills up once the first tournament is played", "No unplayed ad hoc
tournaments in the pool" and "No career data".

A cell has to ask for the wheel now, by saying it is waiting. A cell with a
way out of it still gets the crossed circle, and a cell that is simply
telling you something gets no mark at all. The default is the safe one, so a
message added later cannot spin by accident.

Checked from both ends. Every page is swept in the state it is in and
nothing may spin unless its words begin with Loading. The other direction
cannot be swept for, because once a page has settled nothing says it is
loading any more, so it is read out of the page source: all twelve cells
whose words begin with Loading carry the class that turns the wheel on, and
no other cell carries it. Both were proved by planting them.

127 site checks, 14 data checks.

## Ten things in the menu, ten pages

Eight of the ten used to be anchors down one long home page while the last
two were pages of their own, which is an odd thing to ask anybody to hold in
his head: the same menu, two different kinds of click. They are all pages
now, and the first page is an overview of them.

The overview is the hero with its live leader, top scorer and top assists,
and then a card for each of the ten, carrying whatever of that page is
already known: who leads and on how many points, how many competitors, what
is next up or how many tournaments have been played, how many seasons are on
record, who took the last one, the formation of the eleven, how many moments
are in the gallery, how many game plans there are. A figure it has no answer
for is left empty rather than filled with a dash or a wheel, and the empty
line collapses to nothing: the card is a way into the page either way.

Showing a page hides the rest, in one place. That used to be done by hand in
each of the four show functions, each naming the other three, which works
until there are ten of them: every new page would have had to be added to
every older one, and whichever list somebody forgot would leave two pages on
screen at once. Every page carries the class, showPage hides all of them and
shows one, and the menu marks the one you are on.

Checked: every item in the menu names a page, the first page has a card for
each of them, each one opens its own page and hides the rest, the menu marks
the page you are on, and an address with no page on it opens the overview
with what it already knows on it. Making showPage stop hiding the others
fails it with all thirteen pages on screen at once. The eight new pages also
joined the sweep that every page goes through: no layout escapes at either
width, no uncaught errors, no silent holes, no wheel turning under a settled
answer.

149 site checks, 14 data checks.

## The menu, the headers and the board (25 Dec)

Three things went at once, and they were one thing really: the home page had
been split into ten pages a day earlier, and the furniture had not caught up
with it.

**The numbering is gone.** The eyebrows read `01 / RANKING`, `02 / RESULTS`
and so on, which was right while the sections were one numbered run down a
single page. Split across ten pages, each page opened at `04` or `07` with
nothing before it, and the two pages that had always been pages had no number
at all. Fourteen of them now carry the label alone. A check fails if a digit
comes back at the front of an eyebrow.

**Every page wears the same hat.** The draw and tactics pages, and the season
and player pages, still had the older one: a dotted eyebrow and a back link
to "Home" where the eight new pages had a plain label and a link to the
overview. All of them carry the same two lines now, and a check fails if a
page goes back by a different name or keeps the dotted eyebrow. The hero
keeps its own, which is why that check looks past `.hero`.

**The menu carries the pages under a page.** Squad opens into the four
competitors, History into the ten seasons on record, each with the man who
won it. Both lists come out of data that is in the file before anything
loads, so they are complete at the first paint and an empty one is a fault,
not a wait. On the phone they sit open under their parent in the stacked
menu. The bar's own items are `a[data-page]`; the links under them have no
such mark, which is what keeps `showPage` from lighting up a submenu link and
the checks from counting twenty-four items in a ten-item bar.

**The overview draws the league instead of listing it.** It was ten cards,
each a title and a sentence: a table of contents with the typography of a
dashboard. In its place, a board of five blocks. The table as it stands, four
deep, with the bars drawn against the leader so the gaps are the thing you
see. The eleven of the season, the same pitch its own page draws, shrunk. All
ten seasons as tiles, each with its champion in his kit colour, the one in
play outlined in gold. The squad as chips in their colours, in all-time
order. And the six pages that are none of those as plain tiles. Four of the
five blocks need nothing from the sheet, so the board is full before the
sheet answers and says plainly what it is waiting for where it is waiting:
"The table fills in once the season loads", "Picked once the first tournament
is played". Checks count the tiles, the chips and the champions, and fail if
any of the ten pages stops being reachable from it.

The fifteen CSS rules the old cards used went out with them.

### Two corrections the same evening

The tournaments tile said "next up: <name>", taken from the first of the
unplayed ones. There is no next one to name. The unplayed tournaments are a
pool the draw picks from, which is what the draws page uses them for, so
their order says nothing about which will be played and the site has no way
of knowing. The tile counts what has been played and stops there. A check
plants an invented tournament at the front of the pool, fills the board, and
fails if its name reaches the tile.

And the pages under a page sat in a grid across the width of the phone menu,
two or three to a row, under items that were one to a row. Everything in the
menu is one item under another now, on both widths, and a check fails if any
two of them share a row.

### The menu outgrew the screen

With fourteen pages under two of its items, the stacked menu is taller than a
phone, and it had no scroll of its own: it ran off the bottom, and dragging
it moved the page behind instead. The panel is capped at the screen below the
bar (`100dvh` where it is understood, `100vh` where it is not) and scrolls
itself, with `overscroll-behavior:contain` so the page underneath stays put
when it reaches either end. Three checks: the open panel ends on the screen,
it carries a scroll whenever it is taller than it is allowed to be, and the
last thing in it can be scrolled to.

The same look found an older fault. The bar becomes a stack at 820px, but the
pages under a page left the flow at 860, so anywhere between those two widths
the lists hung inside a bar that was still a row and pushed the page out to
917px. Both are 820 now, and a check at 840 and at 800 fails if the two ever
disagree again.

### A pass over the overview, and the column the page is read against

**One scale.** The board had been built with whatever number looked right:
gaps of 14, 12, 9, 8 and 3, pads of 20, 13/14, 10 and 8/13/9. Everything on
it is now 4, 8, 12, 16 or 20, so the blocks line up with each other and the
things inside them line up across the blocks. The five block headings sit on
two shared baselines, which is the quickest way to see it is right.

**One system.** Every block is a bordered box with a heading, a hairline
under it, and lighter cards inside. The tile group was the exception, with no
border and no heading, which left the two columns of the bottom row starting
their content twenty pixels apart. It is a block like the others now, and the
tiles inside it are cards like the year tiles are.

**Each block says where it leads, in the same place.** Two of them were
wrapped in a link, which nothing on the page showed; now all four carry the
same line at the bottom left, pinned there with `margin-top:auto` so they sit
on one line across a row.

**The squad block says something.** It was four chips, each with the man's
place in the all-time order, which is the one thing the heading already said.
Each man now brings what he has: titles as stars, or his best finish if he
has none, and the seasons he has played. All of it comes out of `HONOURS` and
`VECNA`, which are in the file, so the block is full before the sheet
answers.

**The logos sit on the text column.** All three are drawn with empty space
inside the artwork, a tenth of the width on each side of the wordmark and
about a fifth around the footer badge. Nobody had taken it off, so the big
hero logo sat 53px right of the paragraph under it, the bar's wordmark 10px
right of everything below it, and the footer badge 8px. Each is pulled back
by its own share, the hero one in terms of its own `--lw` so it holds at any
width. A check measures all three against the column and fails at more than
1.5px out.

### The board with a season in it

Everything above was built against a board with nothing in it, which is how
it looks in here and never how it looks on the site. Filling it with a
synthetic season and a synthetic eleven showed what the empty version could
not: the pitch is the one thing on the board that is taller than it is wide,
and standing in a row beside a four-row table it left that table with 301px
of nothing under its bars.

The pitch runs down two rows now, with the table and the seasons stacked
beside it, and the table spreads its rows over whatever height that leaves.
The board came out 200px shorter and nothing on it is empty. The table also
shows six where it used to show four, since there is room for them.

Two checks run against that filled board: it draws the bars and the pitch,
and no block is left with more than 60px between its last contents and the
line at its foot. Putting the pitch back in a row of its own fails the
second one by 301px.

### What just happened

A table says where the season stands and never what happened in it. The last
tournament out is the one thing anybody opens the site for, so the Current
Season block now ends with it: the tournament, who won it and with which
club, and the date, on its own hairline under the bars. With nothing played
the line collapses to nothing (`:empty{display:none}`), so it is never a box
waiting on a season that has not started. A check feeds the board two
tournaments and fails unless the newer one, its winner and its date are all
named.

The five blocks also come in one after another now, 50ms apart. The
animation fills backwards, which holds a block invisible until its turn, and
the rule at the foot of the sheet takes animation off where motion is turned
down. That combination is exactly how a block can end up held back for ever,
so a check loads the page with reduced motion and fails if any of the five
is less than fully there.

### Form, podiums, and a focus ring

**The bars say where a man stands, the pips say how he got there.** Each row
of the table carries his finishing place in each of the last five
tournaments, oldest on the left, gold, silver and bronze for a podium and an
outline for anything under it. A man who missed a tournament has one pip
fewer, never a gap, which is the honest shape: the data cannot tell a man who
skipped one from one who was not entered. Two checks: the pips are in the
right order (reversing them fails), and every row opens the man it names.

**Each row is a link now.** They looked like rows of a table and did nothing.

**Every completed season's podium rides on its tile.** The tile itself has
room for the champion and no more, but `VECNA` holds all three, so hovering a
year gives "1. Mili · 2. Golranče · 3. Nino". A season still being played
carries none, and a check holds both ends of that.

**A focus ring for the whole site.** There was none: every link and button
was running on whatever the browser draws by default, which on this
background is close to invisible. One rule puts a cyan ring on anything
focused by keyboard, well clear of the element.

### The season page knew more than it said

Opening a past season with the sheet unreachable gave a page with the year
at the top, "CHAMPION -" under it, and nothing else. But who won every
season is in `HONOURS` and where everybody finished is in `VECNA`: the sheet
is asked only for the points behind them. `showSeason` was filling the
champion from the file and then `seasonFailed` was wiping it back to a dash,
which told the visitor the site does not know something it has known all
along.

The failure path keeps the champion and the player of the season now, and
under the notice it lists the final placings of that season, gold, silver
and bronze on the podium, each one opening that man's page. A season whose
final table is not on record, the one being played, offers none rather than
an empty box.

Four checks hold it: the current season keeps its champion and offers no
table, a completed one keeps its champion and lists six men in order with
the right links. Putting the wipe back fails two of them.

### The tactics page opened on nothing

Seven game plans behind it, and the page opened on a dropdown and one
sentence telling you to pick one of seven things it would not name. That is
a menu with the menu left off, and on a phone it is a blank screen.

The same list the dropdown holds is now laid out under it, one card a plan:
the shape, whether it is fluid, the coach and the year of his newest match,
what the plan rests on (ten matches, nine wins and a draw), and who built
it. Clicking a card opens that plan exactly as the dropdown does and the
cards go away; going back to no plan brings them out again. The order is the
dropdown's own, newest match first, so one list cannot drift from the other.

Four checks: a card a plan, each named and carrying a shape, in the list's
order, a click opening the plan and putting the cards away, and no plan
bringing them back.

### Nothing is held back any more

The sections were once one long home page, so each one showed five of a
thing and offered a See all. They are pages now, one subject to a page, and
there is nothing to save room for. Every collapse is gone: performances,
tournaments, the all-time table, the gallery, and both head-to-head lists
show what they have. With them went `setupCollapse`, six buttons, six CSS
rules and the button's own styling, 2.7KB of a site talking itself out of
showing you things. The hall of fame was a strip you pushed sideways, eleven
seasons with three on screen; it is a grid that wraps. A tournament's name
was cut at 26 characters to keep a card narrow; it is not.

Two checks: nothing on the page is collapsed or carries a See all, and
nothing in the source can bring one back. The second matters because the
head to head writes its own lists when you pick two men, so the page in
front of the browser cannot prove the rest of the site.

### The front page

The hero sat 96px below the bar before it said anything; it sits 52 now.

And it says who holds the title. It had been saying who leads this season,
which is a thing it often cannot know, and never saying who won the last
one, which it always can: that is in `HONOURS`, with his photo in `IMG`.
Under the rule there is now a gold-ringed pill with the champion's face, his
name, the year and which of his titles it was, opening his page. A check
names him, his year and his link, and fails if the pill goes dark.

## The draw's picture, painted here (26 Dec)

Sharing the group draw as an image had never worked in Chrome on an iPhone.
Two separate faults, one on each side of the problem.

**Making it.** The picture was a photograph of the page, taken by a
screenshot library fetched from a CDN at the moment the Share was tapped.
The CDN is blocked on plenty of networks and by plenty of blockers, and a
capture of a live page brings along whatever that page happens to be doing.
Nothing is fetched now: the picture is painted straight onto a canvas from
the draw itself, 1536 by 2100, eight cards with the pot, the badge in the
club's own colours, the name, the flag and the country, the seed and the
site's address. It is the same data the page drew from, so there is nothing
to photograph and nothing to go wrong.

**Saving it.** Where a browser can share files the share sheet opens, as
before. Where it cannot, the code fell back to a link with a `download`
attribute, which every browser on iOS ignores, Chrome included: the tap did
nothing at all and looked broken. On iOS the picture is opened full-screen
instead, with the button saying to press and hold to save it.

Six checks. The source fetches no screenshot library. The painter draws
eight groups at the full size with more than a dozen colours on it, and
throws nothing. And with an iPhone Chrome user agent, one tap on Share
leaves the picture open full-screen with the button telling you what to do
with it, which fails the moment the download fallback comes back.

### Three smaller things

The reigning champion's pill sits in the middle of the screen on a phone.

The menu opened on fourteen pages under two of its items, which is a list
you have to scroll to read. The lists stay shut behind a chevron now and the
ten pages fit on one screen, with three checks: ten items and no sub-pages
when it opens, all ten without scrolling, and a chevron that brings out the
four under the squad.

The tactics page had two ways to pick a plan, a dropdown and the cards,
which is one too many: two controls for one choice, each able to disagree
with the other about what is open. The dropdown is gone, the open plan's
card is marked, and a way back sits where the dropdown was. The detail
switch belongs to a plan, so it waits for one. A check fails if a second
picker ever comes back.

And on the hall of fame, one season with a Player of the Season made its
whole row taller than the rows under it. Every box is the same size.

### The list that went off the side of the screen

Tapping the chevron opened the list 171px off the left of the phone. The
rule that pulls a list back under its item on a desktop,
`.nav-item:focus-within .submenu{transform:translateX(-50%)}`, is not inside
a media query, and tapping a button puts focus inside the item: the moment
the list opened it slid half its own width to the left. The mobile block
sets the transform back to none.

Toggling the class by hand, which is what the check did, never put focus
anywhere and so never saw it. The check taps the chevron now, the way a
thumb does, and measures each link against the middle of the screen. Taking
the fix out puts all four at -171.

The plan cards on the tactics page are all one size, like the seasons on the
hall of fame.

### The order of things

The menu had grown by addition: each new page went where it happened to be
written. It read Season, Tournaments, Squad, Best XI, All-Time, H2H,
History, Gallery, Draw, Tactics, which put the eleven of the season away
from the season it comes out of, the two men being compared away from the
squad they are picked from, and the champions of every year split from the
table of every year by both of those.

It reads in four runs now, and nothing else changed:

- **this season** — Current Season, Tournaments, Best XI. The eleven is
  picked from the tournaments, which belong to the season.
- **the people** — Squad, H2H. The head to head compares two of the squad.
- **what is behind them** — History, All-Time, Gallery. Who won each year,
  then where everybody finished in all of them, then the pictures.
- **the tools** — Draw, Tactics. Neither is about the league's record; both
  are things you open to do something.

The overview's tiles are the same ten pages minus the four its blocks
already carry, so they follow the same order. Two checks: the menu is in
that order, and the tiles are in the menu's order rather than one of their
own.

Each page carries one subject, so there were no sections left to reorder
inside them. The season page runs final table, then performances, then the
eleven, which is the order they are derived in; the player page runs who he
is, his numbers, his career, his trophies.

## A sheet that is not there (26 Dec)

Everything the site shows comes from a published Google Sheet, and nothing
in this workspace can reach docs.google.com. For months that meant the only
state anybody could look at here was the one where the sheet is down: a page
of "could not load" notices. Half the stylesheet and most of the rendering
had never once been seen, so every judgement about how the site looks was
made about its failure state.

`tools/fake-sheet.mjs` answers those requests with a season made up here:
eight tournaments across 2027, four men finishing in an order that moves
about, three performances a team. It also serves the CSV parser and the
fonts, which come from the same network this workspace does not have. The
CSV layouts are reverse-engineered from the parsers in index.html, which is
the only specification of them there is, so if a parser changes this has to
change with it.

It is not the real league and is not meant to be. It is a season shaped like
a real one, so every renderer runs and the parts of the site that exist only
when the feed answers can be looked at and checked.

The first look found four faults, each of which had been shipping for
months, invisible from here.

Also: the head carried `twitter:card` twice, `summary_large_image` and then
`summary`. The last one wins, so every link shared anywhere that reads
Twitter cards was showing the small card with the big image wasted.

### What the first look found

Four things, all of them shipping for months, none of them visible from a
workspace that cannot reach the sheet.

**The leader of an unfinished season was printed like its champion.** The
live table writes the man at the top of this year's table into that year's
`champ`, which the hall of fame knows about and prints under "Leader". The
board's year tile did not, so the tile for the season being played said
"2027 Mili" in exactly the shape that says a man won it. It says *leading*
now, in gold, beside his name.

**A man's titles were counted from the all-time table alone.** That table
stops at its last season; the roll of honour runs to this one. So the man
who won the most recent completed season was shown on his own card with no
titles and a best finish of second, next to a board that said he had one.
`squadStats` counts titles from the roll of honour as well, and a man with
a title has a best finish of first by definition.

**A tab that answers 404 left a heading with nothing under it.** The ad hoc
loader returned quietly on a bad response and only spoke up on a thrown
error, so the section was a title, a rule and silence. It throws now, and
says what it could not load with a Try again, like everything else here.

**The gallery asked GitHub what was in the gallery.** At page load, over the
unauthenticated API, which allows sixty calls an hour from an address and
answers nothing at all anywhere that is not github.io. A visitor over that
line, or offline, or looking at a copy, was told the gallery "fills in once
the site is live" with seventy-seven pictures sitting in the repository
beside the sentence. The listing is written to `pics.txt` by
`tools/mkpics.py`, served from the repository, cached by the worker, and the
API is still asked second in case a picture was added without the file being
rebuilt. `check_data.py` fails if the file and the folder disagree.

### The eleven, written out

The Best XI page was a heading, a formation and a pitch. Everything about a
man, why he was picked, what he scored, how often he played, was in the
tooltip on his badge, which a phone cannot show at all. The same numbers are
written under the pitch now, a row a man in picking order: name, position
and club, where his teams finished, apps, points and rating, with the
captain marked. Eleven checks run against the made-up season, and each one
was watched failing with its fix taken back out.

### Hidden, and on the screen at the same time

With every tab of the sheet answered, the season page of a completed season
opened fully for the first time here: the final table with its form pips,
the breakdown, every performance, the tournaments, the eleven and the
scoring. Under the champion sat an empty bordered bar the width of the page.

It was the failure box. `seasonOK` sets `hidden` on it and empties it, and
`.sp-fail{display:flex}` beats the hidden attribute, because a display rule
always does. So every season that loaded carried an empty box saying
nothing, and the check that counts `.sp-fail:not([hidden])` was happy
because the attribute really was set.

`[hidden]{display:none!important}` at the top of the sheet, and a check that
walks all thirteen pages and fails if anything carries `hidden` while its
computed display says otherwise. That is the general form of the bug, so
that is the form the check takes.

The made-up season now covers every tab the site asks for: the scoring
rules, this month's mini tournaments, and the four tabs behind each
completed season's page, which the site sorts out by reading them. It also
runs two more tournaments, an ad hoc and an annual, so all four category
colours are exercised. The ad hoc section is checked both ways: filled when
the tab answers, and saying so when a route is made to answer 404.

### The same count, told three ways

The number of titles a man has was worked out in three places from two
sources. The squad card and the player page used `squadStats`, which until
this morning counted first places in the all-time table. The board counted
champions in the roll of honour. The head to head had a third count of its
own, straight off the man's all-time row.

The all-time table stops at its last completed season; the roll of honour
runs to this one. So the man who won the most recent season was shown with
one title on the board, none on his card, and none again beside his face in
the head to head, on the same site, in the same minute. All three go
through `squadStats` now, which counts the roll of honour, and a check
reads the head to head's own words.

### Dead CSS: a negative result

The audit that looks for rules nothing can match gives candidates, not
verdicts. With every tab of the sheet answered it is down from 330 selectors
to 162, and nearly all of what is left is a state this workspace cannot
reach rather than a rule nobody needs: the empty gallery, a season whose
sheet failed, the breakdown's month columns, the spinner on the refresh
button. The case that can be decided, a rule whose class never appears
anywhere in the file, is already covered by "no rule that can never apply"
in check_data.py, and it passes. Removing anything further would be removing
things on a guess, so nothing was removed.

### Addresses that mean nothing

An address nobody can reach by clicking is still an address somebody can be
sent, and five of them were tried. Four fall back to the overview, which is
right. `#player-Nobody` opened the player page anyway: no photo, no name, no
numbers, a page about nobody. A season the site has no sheet for has fallen
back to the current one for a while; a man it has never heard of falls back
to the squad, where every man it has heard of is. A check walks all five
and fails if any of them lands on a page with nothing on it.

### On paper

There were no print styles, and a browser drops background colours when it
prints: every page came out as pale grey text on white, which is to say
blank. The one thing here anybody would actually print is a game plan, to
have beside the console while setting it.

The whole palette is one block of variables, so turning the site inside out
is a matter of turning that block inside out: ink becomes white, white
becomes ink, the lines go grey. The furniture that cannot be used on paper
goes with it, the bar, the footer, the retry buttons, the detail switch and
Clear ticks. The three pitches keep their green, because a formation
diagram without it is a page of circles, and the names on them keep their
white. Cards and rows are told not to break across a page.

Three checks, run with the browser put into print mode: the page is dark on
white rather than pale on white, the names on the pitch are light, and
nothing unusable is still printed. Taking the whole block out fails two of
them.

### Walking the gallery

Seventy-seven pictures, and the only way to the next one was to close the
one you were looking at and find the next in the grid behind it. The
lightbox now carries the set it was opened from: arrow keys, a button each
side, a swipe on a phone, a count so you know where you are, and it comes
round at either end. Opened with one picture and no set, which is how the
draw opens it, there are no arrows and no count: two checks, one for each
way of opening it.

### Seventy-six megabytes of gallery

The grid was serving the originals. Seventy-seven photographs straight off
a phone, 76 MB of them, one of them 7 MB on its own, for tiles a few
hundred pixels wide. The grid is lazy, so you only pay for what you scroll
past, but scrolling past all of it costs more than every other thing on
this site put together, and opening one loaded the same file again.

`tools/mkthumbs.py` writes a 600px WebP of each, twice the widest a tile
ever is: 2.1 MB for the whole grid, thirty-six times lighter. EXIF
orientation is baked in, because a browser rotates a JPEG by its tag and a
thumbnail written without that step comes out on its side. The original is
still what opens in the lightbox, which is the one place anybody wants it.
A picture added without the tool being run falls back to its own original
rather than a broken tile.

`check_data.py` fails if a picture has no thumbnail or a thumbnail has no
picture. The site check reads the markup the gallery writes, straight after
a repaint: with route interception on, this browser fails a handful of
requests whose names carry a space, which is a fault of the tool and not of
the page, and reading the markup before anything can fall back measures
what the code does rather than what the harness manages to fetch.

Two faults in the harness came out of this and are fixed: it answered 404
to any name with a space because it never decoded the path, and it served
WebP as application/octet-stream because the type was not in its table.

### What a first visit weighs

Measured on a phone-sized window with the made-up season answering: 2.7 MB,
and the two biggest lines in it were not what anybody would guess. The page
itself is 458 KB, fetched three times over, because the worker caches the
shell on install; on a real host that second fetch comes back 304, so it is
left alone. `pes-players.txt` is 343 KB, twice for the same reason, and it
is what the whole eleven's positions are read out of.

The third was one photograph. `players/pedja.jpg` was 1536px wide and
407 KB, against 680px and 60 KB for the other three, for a card the same
size as theirs. Resized to match: 66 KB, 340 KB saved on every first visit
and nothing to see for it. A check fails if anything in `players/` goes
over 160 KB or a thumbnail over 300 KB, because a picture creeping back up
is exactly the kind of thing nobody notices.

### The fallback that never stopped

The tile that falls back from a missing thumbnail to its own original
guarded itself with `if (this.src !== this.dataset.full)`. Reading `.src`
gives the absolute URL and the attribute holds a relative path, so the two
never match: with both the thumbnail and the picture missing, every tile
asked the server for the same file again and again for as long as the page
was open. Planted back, the count goes past three and a half thousand
requests and keeps climbing; a flag on the element stops it at one.

The check for it runs on a page of its own with the service worker turned
off, because a request the worker answers never reaches the route that is
counting, which is why the first three attempts at this check saw nothing
at all.

### Contrast, measured where it lands

The palette itself was never the problem: muted, silver, cyan and gold all
clear AA on both backgrounds, which is Nikola's doing. Measuring every word
as it is actually rendered, on every page with a season in it, found four
places where something else went wrong.

**The pip for a fourth place was invisible.** `.ov-form .fp` sets the ink
colour a gold pip needs, and `.fp-x` could not beat two classes with one:
the fourth-place mark came out ink on ink, 1.28 to 1. Three characters of
specificity.

**A competitor's name in a table was 3.89.** `--purple-2` at `#8686de` is
fine on the page background and short of AA on a card, which is exactly
where names are written. `#9a9ae8` clears both.

**The Ad hoc chip was 3.18.** `--steel` had the same trouble, worse.

**A club badge was written in the worse of the two colours.** The badge
takes the club's own pair, and when that is unreadable the page picks
between ink and white. It was picking by a luminance threshold at 3.2,
which is a guess, and getting Bournemouth and Manchester United wrong. It
measures both now and takes the better, with the bar at 4.5. Some club
reds cannot reach it either way, and then the better of the two is all
there is.

Both are checks now: every word on every page clears what it needs, and
all 355 clubs in the kit table are written in the better of ink and white.

### A heading of its own

Twelve of the thirteen pages began at h2. The only h1 in the file was the
logo on the first page, and since showing a page hides the rest, somebody
moving through a season page by heading found no top level on it at all.
Each page's own title is an h1 now: the year on a season page, the man on
a player page, the section name everywhere else. Nothing moved on the
screen, because the styles follow the class and not the tag.

Two checks over all thirteen: one heading at the top of each, and no page
skipping a level. The older check that counted h1s in the file had to learn
to count the ones on the screen, since there are thirteen in the file now
and only ever one in front of you.

The rest of the accessibility sweep over every page came back clean: every
image has alt text, every button a name, every control a label, every table
a header row.

### Seventy-seven pictures no keyboard could reach

Tabbing through every page found one hole, and it was a big one: the
gallery had no focusable thing in it at all. The tiles were divs and the
click was handled on the grid, so a keyboard or a screen reader could open
none of the seventy-seven. They are buttons now, each named "Picture 12 of
77", and Enter opens the one you are on; the arrow keys then walk the set
as they do for a mouse. A check counts the buttons, reads their names,
focuses one and opens it.

Everything else came back clean: no stop is invisible, nothing on a hidden
page can be tabbed to, and every stop draws the focus ring.

### The pick order asked a question it could answer itself

The pairs panel has always opened with all four men in it. The pick order
panel next to it opened with nobody selected, so the first thing it said to
anybody who pressed its button was "Select at least two competitors" —
telling him off for not choosing before he had chosen anything, in a league
of four where the answer is almost always all of them. It starts with
everybody in it now, like its neighbour. A check presses both buttons
straight off and fails if either answers with a complaint instead of a
draw.

The rest of the controls were gone over with a season in place and all
work: the five tournament filters, the player filter, the six sortable
columns on the performances table, the two head-to-head pickers and the
four draw panels.

## The afternoon: refinements (26 Dec)

### The head of a table follows the bar

Every list shows all of itself since this morning, which is what was asked
for and the right answer, but a hundred and twenty rows of numbers with the
column names scrolled off the top is a puzzle. Each table's head stays with
the bar now.

Two things had to change for it. The head's background was declared four
times at the same strength, all of it translucent, so whichever came last
won and the rows showed straight through a head that was meant to sit over
them: one opaque colour, the blend the four of them were making anyway.
And the card said `overflow:hidden`, which turns it into a scrolling box,
and a sticky head inside one sticks to the box rather than to the screen;
`overflow:clip` clips the same corners without making a box of it. A check
scrolls a long table past its head and fails if the head is not at the bar,
not opaque, or back inside a box.

## The name you are reading the row of

The sticky head fixed one half of the all-time table and left the other
half alone. On a phone the table is 620 pixels wide inside a 340 pixel
wrapper, so scrolling right to reach 2017 scrolls the names off the
left, and what is left is a grid of coloured circles with nothing to
attach them to. The name column is now sticky at `left:0` with an
opaque background (the surface colour, and the zebra colour on even
rows, because a see-through sticky cell shows the medals sliding under
it) and a hairline down its right side. The head cell is sticky both
ways at once, which works because `position:sticky` takes its offsets
independently.

The check scrolls the wrapper 300 across and asserts the cell is still
within two pixels of the wrapper's left edge, that its background is
opaque, and that it still has a name in it. Removing `position:sticky`
fails it with `held:false`.

## The page about one man

The player page had never been looked at with a season in front of it,
and three things were wrong with it.

Open a player's address cold, which is what the menu's own submenu and
any link somebody passes on both do, and the page drew before the
season had arrived. Its this-season block said the season could not be
loaded and then sat there saying it while the season landed behind it:
nothing redrew the page. The PES positions file already redrew it when
that landed, so the fault showed or did not show depending on which of
the two won the race. Both sheets now call `redrawPlayer()` when they
land. The check holds the tournaments feed back by a second so the
season certainly arrives last, and asserts the Winning Eleven is on the
page at the end of it. Taking the redraw out fails it.

Its blocks were headed two different ways: Career wore the kicker and
title every other page uses, and the trophy cabinet, the eleven and the
clubs wore the small inline sub-heading meant for a block inside a
section. The season page gives all six of its blocks the full heading,
so this one now does too, each in its own section: CAREER, HONOURS,
THIS SEASON, CLUBS.

Its back link said Overview, like every other page's, but a player is
not reached from the overview: he is reached from the squad. It says
Squad and goes to `#squad`. The check that every page goes back the
same way now asks instead that every page goes back where it says it
does, with the player page the one exception and exactly one of them.

### A stripe that was never there

Painting the frozen name cell needed a colour, and I gave the even rows
a banding colour the table does not have: the other tables band their
rows at two per cent white, the all-time table does not band at all.
The result was a lighter rectangle down the left of the table that
stopped dead at the column edge, which reads as a highlight on half the
competitors. One colour for every row now. The check resolves what
actually paints each cell by walking up until it finds a background
that is not transparent, and asks that the frozen cell and its
neighbour come out the same; the first version of it compared the two
cells directly, passed because the neighbour is transparent and proved
nothing.

## What the tab says

Every one of the ten pages, every season and every player sat under the
one title, "Deaf Boys League". That is the tab, it is the line in the
back button's list of where you have been, and it is what a bookmark or
a home-screen shortcut is named after, so a man with three of them had
three of the same name. `showPage` now names the page it is showing and
the two pages that are about a thing rather than a list name the thing:
"Mili · Deaf Boys League", "Season 2022 · Deaf Boys League".

Two checks had been leaning on things this changed. The staleness check
served a changed page by swapping a marker into the title and then read
the title back, which the new naming overwrote a moment after load; the
marker goes into an attribute on `<html>` instead, which nothing
rewrites. And the tournaments check counted `.tourn` across the whole
document, which was right only while nothing in the run had ever opened
a season page; the title check walks through a season on its way past,
so the count is scoped to the tournaments page it is about.

## One hat per kind of heading

The site has two: the section head, a kicker over a big title with a
line under it, and the inline head, a bold line with a grey tail. The
rule they were meant to follow is that the first starts a subject and
the second names a block inside one, and three places had drifted.

The player page wore both for things of the same rank, which is fixed
above. The current season page gave Top Performances and the Season
Race the inline head, even though the season page gives the very same
Top Performances table the full section head, so the same block was
headed two ways on two pages. Both are subjects of their own now,
each in its own section: PERFORMANCES and RACE. After a hundred and
twenty rows of performances, the race needs the stronger break anyway.

The four inline heads left are all genuinely inside a section: the
points breakdown under the season's standings, the records under the
all-time table, this season's meetings under the head-to-head result,
and ad hoc under the tournaments. A check now walks every inline head
and asks that a section head opened the section it sits in.

## The stylesheet, audited two ways

A hundred and fifty kilobytes of CSS is worth asking what of it still
paints anything. I tried it in a browser first, with `tools/css_audit.mjs`:
it drives every page, every tab, every state it can reach and asks after
each one which selectors matched. It reported two hundred and eight
selectors matching nothing, and almost all of them were alive. A rule
only applies in a state the harness never reached (a printer, a draw
actually drawn, a tactics plan opened) and the audit calls it dead. It
stays in the tools folder because the list is worth reading, but it is
an audit to judge by eye, never a check.

Two things it did teach. A style rule now carries an empty `cssRules`
of its own, because CSS nesting exists, so a walker that asks "has
children?" before "has a selector?" sends every rule down the wrapper
branch and finds nothing at all while reporting a clean sheet; that was
the first version of it. And the honest question is textual, not
visual: a class the sheet paints and the rest of the file never names
is dead whatever state the page is in.

The data check already asked that, and was letting a family through: it
condemned a rule only when every class of every part of its selector
was dead, so `.scorer .lab` survived, alive-looking on the strength of
`.lab`, long after nothing was a `.scorer`. One dead class anywhere in
a part is enough now, and the failure names which class. That found six
leftovers from designs that are gone, `.scorer`, `.ovr`, `.attr`,
`.sq-card`, `.stat` and `.capture-ready` (which the picture painter
left behind when it stopped using html2canvas), plus `.tf-wrap` and
`.tots-note`. About 1.2 KB, which is nothing; the point is that the
sheet is now wholly live, and a name that stops being used fails a
check the same day.

## An argument you can pass on

Head to head is the page that settles who finished ahead of whom, and
until now it could only be shown to somebody standing next to you: the
address said `#h2h` whoever was in the two boxes, so there was nothing
to send. The pair is in the address now, `#h2h/Mili/Nino`, the page
opens on the two men it names, picking two writes them in, and the tab
says "Mili vs Nino". A name nobody in the league has falls back to
somebody who does rather than showing an empty comparison, the same way
a player address nobody answers to falls back to the squad.

The one trap in it: the function that writes the address is also called
when the all-time feed lands, which can be while a man is reading
somebody's player page, and the first version threw him off it and onto
the head to head. It writes nothing unless the head to head is the page
on screen. Taking that guard out fails eight checks, which is about
right for a page that rewrites your address from under you.

The tactics page also opened on two sentences saying the same thing,
the section's own blurb and an instruction under it, with a row of
controls between them that is hidden on the index and was spending its
margin anyway. One sentence each now, and a row that costs nothing
while it shows nothing.

### Sent, and written the way he writes

The head to head now has an address worth sending, so it has a button
to send it with, next to the result. The share function the player page
had was doing two jobs at once, the page's words and the sending; the
sending is its own function now and both pages call it with their own
words. On a phone it opens the phone's own share sheet; everywhere else
it copies the link and says so on the button.

One em dash was left in a sentence the site writes, in the line over
the head to head table, and the two share titles used one as a
separator where the tab titles use a middle dot. A check reads every
em dash in the file and asks whether it is standing alone between tags
or inside its own quotes, which is a mark for a value the sheet has not
got, or sitting in the middle of a sentence, which is the thing Nikola
does not write.

## The league on a train

The worker keeps the shell, so the app has opened without a signal for a
while now, and it opened empty: the sheet was deliberately never kept,
on the reasoning that a man reading last week's table without being told
is worse off than one reading no table at all. That is true of the
second half of the sentence only. A man reading last week's table and
told it is last week's is better off than both.

Every feed that answers is now put by in localStorage, and when the
sheet cannot be reached the last answer is served in its place. The page
says so where nobody can miss it: an amber bar under the header, on
every page, naming the day and the hour it was fetched, with the same
Try again button the failure messages carry. The board over the fold
stops saying LIVE and says LAST SEEN, because that is the one word on
the page that must not stand over numbers the sheet did not give. A
retry takes the bar down first, and whatever fails puts it back up.

Nothing is served out of the cupboard while the sheet is reachable, so a
table that loads is always the live one. The service worker still does
not touch anything cross-origin.

The cupboard is bounded. A season's four feeds, plus every older season
anybody opens, plus the ad hoc table, grows until the browser refuses a
write, and a browser refusing every write means nothing is kept at all.
Each feed is kept only up to 250 KB, the lot only up to two megabytes,
and the oldest go out first. Three checks: that nothing is served from
it while the sheet answers, that with the sheet gone the table is there
instead of nothing, and that the page says so with the hour rather than
calling it live. Each fails on its own when its half is removed, and the
middle one fails exactly the way the original reasoning feared when the
telling is taken out and the keeping is left in.

### And the warning does not hide the names

The bar sits under the header, and a long table's column names stick
under the header too, so they stuck straight behind the very bar put
there to be read: scrolling the hundred and twenty performances with no
signal gave numbers with nothing to read them against. Everything that
sticks now sticks at `--stick`, which is 64 by itself and the bar's own
measured height more when the bar is up. Measured, not guessed: the
sentence wraps to two lines on a phone and to one on a desktop, and it
is measured again when the window changes.

## The season the board forgot

The front board's block says "Every season, champions, newest first" and
it was built from the sheets the site has, so it had ten tiles while the
hall of fame had eleven. 2017 has a champion and no sheet behind it, and
the hall of fame has always shown it, correctly, as a card you cannot
click into. The board takes its seasons from the roll of honour now and
asks the sheets only whether each one opens: the ones that do are links,
the one that does not is a plain tile that does not pretend to be a way
in. The menu's own list of seasons is left alone, because a menu holds
pages and that season has none.

One check had been comparing the board's tile count to the menu's, which
was a proxy that happened to hold while both were built from the same
list. It compares the board to the roll of honour now, which is what the
block actually claims.

## Names typed by hand

Three places in the file name a man by his nickname rather than by
pointing at him: the champion of each season in the roll of honour, the
key of each face in the photos, and the key of each kit colour. One
letter wrong in any of them and the site does not complain: it gives
him a grey kit, no photo, and a link that lands on the squad instead of
on his page, which is exactly what it does for somebody who really is
not there. The all-time table and the squad between them are the list
of who there is, and three checks ask that every hand-typed name is on
it. Spelling Nino as Ninno in the roll of honour fails the first;
inventing a kit for a man nobody has heard of fails the third.

## Three hundred and twenty across

Every sweep so far has been at 390, which is an iPhone of the last few
years. The narrowest phone still in common use is 320, and nothing had
ever been looked at there. The page itself never overflowed, which is
what the old checks asked; what went wrong was inside the cards, where a
box that hides its own overflow quietly cuts the end off whatever is in
it.

Three places were doing it. The scoreboard's three cells would not go
below the width of their own contents, because a grid column does not
unless it is told it may, so the board stood at 343 inside its own 272
and the top scorer was sliced off at the card's edge; the columns may
shrink now and a long name steps down a size rather than breaking across
two lines in the middle of itself. The team of the season gave each name
sixty pixels between two fixed columns of numbers, so every man in the
eleven read "Vinciu..."; names take two lines there now. And the crew
row was three pixels short of Golran\u010de while a player's clubs table was
two short of its finishes column, both of which the gaps and the padding
gave up.

The check walks every page at 320 and asks of every element that hides
its own overflow whether there is more in it than fits. Two do that on
purpose and are named: the visually-hidden text screen readers get, and
the star that shows a rating by how much of it is filled.

One thing worth remembering from it: these rules sit at the very end of
the stylesheet, after everything else. They correct rules of exactly the
same specificity, so source order is the only thing deciding, and the
first version of them was written next to the other phone rules halfway
up the file and simply lost.

## What a visit costs

A visit used to cost two and a half megabytes, every time, and most of
that was the same files over and over.

The page itself was in the worker's shell list twice, once as `./` and
once as `index.html`, which are the same half megabyte under two names,
so a first visit fetched it three times: once to open it and once for
each entry. The fetch handler already answers a navigation with the
cached index.html, so one name is enough.

Everything of ours that is not the page is a file that changes only when
the site is published, and network first asked for every one of them on
every visit: a third of a megabyte of player positions, the squad
photos, the list of pictures, each time somebody opened the app. Those
come from the cupboard at once now and are fetched behind the scenes for
next time, and a copy taken in the last six hours is taken as current
and not asked about at all. The page stays network first, because the
page is the app and a change published has to arrive the next time
somebody opens it, not the time after.

Measured on a phone-sized browser against a server that sends no 304s,
which is the worst case: first visit 1.93 MB instead of 2.39, second
0.71, and every visit after that 0.47, which is the page and the
worker and nothing else. On GitHub Pages an unchanged page comes back
304 and costs nothing at all, so the real steady state is smaller
again.

The check counts the bytes the server hands out across a settled visit
and asks that nothing but the page and the worker is among them. Putting
everything back on network first fails it with a megabyte and six files
named.

## Held sideways

The installed app was locked to portrait, which costs the all-time
table: eleven seasons across is a sideways scroll on a phone held
upright and fits whole on one held sideways, and the whole site is laid
out down to 320 anyway, so there was nothing to protect. It may turn
now. A long press on the icon offers the current season as well as the
game plans and the draws; the season is what anybody opens the app for.

Two checks on the app's own card: that every shortcut leads to a hash
the page actually routes, so a long press never offers a way in that
lands on the front page, and that it is not locked to portrait.

### Nothing sticks at a number somebody typed

Everything that sticks to the top of the screen was doing it at 64,
which is what the header looks like it is and not what it measures: it
is 65, because of the line under it. A sticky offset short by one leaves
a sliver of the table sliding behind its own column names. The header
and the warning bar are both measured now, on load and whenever the
window changes, and the two variables they set are what everything else
sticks at. The check asks for exact adjacency rather than merely
clearing: the bar's top equals the header's bottom, and the column names
sit exactly on the bar's bottom. Typing 64 back in fails it by one.

## The badges in the picture people pass around

The page has gone through `clubKit` for a while, which keeps a club's
own pair of colours while they are readable and otherwise keeps the
background everybody knows the club by and takes whichever of ink and
white can be read on it. The painter that makes the shareable picture
of the group draw was never told: it took each badge's pair straight
out of the pool. A club's pair is chosen to look like the club, not to
be read, so twelve of the thirty-two were under the contrast text needs
and three were badly under it: PSG's red on navy at 2.2 to one, Celta's
red on sky at 2.4, Napoli's white on light blue at 3.0. Three letters
at badge size in any of those is a smudge, and the picture is the thing
that actually gets sent round.

The painter asks `clubKit` now. So does the group list on the page,
which turned out to be doing exactly the same thing: the check that was
in place tested what `clubKit` returns, which was right all along, and
neither of the two places that actually draw a badge was asking it.
Celta's badge is still Celta's sky blue, with dark letters on it.

Three badges stay a little under the bar, Arsenal at 4.49, Sunderland
at 4.48 and Athletic at 4.26, and that is the right answer: neither
white nor dark reaches 4.5 on those reds, and the colour is the club.

A pixel check on the painted canvas was the obvious thing and is not
worth having: locating a badge by scanning for runs of one colour finds
the nation flags just as happily, and the first version of it reported
the Spanish flag as a contrast failure. The check that stays reads the
painter: it must not set a fill from the pool's own `tm.bg` or `tm.fg`,
and it must call `clubKit`. The page's side of it was already checked.

### And the hero stops saying live too

The board over the fold was not the only thing claiming the numbers
were live: the line over the logo says so as well, and it was left
standing when the sheet could not be reached. Both change together now.

The season in that line was two numbers typed into the markup, so the
day the league rolls over somebody has to remember to edit the page.
It is worked out from the one place the current year is written down.
The span is left empty in the markup on purpose: with the answer still
sitting in it the check passed whether or not anything filled it in,
which is the same trap as the tile count compared against the menu.

## Numbers that go wrong on their own schedule

Three sentences on the front page carried facts typed in when they were
true. The footer said the league ran "2017 to 2027". The line over the
logo opened "Ten seasons, four rivals", and the roll of honour has had
eleven in it for a while. Each of them goes wrong on a different day
and nothing on the site says so.

All three are counted now, from the roll of honour, the squad and the
one place the current year is written down, and the two counts are
spelled out because the line is a sentence: "Eleven seasons, four
rivals, one ranking."

The live check compares each against what it is counted from, which
catches a miscount but cannot catch a literal that happens to be right
today: typing 2027 back into the footer passes it, because 2027 is what
the year is. So the textual check does that half. Scripts, styles and
comments stripped, the markup may hold no year but 2017, the one that
never moves. The pattern starts at 2017 so that the 2000 in the
quarterly points tier is not mistaken for a date.

## The page where every empty state shows at once

A man who is in the all-time record and not in the squad any more,
Duca, has a page like anybody else, and it is the one page where every
empty state is on screen together: no photo, no role, no titles, no
tournament this season. That makes it the page to look at after any
change to how the player page is laid out.

Looking at it found one of this morning's own changes: giving the
trophy cabinet a proper heading gave it a line under the title, which
says how many titles a man has, and the cabinet's own empty line was
still saying "No league titles yet." underneath it. Said once now. The
check reads every leaf of text on that page and asks that no sentence
appears twice.

## A two hundred is not an answer

Every loader on the site is written for a sheet that is gone: a 404, a
dead network, a phone with no signal. None of them was written for the
sheet that answers. When a published Google sheet is unpublished,
renamed or throttled, Google serves its own sign-in or error page with
a two hundred and a content type of HTML, and that is the failure that
actually happens to a site like this one.

Fed that, the site sat on "Loading..." for good. Not a crash, not an
error in the console, nothing anybody could act on: the table, the
performances and the three cells over the fold simply never arrived,
and the race chart said "the race chart appears once tournaments are
played", which is a lie told confidently. The same for a body that is
empty, and for a tab that has its heading row and nothing under it.

Two causes, both fixed. The flags that tell the watchdog a load went
fine were set the moment the response arrived rather than once
something had been read out of it, so the watchdog that exists exactly
to replace a stuck "Loading..." thought there was nothing to replace.
And nothing anywhere asked whether the body was a sheet at all: it is
now, in `fetchCsv`, where a body that is empty or starts with a tag
counts as a failure. A sheet's CSV is neither.

That second one earns something better than an error message. A
failure in `fetchCsv` falls back to the copy put by earlier, so Google
having a bad minute no longer takes the table off the screen: the crew
sees the last table with the warning bar over it, which is what they
would want.

Four checks: a sign-in page, an empty body, a heading with nothing
under it, and the rescue. Taking the sniff out fails three of them;
putting the flags back before the parse fails the fourth. The probe
that found all this is `tools/fake-sheet.mjs`'s new second argument, a
`mangle(gid, csv)` that corrupts each tab on its way out.

## Is the draw even-handed?

The group draw is a backtracking search: shuffle a pot, try to place each
club, give up after three thousand nodes and start again, up to three
hundred times. Nothing about that guarantees it comes out legal, and
nothing about it guarantees it is even-handed either, so it was worth
running a few thousand times and counting. `tools/extract_draw.py` lifts
the solver out of the page into a module Node can import, and
`tools/draw_fairness.mjs` runs it. Two and a half thousand draws, seven
minutes:

    rule breaks: none at all
    worst club is 16.8% off an even spread across the eight group letters
    all-different group: least Aston Villa 10.3%, most Ajax 100%
    pairs of clubs that could meet and never did: 1 (Ajax and PSG)

Ajax in an all-different group every single time, and Ajax and PSG never
drawn together, look like a broken draw and are nothing of the kind.
They follow from the pool by arithmetic.

Twelve English clubs, nine Spanish, nine Italian, one French, one Dutch,
in eight groups of four, with no group allowed three of a country and
every group either all-different or one country twice. Write a for the
groups with an English pair and c for those with no English at all:
2a + (8 - a - c) = 12, so a = 4 + c. The same for Spain and Italy gives
one pair each plus their own c. Every group holds exactly one pair or
none, so pairs = 8 - mixed, and putting those together gives
mixed = 2 - (c_eng + c_esp + c_ita).

So two all-different groups is the most the pool can give, and the code
asks for exactly two, which forces every one of the eight groups to hold
at least one English, one Spanish and one Italian club. The remaining
slot is the second of a pair, or France, or the Netherlands. The two
all-different groups are therefore always {Eng, Esp, Ita, Fra} and
{Eng, Esp, Ita, Ned}: PSG and Ajax are each always in one, and never in
the same one.

Aston Villa's 10.3% is the same arithmetic one step further. PSG is in
pot one, so the French group's pot-one slot is taken and Villa, an
English pot-one club, can only ever be the English club of the Dutch
group: a third of the chance the other English clubs have, and a third
of 16.7% is 11.1% against 10.3% observed.

None of that is the solver's doing. Given the structure it is forced
into, it looks unbiased. Worth knowing all the same, because it says the
draw is less varied than it appears, and a change to the pots would
change it: it is the pool that decides, not the rule.

Two checks came out of it. Sixty draws in a row have to be legal, and
the shape has to be the forced one, four English pairs and one each of
Spanish and Italian. And the pool is a list in the file, so somebody
changing the clubs can make the rules impossible to satisfy: the solver
then gives up and `render(null)` threw, leaving the button disabled on
"Drawing..." for good. It says what happened instead. The check serves
the page with four all-different groups asked for, which no pool of this
shape can give.

## What a keyboard finds that a reading does not

The static side of this was already in good order: every page has one
h1, no heading level is skipped, every image carries an alt, and every
control that can be focused has a name. Actually pressing Tab found
three things none of that catches.

The skip link set the address and left the keyboard exactly where it
was, at the top of the page. That is the one thing a skip link exists to
avoid. A div is not focusable, so it now takes a tabindex of minus one
for the moment it needs one, and gives it back on blur. It also skips to
the page you are on rather than to the front page, which is what "skip
to the content" means when the content is whichever page is open.

Escape did nothing to the menu. On a phone the menu covers most of the
screen, so the only way out of it from a keyboard was to tab through
every page of the site and every season and every competitor under
them. Escape closes it, shuts any submenu that was expanded, and hands
the keyboard back to the button that opened it. The picture answers
Escape first, so the two do not fight.

The open picture covers the page, and Tab walked straight out of it into
the gallery behind, which is still there and still scrolls. It holds the
keyboard now and, on Escape, gives it back to the tile that opened it:
in a grid of seventy-seven, being dropped on the body means finding your
place again by eye. That needed something to hold, because with a single
picture both arrows are hidden and the dialog had nothing focusable in
it at all, so the picture has a close button now. It is also the only
visible way out: clicking the backdrop has always worked and is not
something anybody can see.

## Ninety kilobytes of pictures inside the page

The page is network first, because it is the app: a change published has
to arrive the next time somebody opens the site, not the time after.
That makes anything inside the page something every visitor pays for
every visit, and anything beside it something they pay for once.

Nineteen per cent of index.html was pictures written into it as base64.
The photograph behind the hero was fifty-nine kilobytes of it, at a
twentieth of its strength behind everything else on the screen. The
wordmark was in there twice, once for the masthead and once for the
hero, seven and a half kilobytes each time. The mark was in there twice
as well, as the favicon and as the picture in the footer.

All three are files now. The photograph was also re-encoded at 1024
across instead of 1280: composited at the five per cent it is actually
shown at, the worst pixel in the whole frame differs by six parts in two
hundred and fifty-five from the original, and the average by a tenth of
one. Forty-four kilobytes down to twenty-seven.

    index.html   492KB -> 394KB
    first visit  1.93MB -> 1.82MB
    second       0.71MB -> 0.66MB
    settled      0.47MB -> 0.39MB

A trap worth remembering, because it cost me a wrong-looking masthead:
a `width` attribute on an image is a presentational hint, and it applies
wherever the stylesheet does not set a width. `.brand-logo` sets a
height and lets the width follow, so the attribute took over and the
masthead went five hundred pixels wide on a phone. The space is reserved
with `aspect-ratio` in the stylesheet instead, where it cannot fight the
rule doing the sizing.

Two checks: the page stays under 440KB, and carries no more than a few
kilobytes of pictures inside it. The five that are left are the national
flags, which stay inline on purpose: they are a few hundred bytes each
and they are drawn into the canvas that makes the shareable picture.

## On paper

Somebody printing a game plan to have beside the television while he
sets it up in PES is the most plausible reason this site gets printed,
so it was worth printing one and looking.

Most of it was already right: the stylesheet inverts the palette, the
checkboxes come out as boxes you can tick, and the whole list of
settings reads well on white. Three things were not.

The three formations are a swipe-across carousel on a narrow screen,
and a sheet of A4 is narrow. The row was wider than the page and the
second and third formations were off the edge of it, so a page headed
"three formations, side by side" printed one. Undoing that for print
needs more than the columns: the carousel sets a grid flow, an auto
column width and an overflow, and the selector has to carry the page's
id to outrank the rule that sets them. They stack now, each whole, none
split by a page break.

A card frame was printing at the foot of a page with its contents on the
next, because the figure inside it could break and the frame could not.
Same for a section heading: the kicker printed at the bottom of one page
with its own title at the top of the next.

And the column names, which were given an opaque dark bar yesterday so
they can stay put while a long table is scrolled, printed as a block of
ink across the page. On paper they are black on white with a rule under
them, and not sticky at all, because nothing scrolls on paper.

Two checks, both in print emulation: three formations on the paper and
inside its edges, and a table's column names on white.

### And a class I invented

The print rule that keeps a settings block whole named `.tc-sec`,
which is not what they are called. Nothing happened, which is the
trouble with a rule that matches nothing. The data check that asks
whether every class the stylesheet paints is one the page uses caught
it the same minute: `no rule that can never apply .tc-sec,.tc-row,.tc-chk
[tc-sec]`. They are `.tc-step`.

## The breakdown was a column to the left of its own heading

Every completed season has a full points breakdown under its table: one
row a man, one column a tournament. It took the rank from the first
column of the sheet and the man from the second. The sheet puts an empty
column in front of both, so the heading row read Rank, Rank, Player, and
every row of numbers sat one column to the left of the heading above it.
The rank column showed nothing and the player column showed the rank.

The standings table above it reads the same tab and has always been
right, because it finds its columns by their headings rather than
counting from the left. The breakdown does that too now: it finds the
column headed Takmičar, takes the rank from the one before it, and
starts the months after it.

Two checks: the first two columns are named once each, and the man in
the first row of the breakdown is the man at the top of the standings.
Counting from the left again fails both, the first with
`["Rank","Rank","Player"]` and the second with an empty cell.

While there: the kicker over a season read "Season 2022" and the title
under it read "2022". Every other page puts a category over its title.
This one says "Season".

### And a quarter of that page had never been tested

The fake sheet put the Σ column right after the man's name, before the
tournaments. The real one puts it at the end, which is what the page
assumes when it builds the breakdown: the month columns are everything
between the man and the Σ. With Σ second there was nothing between
them, so every test of that page for however long has been looking at a
breakdown with no breakdown in it, three columns wide.

Nothing complained, because the parser that reads the standings off the
same tab finds every column by its name and does not care what order
they come in. That is the right way to read a sheet and it is also why
the harness could be wrong for months without anybody noticing.

With the column where it belongs the breakdown has its ten months, and a
new check adds each row up: the per-tournament cells have to equal the Σ
beside them, and that Σ has to equal the points in the table above. Put
Σ back in front and the check fails with zero months and zero cells.

## Counting the claims again, by hand

The strip over the all-time table makes four claims: most titles, most
podiums, most seasons, current leader. The checks that covered it called
the same function the page calls, which proves the function agrees with
itself. The check counts them again now, from the places in the all-time
table, in the check's own code: a title is a one, a podium is a one, two
or three, a season is any place at all. Then it asks whether the strip
says what that count says.

It does. Changing the page to count a podium as a top two fails it with
"Most Podiums Mili 7 podiums" against a hand count of nine.

### And the head to head

Same treatment. Who finished ahead in each season they both played, and
what each averaged across those, counted again in the check from the
places in the all-time table. Six to two over eight shared seasons, 1.5
against 2.4. Reversing the comparison on the page fails it with two to
six.

Worth noting what did not work as a proof: counting a tie as a win
changes nothing, because two men cannot share a place in a season, so
there are no ties to count. A fault injection that cannot fire is not a
proof, however satisfying the diff looks.

### And the race chart, which is drawn rather than written

The season race is the one place the table is drawn instead of printed,
and a drawing can disagree with the numbers above it without anybody
noticing. Each man's name is painted at the end of his own line in his
own kit colour, so the two can be matched by colour: his label has to
sit within a dozen pixels of where his line ends, and the order down
the chart has to be the order down the table.

Both hold. Sorting the end labels the other way round fails the first
with three of the four names beside somebody else's line.

## The filters, and a harness that could not tell

The tournaments page filters by kind and by man. The kind filter is easy
to check: the four kinds have to add up to all of them and each has to
show only its own. The man filter was not checkable at all, because
every one of the four was in every one of the ten tournaments in the
fake season, so picking a name and picking nobody gave the same ten
cards. A filter that did nothing would have looked exactly the same.

Two of the ten are short of a man now, which is ordinary in a league of
friends and makes the filter visible: Peđa missed one, Nino missed
another, and picking either shows nine. Both checks fail when their
filter is made to do nothing, the man one with a card that does not
mention the man it is supposed to be about.

## The team of the season, and checking against the wrong list

An algorithm picks the eleven, so a check that runs the algorithm proves
only that it agrees with itself. What can be asked of it from outside:
the eleven drawn on the pitch is the eleven written in the list under
it, and nobody in it is a man the season never saw.

The second one took two goes. The obvious list to check against is the
season's performances, and that passes whatever happens, because the
performances only rank the eleven: the men themselves come from the
best players recorded against each tournament. Mangling the names the
page picks from left the check green, which is how I found out I was
checking against the wrong list. It asks the tournaments now.

Worth saying plainly: that second check is a guard rather than a proven
detector. Every fault I could inject into the picking either left the
names alone or emptied the eleven altogether, and an empty eleven has
no strangers in it. Four other checks fail loudly in that case, so the
hole is covered; this one is waiting for a bug that puts a name on the
pitch that is not in the data.

### And the squad cards

Same idea, one line long: the number a squad card calls Current Pts has
to be the number the table gives that man. Inflating the card's figure
by one per cent fails it with all four men named and both numbers
printed.

## Clicking about

Targeted checks look where somebody thought to look. This one does not:
it goes to each page in turn and then clicks five things at random on
whatever is in front of it, and after every click exactly one page has
to be showing with something in it, and nothing may throw. The long
version is `tools/monkey.mjs`, which takes a width and a number of
clicks and runs hundreds; the seed is fixed, so a run repeats exactly.

Two hundred and eighty clicks across a phone and a desktop found
nothing, which is the answer I wanted and not much of a story.

Getting the check to be worth its time took two corrections. Left to
click purely at random on a phone it stayed in the small neighbourhood
the collapsed menu reaches, so a page that breaks on arrival was never
arrived at: the tour goes round every page in order now and only the
clicking inside each one is random. And the race chart's own links are
SVG anchors, which have no `click()` to call, so the first version died
on `e.click is not a function` rather than reporting anything. They get
a dispatched event.

## The season runs September to August

Running the site with the clock set to five different dates found no
crash and no nonsense, but it did find the harness wrong a second time,
in the same tab as before, and this one hid a whole feature.

Each tournament column in the sheet carries a code in its second heading
row. The fake sheet wrote the day of the month into it: `M18` for a
tournament on the 18th. The page reads those digits as a **month**, and
one line gives the game away:

    const my = m >= 9 ? year - 1 : year;

Months nine to twelve belong to the year before. The season runs
September to August, which is also what "2026/27 Season" over the logo
has been saying all along. So `M9` is September's monthly, `Q4` the
autumn quarter, and `M18` is a date in the following July, which is why
the italics on the breakdown never settled no matter what date I set.

The fake season now runs September 2026 to July 2027 with codes by month
and quarter, and the behaviour it was hiding is visible: a column whose
tournament has not been played yet shows last season's points in italics
(this is an ATP-style table, so points are held until they are defended)
and the italics clear as each one is played. At the end of the season
there are none left.

One quirk worth knowing rather than fixing: an ad hoc tournament that
has been played keeps its italics until its month is out, because the
played-check is written for monthlies only. An ad hoc can happen twice
in a month, so that is arguably right.

`tools/clock.mjs` is the tool: it runs the site at a list of dates and
prints what each one shows.

### And now the italics can be tested

Knowing the season's shape is not enough to test what depends on it. The
fake season has all ten tournaments played, and a season with nothing
left to come has no italics to show, so fixing the dates only moved the
check from wrong to vacuous.

`serveFakeSheet` takes an `until` now: the tournaments tab holds only
what had been played by that day, while the table keeps its carried
points in the columns still ahead. That is the real mid-season state,
and with the clock fixed to the same day the feature finally shows:

    20 Oct 2026: played M9, M10; still to come Q4, D12, M1, M2, Q1, M4, Q2, Y
    25 Apr 2027: played eight of them; still to come only Q2 and the annual

Two faults prove it. Making the italic test always say no leaves nothing
to come on either date. Changing `m >= 9 ? year - 1 : year` to plain
`year`, which is what the code would say if the season ran January to
December, puts the autumn back in the future on both dates: at 25 April
it has September, October and December still to come and the annual
already played.

## A tournament arranged but not played

The sheet can list a tournament's teams before anybody has played it:
names in, no places against them. The page has code for that, puts them
in an upcoming block with their stars and ratings so you can see who is
on offer, and keeps them out of the points. None of it had ever run in a
test, because nothing in the harness produced such a block.

With a season stopped partway, the one after the cutoff now goes in that
way. The upcoming block names it, it stays out of the played list, and
the table counts eight tournaments rather than nine. Letting an unplayed
tournament into the played list fails the check.

Whether Nikola's own sheet ever has one of these is another matter: he
has said the next tournament is not knowable, so in practice the block
may always say nothing is scheduled. The path is tested either way, and
the day somebody does arrange one in advance, it will work.

## A season where nothing has been played yet

Every September the sheet holds a season with no results in it, and the
page has an empty state for each place that would otherwise name somebody:
the race says the first result appears here, the Best XI says the eleven is
picked once the first tournament is played, the hall of fame names a leader
and no top performer. Setting the cutoff before the first tournament puts
the page in exactly that state. It holds up: nothing thrown, every empty
state in the right words, and the ranking still shows the points carried
over from last season, which is what an ATP table does.

Two things in the harness were wrong about it. The goals did not stop at
the cutoff, so a season with nothing played still had a top performer. And
once they did stop, they stopped for the finished seasons too, which took
the Player of the Season off years that have one. A cutoff is about the
season being played: the newest year's tabs honour it, every earlier year
hands over its whole season, goals and tournaments alike.

## Headings the reader could not read

The sheet is written in Serbian and the site in English, so everything that
comes out of a sheet goes through `tr()`. Three headings did not make it:
the ad hoc standings said ODIGRANO and POBEDE, and the scoring table said
Mesečni (M) and Godišnji (Y). The whole-string dictionary had the bare
words but not the ones with a letter in brackets after them, and the
per-word fallback had never been given them.

A heading is the one part of a table a reader has to understand, so there
is now a check that walks every heading on every page and fails on any that
still looks Serbian. It needed no fault injected to prove it: it went red
the first time it ran, on four real ones.

Beside it, the ad hoc table was being held open to 520px and scrolled
sideways on a phone with three narrow columns in it. A sheet table of four
columns or fewer now sizes itself and fits.

## The footer claimed a year that had not happened

The season is called 2027 from September 2026 onwards, and the copyright
line was taking its year from the season. So in December 2026 the footer
read "Deaf Boys © 2017 to 2027" directly above "Site updated 27 Dec 2026".
A copyright is about the calendar, not the league, so it takes the calendar
year now. The footer also said 2017 three times over; the tagline no longer
repeats it, and the mark sits beside its own words instead of wrapping onto
a line of its own.

## The table that went off the side without saying so

The all-time table holds a column per season and is wider than a phone. It
scrolls, and the competitor's name stays pinned, but nothing told you there
were more years past the right edge: it simply looked like the table ended
at 2023.

The usual trick is to paint two shadows on the scroller itself and let a
pair of cover layers travel with the content, so each edge is shaded only
while something is past it. It is pure CSS and it does not work here: the
rows are opaque and paint straight over it. The shadow goes on a sleeve
around the scroller instead, outside the scrolling box, and a scroll
listener decides which of the two edges is shaded. At the start it is the
right one, at the far end the left, and a table that fits gets neither.

Every sheet table gets the same sleeve, and the sleeve is built once and
reused, because those tables are thrown away and rebuilt on every load.
Making the left edge never shade fails the check.

## A rating of exactly eight

Match ratings were printed by rounding to one decimal and then turning the
number into a string, which is fine for 8.6 and wrong for 8: it came out
"8" in a column of 8.1s and 8.6s, on the pitch, in the eleven beside it and
in the tooltip. They all go through one function now and always carry the
decimal. Rounding without fixing the decimal fails the check.

## The hole under the early champions

The hall of fame cards were asked to be all one height, which they are. The
seasons before the performance sheets existed have nobody down as player of
the season, and their card simply left that half of itself empty: a
champion, then a void where a name should be. Four of eleven looked broken.

They say "not recorded" now, in quiet italic, which is both true and the
right shape for the card. Two checks hold it: every season names a champion
and a performer, and all eleven cards still measure the same height.
Dropping the line again fails the first.

## Two game plans that looked half built, and a name spelt two ways

Five of the seven game plans rest on ten logged matches and say so on their
card. The other two rest on nothing logged, and their card left that line
empty: a shape, a name, a gap, an author. They say "no matches logged" now,
and all seven cards measure the same.

The second thing on those cards was worse, because it was wrong rather than
missing: one author was typed "Golrance" while the sheet spells the same man
Golranče, and he appears correctly spelt on every other page. A crew name
belongs to the sheet; one typed into the page by hand drifts away from it
and nothing notices. There is now a check that every name printed on a game
plan card is one the sheet knows, letter for letter. Typing the plain form
back in fails it.

## The race buried under the whole season

The current season page ran ranking, then every performance of the season,
then the race chart. The performances are the long part: nearly eight
thousand pixels of them on a phone, because the page shows the lot rather
than making you ask for more. So the race, which is a picture of the table
at the top and four hundred pixels tall, sat below all of it and nobody
would ever have scrolled that far. It now comes straight after the ranking
it illustrates, and the full list of performances closes the page.

One thing broke on the way. Ratings had been printed with a plain truthy
test, and the men the PES list does not hold carry a rating of nought, so
the old code quietly showed their position instead. Routing everything
through one decimal-fixing function turned those into "0.0" on the pitch.
A match rating of nought is not a rating, and the function says so now.

## Ten seasons and eleven, on the same screen

The line under the logo says eleven seasons and the one under "The league
at a glance" said ten. Both were right: one counts the season being played
and one counts the seasons behind it. On the same screen, a page and a half
apart, they read as a mistake.

The second was typed into the markup, which is the older problem: it would
have gone wrong next September whatever it said. It is counted now, from
the same roll of honour as the first, and it says "ten seasons of it
behind" because ten of the eleven are finished. Stopping it being counted
fails the check.

## A card stretched past its own results

Two of the season's tournaments were short of a man, and their card was
being pulled up to the height of the four-man cards beside it in the grid.
What you saw was a bordered box with the three results at the top and an
empty strip under them, which reads as something that failed to load rather
than as a tournament three people played.

Grid items stretch by default, which is right for cards that hold the same
thing and wrong for cards that hold a list. They sit at their own height
now. The check measures them: every card with the same number of results is
the same height, and a card with fewer is shorter than one with more.
Letting them stretch again fails it.

## Three pictures that were never there

Three of the seventy-seven pictures are named with a space in them, and a
browser asks for those names percent-encoded. There are two little servers
in the check file. One decodes the name before looking for the file. The
other, the one that serves every live check, did not. So every run of the
suite since those servers were written has been looking at a gallery with
three broken tiles in it, and the note in the file blamed the browser's
route interception for it, which was a guess and was wrong.

What found it was a check written to test that excuse rather than repeat
it: a page with no interception at all, every tile told to load now instead
of when it scrolls into view, the grid walked to the bottom, and all
seventy-seven required to arrive with a width. It went red, the server was
the reason, and the server decodes now.

The page itself was never at fault. GitHub Pages decodes, and the pictures
have always been there for anybody visiting the site.

## Offering to share nothing

The draw page opens on an empty state that says no draw yet and asks you to
press the button. Under it sat a second button offering to share the draw
as a picture, with no draw to share. It now appears when there is one and
goes again if the pool is changed to something that cannot be drawn.
Leaving it always on fails the check.

## Five clubs cut short in the picture people pass around

Real Sociedad came out "Real Socied...", Atlético Madrid "Atlético Ma...",
and three more with them. The group cards hold a pot number, a badge, the
name and a flag, and on a wide screen four cards share the row, so the name
gets about a hundred pixels. Five of the thirty-two want a little more than
that. A club shortened to nothing is no use in a picture whose whole point
is to be sent to the other four.

Those few are set half a point smaller at a time until they fit, down to
eleven if it comes to that; in practice the worst needs a point and a half.
Measured with a range over the text rather than scrollWidth, which rounds
to a whole pixel: "Athletic Bilbao" was a fraction too wide, measured the
same as the box it did not fit in, and stopped one step early. Four widths
are checked and all thirty-two names have to be whole at every one.

## A sweep for the whole family

Everything in the last few sections was found the same way: by looking at a
screenshot until something seemed off. Text cut short, a box wider than the
page, a bordered card with a strip of nothing at the bottom. Three shapes,
and all three can be measured, so `tools/clipping.mjs` walks every page at
several widths and asks them of everything on it.

Measuring takes care. Text is measured with a range over the text itself,
not scrollWidth, which rounds to a whole pixel. Something inside a sideways
scroller is meant to be past the edge. And two kinds of clipping are the
point rather than a fault: text kept for a screen reader and hidden from
the eye, and an overlay sized by hand to show a fraction of something,
which is how a half star is drawn. Both say so, one by its class and one by
an inline width, so both are skipped.

Room above and below in equal measure is not a hole either, it is content
sitting in the middle of a box taller than it needs. That distinction is
the whole of it: the board's tiles were flagged, their words were sitting
at the top with sixty pixels of nothing under them, and the fix was to put
the words in the middle of the room they were already being given.

Three widths, not two. The Best XI placings are whole on a phone, where
that column is not shown at all, and whole on a wide screen, where it has
the room. They were cut in between, so eight of the eleven never showed
their fourth places. The middle is where a layout runs out of room.

The suite runs the same sweep and requires nothing found. All three
questions were proved by breaking one thing each: the placings back to one
line, the tiles back to top-aligned, and a tile pushed off the side.

## Can the words be read

The badges in the draw were fixed once because somebody looked at them and
could not read two of thirty-two. `tools/contrast.mjs` asks that of
everything at once: it works out what colour each piece of text actually
is, what it actually sits on, and whether the ratio between them meets what
the standard asks. 4.5 to 1 for ordinary text, 3 to 1 for large or bold.

Working out what text sits on is most of the work. A background can be
transparent, in which case it has to be mixed with whatever is behind it,
which may itself be transparent. Behind a picture or a gradient it cannot
be read off at all, and guessing would be worse than saying nothing, so
those are left alone.

Three things came up. The muted grey was 4.40 against the year cards, the
purple on the Quarterly chip 4.17 against its own tint, both a hair under
and both fixed by a few points of lightness. The third was worth more: the
unfilled half of a star rating sat at 1.6 to 1, which is to say invisible,
so a rating of three looked like three stars rather than three out of five.
It is at 3 to 1 now and the scale reads.

That last one also had to be argued with the sweep, which wanted 4.5 of it
as text. An empty star is not text. What settles it is whether the page
hides the thing from a screen reader: if it does, it is being looked at
rather than read, and the standard asks 3 to 1 of a graphic. So the star
glyphs are now hidden from screen readers, which they should always have
been, the row says "4.5 stars out of 5" once instead of reading ten star
characters aloud, and the sweep holds anything hidden that way to the
graphic rule.

The suite walks the pages once and asks both questions at each stop.
Putting the muted grey back fails it.

## The names on the race chart were never links at all

A third sweep, `tools/tapping.mjs`, asks three things on a phone: is every
target twenty-four pixels across, does every link go somewhere, and is
anything you can tab to sitting inside a part of the page a screen reader
has been told to ignore.

The second question came back clean, which is worth knowing. The first
found the back link at twenty by seventy on every page, the overview's
"the whole table" a pixel short, and every name in every table and
sentence between ten and eighteen pixels tall. The back link was padded
out. The names were padded too, but vertically and with the margin taken
back off, which grows what you can hit and leaves the line it sits in
exactly where it was.

Then the chart. The names at the end of the lines were ten pixels tall,
and a clear rectangle behind each one gives the link something to hit.
Sizing it was its own lesson: the chart is drawn to a viewBox and scaled
to fit, so a rectangle twenty-four units tall comes out at sixteen on a
phone. Then a rectangle big enough overlapped its neighbours, because
three of the four men finish within twenty pixels of each other. So the
positions are all worked out first and each rectangle reaches halfway to
the name above and halfway to the one below: they tile, and nothing is
covered by anything.

Which is when the real bug turned up. Tapping those names did nothing, and
never had. The chart draws its hover zones last, so they lie on top of
everything, and the last column's zone covers the strip the names sit in.
Every tap on a name went to the zone. The names are drawn after the zones
now, the tooltip still works, and all four open the right man. Putting the
zones back on top fails the check.

The third question found the same anchors were reachable by keyboard
inside an SVG marked aria-hidden, which is focus landing on something
nothing is said about. The chart is a picture of the table above it, the
same player is a tab away in that table, so the chart's links are out of
the tab order.

That "same thing, elsewhere, big enough" is the standard's own let-off for
a small target, and the sweep now applies it: a link too small to hit is
forgiven when another link to the same place on the same page is big
enough. Without it, a chart scaled down to a phone could never pass.

## Five pixels in the wrong place

Padding the overview's "the whole table" link out to twenty-four pixels
added five to its block, which pulled that row of the board taller, which
left the Best XI block beside it with a sixty-one pixel hole under its
contents. An older check caught it at sixty, which is the first time one of
these measurements has caught a regression rather than an original fault.

One pixel does the job instead of five, and the gaps under every block on
the board are now seventeen on a phone and twenty-one on a desktop, where
they were sixty before today. Putting the tiles' words in the middle of the
room they are given is what did most of that.

## The one tab nothing served, and why it is not finished

The random clicker reported a 404 and would not say what for, so it says
now. It was one sheet tab, gid 644950156: the all-time list. Two things
come off it, the all-time table and the list of who won each season, and
nothing in the harness had ever served it. The page falls back on the copy
baked into itself when the tab will not load, which is why the page looked
right and why nobody noticed: `parseVecna`, `championsFromVecna` and the
live path through `renderAllTime` had never run in a test.

They run now. `vecnaCsv` is written, the page adopts what it sends, and
what it draws is exactly what was sent, blanks included for the years
before a man joined.

It is deliberately not wired into the tab list yet. Serving it made three
head-to-head checks go red, and those checks are right: they open on
`#h2h/Srki/Laki`, and Srki and Laki are not among the four who play now.
The all-time list is where the league keeps the men who used to play, so
the moment the page adopts a list holding only the current four, the
retired ones stop existing: no head to head against them, and the squad
counts differently.

So the next step is to put the retired men into `vecnaCsv` with places in
the early seasons only, which is how the real sheet has them, and then wire
the tab in. The groundwork is in `fake-sheet.mjs` with a note on it, and
the check that proved the live path works is worth writing again when it
goes in. Everything is green with it held back.

## The all-time tab, finished

The retired men are in it now, so it is wired in. `vecnaCsv` holds ten
names like the real sheet: the four who play and six who used to, each
over the years he was actually around for. Places are worked out a season
at a time from whoever was there, so no two men share a place in a season
and there is one champion in each. That the league keeps its retired men
on this list and nowhere else is the point of the whole thing, and there
is a check that they are still on it.

Two checks had to be rewritten rather than repaired, both for the same
reason: they had a number from the old data written into them. One wanted
Nino to have exactly one title. It now reads the count off Mili's and
Nino's own pages and asks whether the head to head agrees with them, which
is what the check was ever about. The other compared the all-time rows in
order; the page sorts them and the sheet does not, so it compares by name.

## Two things Nikola asked for at one in the morning

The ratings in the ideal teams are whole numbers. Earlier today I had made
every rating carry a decimal, so eight was printed "8.0", which is wrong
for a number that is always whole. A rating that does carry a decimal
keeps it; one that does not is written plain.

And the tournament cards are all one size again. The fix this morning let
a card three men played end where its results ended, which solved the
empty strip at the bottom by making the grid uneven. What he wants is the
even grid, so the card keeps its height and the results share the room
between them: same size, nothing unfinished in it.

## The word that painted outside its tile

Nikola photographed his screen: on the board of every season, the current
one says who is leading, and the word "leading" was sitting outside the
tile's own border. The tiles are as narrow as eighty-eight pixels when the
board packs them in, and a dot, a nickname and that word do not fit on one
line in that. It happened at most widths, not a few.

The sweep had walked that page three times a run and never said a word
about it, and the reason is worth writing down. It asked whether text was
cut off, which is what happens when a box hides what will not fit. This is
the other half of the same question: the box does not hide it, so the
words simply paint over the border and past it, and nothing is cut at all.
One question, two outcomes, and only one of them was being asked. The
sweep asks both now.

The fix is that the name keeps its dot beside it and "leading" drops under
them when it has to. Which then cut the longest nickname by a pixel and a
half in the tightest tiles, so the tiles lost two pixels of side padding
and the names are measured and set a step smaller when they still do not
fit, the same way the club names in the draw are.

Checked every ten pixels from 320 to 1700, both halves at once: nothing
out of its box and no name cut short, at any of the hundred and thirty-nine
widths. Putting the row back on one line fails it at thirteen of them.

## A row is a row wherever you look at it

The cards are all one size, and this morning that was done by letting the
results share the height between them, so a card three men played had its
three rows spread a little further apart than the four rows beside it.
Nikola wants the other thing: the rows the same everywhere, and whatever
room is left over sitting at the bottom. So the results stack from the top
and the card simply runs out early.

The check for it needed a second look. Measuring the rows proved nothing,
because spreading them does not make a row taller: it puts the difference
in the space between them, and the rows themselves measure the same either
way. So the gaps are measured as well, and with the rows spread they come
out at nought and twenty against nought everywhere, which is the fault
showing.

## Every club wears its own badge

The site drew a club as two colours and a three letter code. That is
readable, and it is not the badge anybody knows the club by.

The badges are API-Football's, and nothing is fetched to get them. Nikola's
other project keeps a cache of three and a half thousand of them, named by
the API's team id, beside a list of four hundred European clubs with those
ids. So `tools/crests.py` matches the clubs to that list and copies the
files in: four hundred and nine badges, saved as WebP rather than the PNGs
they arrive as, which is a megabyte instead of two and a half and looks no
different at the size they are shown. The page carries a ten kilobyte list
of every spelling pointing at an id; only the badges actually shown are
ever downloaded.

Matching names is the whole job. Three hundred of those spellings come from
the API and the UEFA list, and the sheet uses none of them: it says Bayern
where the list says Bayern Munchen, and PSG where it says Paris Saint
Germain. So beside the exact spellings there is an index of single words,
and a word counts only when it belongs to one club and no other. "bayern"
does, so Bayern finds its badge. "real" does not, because three clubs have
it, and neither does "madrid": those match nothing by themselves, which is
the right answer rather than the wrong club's badge.

They appear in the tournament results, in the draw's groups and in the
picture people pass around. A club the list does not hold keeps the
coloured code it always had, and a badge that will not load takes itself
off the page rather than leaving a broken picture. A club with no badge
still starts its name where the others do, so a list of results reads down
a straight edge.

The picture was the fiddly one: it is painted on a canvas, so the badges
have to be loaded before it is drawn or they are silently left out, the
same as the flags already were. Checking it needed a second look too.
Counting ink in the strip where the badge goes proves nothing, because the
coloured chip it replaced inks the same strip. What tells them apart is
that a badge is many colours and a chip is two: six hundred and fifty-two
against twenty-four.

## And the men get their faces

API-Football serves a player's photo at a plain URL once you know his id,
and the id is the whole problem: the sheet calls a man what PES calls him,
"L MESSI", and the API calls him Lionel Messi.

`tools/faces.py` builds the lookup out of the same cache the badges came
from: the API's people and the current squads of six hundred clubs,
sixteen thousand men. The keys are the forms PES writes, an initial and a
surname, and the short names written whole. A bare surname is not a key,
because surnames collide and the wrong man's face is worse than no face;
for the same reason, a key two men answer to belongs to neither.

It is not one file. Twenty-three thousand names are a hundred and sixty
kilobytes compressed, which is no weight to put on a page that settles at
four hundred, and a page only ever asks after the eleven it shows. So the
lookup is split by the first two letters of the key, six hundred and
twenty files with a middle size of four hundred bytes, and an index of
which ones exist, so a name nobody has costs no request at all.

Two things went wrong on the way, one of them badly.

The bad one: the shards were first written into players/, which is where
the crew's own photographs live and have lived since the site was built.
The tool emptied the folder before writing, and all four went. Git had
them. The tool writes to faces/ now and removes only the files it wrote.

The subtle one: nothing loaded. A photo was built with `new Image()`,
marked lazy, and appended to the page when it loaded, which is the obvious
order and is a deadlock. An image held outside the document is never
fetched while it is lazy, so the load waits for the append and the append
waits for the load. The picture goes into the slot before it is asked for.
Putting that order back fails the check.

The photo itself comes from API-Football's own server at the time it is
shown, and nothing in this workspace can reach that server. So the page
takes the host from a global, the harness points it at a stand-in of its
own, and every check runs against that. It means the one thing not proved
here is whether the real server answers. Everything around it is: that the
right id is found for the name the sheet uses, that the face goes into the
row without changing its shape, and that a man with no photo leaves no
hole behind. A slot that gets neither a picture nor an error within six
seconds takes itself out, so a row can never sit with a gap in it.

The faces cost room on a phone, which the sweep caught at once: thirty
pixels and a gap out of the column the name is in was enough to cut
"Erling Haaland" at three hundred and ninety across, where it had always
fitted. The face is smaller on a narrow screen and the name takes two
lines from a good deal wider than it used to.

## The last two places

A badge or a face goes wherever a club or a footballer is named, so two
more: the teams on offer in a tournament nobody has played yet, which is
the one page you look at to choose, and the player of the season in the
hall of fame, which is the one line on that page that names a footballer
rather than one of the four.

What stays as it was: the eleven on the pitch, where the circle carries
the man's rating and a face would bury it, and the crew themselves, who
have had their own photographs since the site was built.

## The slot keeps its room, and the faces reach the pitch

Nikola photographed the top performances: some rows had a face and some
did not, and the two kinds began in different places, so nothing read down
a straight edge. The slot used to take itself out of the page when no
photo turned up, which is tidy on a row of its own and wrong in a list.
It keeps its room now, as an empty circle of the right size, and the check
measures the one thing that matters: the left edge of every name is the
same number.

Then the pitch. The circles there carry a man's rating, which is why they
had been left alone, and they can hold both: the face fills the circle,
the kit colours stay as the ring around it so you can still see at a
glance who played him, and the number moves to a small tab under his chin.
With no photo the circle is exactly what it always was, the number back in
the middle of it. The name below gets the few pixels the tab hangs into.

One check had to follow the change rather than be repaired. It read the
rating off the circle's first child, which the rating no longer is.

## The ones with nothing beside them

Nikola read the live page and listed what was still bare: Richarlison,
Raphinha, Rodri, Robertson, Alisson, Borja Iglesias, Mbappé, Solanke, João
Pedro with no face; Brentford, Newcastle, Coventry, Southampton, Everton
and Ipswich with no badge. Two different mistakes, one in each list.

The badges came from the UEFA club ranking, which is a list of the clubs
that play in Europe and nobody else, so most of England was never in it.
The game keeps a second list of everybody who turns up anywhere: nineteen
hundred clubs, and the badges for all of them were already on disk. There
are seventeen hundred and eighty-six badges now rather than four hundred.

Newcastle was in the first list all along and still had no badge, which is
the other half of that fix. The sheet writes "Newcastle Utd", and "utd" is
not a word the filler list knows to drop, so the whole name missed and the
one-word fallback did not run because the name has two words. Every word
is tried now, and a word that is a club's whole name owns it outright:
"newcastle" beats being a word inside "newcastle jets" half a world away.

The faces were worse, because the rule was wrong rather than narrow. A
name's last word was taken as the surname, and the API files men by their
full legal names: Kylian Mbappé Lottin, Dominic Solanke-Mitchell,
Richarlison de Andrade. So the surnames it had were Lottin, Mitchell and
Andrade. Every word after the first is a possible surname now, the bare
surname goes in too, and the first word as well, because Brazilians play
under theirs.

The cache also carries each man's playing name beside his legal one, which
nothing had been reading. That is the name PES uses and the name Nikola's
sheet uses: Raphael Dias Belloli is Raphinha there, and that one field
found half the missing men on its own.

Then the shared names, which are the dangerous ones. "Alisson" belongs to
one man in the list outright and Liverpool's is filed under Alisson
Becker, so the obvious lookup showed the wrong goalkeeper. A name a few
men answer to now carries their clubs, and the page knows which club it is
asking about. Where the clubs disagree, and they do, this cache has Salah
at Trabzonspor and Robertson at Tottenham, the men are ordered by how much
football the cache has on them and the first is taken. And the whole name
run together is tried before anything else, because that is the only form
that tells Andrew Robertson from Alexander Robertson.

Thirty-six kilobytes of club list in the page put it over the size it is
allowed, which the data check said at once. The list is fetched once now
and the badges are painted in when it arrives, the same as the faces, so a
row is the same shape before the badge comes, after it comes, and if it
never does.

Every name and every club he listed has a check of its own, and three of
them check that the right man is found rather than merely a man.

## Badges and faces in the rest of the places

Clubs This Season on a player's page, the podium of the last tournament
played, the club on the overview's last-out line, and the best men named
on a tournament card and on a team on offer. A sweep looked for the rest:
walk every page, take each element's own text, and ask the badge list
whether it names a club. Nothing is bare now.

The badges also sit on the middle of the line rather than below it. The
negative margin they carried was tuned for a bare image and pushed them
two and a half pixels under the words they stand in.

Clubs This Season went five pixels over the box at three hundred and
twenty across, because the badge costs that column twenty-two pixels. It
is smaller under four hundred and thirty and stands down altogether under
three hundred and sixty, where four columns and a club name already fill
the line.

## Igor Thiago, and the limit of what is here

The cache files Brentford's striker as "Igor Nascimento Rodrigues" by his
full name and "Thiago" by his playing one, and the sheet calls him Igor
Thiago, which is neither: it is the first name of one and the whole of the
other. The two names crossed are keys now, which is a pattern worth having
because Brazilians are written that way often.

The rest of what Nikola listed is a different matter, and no rule will fix
it. Michele Marconi, Memphis Depay, Cristiano Ronaldo, Arya Yousefi,
Julien Lopez, Bart Ramselaar, Alireza Jahanbakhsh: none of them is in the
cache at all. It holds twenty-five thousand men from the leagues the other
project follows, which are Europe's, and PES holds the world. Iran, Japan,
Australia, Saudi Arabia, Brazil and the lower divisions of everywhere are
simply not in it.

Nothing here can reach API-Football to ask, so that gap stays until
somebody does ask it. The tool to do it should take the names the site
could not place, look up each one, and add what comes back to the shards.

## Asking the API for the rest

`tools/faces_fetch.py` takes a list of the names the site could not place,
one per line as the sheet writes them, asks API-Football about each, and
writes what comes back into faces/extra.json, which `tools/faces.py` folds
in on its next run.

It needs the key, which is Nikola's and does not belong in a file in the
repository, so it reads it from the environment. It remembers its misses
as well as its hits, so running it again with a longer list only spends a
call on what is new. And it gives up rather than guess: a search for Lopez
comes back forty strong, and unless one of them matches the name as
written, or the surname alone and only one of them does, nobody is
written down. The rule is the same one the whole lookup is built on.

## Air, and a line to stand on

Two things Nikola saw in Clubs This Season. The badge was printed hard
against the club's name, and the count was printed hard against the medal
it belongs to, so "2x" and the circle read as one word. Both have a little
air now.

And in the tournaments the badge sat seven pixels to the right of the
player positions printed under it. The cause was the spacer that keeps a
badgeless club's name in line with the rest: it was in every row, and the
row's gap counted it, so the rows that did have a badge were pushed along
by exactly that gap. It exists only where it is needed now, and the badge
starts where FW, MF, DF and GK start.

The best men on a tournament card have their faces too. The card was
drawing them and nothing was painting them in, because that one call site
asked for badges and forgot the faces.

## The API, at last

The hosts are allowed and the key is in ~/.apifootball_key, outside the
repository with nothing but the owner able to read it. The account is on
the Pro plan: seven and a half thousand calls a day.

The first thing that got checked was the one thing never checked before:
the photographs themselves. They come from media.api-sports.io when the
site is live and nothing here could reach that server, so everything
around them had been proved and they had not. They arrive, twenty of
twenty, and the page puts them where it should.

Then the seven men who were missing. All seven found, and finding them
taught the matcher three things.

A search returns everybody whose name contains the word, so each answer
is scored on how well it fits and one is taken only if it fits better
than the rest. Nobody is taken on a tie, because a wrong face is worse
than none.

The right man is rarely written the way the sheet writes him. Alireza
Jahanbakhsh is filed as "A. Jahanbakhsh" with the surname "Jahanbakhsh
Jirandeh", so matching has to allow an initial for a first name and a
surname that is the first of several words.

And a common surname comes back over several pages. Julien Lopez was on
the second page of a thousand Lopezes, a hundred and eighty of whom tie
with him on every rule. What settles it is that his first name is spelt
exactly as asked and no other man's is: Julián is one letter away and is
not the same name. Where nobody is spelt exactly, the nearest spelling
wins only if it is clearly nearer than the next.

`tools/faces_fetch.py` does clubs as well, with --clubs: it finds the id,
fetches the badge, saves it as WebP beside the others and adds the name
to crests/index.txt, so a new team in the sheet needs nothing else run
afterwards.

## Reading the sheet itself (December 31)

The published sheet became readable from here once `docs.google.com` and
`googleusercontent.com` were allowed, and that changes how the holes in the
pictures get found. Until now Nikola reported them one at a time, from a row
on the site with a blank where a face or a badge should be. Now the whole
sheet is read at once:

    python3 -I tools/unplaced.py      # every name in all 35 tabs
    node tools/unplaced.mjs           # which of them the site cannot show

`unplaced.py` walks every tab of every season, the legacy tabs and the ad hoc
one, and writes `tools/sheet_names.json`: every footballer named, with the
club he is named beside and the season he was named in. Reading the tabs by
column name is the only safe way, because a tournaments tab repeats its
header for every tournament in it, and a date row read with the previous
block's columns turns into a club called "14.10.2025."

`unplaced.mjs` then opens the real page with the real badge index and the
real face shards and asks the page's own `crestSrc()` and `faceId()` about
all of them. Nothing is reimplemented: an earlier Python copy of the lookup
reported Atlético de Madrid as missing a badge it has had all along, because
the copy did not drop the words the page drops.

What that found, and what was done with it:

- 1,889 men and 377 clubs are named in the sheet.
- 612 men had no photograph and 102 clubs no badge.
- `tools/faces_fetch.py` placed 504 of the men in 783 calls.
- The same tool's `--clubs` mode, written for this, placed 86 of the clubs.
  It needed two corrections. It was taking a club's women's team or its
  under-19s when the men's side was not in the answers, so West Bromwich
  Albion wore the badge of West Bromwich Albion W; `wrong_side()` now
  refuses any answer marked W, II, B, U-something, Res. or Women unless
  that is what was asked for. And a long name found nothing at all,
  because the API holds "Rennes" where the sheet says "Stade Rennais FC",
  so `club_terms()` tries the name, then its first two words, then its
  longest word.
- Seventeen clubs still would not come out of a search, and the loose
  "nearest spelling" rule turned them into nonsense: Inter Milan matched
  Inter de Minas and Grêmio matched a Portuguese side called
  Portalegrense. Those were deleted, badge files and all. Each of the
  seventeen was then looked up on its own, the candidates printed, and the
  right one chosen by eye from the API's own answer: Wolverhampton
  Wanderers is "Wolves" (39), West Bromwich Albion is "West Brom" (60),
  Kasımpaşa is 1004 and answers only to a search for "pasa", the United
  States are 2384 and answer to no search at all.
- `tools/faces_squads.py` is new, and it is the one that does the work a
  name search cannot. A search for "Adrián" or "Arthur" or "Claudio Bravo"
  comes back with hundreds of answers and no way to choose, so the fetch
  tool rightly refuses. But the sheet says the club and the season, and a
  club's squad in a season is thirty men: inside it the name is usually
  unique. That found 57 more, Claudio Bravo at Betis among them. It asks
  for the squad of the season the row is from, because the current squad
  only found ten of them: the rest had moved on years ago. The league year
  is a year ahead of the API's season, since the league runs September to
  August.
- One more thing was quietly losing faces. A key that more than eight men
  share is thrown away, which is right for a crowd and wrong for a man
  looked up by hand: the cache holds eleven Adriáns, so the Adrián fetched
  on purpose went in the bin with them. The exact spelling the sheet uses
  is now pinned and survives the cull. Only that spelling, never a bare
  surname taken from it, so pinning Claudio Bravo cannot take another
  Bravo's face.

Where it now stands: every one of the 377 clubs has its badge, and 1,834 of
the 1,889 men have their photograph. The 55 left are names no evidence
settles, mostly one-word Brazilian and Spanish names at clubs whose squad
for that season the API does not hold. They are listed in
`tools/unplaced_men.txt`, name, club and season, for whenever there is
something better to go on. Nobody is guessed at: a wrong face is worse than
none, which is what the first Alisson taught.

## Where the pictures go (December 31, evening)

Nikola went through the site and said, place by place, where a photograph
or a badge helps and where it is noise. The rule that came out of it: a
picture earns its place by saying something the words do not, and it has to
be big enough to be seen.

- The reigning champion sits midway between the fading line above him and
  the live strip below: 26 above and 52 below read as belonging to the line.
- The live strip names three men and now shows them: the leader with the
  gold ring the champion wears, the two footballers with the plain one.
- A competitor shown small is a circle with his own photograph in it, with
  his kit colour as the ring, and the colour alone where there is no
  photograph. That is `crewDot()`, and it is used in the ladder, the squad
  box, the season table, the history cards, the all-time table and the four
  record cards. The colour alone told you who was who only if you had
  learnt the colours.
- The season's player on the history card used to be whoever had the most
  goals and assists, called "top performer". It is the man at the top of
  that season's eleven now, which is already worked out and is the better
  answer.
- The scorers table carries a photograph for the top three only, at 44px,
  and no club badges at all. Every row carrying a face had turned the table
  into a column of thumbnails in which the top of it did not stand out.
- The list under the Best XI pitch carries no pictures: the pitch above it
  is the picture, and repeating the faces beside the numbers made the list
  a second graphic rather than the reading of it.
- Tournament cards show every club's badge, bigger, and no footballers'
  faces: four to a line at eighteen pixels they were decoration. (Badges
  were briefly shown for the podium only; Nikola asked for all of them
  back, which is right, since a badge is how a club is recognised.)
- A player's own page shows a badge for the three clubs he won most with.

### Alignment, measured rather than looked at

Several of these were reported one at a time as "the badge is a bit low" or
"the rows do not line up", so there is a check group for it now:
`node tools/check.mjs pics`. On every page it asks two questions of every
picture on the site:

- does it sit on the middle of the words it stands with (within 2.5px)?
- does a column of names read down one edge, whatever is in the cells?

Writing it turned up three real faults and taught two things about
measuring. A picture beside a name with a club under it belongs on the
middle of the pair, not of the first line, so the comparison is against the
whole block. And a picture at the head of a cell is not where the name
starts: measuring to it reported every column with photographs in its first
rows as ragged when it was not. The real faults: the scorers' names were
indented by the photograph on three rows and not on the rest, the spacer
meant to fix that was an inline box in front of a block and so took a line
to itself and moved nothing (padding does the job), and the Team of the
Season block was left with 76px of nothing under the pitch once the table
beside it grew.

At 360px and under the strip and the clubs table give up their pictures
rather than their words. `.sb-pic.on` is what the page sets when a
photograph arrives, so the rule that takes it away has to be as particular.

`node tools/shot.mjs <page> [width]` is new: it serves the repository, puts
the stand-in sheet behind it and writes a full-height picture of a page to
/tmp. Chromium will not go through this workspace's proxy, so the real
sheet cannot be reached from a browser here; the stand-in fills the page
instead, which is what makes a picture worth looking at.

## The pictures keep themselves now (December 31, late)

Two things were still true at this point: the repository carried 1,886
badges for a sheet that names 377 clubs, and every new footballer still had
to be noticed by eye and reported. Both are fixed by the same pair of
changes, and neither would be safe without the other.

`.github/workflows/pictures.yml` runs daily. It reads the sheet, opens the
real page and asks its own lookups which of the names it cannot show, asks
API-Football for those, rebuilds the shards, prunes, runs the checks and
commits only if something changed. It needs one secret, API_FOOTBALL_KEY,
under Settings > Secrets and variables > Actions; without it the job stops
at the first fetch and says so, having changed nothing.

`tools/prune.py` keeps what the site actually resolves to and removes the
rest: 1,528 badges went, 3.8MB of them, and `tools/faces.py --write --only
tools/sheet_names.json` cut the name shards from 75,000 keys to 3,172, which
is 1.4MB down to 56KB. The git history still holds all of it; nothing here
rewrites history.

Pruning taught one thing worth writing down. The page finds a badge by the
club's name, and failing that by any word no other club uses. Thin the index
and that second rule changes under you: "Real Sociedad B" had been finding
its badge through the word "sociedad", and lost it the moment "real" stopped
being ambiguous enough to be ignored. So every club the sheet names now has
an entry of its own, written from what it resolved to before anything was
removed. The fallback is left for names the sheet has not seen yet.

One more fix, from Nikola noticing Pascal Groß had no face when the file
plainly had him: the service worker served the name shards from its cupboard
first. They are a hundred bytes each and they change whenever a new man
turns up, so a man added in the morning had no photograph until the second
visit after it. They are asked for first now, cupboard second.

## The player of a season, and 53KB out of the page (December 31, night)

Nikola: the player of the season should be the captain of that season's
eleven, the man at the top of it by the same reading that picks the eleven.
It used to be whoever had the most goals and assists, which is a different
question and usually a different man. Over the real sheet the two answers
agree in none of the eight seasons.

The eleven was only ever worked out on the way to drawing a pitch, so there
was no way to ask who was top of it without one. `elevenOf(TOURS, SCORERS)`
is that computation on its own; `buildTOTS` draws what it returns. It also
remembers who played each man, so the card still reads "Alisson (Peđa)".

A past season has to be worked out rather than read off a tab, so
`tryLivePOTS` loads each season's tournaments and performances and runs
them through the same machine. That is what `seasonData(year, quiet)` is
for: the season pages already fetched and cached exactly this.

`node tools/pots.mjs` prints both answers for every season off the real
sheet, which is the only way to tell them apart: the stand-in sheet serves
one season's data for every year, so the checks cannot.

Two other things came out of this.

A page-weight check failed at 443KB against a 440KB limit, and the honest
fix was not to shave comments. The seven game plans were 53KB of
index.html, an eighth of it, and only the Tactics page reads them: every
visitor was paying for them on every visit. They are in `tactics.js` beside
the page now, deferred, and cached with the shell. The page is 390KB.

They are written with a helper, `P()`, that belongs to the tactics module
and is private to it, so the file hands back a function that takes the
helper rather than a bare array: `window.TACTICS_PLANS(P)`. The module asks
for them when the page is first opened, and says so plainly if the file
never arrived. `tools/check_data.py` and `tools/verify_plan.py` read the
plans from there now.

And Sergio Ramos had no photograph because the API files him as "Sergio
Ramos García" while the sheet writes "Sergio Ramos", and the key forms went
from the whole name to an initial and a surname with nothing in between.
First name plus each later word is a key now, which is how a sheet writes a
man whose legal name carries a second surname.

## A face that is the wrong man (January 1)

Nikola found Alexis Sánchez without a photograph. He had one: an Argentine
of the same name, whose picture is a grey placeholder. That is the one fault
nothing on this site could catch. A missing face is visible; a wrong face
looks exactly like a right one, and only somebody who knows the player can
tell.

Where the sheet names a country rather than a club, though, the man's
nationality is a fact, and the API knows it. So:

- `tools/faces_fetch.py` now reads the club column and, when it holds a
  country, prefers candidates of that nationality. It had no way to choose
  between two men called Alexis Sánchez.
- `node tools/nationality.mjs && python3 -I tools/nationality.py` checks
  what is already there: 232 of the 1,889 men are named for a country, and
  it asks the API what passport each one's id carries. 35 disagreed. Eleven
  were the API spelling a country its own way (Korea Republic, Côte
  d'Ivoire). Of the rest, sixteen were plainly the wrong man: Arturo Vidal
  as a Spaniard, Paolo Guerrero as a Spaniard, Jorginho as a Portuguese,
  Joel Campbell as a Scot. `--fix` forgets them and the fetch, which checks
  nationality now, finds them again properly.
- Eight are dual nationals, born in one country and playing for another:
  Luca Zidane, Tahith Chong, Riechedly Bazoer, Niko Sigur and the rest. Each
  was checked by hand and is listed in DUAL, so the question is not asked
  about them again.

One of my own fixes caused a fault of exactly this kind on the way. Sergio
Ramos was missing because the API files him as "Sergio Ramos García" and
there was no key between the whole name and an initial, so I added first
name plus each later word. That made "Luis Alberto Suárez Díaz" answer to
"luisdiaz", and Luis Díaz wore Luis Suárez's face. The key is first name
plus the FIRST surname only now. A second surname is not a surname of its
own.

Also: the live strip is one cell to a row below 430px, which is what lets
all three keep both a face and a full name; and the space between a picture
and the words beside it is a third of the picture everywhere, which
`check.mjs pics` now measures along with the centring and the column edges.

## Rows that know their place (January 1)

A tournament row is a placing, a badge, a club, its stars, who played it and
what it paid, and they were laid out on their baselines. A 26px badge moves
the baseline of the line it sits in and nothing else in the row moves with
it, so the six parts drifted apart. The row gives every part the badge's
height and centres it: `.tr-line` for the club's line, and the placing and
the points as flex boxes of the same height.

The four men under a tournament's result are four lines now, one each, in
three columns: position, name, rating. Run together they wrapped wherever
the width happened to end, three and one in one card and two and two in the
next. The position column is the width of the badge above it, so they hang
under it.

In Top Performances and in Clubs This Season, everything from fourth place
down is the tail of the list and now reads as one: shorter rows, smaller
type, quieter colour. Height alone had left the tail as loud as the top.

And in Latest Result the badge stands on the middle of the club's name with
room between them, rather than on its baseline 4px away, where an 18px
badge and a 14px name read as one smudged word.

## One page a season (January 1)

The season being played had three pages: Current Season held the table, the
race and the performances, Tournaments held the results and the ad hoc
table, Best XI held the eleven. Every season before it had one page with
most of the same things on it under different headings, and a visitor had
to know which of the three held what.

There is one season page now and every season uses it, the one being played
included. `#season`, `#tournaments` and `#bestxi` all lead to it, so a
bookmark or a link somebody sent still arrives somewhere sensible. The menu
is eight items instead of ten.

What that took:

- The live renderers each take the season they are drawing rather than
  reaching for the one being played: `renderRace(list, who, target,
  loaded)`, `renderLatest(from, target)`, `renderUpcoming(from, target)`,
  and `loadAdHoc(into, monthId, sectionId)`.
- `buildTOTS` writes the list of the eleven beside whichever pitch it drew,
  `<target>-list`, instead of into one fixed id. The season pages never had
  that list; they do now.
- `renderStandings` no longer doubles as the place where the live load puts
  its rows: `setCurrentStandings` holds them for the front page and the
  drawing happens on whichever season page asks.
- The tournament filters belonged to a page with one season in it. They are
  `SP_FILTER` over whatever season is open, and both are menus now, which
  are big enough to hit with a thumb; the row of chips was 19px tall.
- The front page draws the eleven itself. It used to copy the pitch off the
  Best XI page, and that page is gone.
- A season page shows what that season has: the latest result and the race
  once there is something to draw, still to play when anything is
  scheduled, the ad hoc table only for the season it belongs to.

The front page gained what people actually open it for: the latest result,
what is still to play, the season race and the ad hoc table, each a block
of its own. Last out is gone from the board, where it was a line at the
foot of the table and the smallest thing on the page. The leader in the
live strip opens his page, like every other name on the site.

History is the seasons that are over: the one being played is the first
item in the menu and the whole of the front page, so it was in three places
at once.

Two faults found on the way: the keeper's name hung five pixels past the
touchline on the board, because the rows are placed as a percentage of a
pitch whose circles and names are a fixed size; and at 320 across the four
men under a tournament could not fit "Gianluigi Donnarumma" on one line, so
there the name wraps under its position.

## What was lying around (January 1)

A sweep of what is actually committed:

- `tools/__pycache__`, ten compiled Python files. Gone, and ignored now.
- `tools/crest_map.txt`, a second copy of `crests/index.txt` written by
  four different tools and read by none. The page fetches the index; the
  copy was left from when the map was pasted into the page by hand. The
  four tools stopped writing it.
- Three scripts that cannot run again: `rewid.py`, `run2.py` and
  `runwin.py` read screenshots from an upload folder that no longer exists
  and need OpenCV. `audit_window.py` and `build3.py` looked unused by the
  same sweep but still run against the repository's own files, so they
  stayed.
- The working notes the picture tools write (`sheet_names.json`,
  `used.json`, `nationality.json`) are out of the repository and ignored:
  they are rebuilt on every run and a committed copy only goes stale.
  `unplaced_men.txt` and `unplaced_clubs.txt` stay, because they are the
  record of who still has no picture.

One thing that looks like junk and is not: `pics/` is 77MB of photographs
straight off people's phones, one of them 7MB. Nobody downloads them: the
gallery serves `thumbs/`, 2.3MB of 600px WebP for the whole grid, and the
original is only fetched when somebody taps a tile to see it full size.

A caution for the next sweep: the check that found the unused files looks
for each filename mentioned somewhere else, and `tools/flick-433_avg.json`
is named nowhere because the name is built from a plan's id. It was deleted
and `check_data.py` stopped on the spot, which is the check earning its
keep. Nothing here is deleted without running the checks after.

## The front page as a board of blocks, and what the checks learned

Everything on the front page is now one block in `.ov-board`: the last
tournament, the table, the eleven, the seasons, the crew, the next
tournament, the race, the ad hoc table and the rest of the league. One
heading stands over all of them and the separate big headings are gone.
The board packs dense, because a block with nothing to say hides itself,
and an empty seventh of a row beside the crew is exactly the hole
somebody notices. The checks now expect eight blocks or more rather than
the five the page had when it was written.

Four things the checks caught on the way and three that were real:

- `.honours` no longer forces one height on every card. A season with
  nobody down as player of the season leaves the line out altogether, so
  its card is simply shorter; held at one height it showed a hole instead.
  The check was rewritten to match: a card names a champion, and names a
  player of the season with a label where there is one.
- `.latest-cat` came after the `cat-` colours in the sheet and, naming one
  class like them, painted every category pill grey. Spelling both classes
  gives each pill its colour back and the gold one the contrast it wants.
- The race is drawn twice over now, on the front page and on the season
  page. Both charts carried `id="race-tip"`, so pointing at the season
  chart drew its tooltip onto the front page's picture. Each chart keeps
  its own numbers on the `<svg>` itself and its own `.race-tip` layer.
- The fourth was the check's own timing: it measured a name at the end of
  a line, the faces below finished loading, the chart moved eight pixels
  and the click landed on the next man down. It waits for the chart and
  then for the page to settle.

`shot.mjs` lost its `season`, `tourns` and `bestxi` entries, which pointed
at three pages that no longer exist; `season` now opens the current season
through `showSeason`.

## The nightly picture job, first run

It fell over on the flags, and the log was worth keeping:

    FileNotFoundError: [Errno 2] No such file or directory: 'rsvg-convert'

A GitHub runner has no librsvg on it. The workflow installs `librsvg2-bin`
now and `cairosvg` beside it, and `flags.py` tries one and then the other
before it gives up with a message naming both.

Two more things that run showed:

- `flags.py --write` redrew all seventy flags every night: seventy
  downloads and seventy conversions for countries that have not changed a
  thing. A flag already on disk at 128x96 is left alone, and the index and
  `nations.txt` are still rewritten from every country found, so the
  lookups stay complete. `--force` draws them all again.
- A key that has been regenerated still answers, with an error in the body
  and an empty list of countries, and the tool printed "but no flag"
  seventy times and finished as though all was well. Worse, it then wrote
  an empty `nations.txt`. It now stops before the loop and says the key is
  wrong or spent. That is how the committed `nations.txt` came to be
  emptied once while testing, and why the check suite is run after this
  tool and not only before it.

## What the first two real runs of the job taught

`faces.py` reads the game's cached API data from the other repository, and
a runner has only this one checked out, so it stopped at once:

    the other project is not here, so there are no ids to read

`ttny` is public, so the job now checks out `data/cache` from it, shallow
and without blobs it does not need, and `TTNY_DIR` tells the tools where it
landed. `crests.py`, `faces.py` and `flags.py` all read that variable and
fall back to the sibling folder, which is where it is on a machine with
both repositories cloned side by side.

And one that would have been a nightly annoyance forever: every run
rewrote sixty-six shards without changing a single face. The candidate
list for a shared name is ordered by how much football each man has
played, and men with the same weight kept the order of a Python set, which
differs in every process. Sorted ids, and the id as the tie-break, make the
shards byte for byte reproducible: run `faces.py --write` twice and nothing
changes the second time. That ordering matters, by the way, since the page
takes the first man when no club matches.

One more thing the runner found: six of the browser tools imported
Playwright from `/opt/npm-tools`, the path it sits at on the machine this
was written on, while the checks themselves read `PLAYWRIGHT_PATH`. The job
installs Playwright somewhere else, so `check.mjs` got as far as loading
`clipping.mjs` and stopped. All of them read the variable now and keep the
old path as the fallback.

And the same shape of problem once more, one step later: the checks serve
Papaparse to the page in place of the CDN copy, out of a `work/` folder
beside this repository that exists on no other machine. `PAPA_PATH` says
where it is, the job npm installs it next to Playwright, and the old path
stays as the fallback. The rule this job keeps teaching: anything the
tools read from outside the repository needs a variable, because the
runner has nothing but the repository.

`verify_plan.py` was the last one: it opened `match_logs.json`,
`<plan>_avg.json` and `kickoff.json` by absolute path, so on a runner all
five plans failed to re-derive and `check_data.py` failed with them. It
reads them from beside itself now. Several older one-off scripts
(`audit_window.py`, `bands.py`, `build3.py`, `build4.py`,
`extract_draw.py`) still carry absolute paths; nothing in the job runs
them, and they are left as they are.

The one that came back: "and tapping one of those names opens that man"
failed on the runner with `Nino → #player-Peđa`. Nothing was wrong with
the page. The check scrolled a name into view, measured it, and clicked,
and on a slower machine the faces under the chart were still arriving, so
the chart moved a few pixels between the measurement and the click. The
thinnest of those targets is eighteen pixels tall, which is all it takes
to land on the next man down. It now waits until the label is found in
the same place twice running, and clicks the middle of the word rather
than the middle of the clear rectangle behind it, which on the longest
line is forty pixels above the word.

## All of it in English, and what the real sheet showed

The stand-in sheet is tidier than the league's. `shot.mjs` takes
`SHEET_DIR`, a folder of `<gid>.csv`, and `FACES=1`, and photographs the
site with the real thing in it. Things only that showed:

- Full Serbian months in the scoring and early-season tables, seven
  tournaments with Serbian names, and dates written 11.07.2027. Months go
  through `trMonth`, dates through `enDate`, names through `TR`.
- The scoring table headed its first payout "Scoring", the heading over
  three columns, where the column is the title.
- The ad hoc table has five columns, not four, so "even" is asked for by
  name and not guessed from the number of columns.

The squad block is folded into the points race on the front page, which
loses its race chart; the season pages lose their ad hoc table. History
cards are one height with every line level, and carry `data-level` so the
sweep for holes lets them end early.

All-time gains the team of all time and six top tens, from every season
that has its tournaments written down. They load when the page is opened.
Goals and assists are counted from the performances tab, which lists the
performances worth listing and not every goal.

Tournament cards stay one size. They were packed like bricks for an hour
and the check said no: Nikola asked for the even grid long ago.

The player of the season is named alone: several competitors play the same
footballer in a season. And the latest result is on the front page only;
the season page has every tournament further down, newest first.

The crew's circles show a head cut for the purpose, `players/<name>-head.webp`,
not the middle of the wide photograph. `tools/avatars.py` holds where each
head is and makes them; a new man needs his line there.

A man's own page is about everything he has played, not this season: his
eleven and the same six top tens, by the same `tensOf` and
`buildTOTS` the all-time page uses, with only his teams in them. The menu
runs seasons (this one, then history, then all-time), people, tools,
pictures. Photographs in the top three performances are 72px and badges of
a man's top three clubs 64px, which is all the files hold.

Every man shown as himself is one size, `--face`: 72px, 56 at 820 and
under. That is the live strip, the reigning champion, the squad on the
board, the men to pick from in a draw (and only there, not in what is
drawn), and the top three, the records and the top tens
on the all-time page (badges stop at 64, which is all the files hold). The two cards over a season are words only. A man with no
photograph wears his initial. Ranked lists of clubs or footballers stop at
ten; only the elevens are longer.

The club beside a footballer is the one he did most of that very thing
with: most points in the elevens and the footballers, most goals in the
goals, most assists in the assists, most of both in the third list. On a
competitor's page only that competitor's teams count.

`faces/pins.json` is who a man is at one club: name, club, API id. It is
for namesakes and for men the cache never had, whom the first initial and
surname used to hand somebody else's face. `tools/faces.py` lays it over
everything it works out, so the nightly rebuild keeps it, and
`check_data.py` fails if it does not. Badges were checked against the API
too, all 376: eight were another club's (Botafogo wore Rio Ave, Red Star
Belgrade the one from Paris), and are right in `crests/index.txt`. Do not
run `tools/crests.py --write` over that without checking them again.

Two men of one name are kept apart by club in `NAMESAKES`, and one club
under two spellings is joined by its badge in `clubOne`. A B side is not
its club.

### A season is not a calendar year

Every tournament read for the all-time page carries `season`, the tab it
came from. The first version of "Most Won in One Season" read the year off
the date, and a season runs from September to September, so it was wrong.
Ask `t.season`, never the date.

On a phone the tournament cards are as tall as what is in them: equal
height is for cards that stand beside each other. A season shows its last
twelve and a button for the rest. `findBuild` holds the numbers behind
"Look anyone up"; they were added up again from the sheet, team by team.

### Names are addresses, and nothing is asked of anybody else

`#who-<name>` and `#team-<name>` open the finder on him or it; `flink` and
`tlink` write them. A man who shares his name carries his club after a
slash. The finder, the head to head and the owners of the competitions show
the competitors without their photographs, which was asked for.

The fonts are in `fonts/` and PapaParse is in `vendor/`. Until they were,
the screenshots taken here were drawn in substitute letters, because this
workspace cannot reach Google. They are the real ones now.

`players/<name>-tone.webp` is the photograph at fifty-six pixels, and the
page reads the man's colour from it. `tools/avatars.py` makes it beside
the head. The old seasons are asked for once however many parts want them,
five seconds after the page or when the history is opened.

Fredoka has no č, ć or đ, so every browser drew them in another letter.
`tools/fredoka_sr.py` builds them out of the font's own parts into
`fonts/fredoka-sr.woff2`.

Look at 820 pixels as well as 390 and 1280. A tablet used to get a
phone's tables with the columns gone and one squad card to a line; the
columns now go at 680.
