// Which bottom corner the ranch joystick rests in. It still jumps to wherever you touch.
export type StickSide = 'left' | 'right';
const KEY = 'hcd-stick-side';
let side: StickSide = 'right';
try { if (localStorage.getItem(KEY) === 'left') side = 'left'; } catch { /* storage blocked */ }

const apply = (): void => { document.getElementById('rn-stage')?.classList.toggle('stick-left', side === 'left'); };
apply();

export const stickSide = (): StickSide => side;
export function setStickSide(s: StickSide): void {
  side = s;
  try { localStorage.setItem(KEY, s); } catch { /* ignore */ }
  apply();
}
