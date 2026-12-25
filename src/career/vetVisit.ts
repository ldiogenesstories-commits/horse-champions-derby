// The vet's visit, near the end of a career: Dr. Clover passes her lens over the horse, and the
// rare coat hiding in its genes shows through the glass.
import { esc } from '../net/clean';
import type { HorseDef } from '../sim/types';
import type { Look } from '../game/horseBody';
import { PATTERN_NAME, type PatternId } from '../sim/coatGenes';
import { puppetFrames } from '../game/puppet';
import { curtainSwish, victoryFanfare } from '../game/sfx';
import { playSample } from '../game/audioAssets';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** `found`: the pattern(s) this horse carries, one or two. Resolves when the player taps on. */
export async function runVetVisit(horse: HorseDef, look: Look, found: PatternId[]): Promise<void> {
  const root = document.createElement('div');
  root.className = 'grow vet';
  root.dataset.scene = 'barn';
  root.innerHTML = `
    <div class="grow-bg"><div class="grow-floor"></div><div class="grow-glow"></div></div>
    <div class="grow-stage"><div class="vet-horse"><img class="vet-plain" alt=""><div class="vet-lens" hidden><img alt=""></div></div></div>
    <div class="grow-fx"></div>
    <div class="grow-panel" hidden></div>`;
  document.body.append(root);
  const panel = root.querySelector('.grow-panel') as HTMLElement;
  const box = root.querySelector('.vet-horse') as HTMLElement;
  const lens = root.querySelector('.vet-lens') as HTMLElement;
  const inner = lens.querySelector('img')!;
  const fx = root.querySelector('.grow-fx') as HTMLElement;
  const name = esc(horse.name);
  const say = (html: string, button?: string): Promise<void> => new Promise((res) => {
    panel.hidden = false;
    panel.innerHTML = `${html}${button ? `<div class="grow-btns"><button type="button" class="big">${button}</button></div>` : ''}`;
    panel.classList.remove('pop'); void panel.offsetWidth; panel.classList.add('pop');
    root.style.setProperty('--ph', `${panel.offsetHeight}px`);
    const b = panel.querySelector('button');
    if (b) b.addEventListener('click', () => res(), { once: true }); else res();
  });
  const art = async (pattern?: PatternId): Promise<string> =>
    (await puppetFrames({ ...horse, pattern }, null, 1, 620, { mode: 'stand', look }))[0].toDataURL('image/png');

  (root.querySelector('.vet-plain') as HTMLImageElement).src = await art();
  const shots = await Promise.all(found.map(art));
  curtainSwish(true);
  root.classList.add('on');
  await sleep(400);
  await say(`<p class="grow-eyebrow">A visit from the vet</p><p class="grow-big">Dr. Clover is here to see ${name}</p><p class="grow-sub">“What a career! Let me have a good look before it wraps up.”</p>`, 'Say hello');

  await say('<p class="grow-big">Hold still…</p><p class="grow-sub">Dr. Clover leans in with her lens.</p>');
  // The lens glides from shoulder to rump and back, showing the hidden coat.
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const place = (x: number, y: number): void => {
    const w = box.clientWidth, h = box.clientHeight, r = lens.clientWidth / 2, out = lens.offsetWidth / 2;
    lens.style.transform = `translate(${x * w - out}px, ${y * h - out}px)`;
    inner.style.width = `${w}px`;
    inner.style.transform = `translate(${r - x * w}px, ${r - y * h}px)`;
  };
  inner.src = shots[0];
  lens.hidden = false;
  if (calm) { place(0.4, 0.45); await sleep(1500); } else {
    const T = 3400;
    let swapped = false;
    await new Promise<void>((done) => {
      const t0 = performance.now();
      const step = (now: number): void => {
        const t = Math.min(1, (now - t0) / T);
        if (shots[1] && t > 0.5 && !swapped) { swapped = true; inner.src = shots[1]; }
        const swing = 0.5 - Math.cos(t * Math.PI * 2) / 2;
        place(0.7 - swing * 0.42, 0.4 + Math.sin(t * Math.PI * 3) * 0.05);
        if (t < 1 && root.isConnected) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    place(0.42, 0.42);
    if (shots[1]) inner.src = shots[0];
  }
  victoryFanfare('regular');
  playSample('whinny', 0.7);
  for (let i = 0; i < 30; i++) {
    const s = document.createElement('i');
    s.className = 'grow-spark';
    s.style.cssText = `left:${35 + Math.random() * 30}%;top:${35 + Math.random() * 25}%;--dx:${(Math.random() - 0.5) * 260}px;--dy:${-60 - Math.random() * 190}px;background:${['#FFD23F', '#FFFBF2', '#F7A8B8', '#9CD3EE'][i % 4]}`;
    fx.append(s);
    setTimeout(() => s.remove(), 1400);
  }
  const coats = found.map((p) => PATTERN_NAME[p]).join(' and ');
  await say(`<p class="grow-eyebrow">Well, look at that!</p><p class="grow-big">${name} carries the ${coats} coat${found.length > 1 ? 's' : ''}</p>
    <p class="grow-sub">It's hidden, so you can't see it on ${name}. But a foal could wear it.</p>
    <p class="grow-note">When ${name} retires, breed with another horse that carries ${found.length > 1 ? 'one of them' : PATTERN_NAME[found[0]]}. One will come visiting for ${name}'s first foal.</p>`, 'Wonderful!');
  root.classList.add('out');
  setTimeout(() => root.remove(), 500);
}
