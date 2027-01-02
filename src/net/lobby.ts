// Family race lobby: create or join a room, see who's in, get ready, host starts.
import { PUBLIC_HOST, PUBLIC_PAGE } from './cloud';
import { tr } from '../i18n/i18n';
import type { HorseDef } from '../sim/types';
import { portraitSVG } from '../game/bust';
import { silksBadge, type Jockey } from '../game/jockey';
import { deviceId, makeRoomCode, normalizeCode, openRoom, type Member, type Msg, type Room } from './room';
import type { Ride, RosterEntry } from './netRace';
import { esc, startOk } from './clean';
import { PAID_FOODS_ON } from '../profile/paidFoods';
import { setTv } from '../stats/stats';

export interface StartMsg { type: 'start'; seed: number; distKey: string; roster: RosterEntry[] }

export interface Lobby { leave(): void; backToRoom(): void; showFinal(html: string): void }

/** What a phone needs to come back to the same room after changing horses (that reloads the game). */
export interface Rejoin { code: string; joinedAt: number; host: boolean; paidOk: boolean; distKey: string }
const REJOIN_KEY = 'hcd-rejoin';
export function setRejoin(r: Rejoin): void { try { sessionStorage.setItem(REJOIN_KEY, JSON.stringify(r)); } catch { /* storage blocked: they can type the code again */ } }
export function takeRejoin(): Rejoin | undefined {
  try { const r = JSON.parse(sessionStorage.getItem(REJOIN_KEY) ?? 'null'); sessionStorage.removeItem(REJOIN_KEY); return r?.code ? r : undefined; } catch { return undefined; }
}

interface LobbyOpts {
  rejoin?: Rejoin;
  /** This player's horses that could race. */
  stable: () => { id: string; active: boolean; horse: HorseDef }[];
  onPickHorse: (id: string, back: Rejoin) => void;
  horse: () => HorseDef;
  ride: () => Ride;
  jockey: () => Jockey;
  distances: { key: string; label: string }[];
  onStart: (room: Room, start: StartMsg, members: Member[]) => void;
  onBack: () => void;
  /** 'big': Big Screen Mode — one phone races, a TV or computer shows the broadcast. */
  mode?: 'family' | 'big';
  /** Join this room straight away as the big screen (from a ?screen=CODE link). */
  joinAsScreen?: string;
  /** False when there's no horse to race yet (this device can still be the big screen). */
  canRide?: boolean;
  /** Why not, if it's something other than having no horse. */
  whyNotRide?: string;
}

const MAX_HORSES = 8;

export function runLobby(root: HTMLElement, o: LobbyOpts): Lobby {
  let room: Room | null = null;
  let members: Member[] = [];
  let me: Member | null = null;
  let distKey = o.rejoin?.distKey ?? o.distances[1]?.key ?? o.distances[0].key;
  let paidOk = o.rejoin?.paidOk ?? true;
  const $ = (id: string) => root.querySelector(`#${id}`) as HTMLElement;

  function home(): void {
    if (o.mode === 'big') { bigHome(); return; }
    root.innerHTML = `
      <button class="ghost small back" id="lb-back">← Back</button>
      <div class="eyebrow">Family race</div>
      <h1>Race together</h1>
      <p class="sub">Everyone races their own horse from their own phone. One device makes a room; the others join with its code.</p>
      <label class="lb-check lb-tv"><input type="checkbox" id="lb-tv"> This screen is the TV (shows the race, no horse of its own)</label>
      <div class="card">
        <div class="card-title">Start a room</div>
        <button class="big go lb-wide" id="lb-create">Create a room</button>
      </div>
      <div class="card">
        <div class="card-title">Join a room</div>
        <div class="rename-row"><input id="lb-code" placeholder="e.g. PONY-42" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="10" aria-label="Room code"><button class="big go" id="lb-join">Join</button></div>
      </div>
      <p class="muted lb-status" id="lb-status"></p>`;
    $('lb-back').addEventListener('click', o.onBack);
    $('lb-create').addEventListener('click', () => enter(makeRoomCode(), ($('lb-tv') as HTMLInputElement).checked, true));
    const join = () => {
      const c = normalizeCode(($('lb-code') as HTMLInputElement).value);
      if (c.length < 4) { $('lb-status').textContent = 'Type the code shown on the host screen.'; return; }
      enter(c, ($('lb-tv') as HTMLInputElement).checked);
    };
    $('lb-join').addEventListener('click', join);
    $('lb-code').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') join(); });
  }

  function bigHome(): void {
    root.innerHTML = `
      <button class="ghost small back" id="lb-back">← Back</button>
      <div class="eyebrow">Big Screen Mode</div>
      <h1>Race on the big screen</h1>
      <p class="sub">Show the race broadcast on a TV or computer and ride from your phone.</p>
      <div class="card">
        <div class="card-title">On your phone</div>
        ${o.canRide === false ? `<p class="muted">${o.whyNotRide ?? 'Breed your first horse to ride. This device can still be the big screen.'}</p>` : `<button class="big go lb-wide" id="lb-create">Use this phone to ride</button>
        <p class="muted">You'll get a code to type on the big screen.</p>`}
      </div>
      <div class="card">
        <div class="card-title">On the TV or computer</div>
        <p class="muted">Open the game in the browser, choose Big Screen, then type the phone's code here.</p>
        <div class="rename-row"><input id="lb-code" placeholder="e.g. PONY-42" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="10" aria-label="Room code"><button class="big go" id="lb-join">This is the big screen</button></div>
      </div>
      <p class="muted lb-status" id="lb-status"></p>`;
    $('lb-back').addEventListener('click', o.onBack);
    $('lb-create')?.addEventListener('click', () => enter(makeRoomCode(), false, true));
    const join = () => {
      const c = normalizeCode(($('lb-code') as HTMLInputElement).value);
      if (c.length < 4) { $('lb-status').textContent = 'Type the code shown on your phone.'; return; }
      enter(c, true);
    };
    $('lb-join').addEventListener('click', join);
    $('lb-code').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') join(); });
  }

  function enter(code: string, tv: boolean, creator = false, joinedAt = Date.now()): void {
    lastSig = '';
    setTv(tv);
    root.dataset.tv = tv ? '1' : ''; // the tour keeps quiet on a big screen
    root.innerHTML = `
      <div class="lb-top"><div><div class="eyebrow">Room code</div><div class="lb-code" id="lb-roomcode">${esc(code)}</div></div><button class="ghost small" id="lb-leave">Leave</button></div>
      <p class="muted" id="lb-conn">Connecting…</p>
      ${o.mode === 'big' && !tv ? `<p class="card lb-howto">On the TV or computer, open <b>${PUBLIC_HOST || 'the game'}</b>, tap <b>Big Screen</b>, choose <b>This is the big screen</b> and type <b>${code}</b>. Or open <b>${PUBLIC_PAGE}?screen=${code}</b>.</p>` : ''}
      <ul class="lb-members" id="lb-members"></ul>
      <div id="lb-pick"></div>
      <div id="lb-host"></div>
      <button class="big lb-wide" id="lb-ready" hidden></button>`;
    room = openRoom(code, (s, detail) => {
      $('lb-conn').textContent = s === 'ok' ? 'Connected. Share the code so others can join.'
        : s === 'connecting' ? 'Connecting…'
        : `Couldn't connect (${detail ?? 'error'}). Family play needs the online version of the game.`;
    });
    // The host's "Start" is their ready, so only people who join need to ready up.
    me = { id: deviceId, name: o.jockey().name, tv, ready: tv || creator, horse: tv ? undefined : o.horse(), ride: tv ? undefined : o.ride(), jockey: o.jockey(), joinedAt, paidOk };
    room.setMe(me);
    room.onMembers((l) => {
      members = l;
      // Follow the host's rule, and keep a copy so it holds if the host drops out for a moment.
      if (me && members.length && !isHost()) {
        paidOk = members[0].paidOk !== false;
        const ready = me.ready && !barred(me);
        if (me.paidOk !== paidOk || me.ready !== ready) { me = { ...me, paidOk, ready }; room?.setMe(me); }
      }
      render();
    });
    room.onMessage((m: Msg) => {
      if (m.type === 'start' && startOk(m, o.distances.map((d) => d.key))) o.onStart(room!, m as unknown as StartMsg, members);
    });
    $('lb-leave').addEventListener('click', () => { room?.leave(); room = null; setTv(false); home(); });
    $('lb-ready').addEventListener('click', () => { if (!me) return; me = { ...me, ready: !me.ready }; room!.setMe(me); render(); });
    render();
  }

  const isHost = () => members.length > 0 && members[0].id === deviceId;
  /** This rider's horse can't enter under the room's rule. */
  const barred = (m: Member): boolean => !paidOk && !m.tv && !!(m.horse as HorseDef | undefined)?.paidBoost;
  /** Your horse can't enter: choose another. Horses the rule leaves out are greyed out. */
  function renderPick(): void {
    const box = $('lb-pick');
    if (!me || !barred(me)) { box.innerHTML = ''; return; }
    const list = o.stable();
    const any = list.some((h) => !h.horse.paidBoost);
    box.innerHTML = `<div class="card lb-pick"><div class="card-title">Pick another horse</div>
      <p class="muted">${isHost() ? 'You chose' : 'The host chose'} a race without bought training boosts, so ${esc((me.horse as HorseDef).name)} has to sit this one out.</p>
      <div class="lb-horses">${list.map((h) => `<button class="lb-horse" data-pick="${esc(h.id)}" ${h.horse.paidBoost ? 'disabled' : ''}><span class="lb-face">${portraitSVG(h.horse, 40)}</span><span><b>${esc(h.horse.name)}</b><small>${h.horse.paidBoost ? 'Had a bought boost' : 'Can enter'}</small></span></button>`).join('')}</div>
      ${any ? '' : `<p class="muted">None of your horses can enter. ${isHost() ? 'Allow bought boosts below' : 'Ask the host to allow bought boosts'}, or raise another horse.</p>`}</div>`;
    box.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      if (!room || !me) return;
      b.textContent = 'Saddling up…';
      const back: Rejoin = { code: room.code, joinedAt: me.joinedAt, host: isHost(), paidOk, distKey };
      room.leave();
      room = null;
      o.onPickHorse(b.dataset.pick!, back);
    }));
  }
  const racers = () => members.filter((m) => !m.tv);

  let lastSig = '';
  function render(): void {
    if (!room || !me) return;
    // Only redraw when something visible changed, so taps never land on a button mid-redraw.
    const sig = JSON.stringify([members.map((m) => [m.id, m.ready, m.tv, m.name, (m.horse as HorseDef | undefined)?.name, barred(m)]), me.ready, distKey, paidOk]);
    if (sig === lastSig) return;
    lastSig = sig;
    const list = members.length ? members : [me];
    $('lb-members').innerHTML = list.map((m, i) => {
      const h = m.horse as HorseDef | undefined;
      const j = m.jockey as Jockey | undefined;
      return `<li class="${m.ready ? 'ready' : ''}">
        <span class="lb-face">${m.tv ? '📺' : h ? portraitSVG(h, 44) : ''}</span>
        <span class="lb-who"><b>${m.tv ? 'TV screen' : esc(h?.name)}</b><small>${j ? silksBadge(j, 14) : ''} ${esc(tr(m.name))}${i === 0 ? ' · host' : ''}${m.id === deviceId ? ' · you' : ''}</small></span>
        <span class="lb-state">${m.tv ? '' : barred(m) ? 'Picking a horse' : m.ready ? 'Ready ✓' : 'Not ready'}</span></li>`;
    }).join('');
    const ready = $('lb-ready');
    renderPick();
    ready.hidden = me.tv || isHost() || barred(me);
    ready.textContent = me.ready ? 'Not ready yet' : "I'm ready!";
    ready.classList.toggle('go', !me.ready);
    const host = $('lb-host');
    if (isHost()) {
      const rs = racers();
      const others = rs.filter((m) => m.id !== deviceId);
      const allReady = rs.length > 0 && others.every((m) => m.ready) && !rs.some(barred);
      // Unnamed jockeys are all "You", so name the horse instead.
      const picking = rs.filter(barred);
      const waitingOn = (picking.length ? picking.filter((m) => m.id !== deviceId) : others.filter((m) => !m.ready)).map((m) => (m.name && m.name !== 'You' ? m.name : (m.horse as HorseDef | undefined)?.name ?? 'a player'));
      host.innerHTML = `<div class="card"><div class="card-title">You're the host</div>
        <div class="gr-chips">${o.distances.map((d) => `<button class="gr-chip${d.key === distKey ? ' on' : ''}" data-dist="${d.key}">${d.label}</button>`).join('')}</div>
        <p class="muted">${rs.length} horse${rs.length === 1 ? '' : 's'} in the room${rs.length < MAX_HORSES ? `; computer horses fill the other ${MAX_HORSES - Math.min(rs.length, MAX_HORSES)} gates` : ''}.</p>
        ${PAID_FOODS_ON && o.mode !== 'big' ? `<label class="lb-rule"><input type="checkbox" id="lb-paid" ${paidOk ? 'checked' : ''}> Allow horses with bought training boosts</label>` : ''}
        <button class="big go lb-wide" id="lb-start" ${allReady ? '' : 'disabled'}>${allReady ? 'Start the race!' : `Waiting for ${esc([...(picking.some((m) => m.id === deviceId) ? ['you'] : []), ...waitingOn].join(', '))} to ${picking.length ? 'pick a horse' : 'tap “I\'m ready!”'}`}</button></div>`;
      host.querySelectorAll<HTMLButtonElement>('[data-dist]').forEach((b) => b.addEventListener('click', () => { distKey = b.dataset.dist!; render(); }));
      host.querySelector('#lb-paid')?.addEventListener('change', (e) => {
        paidOk = (e.target as HTMLInputElement).checked;
        me = { ...me!, paidOk };
        room!.setMe(me);
        render();
      });
      $('lb-start').addEventListener('click', () => {
        const roster: RosterEntry[] = racers().slice(0, MAX_HORSES).map((m) => ({ id: m.id, horse: m.horse as HorseDef, name: m.name, ride: m.ride as Ride, jockey: m.jockey }));
        const start: StartMsg = { type: 'start', seed: Math.floor(Math.random() * 1e9), distKey, roster };
        room!.send(start as unknown as Omit<Msg, 'from'>);
        o.onStart(room!, start, members);
      });
    } else host.innerHTML = '<p class="muted lb-wait">The host picks the distance and starts the race.' + (paidOk ? '' : '<br><small>This race: no bought training boosts.</small>') + '</p>';
  }

  if (o.rejoin) enter(o.rejoin.code, false, o.rejoin.host, o.rejoin.joinedAt);
  else if (o.joinAsScreen) enter(normalizeCode(o.joinAsScreen), true);
  else home();
  return {
    leave: () => { room?.leave(); room = null; setTv(false); },
    /** After a race: everyone comes back to the room, not ready yet. */
    backToRoom: () => {
      if (!room || !me) return;
      const code = room.code;
      root.querySelector('#lb-final')?.remove();
      me = { ...me, ready: me.tv || isHost(), horse: me.tv ? undefined : o.horse(), ride: me.tv ? undefined : o.ride() };
      room.setMe(me);
      lastSig = '';
      if (!root.querySelector('#lb-members')) { room.leave(); enter(code, me.tv); return; }
      render();
    },
    showFinal: (html: string) => {
      root.querySelector('#lb-final')?.remove();
      root.insertAdjacentHTML('afterbegin', `<div class="card lb-final" id="lb-final">${html}</div>`);
    },
  };
}
