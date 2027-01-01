// Sam's portrait, as shown beside the tour bubbles: the same felt puppet that flies onto the
// ranch (game/messengerBird.ts), standing still. Change the art there and both follow.
import { drawMessengerBird, loadBird } from '../game/messengerBird';

/** Size on screen, and where the middle of the bird's body sits in it. */
const W = 84, H = 70, MID = [44, 37], SCALE = 0.86;

export function birdArt(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
  canvas.setAttribute('aria-hidden', 'true');
  void loadBird().then(() => {
    const g = canvas.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.translate(MID[0], MID[1]);
    g.scale(SCALE, SCALE);
    drawMessengerBird(g, { perched: true, flap: 0, scroll: false, happy: false });
  });
  return canvas;
}
