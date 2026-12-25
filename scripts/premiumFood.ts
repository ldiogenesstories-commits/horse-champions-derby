// Is premium training food fair? Plays whole careers with and without one premium food
// EVERY week (the most the weekly limit allows) and compares win rates.
//   npx tsx scripts/premiumFood.ts <foalsPerArc>
import { playCareer, starterFoal, type Skill, type Strategy } from './playthrough';
import type { Arc } from '../src/sim/arc';

const N = Number(process.argv[2] ?? 100);
const PLAYERS: [string, Strategy, Skill][] = [
  ['New, races straight through', 'racer', 'new'],
  ['Average', 'average', 'decent'],
  ['Well played: grinds', 'grinder', 'skilled'],
  ['Well played: trains first', 'maxer', 'skilled'],
];
const FOODS: [string, { drill?: number; week?: number } | undefined][] = [
  ['none', undefined], ['Golden Oats +50%', { drill: 0.5 }], ['Molasses +60%', { drill: 0.6 }], ['Peanut Brittle +15% week', { week: 0.15 }],
];
for (const [label, strat, skill] of PLAYERS) {
  let base: number[][] = [];
  for (const [food, premium] of FOODS) {
    // One row per career: [wins, late wins, late races, races, best stat total].
    const rows: number[][] = [];
    for (const arc of ['early', 'steady', 'late'] as Arc[]) for (let i = 0; i < N; i++) {
      const r = playCareer(starterFoal(500 + i, arc), strat, 'x', 7000 + i, { skill, premium });
      const late = r.places.filter((p, k) => k >= 17 && !p.big);
      rows.push([r.w, late.filter((p) => p.place === 1).length, late.length, r.races, r.bestTotal]);
    }
    if (!premium) base = rows;
    const sum = (k: number, a = rows) => a.reduce((t, r) => t + r[k], 0);
    const all = (a: number[][]) => (100 * sum(0, a)) / sum(3, a), late = (a: number[][]) => (100 * sum(1, a)) / sum(2, a);
    // Standard error of the change in overall win rate, career by career.
    const d = rows.map((r, j) => (100 * r[0]) / r[3] - (100 * base[j][0]) / base[j][3]);
    const m = d.reduce((a, b) => a + b, 0) / d.length, se = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / d.length / d.length);
    const sg = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}`;
    console.log(`${label.padEnd(28)} ${food.padEnd(26)} all races ${all(rows).toFixed(1)}%${premium ? ` (${sg(m)} ± ${(1.96 * se).toFixed(1)})` : ''} · late races ${late(rows).toFixed(1)}%${premium ? ` (${sg(late(rows) - late(base))})` : ''} · best stats ${(sum(4) / rows.length).toFixed(0)}`);
  }
}
