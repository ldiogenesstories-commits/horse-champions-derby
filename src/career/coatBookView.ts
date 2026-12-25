// The Coat Book: one page per rare coat. Unmet coats are dark shapes, met ones show their
// picture, and bred ones get a gold frame with the foal's name.
import { esc } from '../net/clean';
import type { HorseDef } from '../sim/types';
import { PATTERN_IDS, PATTERN_NAME, type PatternId } from '../sim/coatGenes';
import { puppetFrames } from '../game/puppet';
import { bredCount, coatLog } from '../profile/coatBook';

const SHOWN_ON: Record<PatternId, HorseDef['coat']> = { patchwork: 'chestnut', snowcap: 'bay', starry: 'black', marble: 'grey', goldstitch: 'black', wildflower: 'bay' };

/** `carriers`: patterns hidden in the player's retired horses, so the page can say what to do next. */
export function showCoatBook(carriers: { id: PatternId; horse: string }[] = []): void {
  const log = coatLog();
  const wrap = document.createElement('div');
  wrap.className = 'ped-overlay cb-overlay';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-label', 'Coat Book');
  const page = (id: PatternId): string => {
    const bred = log.bred?.[id], seen = log.seen?.[id];
    const mine = carriers.find((c) => c.id === id);
    const note = bred ? `★ Bred: ${esc(bred)}` : mine ? `Hidden in ${esc(mine.horse)}` : seen ? `First met: ${esc(seen)}` : 'Not met yet';
    return `<div class="cb-page${bred ? ' bred' : ''}${seen || bred ? '' : ' unmet'}"><div class="cb-art" data-coat="${id}"></div><b>${seen || bred ? PATTERN_NAME[id] : '???'}</b><small>${note}</small></div>`;
  };
  wrap.innerHTML = `<div class="ped-box"><button class="ghost small" id="cb-close">Close</button><div class="eyebrow">${bredCount()} of ${PATTERN_IDS.length} bred</div><h2>Coat Book</h2>
    <p class="muted cb-how">Rare coats hide in a horse's genes. Breed two horses that carry the <b>same</b> coat and the foal can wear it. If it misses, the next try has better odds. The vet can tell you what your horse carries near the end of its career.</p>
    <div class="cb-grid">${PATTERN_IDS.map(page).join('')}</div></div>`;
  const shut = (): void => { document.removeEventListener('keydown', onKey); wrap.remove(); };
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') shut(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => { if (e.target === wrap || (e.target as HTMLElement).id === 'cb-close') shut(); });
  document.body.append(wrap);
  void (async () => {
    for (const el of wrap.querySelectorAll<HTMLElement>('.cb-art')) {
      if (!wrap.isConnected) return;
      const id = el.dataset.coat as PatternId;
      const [c] = await puppetFrames({ id: 'book', number: 0, name: '', color: '#888', stats: { speed: 50, stamina: 50, accel: 50, guts: 50, gate: 50, agility: 50 }, style: 'mid', fire: 0.5, boldness: 50, coat: SHOWN_ON[id], marking: 'none', pattern: id }, null, 1, 300, { mode: 'stand' });
      el.replaceChildren(c);
    }
  })();
}
