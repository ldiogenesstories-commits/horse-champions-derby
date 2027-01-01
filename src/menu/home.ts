// Home menu: the felt meadow from the intro, your horse and jockey in the middle,
// and the main buttons. My Stable, Shop, How to Play and Options open as pages here.
import type { HorseDef } from '../sim/types';
import type { Jockey } from '../game/jockey';
import type { Look } from '../game/horseBody';
import { puppetFrames } from '../game/puppet';
import { portraitSVG } from '../game/bust';
import { hd, hdCoin, hdShort } from '../game/money';
import { LOGO } from '../game/transitions';
import { coinSound, isMuted, setMuted } from '../game/sfx';
import { setStickSide, stickSide } from '../game/stickSide';
import { replayTour } from '../tour/tour';
import { audioCredits } from '../game/audioAssets';
import {
  buyHorseSlot, buyItem, claimFreeHorse, emptySlots, freeHorseReady, getProfile, owns, wallet,
  FREE_HORSE_RACES, MAX_SLOTS, nextStallCost, PRIZES, STALL_COSTS, type HorseSummary,
} from '../profile/profile';
import { SHOP, SHOP_SECTIONS, type ShopItem } from '../profile/shop';
import { decorPreview } from '../profile/decor';
import { silksDefs } from '../game/jockey';
import { bredCount } from '../profile/coatBook';
import { PATTERN_IDS } from '../sim/coatGenes';
import { LANG, LANGS, type Lang, num } from '../i18n/i18n';
import { CAREER_RACES } from '../career/career';
import { enterScreen, setSharing, sharingState } from '../stats/stats';
import { askStats } from '../stats/ask';
import hills from '../game/scenery/hills.webp';
import sun from '../game/scenery/sun.webp';
import cloud1 from '../game/scenery/cloud1.webp';
import cloud2 from '../game/scenery/cloud2.webp';
import tree1 from '../game/scenery/tree1.webp';
import tree2 from '../game/scenery/tree2.webp';
import tree3 from '../game/scenery/tree3.webp';

export interface HomeOpts {
  horse: () => HorseDef;
  look: () => Look;
  jockey: () => Jockey;
  /** The active horse, for My Stable and the Continue button. */
  live: () => Omit<HorseSummary, 'id' | 'active'>;
  summaries: () => HorseSummary[];
  hasHorse: () => boolean;
  /** Still breeding the first two horses (no random horses yet). */
  mustBreed: () => boolean;
  onContinue: () => void;
  onFamily: () => void;
  onBigScreen: () => void;
  onHall: () => void;
  onCoats: () => void;
  onIntro: () => void;
  /** Change the game's language and come back to the home screen. */
  onLang: (l: Lang) => void;
  onBackup: () => void;
  onSwitch: (id: string) => void;
  /** Fill an empty stall: breed a foal (always offered), or a random horse. Returns an error to show, if any. */
  onNewHorse: (kind: 'random' | 'breed') => string | void;
}

type Page = 'menu' | 'stable' | 'shop' | 'howto' | 'options';
const esc = (t: string) => t.replace(/[<>&"]/g, '');

const BACKDROP = `
  <div class="hm-sky"></div>
  <img class="hm-pop" src="${sun}" alt="" style="left:4%;top:6%;width:min(14vw,120px)">
  <img class="hm-pop hm-drift" src="${cloud1}" alt="" style="left:22%;top:8%;width:min(18vw,170px)">
  <img class="hm-pop hm-drift slow" src="${cloud2}" alt="" style="left:64%;top:4%;width:min(16vw,150px)">
  <img class="hm-pop" src="${hills}" alt="" style="left:-4%;bottom:22%;width:108%">
  <img class="hm-pop" src="${tree3}" alt="" style="left:6%;bottom:30%;width:min(9vw,80px)">
  <img class="hm-pop" src="${tree1}" alt="" style="right:5%;bottom:28%;width:min(11vw,100px)">
  <img class="hm-pop" src="${tree2}" alt="" style="left:72%;bottom:34%;width:min(7vw,64px)">
  <div class="hm-ground"></div>`;

export function runHome(root: HTMLElement, o: HomeOpts): { refresh: () => void; openStable: (from: { label: string; back: () => void }) => void } {
  let page: Page = 'menu';
  let howStep = 0;
  /** Opened from somewhere other than the menu: where the back button goes instead. */
  let cameFrom: { label: string; back: () => void } | null = null;
  let confirmId = '';
  let horseKey = '';
  root.innerHTML = `<div class="hm-back">${BACKDROP}</div><div class="hm-front" id="hm-front"></div>`;
  const front = root.querySelector('#hm-front') as HTMLElement;

  const walletChip = () => `<div class="hm-wallet" title="${num(wallet())} Horse Dollars">${hdCoin(22)}<b>${hdShort(wallet())}</b></div>`;

  function render(): void {
    if (page === 'menu') menu();
    else if (page === 'stable') myStable();
    else if (page === 'shop') shop();
    else if (page === 'howto') howTo();
    else options();
  }

  // ---------- Main menu ----------
  function menu(): void {
    const l = o.live();
    const status = l.retired ? 'Retired · start a new horse' : `Race ${Math.min(CAREER_RACES, l.races + 1)} of ${CAREER_RACES}`;
    front.innerHTML = `
      <div class="hm-top">
        <button class="hm-icon" id="hm-snd" aria-label="Sound">${isMuted() ? '🔇' : '🔊'}</button>
        ${walletChip()}
      </div>
      <div class="hm-logo">${LOGO}</div>
      <div class="hm-horse" id="hm-horse"></div>
      <div class="hm-panel">
        ${o.hasHorse() ? `<button class="hm-continue" id="hm-continue">
          <span class="hm-face">${portraitSVG(o.horse(), 52)}</span>
          <span><b>Continue</b><small>${esc(l.name)} · ${status}</small></span>
        </button>` : `<button class="hm-continue" id="hm-continue">
          <span class="hm-face hm-stall">🐣</span>
          <span><b>Breed your first horse</b><small>Pick a mare and a stallion to start your stable</small></span>
        </button>`}
        <div class="hm-grid">
          <button class="hm-btn" data-go="stable"><i>🐴</i>My Stable</button>
          <button class="hm-btn" data-go="family"><i>👪</i>Family Race</button>
          <button class="hm-btn" data-go="big"><i>📺</i>Big Screen</button>
          <button class="hm-btn" data-go="hall"><i>🏆</i>Hall of Fame</button>
          <button class="hm-btn" data-go="shop"><i>🛍️</i>Shop</button>
          <button class="hm-btn" data-go="howto"><i>❓</i>How to Play</button>
        </div>
        <div class="hm-foot">
          <button class="hm-link" data-go="options">⚙️ Options</button>
          <button class="hm-link" data-go="options" aria-label="Language">🌐 ${LANGS.find((l) => l.id === LANG)!.name}</button>
          <button class="hm-link" data-go="intro">▶ Play intro</button>
        </div>
      </div>`;
    front.querySelector('#hm-continue')!.addEventListener('click', o.onContinue);
    front.querySelector('#hm-snd')!.addEventListener('click', () => { setMuted(!isMuted()); menu(); });
    front.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => b.addEventListener('click', () => {
      const g = b.dataset.go!;
      if (g === 'family') o.onFamily();
      else if (g === 'big') o.onBigScreen();
      else if (g === 'hall') o.onHall();
      else if (g === 'intro') o.onIntro();
      else go(g as Page);
    }));
    horseKey = '';
    if (o.hasHorse()) void drawHorse();
  }

  async function drawHorse(): Promise<void> {
    const h = o.horse();
    const key = JSON.stringify([h.name, h.coat, h.marking, h.pattern, h.color, o.look(), o.jockey()]);
    if (key === horseKey) return;
    horseKey = key;
    const [c] = await puppetFrames(h, o.jockey(), 1, 520, { mode: 'stand', look: o.look() });
    const box = front.querySelector('#hm-horse');
    if (!box || key !== horseKey) return;
    c.className = 'hm-horse-c';
    box.replaceChildren(c);
  }

  const pageHead = (title: string, eyebrow: string) => `
    <div class="hm-page-head">
      <button class="ghost small" id="hm-home">← ${cameFrom?.label ?? 'Home'}</button>
      ${walletChip()}
    </div>
    <div class="eyebrow">${eyebrow}</div><h1>${title}</h1>`;
  function wireHome(): void { front.querySelector('#hm-home')?.addEventListener('click', () => { const c = cameFrom; cameFrom = null; if (c) c.back(); else go('menu'); }); }

  // ---------- My Stable ----------
  function myStable(): void {
    const p = getProfile();
    const list = o.summaries();
    const cards = list.map((h) => `
      <div class="hm-hcard${h.active ? ' active' : ''}${h.retired ? ' retired' : ''}">
        <span class="hm-face">${h.horse || h.active ? portraitSVG((h.active ? o.horse() : h.horse) as HorseDef, 56) : ''}</span>
        <span class="hm-hinfo"><b>${esc(h.name)}</b>
          <small>${h.retired ? 'Retired · ready for a new horse' : `${h.races} of ${CAREER_RACES} races · ${h.wins} win${h.wins === 1 ? '' : 's'}`}</small></span>
        ${h.active ? '<span class="hm-tag">Riding now</span>' : `<button class="big go small-btn" data-ride="${h.id}">${h.retired ? 'Open' : 'Ride'}</button>`}
      </div>`).join('');
    const empties = Array.from({ length: emptySlots() }, () => `
      <div class="hm-hcard empty">
        <span class="hm-face hm-stall">🚪</span>
        <span class="hm-hinfo"><b>Empty stall</b><small>${o.mustBreed() ? 'Breed a foal to fill it' : 'Bring in a new horse'}</small></span>
        <span class="hm-two"><button class="big go small-btn" data-new="breed">Breed a foal</button>${o.mustBreed() ? '' : '<button class="big ghost small-btn" data-new="random">Random horse</button>'}</span>
      </div>`).join('');
    let locked = '';
    if (p.slots < MAX_SLOTS) {
      const free = freeHorseReady();
      const freeLine = p.freeHorseClaimed ? '' : free
        ? '<button class="big go small-btn" id="hm-claim">Claim free horse!</button>'
        : `<small>Free horse after ${FREE_HORSE_RACES} races (${Math.min(p.totalRaces, FREE_HORSE_RACES)}/${FREE_HORSE_RACES})</small>`;
      const can = wallet() >= nextStallCost();
      locked = `
      <div class="hm-hcard locked">
        <span class="hm-face hm-stall">🔒</span>
        <span class="hm-hinfo"><b>New stall</b>${freeLine}</span>
        <button class="big ${can ? 'go' : 'ghost'} small-btn" id="hm-buy" ${can ? '' : 'disabled'}>Buy ${hd(nextStallCost())}</button>
      </div>
      <p class="muted hm-note">${p.slots} of ${MAX_SLOTS} stalls open.${can ? '' : ` The next stall costs ${hd(nextStallCost())}. Each one costs more than the last.`}</p>`;
    } else locked = `<p class="muted hm-note">Your stable is full: ${MAX_SLOTS} of ${MAX_SLOTS} stalls.</p>`;
    front.innerHTML = `<div class="hm-page">${pageHead('My Stable', `${list.length} horse${list.length === 1 ? '' : 's'}`)}
      <button class="big ghost hm-coats" id="hm-coats">📖 Coat Book · ${bredCount()} of ${PATTERN_IDS.length} rare coats bred</button>
      <div class="hm-list">${cards}${empties}${locked}</div><p class="br-err muted" id="hm-err"></p></div>`;
    wireHome();
    front.querySelectorAll<HTMLButtonElement>('[data-ride]').forEach((b) => b.addEventListener('click', () => o.onSwitch(b.dataset.ride!)));
    front.querySelectorAll<HTMLButtonElement>('[data-new]').forEach((b) => b.addEventListener('click', () => {
      const err = o.onNewHorse(b.dataset.new as 'random' | 'breed');
      if (err) (front.querySelector('#hm-err') as HTMLElement).textContent = err;
    }));
    front.querySelector('#hm-coats')!.addEventListener('click', o.onCoats);
    front.querySelector('#hm-claim')?.addEventListener('click', () => { claimFreeHorse(); myStable(); });
    front.querySelector('#hm-buy')?.addEventListener('click', (e) => {
      const b = e.currentTarget as HTMLButtonElement;
      if (confirmId !== 'stall') { confirmId = 'stall'; b.innerHTML = `Tap again: ${hd(nextStallCost())}`; return; }
      confirmId = '';
      if (buyHorseSlot()) coinSound();
      myStable();
    });
  }

  // ---------- Shop ----------
  function swatch(i: ShopItem): string {
    if (i.kind === 'decor') return `<span class="hm-sw decor">${decorPreview(i.value)}</span>`;
    if (i.kind === 'facility') return `<span class="hm-sw hm-fac">${i.value === 'track' ? '🏟️' : '🛁'}</span>`;
    if (i.kind === 'silks') {
      const j = o.jockey();
      const { defs, fill } = silksDefs({ ...j, pattern: i.value as Jockey['pattern'] });
      return `<span class="hm-sw"><svg viewBox="0 0 40 40" width="40" height="40"><defs>${defs}</defs><rect x="3" y="3" width="34" height="34" rx="8" fill="${fill}" stroke="#2B2118" stroke-width="3"/></svg></span>`;
    }
    return `<span class="hm-sw"><i style="background:${i.value}"></i></span>`;
  }
  function shop(): void {
    const sections = SHOP_SECTIONS.map((s) => `
      <div class="card hm-shop-sec"><div class="card-title">${s.title}</div><p class="muted hm-note">${s.note}</p>
        <div class="hm-items">${SHOP.filter((i) => i.kind === s.kind).map((i) => {
          const have = owns(i.id);
          const can = wallet() >= i.price;
          return `<div class="hm-item${have ? ' owned' : ''}">${swatch(i)}<b>${i.label}</b>${i.kind === 'facility' && i.blurb ? `<small class="muted">${i.blurb}</small>` : ''}
            ${have ? '<span class="hm-tag">Owned ✓</span>'
              : `<button class="hm-buy${can ? '' : ' poor'}" data-buy="${i.id}" ${can ? '' : 'disabled'}>${confirmId === i.id ? 'Tap to confirm' : hd(i.price)}</button>`}</div>`;
        }).join('')}</div></div>`).join('');
    front.innerHTML = `<div class="hm-page">${pageHead('Shop', 'Spend your race winnings')}
      <p class="muted">Win Horse Dollars in every race: ${PRIZES.slice(0, 3).map((p, i) => `${['1st', '2nd', '3rd'][i]} ${hd(p)}`).join(' · ')}. Event races pay extra.</p>
      ${sections}</div>`;
    wireHome();
    front.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.buy!;
      const item = SHOP.find((x) => x.id === id)!;
      if (confirmId !== id) { confirmId = id; shop(); return; }
      confirmId = '';
      if (buyItem(id, item.price)) coinSound();
      const y = front.scrollTop;
      shop();
      front.scrollTop = y;
    }));
  }

  // ---------- How to Play ----------
  const STEPS: { ico: string; title: string; text: string }[] = [
    { ico: '🐴', title: 'Raise a champion', text: 'Each horse has a career of up to 25 races. Between races you care for it in the stable or out on the ranch, then retire it into the Hall of Fame.' },
    { ico: '📈', title: 'Every horse has a prime', text: 'Some horses peak early, some late. After its prime a horse slowly slips and trains less well, so don\'t wait too long to race. Too many weeks off in a row makes a horse rusty.' },
    { ico: '🌅', title: '3 actions make a game week', text: 'A game week is 3 actions (train, feed, groom or rest), then a race or another week of training. It isn\'t a real week: play as many as you like. A career lasts up to 25 races or 50 weeks, whichever comes first.' },
    { ico: '🏋️', title: 'Training drills', text: 'Drills are quick mini-games that raise stats like Speed, Stamina and Gate. Better grades mean bigger gains, up to the max of each horse\'s individual capabilities.' },
    { ico: '🔔', title: 'The start', text: 'Your horse waits in the gate. Tap the moment the bell rings, but not before! Gate Skill makes the timing more forgiving. Then ride alongside your horse and tap as its front hoof lands, to settle into a rhythm.' },
    { ico: '💛', title: 'Trust and grooming', text: 'Brushing, hoof care, the right food and greeting your horse after a race build Trust. Every horse has a Need: learn what makes yours happy.' },
    { ico: '🏁', title: 'Race day', text: 'Pick a race plan, then ride: hold to save energy, whip in the final stretch. The home stretch is seen from alongside: drag up or down to change lanes. Hit the line almost level and it goes to a photo! Prize money is paid for 1st to 5th, and events pay extra.' },
    { ico: '🏟️', title: 'Classes and big races', text: 'Every horse starts in Maiden races and moves up by winning: Novice, Graded, Stakes, then Grand Prix. Four big races land on fixed weeks (Spring Classic wk 12, Royal Derby wk 24, Autumn Sprint Cup wk 34, Grand Championship wk 45). Time your horse\'s prime for them!' },
    { ico: '⚔️', title: 'Rivals', text: 'Baron Blackthorn, Lady Starling, Ironclad Duke and Whirlwind Wren climb the ladder with you. They show up in some races and all of the big ones. Your head-to-head record is kept.' },
    { ico: '🎟️', title: 'Entry fees and entering up', text: 'Higher classes and big races charge an entry fee. Feeling brave? Enter up a class for bigger prizes; a win counts double toward moving up.' },
    { ico: '🏆', title: 'Hall of Fame', text: 'After 25 races your horse retires with a card. Share its code or QR so family can add it to their Hall too.' },
    { ico: '🧬', title: 'Breeding', text: 'Breed a foal for any empty stall. Use your own retired horses, visiting horses, or a friend\'s horse by code or QR. Each horse can have 6 foals: friends get at most 4, one per code, and 2 are always yours. Foals inherit coats, markings, stats and star traits. Champion ancestors lift hidden peaks.' },
    { ico: '✨', title: 'Rare coats', text: 'Some horses hide a rare coat in their genes. The vet can spot it near the end of a career. Breed two horses that carry the same coat for a 1 in 4 chance the foal wears it. Miss, and the next try is 1 in 2, then certain. Track them all in your Coat Book, in My Stable.' },
    { ico: '🐎', title: 'Your stable', text: `You start with 2 empty stalls and breed your first 2 horses, one at a time, from visiting horses. Earn a free stall after ${FREE_HORSE_RACES} races, or buy more with Horse Dollars: they start at ${hd(STALL_COSTS[0])} and cost more each time. Up to ${MAX_SLOTS} horses.` },
    { ico: '👪', title: 'Family Race and Big Screen', text: 'Family Race: everyone races from their own phone. Big Screen: show the race on a TV or computer and steer from your phone.' },
    { ico: '🛍️', title: 'The Shop', text: 'Spend Horse Dollars on ribbon colors, saddle pads, silks patterns, barn decor and ranch upgrades.' },
  ];
  function howTo(): void {
    const s = STEPS[howStep];
    front.innerHTML = `<div class="hm-page">${pageHead('How to Play', `Step ${howStep + 1} of ${STEPS.length}`)}
      <div class="card hm-how"><div class="hm-how-ico">${s.ico}</div><h2>${s.title}</h2><p>${s.text}</p></div>
      <div class="hm-dots">${STEPS.map((_, i) => `<i class="${i === howStep ? 'on' : ''}"></i>`).join('')}</div>
      <div class="hm-how-nav">
        <button class="big ghost" id="hm-prev" ${howStep ? '' : 'disabled'}>Back</button>
        <button class="big go" id="hm-next">${howStep === STEPS.length - 1 ? 'Done' : 'Next'}</button>
      </div>
      <button class="big ghost" id="hm-tour">🐦 Replay bird tour</button></div>`;
    wireHome();
    front.querySelector('#hm-tour')!.addEventListener('click', () => { replayTour(); howStep = 0; go('menu'); });
    front.querySelector('#hm-prev')!.addEventListener('click', () => { howStep = Math.max(0, howStep - 1); howTo(); });
    front.querySelector('#hm-next')!.addEventListener('click', () => {
      if (howStep === STEPS.length - 1) { howStep = 0; go('menu'); } else { howStep++; howTo(); }
    });
  }

  // ---------- Options ----------
  function options(): void {
    const share = sharingState();
    front.innerHTML = `<div class="hm-page">${pageHead('Options', 'Settings')}
      <div class="card hm-opts">
        <button class="big ghost" id="hm-o-snd">${isMuted() ? '🔇 Sound is off' : '🔊 Sound is on'}</button>
        <button class="big ghost" id="hm-o-stick">${stickSide() === 'left' ? '🕹 Joystick starts on the left' : '🕹 Joystick starts on the right'}</button>
        <button class="big ghost" id="hm-o-intro">▶ Replay the intro</button>
        <button class="big ghost" id="hm-o-backup">☁️ Backup &amp; restore</button>
        ${share ? `<button class="big ghost" id="hm-o-stats">📊 ${share === 'ask' ? 'Play stats: answer the age question' : share === 'on' ? 'Play stats are on' : 'Play stats are off'}</button>` : ''}
      </div>
      <div class="card"><div class="card-title">🌐 Language</div>
        <div class="hm-langs" role="group" aria-label="Language">${LANGS.map((l) => `<button class="big ${l.id === LANG ? 'go' : 'ghost'}" lang="${l.id}" data-lang="${l.id}" aria-pressed="${l.id === LANG}">${l.name}${l.id === LANG ? ' ✓' : ''}</button>`).join('')}</div></div>
      <div class="card"><div class="card-title">Credits</div>
        <p>Horse Champions Derby: a family game by J.O., inspired by the arcade horse-racing games he loves.</p>
        <p class="muted">Built with Claude. Most music and sound effects are made live in the browser. Recorded sounds, from Freesound.org:</p>
        <ul class="muted hm-credits">${audioCredits().map((c) => `<li>&ldquo;${esc(c.title)}&rdquo; by <a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.by)}</a> (${esc(c.license)})${c.note ? `, ${esc(c.note)}` : ''}</li>`).join('')}</ul></div></div>`;
    wireHome();
    front.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.lang !== LANG) o.onLang(b.dataset.lang as Lang); }));
    front.querySelector('#hm-o-snd')!.addEventListener('click', () => { setMuted(!isMuted()); options(); });
    front.querySelector('#hm-o-stick')!.addEventListener('click', () => { setStickSide(stickSide() === 'right' ? 'left' : 'right'); options(); });
    front.querySelector('#hm-o-intro')!.addEventListener('click', o.onIntro);
    front.querySelector('#hm-o-backup')!.addEventListener('click', o.onBackup);
    front.querySelector('#hm-o-stats')?.addEventListener('click', () => {
      if (share === 'ask') void askStats(true).then(options);
      else { setSharing(share === 'off'); options(); }
    });
  }

  function go(p: Page): void {
    page = p;
    confirmId = '';
    front.scrollTop = 0;
    root.classList.toggle('hm-paged', p !== 'menu');
    enterScreen(p === 'stable' ? 'mystable' : p); // the barn screen is already called 'stable'
    render();
  }

  return { refresh: () => { cameFrom = null; go('menu'); }, openStable: (from) => { cameFrom = from; go('stable'); } };
}
