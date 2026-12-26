// Checks the language files. `npm run lang:check` lists English text with no translation yet,
// and translations whose slots ({0}, {1}…) don't match. `npm run lang:check -- --list` prints every sentence.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { transformWithOxc } from 'vite';
import { segments } from '../src/i18n/segments';
import { findText } from './langPlugin';

const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = `${d}/${n}`; return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : []; });
const seen = new Map<string, string>(); // sentence → first file
const words = new Map<string, Set<string>>(); // lone lower-case words → files
for (const p of walk('src')) {
  const file = p.slice(4, -3);
  const { code } = await transformWithOxc(readFileSync(p, 'utf8'), p);
  for (const f of findText(code, file)) for (const k of f.keys) {
    if (f.word) (words.get(k) ?? words.set(k, new Set()).get(k)!).add(file);
    else if (!seen.has(k)) seen.set(k, file);
  }
}
// index.html, read the way the browser sees it: one text at a time.
const html = readFileSync('index.html', 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/g, '');
for (const m of html.matchAll(/(?:aria-label|title|placeholder|alt)="([^"]+)"|>([^<]+)</g)) {
  const t = (m[1] ?? m[2]).replace(/&amp;/g, '&');
  for (const s of segments(t)) if (s.key && !seen.has(s.key)) seen.set(s.key, 'index');
}

for (const m of html.matchAll(/data-lang-key="([^"]+)"/g)) seen.set(m[1], 'index');

/** Code that only looks like a sentence: styles, paths, ids, and names that stay the same everywhere. */
const ignore: string[] = JSON.parse(readFileSync('scripts/langIgnore.json', 'utf8'));
const skip = (k: string): boolean => ignore.includes(k)
  || /^[a-z]+( [a-z]+){12,}$/.test(k) // the scrambled lists in game/nameCheck.ts
  || /^(translate|scale|rotate|skew|cubic-bezier|inset|calc|rgba?|hsla?|url|matrix)[XYZa-z]*\(/.test(k) || /system-ui|sans-serif|^M ?-?[\d.]+|^data-|^\{0\}s$|900 \{0\}px|^(left|top|width|background)[: ]|--d[xy]|^\.|^#|^\[|^[A-Z]{3,4}-\{0\}|^\{0\}[/.]/.test(k)
  || /^(?=.*[a-z0-9])[a-z0-9_{}:/.-]+$/.test(k) || /^(gd|gs|dr|br|pill|fit|call|with|idle|ped|grow|tx)\b[\w-]*( [\w{}-]+)+$/.test(k);

const all = [...seen].filter(([k]) => !skip(k));
if (process.argv.includes('--list')) { writeFileSync(process.argv[process.argv.indexOf('--list') + 1] ?? '/dev/stdout', JSON.stringify(all)); }
let bad = 0;
for (const f of readdirSync('src/i18n').filter((n) => n.endsWith('.json'))) {
  const dict: Record<string, string> = JSON.parse(readFileSync(`src/i18n/${f}`, 'utf8'));
  const missing = all.filter(([k, file]) => !dict[k] && !dict[`${file}:${k}`]);
  const slots = (s: string): string => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
  // The slot stuck to the end of an English word ("win{1}") is a plural "s", so a translation may drop it.
  const same = (k: string, v: string): boolean => slots(k) === slots(v) || (slots(k.replace(/([a-z])\{\d\}/g, (m, c: string) => (v.includes(m.slice(1)) ? m : c))) === slots(v));
  const wrong = Object.entries(dict).filter(([k, v]) => !same(k, v) || (k.match(/<\/?\w+>/g) ?? []).sort().join() !== (v.match(/<\/?\w+>/g) ?? []).sort().join());
  const bare = (k: string): string => k.replace(/^[\w/]+:(?=\S)/, '');
  const unused = Object.keys(dict).filter((k) => !k.startsWith('saved:') && !seen.has(k) && !seen.has(bare(k)) && !words.has(bare(k)));
  console.log(`${f}: ${all.length - missing.length} of ${all.length} sentences translated`);
  for (const [k, file] of missing) console.log(`  not translated  ${file}: ${k}`);
  for (const [k, v] of wrong) console.log(`  slots or bold differ  ${k}  →  ${v}`);
  for (const k of unused) console.log(`  no longer in the game  ${k}`);
  // A translated word must not also be compared in the code: `word === 'ahead'` would never match again.
  const compared = Object.keys(dict).map((k) => /^([\w/]+):([a-z][\w-]*)$/.exec(k)).filter((m) => m && m[1] !== 'saved' && m[1] !== 'index'
    && new RegExp(`(===|!==|case) '${m[2]}'`).test(readFileSync(`src/${m[1]}.ts`, 'utf8'))).map((m) => m![0]);
  for (const k of compared) console.log(`  also compared in the code  ${k}`);
  bad += compared.length;
  bad += missing.length + wrong.length + unused.length;
}
process.exit(bad ? 1 : 0);
