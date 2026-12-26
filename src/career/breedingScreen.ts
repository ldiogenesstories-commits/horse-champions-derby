import { STOP, tr } from '../i18n/i18n';
import { esc } from '../net/clean';
import { cleanName } from '../game/names';
import { RUDE_NOTE, rudeName } from '../game/nameCheck';
// Breeding barn: pick a parent (retired or visiting), choose a partner, see the foal outlook, name the foal.
import type { HorseDef } from '../sim/types';
import { portraitSVG } from '../game/portrait';
import type { RetiredCard } from './career';
import { tierOf } from '../sim/growth';
import { breedFoal, coatChances, FOAL_LIMIT, homeFoalsLeft, lineagePerks, outlook, PREMIER_COST, premierTotal, SECOND_PREMIER_COST, sexOf, suggestName, visitingPartners, type Partner } from './breeding';
import { hiddenPatterns, matchingVisitor, PATTERN_NAME, patternOdds, patternOf, carriedPatterns, type PatternId, type PatternMisses } from '../sim/coatGenes';
import { carriedCoat } from '../sim/genetics';
import { arcHint } from '../sim/arc';
import { hd } from '../game/money';
import { walletTag } from '../game/walletTag';
import { sparksOf, starOdds } from '../sim/growth';
import { ABILITY_TIP } from './abilities';
import { wireAbilityTips } from './abilityTips';

const STAT_LABEL: [keyof HorseDef['stats'], string][] = [
  ['speed', 'Speed'], ['stamina', 'Stamina'], ['accel', 'Acceleration'], ['guts', 'Guts'], ['gate', 'Gate Skill'], ['agility', 'Agility'],
];
const COAT_LABEL: Record<string, string> = { bay: 'Bay', chestnut: 'Chestnut', grey: 'Grey', black: 'Black', palomino: 'Palomino', dapple: 'Dapple', roan: 'Roan' };
const SHORT: Record<keyof HorseDef['stats'], string> = { speed: 'SPD', stamina: 'STA', accel: 'ACC', guts: 'GUT', gate: 'GTE', agility: 'AGI' };
/** Parents' stats shown as tiers (Iron → Diamond); the numbers stay underneath. */
const tierChips = (h: HorseDef) => `<span class="tiers">${STAT_LABEL.map(([k, l]) => {
  const t = tierOf(h.stats[k]);
  return `<span class="tier ${t.cls}" title="${l}: ${t.name}"><em>${SHORT[k]}</em>${t.name}</span>`;
}).join('')}</span>`;
/** What the short names on the horse rows stand for. (Tapping a row picks that horse, so the key sits above the list.) */
const abilityKey = `<details class="br-key"><summary>What do the abilities mean?</summary><dl>${STAT_LABEL.map(([k, l]) => `<dt>${SHORT[k]}</dt><dd><b>${l}${STOP}</b> ${ABILITY_TIP[k]}</dd>`).join('')}</dl></details>`;
/** Your own horses: foals left out of 6. Friends' horses: one foal per code. */
const foalsNote = (c: RetiredCard) => (c.guest ? (c.codeUsed ? 'Code used. Ask for a new one' : c.sharedLeft === 0 ? 'No foals left to share' : '1 foal with this code')
  : `${homeFoalsLeft(c.horse, c.sharedFoals)} of ${FOAL_LIMIT} foals left`);
/** "a mare" in one piece, since other languages change the "a" too. */
const aSex = (s: 'mare' | 'stallion') => (s === 'mare' ? 'a mare' : 'a stallion');
const sexIcon = (h: HorseDef) => (sexOf(h) === 'mare' ? '♀ Mare' : '♂ Stallion');

export function runBreeding(root: HTMLElement, o: {
  hall: RetiredCard[];
  preselect?: string; // card code
  seed: number;
  /** Called with the new foal. Return an error message to stay on this screen (e.g. a shared-limit refusal). */
  /** Horse Dollars on hand, for the Premier Partner's price. */
  wallet?: () => number;
  /** Rare coats: misses so far, races run (visitors change after a race), and the Coat Book. */
  coats: { misses: () => PatternMisses; races: () => number; met: (id: PatternId, who: string) => void; open: () => void };
  onDone: (foal: HorseDef, used: { parent: RetiredCard; partnerCard?: RetiredCard; premierCost: number; couldWear: PatternId[] }) => void | string | Promise<void | string>;
  onBack: () => void;
  /** Look up a friend's horse by code or QR link. Returns the card, or a message to show. */
  findFriend: (input: string) => Promise<{ card?: RetiredCard; msg: string }>;
  /** Keep a found horse in the Hall as a guest. */
  addGuest: (c: RetiredCard) => RetiredCard;
  scan: () => Promise<string | null>;
}): void {
  /** Can't be bred right now. */
  const spent = (c: RetiredCard) => (c.guest ? !!c.codeUsed || c.sharedLeft === 0 : homeFoalsLeft(c.horse, c.sharedFoals) === 0);
  let parent: RetiredCard | undefined = o.hall.find((c) => c.code === o.preselect && !spent(c));
  let partner: HorseDef | undefined;
  let premier = false; // the partner is a Premier Partner
  let premierParent = false; // so is the first parent
  let partnerRank: string | undefined;
  let partnerCard: RetiredCard | undefined;
  let partners: Partner[] = [];
  let name = '';
  const $ = (id: string) => root.querySelector(`#${id}`) as HTMLElement;

  const top = (title: string, sub: string) => `
    <button class="ghost small back" id="br-back">← Back</button>
    <div class="eyebrow">Breeding barn</div><h1>${esc(title)}</h1><p class="sub">${esc(sub)}</p>`;

  const row = (h: HorseDef, data: string, extra: string, opts: { off?: boolean; premier?: boolean } = {}) => {
    for (const c of carriedPatterns(h)) o.coats.met(c, h.name);
    return `
    <button class="br-row${opts.premier ? ' br-premier' : ''}${opts.off ? ' br-off' : ''}" ${data}${opts.off ? ' disabled' : ''}>
      ${opts.premier ? '<span class="br-ribbon">PREMIER</span>' : ''}
      <span class="br-face">${portraitSVG(h, 56)}</span>
      <span class="br-info"><b>${esc(h.name)}</b><small>${sexIcon(h)} · ${COAT_LABEL[h.coat ?? 'bay']}${patternOf(h) ? ` ${PATTERN_NAME[patternOf(h)!]}` : ''}${h.generation && h.generation > 1 ? ` · Gen ${h.generation}` : ''}</small>${sparksOf(h).length ? `<small class="br-kin">★ ${sparksOf(h).map((k) => STAT_LABEL.find(([x]) => x === k)![1]).join(', ')}</small>` : ''}${hiddenPatterns(h).length ? `<small class="br-carry">✨ Carries ${hiddenPatterns(h).map((p) => PATTERN_NAME[p]).join(' and ')}</small>` : ''}<span>${extra}</span>${tierChips(h)}</span>
    </button>`;
  };

  /** Retired horses fold into a dropdown, so a big Hall never buries the visiting horses. Ready ones first, best career on top. */
  const retiredDrop = (cards: RetiredCard[], attr: string, label: string): string => {
    if (!cards.length) return '';
    const sorted = [...cards].sort((a, b) => Number(spent(a)) - Number(spent(b)) || (b.points ?? 0) - (a.points ?? 0));
    const ready = cards.filter((c) => !spent(c)).length;
    return `<details class="br-drop"><summary><span><b>${label} (${cards.length})</b><small>${ready ? `${ready} ready to breed` : 'All have had their foals'}</small></span></summary>
      <div class="br-list">${sorted.map((c) => row(c.horse, `${attr}="${esc(c.code)}"`, `${esc(tr(c.rank))} · ${c.record.w}–${c.record.p}–${c.record.s} · ${foalsNote(c)}${c.guest ? ' · from another ranch' : ''}`, { off: spent(c) })).join('')}</div></details>`;
  };

  /** A Premier Partner's row: its price, and whether you can pay it (on top of a premier first parent). */
  const premierRow = (v: Partner, data: string, cost: number, already = 0): string => {
    const have = o.wallet?.() ?? 0;
    const ok = have >= already + cost;
    const why = ok ? 'Paid when you name the foal.' : `You have ${hd(have)}${already ? `, and ${hd(already)} is for ${esc(parent!.horse.name)}` : ''}. Win more races to afford it.`;
    return row(v.horse, data, `${v.note} ${v.record}${STOP} <b class="br-cost">${hd(cost)}</b> <small>${already ? 'A second premier parent costs more. ' : ''}${why}</small>`, { premier: true, off: !ok });
  };

  const coatBookBtn = '<button class="big ghost br-coats" id="br-coats">📖 Coat Book: rare coats to breed for</button>';
  /** Type or scan a friend's code without leaving the barn. */
  const friendBox = `<details class="br-drop br-friend"><summary><span><b>Use a friend's horse</b><small>Type its code or scan its QR</small></span></summary>
    <div class="br-friend-in"><div class="rename-row"><input id="br-code" placeholder="HCD-XXXX-XXXX" maxlength="80" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Friend's horse code"><button class="big go" id="br-find">Find</button></div>
    <button class="big ghost" id="br-scan">Scan QR</button>
    <p class="muted" id="br-fmsg" aria-live="polite">Each code is good for one foal. The owner gets a new code after that.</p><div class="br-list" id="br-found"></div></div></details>`;
  function wireFriend(want: 'mare' | 'stallion' | null, pick: (c: RetiredCard) => void): void {
    const input = $('br-code') as HTMLInputElement;
    const msg = (t: string) => { const m = root.querySelector('#br-fmsg'); if (m) m.textContent = t; };
    const find = async (text: string): Promise<void> => {
      $('br-found').innerHTML = '';
      msg('Looking up the horse…');
      const r = await o.findFriend(text);
      if (!input.isConnected) return;
      msg(r.msg);
      if (!r.card) return;
      const c = r.card;
      const wrong = !!want && sexOf(c.horse) !== want;
      if (wrong) msg(`${c.horse.name} is ${aSex(sexOf(c.horse))}. You need ${aSex(want!)} here.`);
      else if (!spent(c)) msg(`${r.msg} Tap to breed with ${c.horse.name}.`);
      $('br-found').innerHTML = row(c.horse, 'data-friend', `${esc(tr(c.rank))} · ${c.record.w}–${c.record.p}–${c.record.s} · ${foalsNote(c)}`, { off: wrong || spent(c) });
      root.querySelector<HTMLButtonElement>('[data-friend]:not([disabled])')?.addEventListener('click', () => pick(o.addGuest(c)));
    };
    $('br-find').addEventListener('click', () => void find(input.value));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') void find(input.value); });
    $('br-scan').addEventListener('click', async () => {
      try { const t = await o.scan(); if (t) await find(t); } catch (e) { msg((e as Error).message); }
    });
  }

  /** First parent: one of your retired horses, or a visiting mare (always offered, so you can always breed). */
  function stepParent(): void {
    const own = retiredDrop(o.hall, 'data-code', 'Your retired horses');
    const mares = visitingPartners(o.seed + 101, 'mare');
    const visitors = mares
      .map((v, i) => ({ code: `VISITOR${i}`, horse: v.horse, rank: v.rank, record: { w: 0, p: 0, s: 0 }, note: v.note } as unknown as RetiredCard & { note: string }));
    root.innerHTML = (own
      ? top('Choose a parent', 'Retired horses can pass their talents on to a foal. Or start fresh with a visiting mare.')
      : top('Breed your horse', 'Pick a visiting mother, then a father. Once a horse of yours retires, you can breed from it here too.'))
      + walletTag('full', 'pill corner') + abilityKey + coatBookBtn + own + friendBox + '<div class="gr-sub">Visiting mares</div>'
      + `<div class="br-list">${visitors.map((c, i) => (mares[i].premier ? premierRow(mares[i], `data-code="${c.code}"`, PREMIER_COST) : row(c.horse, `data-code="${c.code}"`, `${c.note} Free.`))).join('')}</div>`;
    $('br-back').addEventListener('click', o.onBack);
    $('br-coats').addEventListener('click', o.coats.open);
    root.querySelectorAll<HTMLButtonElement>('[data-code]:not([disabled])').forEach((b) => b.addEventListener('click', () => {
      parent = [...o.hall, ...visitors].find((c) => c.code === b.dataset.code);
      premierParent = visitors.some((c, i) => c === parent && mares[i].premier);
      stepPartner();
    }));
    wireFriend(null, (c) => { parent = c; premierParent = false; stepPartner(); });
  }

  function stepPartner(): void {
    const p = parent!.horse;
    const want = sexOf(p) === 'mare' ? 'stallion' : 'mare';
    // One of your own carriers may draw a visitor that carries the same rare coat.
    const own = o.hall.includes(parent!) && !parent!.guest;
    partners = visitingPartners(o.seed, want, own ? matchingVisitor(p, parent!.code, o.coats.races()) : null);
    const same = partners.find((v) => carriedPatterns(p).some((c) => carriedPatterns(v.horse).includes(c)));
    const shared = same && carriedPatterns(p).find((c) => carriedPatterns(same.horse).includes(c));
    const fromHall = o.hall.filter((c) => c.code !== parent!.code && sexOf(c.horse) === want);
    root.innerHTML = top(`A partner for ${p.name}`, `${p.name} is ${aSex(sexOf(p))}. Pick ${aSex(want)} to be the foal's other parent.`)
      + walletTag('full', 'pill corner') + abilityKey
      + (same && shared ? `<p class="br-match">✨ ${esc(same.horse.name)} carries the ${PATTERN_NAME[shared]} coat too. Together, their foal could wear it.</p>` : '')
      + retiredDrop(fromHall, 'data-hall', want === 'mare' ? 'Your retired mares' : 'Your retired stallions') + friendBox
      + `<div class="gr-sub">${want === 'mare' ? 'Visiting mares' : 'Visiting stallions'}</div>`
      + `<div class="br-list">${partners.map((v, i) => (v.premier ? premierRow(v, `data-visit="${i}"`, premierParent ? SECOND_PREMIER_COST : PREMIER_COST, premierParent ? PREMIER_COST : 0) : row(v.horse, `data-visit="${i}"`, `${v.note} ${v.record}. Free.`))).join('')}</div>`;
    $('br-back').addEventListener('click', () => (o.preselect ? o.onBack() : stepParent()));
    root.querySelectorAll<HTMLButtonElement>('[data-visit]:not([disabled])').forEach((b) => b.addEventListener('click', () => {
      const v = partners[Number(b.dataset.visit)];
      partner = v.horse; premier = !!v.premier; partnerCard = undefined; partnerRank = v.rank; stepOutlook();
    }));
    root.querySelectorAll<HTMLButtonElement>('[data-hall]:not([disabled])').forEach((b) => b.addEventListener('click', () => {
      usePartner(o.hall.find((c) => c.code === b.dataset.hall)!);
    }));
    wireFriend(want, usePartner);
  }

  function usePartner(c: RetiredCard): void {
    partnerCard = c; partner = c.horse; premier = false; partnerRank = c.rank; stepOutlook();
  }

  /** Rare coats: the odds when both parents carry the same one, or what's missing when only one does. */
  function rareBlock(a: HorseDef, b: HorseDef): string {
    const misses = o.coats.misses();
    const odds = patternOdds(a, b, misses);
    if (odds.length) {
      const sure = odds.some((x) => x.p >= 1);
      const next = odds.length === 1 && !sure ? (odds[0].p >= 0.5 ? 'If this foal misses, the next one is certain.' : 'If this foal misses, the next one has a 50% chance, and the one after that is certain.') : '';
      return `<div class="card-title">Rare coat</div><div class="coat-chips">${odds.map((x) => `<span class="coat-chip rare">✨ ${PATTERN_NAME[x.id]} ${x.p >= 1 ? 'certain!' : `${Math.round(x.p * 100)}%`}</span>`).join('')}</div>${next ? `<p class="muted br-note">Both parents carry it. ${next}</p>` : ''}`;
    }
    const alone = [a, b].flatMap((h) => carriedPatterns(h).map((p) => `${esc(h.name)} ${patternOf(h) ? 'wears' : 'carries'} the ${PATTERN_NAME[p]} coat. It shows on a foal only when both parents carry it.`));
    return alone.length ? `<div class="card-title">Rare coat</div><p class="muted br-note">✨ ${alone[0]}${alone[1] ? ` ${alone[1].split(/\. |。/)[0]}${STOP}` : ''} The foal has a chance to carry it on.</p>` : '';
  }

  /** Coat odds, plus a hint when a parent hides a gene that could show up in the foal. */
  function coatBlock(a: HorseDef, b: HorseDef): string {
    const odds = coatChances(a, b);
    const chips = odds.map((o) => `<span class="coat-chip${o.coat === 'dapple' || o.coat === 'roan' ? ' rare' : ''}">${COAT_LABEL[o.coat] ?? o.coat} ${Math.round(o.p * 100)}%</span>`).join('');
    const hidden = [a, b].map((h) => ({ h, c: carriedCoat(h) })).filter((x) => x.c);
    const hints = hidden.map((x) => `${esc(x.h.name)} carries a hidden ${COAT_LABEL[x.c!] ?? x.c} gene.`).join(' ');
    const kin = [...new Set([...sparksOf(a), ...sparksOf(b)])];
    const pct = (p: number) => `${Math.round(p * 100)}%`;
    const star = starOdds(sparksOf(a), sparksOf(b), { a: premierParent, b: premier });
    const sure = premier || premierParent;
    const stars = kin.length ? `<div class="br-star">★ ${sure ? `Star trait guaranteed, ${pct(star.two)} chance of two` : `${pct(star.any)} chance of a star trait`} (${kin.map((k) => STAT_LABEL.find(([x]) => x === k)![1]).join(', ')} ${kin.length > 1 ? 'run' : 'runs'} in the family)</div>` : '';
    const perks = lineagePerks(a, b, { a: parent!.rank, b: partnerRank });
    const perkHTML = perks.length ? `<div class="card-title">Family perks</div><ul class="br-perks">${perks.map((n) => `<li>${esc(n)} lifts a hidden peak</li>`).join('')}</ul>` : '';
    return `${stars}${perkHTML}${rareBlock(a, b)}<div class="card-title">Coat chances</div><div class="coat-chips">${chips}</div><p class="muted br-note">${hints ? hints + ' ' : ''}A very rare surprise coat (dapple or roan) can appear out of nowhere, then be bred on.</p>`;
  }

  function stepOutlook(): void {
    const a = parent!.horse;
    const b = partner!;
    const range = outlook(a, b);
    name = name || suggestName(a, b, o.seed);
    root.innerHTML = top('Foal outlook', `${a.name} × ${b.name}`)
      + `<div class="br-pair"><span>${portraitSVG(a, 84)}</span><b>+</b><span>${portraitSVG(b, 84)}</span><b>=</b><span class="br-egg">?</span></div>`
      + `<div class="card" id="br-stats"><div class="card-title">Likely starting stats</div>${STAT_LABEL.map(([k, l]) => {
        const [lo, hi] = range[k];
        // Most foals land near the middle of the range; the top end is the ceiling.
        const typ = tierOf(Math.round((lo + hi) / 2));
        const top = tierOf(hi);
        return `<button type="button" class="stat br-abil" data-abil="${k}" aria-expanded="false"><span>${l}</span><span class="num"><small>Typical</small><span class="tier ${typ.cls}">${typ.name}</span>${top.name !== typ.name ? `<small>up to</small><span class="tier ${top.cls}">${top.name}</span>` : ''}</span></button>`;
      }).join('')}
        <p class="ab-hint">Tap or hold an ability to see what it does</p>
        ${coatBlock(a, b)}
        <p class="muted br-note"><b>Maturity (parents' average): ${arcHint(a, b)}.</b> Foals usually take after one parent, but not always. You'll only know for sure when the horse retires.</p>
        <p class="muted br-note"><b>Shining stars</b> (standout stats) run in families. A foal has a 1 in 2 chance of each star its parents have${premier || premierParent ? ', and one from a Premier Partner is certain' : ''}. Now and then a foal is born with one nobody expected. Two is the most a foal can have. Personality and favourite things come from one parent or the other. Every foal also inherits hidden <b>peaks</b> (how high each stat can ever be trained), and parents with high peaks pass on higher ones.</p></div>`
      + `<label class="jr-name">Name your foal <input id="br-name" maxlength="18" autocomplete="off" spellcheck="false" value="${name.replace(/"/g, '')}"></label>`
      + (premier || premierParent ? `<p class="muted br-note">${premier && premierParent ? 'Two Premier Partners' : 'Premier Partner'}: <b class="br-cost">${hd(premierTotal({ a: premierParent, b: premier }))}</b>, paid when you welcome the foal.</p>` : '')
      + '<button class="big go br-go" id="br-go">Welcome the foal!</button>';
    $('br-back').addEventListener('click', stepPartner);
    let tip: keyof HorseDef['stats'] | null = null;
    wireAbilityTips($('br-stats'), () => tip, (k) => {
      tip = k;
      root.querySelectorAll<HTMLElement>('.br-abil').forEach((r) => {
        const open = r.dataset.abil === k;
        r.classList.toggle('open', open);
        r.setAttribute('aria-expanded', String(open));
        r.querySelector('.ab-tip')?.remove();
        if (open) r.insertAdjacentHTML('beforeend', `<span class="ab-tip">${ABILITY_TIP[k!]}</span>`);
      });
    });
    const input = $('br-name') as HTMLInputElement;
    input.addEventListener('input', () => {
      const clean = cleanName(input.value, 18);
      if (clean !== input.value) input.value = clean;
      name = clean;
    });
    $('br-go').addEventListener('click', async () => {
      const n = name.trim() || suggestName(a, b, o.seed);
      const go = $('br-go') as HTMLButtonElement;
      const say = (text: string): void => {
        let msg = root.querySelector('.br-err') as HTMLElement | null;
        if (!msg) { msg = document.createElement('p'); msg.className = 'br-err muted'; msg.setAttribute('aria-live', 'polite'); go.after(msg); }
        msg.textContent = text;
      };
      if (rudeName(n)) { say(RUDE_NOTE); input.focus(); return; }
      go.disabled = true;
      const err = await o.onDone(breedFoal(a, b, n, o.seed + 7, { a: premierParent, b: premier }, { a: parent!.rank, b: partnerRank }, o.coats.misses()), { parent: parent!, partnerCard, premierCost: premierTotal({ a: premierParent, b: premier }), couldWear: patternOdds(a, b, o.coats.misses()).map((x) => x.id) });
      if (typeof err === 'string') {
        go.disabled = false;
        say(err);
      }
    });
  }

  if (parent) stepPartner(); else stepParent();
}
