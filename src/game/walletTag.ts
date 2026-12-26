// The Horse Dollar count shown around the game: a coin and a number. Each one remembers what it last
// showed, so money that changed while it was off screen ticks up (or down) the next time you see it.
import { num } from '../i18n/i18n';
import { onProfileChange, wallet } from '../profile/profile';
import { hdCoin } from './money';

type Style = 'short' | 'full';
/** 950, 84.5K, 1.25M. Rounded down, so it never says you have more than you do. */
export function tagNum(n: number, style: Style): string {
  if (style === 'short' && n >= 1_000_000) return `${num(Math.floor(n / 10_000) / 100)}M`;
  if (style === 'short' && n >= 10_000) return `${num(Math.floor(n / 100) / 10)}K`;
  return num(Math.round(n));
}

/** A wallet tag as HTML. `shown`: the amount to start from (it ticks to the real one). `coins`: coins fly in from this element. */
export const walletTag = (style: Style, cls = '', shown = wallet(), coins = ''): string =>
  `<span class="hd-tag ${cls}" data-wallet="${style}" data-shown="${shown}"${coins ? ` data-coins="${coins}"` : ''}>${inner(shown, style)}</span>`;
const inner = (n: number, style: Style): string => `${hdCoin(20)}<b>${tagNum(n, style)}</b>`;

const running = new WeakMap<HTMLElement, number>();
const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

function put(el: HTMLElement, n: number): void {
  el.dataset.shown = String(n);
  if (!el.firstElementChild) el.innerHTML = inner(n, el.dataset.wallet as Style);
  else el.querySelector('b')!.textContent = tagNum(n, el.dataset.wallet as Style);
}

function tickTo(el: HTMLElement, to: number): void {
  const from = Number(el.dataset.shown);
  el.setAttribute('aria-label', `${num(to)} Horse Dollars`);
  el.setAttribute('role', 'img');
  cancelAnimationFrame(running.get(el) ?? 0);
  if (from === to || calm()) { put(el, to); return; }
  const src = to > from && el.dataset.coins ? document.querySelector<HTMLElement>(el.dataset.coins) : null;
  if (src) flyCoins(src, el);
  const wait = src ? 450 : 150;
  const t0 = performance.now() + wait;
  const step = (t: number): void => {
    const k = Math.max(0, Math.min(1, (t - t0) / 800));
    put(el, k < 1 ? from + (to - from) * (1 - (1 - k) ** 3) : to);
    if (k < 1) running.set(el, requestAnimationFrame(step));
  };
  running.set(el, requestAnimationFrame(step));
  el.querySelector('svg')?.animate(
    [{ transform: 'none' }, { transform: 'translateY(-5px) scale(1.2)' }, { transform: 'none' }, { transform: 'translateY(-2px)' }, { transform: 'none' }],
    { duration: 600, delay: wait, easing: 'ease-out' });
}

function flyCoins(src: HTMLElement, dst: HTMLElement): void {
  const a = src.getBoundingClientRect(); const b = dst.getBoundingClientRect();
  for (let i = 0; i < 6; i++) {
    const c = document.createElement('span');
    c.className = 'hd-fly';
    c.innerHTML = hdCoin(16);
    c.style.left = `${a.left + a.width * Math.random()}px`; c.style.top = `${a.top}px`;
    document.body.append(c);
    const dx = b.left - parseFloat(c.style.left) + 2; const dy = b.top - a.top + 2;
    c.animate([{ transform: 'none', opacity: 0 }, { transform: `translate(${dx * 0.4}px, ${dy - 26 - Math.random() * 22}px)`, opacity: 1, offset: 0.45 }, { transform: `translate(${dx}px, ${dy}px)`, opacity: 1 }],
      { duration: 520, delay: i * 80, easing: 'ease-in-out', fill: 'backwards' }).onfinish = () => c.remove();
  }
}

/** Bring every wallet tag you can see up to date. Hidden ones wait until they're shown. */
export function refreshWallets(): void {
  for (const el of document.querySelectorAll<HTMLElement>('[data-wallet]')) {
    if (!el.dataset.shown) put(el, wallet());
    if (el.getClientRects().length) tickTo(el, wallet());
  }
}
onProfileChange(refreshWallets);
