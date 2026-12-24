"""Everything that checks the data behind the game plans, in one command.

check.mjs checks the site as a visitor meets it. This checks what is written
into it: that the page still says what the rules say, man by man and setting
by setting, from the readings up.

    python3 -I check_data.py

Like check.mjs it writes nothing. verify_plan.py is a separate re-derivation
of the same model and is run here rather than reimplemented.
"""
import io, json, os, re, subprocess, sys

D = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, D)
import settings as S
import styles as STY

PAGE = os.path.join(os.path.dirname(D), 'index.html')
DERIVED = ('riera-a', 'ferguson-2008', 'flick-433', 'enrique-433', 'paunovic-srb')
WORD = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five',
        6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten'}

fails = [0]


def ok(name, good, detail=''):
    print('  %s  %s%s' % ('ok  ' if good else 'FAIL', name, ('  ' + detail) if detail else ''))
    if not good:
        fails[0] += 1


def blocks(t):
    out = {}
    for m in re.finditer(r"\{id:'([a-z0-9-]+)'", t):
        i, d = m.start(), 0
        for j in range(i, len(t)):
            if t[j] == '{':
                d += 1
            elif t[j] == '}':
                d -= 1
                if d == 0:
                    out[m.group(1)] = t[i:j + 1]
                    break
    return out


def main():
    t = io.open(PAGE, encoding='utf-8').read()
    logs = json.load(open(os.path.join(D, 'match_logs.json')))
    raws = json.load(open(os.path.join(D, 'plan_raw.json')))
    blk = blocks(t)

    print('\nthe page against the rules')
    bad = 0
    for pid in DERIVED:
        a = S.agg(logs[pid]['matches'])
        want = dict(S.settings(a))
        want.update(S.advanced(a, raws[pid]))
        got = dict(re.findall(r"\['([A-Za-z0-9 .]+)','([^']*)'", blk[pid]))
        for k, v in want.items():
            if str(got.get(k)) != str(v):
                bad += 1
                print('      %s %s: page %r, rule %r' % (pid, k, got.get(k), v))
    ok('all fourteen settings agree with the rules', bad == 0)

    bad = 0
    for pid in DERIVED:
        st = STY.of_plan(raws[pid]['players'])
        for p in raws[pid]['players']:
            if "P('%s','%s'" % (p['name'], st[p['name']]) not in blk[pid]:
                bad += 1
    ok('every playing style is the one the rules give', bad == 0)

    bad = 0
    for pid in DERIVED:
        for p in raws[pid]['players']:
            row = "P('%s','" % p['name']
            i = blk[pid].find(row)
            if i < 0:
                bad += 1
                continue
            line = blk[pid][i:blk[pid].index(')', i)]
            for k in ('kick', 'att', 'def'):
                if "['%s',%d,%d]" % (p[k][0], p[k][1], p[k][2]) not in line:
                    bad += 1
    ok('every badge is where the derivation puts it', bad == 0)

    print('\nthe windows')
    bad = 0
    for pid in DERIVED:
        ms = logs[pid]['matches']
        ok_len = len(ms) == 10
        avg = json.load(open(os.path.join(D, '%s_avg.json' % pid)))
        dates = set(x['d'] for x in avg)
        full = all(sum(1 for x in avg if x['d'] == m['d']) == 11 for m in ms)
        if not (ok_len and dates == set(m['d'] for m in ms) and full):
            bad += 1
            print('      %s: %d matches, %d read, eleven each: %s'
                  % (pid, len(ms), len(dates), full))
    ok('ten matches a window, eleven readings each', bad == 0)

    bad = 0
    import collections
    for pid in DERIVED:
        n = collections.Counter(m['form'] for m in logs[pid]['matches'])[raws[pid]['shape']]
        said = WORD[n] + ' of the ten' if n < 10 else 'All ten'
        w = re.search(r"window:'([^']*)'", blk[pid]).group(1)
        if said.lower() not in w.lower():
            bad += 1
            print('      %s should say %r' % (pid, said))
    ok('each window says how many matches its shape rests on', bad == 0)

    print('\nthe page itself')
    ids = list(blk)
    missing = []
    for pid in ids:
        for f in ('author', 'coach', 'label', 'preset', 'fluid', 'updated', 'window',
                  'source', 'summary', 'stats', 'players', 'att', 'def', 'adv', 'subs', 'play'):
            if f + ':' not in blk[pid]:
                missing.append('%s/%s' % (pid, f))
    ok('every plan has every field', not missing, ', '.join(missing[:4]))
    ok('every plan has eleven rows',
       all(blk[p].count('P(') == 11 for p in ids), '%d plans' % len(ids))

    print('\nan independent re-derivation')
    for pid in DERIVED:
        r = subprocess.run([sys.executable, '-I', os.path.join(D, 'verify_plan.py'), pid],
                           capture_output=True, text=True, cwd=D)
        m = re.search(r'mismatches: (\d+)', r.stdout)
        ok('verify_plan agrees on %s' % pid, bool(m) and m.group(1) == '0',
           (m.group(0) if m else r.stdout.strip()[-60:]))

    print('\n%d failing' % fails[0])
    return 1 if fails[0] else 0


if __name__ == '__main__':
    sys.exit(main())
