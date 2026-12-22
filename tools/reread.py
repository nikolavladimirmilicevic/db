"""Read every average-positions graphic again and compare with what is stored.

The page claims a shape for fifty matches. Until now that claim could only be
re-tested for the two windows that happen to have a run script, and one of
those lists half its graphics. This walks avg_sources.json instead, which
records which upload each stored reading came from, and puts every one of them
back through the current reader.

It writes NOTHING. No data file is opened for writing anywhere in here, so it
is safe to leave running: an earlier re-read overwrote a window with a partial
one while nobody was watching.

    python3 -I reread.py            every window
    python3 -I reread.py flick-433  one of them

With --dump it also writes what it read to /tmp/reread/<plan>.json, so the
derivation can be run against one instrument's numbers without touching the
stored windows. /tmp is scratch; nothing under the repo is written either way.
"""
import json, os, re, sys

D = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, D)
import avgpos4 as avgpos

U = '/mnt/user-data/uploads/'
TOL = 0.5          # points of the pitch; a grid position is about 2
DATES = set()
PIDS = ('riera-a', 'ferguson-2008', 'flick-433', 'enrique-433', 'paunovic-srb')


def find(stem):
    for ext in ('.png', '.jpg', '.jpeg', '.webp'):
        p = U + stem + '-image' + ext
        if os.path.exists(p):
            return p
    for f in sorted(os.listdir(U)):
        if f.startswith(stem):
            return U + f
    return None


def read_one(path, match, squad):
    """The reader's output for one graphic, as depth and width per player."""
    want = set(n for line in match['xi'] for n in line)
    r = avgpos.extract(path, want, match['xi'][0][0])
    gk = [p for p in r['dots'] if p['n'] == match['xi'][0][0]]
    if not gk:
        return None, 'goalkeeper not found'
    down = gk[0]['y'] < r['h'] / 2.0
    out = {}
    for p in r['dots']:
        if p['n'] is None:
            continue
        dep = (p['y'] / r['h'] * 100) if down else (100 - p['y'] / r['h'] * 100)
        wid = (100 - p['x'] / r['w'] * 100) if down else (p['x'] / r['w'] * 100)
        out[squad[p['n']]] = (round(dep, 1), round(wid, 1))
    return out, None


def main(only, dump=False, dates=()):
    global DATES
    DATES = set(dates)
    src = json.load(open(os.path.join(D, 'avg_sources.json')))
    logs = json.load(open(os.path.join(D, 'match_logs.json')))
    done = agree = differ = failed = nosrc = 0
    for pid in (only or PIDS):
        L = logs[pid]
        base = {int(k): v for k, v in L['squad'].items()}
        stored = {}
        for x in json.load(open(os.path.join(D, '%s_avg.json' % pid))):
            stored.setdefault(x['d'], {})[x['name']] = (x['dep'], x['wid'])
        have = src.get(pid, {})
        rows = []
        print('==', pid)
        for m in L['matches']:
            d = m['d']
            if DATES and d not in DATES:
                continue
            if d not in have:
                print('   %s  no source recorded' % d)
                nosrc += 1
                continue
            path = find(have[d][0])
            if not path:
                print('   %s  source %s not on disk' % (d, have[d][0]))
                failed += 1
                continue
            sq = {**base, **{int(k): v for k, v in m.get('sq', {}).items()}}
            fresh, err = read_one(path, m, sq)
            done += 1
            if err:
                print('   %s  %s' % (d, err))
                failed += 1
                continue
            for n, (dep, wid) in fresh.items():
                rows.append({'d': d, 'name': n, 'dep': dep, 'wid': wid})
            was = stored.get(d, {})
            worst, who = 0.0, None
            miss = [n for n in was if n not in fresh]
            for n, (dep, wid) in fresh.items():
                if n not in was:
                    miss.append(n)
                    continue
                e = max(abs(dep - was[n][0]), abs(wid - was[n][1]))
                if e > worst:
                    worst, who = e, n
            if miss:
                print('   %s  read %2d of %2d, no match for %s'
                      % (d, len(fresh), len(was), ', '.join(sorted(set(miss)))))
                differ += 1
            elif worst > TOL:
                print('   %s  %2d men, worst %.1f on %s' % (d, len(fresh), worst, who))
                differ += 1
            else:
                print('   %s  %2d men, worst %.1f' % (d, len(fresh), worst))
                agree += 1
        if dump:
            os.path.isdir('/tmp/reread') or os.makedirs('/tmp/reread')
            json.dump(rows, open('/tmp/reread/%s.json' % pid, 'w'), indent=0)
            print('   dumped %d readings to /tmp/reread/%s.json' % (len(rows), pid))
    print()
    print('re-read %d graphics: %d agree within %.1f, %d differ, %d failed; '
          '%d matches have no source recorded' % (done, agree, TOL, differ, failed, nosrc))


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('-')]
    isdate = re.compile(r'^\d{4}-\d{2}-\d{2}$').match
    main([a for a in args if not isdate(a)], '--dump' in sys.argv,
         [a for a in args if isdate(a)])
