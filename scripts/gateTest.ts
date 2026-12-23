// Headless check on the hand-played race start: how much does each break grade and the
// stride rhythm move the results, compared with leaving it to the auto jockey?
import { Race } from '../src/sim/race';
import { PLAYER_HORSE, makeField } from '../src/sim/field';
import { DISTANCES } from '../src/sim/track';
import { breakWindow, type BreakGrade } from '../src/sim/gateBreak';
import type { StartPlan } from '../src/sim/types';

const N = Number(process.argv[2] ?? 600);
const cases: [string, BreakGrade | null, number][] = [
  ['auto start', null, 0], ['perfect + stride', 'perfect', 1], ['perfect', 'perfect', 0], ['good + stride', 'good', 1],
  ['good', 'good', 0], ['ok', 'ok', 0], ['late', 'late', 0], ['early', 'early', 0], ['auto + stride', null, 1],
];
const start = (process.argv[3] ?? 'steady') as StartPlan;
console.log(`Start plan: ${start}. Windows by Gate Skill:`, [40, 60, 90].map((g) => { const w = breakWindow({ ...PLAYER_HORSE, stats: { ...PLAYER_HORSE.stats, gate: g } }, start); return `${g}: ${w.perfect.toFixed(2)}/${w.good.toFixed(2)}/${w.ok.toFixed(2)}s`; }).join('  '));
for (const [name, d] of Object.entries(DISTANCES)) {
  console.log(`\n${name.toUpperCase()} ${d} m`);
  for (const [label, grade, stride] of cases) {
    let win = 0, top3 = 0;
    for (let r = 0; r < N; r++) {
      const race = new Race(makeField(1000 + r, PLAYER_HORSE, { start, track: 'stalk', close: 'early', lane: 'rail' }, true), 5000 + r, undefined, d);
      const p = race.player!;
      // Same auto riding in every case; only the start is played.
      p.auto = false;
      if (grade) race.playBreak(p.def.id, grade);
      if (stride) race.playStride(p.def.id, stride);
      p.auto = true;
      for (let g = 0; !race.finished && g < 18000; g++) race.step();
      if (p.place === 1) win++;
      if (p.place <= 3) top3++;
    }
    console.log(`  ${label.padEnd(18)} win ${((100 * win) / N).toFixed(1).padStart(5)}%  top 3 ${((100 * top3) / N).toFixed(1).padStart(5)}%`);
  }
}
