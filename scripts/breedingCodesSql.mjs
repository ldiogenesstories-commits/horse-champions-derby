// Runs the Supabase scripts in a real Postgres (PGlite) and checks the foal limits and one-use codes.
// npm i --no-save @electric-sql/pglite && node scripts/breedingCodesSql.mjs
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
let bad = 0;
const check = (ok, l) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${l}`); if (!ok) bad++; };
const q = async (s, p = []) => Object.values((await db.query(s, p)).rows[0] ?? {})[0];
await db.exec('create role anon; create role authenticated;');
await db.exec(readFileSync('supabase/cloud.sql', 'utf8'));
// A card from before this change, with 1 shared foal already.
await db.query(`insert into hcd_cards (code,data,foals) values ('HCD-AAAA-AAAA','{"code":"HCD-AAAA-AAAA"}',1)`);
const mig = readFileSync('supabase/breeding-codes.sql', 'utf8');
await db.exec(mig); await db.exec(mig);
await db.exec('set role anon');
const ME = 'owner-key-owner-key-1'; const YOU = 'other-key-other-key-2';
const sync = async (k, code, home = 0) => (await q('select cards_sync($1,$2)', [k, JSON.stringify([{ code, home }])]))[0];
const breed = (k, g, o) => q('select breed_claim($1,$2,$3)', [k, g, o]);
check((await q(`select card_get('HCD-AAAA-AAAA')`)).sharedLeft === 3, 'old card keeps its code and count');
const put = async (c) => { await q('select card_put($1,$2)', [c, JSON.stringify({ code: c })]); return sync(ME, c); };
await put('HCD-BBBB-BBBB');
check(!(await sync(YOU, 'HCD-BBBB-BBBB')), 'someone else can\'t claim or see the new code');
let code = 'HCD-BBBB-BBBB';
for (let i = 0; i < 4; i++) {
  const r = await breed(YOU, [code], []);
  const next = (await sync(ME, 'HCD-BBBB-BBBB')).share;
  check(r.ok && next !== code && /^HCD-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/.test(next), `friend foal ${i + 1}: code changes to ${next}`);
  check((await breed(YOU, [code], [])).why === 'used' && !(await q('select card_get($1)', [code])), '  old code is dead');
  code = next;
}
check((await breed(YOU, [code], [])).why === 'full', '5th friend foal refused');
check((await breed(ME, [], ['HCD-BBBB-BBBB'])).ok && (await breed(ME, [], ['HCD-BBBB-BBBB'])).ok, 'owner still gets the 2 protected foals');
check((await breed(ME, [], ['HCD-BBBB-BBBB'])).why === 'full', '7th foal refused');
await put('HCD-CCCC-CCCC');
for (let i = 0; i < 6; i++) await breed(ME, [], ['HCD-CCCC-CCCC']);
check((await sync(ME, 'HCD-CCCC-CCCC')).home === 6 && (await breed(YOU, ['HCD-CCCC-CCCC'], [])).why === 'full', 'owner can use all 6; friends then get none');
await put('HCD-DDDD-DDDD'); await sync(ME, 'HCD-DDDD-DDDD', 3);
check((await q(`select card_get('HCD-DDDD-DDDD')`)).sharedLeft === 3, 'owner used 3: friends have 3');
check((await breed(YOU, ['HCD-DDDD-DDDD'], ['HCD-CCCC-CCCC'])).why === 'owner' && (await q(`select card_get('HCD-DDDD-DDDD')`)).sharedLeft === 3, 'one horse refused: the other loses nothing and keeps its code');
check(!(await q('select card_new_code($1,$2)', [YOU, 'HCD-DDDD-DDDD'])), 'only the owner can swap a code');
const swapped = await q('select card_new_code($1,$2)', [ME, 'HCD-DDDD-DDDD']);
check(swapped && !(await q(`select card_get('HCD-DDDD-DDDD')`)) && (await q('select card_get($1)', [swapped])).code === 'HCD-DDDD-DDDD', 'owner swaps a code early');
check((await q('select card_breed($1,99)', [swapped])) === 1 && (await q('select card_breed($1,99)', [swapped])) === -2, 'older phones follow the same rules');
let locked = false; try { await db.query('select * from hcd_cards'); } catch { locked = true; }
check(locked, 'players can\'t read the table directly');
console.log(bad ? `\n${bad} FAILED` : '\nAll SQL checks passed'); process.exit(bad ? 1 : 0);
