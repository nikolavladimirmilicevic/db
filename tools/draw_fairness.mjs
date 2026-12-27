/* How even-handed is the group draw? Run it N times and count. Not a check:
   a study to read, because most of what it reports is forced by the pool
   rather than chosen by the solver, and only a reader can tell which.

     python3 tools/extract_draw.py && node tools/draw_fairness.mjs 2500

   About five draws a second, so 2500 is around seven minutes. */
import { CLUBS, NG, MIXED, solve, shapeOf } from './draw_core.mjs';
const N = Number(process.argv[2] || 20000);
const broke = { pots: 0, three: 0, twoPairs: 0, shape: 0, mixedCount: 0, nulls: 0 };
const byGroup = {}, together = {}, mixedIn = {};
let t0 = Date.now();
for (let k = 0; k < N; k++) {
  const g = solve();
  if (!g) { broke.nulls++; continue; }
  let mixed = 0;
  g.forEach((grp, gi) => {
    if (grp.map(t => t.pot).sort().join() !== '1,2,3,4') broke.pots++;
    const c = {}; for (const t of grp) c[t.nat] = (c[t.nat] || 0) + 1;
    const vals = Object.values(c).sort((a, b) => b - a);
    if (vals[0] >= 3) broke.three++;
    if (vals.filter(v => v === 2).length >= 2) broke.twoPairs++;
    const sh = vals.join('');
    if (sh === '1111') mixed++; else if (sh !== '211') broke.shape++;
    for (const t of grp) {
      (byGroup[t.name] = byGroup[t.name] || new Array(NG).fill(0))[gi]++;
      if (sh === '1111') mixedIn[t.name] = (mixedIn[t.name] || 0) + 1;
    }
    for (let a = 0; a < grp.length; a++) for (let b = a + 1; b < grp.length; b++)
      { const key = [grp[a].name, grp[b].name].sort().join('|');
        together[key] = (together[key] || 0) + 1; }
  });
  if (mixed !== MIXED) broke.mixedCount++;
}
const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log(N + ' draws in ' + secs + 's, rule breaks: ' + JSON.stringify(broke));
const names = CLUBS.map(c => c.name);
let worst = null;
for (const nm of names) {
  const c = byGroup[nm] || [], exp = N / NG;
  const dev = Math.max(...c.map(v => Math.abs(v - exp))) / exp;
  if (!worst || dev > worst.dev) worst = { nm, dev };
}
console.log('group letter: worst club ' + worst.nm + ' is ' + (worst.dev * 100).toFixed(1) + '% off even');
const mx = names.map(nm => [nm, (mixedIn[nm] || 0) / N]).sort((a, b) => a[1] - b[1]);
console.log('all-different group (even = 25%): least ' + mx[0][0] + ' ' + (mx[0][1] * 100).toFixed(1) +
            '%, most ' + mx[mx.length - 1][0] + ' ' + (mx[mx.length - 1][1] * 100).toFixed(1) + '%');
/* pairings, split by whether the two clubs share a country */
const byName = Object.fromEntries(CLUBS.map(c => [c.name, c]));
const rows = Object.entries(together).map(([k, v]) => {
  const [a, b] = k.split('|');
  return { k, p: v / N, same: byName[a].nat === byName[b].nat };
});
const all = new Set();
for (let i = 0; i < CLUBS.length; i++) for (let j = i + 1; j < CLUBS.length; j++)
  if (CLUBS[i].pot !== CLUBS[j].pot) all.add([CLUBS[i].name, CLUBS[j].name].sort().join('|'));
const never = [...all].filter(k => !together[k]);
const diff = rows.filter(r => !r.same).map(r => r.p).sort((a, b) => a - b);
const same = rows.filter(r => r.same).map(r => r.p).sort((a, b) => a - b);
const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
console.log('pairs of different countries: ' + diff.length + ', ' +
  (Math.min(...diff) * 100).toFixed(2) + '% to ' + (Math.max(...diff) * 100).toFixed(2) +
  '%, average ' + (avg(diff) * 100).toFixed(2) + '%');
console.log('pairs of the same country:    ' + same.length + ', ' +
  (Math.min(...same) * 100).toFixed(2) + '% to ' + (Math.max(...same) * 100).toFixed(2) +
  '%, average ' + (avg(same) * 100).toFixed(2) + '%');
console.log('pairs that can happen and never did: ' + never.length +
            (never.length ? '  ' + never.slice(0, 3).join(', ') : ''));
