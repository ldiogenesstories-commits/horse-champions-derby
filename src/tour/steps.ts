// What the bird points at and says. Each step's `anchor` names the element it highlights, so if a
// screen is redesigned, this list is the place to re-point a step.

export type StepId = 'home-new' | 'home-back' | 'walk' | 'actions' | 'race-button' | 'barn' | 'office' | 'race' | 'lobby';

export interface Step {
  id: StepId;
  /** The app screen it belongs to (document.body.dataset.screen). */
  screen: string;
  /** What gets the spotlight. Several elements are lit as one area. */
  anchor: string[];
  line: string;
  /** A button on the bubble that moves on. Without one, tapping the lit element does. */
  button?: 'Next' | 'Got it';
}

/** Shown in turn, the first unseen one first. The home pair also depends on who is playing (tour.ts). */
export const STEPS: Step[] = [
  { id: 'home-new', screen: 'menu', anchor: ['#hm-continue'], line: 'Hi, I\'m Sam! Special delivery: you\'re a horse owner now! Tap here for your first horse.' },
  { id: 'home-back', screen: 'menu', anchor: ['#hm-continue'], line: 'Chirp! I\'m Sam, and I\'ve added tips to my route. Tap Continue and I\'ll show you!' },
  { id: 'walk', screen: 'ranch', anchor: ['#rn-stick'], line: 'Welcome to your ranch! Drag anywhere to walk your horse.' },
  { id: 'actions', screen: 'ranch', anchor: ['#rn-actions'], line: 'Three actions a week: train, feed, groom or rest!', button: 'Next' },
  { id: 'race-button', screen: 'ranch', anchor: ['#rn-race'], line: 'Ready to run? This is the way!', button: 'Next' },
  { id: 'barn', screen: 'stable', anchor: ['#go-train'], line: 'The barn! Drills make your horse stronger.', button: 'Next' },
  { id: 'office', screen: 'pre', anchor: ['#pre .seg[aria-label]:has(#ride-you)'], line: 'Race day! New riders can let the Auto jockey steer.', button: 'Next' },
];

/** Players who steer by tapping have no joystick on screen. */
export const WALK_BY_TAP = 'Tap where you want your horse to go!';

/** Shown just before the gate of the first hand-ridden solo race. */
export const RACE_STEP: Step = { id: 'race', screen: 'race', anchor: ['#btn-hold', '#btn-whip'], line: 'Hold to save energy. Whip near the finish!', button: 'Got it' };

export const LOBBY_LINE = 'While we wait: hold to save energy, whip near the finish!';
