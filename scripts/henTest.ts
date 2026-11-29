// Clementine's egg timeline: egg after 5 weeks, hatch 3 or 4 weeks later, one chick only.
import { NEW_HEN, henWeek, eggReady, hasEgg, hatch, weeksToHatch, type HenState } from '../src/sim/hen';

let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error('FAIL', m); } else console.log('ok  ', m); };

for (const [label, r] of [['short (3 wk)', 0.1], ['long (4 wk)', 0.9]] as const) {
  let s: HenState = NEW_HEN();
  let laidAt = 0; let readyAt = 0;
  for (let w = 1; w <= 20; w++) {
    const res = henWeek(s, () => r); s = res.state;
    if (res.event === 'laid') laidAt = w;
    if (res.event === 'ready') readyAt = w;
    if (w === 4) ok(!hasEgg(s), `${label}: no egg after 4 weeks`);
    if (readyAt) break;
  }
  ok(laidAt === 5, `${label}: egg laid on week 5 (got ${laidAt})`);
  ok(readyAt - laidAt === (r < 0.5 ? 3 : 4), `${label}: hatches ${r < 0.5 ? 3 : 4} weeks after laying (got ${readyAt - laidAt})`);
  ok(eggReady(s) && weeksToHatch(s) === 0, `${label}: ready to hatch`);
  // Waiting for the cinematic does not advance anything and gives no second event.
  const again = henWeek(s, () => r);
  ok(again.event === null && again.state.eggAge === s.eggAge, `${label}: waiting egg stays put`);
  s = hatch(s, 'Peep');
  ok(s.chick === 'Peep' && !hasEgg(s), `${label}: chick joins, egg gone`);
  for (let w = 0; w < 30; w++) { const r2 = henWeek(s); ok(r2.event === null, 'no second egg') ; s = r2.state; if (w > 1) break; }
  ok(s.chick === 'Peep', `${label}: still just one chick`);
}
// Random hatch times only ever 3 or 4.
const seen = new Set<number>();
for (let i = 0; i < 200; i++) { let s = NEW_HEN(); for (let w = 0; w < 5; w++) s = henWeek(s).state; seen.add(s.hatchIn); }
ok(seen.size === 2 && seen.has(3) && seen.has(4), 'hatch time is 3 or 4 weeks at random');
console.log(fails ? `${fails} FAILED` : 'all hen checks passed');
process.exit(fails ? 1 : 0);
