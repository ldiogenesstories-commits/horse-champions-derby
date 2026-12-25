// Rare coat genes: odds, climbing chances, matching visitors, and safety with made-up data.
import { breedFoal, visitingPartners } from '../src/career/breeding';
import { makeFoal } from '../src/sim/field';
import { carriedPatterns, giveHiddenPattern, hiddenPatterns, matchingVisitor, patternGenes, patternOdds, patternOf, type PatternId, type PatternMisses } from '../src/sim/coatGenes';
import { cardOk } from '../src/net/clean';
import type { HorseDef } from '../src/sim/types';

let failed = 0;
const check = (ok: boolean, msg: string): void => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) failed++; };
const pct = (n: number, N: number): string => `${((100 * n) / N).toFixed(1)}%`;
const base = (name: string, hidden?: PatternId, worn?: PatternId): HorseDef => {
  const h: HorseDef = { id: name, number: 0, name, color: '#888', stats: { speed: 70, stamina: 70, accel: 70, guts: 70, gate: 70, agility: 70 }, style: 'mid', fire: 0.5, boldness: 60, need: 'social', coat: 'bay', marking: 'none', sex: 'mare' };
  if (worn) h.pattern = worn;
  if (hidden) giveHiddenPattern(h, hidden);
  return h;
};
const N = 8000;
const rate = (a: HorseDef, b: HorseDef, id: PatternId, misses: PatternMisses = {}): number => { let n = 0; for (let i = 0; i < N; i++) if (patternOf(breedFoal(a, b, 'F', 500 + i, false, {}, misses)) === id) n++; return n / N; };

const A = base('A', 'snowcap'), B = base('B', 'snowcap');
check(patternOf(A) === null && hiddenPatterns(A)[0] === 'snowcap', 'a carrier hides its coat');
for (const [m, want] of [[0, 0.25], [1, 0.5], [2, 1], [5, 1]]) { const r = rate(A, B, 'snowcap', { snowcap: m }); check(Math.abs(r - want) < 0.02, `two carriers after ${m} misses: ${want * 100}% (got ${(100 * r).toFixed(1)}%)`); }
check(rate(A, base('C'), 'snowcap', { snowcap: 5 }) === 0, 'one carrier never shows it, whatever the misses');
check(rate(A, base('C', 'marble'), 'snowcap') === 0, 'two different coats never show');
check(Math.abs(rate(base('W', undefined, 'snowcap'), B, 'snowcap') - 0.5) < 0.02, 'a horse wearing it with a carrier: 50%');
check(rate(base('W', undefined, 'snowcap'), base('X', undefined, 'snowcap'), 'snowcap') === 1, 'both wearing it: certain');

// Foals that miss: genes come from the parents, never a hidden matching pair
let carry = 0, miss = 0, bad = 0;
for (let i = 0; i < N; i++) { const f = breedFoal(A, B, 'F', 500 + i); if (patternOf(f)) { if (patternGenes(f)[0] !== patternGenes(f)[1]) bad++; continue; } miss++; const g = f.genes?.pattern; if (g && g[0] && g[0] === g[1]) bad++; if (carriedPatterns(f).includes('snowcap')) carry++; }
check(!bad && Math.abs(carry / miss - 2 / 3) < 0.03, `a foal that misses still carries it 2 times in 3 (got ${pct(carry, miss)})`);
const two = base('T', 'snowcap'); giveHiddenPattern(two, 'marble');
const both = patternOdds(two, { ...two }, { snowcap: 5, marble: 5 });
check(both.length === 2 && Math.abs(both.reduce((t, o) => t + o.p, 0) - 1) < 1e-9, 'two shared coats never add up past 100%');

// Natural carriers
let nat = 0, rnd = 0, vis = 0, prem = 0;
for (let i = 0; i < N; i++) { if (carriedPatterns(breedFoal(base('P'), base('Q'), 'F', i)).length) nat++; if (carriedPatterns(makeFoal(i)).length) rnd++; }
for (let i = 0; i < 3000; i++) { const v = visitingPartners(i, 'mare'); vis += v.slice(0, 3).filter((p) => carriedPatterns(p.horse).length).length; prem += carriedPatterns(v[3].horse).length ? 1 : 0; }
check(Math.abs(nat / N - 0.08) < 0.015 && Math.abs(rnd / N - 0.08) < 0.015, `natural carriers ~8% (bred ${pct(nat, N)}, random ${pct(rnd, N)})`);
check(Math.abs(vis / 9000 - 0.08) < 0.015 && Math.abs(prem / 3000 - 0.35) < 0.03, `visitors carry ~8%, premier ~35% (got ${pct(vis, 9000)}, ${pct(prem, 3000)})`);

// Matching visitor
let first = 0, later = 0;
for (let i = 0; i < 2000; i++) { if (matchingVisitor(A, `HCD-${i}`, 25) === 'snowcap') first++; if (matchingVisitor({ ...A, foals: 1 }, `HCD-${i}`, 25)) later++; }
check(first === 2000, 'a match always visits for the first foal');
check(Math.abs(later / 2000 - 0.5) < 0.05, `then about half the time (got ${pct(later, 2000)})`);
check(matchingVisitor({ ...A, foals: 1 }, 'X', 9) === matchingVisitor({ ...A, foals: 1 }, 'X', 9), 'leaving and coming back does not change the visitors');
check(matchingVisitor(base('N'), 'X', 9) === null, 'no carrier, no match');
let free = 0;
for (let i = 0; i < 500; i++) if (visitingPartners(i, 'stallion', 'marble').slice(0, 3).some((v) => carriedPatterns(v.horse).includes('marble'))) free++;
check(free === 500, `the match is always one of the free visitors (${free}/500)`);

// Made-up data on a shared card
for (const evil of ['constructor', '__proto__', 'hacked', 7, {}]) {
  const h = { ...base('E'), pattern: evil, genes: { coat: ['bay', 'bay'], marking: ['none', 'none'], pattern: [evil, evil] } } as unknown as HorseDef;
  if (patternOf(h) || carriedPatterns(h).length) check(false, `made-up coat ${String(evil)} accepted`);
}
const odd = { ...base('E'), genes: { coat: ['bay', 'bay'], marking: ['none', 'none'], pattern: 'snowcap' } } as unknown as HorseDef;
check(!carriedPatterns(odd).length && cardOk({ horse: A, record: { w: 1, p: 1, s: 1 }, rank: 'Star', badges: [] }), 'made-up coats on a card are ignored, real ones pass');
check(JSON.stringify(breedFoal(A, B, 'F', 9)) === JSON.stringify(breedFoal(A, B, 'F', 9)), 'same seed, same foal');
const plain = (h: HorseDef): string => { const { genes: _g, pattern: _p, ...r } = h; return JSON.stringify(r); };
check(plain(breedFoal(A, B, 'F', 9)) === plain(breedFoal(base('A'), base('B'), 'F', 9)), 'coats never change abilities');

console.log(failed ? `\n${failed} FAILED` : '\nAll coat checks passed');
process.exit(failed ? 1 : 0);
