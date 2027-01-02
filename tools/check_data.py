"""Everything that checks the data behind the game plans, in one command.

check.mjs checks the site as a visitor meets it. This checks what is written
into it: that the page still says what the rules say, man by man and setting
by setting, from the readings up.

    python3 -I check_data.py

Like check.mjs it writes nothing. verify_plan.py is a separate re-derivation
of the same model and is run here rather than reimplemented.
"""
import importlib.util, io, json, os, re, subprocess, sys

D = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, D)
import settings as S
import styles as STY

PAGE = os.path.join(os.path.dirname(D), 'index.html')
# The seven game plans moved out of the page and into tactics.js beside
# it: 53KB that only the tactics page reads. Anything here that reads a
# plan reads that file now.
PLANS_FILE = os.path.join(os.path.dirname(D), 'tactics.js')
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


def check_pics(ok):
    """The gallery's listing is a fact about the repository, so it is kept
    in the repository. If a picture is added and tools/mkpics.py is not
    run, the page shows every picture but that one and nobody notices."""
    root = os.path.dirname(D)
    pics = os.path.join(root, "pics")
    names = sorted(n for n in os.listdir(pics)
                   if n.lower().endswith((".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"))
                   and not n.startswith(".")) if os.path.isdir(pics) else []
    listed = []
    path = os.path.join(root, "pics.txt")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            listed = [l.strip() for l in f if l.strip()]
    missing = [n for n in names if n not in listed]
    extra = [n for n in listed if n not in names]
    thumbs = os.path.join(root, "thumbs")
    have = set(os.listdir(thumbs)) if os.path.isdir(thumbs) else set()
    nothumb = [n for n in names if os.path.splitext(n)[0] + ".webp" not in have]
    spare = [n for n in sorted(have)
             if n.endswith(".webp")
             and n[:-5] not in {os.path.splitext(x)[0] for x in names}]
    ok("every picture has a thumbnail and no thumbnail is spare",
       bool(names) and not nothumb and not spare,
       f"{len(have)} thumbs, {len(names)} pictures"
       + (f", missing {nothumb[:3]}" if nothumb else "")
       + (f", spare {spare[:3]}" if spare else ""))
    ok("pics.txt lists every picture in the folder and no others",
       bool(names) and not missing and not extra,
       f"{len(listed)} listed, {len(names)} on disk"
       + (f", missing {missing[:3]}" if missing else "")
       + (f", gone {extra[:3]}" if extra else ""))


def check_pins(ok):
    """faces/pins.json says who a man is at one club. tools/faces.py has to
    have put every one of them where the page looks, or the night rebuilds
    the lookup without them and a namesake's face comes back."""
    root = os.path.join(D, '..')
    read = lambda *p: io.open(os.path.join(root, *p), encoding='utf-8').read().strip()
    spec = importlib.util.spec_from_file_location("faces_tool", os.path.join(D, "faces.py"))
    tool = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tool)
    crest = {}
    for f in ("index.txt", "nations.txt"):
        for row in read("crests", f).split(";"):
            crest.setdefault(*row.split("|", 1))
    bad, n = [], 0
    for man, at in json.loads(read("faces", "pins.json")).items():
        key = tool.page_keys(man)[0]
        shard = os.path.join(root, "faces", key[:2] + ".txt")
        rows = dict(r.split("|", 1) for r in read("faces", key[:2] + ".txt").split(";")) if os.path.exists(shard) else {}
        pairs = rows.get(key, "").split(",")
        for club, pid in at.items():
            n += 1
            cid = crest.get(tool.club_key(club))
            first = next((p for p in pairs if p.endswith(":%s" % cid)), None)
            if not cid or first != "%s:%s" % (pid, cid):
                bad.append("%s, %s" % (man, club))
    ok("every photograph settled by hand is the one the page finds", n > 0 and not bad,
       "%d pinned%s" % (n, "" if not bad else ", lost: %s" % bad[:4]))


def check_people(ok):
    """Every man the file names has to be a man the file knows. A champion
    in the roll of honour, a face in the photos, a colour in the kits: each
    of those is a nickname typed by hand, and a nickname typed one letter
    wrong gives a grey kit, no photo and a link that lands on the squad
    instead of on him. The all-time table and the squad between them are
    the list of who there is."""
    t = io.open(os.path.join(D, '..', 'index.html'), encoding='utf-8').read()

    def block(start, open_ch, close_ch):
        i = t.index(start)
        j = t.index(open_ch, i)
        d = 0
        for k in range(j, len(t)):
            if t[k] == open_ch:
                d += 1
            elif t[k] == close_ch:
                d -= 1
                if d == 0:
                    return t[j:k + 1]
        return ''

    def unesc(s):
        return re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m.group(1), 16)), s)

    vecna = block('const VECNA', '{', '}')
    squad = block('const SQUAD', '[', ']')
    known = set(map(unesc, re.findall(r'name:\s*"([^"]+)"', vecna)))
    known |= set(map(unesc, re.findall(r'nick:\s*"([^"]+)"', squad)))

    honours = block('const HONOURS', '[', ']')
    champs = set(map(unesc, re.findall(r'champ:\s*"([^"]+)"', honours))) - {'?', ''}
    img = set(map(unesc, re.findall(r'"([^"]+)"\s*:', block('const IMG', '{', '}'))))
    kits = set(map(unesc, re.findall(r'"([^"]+)"\s*:', block('const KITS', '{', '}'))))

    ok('every champion in the roll of honour is a man the site knows',
       champs <= known, ', '.join(sorted(champs - known)))
    ok('every face in the photos belongs to one of them',
       img <= known, ', '.join(sorted(img - known)))
    ok('and so does every kit colour',
       kits <= known, ', '.join(sorted(kits - known)))


def check_manifest(ok):
    """The installed app's own card: the shortcuts a long press on the icon
    offers, and whether it is allowed to turn. Every shortcut has to lead
    somewhere the page actually routes, or a long press offers a way in that
    opens the front page instead. Locking it to portrait was costing the
    all-time table, which on a phone held sideways shows every season at
    once without a sideways scroll."""
    man = json.load(io.open(os.path.join(D, '..', 'manifest.webmanifest'), encoding='utf-8'))
    t = io.open(os.path.join(D, '..', 'index.html'), encoding='utf-8').read()
    keys = set(re.findall(r'(\w+)\s*:\s*"(?:p-[\w-]+|[\w-]+-page)"', t[t.index('const PAGE_OF'):t.index('const PAGE_OF') + 400]))
    # The season being played is a season page rather than a page of its
    # own, so the router takes these three by hand rather than from PAGE_OF.
    keys |= {'season', 'tournaments', 'bestxi'}
    bad = []
    for s in man.get('shortcuts', []):
        u = s.get('url', '')
        if not u.startswith('./#') or u[3:].split('/')[0] not in keys:
            bad.append(s.get('short_name') or u)
    ok('every shortcut on the installed app leads to a page', not bad, ', '.join(bad))
    ok('and the app may be turned sideways', man.get('orientation') != 'portrait-primary',
       str(man.get('orientation')))


def check_painter(ok):
    """The picture of the group draw is the thing that gets passed around,
    and it was painting each badge in the club's own pair straight out of
    the pool. A club's own pair is chosen to look like the club, not to be
    read. The page has gone through clubKit for a while, which keeps the
    pair while it is readable and otherwise keeps the colour everybody
    knows the club by and takes the ink that can be read on it; the
    painter has to go the same way."""
    t = io.open(os.path.join(D, '..', 'index.html'), encoding='utf-8').read()
    i = t.index('function paintGroups')
    body = t[i:i + 6000]
    raw = re.findall(r'fillStyle\s*=\s*tm\.(?:bg|fg)', body)
    ok('the picture of the draw inks its badges the way the page does',
       not raw and 'clubKit(' in body, ', '.join(raw[:3]))
    # and the group list on the page itself, which was doing the same thing
    markup = re.findall(r'background:\$\{t\.bg\}|color:\$\{t\.fg\}', t)
    ok('and so does the group list on the page', not markup, ', '.join(markup[:2]))


def check_years(ok):
    """A year typed into the markup is right until it is not, and nothing
    tells you the day it stops being right: the footer read "2017 to 2027"
    and the line over the logo said ten seasons when the roll of honour had
    eleven. The founding year is the one that never moves. Scripts, styles
    and comments are not markup; a points value like 2000 is not a year,
    so only 2017 and later count."""
    t = io.open(os.path.join(D, '..', 'index.html'), encoding='utf-8').read()
    m = re.sub(r'<script\b[\s\S]*?</script>', '', t)
    m = re.sub(r'<style\b[\s\S]*?</style>', '', m)
    m = re.sub(r'<!--[\s\S]*?-->', '', m)
    found = []
    for g in re.finditer(r'\b20(?:1[7-9]|[2-9][0-9])\b', m):
        if g.group(0) == '2017':
            continue
        a = max(0, g.start() - 50)
        found.append(' '.join(m[a:g.end() + 20].split())[-60:])
    ok('no year but the founding one is typed into the markup',
       not found, ' ;; '.join(found[:2]))


def main():
    t = io.open(PLANS_FILE, encoding='utf-8').read()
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

    print('\nthe stylesheet')
    css = ''.join(re.findall(r'<style>(.*?)</style>', t, re.S))
    rest = t.replace(css, '')
    names = sorted(set(re.findall(r'\.([A-Za-z][A-Za-z0-9_-]*)', css)))

    def reachable(n):
        """Can anything on the site ever carry this class? A name written out
           in the markup or the code obviously can. So can one the code joins
           together, 'p'+place or `bd-m${i}` or "cat-"+code, which a plain
           search for the whole name does not see: those cost an hour once by
           nearly having live rules deleted under them."""
        if re.search(r'\b' + re.escape(n) + r'\b', rest):
            return True
        for cut in range(len(n) - 1, 0, -1):
            stem, tail = n[:cut], n[cut:]
            # A joined class is a stem plus something short the code works
            # out: 'p'+place, `bd-m${i}`, "cat-"+code. Allowing any stem at
            # all would let a single letter followed by a quote match
            # somewhere in half a megabyte and call every dead rule live,
            # which is exactly what it did until this line was written.
            if len(tail) > 2 and not stem.endswith('-'):
                continue
            if re.search(re.escape(stem) + r'["\'`+$]', rest):
                return True
        return False

    dead = set(n for n in names if not reachable(n))
    doomed = []
    for m in re.finditer(r'([^{}@]+)\{([^{}]*)\}', css):
        sel = m.group(1).strip()
        if not sel or sel.startswith('@'):
            continue
        parts = [x.strip() for x in sel.split(',')]
        cls = [set(re.findall(r'\.([A-Za-z][A-Za-z0-9_-]*)', x)) for x in parts]
        # It used to ask that every class of every part of the selector be
        # dead, which let a whole family through: '.scorer .lab' is a rule
        # about nothing once nothing is a .scorer, however alive .lab is.
        # One dead class anywhere in a part is enough to condemn it.
        if any(c & dead for c in cls):
            doomed.append(sel + ' [' + ','.join(sorted(set().union(*cls) & dead)) + ']')
    ok('no rule that can never apply', not doomed, '; '.join(doomed[:3]))

    # And the other direction: code nothing can reach. A function whose name
    # appears once in the whole file is its own declaration and nothing else.
    js = ''.join(re.findall(r'<script>(.*?)</script>', t, re.S))
    fns = set(re.findall(r'\bfunction\s+([A-Za-z_$][\w$]*)\s*\(', js))
    fns |= set(re.findall(r'\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*'
                          r'(?:async\s*)?(?:function\b|\([^)]*\)\s*=>)', js))
    orphan = [n for n in sorted(fns)
              if len(re.findall(r'\b' + re.escape(n) + r'\b', t)) <= 1]
    ok('no function nothing can call', not orphan, ', '.join(orphan[:4]))

    # Two functions of one name in one scope is checked by check.mjs, with
    # a real parser: counting braces here called three innocent pairs guilty
    # because it could not see that they sit in scopes of their own.

    # An id written into the markup more than once: getElementById returns the
    # first, so the rest are unreachable by every normal means.
    ids = re.findall(r'\sid="([A-Za-z][\w-]*)"', t)
    dupe = sorted(set(i for i in ids if ids.count(i) > 1))
    ok('no id is used twice in the markup', not dupe, ', '.join(dupe[:4]))

    print('\nwhat the page weighs')
    heavy = []
    for folder, cap in (("players", 160), ("thumbs", 300)):
        d = os.path.join(os.path.dirname(D), folder)
        if not os.path.isdir(d):
            continue
        for n in sorted(os.listdir(d)):
            f = os.path.join(d, n)
            kb = os.path.getsize(f) / 1024
            if kb > cap:
                heavy.append("%s/%s %dKB" % (folder, n, kb))
    ok("no picture the page loads by itself is oversized", not heavy,
       "; ".join(heavy[:3]))

    # The page is fetched afresh every time anybody opens the site, because
    # it is the app and a change published has to arrive at once. Anything
    # inside it is paid for on every visit; anything beside it is paid for
    # once. Ninety kilobytes of pictures used to be inside it.
    root = os.path.dirname(D)
    page_kb = os.path.getsize(os.path.join(root, 'index.html')) / 1024
    inline = re.findall(r'data:image/[a-z+]+;base64,([A-Za-z0-9+/=]+)', 
                        io.open(os.path.join(root, 'index.html'), encoding='utf-8').read())
    inline_kb = sum(len(b) for b in inline) / 1024
    ok("the page itself stays under 440KB", page_kb < 440, "%dKB" % page_kb)
    ok("and carries no more than a few KB of pictures inside it",
       inline_kb < 8, "%.1fKB in %d inline images" % (inline_kb, len(inline)))

    # Nikola does not write with em dashes and neither does the site. A
    # lone dash standing for a value the sheet has not got is another
    # thing: that is a mark in a table, not a sentence, and it is marked
    # out by standing alone between tags or inside its own quotes.
    html = io.open(os.path.join(D, '..', 'index.html'), encoding='utf-8').read()
    EDGE = set('>"\'`<')
    prose = []
    for m in re.finditer(r'\\u2014|\u2014', html):
        before = html[m.start() - 1] if m.start() else ''
        after = html[m.end()] if m.end() < len(html) else ''
        if before in EDGE and after in EDGE:
            continue
        prose.append(' '.join(html[max(0, m.start() - 45):m.end() + 45].split())[:70])
    ok('no em dash anywhere the site is writing a sentence', not prose,
       ' ;; '.join(prose[:3]))

    print('\nyears')
    check_years(ok)

    print('\nthe picture of the draw')
    check_painter(ok)

    print('\nthe installed app')
    check_manifest(ok)

    print('\nwho the file names')
    check_people(ok)
    check_pins(ok)

    print('\nthe gallery')
    check_pics(ok)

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
