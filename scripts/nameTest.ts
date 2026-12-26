// The rude-name check: catches the obvious, leaves innocent names alone.
import { existsSync, readFileSync } from 'node:fs';
import { friendlyName, rudeName } from '../src/game/nameCheck';
import { cleanData } from '../src/net/clean';

let failed = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failed++; console.log('FAIL ', msg); } };
const rot = (s: string): string => s.replace(/[a-z]/gi, (c) => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + 13) % 26) + b); });

// Scrambled the same way as the lists in nameCheck.ts.
const RUDE = ['Pnoeba', 'Pnoeóa', 'Cvapur Pnonyyb', 'Pnenwb', 'Znevpóa', 'Phyreb', 'Uvwhrchgn', 'P4oe0a', 'Qnza Snfg', 'Tbqqnza', 'Q4za', 'Qnzzvg', 'Shpx', 'SHPXRE', 'Ovt Fuvg', 'fu1g', '5uvg', 'f.u.v.g', 'f u v g', 'F-U-V-G', 'fuvvvvg', 's**x', 'fu*g', 'Fu vg', 'BvtQvpx', 'Qvpx', 'qvpxf', '@$$', 'n55', 'Ovt Nff', 'Nffubyr', 'Fuv\u0301g', 'zl cbea', 'Fyhggl Fhr', 'f1hg', 'Fuvg!', "fuvg'f", 'Uvgyre', 'Chgn'];
for (const r of RUDE) { const w = r.replace(/[a-zA-Z]/g, (c) => rot(c)); check(rudeName(r === 's**x' ? 'f**k' : w), `should be caught: ${r}`); }

const FINE = ['Cono Rojo', 'Concha', 'Zorra', 'Pito', 'Bicho', 'Vergel', 'Oculto', 'Maricela', 'Joderick', 'Niña Bonita', 'Peña', 'Push It', 'Fresh It Up', 'Swanky Grape', 'Saltwater Peacock', 'Hancock', 'Cocktail Hour', 'Classy Lass', 'Bass Player', 'Moby Dick', 'Dickens', 'Pussy Willow', 'Scunthorpe', 'As If', 'Niger River', 'Caballo Negro', 'Analog', 'Sussex Pride', 'Essex', 'Titan', 'Title Shot', 'Cumin', 'Cumulus', 'Raccoon', 'Tycoon', 'Therapist', 'Drapes', 'Spice', 'Spicy Mustang', 'Chinook', 'Assassin', 'Sassafras', 'Compass Rose', 'Rocket 88', 'Lucky 7', '455', 'Route 66', 'Go Fast!', "O'Malley's Pride", 'Hell Raiser', 'Crab Apple', 'Adamant', 'Amsterdam', 'Bootsy', 'Booster', 'Mississippi', 'Shih Tzu', 'Parsec', 'Snicker', 'Night Rider', 'Knight', 'Fuchsia', 'Fudge', 'Ducky', 'Buck It', 'Truck', 'Pistachio', 'Poorness', 'Snigger', 'Gale Runner', 'J.O.', 'A B C', 'Mr. T', '', 'Ñandú', '馬'];
for (const f of FINE) check(!rudeName(f), `should be fine: ${f}`);

// Portuguese, French and German, scrambled like the others.
for (const r of ['Pnenyub', 'Ohprgn', 'Cbeen', 'Svyub qn Chgn', 'Phmãb', 'Fncngãb', 'Zreqn Sryvm', 'Qrftençnqb', 'Raphyé', 'Tebf Pba', 'Pba', 'Yn Ovgr', 'Phy', 'Tebf Phy', 'Céqé', 'Fnybcr', 'Aéteb', 'Fpurvßr', 'Fpurvffr', 'FPURVẞR', 'Nefpuybpu', 'Svpx', 'Ireqnzzg', 'Fpu1nzcr', 'Xnpxr']) { const w = r.replace(/[a-zA-Z]/g, (c) => rot(c)); check(rudeName(w), `should be caught: ${r}`); }
for (const f of ['Frost Bite', 'Sound Bite', 'Snake Bite', 'Café con Leche', 'Chili Con Carne', 'Cul de Sac', 'Negro', 'Cuz I Can', 'Salopette', 'Fickle Fate', 'Mist', 'Dussel', 'Pinto', 'Crioulo', 'Droga', 'Zut', 'Mince', 'Bordelaise']) check(!rudeName(f), `should be fine: ${f}`);
// Japanese, in both alphabets.
for (const r of ['ちんこ', 'チンコ', 'まんこ', 'マンコ', 'セックス', 'ﾚｲﾌﾟ', '死ね', 'しね', 'シネ！', 'くそうま', 'クソ', 'へんたい', 'おっ ぱい', 'キチガイ']) check(rudeName(r), `should be caught: ${r}`);
for (const f of ['パチンコ', 'ぱちんこ', 'グレイプ', 'プレイプレイ', 'やくそく', 'ぼくそう', 'シネマ', 'たいへんたいへん', 'こころすなお', 'いきちがい', 'バイタリティ', 'うんこ', 'ばか', 'サクラ', 'はやて']) check(!rudeName(f), `should be fine: ${f}`);
// Korean. The four mild words stay allowed.
for (const r of ['씨발', '시발', '씨.발', '씨1발', '씨 발', 'ㅅㅂ', 'ㅅ ㅂ', '개새끼', '개 새끼', '병신말', 'ㅂㅅ', '지랄', '좆', '섹스', '강간', '창녀', '보지', '자 지', '죽어!']) check(rudeName(r), `should be caught: ${r}`);
for (const f of ['시발점', '다시 발견', '보지마', '자지러진', '새끼', '미친', '똥', '바보', '질주', '번개', '바람의 아들', '색소폰']) check(!rudeName(f), `should be fine: ${f}`);

// Every name the game itself gives out.
const src = ['src/sim/field.ts', 'src/career/breeding.ts', 'src/career/rivals.ts', 'src/career/hatching.ts'].map((f) => readFileSync(f, 'utf8')).join('\n');
const own = [...src.matchAll(/'([A-Z][A-Za-z. ]{2,24})'/g)].map((m) => m[1]);
check(own.length > 60, 'found the game\'s own names');
for (const n of own) check(!rudeName(n), `the game's own name: ${n}`);

// A big list of ordinary English words, when this computer has one.
if (process.argv[2] && existsSync(process.argv[2])) {
  const hits = readFileSync(process.argv[2], 'utf8').split(/\s+/).filter((w) => w && rudeName(w));
  console.log(`dictionary words caught: ${hits.length}`); console.log(hits.map(rot).join(' ').slice(0, 5000));
}

check(rudeName('Co\u00f1o') && rudeName('Con\u0303o'), 'the \u00f1 word is caught, both ways it can be typed');

// Names from other phones.
const bad = rot('Fuvg');
const c = cleanData({ horse: { name: bad, pedigree: { sire: { name: bad } }, dam: bad }, jockey: { name: 'Dad' }, code: 'HCD-FUCK-ABCD' });
check(c.horse.name === 'No Name' && c.horse.pedigree.sire.name === 'No Name' && c.horse.dam === 'No Name', 'rude names from other phones are swapped');
check(c.jockey.name === 'Dad' && c.code === 'HCD-FUCK-ABCD', 'good names and codes are untouched');
check(friendlyName('Copper Kettle') === 'Copper Kettle', 'friendly names stay');

console.log(failed ? `${failed} FAILED` : 'name:test ok');
process.exit(failed ? 1 : 0);
