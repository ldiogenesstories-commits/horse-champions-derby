// Held upright, the middle of the track is too narrow for menus, so a rider on the Auto jockey
// changes the plan with three buttons: each tap moves on to the next choice. They drive the same
// menus and RAIL / WIDE buttons that a phone held sideways shows (CSS picks which is on screen).

/** Names short enough for the button; the full ones are in the menus. */
const SHORT: Record<string, string> = {
  lead: 'Lead', stalk: 'Chase', mid: 'Middle', lag: 'Hang back',
  early: 'Early', late: 'Late', protect: 'Protect', dig: 'Dig in',
  rail: 'Rail', wide: 'Wide',
};

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const MENUS = [['tap-track', 'pm-track'], ['tap-close', 'pm-close']] as const;
const label = (button: string, choice: string): void => { $(button).querySelector('b')!.textContent = SHORT[choice]; };

/** Show the current choices, and light the part of the plan being ridden now (as the menus do). */
export function renderPlanTap(): void {
  for (const [button, menu] of MENUS) {
    label(button, $<HTMLSelectElement>(menu).value);
    $(button).classList.toggle('now', $(menu).classList.contains('now'));
  }
  label('tap-lane', $('btn-wide').classList.contains('on') ? 'wide' : 'rail');
}

export function initPlanTap(): void {
  for (const [button, menu] of MENUS) {
    $(button).addEventListener('click', () => {
      const m = $<HTMLSelectElement>(menu);
      m.selectedIndex = (m.selectedIndex + 1) % m.options.length;
      m.dispatchEvent(new Event('change'));
      renderPlanTap();
    });
  }
  // The RAIL / WIDE buttons do the work, and redraw this one.
  $('tap-lane').addEventListener('click', () => $($('btn-wide').classList.contains('on') ? 'btn-rail' : 'btn-wide').click());
}
