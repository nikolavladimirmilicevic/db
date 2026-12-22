"""Every game plan setting, worked out of the ten matches behind the plan.

The rules are written here rather than chosen by eye, so the three derived
plans are decided the same way and a later window moves them by itself.
The names are the game's own, read off the Advanced Instructions menu and the
Preset Tactics screen; instructions.json holds the two advanced lists."""
import json, os, sys
D = os.path.dirname(os.path.abspath(__file__))


def agg(matches):
    def g(k):
        v = [m['st'][k] for m in matches if k in m['st']]
        return sum(v) / float(len(v))
    def frac(k):
        v = [m['st'][k] for m in matches if k in m['st']]
        n = float(len(v))
        return (sum(int(x.split('/')[0]) for x in v) / n,
                sum(int(x.split('/')[1]) for x in v) / n)
    KEYS = ('pos','pas','f3','f3a','box','rec','clr','sh','sha','tck','itc','cor','cora')
    a = {k: g(k) for k in KEYS}
    a['lb'], a['lbt'] = frac('lb')
    a['crs'], a['crst'] = frac('crs')
    # How many of the matches carry each field. Not every Sofascore page has
    # every figure, and averaging over whatever happens to be there hides it:
    # Flick's touches in the box come from eight of his ten.
    a['n'] = {k: sum(1 for m in matches if k in m['st']) for k in KEYS + ('lb', 'crs')}
    a['n_all'] = len(matches)
    # A ratio of two fields is taken only over the matches that carry BOTH,
    # or it compares an average of ten against an average of eight.
    both = [m for m in matches if 'crs' in m['st'] and 'box' in m['st']]
    if both:
        a['crst_vs_box'] = (sum(int(m['st']['crs'].split('/')[1]) for m in both)
                            / sum(m['st']['box'] for m in both))
    else:
        a['crst_vs_box'] = a['crst'] / a['box']
    return a


def settings(a):
    """The ten basic settings. Each one reads one or two figures and nothing
       else, so two plans with the same figures get the same setting."""
    clamp = lambda x: int(min(10, max(1, round(x))))
    s = {}
    s['Attacking Style'] = 'Possession Game' if a['pos'] >= 55 else 'Counter Attack'
    s['Build Up'] = 'Short-pass' if a['lbt'] / a['pas'] * 100 < 10 else 'Long-pass'
    s['Attacking Area'] = 'Centre' if a['crst'] / a['box'] < 0.9 else 'Wide'
    s['Positioning'] = 'Flexible'
    s['Support range'] = clamp(a['box'] / 5.0)
    s['Defensive Style'] = ('Frontline Pressure' if a['clr'] < 25 else 'All-out Defence')
    s['Containment Area'] = 'Centre' if a['crst_vs_box'] < 0.9 else 'Wide'
    s['Pressuring'] = 'Aggressive' if a['tck'] + a['itc'] >= 18 else 'Conservative'
    s['Defensive Line'] = clamp(10 - a['clr'] / 5.0)
    s['Compactness'] = clamp(10 - (a['sha'] - 6) / 2.0)
    return s


if __name__ == '__main__':
    L = json.load(open(os.path.join(D, 'match_logs.json')))
    for pid in ('riera-a', 'ferguson-2008', 'flick-433'):
        a = agg(L[pid]['matches']); s = settings(a)
        print('==', pid)
        print('   posed %.1f  pas %.0f  duge %.1f  centri %.1f  dodiri16 %.1f  povrati %.1f'
              '  izbac %.1f  sut_prot %.1f  start+presek %.1f'
              % (a['pos'], a['pas'], a['lbt'], a['crst'], a['box'], a['rec'], a['clr'],
                 a['sha'], a['tck'] + a['itc']))
        for k, v in s.items():
            print('   %-18s %s' % (k, v))


def plan_def(plan, name):
    return [p['def'] for p in plan['players'] if p['name'] == name][0]


def advanced(a, plan):
    """The four advanced slots, from the game's own two lists.

       Attacking 1: Tiki-Taka where the side keeps the ball and passes it
       short, Centring Targets where it attacks wide with two men up, Off
       otherwise. Attacking 2: Attacking Full Backs where both full-backs
       climb a line with the ball, Hug the Touchline where the kick-off puts
       its widest men outside column 12 or 90, Off otherwise. Defending 1:
       Gegenpress where the ball comes back high and fast, Counter Target
       where the side sits deep. Defending 2: Swarm the Box where it faces
       twelve shots or more a match, Off otherwise."""
    kick = {p['name']: p['kick'] for p in plan['players']}
    att = {p['name']: p['att'] for p in plan['players']}
    wide = [c for _, _, c in kick.values()]
    fb = [n for n, s in kick.items() if s[0] in ('LB', 'RB')]
    climb = fb and all(att[n][1] < kick[n][1] - 2 for n in fb)
    front = sum(1 for s in kick.values() if s[1] <= 12)
    a1 = ('Tiki-Taka' if a['lbt'] / a['pas'] * 100 < 10 and a['pos'] >= 55
          else 'Centring Targets' if a['crst'] / a['box'] >= 0.9 and front >= 2 else 'Off')
    # Read against what the game says each one does. Attacking Full Backs is
    # both full-backs surging forward, and the game adds that the wingers come
    # inside as they go, so it covers a shape where both things happen at
    # once. False Full Backs is a full-back leaving his touchline for the
    # middle without climbing. Hug the Touchline says the flank players stay
    # close to the touchline even when the ball is on the other side, so it
    # cannot be claimed for a side whose full-back comes inside.
    inside = [n for n, s in kick.items()
              if s[0] in ('LB', 'RB')
              and abs(att[n][2] - 51) <= abs(s[2] - 51) - 10]
    a2 = ('Attacking Full Backs' if climb
          else 'False Full Backs' if inside
          else 'Hug the Touchline' if min(wide) <= 12 or max(wide) >= 90 else 'Off')
    # The defending pair, read against what the game says each one does
    # rather than against whatever figure was nearest to hand.
    #
    # Counter Target is "certain forwards stay in the vicinity of the
    # opposition's box rather than dropping back", so it is claimed only for a
    # side whose forward measurably does not drop. Gegenpress is winning it
    # back at once with several men, which is recoveries high on clearances
    # low; the game adds that it demands a lot of stamina. Wing Back is wide
    # men dropping to cover, which the measurement shows directly. And Swarm
    # the Box is for "when the opponent is pushing forward up the wing", so it
    # goes on wing pressure, for which corners conceded is the only signal
    # these match pages carry, and not on shots conceded, which is a different
    # thing. Where fewer than two are evidenced the rest stay Off: a window
    # that shows nothing should not be made to recommend something.
    fwd_stays = any(s[0] in ('CF', 'SS') and plan_def(plan, n)[1] - s[1] <= 1
                    for n, s in kick.items())
    wide_drops = any(s[0] in ('LMF', 'RMF', 'LWF', 'RWF')
                     and plan_def(plan, n)[1] - s[1] >= 3
                     for n, s in kick.items())
    picked = []
    if a['rec'] >= 45 and a['clr'] < 25: picked.append('Gegenpress')
    if fwd_stays: picked.append('Counter Target')
    if wide_drops: picked.append('Wing Back')
    if a.get('cora', 0) >= 5: picked.append('Swarm the Box')
    picked += ['Off', 'Off']
    d1, d2 = picked[0], picked[1]
    return {'Attacking 1': a1, 'Attacking 2': a2, 'Defensive 1': d1, 'Defensive 2': d2}
