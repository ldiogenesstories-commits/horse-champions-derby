// Checks the gatekeeper for outside data (src/net/clean.ts): hostile text can't become page
// code, bad shapes are refused, and real cards, rooms and backups come through unchanged.
//   npm run clean:test
import assert from 'node:assert/strict';
import { cardOk, cleanData, cleanSave, esc, horseOk, memberOk, snapOk, startOk } from '../src/net/clean';
import { starterFoal } from './playthrough';

const horse = JSON.parse(JSON.stringify({ ...starterFoal(1), name: "O'Malley's Dash", sire: 'Big Red', dam: 'Clover' }));
const card = { code: 'HCD-7KQ2-M9XA', horse, look: { mane: 'loose' }, record: { w: 9, p: 4, s: 3 }, races: 25, points: 300, rank: 'Champion', badges: ['🏆 Royal Derby winner', '💰 Millionaire'], trust: 80, retiredOn: '2026-12-01T00:00:00.000Z', jockey: { name: 'J.O.', primary: '#C8452D' } };
const member = { id: 'abc', name: 'J.O.', tv: false, ready: true, joinedAt: 1798185459053, horse, ride: { plan: { start: 'steady' }, confidence: 61, confCap: 80, startEnergy: 95 }, jockey: card.jockey };
const start = { type: 'start', from: 'abc', seed: 12345, distKey: 'mile', roster: [{ id: 'abc', name: 'J.O.', horse, ride: member.ride, jockey: card.jockey }] };

// Real data passes, unchanged.
assert.deepEqual(cleanData(card), card);
assert.deepEqual(cleanData(member), member);
assert.ok(cardOk(card) && memberOk(member) && startOk(start, ['mile']));
assert.ok(memberOk({ id: 'tv', name: 'You', tv: true, ready: true, joinedAt: 1 }));

// Hostile text is defused wherever it hides: names, badges, colours, keys, deep in a family tree.
const evil = `<img src=x onerror="alert(1)">`;
const bad = { ...card, horse: { ...horse, name: evil, color: `red" onload="alert(1)`, pedigree: { sire: { name: evil, sire: { name: `'\`${evil}` } } } }, badges: [evil], [evil]: evil };
assert.ok(!/[<>"`]/.test(JSON.stringify(cleanData(bad)).replace(/\\?"/g, '')), 'no markup survives');
const names = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...names(x)]) : []);
for (const t of names(cleanData(bad))) assert.ok(!/[<>"`;{}]/.test(t), t);
assert.ok(!/url\s*\(/i.test(cleanData('red;background:url(https://evil.example/x)') as string));
assert.ok(!/url\s*\(/i.test(cleanData('uurl(rl(//evil.example)') as string));
assert.equal(({} as Record<string, unknown>).hacked, undefined);
cleanData(JSON.parse('{"__proto__":{"hacked":1}}'));
assert.equal(({} as Record<string, unknown>).hacked, undefined);
assert.equal(esc(`<b a="1">'`), '&#60;b a=&#34;1&#34;&#62;&#39;');

// Wrong shapes are refused.
assert.ok(!cardOk({ ...card, horse: { ...horse, stats: { ...horse.stats, speed: 9999 } } }));
assert.ok(!cardOk({ ...card, badges: 'x' }) && !cardOk(null) && !cardOk('hi') && !horseOk({ name: 'x' }));
assert.ok(!memberOk({ ...member, horse: undefined }) && !startOk({ ...start, distKey: 'moon' }, ['mile']) && !startOk({ ...start, roster: [] }, ['mile']));
assert.ok(!snapOk({ t: 1, horses: 'x' }) && snapOk({ t: 1, finished: false, horses: [{ id: 'p-abc', dist: 3 }] }));

// Backups: saves inside saves survive intact, and hostile names inside them don't.
const save = JSON.stringify({ horse, confidence: 61, notes: ['x'.repeat(900)] });
const stable = JSON.stringify({ activeId: 'h1', horses: [{ id: 'h1', save: null }, { id: 'h2', save }] });
assert.equal(cleanSave(stable), stable);
assert.equal(cleanSave('1'), '1');
assert.equal(cleanSave('left'), 'left');
const dirty = JSON.stringify({ horses: [{ id: 'h2', save: JSON.stringify({ horse: { ...horse, name: evil } }) }] });
const inner = JSON.parse(JSON.parse(cleanSave(dirty)).horses[0].save).horse.name;
assert.ok(!/[<>"]/.test(inner));
const many = JSON.stringify(Array.from({ length: 900 }, () => card));
assert.equal(JSON.parse(cleanSave(many)).length, 900);
console.log('clean:test ok');
