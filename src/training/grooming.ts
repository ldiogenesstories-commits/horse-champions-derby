// The Grooming Station: a little yard off the ranch's left gate (also the barn's grooming kit).
// The horse stands at a hitching rail; turn it to see each side, front, back or its face.
// Care (once a week each): brush the dust off, pick out the hooves, give it a bath.
// Style (any time, free), by body part: Head (masks, forelock, crown), Neck (mane, bows),
// Body (saddle pad), Legs & tail (tail, wraps, hoof polish), plus three saved Outfits.
import { walletTag } from '../game/walletTag';
import type { HorseDef } from '../sim/types';
import type { Temperament } from '../sim/personality';
import type { Look, ManeStyle, TailStyle, ForelockStyle, BowSpot } from '../game/horseBody';
import { puppetBackFrames, puppetFrames, puppetFrontFrames, puppetHoofPoints } from '../game/puppet';
import { ownedBowColors, ownedPadColors } from '../profile/shop';
import { HELP_TEXT, MASKS, maskById } from '../game/masks';

export type CareKind = 'brush' | 'hooves' | 'wash';

interface Opts {
  horse: HorseDef;
  look: Look;
  temperament: Temperament;
  done: Record<CareKind, boolean>;
  /** Masks this stable owns. */
  masks: string[];
  outfits: (Look | null)[];
  backLabel: string;
  onLook: (look: Look) => void;
  onOutfits: (outfits: (Look | null)[]) => void;
  onCare: (kind: CareKind) => string; // returns the message to show
  onBack: () => void;
}

// Dust spots on the barrel, in the puppet image's pixels (it is baked at PW wide).
const PW = 640;
const PH = Math.round(PW * 290 / 320);
const DUST = [
  { x: 180, y: 250 }, { x: 270, y: 290 }, { x: 350, y: 245 }, { x: 220, y: 300 },
  { x: 420, y: 215 }, { x: 140, y: 280 },
];
const SOAP = [
  { x: 160, y: 240 }, { x: 240, y: 220 }, { x: 320, y: 250 }, { x: 400, y: 230 }, { x: 470, y: 150 },
  { x: 200, y: 300 }, { x: 300, y: 300 }, { x: 520, y: 110 },
];
const HOOVES = puppetHoofPoints(PW);
const RUBS_PER_SPOT = 5;
const SCRUBS_PER_SUD = 3;

type Tab = 'head' | 'neck' | 'body' | 'legs' | 'outfits';
const TABS: { id: Tab; label: string }[] = [
  { id: 'head', label: 'Head' }, { id: 'neck', label: 'Neck' }, { id: 'body', label: 'Body' },
  { id: 'legs', label: 'Legs & tail' }, { id: 'outfits', label: 'Outfits' },
];
type View = 'side' | 'other' | 'front' | 'back' | 'face';
const VIEWS: { id: View; label: string }[] = [
  { id: 'side', label: '◀ Side' }, { id: 'other', label: 'Side ▶' }, { id: 'front', label: 'Front' }, { id: 'back', label: 'Back' }, { id: 'face', label: 'Face' },
];
const MANE: [ManeStyle, string][] = [['loose', 'Loose'], ['running', 'Running braid'], ['buttons', 'Button braids'], ['locs', 'Locs']];
const TAIL: [TailStyle, string][] = [['loose', 'Loose'], ['braid', 'Braided'], ['bun', 'Tail bun']];
const FORELOCK: [ForelockStyle, string][] = [['loose', 'Loose'], ['braid', 'Braided']];
const BOWS: [BowSpot, string][] = [['none', 'No bows'], ['mane', 'Mane'], ['tail', 'Tail'], ['both', 'Both']];
const BOW_COLORS: [string, string][] = [['', 'Silks'], ['#F7A8B8', 'Pink'], ['#FFD23F', 'Gold'], ['#9CC3D5', 'Sky'], ['#FFFBF2', 'White']];
const TEMP_LABEL: Record<Temperament, string> = { hotshot: 'Hotshot', proud: 'Proud', skittish: 'Skittish', gentle: 'Gentle' };
const SOURCE_TEXT = { starter: '', shop: 'In the Shop', dig: 'Buried somewhere on the ranch', big: 'Won in a big race' } as const;

export function runGrooming(root: HTMLElement, o: Opts): () => void {
  let look: Look = { ...o.look };
  let outfits = [...o.outfits];
  let tab: Tab = 'head';
  let view: View = 'side';
  let mode: 'style' | CareKind = 'style';
  const dust = DUST.map(() => RUBS_PER_SPOT);
  const suds = SOAP.map(() => SCRUBS_PER_SUD);
  const picked = [false, false, false, false];
  const done = { ...o.done };
  const name = o.horse.name.replace(/[<>&"]/g, '');

  root.innerHTML = `
    <div class="gr-nav"><button class="ghost small" id="gr-back">${o.backLabel}</button>${walletTag('full', 'pill')}</div>
    <div class="drill-top"><div><b>Grooming Station</b><span>${name}</span></div></div>
    <div class="gr-yard" id="gr-yard">
      <button class="gr-prop gr-mirror" data-prop="outfits" aria-label="Mirror: saved outfits"><i><svg viewBox="0 0 40 50"><rect x="6" y="2" width="28" height="40" rx="14" fill="#E6B83A" stroke="#2B2118" stroke-width="2.5"/><rect x="10" y="6" width="20" height="32" rx="10" fill="#CFE6F2" stroke="#2B2118" stroke-width="1.5"/><path d="M15 14l8 12" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><rect x="17" y="42" width="6" height="6" fill="#8A5A34" stroke="#2B2118" stroke-width="1.5"/></svg></i><b>Mirror</b></button>
      <button class="gr-prop gr-brushes" data-prop="brush" aria-label="Brush shelf: brush the coat"><i><svg viewBox="0 0 50 40"><rect x="3" y="26" width="44" height="8" rx="2" fill="#8A5A34" stroke="#2B2118" stroke-width="2"/><rect x="8" y="12" width="12" height="14" rx="3" fill="#C98E55" stroke="#2B2118" stroke-width="2"/><path d="M9 12v-6M12 12v-7M15 12v-7M18 12v-6" stroke="#2B2118" stroke-width="1.8"/><rect x="26" y="8" width="8" height="18" rx="3" fill="#E2577A" stroke="#2B2118" stroke-width="2"/><rect x="37" y="14" width="7" height="12" rx="3" fill="#6FA8DC" stroke="#2B2118" stroke-width="2"/></svg></i><b>Brushes</b></button>
      <button class="gr-prop gr-rack" data-prop="head" aria-label="Mask rack"><i><svg viewBox="0 0 50 44"><rect x="3" y="3" width="44" height="38" rx="3" fill="#6E3F1C" stroke="#2B2118" stroke-width="2"/><path d="M8 14q6-6 12 0v6q-6 5-12 0z" fill="#C8452D" stroke="#2B2118" stroke-width="1.5"/><path d="M28 14q6-6 12 0v6q-6 5-12 0z" fill="#6FA8DC" stroke="#2B2118" stroke-width="1.5"/><path d="M8 30q6-6 12 0v6q-6 5-12 0z" fill="#E6B83A" stroke="#2B2118" stroke-width="1.5"/><path d="M28 30q6-6 12 0v6q-6 5-12 0z" fill="#7A2E8E" stroke="#2B2118" stroke-width="1.5"/></svg></i><b>Masks</b></button>
      <div class="gr-stage" id="gr-stage"></div>
      <button class="gr-prop gr-trunk" data-prop="neck" aria-label="Dress-up trunk: bows and braids"><i><svg viewBox="0 0 50 40"><path d="M4 16h42v22H4z" fill="#7A2E8E" stroke="#2B2118" stroke-width="2.5"/><path d="M4 16q21-16 42 0" fill="#9A4AAE" stroke="#2B2118" stroke-width="2.5"/><path d="M4 26h42" stroke="#E6B83A" stroke-width="3"/><rect x="21" y="21" width="8" height="8" fill="#E6B83A" stroke="#2B2118" stroke-width="1.5"/><path d="M12 10q4-9 10-3" stroke="#F7A8B8" stroke-width="4" fill="none" stroke-linecap="round"/></svg></i><b>Trunk</b></button>
      <button class="gr-prop gr-tub" data-prop="wash" aria-label="Wash tub: give a bath"><i><svg viewBox="0 0 50 40"><path d="M4 18h42l-4 18H8z" fill="#8A5A34" stroke="#2B2118" stroke-width="2.5"/><ellipse cx="25" cy="18" rx="21" ry="6" fill="#7FB7D9" stroke="#2B2118" stroke-width="2.5"/><g fill="#fff" stroke="#9CC3D5" stroke-width="1.5"><circle cx="16" cy="12" r="5"/><circle cx="26" cy="9" r="4"/><circle cx="34" cy="13" r="3.5"/></g></svg></i><b>Wash</b></button>
    </div>
    <div class="gr-views" id="gr-views">${VIEWS.map((v) => `<button data-view="${v.id}">${v.label}</button>`).join('')}</div>
    <div class="gr-msg" id="gr-msg" aria-live="polite">Tap a spot in the yard, or style ${name} below.</div>
    <div class="gr-care">
      <button class="gr-care-btn" id="gr-brush"></button>
      <button class="gr-care-btn" id="gr-hooves"></button>
      <button class="gr-care-btn" id="gr-wash"></button>
    </div>
    <div class="gr-tabs" id="gr-tabs" role="tablist">${TABS.map((t) => `<button role="tab" data-tab="${t.id}">${t.label}</button>`).join('')}</div>
    <div class="gr-chips" id="gr-chips"></div>
  `;
  const $ = (id: string) => root.querySelector(`#${id}`) as HTMLElement;
  const msg = (t: string) => { $('gr-msg').textContent = t; };

  // The felt puppet in the current look and view (baked once per look + view).
  let artKey = '';
  let artUrl = '';
  function art(): void {
    // The face view is a close-up of the side view, so it is drawn bigger to stay sharp.
    const base = view === 'other' ? 'side' : view;
    const key = `${base}|${JSON.stringify(look)}`;
    if (key === artKey) return;
    artKey = key;
    artUrl = '';
    const job = base === 'front' ? puppetFrontFrames(o.horse, null, 1, 360, PH * 360 / PW, { mode: 'stand', look })
      : base === 'back' ? puppetBackFrames(o.horse, 1, 360, PH * 360 / PW, { mode: 'stand', look })
        : puppetFrames(o.horse, null, 1, base === 'face' ? PW * 2.2 : PW, { mode: 'stand', look });
    void job.then(([c]) => {
      if (key !== artKey) return;
      artUrl = c.toDataURL('image/png');
      const img = root.querySelector<HTMLImageElement>('#gr-art');
      if (img) img.src = artUrl;
    });
  }

  function draw(): void {
    art();
    const side = view === 'side';
    const dustSVG = side && mode === 'brush'
      ? DUST.map((d, i) => (dust[i] > 0 ? `<g class="dust" data-i="${i}"><circle cx="${d.x}" cy="${d.y}" r="26" fill="#A98F6E" opacity="0.75"/><circle cx="${d.x + 12}" cy="${d.y - 10}" r="12" fill="#A98F6E" opacity="0.7"/><circle cx="${d.x - 14}" cy="${d.y + 10}" r="10" fill="#8C7556" opacity="0.6"/></g>` : '')).join('')
      : '';
    const sudSVG = side && mode === 'wash'
      ? SOAP.map((d, i) => (suds[i] > 0 ? `<g class="dust sud" data-i="${i}"><circle cx="${d.x}" cy="${d.y}" r="24" fill="#FFFFFF" stroke="#9CC3D5" stroke-width="3"/><circle cx="${d.x + 18}" cy="${d.y - 14}" r="12" fill="#FFFFFF" stroke="#9CC3D5" stroke-width="2.5"/><circle cx="${d.x - 16}" cy="${d.y + 12}" r="10" fill="#EAF6FB" stroke="#9CC3D5" stroke-width="2"/><circle cx="${d.x - 6}" cy="${d.y - 8}" r="5" fill="#FFFFFF" opacity="0.9"/></g>` : '')).join('')
      : '';
    const hoofSVG = side ? HOOVES.map(([x, y], i) => `<circle class="hoof" data-i="${i}" cx="${x.toFixed(0)}" cy="${(y - 8).toFixed(0)}" r="20" fill="${mode === 'hooves' && picked[i] ? '#5FB36F' : 'transparent'}" opacity="0.8" ${mode === 'hooves' && !picked[i] ? 'stroke="#FFD23F" stroke-width="4" stroke-dasharray="6 5"' : ''}/>`).join('') : '';
    const gleam = side && (done.brush || done.wash) ? `<path d="M${PW * 0.3} ${PH * 0.31} Q${PW * 0.43} ${PH * 0.26} ${PW * 0.6} ${PH * 0.29}" stroke="#FFFBF2" stroke-width="10" stroke-linecap="round" fill="none" opacity="${done.wash ? 0.7 : 0.5}"/>` : '';
    const sparkle = done.wash && side ? [[200, 200], [380, 190], [500, 90]].map(([x, y]) => `<path d="M${x} ${y - 14} L${x + 4} ${y - 4} L${x + 14} ${y} L${x + 4} ${y + 4} L${x} ${y + 14} L${x - 4} ${y + 4} L${x - 14} ${y} L${x - 4} ${y - 4} Z" fill="#FFFBF2" opacity="0.9"/>`).join('') : '';
    $('gr-stage').innerHTML = `<div class="gr-art view-${view}"><img id="gr-art" alt="${name}" ${artUrl ? `src="${artUrl}"` : ''}><svg viewBox="0 0 ${PW} ${PH}" aria-hidden="true">${gleam}${sparkle}${dustSVG}${sudSVG}${hoofSVG}</svg></div>`;
    $('gr-stage').classList.toggle('working', mode !== 'style');
    root.querySelectorAll<SVGGElement>('.dust').forEach((g) => {
      const i = Number(g.dataset.i);
      g.style.opacity = String(g.classList.contains('sud') ? suds[i] / SCRUBS_PER_SUD : dust[i] / RUBS_PER_SPOT);
    });
    root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  }

  function careButtons(): void {
    const b = $('gr-brush');
    const h = $('gr-hooves');
    const w = $('gr-wash');
    b.innerHTML = done.brush ? '<b>Brush ✓</b><span>Shiny this week</span>' : mode === 'brush' ? '<b>Brushing…</b><span>Rub the dust spots</span>' : '<b>Brush coat</b><span>Rub off the dust · Trust</span>';
    h.innerHTML = done.hooves ? '<b>Hooves ✓</b><span>All clean this week</span>' : mode === 'hooves' ? '<b>Picking…</b><span>Tap each hoof</span>' : '<b>Pick hooves</b><span>Tap all four · Trust</span>';
    w.innerHTML = done.wash ? '<b>Bath ✓</b><span>Squeaky clean</span>' : mode === 'wash' ? '<b>Scrubbing…</b><span>Pop the suds</span>' : '<b>Give a bath</b><span>Scrub the suds · weekly</span>';
    b.toggleAttribute('disabled', done.brush);
    h.toggleAttribute('disabled', done.hooves);
    w.toggleAttribute('disabled', done.wash);
    b.classList.toggle('on', mode === 'brush');
    h.classList.toggle('on', mode === 'hooves');
    w.classList.toggle('on', mode === 'wash');
  }

  function chip(label: string, on: boolean, data: string, swatch?: string, extra = ''): string {
    return `<button class="gr-chip${on ? ' on' : ''}${extra}" data-v="${data}" aria-pressed="${on}">${swatch !== undefined ? `<i style="background:${swatch || o.horse.color}"></i>` : ''}${label}</button>`;
  }
  const toggle = (k: 'pad' | 'wraps' | 'crown' | 'polish', label: string) => chip(label, look[k], `toggle:${k}`);

  function maskNote(): string {
    const m = maskById(look.mask);
    if (!m) return `<p class="gr-note">${MASKS.length - o.masks.length ? `${o.masks.length} of ${MASKS.length} masks found. More are in the Shop, buried on the ranch, or won in big races.` : 'Every mask found!'}</p>`;
    const fit = m.helps ? (m.helps === o.temperament ? `<b class="gr-fit">★ Suits ${name}! ${HELP_TEXT[m.help!]}</b>` : `<span>★ Helps a ${TEMP_LABEL[m.helps]} horse. ${name} is ${TEMP_LABEL[o.temperament]}, so it's just for looks here.</span>`) : '';
    return `<p class="gr-note"><b>${m.name}.</b> ${m.blurb} ${fit}</p>`;
  }

  function chips(): void {
    let html = '';
    if (tab === 'head') {
      const owned = MASKS.filter((m) => o.masks.includes(m.id));
      const locked = MASKS.filter((m) => !o.masks.includes(m.id));
      html = '<div class="gr-sub">Mask</div>'
        + chip('No mask', !look.mask, 'mask:')
        + owned.map((m) => chip(`${m.helps ? '★ ' : ''}${m.name}`, look.mask === m.id, `mask:${m.id}`, m.color, ' mask')).join('')
        + locked.map((m) => `<button class="gr-chip locked" disabled title="${SOURCE_TEXT[m.source]}">🔒 ${m.helps ? '★ ' : ''}${SOURCE_TEXT[m.source] ? '???' : m.name}</button>`).join('')
        + maskNote()
        + '<div class="gr-sub">Forelock</div>' + FORELOCK.map(([v, l]) => chip(l, look.forelock === v, `forelock:${v}`)).join('')
        + '<div class="gr-sub">Extras</div>' + toggle('crown', 'Flower crown');
    }
    if (tab === 'neck') {
      html = '<div class="gr-sub">Mane</div>' + MANE.map(([v, l]) => chip(l, look.mane === v, `mane:${v}`)).join('')
        + '<div class="gr-sub">Bows</div>' + BOWS.map(([v, l]) => chip(l, look.bow === v, `bow:${v}`)).join('')
        + '<div class="gr-sub">Ribbon color</div>'
        + [...BOW_COLORS, ...ownedBowColors()].map(([v, l]) => chip(l, look.bowColor === v, `bowColor:${v}`, v)).join('');
    }
    if (tab === 'body') {
      html = '<div class="gr-sub">Saddle pad</div>' + toggle('pad', 'Saddle pad');
      const pads = ownedPadColors();
      html += '<div class="gr-sub">Pad color</div>' + [['', 'Silks'] as [string, string], ...pads].map(([v, l]) => chip(l, (look.padColor ?? '') === v, `padColor:${v}`, v)).join('');
      if (!pads.length) html += '<p class="gr-note">More pad colours in the Shop.</p>';
    }
    if (tab === 'legs') {
      html = '<div class="gr-sub">Tail</div>' + TAIL.map(([v, l]) => chip(l, look.tail === v, `tail:${v}`)).join('')
        + '<div class="gr-sub">Legs</div>' + toggle('wraps', 'Leg wraps') + toggle('polish', 'Hoof polish');
    }
    if (tab === 'outfits') {
      html = '<p class="gr-note">Save up to three whole looks and switch between them in one tap.</p>' + outfits.map((f, i) => `<div class="gr-outfit">
        <b>Outfit ${i + 1}</b><span>${f ? outfitLine(f) : 'Empty'}</span>
        ${f ? `<button class="gr-chip" data-outfit="wear:${i}">Wear</button>` : ''}
        <button class="gr-chip${f ? ' ghosty' : ''}" data-outfit="save:${i}">${f ? 'Save over' : 'Save this look'}</button></div>`).join('');
    }
    $('gr-chips').innerHTML = html;
    root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  }
  function outfitLine(f: Look): string {
    const bits = [maskById(f.mask)?.name, f.mane !== 'loose' ? MANE.find(([v]) => v === f.mane)?.[1] : '', f.bow !== 'none' ? 'bows' : '', f.pad ? 'pad' : '', f.crown ? 'crown' : '', f.wraps ? 'wraps' : ''].filter(Boolean);
    return bits.length ? bits.join(' · ') : 'Plain and simple';
  }

  function setTab(t: Tab): void {
    tab = t;
    if (t === 'head' && view !== 'front') view = 'face';
    else if (view === 'face' && t !== 'head') view = 'side';
    chips();
    draw();
  }

  function setMode(m: typeof mode): void {
    mode = m;
    if (m !== 'style') view = 'side';
    if (m === 'brush') msg('Rub over the dust spots to brush them off.');
    if (m === 'hooves') msg('Tap each hoof to pick it clean.');
    if (m === 'wash') msg('Scrub the suds away! Keep rubbing each bubble.');
    careButtons();
    draw();
  }

  function finishCare(kind: CareKind): void {
    done[kind] = true;
    mode = 'style';
    msg(o.onCare(kind));
    careButtons();
    draw();
  }

  function rubAt(x: number, y: number): void {
    const el = document.elementFromPoint(x, y)?.closest<SVGGElement>('.dust');
    if (!el) return;
    const i = Number(el.dataset.i);
    const wash = el.classList.contains('sud');
    const left = wash ? suds : dust;
    if (left[i] <= 0) return;
    left[i]--;
    el.style.opacity = String(left[i] / (wash ? SCRUBS_PER_SUD : RUBS_PER_SPOT));
    if (left[i] <= 0) el.remove();
    if (left.every((d) => d <= 0)) finishCare(wash ? 'wash' : 'brush');
  }

  function pickAt(x: number, y: number): void {
    // Hooves are small, so accept taps a little around them.
    const box = $('gr-stage').getBoundingClientRect();
    let best = -1;
    let bestD = Infinity;
    root.querySelectorAll<SVGCircleElement>('.hoof').forEach((h) => {
      const r = h.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
      if (d < bestD && !picked[Number(h.dataset.i)]) { bestD = d; best = Number(h.dataset.i); }
    });
    if (best < 0 || bestD > box.width * 0.09 || picked[best]) return;
    picked[best] = true;
    const left = picked.filter((p) => !p).length;
    msg(left ? `Clean! ${left} to go.` : '');
    draw();
    if (!left) finishCare('hooves');
  }

  const stage = $('gr-stage');
  const rubbing = () => mode === 'brush' || mode === 'wash';
  stage.addEventListener('pointerdown', (e) => {
    if (rubbing()) { e.preventDefault(); rubAt(e.clientX, e.clientY); }
    if (mode === 'hooves') { e.preventDefault(); pickAt(e.clientX, e.clientY); }
  });
  stage.addEventListener('pointermove', (e) => {
    if (rubbing() && (e.buttons || e.pointerType === 'mouse')) rubAt(e.clientX, e.clientY);
  });
  $('gr-brush').addEventListener('click', () => { if (!done.brush) setMode(mode === 'brush' ? 'style' : 'brush'); });
  $('gr-hooves').addEventListener('click', () => { if (!done.hooves) setMode(mode === 'hooves' ? 'style' : 'hooves'); });
  $('gr-wash').addEventListener('click', () => { if (!done.wash) setMode(mode === 'wash' ? 'style' : 'wash'); });
  $('gr-yard').addEventListener('click', (e) => {
    const p = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-prop]')?.dataset.prop;
    if (!p) return;
    if (p === 'brush') { if (!done.brush) setMode('brush'); else msg(`${name} is already brushed this week.`); return; }
    if (p === 'wash') { if (!done.wash) setMode('wash'); else msg(`${name} already had a bath this week.`); return; }
    setTab(p as Tab);
    $('gr-tabs').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  $('gr-views').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-view]');
    if (!b || mode !== 'style') return;
    view = b.dataset.view as View;
    draw();
  });
  $('gr-tabs').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-tab]');
    if (b) setTab(b.dataset.tab as Tab);
  });
  $('gr-chips').addEventListener('click', (e) => {
    const of = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-outfit]');
    if (of) {
      const [act, n] = of.dataset.outfit!.split(':');
      const i = Number(n);
      if (act === 'save') { outfits[i] = { ...look }; outfits = [...outfits]; o.onOutfits(outfits); msg(`Saved as Outfit ${i + 1}.`); }
      else if (outfits[i]) { look = { ...outfits[i]! }; if (look.mask && !o.masks.includes(look.mask)) look.mask = ''; o.onLook(look); msg(`Wearing Outfit ${i + 1}.`); }
      chips();
      draw();
      return;
    }
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-v]');
    if (!b) return;
    const [k, v] = b.dataset.v!.split(':');
    if (k === 'toggle') { const key = v as keyof Pick<Look, 'pad' | 'wraps' | 'crown' | 'polish'>; look = { ...look, [key]: !look[key] }; }
    else look = { ...look, [k]: v };
    if (k === 'bowColor' && look.bow === 'none') look.bow = 'mane';
    if (k === 'padColor') look.pad = true;
    if (k === 'mask' && v && view !== 'front') view = 'face';
    o.onLook(look);
    chips();
    draw();
  });
  $('gr-back').addEventListener('click', o.onBack);

  careButtons();
  chips();
  view = 'side';
  draw();
  return () => { /* listeners live on elements that are replaced next time */ };
}
