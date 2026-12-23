// The age question and, for players 13 and up, the play stats question.
// The wording stays neutral: it never hints that one answer unlocks more than another.
import { needsAsking, setAge, setSharing } from './stats';

function card(html: string): HTMLElement {
  const root = document.createElement('div');
  root.className = 'ask';
  root.innerHTML = `<div class="ask-card" role="dialog" aria-modal="true" aria-labelledby="ask-h">${html}</div>`;
  document.body.append(root);
  return root;
}
const on = (root: HTMLElement, id: string, f: () => void) => root.querySelector(`#${id}`)!.addEventListener('click', f);

function askAge(): Promise<void> {
  return new Promise((res) => {
    const root = card(`
      <h2 id="ask-h">How old are you?</h2>
      <form id="ask-form" novalidate>
        <input id="ask-age" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" aria-label="Your age in years" aria-describedby="ask-err">
        <p class="ask-err" id="ask-err" aria-live="polite"></p>
        <button class="big go" type="submit">Next</button>
        <button class="hm-link" type="button" id="ask-skip">Skip</button>
      </form>`);
    const input = root.querySelector('#ask-age') as HTMLInputElement;
    const finish = (age: number | null) => { setAge(age); root.remove(); res(); };
    root.querySelector('#ask-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const age = /^\d{1,3}$/.test(input.value.trim()) ? Number(input.value) : 0;
      if (age < 1 || age > 120) { root.querySelector('#ask-err')!.textContent = 'Type your age as a number.'; input.focus(); return; }
      finish(age);
    });
    on(root, 'ask-skip', () => finish(null));
    input.focus();
  });
}

function askConsent(): Promise<void> {
  return new Promise((res) => {
    const root = card(`
      <h2 id="ask-h">Share play stats?</h2>
      <p>They show us which parts of the game people play and for how long, so we can make it better.</p>
      <p>Stats use a random ID and go to PostHog, the service that adds them up. We never send names or anything you type. You can change this any time in Options.</p>
      <div class="ask-two"><button class="big ghost" id="ask-no">No thanks</button><button class="big ghost" id="ask-yes">Share stats</button></div>`);
    const done = (yes: boolean) => () => { setSharing(yes); root.remove(); res(); };
    on(root, 'ask-no', done(false));
    on(root, 'ask-yes', done(true));
  });
}

let asking = false;
/** Ask whatever still needs an answer. `again`: from Options, after the age question was skipped. */
export async function askStats(again = false): Promise<void> {
  if (asking) return;
  asking = true;
  if (again || needsAsking() === 'age') await askAge();
  if (needsAsking() === 'consent') await askConsent();
  asking = false;
}
