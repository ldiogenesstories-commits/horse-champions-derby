// The hatching moment: Clementine's egg wobbles, the player taps it three times to help,
// the chick bursts out, and the player gives it a name. Skippable by simply tapping along;
// if nobody taps, the egg helps itself after a few seconds.
import { rudeName } from '../game/nameCheck';
import { artUrl } from '../game/friendArt';
import { critterSound, curtainSwish, eggCrack } from '../game/sfx';

const NAMES = ['Peep', 'Nugget', 'Sunny', 'Pip', 'Mochi', 'Biscotti', 'Waffles', 'Pebble'];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Pick a few suggestions (shuffled). */
const suggestions = (n = 4): string[] => [...NAMES].sort(() => Math.random() - 0.5).slice(0, n);

export function cleanChickName(raw: string): string {
  return raw.replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
}

/** Plays the hatching scene; resolves with the chick's name once the player has chosen one. */
export async function runHatching(henName: string): Promise<string> {
  const root = document.createElement('div');
  root.className = 'grow hatch';
  root.dataset.scene = 'barn';
  root.innerHTML = `
    <div class="grow-bg"><div class="grow-floor"></div><div class="grow-glow"></div></div>
    <div class="grow-stage hatch-stage">
      <img class="ht-hen" src="${artUrl('hen')}" alt="">
      <div class="ht-nest">
        <img class="ht-egg wobble" src="${artUrl('egg')}" alt="" draggable="false">
        <img class="ht-shell top" src="${artUrl('shell_top')}" alt="" hidden>
        <img class="ht-shell bottom" src="${artUrl('shell_bottom')}" alt="" hidden>
        <img class="ht-chick" src="${artUrl('chick')}" alt="" hidden>
      </div>
    </div>
    <div class="grow-fx"></div>
    <div class="grow-panel" hidden></div>`;
  document.body.append(root);
  const panel = root.querySelector('.grow-panel') as HTMLElement;
  const egg = root.querySelector('.ht-egg') as HTMLImageElement;
  const chick = root.querySelector('.ht-chick') as HTMLImageElement;
  const shells = root.querySelectorAll<HTMLImageElement>('.ht-shell');
  const fx = root.querySelector('.grow-fx') as HTMLElement;
  const fit = (): void => { root.style.setProperty('--ph', `${panel.hidden ? 150 : panel.offsetHeight}px`); };
  const say = (html: string): void => {
    panel.hidden = false;
    panel.innerHTML = html;
    panel.classList.remove('pop'); void panel.offsetWidth; panel.classList.add('pop');
    fit();
  };
  const sparkle = (n = 26): void => {
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      s.className = 'grow-spark';
      s.style.cssText = `left:${40 + Math.random() * 22}%;top:${48 + Math.random() * 16}%;--dx:${(Math.random() - 0.5) * 260}px;--dy:${-60 - Math.random() * 190}px;background:${['#FFD23F', '#FFFBF2', '#F7A8B8', '#9CD3EE'][i % 4]}`;
      fx.append(s);
      setTimeout(() => s.remove(), 1400);
    }
  };

  curtainSwish(true);
  root.classList.add('on');
  await sleep(500);

  // ---- tap the egg three times ----
  const STEPS = [
    { img: 'egg_crack', line: 'Crack! A tiny line appears.', sub: 'Tap again…' },
    { img: 'egg_hatch', line: 'Peep? Something is looking out!', sub: 'One more tap!' },
  ] as const;
  say(`<p class="grow-eyebrow">The egg is wobbling!</p><p class="grow-big">${esc(henName)}'s egg is hatching</p><p class="grow-sub">Tap the egg to help.</p>`);
  let taps = 0;
  await new Promise<void>((done) => {
    let idle = 0;
    const advance = (): void => {
      idle = 0;
      taps++;
      egg.classList.remove('wobble', 'knock'); void egg.offsetWidth; egg.classList.add('knock');
      if (taps <= STEPS.length) {
        const st = STEPS[taps - 1];
        egg.src = artUrl(st.img);
        eggCrack(false);
        say(`<p class="grow-big">${st.line}</p><p class="grow-sub">${st.sub}</p>`);
        setTimeout(() => { egg.classList.remove('knock'); egg.classList.add('wobble'); }, 450);
      } else {
        clearInterval(timer);
        egg.removeEventListener('pointerdown', advance);
        done();
      }
    };
    egg.addEventListener('pointerdown', advance);
    // Nobody tapping? The egg helps itself every few seconds.
    const timer = window.setInterval(() => { idle++; if (idle >= 4) advance(); }, 1000);
  });

  // ---- burst ----
  eggCrack(true);
  egg.hidden = true;
  shells.forEach((s) => { s.hidden = false; });
  chick.hidden = false;
  chick.classList.add('pop');
  sparkle(34);
  critterSound('chick');
  await sleep(700);
  critterSound('chick');
  await sleep(500);

  // ---- name it ----
  const sug = suggestions();
  const name = await new Promise<string>((res) => {
    say(`
      <p class="grow-eyebrow">It's a chick!</p>
      <p class="grow-big">What will you call it?</p>
      <input class="ht-name" type="text" maxlength="14" placeholder="Name the chick" autocomplete="off" aria-label="Chick's name">
      <div class="ht-chips">${sug.map((n) => `<button type="button" class="ht-chip">${n}</button>`).join('')}</div>
      <div class="grow-btns"><button type="button" class="big ht-go">Welcome to the barn</button></div>`);
    const input = panel.querySelector('.ht-name') as HTMLInputElement;
    panel.querySelectorAll<HTMLButtonElement>('.ht-chip').forEach((b) => b.addEventListener('click', () => { input.value = b.textContent ?? ''; critterSound('chick'); }));
    const go = (): void => {
      if (!rudeName(input.value)) { res(cleanChickName(input.value) || sug[0]); return; }
      input.value = '';
      input.placeholder = 'Try another name!';
      input.focus();
    };
    (panel.querySelector('.ht-go') as HTMLButtonElement).addEventListener('click', go);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });

  say(`<p class="grow-eyebrow">Welcome home</p><p class="grow-big">${esc(name)} the chick</p><p class="grow-sub">${esc(henName)} is very proud.</p>`);
  sparkle(24);
  critterSound('chick');
  await sleep(1700);
  root.classList.add('out');
  setTimeout(() => root.remove(), 500);
  return name;
}
