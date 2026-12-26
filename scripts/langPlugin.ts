// Build step for other languages. It finds every English sentence in the code that has a
// translation and routes it through src/i18n/i18n.ts, so nobody has to mark text by hand.
import { readFileSync, readdirSync } from 'node:fs';
import { parseAst, type Plugin } from 'vite';
import { segments, slot } from '../src/i18n/segments.ts';

/**
 * Words that go into saves, shared cards or comparisons. They must stay English there, so they are
 * never swapped in these files. Show them with tr() instead.
 */
export const STORED: Record<string, string[]> = {
  'career/career': ['Legend', 'Champion', 'Star', 'Contender', 'Fan Favourite', '💰 Millionaire', '🏆 {0} winner', '{0}x Grand Prix winner', 'Grand Prix winner', 'Reached {0}', 'Maiden', 'Novice', 'Graded', 'Stakes', 'Grand Prix', 'Crowd Favourite', 'Ran every distance', 'Best Friends', 'Trusted Partner'],
  'career/bigRaces': ['Spring Classic', 'Royal Derby', 'Autumn Sprint Cup', 'Grand Championship'],
  'career/breeding': ['Contender', 'Champion'],
  'career/feeds': ['Night', 'Rose', 'Harvest'],
  main: ['Night Race', 'Rose Cup', 'Harvest Classic', 'Fresh', 'Ready', 'Tired', 'Exhausted', 'Champion', 'Star', 'Fan Favourite', 'Contender', 'You',
    'Lucky old horseshoe', 'Tin toy horse', 'Blue glass marble', 'Old pocket watch', 'Brass bell', 'Arrowhead', 'Painted wooden star', 'Rusty sheriff badge', 'Seashell', 'Antique coin'],
  'sim/pedigree': ['Champion', 'Legend'],
  'game/jockey': ['You'],
  // Room codes are typed on other phones, whatever their language.
  'net/room': ['PONY', 'TROT', 'GALOP', 'HAY', 'OATS', 'MANE', 'SADDLE', 'STALL', 'DERBY', 'HOOF', 'COLT', 'FILLY'],
};
const SKIP_CALLS = /^(includes|startsWith|endsWith|indexOf|has|get|getItem|setItem|removeItem|querySelector|querySelectorAll|getElementById|\$|addEventListener|closest|createElement|require|tr|track|Error)$/;
const SKIP_FILES = /^(i18n\/|net\/clean|net\/config|stats\/stats)/;

export interface Found { start: number; end: number; template: boolean; keys: string[]; word: boolean }
type Node = { type: string; start: number; end: number; [k: string]: unknown };

/** Every piece of text in a file's code, leaving out names used by the code itself. */
export function findText(code: string, file: string): Found[] {
  if (SKIP_FILES.test(file)) return [];
  const out: Found[] = [];
  const stored = STORED[file] ?? [];
  const add = (n: Node, text: string, template: boolean): void => {
    const keys = segments(text).filter((p) => p.key).map((p) => p.key!);
    if (keys.length && !keys.some((k) => stored.includes(k))) out.push({ start: n.start, end: n.end, template, keys, word: /^[a-z][\w-]*$/.test(text) });
  };
  const visit = (n: Node, parent: Node | null, role: string): void => {
    if (n.type === 'ImportDeclaration' || n.type === 'ImportExpression' || n.type === 'ExportAllDeclaration') return;
    if (n.type === 'Literal' && typeof n.value === 'string') {
      if (parent && ((parent.type === 'BinaryExpression' && /^[!=]==?$/.test(parent.operator as string)) || (parent.type === 'SwitchCase' && role === 'test')
        || (parent.type === 'MemberExpression' && role === 'property') || (parent.type === 'Property' && role === 'key') || parent.type === 'PropertyDefinition' && role === 'key' || parent.type === 'ExpressionStatement')) return;
      add(n, n.value, false); return;
    }
    if (n.type === 'TemplateLiteral') {
      const quasis = n.quasis as { value: { cooked: string } }[];
      if (parent?.type !== 'TaggedTemplateExpression') add(n, quasis.map((q, i) => (i ? slot(i - 1) : '') + q.value.cooked).join(''), true);
    }
    if (n.type === 'CallExpression' || n.type === 'NewExpression') {
      const c = n.callee as Node & { name?: string; property?: { name?: string } };
      const name = c.name ?? c.property?.name ?? '';
      visit(c, n, 'callee');
      if (!SKIP_CALLS.test(name)) for (const a of n.arguments as Node[]) visit(a, n, 'arg');
      else for (const a of n.arguments as Node[]) if (a.type !== 'Literal' && a.type !== 'TemplateLiteral') visit(a, n, 'arg');
      return;
    }
    for (const k of Object.keys(n)) {
      const v = n[k];
      if (Array.isArray(v)) for (const x of v) { if (x && typeof (x as Node).type === 'string') visit(x as Node, n, k); } else if (v && typeof (v as Node).type === 'string') visit(v as Node, n, k);
    }
  };
  visit(parseAst(code) as unknown as Node, null, '');
  return out;
}

const DIR = new URL('../src/i18n/', import.meta.url);
/** Every sentence at least one language translates. */
const known = (): Set<string> => new Set(readdirSync(DIR).filter((f) => f.endsWith('.json')).flatMap((f) => Object.keys(JSON.parse(readFileSync(new URL(f, DIR), 'utf8')))));

export function languages(): Plugin {
  let keys = known();
  return {
    name: 'hcd-languages',
    enforce: 'post',
    buildStart() { keys = known(); },
    transform(code, id) {
      const m = /\/src\/(.+)\.ts(?:\?|$)/.exec(id);
      if (!m) return null;
      const file = m[1];
      // A single lower-case word could be a name used by the code, so it counts only when listed for this file.
      const hits = findText(code, file).filter((f) => f.keys.some((k) => keys.has(`${file}:${k}`) || (!f.word && keys.has(k))));
      if (!hits.length) return null;
      let out = code;
      const marks = hits.flatMap((h) => (h.template ? [[h.start, '__tt']] : [[h.start, '__t('], [h.end, ')']]) as [number, string][]).sort((a, b) => b[0] - a[0]);
      for (const [at, s] of marks) out = out.slice(0, at) + s + out.slice(at);
      return { code: `import { langFor as __lang } from '/src/i18n/i18n.ts';const { t: __t, tt: __tt } = __lang(${JSON.stringify(file)});${out}`, map: null };
    },
  };
}
