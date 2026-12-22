# -*- coding: utf-8 -*-
"""A playing style for every man, from what the window measured him doing.

Up to now the styles were the one thing on the page chosen by hand. They are
derived here instead, from the same three shapes as everything else: where a
man starts, how far he climbs with the ball and how far he drops without it,
and how far across the pitch he travels. The thresholds are stated once, here,
and applied to every plan.

The list of styles is the game's own. Where two would fit, the measurement
breaks the tie: a centre-back who steps up builds, one who does not destroys;
a winger who holds his column crosses, one who comes inside roams.
"""
FWD_BAND = 12          # a man at 12 or above is on the forward line
AMF_BAND = 20          # a man at 20 or above is playing off the front


def _span(p):
    rows = [p['kick'][1], p['att'][1], p['def'][1]]
    return max(rows) - min(rows)


def _infield(p):
    """How much nearer the middle he is with the ball, in columns."""
    return abs(p['kick'][2] - 51) - abs(p['att'][2] - 51)


def style(p, dline=6, wide=False, builder=None):
    """`dline` is the plan's Defensive Line, `wide` its Attacking Area, and
       `builder` the name of the centre-back the plan brings the ball out
       with, which is decided across the whole back line rather than man by
       man: see `of_plan` below."""
    role = p['kick'][0]
    krow, kcol = p['kick'][1], p['kick'][2]
    arow, drow = p['att'][1], p['def'][1]
    climb, drop = krow - arow, drow - krow
    inf = _infield(p)

    if role == 'GK':
        return 'Offensive Goalkeeper' if dline >= 6 else 'Defensive Goalkeeper'

    if role == 'CB':
        # One of them carries it out and the rest stop things. Which one is a
        # comparison across the back line, not a threshold: whoever stands
        # highest with the ball is the one bringing it.
        return 'Build Up' if p['name'] == builder else 'The Destroyer'

    if role in ('LB', 'RB'):
        if arow <= FWD_BAND:
            return 'Full-back Finisher'
        if climb >= 4:
            return 'Offensive Full-back'
        return 'Defensive Full-back'

    if role == 'DMF':
        if drop >= 4:
            return 'Anchor Man'
        if climb >= 3:
            return 'Box-to-Box'
        if abs(p['def'][2] - kcol) >= 20 or abs(p['att'][2] - kcol) >= 20:
            return 'Orchestrator'
        return 'The Destroyer'

    if role == 'CMF':
        if arow <= AMF_BAND and inf >= 8:
            return 'Creative Playmaker'
        if _span(p) >= 5:
            return 'Box-to-Box'
        return 'Orchestrator'

    if role == 'AMF':
        if arow <= FWD_BAND:
            return 'Hole Player'
        if abs(p['att'][2] - kcol) >= 20 or abs(p['def'][2] - kcol) >= 20:
            return 'Creative Playmaker'
        return 'Classic No. 10'

    if role in ('LMF', 'RMF'):
        # Coming inside is looked at before getting high, because a wide man
        # who ends up in the middle of the front line is not a winger however
        # far up he finishes.
        if inf >= 25:
            return 'Roaming Flank'
        if arow <= FWD_BAND:
            return 'Prolific Winger'
        return 'Cross Specialist' if wide else 'Roaming Flank'

    if role in ('LWF', 'RWF'):
        if inf >= 15:
            return 'Roaming Flank'
        return 'Cross Specialist' if wide else 'Prolific Winger'

    if role == 'SS':
        return 'Deep-Lying Forward' if drop >= 3 or climb <= 0 else 'Dummy Runner'

    if role == 'CF':
        # Dropping off WITH the ball is what makes a forward deep-lying.
        # Dropping without it is just defending, which every forward does.
        if arow > krow:
            return 'Deep-Lying Forward'
        if _span(p) == 0 and p['att'][2] == kcol == p['def'][2]:
            return 'Goal Poacher'
        if wide:
            return 'Target Man'
        return 'Fox in the Box'
    raise RuntimeError('no rule for ' + role)


def static_style(role, dline=6, wide=False):
    """For the two plans read off a Game Plan screen, where a man has one
       position and no movement at all to go on."""
    return {'GK': 'Offensive Goalkeeper' if dline >= 6 else 'Defensive Goalkeeper',
            'CB': 'The Destroyer', 'LB': 'Defensive Full-back', 'RB': 'Defensive Full-back',
            'DMF': 'Anchor Man', 'CMF': 'Box-to-Box', 'AMF': 'Classic No. 10',
            'LMF': 'Cross Specialist' if wide else 'Roaming Flank',
            'RMF': 'Cross Specialist' if wide else 'Roaming Flank',
            'LWF': 'Prolific Winger', 'RWF': 'Prolific Winger',
            'SS': 'Deep-Lying Forward', 'CF': 'Target Man' if wide else 'Goal Poacher'}[role]


def of_plan(players, dline=6, wide=False):
    """Every man of one plan at once, so the comparisons inside a line can be
       made. Returns name -> style."""
    # The one who carries it out is the one who stands highest with the ball;
    # where they stand level, which is usual, it is the one who drops least
    # without it, the other being the man left covering behind.
    # A style says how a man plays, so it is read off where he was MEASURED,
    # not off a badge that was pulled back a few rows to keep the formation
    # legal. Terzic is the case: he pushes from 33 to 25 with the ball, which
    # is an offensive full-back, but his badge sits at 30 because the shape
    # cannot hold two left midfielders. The badge is what you set on the
    # pitch, the style is what he does, and they are allowed to differ.
    def measured(p):
        if 'exact' not in p:
            return p
        q = dict(p)
        for k in ('kick', 'att', 'def'):
            q[k] = [p[k][0], int(round(p['exact'][k])), p[k][2]]
        return q
    pl = [measured(p) for p in players]
    cbs = [p for p in pl if p['kick'][0] == 'CB']
    builder = min(cbs, key=lambda p: (p['att'][1], p['def'][1]))['name'] if cbs else None
    return {p['name']: style(p, dline, wide, builder) for p in pl}
