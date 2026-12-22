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
    a = {k: g(k) for k in ('pos','pas','f3','f3a','box','rec','clr','sh','sha','tck','itc','cor')}
    a['lb'], a['lbt'] = frac('lb')
    a['crs'], a['crst'] = frac('crs')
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
    s['Containment Area'] = 'Centre' if a['crst'] / a['box'] < 0.9 else 'Wide'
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
    a2 = ('Attacking Full Backs' if climb
          else 'Hug the Touchline' if min(wide) <= 12 or max(wide) >= 90 else 'Off')
    d1 = 'Gegenpress' if a['rec'] >= 45 and a['clr'] < 25 else 'Counter Target'
    d2 = 'Swarm the Box' if a['sha'] >= 12 else 'Off'
    return {'Attacking 1': a1, 'Attacking 2': a2, 'Defensive 1': d1, 'Defensive 2': d2}
