// Horse Champions Derby — Phase 1 prototype shell.
// Paddock (plan) → Race (Phaser greybox) → Results (praise/scold).
import Phaser from 'phaser';
import './style.css';
import { Race, ordinal } from './sim/race';
import { Narrator } from './sim/narrator';
import { GREETING_LABEL, IN_FORM_TEXT, MOOD_HINT, NEED_INFO, TEMPERAMENT_INFO, greetOutcome, moodOf, temperamentOf, type Greeting, type GreetingResult, type Mood } from './sim/personality';
import type { Buff } from './sim/types';
import { makeField, PLAYER_HORSE } from './sim/field';
import { DISTANCES, type DistanceKey } from './sim/track';
import { DEFAULT_TUNING, type ClosePlan, type Entrant, type HorseDef, type LanePref, type RacePlan, type StartPlan, type TrackPlan, type Tuning } from './sim/types';
import { RaceScene, type StageLayout } from './game/RaceScene';
import { portraitSVG } from './game/bust';
import { RaceAmbience, SceneAmbience, bugle, gateBell, hoofClop, isMuted, setMuted, unlockAudio, victoryFanfare, achievementChime, coinSound, pickupPop } from './game/sfx';
import { stopMusic } from './game/audioAssets';
import { preloadGate, runGate, type GateHandle } from './game/gateScene';
import { GateSync } from './net/gateSync';
import { prepareStride, runStride, type StrideArt } from './game/strideStart';
import { prepareStretch, runHomeStretch, type StretchArt, type StretchHandle } from './game/homeStretch';
import { familyPhoto, marginWord, photoFinish, tightAtWire } from './sim/photo';
import { runPhoto, type PhotoHandle } from './game/photoFinish';
import { STRETCH_LEFT } from './sim/race';
import type { BreakGrade } from './sim/gateBreak';
import { playFinishSplash, playTransition, raiseCurtain, shutCurtain, transitionDone, type TransitionKind } from './game/transitions';
import { runGateDrill, type DrillResult } from './training/gateDrill';
import { runStretchDuel } from './training/stretchDuel';
import { runSteadyGallop } from './training/steadyGallop';
import { runConeWeave } from './training/coneWeave';
import { runSwimSession } from './training/swimSession';
import { runPacePartner } from './training/pacePartner';
import { runGrooming, type CareKind } from './training/grooming';
import { DEFAULT_LOOK, type Look } from './game/horseBody';
import { puppetFrames, type PuppetMode } from './game/puppet';
import { coatLine, shareCodeOf, CAREER_RACES, NEW_CAREER, badgesFor, cardHTML, paintCardArt, careerPoints, makeCode, rankFor, type CareerLog, type RetiredCard } from './career/career';
import { makeFoal } from './sim/field';
import { runBreeding } from './career/breedingScreen';
import { runLobby, setRejoin, takeRejoin, type Rejoin, type Lobby, type StartMsg } from './net/lobby';
import { deviceId, type Member, type Msg, type Room } from './net/room';
import { applySnapshot, buildEntrants, horseIdFor, makeSnapshot, type Snapshot } from './net/netRace';
import { cleanName } from './game/names';
import { LANG, LANGS, STOP, setLang, takeLangReturn, tr, num, type Lang } from './i18n/i18n';
import { RUDE_NOTE, rudeName } from './game/nameCheck';
import { cardOk, cleanData, esc, snapOk } from './net/clean';
import { CASH_FOODS, PAID_TEST } from './profile/paidFoods';
import { potentialOf, sparksOf } from './sim/growth';
import { critterHTML, FRIENDS, rosetteSVG, setChickName, webSVG, type FriendId } from './game/critters';
import { artImg } from './game/friendArt';
import { NEW_HEN, eggReady, hasEgg, hatch as hatchEgg, henWeek, type HenState } from './sim/hen';
import { runHatching } from './career/hatching';
import { runVetVisit } from './career/vetVisit';
import { showCoatBook } from './career/coatBookView';
import { coatLog, foalBorn, markVet, rivalCoat, sawCoat, spottedNow, vetDone } from './profile/coatBook';
import { giveHiddenPattern, hiddenPatterns, PATTERN_IDS, PATTERN_NAME, patternOf } from './sim/coatGenes';
import { DEFAULT_JOCKEY, silksBadge, type Jockey } from './game/jockey';
import { runJockeyRoom } from './training/jockeyRoom';
import { Broadcast } from './game/broadcast';
import { Ranch, type Quirk, type Station } from './game/ranch';
import type { HerdTap } from './game/ranchHerd';
import { backupCode, backupNow, cleanBackupCode, cleanCardCode, fetchCard, lastBackup, onBackupStatus, peekBackup, publishCard, restoreBackup, restoreUrl, scheduleBackup, claimFoals, newCardCode, syncCards, cleanFamilyCode, familyLink, fetchFamily, leaveFamily, newFamilyCode, pushFamily, setFamilyLink, type FamilyStats } from './net/cloud';
import { FOAL_LIMIT, homeFoalsLeft, PROTECTED_FOALS, sharedFoalsLeft } from './career/breeding';
import { scanQR } from './net/scanQR';
import { showPedigree } from './career/pedigreeView';
import { playIntro, shouldPlayIntro } from './intro/intro';
import {
  SAVE_KEY, countRace, recordBest, getProfile, hasHorse, mustBreed, earn, emptySlots, freshSave, initStable, placeNewHorse, prizeFor, spend,
  stableMates, summaries, switchTo, takeNextScreen, wallet,
} from './profile/profile';
import { ownedDecor } from './profile/shop';
import { decorSVG } from './profile/decor';
import { runHome } from './menu/home';
import { enterScreen, initStats, onLeaving, track, type RaceFacts } from './stats/stats';
import { askStats } from './stats/ask';
import { hd, hdCoin } from './game/money';
import { ABILITY_TIP } from './career/abilities';
import { wireAbilityTips } from './career/abilityTips';
import { refreshWallets, walletTag } from './game/walletTag';

/** Prize money ticks up like a slot machine (about a second). */
function countUp(el: HTMLElement, to: number): void {
  const t0 = performance.now();
  const dur = Math.min(1400, 500 + Math.log10(Math.max(10, to)) * 150);
  const tick = (t: number) => {
    const k = Math.min(1, (t - t0) / dur);
    el.innerHTML = hd(Math.round(to * (1 - (1 - k) ** 3) / 10) * 10);
    if (k < 1) requestAnimationFrame(tick);
    else el.innerHTML = hd(to);
  };
  requestAnimationFrame(tick);
}
import { canEnterUp, currentClass, ladderLine, recordFinish, termsFor, CLASSES, type RaceTerms } from './career/ladder';
import { maskHelpFor, ownedMasks, giveMask, unownedFrom } from './game/masks';
import { BIG_RACES, bigRaceOn, nextBigRace, type BigRace } from './career/bigRaces';
import { addRivals, recordRivals, rivalsFor, rivalOf } from './career/rivals';
import { owns } from './profile/profile';
import { CAREER_WEEKS, DECLINE_EVERY, FORM_LABEL, MAX_DECLINE, PAST_PEAK_GAIN, PEAK_WEEK, arcOf, formOf, trainerTell } from './sim/arc';
import { qrSVG } from './career/career';
import { runGrowingUp, seenGrowingUp } from './career/growingUp';
import { initTour, raceTip, tourOpen, tourPending } from './tour/tour';
import { initPlanTap, renderPlanTap } from './game/planTap';
import { GRADE_GAIN, TREATS, type TreatId } from './training/grades';
import { FOODS, TASTE, tasteLine, tastesFor, TRAINING_FOODS, weeklyBoard, type FoodId, type Taste } from './career/feeds';

// ---------- State ----------
const player: HorseDef = structuredClone(PLAYER_HORSE);
const plan: RacePlan = { start: 'steady', track: 'stalk', close: 'early', lane: 'rail' };
let rideAuto = false;
// Long-term growth. Confidence is the in-race meter; its ceiling (cap) starts near the
// horse's natural confidence and rises with good races and Trust milestones.
let confidence = player.boldness;
let confCap = Math.min(100, player.boldness + 15);
let trust = 10;
const TRUST_MILESTONES = [25, 50, 75, 100];
const MILESTONE_CAP_BONUS = 8;
let growthLog: { text: string; cls?: string }[] = [];
let needRevealed = false;
let pendingBuff: Buff | undefined;
let lastMood: Mood = 'proud';
const NEED_REVEAL_TRUST = 25;
const inFormText = (): string => `${player.name} is In Form for the next race: ${IN_FORM_TEXT[player.need!]}.`;

function raiseCap(n: number, why: string): void {
  const before = confCap;
  confCap = Math.min(100, confCap + n);
  if (confCap > before) growthLog.push({ text: `Confidence cap ${before} → ${confCap} (${why})` });
}

function changeTrust(delta: number, why: string): void {
  const before = trust;
  trust = Math.max(0, Math.min(100, trust + delta));
  if (trust === before) return;
  growthLog.push({ text: `Trust ${delta > 0 ? '+' : ''}${trust - before} (${why})`, cls: delta < 0 ? 'down' : '' });
  for (const m of TRUST_MILESTONES) {
    if (before < m && trust >= m) {
      growthLog.push({ text: `Trust milestone ${m}! ${player.name} believes in you.`, cls: 'big' });
      if (m >= NEED_REVEAL_TRUST && !needRevealed) {
        needRevealed = true;
        growthLog.push({ text: `You understand ${player.name} now: it's ${NEED_INFO[player.need!].label}.`, cls: 'big' });
      }
      raiseCap(MILESTONE_CAP_BONUS, `Trust ${m}`);
    }
  }
}

function renderGrowthLog(): void {
  $('growth-log').innerHTML = growthLog.map((g) => `<li class="${g.cls ?? ''}">${g.text}</li>`).join('');
}
let fieldSeed = 11;
let distKey: DistanceKey = 'sprint';
const DIST_INFO: Record<DistanceKey, { speed: number; label: string; race: string; laps: string; time: string; suits: string }> = {
  sprint: { speed: 1, label: 'Sprint', race: 'Maiden Sprint', laps: '1 lap', time: '~1 min', suits: 'Front-runners and fast breaks' },
  mile: { speed: 1, label: 'Mile', race: 'Mile Stakes', laps: '1⅓ laps', time: '~1:25', suits: 'Pace chasers and balanced horses' },
  classic: { speed: 1.25, label: 'Classic', race: 'Classic Cup', laps: '2 laps', time: '~1:40 at 1.25×', suits: 'Mid-pack runners with guts' },
  endurance: { speed: 1.5, label: 'Endurance', race: 'Endurance Derby', laps: '2⅔ laps', time: '~1:50 at 1.5×', suits: 'High stamina and closers' },
};
let raceCount = 0;
const record = { w: 0, p: 0, s: 0 };
const tuning: Tuning = { ...DEFAULT_TUNING };
let field: Entrant[] = [];
let race: Race | null = null;
let narrator = new Narrator();
let lastCallId = -1;
let lastTickMs = 0;
let game: Phaser.Game | null = null;
const scene = new RaceScene();
let greeted = false;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const STYLE_LABEL = { front: 'Front-runner', stalker: 'Pace Chaser', mid: 'Mid-pack', closer: 'Closer' } as const;
const STYLE_PLAN: Record<string, TrackPlan> = { front: 'lead', stalker: 'stalk', mid: 'mid', closer: 'lag' };
const START_LABEL: Record<StartPlan, string> = { fast: 'Fast Break', steady: 'Steady Break', settle: 'Settle Back' };
const TRACK_LABEL: Record<TrackPlan, string> = { lead: 'Push for Lead', stalk: 'Chase the Leaders', mid: 'Mid-Pack Cruise', lag: 'Lag Back' };
const CLOSE_LABEL: Record<ClosePlan, string> = { early: 'Early Move', late: 'Late Kick', protect: 'Protect the Lead', dig: 'Dig In' };

type Screen = 'menu' | 'ranch' | 'family' | 'breed' | 'stable' | 'drill' | 'groom' | 'jockey' | 'pre' | 'race' | 'results' | 'retire' | 'hall' | 'trophy';
// "Home" is the ranch; the barn (the stable menu) is home only after you walk in.
let home: 'ranch' | 'stable' = 'ranch';
let forceBarn = false;
/** The home menu (built at startup), and whether the current screen was opened from it. */
let homeMenu: ReturnType<typeof runHome> | null = null;
/** The next trip to the menu lands on My Stable, with a way back to the ranch. */
let stableFromRanch = false;
let fromMenu = false;
/** The Hall of Fame was opened by tapping a champion on the ranch. */
let hallFromRanch = false;
const SCREENS: Screen[] = ['menu', 'ranch', 'family', 'breed', 'stable', 'drill', 'groom', 'jockey', 'pre', 'race', 'results', 'retire', 'hall', 'trophy'];
/** Which scene changes get a transition, and which kind. */
function transitionFor(from: Screen | undefined, to: Screen): TransitionKind | null {
  if (!from || from === to) return null;
  if ((from === 'menu' && (to === 'ranch' || to === 'stable' || to === 'retire')) || (to === 'menu' && (from === 'ranch' || from === 'stable'))) return 'curtain';
  if ((from === 'ranch' || from === 'stable') && to === 'pre') return 'curtain'; // heading to the races
  if (from === 'results' && (to === 'ranch' || to === 'stable' || to === 'retire' || to === 'family')) return 'curtain'; // back home
  if (from === 'stable' && to === 'ranch') return 'nature'; // out of the barn into the field
  if ((from === 'pre' || from === 'results') && to === 'race') return 'curtain'; // into the gate
  if (from === 'race' && (to === 'results' || to === 'family')) return 'curtain'; // race over
  return null;
}
let pendingScreen: Screen | null = null;
let finishSplashed = false;
/** Crowd + hoofbeats for races on phones (the TV broadcast runs its own). */
const raceAmb = new RaceAmbience();
/** Background life for the ranch and the barn. */
const sceneAmb = new SceneAmbience();
function show(id: Screen): void {
  if (id === 'stable' && home === 'ranch' && !forceBarn) id = 'ranch';
  // A transition is already covering the screen: just retarget where it lands.
  if (pendingScreen) { pendingScreen = id; return; }
  const kind = transitionFor(SCREENS.find((s) => $(s).classList.contains('active')), id);
  if (kind) {
    pendingScreen = id;
    void playTransition(kind, () => { const t = pendingScreen ?? id; pendingScreen = null; showNow(t); })
      .then(() => { if (id === 'pre' && $('pre').classList.contains('active')) bugle(); refreshWallets(); }); // call to the races
    return;
  }
  showNow(id);
  refreshWallets();
}
let fanfareDue = false;
let prizeDue = false;
function showNow(id: Screen): void {
  if (id === 'results' && fanfareDue) victoryFanfare('big');
  else if (id !== 'results') stopMusic(0.4);
  if (id === 'results' && prizeDue) coinSound();
  fanfareDue = false;
  prizeDue = false;
  if (id === 'menu' || id === 'ranch') hallFromRanch = false;
  if (id === 'menu') {
    if (stableFromRanch) homeMenu?.openStable({ label: 'Ranch', back: () => show('ranch') });
    else homeMenu?.refresh();
    stableFromRanch = false;
  }
  if (id === 'stable' || id === 'ranch') renderStable();
  for (const s of SCREENS) $(s).classList.toggle('active', s === id);
  enterScreen(id);
  document.body.dataset.screen = id; // lets the mute button find a free corner per screen
  if (id !== 'race') { raceAmb.stop(); endStart(); }
  if (id === 'pre') preloadGate();
  sceneAmb.friends = friends.filter((f) => f !== 'spider');
  sceneAmb.set(id === 'ranch' ? 'ranch' : id === 'stable' ? 'barn' : null);
  if (id === 'ranch') enterRanch(); else ranch?.stop();
  window.scrollTo(0, 0);
  if (id === 'stable' || id === 'ranch') { maybeGrowUp(); maybeHatch(); maybeVet(); }
}

/** A newly bred foal grows up (birth, care, gate school, ready) before its career starts. */
let growing = false;
function maybeGrowUp(): void {
  if (growing || hatching || !player.stage || player.stage === 'racer' || activeRetired()) return;
  growing = true;
  enterScreen('foal');
  void runGrowingUp({
    horse: player,
    look,
    jockey,
    onChange: (p) => {
      if (p.stage) player.stage = p.stage;
      if (p.need) player.need = p.need;
      if (p.gateBonus) { const g0 = player.stats.gate; player.stats.gate = Math.min(potentialOf(player, 'gate'), player.stats.gate + p.gateBonus); noteStat('gate', player.stats.gate - g0, 'Growing up'); }
      save();
    },
    onDone: () => { growing = false; enterScreen(document.body.dataset.screen!); renderStable(); },
  });
}

// ---------- Paddock ----------
$('pc-tree').addEventListener('click', () => showPedigree(player));

function renderPaddock(): void {
  $('pc-silk').innerHTML = portraitSVG(player, 72);
  $('pc-name').innerHTML = `${player.name.replace(/[<>&]/g, '')}${canRename() ? PENCIL : ''}`;
  $('pc-name').classList.toggle('editable', canRename());
  $('pc-meta').textContent = `${sparksOf(player).length ? `✨ Gifted: ${sparksOf(player).map((k) => STAT_LABEL[k]).join(' & ')} · ` : ''}${(vetSeen || patternOf(player)) && coatLine(player) ? `${coatLine(player)} · ` : ''}${player.sire ? `By ${player.sire} out of ${player.dam} · ` : ''}${player.sex === 'mare' ? 'Mare' : 'Stallion'} · ${TEMPERAMENT_INFO[temperamentOf(player)].label} · ${STYLE_LABEL[player.style]} · Best at the ${DIST_INFO[(player.distancePref ?? 'mile') as DistanceKey].label}`;
  $('pc-style').textContent = STYLE_LABEL[player.style];
  $('pc-dist').textContent = DIST_INFO[(player.distancePref ?? 'mile') as DistanceKey].label;
  renderDistance();
  $('pc-record').textContent = `${raceCount ? `${raceCount} of ${CAREER_RACES} races · ${record.w}-${record.p}-${record.s}` : `Maiden · 0 of ${CAREER_RACES} races`} · Week ${Math.min(day, CAREER_WEEKS)} of ${CAREER_WEEKS}`;
  $('pc-stats').innerHTML = renderStatRows();
  $('pc-conf').style.width = `${confidence}%`;
  $('pc-cap').style.left = `${confCap}%`;
  $('pc-conf-num').textContent = `${confidence} / ${confCap}`;
  $('pc-trust').style.width = `${trust}%`;
  $('pc-trust-num').textContent = String(trust);
  const nextM = TRUST_MILESTONES.find((m) => m > trust);
  const temp = temperamentOf(player);
  $('pc-temp').textContent = TEMPERAMENT_INFO[temp].label;
  $('pc-temp-blurb').textContent = TEMPERAMENT_INFO[temp].blurb;
  const need = player.need!;
  $('pc-need').textContent = needRevealed ? NEED_INFO[need].label : '???';
  $('pc-need').classList.toggle('hidden', !needRevealed);
  $('pc-need-blurb').textContent = needRevealed ? NEED_INFO[need].blurb : `Trainer's note: “${NEED_INFO[need].hint}” Revealed at Trust ${NEED_REVEAL_TRUST}.`;
  const buffEl = $('pc-buff');
  buffEl.hidden = !pendingBuff;
  buffEl.textContent = pendingBuff ? `In Form: ${IN_FORM_TEXT[player.need!]}.` : '';
  $('pc-growth-note').textContent = `Natural confidence ${player.boldness}. Striped area = room to grow. ${nextM ? `Next Trust milestone at ${nextM} raises the cap by ${MILESTONE_CAP_BONUS}.` : 'Full Trust reached.'}`;

  ($('plan-start') as HTMLSelectElement).value = plan.start;
  ($('plan-track') as HTMLSelectElement).value = plan.track;
  ($('plan-close') as HTMLSelectElement).value = plan.close;
  ($('plan-lane') as HTMLSelectElement).value = plan.lane;
  renderFit();
  setRide(rideAuto, false);

  field = buildField();
  $('field-name').textContent = `· post positions`;
  $('field-list').innerHTML = field
    .map((e) => `<li class="${e.isPlayer ? 'you' : ''}"><span class="bust">${portraitSVG(e.def, 34)}</span><span><b class="num-chip" style="background:${e.def.color};color:${textOn(e.def.color)}">${e.def.number}</b> ${esc(e.def.name)}${e.isPlayer ? ' (you)' : ''}</span><span class="sty">${STYLE_LABEL[e.def.style]} · ${DIST_INFO[(e.def.distancePref ?? 'mile') as DistanceKey].label}</span></li>`)
    .join('');
}

function renderDistance(): void {
  $('dist-pick').innerHTML = (Object.keys(DISTANCES) as DistanceKey[])
    .map((k) => {
      const d = DIST_INFO[k];
      const best = player.distancePref === k ? `<span class="best">${player.name.split(' ')[0]}'s best</span>` : '';
      return `<button role="radio" aria-checked="${k === distKey}" class="${k === distKey ? 'on' : ''}" data-d="${k}"><b>${d.label} · ${num(DISTANCES[k])} m</b><span>${d.laps} · ${d.time}</span>${best}</button>`;
    })
    .join('');
  const info = DIST_INFO[distKey];
  const fits = player.distancePref === distKey;
  const el = $('dist-fit');
  el.className = `fit ${fits ? 'good' : ''}`;
  const speedNote = info.speed > 1 ? ` Plays at ${info.speed}× speed by default.` : '';
  el.textContent = `Suits: ${info.suits}.${fits ? ` ${player.name} is at its best here.` : ''}${speedNote}`;
}

function renderFit(): void {
  const el = $('plan-fit');
  const fits = STYLE_PLAN[player.style] === plan.track;
  el.className = `fit ${fits ? 'good' : 'warn'}`;
  el.textContent = fits
    ? `${player.name} loves this track strategy: confidence builds as it runs.`
    : `${player.name} is a ${STYLE_LABEL[player.style].toLowerCase()}. Fighting its style costs confidence.`;
}

function setRide(auto: boolean, inRace: boolean): void {
  rideAuto = auto;
  for (const [you, au] of [['ride-you', 'ride-auto'], ['r-you', 'r-auto']]) {
    $(you).classList.toggle('on', !auto);
    $(you).setAttribute('aria-pressed', String(!auto));
    $(au).classList.toggle('on', auto);
    $(au).setAttribute('aria-pressed', String(auto));
  }
  $('controls').hidden = auto;
  // Strategy dropdowns are an Auto-jockey tool; when you ride, it's your hands.
  ($('infield').querySelector('.plan-mini') as HTMLElement).hidden = !auto;
  $('lane-controls').hidden = !auto;
  $('lane-hint').textContent = auto ? 'Auto jockey rides your plan' : 'Drag your horse to change lanes';
  if (inRace && race) myInput({ auto });
  if (inRace && auto) { stopStride?.(); stopStride = null; }
  setLaneButtons(plan.lane);
}

function setLaneButtons(lane: LanePref): void {
  $('btn-rail').classList.toggle('on', lane === 'rail');
  $('btn-rail').setAttribute('aria-pressed', String(lane === 'rail'));
  $('btn-wide').classList.toggle('on', lane === 'wide');
  $('btn-wide').setAttribute('aria-pressed', String(lane === 'wide'));
  renderPlanTap();
}

// ---------- Race ----------
// Which horse this device controls ('player' in solo races, p-<device> in family races).
let myHorseId = 'player';
/** Send an input for this device's horse (and to the host, in a family race). */
function myInput(inp: Parameters<Race['input']>[1]): void {
  race?.input(myHorseId, inp);
  if (net && !net.host && !net.tv) net.room.send({ type: 'input', horseId: myHorseId, inp });
}

// Play stats for the race that's on (null on a TV, which isn't a player). No names, ever.
let raceFacts: RaceFacts | null = null;
let strideTaps: number | null = null;
function noteRaceStart(id: string, kind: RaceFacts['kind'], riders: number, auto: boolean): void {
  strideTaps = null;
  raceFacts = { race_id: id, kind, class: currentClass(career).name, distance: distKey, career_race: raceCount + 1, player_race: getProfile().totalRaces + 1, riders };
  track('race_start', { ...raceFacts, ride: auto ? 'auto' : 'hand' });
}
function noteRaceFinish(p: NonNullable<Race['player']>, prize: number): void {
  if (!raceFacts) return;
  track('race_finish', {
    ...raceFacts, ride: p.auto ? 'auto' : 'hand', place: p.place, won: p.place === 1, prize,
    ...(lastBreak ? { break: lastBreak } : {}), ...(strideTaps === null ? {} : { stride: strideTaps }),
  });
  raceFacts = null;
}
onLeaving(() => {
  const p = race?.player;
  if (raceFacts && p && !p.finished) track('race_left', { ...raceFacts, pct: Math.round(100 * Math.min(1, p.dist / race!.distance)) });
});

function startRace(): void {
  stopBroadcast();
  const enteredUp = upEntered && !bigEntered;
  myHorseId = 'player';
  net = null;
  netDone = false;
  $('race').classList.remove('tv');
  ranTerms = terms();
  ranBig = bigEntered ? bigToday() : null;
  if (ranBig) distKey = ranBig.dist;
  field = buildField();
  // Entry fee: paid from the wallet (as much as you have; the office is kind to kids)
  if (ranTerms.fee) spend(Math.min(ranTerms.fee, wallet()));
  bigEntered = false;
  upEntered = false;
  if (pendingBuff) setTimeout(() => setCall(`${player.name} is In Form today!`, 'player'), 50);
  pendingBuff = undefined;
  const me = field.find((e) => e.isPlayer);
  if (me) me.startEnergy = startEnergy();
  if (pendingConfBoost) { confidence = Math.min(confCap, confidence + pendingConfBoost); if (me) me.confidence = confidence; pendingConfBoost = 0; }
  race = new Race(field, fieldSeed * 31 + raceCount, tuning, DISTANCES[distKey]);
  raceEvent = eventEntered ? eventToday() : null;
  eventEntered = false;
  $('race').classList.toggle('night', raceEvent?.id === 'night');
  $('rt-race').textContent = ranBig ? `🏆 ${tr(ranBig.name)} · ${DIST_INFO[distKey].label}` : raceEvent ? `${tr(raceEvent.name)} · ${DIST_INFO[distKey].label}` : DIST_INFO[distKey].race;
  launchRace(fieldSeed * 7 + raceCount);
  noteRaceStart(crypto.randomUUID(), ranBig ? 'big' : raceEvent ? 'event' : enteredUp ? 'up' : 'class', 1, rideAuto);
  // ?bcast previews the big-screen broadcast in a solo race.
  if (new URLSearchParams(location.search).has('bcast')) { $('race').classList.add('tv'); startBroadcast(new Map([['player', jockey]]), $('rt-race').textContent ?? ''); }
}

// The hand-played start: the gate close-up, then the stride taps.
let gate: GateHandle | null = null;
let gateSync: GateSync | null = null;
let stopStride: (() => void) | null = null;
let lastBreak: BreakGrade | null = null;
function endStart(): void { gate?.stop(); gateSync?.stop(); stopStride?.(); stretch?.stop(); tvPhoto?.stop(); gate = null; tvPhoto = null; gateSync = null; stopStride = null; stretch = null; stretchArt = null; }

// The home stretch, seen from alongside, and the photo when the finish is truly close.
let stretch: StretchHandle | null = null;
let stretchArt: StretchArt | null = null;
let photoPlaying: Promise<void> | null = null;
/** The host's own word on the finish (family races, on phones that aren't the host). */
let official: ReturnType<typeof photoFinish> = 'wait';
let crossedAt = 0;

function enterStretch(r: Race): void {
  if (!stretchArt || stretch || r.distance - r.player!.dist > STRETCH_LEFT || r.player!.finished) return;
  stopStride?.(); stopStride = null;
  stretch = runHomeStretch({
    host: $('stage'), race: r, art: stretchArt, night: raceEvent?.id === 'night',
    lead: () => (net ? null : scene.lead),
    floor: () => ($('stage').classList.contains('landscape') ? null : $(rideAuto && !net ? 'lane-controls' : 'controls').offsetTop || null),
    onLane: (lane) => myInput({ lane }),
  });
}

/** Your horse has crossed: the photo if it was close, the finish splash if not. */
function crossTheLine(r: Race, p: NonNullable<Race['player']>): void {
  crossedAt ||= performance.now();
  let close = net && !net.host ? official : photoFinish(r);
  if (close === 'wait') {
    if (performance.now() - crossedAt < 1500) return;
    close = null; // lost the host: call it on what we have
  }
  finishSplashed = true;
  scene.rate = 1;
  raceAmb.duck(0.5);
  if (!close || !stretch) {
    if (!net) scene.freeze(1700); // solo: true freeze-frame; family races keep running for everyone
    void playFinishSplash({ place: p.place, ord: ordinal(p.place), name: player.name, color: p.def.color });
    return;
  }
  if (!net) scene.setHeld(true);
  raceAmb.set(0.2, 0, 1);
  $('rt-pos').textContent = '?';
  setCall('It’s a photo! Too close to call!', 'big');
  if (close.ahead.place === 1) narrator.photoMargin = marginWord(close.margin);
  hideResult = true;
  const playing = photoPlaying = stretch.photo(close, ordinal, () => {
    if (race !== r) return;
    hideResult = false;
    $('rt-pos').textContent = ordinal(p.place);
    tickNarration(r);
  });
  void playing.then(() => {
    if (photoPlaying === playing) photoPlaying = null;
    if (race === r) { hideResult = false; if (!net) scene.setHeld(false); }
  });
}
let hideResult = false;

// The TV's photo, so the whole room finds out together: same rule and timing as the phones.
let tvPhoto: PhotoHandle | null = null;
let tvRiders = new Map<string, string>(); // horse id -> who's riding
let tvRevealed = false;
/** The finish is too close to say yet (or the photo hasn't been shown): the TV gives nothing away. */
const tvHush = (): boolean => !!net?.tv && !!race && !tvRevealed && (!!tvPhoto || familyPhoto(race, new Set(tvRiders.keys())) !== null);
function tvCheckPhoto(r: Race): void {
  if (!net?.tv || tvPhoto || tvRevealed || !stretchArt) return;
  const close = familyPhoto(r, new Set(tvRiders.keys()));
  if (!close || close === 'wait') return;
  setCall('It’s a photo! Too close to call!', 'big');
  if (close.ahead.place === 1) narrator.photoMargin = marginWord(close.margin);
  tvPhoto = runPhoto({
    host: $('stage'), art: stretchArt.close, photo: close, hero: null, ord: ordinal, rider: (h) => tvRiders.get(h.def.id),
    onReveal: () => { if (race !== r) return; tvRevealed = true; broadcast?.cheered(); tickNarration(r); },
  });
  const playing = photoPlaying = tvPhoto.done;
  void playing.then(() => { if (photoPlaying === playing) photoPlaying = null; tvPhoto = null; });
}

/** The gate waits for this art too, but never for long. */
const artReady = (art: { ready: Promise<void> }): Promise<void> => Promise.race([art.ready, new Promise<void>((r) => setTimeout(r, 4000))]);

/** Straight after the gate: alongside your horse, tap with its first strides (only when you're riding). */
function findStride(art: StrideArt, night: boolean): void {
  const r = race;
  if (!r?.player || r.player.auto || r.finished) return;
  const st = $('stage').getBoundingClientRect();
  const c = $('controls').getBoundingClientRect();
  const land = $('stage').classList.contains('landscape');
  stopStride = runStride({
    host: $('stage'), race: r, art, night,
    button: land || !c.width ? null : { left: c.left - st.left, top: c.top - st.top, width: c.width, height: c.height },
    onDone: (score) => { if (race === r) playStride(score); },
  });
}

function playStride(score: number): void {
  race?.playStride(myHorseId, score);
  strideTaps = score;
  if (net && !net.host && score) net.room.send({ type: 'stride', horseId: myHorseId, score });
}

/** Family race: every device shows the gate, the bell is shared, and each phone times its own tap. */
function launchFamilyGate(r: Race, n: NonNullable<typeof net>, seed: number, roster: StartMsg['roster'], devices: string[]): void {
  const riders = new Map(roster.map((m) => [horseIdFor(m.id), { name: m.name && m.name !== 'You' ? m.name : m.horse.name, jockey: m.jockey as Jockey | undefined }]));
  const art = n.tv ? null : prepareStride(r, jockey, riders);
  // The TV opens on the overhead view, so its horses are drawn before the gate is ready.
  stretchArt = prepareStretch(r, jockey, art, riders, () => race === r);
  const first = art ?? stretchArt;
  const sync = new GateSync({
    seed, host: n.host, me: deviceId, riders: roster.map((m) => m.id), devices,
    send: (m) => n.room.send(m),
    onGo: (bellAt, quiet) => scenePlay.go(bellAt, quiet),
    onBreak: (id, grade) => scenePlay.rival(horseIdFor(id), grade),
    onOff: (breaks) => {
      if (race !== r) return;
      for (const [id, grade] of Object.entries(breaks)) r.playBreak(horseIdFor(id), grade);
      scenePlay.off();
      scene.setHeld(false);
      if (!n.tv) raceAmb.start();
    },
  });
  const scenePlay = runGate({
    host: $('race'), race: r, jockey, auto: false, night: false, ready: Promise.all([transitionDone(), artReady(first)]).then(() => undefined),
    onBreak: (grade) => { if (!n.tv && grade) { lastBreak = grade; sync.broke(grade); } },
    onCut: () => { if (art && race === r) findStride(art, false); },
    family: {
      tv: n.tv,
      riders,
      onReady: () => sync.ready(),
    },
  });
  gate = scenePlay;
  gateSync = sync;
}

/** Show the race screen and start the scene for whatever race is set up. */
function launchRace(narratorSeed: number, roster: StartMsg['roster'] = [], devices: string[] = []): void {
  endStart();
  lastBreak = null;
  greeted = false;
  ($('pm-track') as HTMLSelectElement).value = plan.track;
  ($('pm-close') as HTMLSelectElement).value = plan.close;
  $('pm-start').textContent = `${START_LABEL[plan.start]} ✓`;
  narrator = new Narrator(narratorSeed);
  $('call-cur').textContent = '';
  $('call-prev').textContent = '';
  lastCallId = -1;
  lastTickMs = performance.now();
  setCall('Horses are loading into the gate…', 'info');
  finishSplashed = false;
  hideResult = false;
  photoPlaying = null;
  official = 'wait';
  crossedAt = 0;
  tvRevealed = false;
  tvRiders = new Map(roster.map((m) => [horseIdFor(m.id), m.name && m.name !== 'You' ? m.name : '']));
  show('race');
  // Don't start the clock while a curtain is still covering the gate.
  scene.setHeld(true);
  const tv = $('race').classList.contains('tv');
  if (net) launchFamilyGate(race!, net, narratorSeed, roster, devices);
  else if (tv || new URLSearchParams(location.search).has('bcast')) {
    void transitionDone().then(() => {
      if (!race) return;
      scene.setHeld(false);
      gateBell();
      if (!$('race').classList.contains('tv')) raceAmb.start();
    });
  } else {
    // Solo: the starting gate up close, then a cut to the overhead view.
    const r = race!;
    const night = raceEvent?.id === 'night';
    const art = rideAuto ? null : prepareStride(r, jockey);
    stretchArt = prepareStretch(r, jockey, art, undefined, () => race === r);
    const auto = rideAuto;
    const openGate = (): void => { gate = runGate({
      host: $('race'), race: r, jockey, auto, night, ready: Promise.all([transitionDone(), art && artReady(art)]).then(() => undefined),
      onBreak: (grade) => {
        lastBreak = grade;
        if (grade) r.playBreak(myHorseId, grade);
        scene.setHeld(false);
        raceAmb.start();
      },
      onCut: () => { if (art && race === r) findStride(art, night); },
    }); };
    // The first hand-ridden race: the bird shows HOLD and WHIP before the gate takes the screen.
    if (auto) openGate();
    else void transitionDone().then(raceTip).then(() => { if (race === r && $('race').classList.contains('active')) openGate(); });
  }
  if (net) {
    // Family races start hand-ridden (every device agrees); keep your solo preference.
    const keep = rideAuto;
    setRide(false, false);
    rideAuto = keep;
  } else setRide(rideAuto, false);
  scene.setArt(stretchArt);
  scene.setup(race!, hooks, tuning.gameSpeed);
  if (!game) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    scene.setDpr(dpr);
    const stage = $('stage');
    const size = () => ({ w: Math.max(50, stage.clientWidth), h: Math.max(50, stage.clientHeight) });
    const { w, h } = size();
    game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent: 'phaser',
      transparent: true,
      width: w * dpr,
      height: h * dpr,
      scale: { mode: Phaser.Scale.NONE },
      scene: [scene],
      banner: false,
    });
    const fit = () => {
      const { w: cw, h: ch } = size();
      if (!game) return;
      game.scale.resize(cw * dpr, ch * dpr);
      const c = game.canvas;
      if (c) { c.style.width = `${cw}px`; c.style.height = `${ch}px`; }
    };
    game.events.once('ready', fit);
    new ResizeObserver(fit).observe(stage);
  }
}

function renderRibbon(r: Race): void {
  const el = $('ribbon');
  if (el.childElementCount !== r.horses.length) {
    el.innerHTML = r.horses.map((h) => h.isPlayer
      ? `<span class="rb you rb-face">${portraitSVG(h.def, 30)}</span>`
      : `<span class="rb" style="background:${h.def.color};color:${textOn(h.def.color)}">${h.def.number}</span>`).join('');
  }
  const lead = Math.max(...r.horses.map((h) => h.dist));
  const span = 30; // meters shown behind the leader
  r.horses.forEach((h, i) => {
    const node = el.children[i] as HTMLElement;
    const behind = Math.min(span, lead - h.dist);
    node.style.left = `calc(${(1 - behind / span) * 100}% - ${(1 - behind / span) * 26}px)`;
    node.style.zIndex = h.isPlayer ? '20' : String(10 - Math.round(behind / 4));
  });
}

function setCall(text: string, kind: string): void {
  // Teleprompter: the line just read slides down, smaller and dimmed.
  const box = $('call');
  const cur = $('call-cur');
  const prev = $('call-prev');
  const lastText = cur.textContent ?? '';
  prev.textContent = lastText && lastText !== text ? lastText : '';
  cur.textContent = text;
  box.className = `call ${kind}`;
  for (const el of [cur, prev]) {
    el.classList.remove('in');
    void el.offsetWidth;
    el.classList.add('in');
  }
}

const hooks = {
  onLayout(l: StageLayout) {
    const inf = $('infield');
    const stage = $('stage');
    stage.classList.toggle('landscape', l.landscape);
    const controls = $('controls');
    const lanes = $('lane-controls');
    if (l.landscape) {
      inf.style.left = `${l.infield.x + 8}px`;
      inf.style.top = `${l.infield.y + 4}px`;
      inf.style.width = `${l.infield.w - 16}px`;
      inf.style.height = `${l.infield.h - 8}px`;
      inf.style.flexDirection = 'column';
      const bw = 92;
      const bh = Math.min(160, l.height * 0.45);
      const top = (l.height - bh) / 2;
      for (const [btn, side] of [['btn-hold', 'L'], ['btn-whip', 'R'], ['btn-rail', 'L'], ['btn-wide', 'R']] as const) {
        const b = $(btn);
        b.style.width = `${bw}px`;
        b.style.height = `${bh}px`;
        b.style.top = `${top}px`;
        b.style.left = side === 'L' ? '14px' : `${l.width - bw - 14}px`;
      }
      controls.style.cssText = '';
      lanes.style.cssText = '';
    } else {
      const ctlH = Math.min(92, l.infield.h * 0.22);
      // The infield is narrow held upright, so HOLD and WHIP are stacked, each the full width.
      // They are taller than RAIL and WIDE: a hand rider has no plan menus above them.
      const rideH = Math.min(150, l.infield.h * 0.46);
      inf.style.left = `${l.infield.x}px`;
      inf.style.top = `${l.infield.y}px`;
      inf.style.width = `${l.infield.w}px`;
      inf.style.height = `${l.infield.h - ctlH - 12}px`;
      for (const [el, h] of [[controls, rideH], [lanes, ctlH]] as const) {
        el.style.left = `${l.infield.x}px`;
        el.style.top = `${l.infield.y + l.infield.h - h}px`;
        el.style.width = `${l.infield.w}px`;
        el.style.height = `${h}px`;
      }
      for (const btn of ['btn-hold', 'btn-whip', 'btn-rail', 'btn-wide']) {
        const b = $(btn);
        b.style.cssText = '';
      }
    }
  },
  onTick(r: Race) {
    if (net?.host && performance.now() - lastSnapMs > 100) {
      lastSnapMs = performance.now();
      net.room.send({ type: 'snap', snap: makeSnapshot(r) });
    }
    const p = r.player;
    if (!p) { if (net?.host) tvCheckPhoto(r); if (!tvHush()) tickNarration(r); return; }
    if (!net?.tv) {
      enterStretch(r);
      if (!net && stretch && scene.rate === 1 && tightAtWire(r)) { if (stretch.tense()) scene.rate = 0.16; }
      if ((p.finished || crossedAt) && !finishSplashed) crossTheLine(r, p);
    }
    // Nothing gives the result away before the photo does.
    const secret = hideResult || (!!stretch && !finishSplashed && r.distance - p.dist < 3);
    renderRibbon(r);
    phoneSoundscape(r);
    $('b-energy').style.width = `${p.energy}%`;
    $('b-conf').style.width = `${p.confidence}%`;
    $('b-cap').style.left = `${p.confCap}%`;
    if (!secret) $('rt-pos').textContent = p.finished ? ordinal(p.place) : ordinal(p.rank);
    const phaseText = { gate: 'At the gate', start: 'The break', track: 'Track', close: 'Closing', done: 'Finished' }[p.phase];
    const pct = Math.min(100, Math.round((p.dist / r.distance) * 100));
    const { lap, laps } = r.lap(p);
    $('rt-phase').textContent = laps > 1 ? `Lap ${lap} of ${laps} · ${phaseText}` : `${phaseText} · ${pct}%`;
    $('pm-track').classList.toggle('now', p.phase === 'track' || p.phase === 'start');
    $('pm-close').classList.toggle('now', p.phase === 'close');
    renderPlanTap();
    if (!secret) tickNarration(r);
  },
  onFinish(r: Race) {
    if (net) { if (net.host) { net.room.send({ type: 'final', snap: makeSnapshot(r) }); finishFamilyRace(); } return; }
    showResults(r);
  },
  onLaneRequest(lane: number) {
    myInput({ lane });
  },
};

/** Crowd builds toward the wire; hooves are louder while your horse is in the thick of it. */
function phoneSoundscape(r: Race): void {
  const p = r.player;
  if (!p) return;
  if (p.finished) { raceAmb.set(0.65, 0.15, 0.5); return; }
  const lead = Math.max(...r.horses.map((h) => h.dist));
  const prog = Math.min(1, lead / r.distance);
  const pack = r.horses.filter((h) => h !== p && Math.abs(h.dist - p.dist) < 6).length; // horses right around you
  const crowd = 0.12 + 0.55 * prog * prog + (r.distance - lead < 240 ? 0.25 : 0);
  raceAmb.set(crowd, 0.45 + Math.min(0.45, pack * 0.12), 1);
}

function tickNarration(r: Race): void {
    const now = performance.now();
    const call = narrator.update(r, Math.min(0.25, (now - lastTickMs) / 1000));
    lastTickMs = now;
    if (call.id !== lastCallId && call.text) {
      lastCallId = call.id;
      setCall(call.text, call.kind);
    }
}

// ---------- Results ----------
/** Race clock: 59.30s, 1:23.45 */
function raceTime(seconds: number): string {
  const cs = Math.round(seconds * 100);
  const mins = Math.floor(cs / 6000);
  const secs = ((cs % 6000) / 100).toFixed(2).padStart(5, '0');
  return mins ? `${mins}:${secs}` : `${secs}s`;
}
function showResults(r: Race): void {
  stopBroadcast();
  const st = r.standings();
  const p = r.player!;
  raceCount++;
  countRace();
  // The prototype tuning sliders (whip, stamina, traffic) change race times, so those runs don't set records.
  const standard = (['whipPower', 'staminaDrain', 'blockingStrength'] as const).every((k) => Math.abs(tuning[k] - DEFAULT_TUNING[k]) < 0.001);
  const best = p.finished && standard ? recordBest(distKey, p.finishTime, player.name) : null;
  const t = ranTerms ?? termsFor(career);
  const prize = Math.round(prizeFor(p.place, !!raceEvent) * (net ? 1 : t.prize));
  noteRaceFinish(p, prize);
  const promoted = net ? null : recordFinish(career, p.place, { points: t.points, winBonus: t.winBonus, winsWorth: t.winsWorth });
  if (!net && ranBig && p.place === 1) {
    (career.bigWins ??= []).push(ranBig.name);
    const m = unownedFrom('big');
    if (m && giveMask(m.id)) growthLog.push({ text: `🎁 Big-race prize: the ${m.name} mask! Try it on at the Grooming Station.`, cls: 'big' });
  }
  const rivalLines = net ? [] : recordRivals(career, p.place, st.filter((h) => rivalOf(h.def.id)).map((h) => ({ id: h.def.id, place: h.place })));
  const bigLine = ranBig ? (p.place === 1 ? `🏆 ${player.name} wins the ${ranBig.name}!` : `${ranBig.name}: finished ${ordinal(p.place)}.`) : '';
  if (prize) earn(prize);
  if (!net && prize) career.earnings = (career.earnings ?? 0) + prize;
  $('res-prize').hidden = !prize;
  $('res-prize').innerHTML = prize ? `${hdCoin(26)}<span>Prize money <b id="res-prize-n">${hd(0)}</b></span><span aria-hidden="true">→</span>${walletTag('short', '', wallet() - prize, '#res-prize-n')}` : '';
  if (prize) countUp($('res-prize-n'), prize);
  if (!career.distances.includes(distKey)) career.distances.push(distKey);
  career.bestPlace = Math.min(career.bestPlace, p.place);
  if (raceEvent && p.place === 1) career.eventWins.push(raceEvent.name);
  let earnedShoe = false;
  if (raceEvent && p.place === 1 && !career.horseshoe) {
    career.horseshoe = true;
    earnedShoe = true;
    for (const k of Object.keys(player.stats) as StatKey[]) raisePeak(k, 2);
  }
  lastPlace = p.place;
  if (p.place === 1) record.w++;
  else if (p.place === 2) record.p++;
  else if (p.place === 3) record.s++;
  // Growth from this race.
  growthLog = [];
  if (webPending) {
    webPending = false;
    webWord = weaveNewWord();
    webFresh = true;
    growthLog.push({ text: `Back at the barn, Willa finished a new word: ${webWord}.` });
  }
  if (p.place === 1) raiseCap(3, 'a win');
  else if (p.place <= 3) raiseCap(2, 'a top-3 finish');
  if (STYLE_PLAN[player.style] === p.plan.track) raiseCap(1, 'ran its natural style');
  const overWhips = r.events.filter((e) => e.code === 'overWhip').length;
  if (overWhips) changeTrust(-3 * Math.min(2, overWhips), 'too much whip');
  else changeTrust(2, 'a kind ride');
  // Confidence carries into the next race, eased toward the horse's natural level.
  confidence = Math.min(confCap, Math.round(p.confidence * 0.6 + player.boldness * 0.4));
  fatigue = Math.min(100, fatigue + RACE_FATIGUE);
  hungerWeekEnd();
  snapStatWeek(true);
  day++;
  rustWeeks = 0;
  rustApplied = 0;
  weekPassed();
  weeklyTell();
  const barnNews = barnWeek();
  if (barnNews) growthLog.push({ text: barnNews, cls: 'big' });
  actionsLeft = ACTIONS_PER_DAY;
  // Gifts: fans cheer up a last-place horse; event winners earn a prize meal.
  pendingGift = null;
  if (raceEvent && p.place === 1) pendingGift = { food: PRIZE_POOL[Math.floor(Math.random() * PRIZE_POOL.length)], from: 'prize' };
  else if (p.place === st.length) pendingGift = { food: CROWD_POOL[Math.floor(Math.random() * CROWD_POOL.length)], from: 'crowd' };
  save();
  const winT = st[0].finishTime;
  $('res-title').textContent = p.place === 1 ? `${player.name} wins!` : `${player.name} finished ${ordinal(p.place)}`;
  const tips: string[] = [];
  if (lastBreak === 'early') tips.push('Jumped the gate before the bell. Wait for the ring, then tap.');
  if (lastBreak === 'late') tips.push('Slow out of the gate. Gate drills make the timing more forgiving.');
  if (p.whipCount > 14) tips.push('Lots of whipping today. Your horse lost some heart.');
  if (p.energy < 1 && p.place > 3) tips.push('Ran out of gas. Try a calmer track strategy or more Hold mid-race.');
  if (p.energy > 25) tips.push(`Finished with ${Math.round(p.energy)}% energy left: you could have pushed harder.`);
  $('res-sub').textContent = `${ranBig ? `${tr(ranBig.name)} · ` : raceEvent ? `${tr(raceEvent.name)} · ` : ''}${DIST_INFO[distKey].race} (${num(DISTANCES[distKey])} m) · time ${raceTime(p.finishTime)} · plan: ${START_LABEL[p.plan.start]} → ${TRACK_LABEL[p.plan.track]} → ${CLOSE_LABEL[p.plan.close]}. ${tips.join(' ')}`;
  $('res-list').innerHTML = st
    .map((h) => {
      const gap = h.place === 1 ? `${h.finishTime.toFixed(2)}s` : `+${(h.finishTime - winT).toFixed(2)}s`;
      return `<li class="${h.isPlayer ? 'you' : ''}"><span class="pl">${ordinal(h.place)}</span><span class="tok" style="background:${h.def.color};color:${textOn(h.def.color)}">${h.def.number}</span><span>${h.def.name}<br><span class="plan">${TRACK_LABEL[h.plan.track]} · ${CLOSE_LABEL[h.plan.close]}</span></span><span class="tm">${gap}</span></li>`;
    })
    .join('');
  lastMood = moodOf(p, overWhips);
  $('mood-line').innerHTML = `<b>${esc(player.name)}</b> is ${MOOD_HINT[lastMood]}.`;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.greet')) { b.disabled = false; b.classList.remove('picked'); }
  $('praise-msg').textContent = '';
  renderGrowthLog();
  greeted = false;
  if (best?.isBest) {
    const at = DIST_INFO[distKey].label;
    growthLog.push({ text: best.prev
      ? `⏱ New personal best at the ${at}: ${raceTime(p.finishTime)}! ${(best.prev.time - Math.round(p.finishTime * 100) / 100).toFixed(2)}s faster than ${best.prev.horse === player.name ? 'before' : escapeHtml(best.prev.horse)}.`
      : `⏱ First time on the board at the ${at}: ${raceTime(p.finishTime)}. It's in the Trophy Room.`, cls: 'big' });
  }
  if (bigLine) growthLog.push({ text: bigLine, cls: 'big' });
  for (const l of rivalLines) growthLog.push({ text: l, cls: l.startsWith('⚔️') ? 'big' : '' });
  for (const h of st) {
    const p2 = h.isPlayer ? null : patternOf(h.def);
    if (!p2) continue;
    if (!net) spottedNow();
    if (sawCoat(p2, h.def.name)) growthLog.push({ text: `✨ Did you see ${escapeHtml(h.def.name)}? That's the rare ${PATTERN_NAME[p2]} coat! It's in your Coat Book now.`, cls: 'big' });
  }
  if (promoted) growthLog.push({ text: `🏅 Promoted! ${player.name} moves up to ${promoted} races: tougher rivals, bigger prizes.`, cls: 'big' });
  if (earnedShoe) growthLog.push({ text: `🍀 Earned a Lucky Horseshoe! Every stat can now grow a little higher.`, cls: 'big' });
  checkFriends();
  renderGrowthLog();
  renderGift();
  const done = careerOver();
  // Solo: the greeting happens on the ranch after the results (family races keep it here).
  $('praise-card').hidden = !net;
  // The full log sits in that card, so solo races show the headlines here instead.
  const news = growthLog.filter((g) => g.cls === 'big');
  $('race-news').hidden = !!net || !news.length;
  $('race-news-list').innerHTML = news.map((g) => `<li class="big">${g.text}</li>`).join('');
  pendingGreet = !net && !done;
  if (!net) postFamily();
  $('race-again').hidden = true;
  $('to-paddock').textContent = net ? 'Back to the family room' : done ? 'Retirement ceremony 🎉' : 'Back to stable';
  if (done) $('res-title').textContent += ` · Farewell race`;
  prizeDue = prize > 0; // coin clink when the results land
  fanfareDue = !net && !!ranBig && p.place === 1; // marquee-race win: fanfare when the screen lands
  show('results');
}

function renderGift(): void {
  const card = $('gift-card');
  card.hidden = !pendingGift || (pendingGift.from === 'crowd' && !net);
  if (!pendingGift) return;
  const f = FOODS[pendingGift.food];
  $('gift-ico').textContent = f.ico;
  $('gift-btns').hidden = false;
  if (pendingGift.from === 'prize') {
    $('gift-title').textContent = `${raceEvent?.name ?? 'Event'} prize!`;
    $('gift-text').innerHTML = `The winner's prize: <b>${f.name}</b> (${f.effect}). It goes in the treat bag and keeps until you need it.`;
  } else {
    $('gift-title').textContent = 'A gift from the crowd';
    $('gift-text').innerHTML = `Fans felt for ${player.name} and sent <b>${f.name}</b> (${f.effect}). Accept and ${player.name} eats it now, saving you a feeding action.`;
  }
  card.classList.toggle('prize', pendingGift.from === 'prize');
}

function answerGift(accept: boolean): void {
  if (!pendingGift) return;
  if (accept && pendingGift.from === 'crowd') career.crowdGifts++;
  if (accept && pendingGift.from === 'prize') {
    bag[pendingGift.food] = (bag[pendingGift.food] ?? 0) + 1;
    $('gift-text').textContent = `${FOODS[pendingGift.food].name} is in the treat bag.`;
  } else if (accept) {
    fedDay = day; // the crowd's gift is this week's meal
    const { lead, notes } = eat(pendingGift.food);
    $('gift-text').textContent = `${lead} ${notes.join(' ')}`;
  } else {
    $('gift-text').textContent = 'You thanked the fans and passed it along to another stable.';
  }
  $('gift-btns').hidden = true;
  pendingGift = null;
  save();
}

function greet(g: Greeting): GreetingResult | null {
  if (greeted) return null;
  greeted = true;
  const out = greetOutcome(player, lastMood, g);
  confidence = Math.max(0, Math.min(confCap, confidence + out.confidence));
  if (out.trust) changeTrust(out.trust, GREETING_LABEL[g].toLowerCase());
  if (out.buff) {
    pendingBuff = out.buff;
    growthLog.push({ text: inFormText(), cls: 'big' });
  }
  $('praise-msg').innerHTML = `${out.text}${out.why ? `<div class="praise-why">${out.why}.</div>` : ''}`;
  renderGrowthLog();
  save();
  for (const b of document.querySelectorAll<HTMLButtonElement>('.greet')) {
    b.disabled = true;
    b.classList.toggle('picked', (b.dataset.g ?? b.dataset.rg) === g);
  }
  return out;
}

// ---------- Wiring ----------
function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? '#2B2118' : '#FFFBF2';
}

function bindPlanSelect(id: string, key: keyof RacePlan): void {
  $(id).addEventListener('change', (e) => {
    (plan as unknown as Record<string, string>)[key] = (e.target as HTMLSelectElement).value;
    if (key === 'track') renderFit();
  });
}
bindPlanSelect('plan-start', 'start');
bindPlanSelect('plan-track', 'track');
bindPlanSelect('plan-close', 'close');
bindPlanSelect('plan-lane', 'lane');

$('ride-you').addEventListener('click', () => setRide(false, false));
$('ride-auto').addEventListener('click', () => setRide(true, false));
$('r-you').addEventListener('click', () => setRide(false, true));
$('r-auto').addEventListener('click', () => setRide(true, true));
$('new-field').addEventListener('click', () => { fieldSeed++; renderPaddock(); });
$('dist-pick').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (bigEntered) { stableMsg(''); $('dist-fit').textContent = `The ${bigToday()?.name} is run at the ${DIST_INFO[bigToday()!.dist].label}. Tap the big race card to run a normal race instead.`; return; }
  distKey = b.dataset.d as DistanceKey;
  // Longer races default to a slightly faster play speed (still adjustable).
  const sp = $('t-speed') as HTMLInputElement;
  sp.value = String(DIST_INFO[distKey].speed);
  sp.dispatchEvent(new Event('input'));
  renderDistance();
});
$('start-race').addEventListener('click', startRace);
$('race-again').addEventListener('click', () => { fieldSeed++; startRace(); });
$('to-paddock').addEventListener('click', () => {
  fieldSeed++;
  save();
  if (net && lobby) { show('family'); lobby.backToRoom(); return; }
  if (careerOver()) retire();
  else { if (pendingGreet) home = 'ranch'; show('stable'); }
});
for (const b of document.querySelectorAll<HTMLButtonElement>('.greet[data-g]')) b.addEventListener('click', () => greet(b.dataset.g as Greeting));

initPlanTap();
$('pm-track').addEventListener('change', (e) => myInput({ track: (e.target as HTMLSelectElement).value as TrackPlan }));
$('pm-close').addEventListener('change', (e) => myInput({ close: (e.target as HTMLSelectElement).value as ClosePlan }));
$('btn-rail').addEventListener('click', () => { plan.lane = 'rail'; setLaneButtons('rail'); myInput({ lanePref: 'rail' }); });
$('btn-wide').addEventListener('click', () => { plan.lane = 'wide'; setLaneButtons('wide'); myInput({ lanePref: 'wide' }); });

// Hold: press and keep holding. Whip: tap.
// A long label ("SEGURAR", "CRAVACHE") shrinks until it fits its button.
const fitLabel = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const b = target as HTMLElement;
    b.style.fontSize = '';
    if (b.clientWidth && b.scrollWidth > b.clientWidth) b.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(b).fontSize) * (b.clientWidth - 6) / b.scrollWidth)}px`;
  }
});
for (const id of ['btn-hold', 'btn-whip']) fitLabel.observe($(id));
const holdBtn = $('btn-hold');
const setHold = (v: boolean) => { holdBtn.classList.toggle('pressed', v); myInput({ hold: v }); };
holdBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); holdBtn.setPointerCapture(e.pointerId); setHold(true); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) holdBtn.addEventListener(ev, () => setHold(false));
const whipBtn = $('btn-whip');
whipBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  whipBtn.classList.add('pressed');
  myInput({ whip: true });
  setTimeout(() => whipBtn.classList.remove('pressed'), 110);
});
for (const b of [holdBtn, whipBtn]) b.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (!$('race').classList.contains('active') || e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'z') setHold(true);
  else if (k === 'x' || k === ' ') { e.preventDefault(); myInput({ whip: true }); }
  else if (k === 'a') scene.nudgeLane(-1);
  else if (k === 'd') scene.nudgeLane(+1);
});
window.addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'z') setHold(false); });

// Tune panel.
function bindSlider(id: string, out: string, key: keyof Tuning, fmt: (v: number) => string): void {
  const input = $(id) as HTMLInputElement;
  const update = () => { tuning[key] = Number(input.value); $(out).textContent = fmt(tuning[key]); };
  input.addEventListener('input', update);
  update();
}
bindSlider('t-speed', 'v-speed', 'gameSpeed', (v) => `${v.toFixed(2).replace(/0$/, '')}×`);
bindSlider('t-whip', 'v-whip', 'whipPower', (v) => v.toFixed(1));
bindSlider('t-drain', 'v-drain', 'staminaDrain', (v) => v.toFixed(2));
bindSlider('t-block', 'v-block', 'blockingStrength', (v) => v.toFixed(1));

// ---------- Stable ----------
let fatigue = 0;
/** The game week (the save calls it `day` from before weeks). */
let day = 1;
/** Training weeks in a row (no race): makes the horse rusty. */
let rustWeeks = 0;
let rustApplied = 0;
/** Stat points lost since the horse's peak. */
let declined = 0;
const treats: Record<TreatId, number> = { treatA: 0, treatB: 0, starfruit: 0 };
let pendingConfBoost = 0;
let cleanupDrill: (() => void) | null = null;
const RACE_FATIGUE = 35;
const DRILL_FATIGUE = 25;

// ---------- Feed board ----------
// A rotating weekly board (3 free meals + 1 special bought with Horse Dollars) and each
// horse's tastes, from "hates it" to "favourite" (see career/feeds.ts).
type FeedId = FoodId;
// What fans can send after a last-place finish, and what event winners receive.
const CROWD_POOL: FoodId[] = ['hay', 'carrots', 'apples', 'clover'];
const PRIZE_POOL: FoodId[] = ['goldenOats', 'honeyMash', 'starfruit', 'rainbowCarrot'];
let fedDay = 0;
let drillBoost = 0; // from oats etc.: extra share of drill gains on the next drill
let statBoost: Partial<Record<StatKey, number>> = {}; // stat-focused feeds: next drill training that stat
let weekBoostDay = 0; // Peanut Brittle: every drill this week +15%
let boughtDay = 0; // the board's special can be bought once a week
let tastesKnown: Partial<Record<FoodId, Taste>> = {};
const bag: Partial<Record<FoodId, number>> = {}; // won or bought foods: they keep
const paidBag: Partial<Record<FoodId, number>> = {}; // how many of those were bought with real money
let trainFoodDay = 0; // strong training foods (TRAINING_FOODS): one a week, bought or earned
const trainFoodUsed = (f: FoodId): boolean => TRAINING_FOODS.includes(f) && trainFoodDay === day;
const TRAIN_FOOD_NOTE = 'One strong training food a week. Save it for next week';
/** Take one from the bag, earned ones first. Returns whether it was a real-money one. */
function takeFromBag(f: FoodId): boolean {
  const paid = (paidBag[f] ?? 0) >= (bag[f] ?? 0) && (paidBag[f] ?? 0) > 0;
  bag[f] = (bag[f] ?? 0) - 1;
  if (!bag[f]) delete bag[f];
  if (paid) { paidBag[f]!--; if (!paidBag[f]) delete paidBag[f]; }
  return paid;
}
function putInBag(f: FoodId, paid = false, n = 1): void {
  bag[f] = (bag[f] ?? 0) + n;
  if (paid) paidBag[f] = (paidBag[f] ?? 0) + n;
}
/** For the bag lists: say when the next one eaten is a bought one, because it marks the horse. */
const paidNote = (f: FoodId): string => ((paidBag[f] ?? 0) >= (bag[f] ?? 0) && (paidBag[f] ?? 0) > 0 ? ' · Bought: some family races may not allow this horse afterwards' : '');
let favKnown = false;
const tastes = () => tastesFor(player.id, player.need ?? 'social');
const favoriteFeed = (): FoodId => (Object.keys(FOODS) as FoodId[]).find((f) => tastes()[f] === 'favourite')!;
const board = () => weeklyBoard(player.id, day, eventToday()?.name);
const hungry = (): boolean => fedDay !== day;
const HUNGRY_ENERGY = 5;

// ---------- Actions between races ----------
const ACTIONS_PER_DAY = 3;
let actionsLeft = ACTIONS_PER_DAY;
function spendAction(): void {
  actionsLeft = Math.max(0, actionsLeft - 1);
}
function needAction(): boolean {
  if (actionsLeft > 0) return true;
  stableMsg('No actions left this week. Race, or train another week.', true);
  return false;
}

// ---------- Career ----------
let career: CareerLog = NEW_CAREER();
const HALL_KEY = 'hcd-hall-v1';
let hall: RetiredCard[] = [];
// Cards scanned in before cards were checked get cleaned here too.
try { hall = (JSON.parse(localStorage.getItem(HALL_KEY) ?? '[]') as RetiredCard[]).map((c) => cleanData(c)).filter((c) => (c?.guest ? cardOk(c) : !!c?.horse)); } catch { hall = []; }
let retiredCard: RetiredCard | null = null;

/** A career ends after 25 races or 50 weeks, whichever comes first. */
function careerOver(): boolean { return raceCount >= CAREER_RACES || day > CAREER_WEEKS; }
const weeksLeft = (): number => Math.max(0, CAREER_WEEKS - day + 1);
const racesLeft = (): number => Math.max(0, CAREER_RACES - raceCount);
const pastPeak = (): boolean => day > PEAK_WEEK[arcOf(player)];

/**
 * A week has gone by (raced or trained). Past its peak a horse slowly loses form:
 * a point every DECLINE_EVERY weeks, from its best stats, up to MAX_DECLINE in all.
 */
function weekPassed(): boolean {
  const peak = PEAK_WEEK[arcOf(player)];
  if (day <= peak || declined >= MAX_DECLINE || (day - peak) % DECLINE_EVERY !== 0) return false;
  const top = (Object.keys(player.stats) as StatKey[]).sort((a, b) => player.stats[b] - player.stats[a]).slice(0, 3);
  const k = top[Math.floor(Math.random() * top.length)];
  const k0 = player.stats[k];
  player.stats[k] = Math.max(30, player.stats[k] - 1);
  noteStat(k, player.stats[k] - k0, 'Past its prime');
  declined++;
  if (declined === 1) growthLog.push({ text: PRIME_MSG(), cls: '' });
  return declined === 1;
}
/** The trainer's read on the new week (clues about how long the form will last), logged and returned. */
function weeklyTell(): string | null {
  const t = trainerTell(arcOf(player), day, player.name);
  if (t) growthLog.push({ text: t, cls: 'big' });
  return t;
}
const PRIME_MSG = () => `${player.name} is a little past their prime. Stats will slowly slip, and training gains are smaller now.`;

// ---------- The vet's visit: what rare coat is this horse hiding? ----------
/** The visit comes when 90% of a career is done, by races or by weeks. */
const VET_RACES = Math.ceil(CAREER_RACES * 0.9);
const VET_WEEKS = Math.ceil(CAREER_WEEKS * 0.9);
let vetSeen = false;
let vetting = false;
/** Time for the visit: always for a player's first horse to get this far, later only if there's something to find. */
const vetDue = (): boolean => !vetSeen && !vetting && !retiredCard && hasHorse() && !patternOf(player) && (raceCount >= VET_RACES || day > VET_WEEKS)
  && (!vetDone() || hiddenPatterns(player).length > 0);
async function vetVisit(): Promise<void> {
  vetting = true;
  if (!hiddenPatterns(player).length) giveHiddenPattern(player, PATTERN_IDS[Math.floor(Math.random() * PATTERN_IDS.length)]);
  const found = hiddenPatterns(player);
  // Saved first, so closing the game halfway never loses the coat.
  vetSeen = true;
  markVet();
  for (const p of found) sawCoat(p, player.name);
  save();
  try { await runVetVisit(player, look, found); } catch { /* the coat is saved either way */ }
  vetting = false;
}
function maybeVet(): void {
  if (!vetDue() || careerOver()) return; // a finished career gets its visit just before the ceremony
  const scr = document.body.dataset.screen;
  if (scr !== 'stable' && scr !== 'ranch') return;
  // Let the after-race greeting, the trough and other scenes finish first.
  if (growing || hatching || tourOpen() || pendingScreen || pendingGreet || ranch?.busy || (ranch?.moment && scr === 'ranch') || !$('rn-greet').hidden || !$('rn-sheet').hidden) { clearTimeout(vetTimer); vetTimer = window.setTimeout(maybeVet, 1200); return; }
  void vetVisit().then(renderStable);
}
let vetTimer = 0;

function retire(): void {
  if (vetting) return;
  if (vetDue()) { void vetVisit().then(retire); return; }
  if (!retiredCard) {
    const points = careerPoints(record, career);
    retiredCard = {
      code: makeCode(),
      horse: structuredClone(player),
      look: { ...look },
      record: { ...record },
      races: raceCount,
      points,
      rank: rankFor(points),
      badges: badgesFor(career, trust),
      earnings: career.earnings ?? 0,
      trust,
      retiredOn: new Date().toISOString(),
      jockey: { ...jockey },
    };
    hall.unshift(retiredCard);
    setTimeout(postFamily, 500);
    saveHall();
    save();
    void shareCards();
  }
  const c = retiredCard;
  void refreshCards().then((changed) => { if (changed && retiredCard === c && document.body.dataset.screen === 'retire') { $('ret-card').innerHTML = cardHTML(c); void paintCardArt($('ret-card'), [c]); } });
  $('ret-title').textContent = `${c.horse.name} retires a ${tr(c.rank)}!`;
  const winPct = Math.round((c.record.w / Math.max(1, c.races)) * 100);
  $('ret-sub').textContent = `${c.races} races · ${c.record.w} wins (${winPct}%) · ${c.record.p} seconds · ${c.record.s} thirds · ${c.points} career points.`;
  $('ret-card').innerHTML = cardHTML(c);
  void paintCardArt($('ret-card'), [c]);
  $('ret-name-box').hidden = true;
  show('retire');
}

let pendingFoal: HorseDef | null = null;
/** Random new horse: roll a foal, then let the player name it before the career starts. */
function askFoalName(): void {
  pendingFoal = makeFoal(Date.now() % 100000, hall.map((h) => h.horse.name));
  const input = $('ret-name-input') as HTMLInputElement;
  input.value = pendingFoal.name;
  $('ret-name-box').hidden = false;
  $('ret-name-box').scrollIntoView({ behavior: 'smooth', block: 'center' });
  input.focus();
  input.select();
}

/** The active horse has finished its career, so a new horse can take its stall. */
const activeRetired = (): boolean => !!retiredCard || careerOver();
const STABLE_FULL = 'Your stable is full. Retire a horse, or open a new stall in My Stable.';
/** Can a new horse move in (into the retired horse's stall, or an empty one)? */
const roomForHorse = (): boolean => activeRetired() || emptySlots() > 0;

function newHorse(bred?: HorseDef): string | void {
  const foal = bred ?? makeFoal(Date.now() % 100000, allNames());
  if (placeNewHorse(freshSave(foal), activeRetired(), save) === 'full') return STABLE_FULL;
  if (bred) track('foal_step', { step: 'named', first: !seenGrowingUp(), skipped: false });
}
/** Names already used in the Hall and the stable, so new foals get fresh ones. */
const allNames = (): string[] => [...hall.map((h) => h.horse.name), ...summaries(liveSummary()).map((h) => h.name)];
const liveSummary = () => ({ name: player.name, coat: player.coat, races: raceCount, wins: record.w, retired: activeRetired(), horse: player });

/** The Coat Book, with what's hiding in your own retired horses. */
function openCoatBook(): void {
  showCoatBook(hall.filter((c) => !c.guest).flatMap((c) => hiddenPatterns(c.horse).map((id) => ({ id, horse: c.horse.name }))));
}

function openBreeding(preselect?: string): void {
  // A finished career needs its ceremony first: that makes the card the horse is bred from.
  if (careerOver() && !retiredCard) { retire(); return; }
  // Brand new players, or nobody in the Hall yet: Back goes to the menu.
  const starter = !preselect && (!hasHorse() || !hall.length);
  show('breed');
  runBreeding($('breed-root'), {
    hall,
    preselect,
    seed: Date.now() % 100000,
    wallet,
    coats: { misses: () => coatLog().misses ?? {}, races: () => getProfile().totalRaces, met: (p, who) => { sawCoat(p, who); }, open: openCoatBook },
    onDone: async (foal, used) => {
      if (!roomForHorse()) return STABLE_FULL;
      if (wallet() < used.premierCost) return 'Not enough Horse Dollars for the Premier Partner.';
      // Each parent from the Hall uses up one foal. The server keeps the count (6 per horse, 4 of them
      // for friends' codes) and gives a friend's horse a new code, so every code is good for one foal.
      const cards = [used.parent, used.partnerCard].filter((c): c is RetiredCard => !!c && hall.includes(c));
      const guests = cards.filter((c) => c.guest);
      const own = cards.filter((c) => !c.guest);
      const spentUp = own.find((c) => homeFoalsLeft(c.horse, c.sharedFoals) === 0);
      if (spentUp) return `${spentUp.horse.name} has had all ${FOAL_LIMIT} foals and is retired from breeding.`;
      if (cards.length) {
        await refreshCards(); // makes sure the server knows your own cards are yours
        let r: Awaited<ReturnType<typeof claimFoals>> | null = null;
        try { r = await claimFoals(guests.map(shareCodeOf), own.filter((c) => c.published).map((c) => c.code)); } catch { /* offline */ }
        if (r && !r.ok && r.why !== 'owner') {
          const { code, why } = r;
          const c = cards.find((x) => x.code === code || shareCodeOf(x) === code)!;
          if (c.guest && why === 'used') { c.codeUsed = true; saveHall(); return `${c.horse.name}'s code has already been used. Ask the owner for the new one.`; }
          if (c.guest) { c.sharedLeft = 0; saveHall(); return `${c.horse.name} has no foals left to share.`; }
          void refreshCards();
          return `${c.horse.name} has had all ${FOAL_LIMIT} foals and is retired from breeding.`;
        }
        if (!r?.ok) {
          // No answer: a friend's horse has to wait, but your own protected foals are always yours.
          if (guests.length) return 'Couldn\'t reach the shared stable to use this code. Check your connection and try again.';
          const wait = own.find((c) => c.published && (c.horse.foals ?? 0) >= PROTECTED_FOALS);
          if (wait) return `Connect to the internet to breed ${wait.horse.name} again, so its foals can be counted with your friends'.`;
        }
        for (const c of guests) c.codeUsed = true;
        for (const c of own) c.horse.foals = (c.horse.foals ?? 0) + 1;
      }
      if (used.premierCost && spend(used.premierCost)) coinSound();
      foalBorn(patternOf(foal), foal.name, used.couldWear);
      saveHall();
      return newHorse(foal);
    },
    findFriend: lookUpCard,
    addGuest,
    scan: scanCard,
    onBack: () => (preselect ? retire() : starter || fromMenu ? (fromMenu = false, show('menu')) : renderHall()),
  });
}

function saveHall(): void {
  try { localStorage.setItem(HALL_KEY, JSON.stringify(hall)); scheduleBackup(); } catch { /* keep in memory */ }
}

/** Upload this stable's own cards (retrying any that didn't make it while offline). */
async function shareCards(): Promise<void> {
  let changed = false;
  for (const c of hall) {
    if (c.published || c.guest) continue;
    try { const { published: _p, guest: _g, ...pub } = c; await publishCard(c.code, pub); c.published = true; changed = true; } catch { break; }
  }
  if (changed) saveHall();
}

/** Check in with the server: current codes, and foals friends have had. True if anything changed. */
async function refreshCards(): Promise<boolean> {
  await shareCards();
  let list: Awaited<ReturnType<typeof syncCards>>;
  try { list = await syncCards(hall.filter((c) => c.published && !c.guest).map((c) => ({ code: c.code, home: c.horse.foals ?? 0 }))); } catch { return false; }
  let changed = false;
  for (const st of list) {
    // The horse at its own ceremony is a second copy of its Hall card.
    for (const c of [hall.find((x) => x.code === st.code), retiredCard]) {
      if (!c || c.code !== st.code) continue;
      if (shareCodeOf(c) === st.share && (c.sharedFoals ?? 0) === st.shared && (c.horse.foals ?? 0) === st.home) continue;
      c.shareCode = st.share; c.sharedFoals = st.shared; c.horse.foals = st.home;
      changed = true;
    }
  }
  if (changed) { saveHall(); save(); }
  return changed;
}

/** Find a friend's horse by code or QR link. */
async function lookUpCard(input: string): Promise<{ card?: RetiredCard; msg: string }> {
  const code = cleanCardCode(input);
  if (!code) return { msg: 'That doesn\'t look like a card code. It reads like HCD-7KQ2-M9XA.' };
  const mine = hall.find((c) => !c.guest && shareCodeOf(c) === code);
  if (mine) return { msg: `${mine.horse.name} is your own horse. Friends use this code to breed with it.` };
  try {
    const c = await fetchCard<RetiredCard>(code);
    if (!c?.horse) return { msg: `${code} doesn't work. It may have been used already: ask the owner for the new code.` };
    if (hall.some((x) => !x.guest && x.code === c.code)) return { msg: `${c.horse.name} is your own horse.` };
    // `code` stays the horse's permanent id, so a new code updates the same guest instead of adding a twin.
    const card: RetiredCard = { ...c, code: c.code ?? code, shareCode: code, guest: true, published: true, codeUsed: false };
    return { card, msg: `Found ${c.horse.name}${c.jockey?.name && c.jockey.name !== 'You' ? `, raised by ${c.jockey.name}` : ''}.${c.sharedLeft === 0 ? ' It has no foals left to share.' : ''}` };
  } catch {
    return { msg: 'Couldn\'t reach the card library. Check the internet connection and try again.' };
  }
}
/** Keep a friend's horse in the Hall (or refresh the one already there). */
function addGuest(c: RetiredCard): RetiredCard {
  const have = hall.find((x) => x.guest && x.code === c.code);
  if (have) Object.assign(have, { shareCode: c.shareCode, sharedLeft: c.sharedLeft, codeUsed: false });
  else hall.push(c);
  saveHall();
  return have ?? c;
}
const scanCard = (): Promise<string | null> => scanQR((t) => !!cleanCardCode(t));

let foundCard: RetiredCard | null = null;
async function findCard(input: string): Promise<void> {
  const msg = $('card-msg');
  $('card-add').hidden = true;
  $('card-preview').innerHTML = '';
  foundCard = null;
  const code = cleanCardCode(input);
  if (code) ($('card-code') as HTMLInputElement).value = code;
  msg.textContent = 'Looking up the card…';
  const r = await lookUpCard(input);
  msg.textContent = r.msg;
  if (!r.card) return;
  foundCard = r.card;
  const have = hall.some((c) => c.guest && c.code === foundCard!.code);
  $('card-preview').innerHTML = cardHTML(foundCard);
  void paintCardArt($('card-preview'), [foundCard]);
  $('card-add').textContent = have ? 'Update with this code' : 'Add to Hall of Fame';
  $('card-add').hidden = false;
}

/** Under each of your cards: foals left, and a way to change its code. */
function foalLine(c: RetiredCard): string {
  if (c.guest) return `<p class="muted hall-foals">${c.codeUsed ? 'You\'ve used this code. Ask the owner for the new one to breed again.' : 'This code is good for one foal.'}</p>`;
  const left = homeFoalsLeft(c.horse, c.sharedFoals);
  const friends = sharedFoalsLeft(c.horse, c.sharedFoals);
  return `<p class="muted hall-foals"><b>${left} of ${FOAL_LIMIT} foals left.</b> Friends can have ${friends ? `up to ${friends}` : 'no more'}${friends ? ', one per code. The code changes after each use.' : STOP}</p>${
    friends && c.published ? `<button class="ghost small hall-tree" data-newcode="${c.code}">Get a new code</button>` : ''}`;
}

function renderHall(): void {
  void refreshCards().then((changed) => { if (changed && document.body.dataset.screen === 'hall') renderHall(); });
  $('hall-breed').hidden = !hall.length;
  $('hall-coats').onclick = openCoatBook;
  $('hall-back').textContent = hallFromRanch ? '← Out to the ranch' : '← Back to stable';
  $('hall-grid').innerHTML = hall.length
    ? hall.map((c) => `<div class="hall-item">${cardHTML(c)}${foalLine(c)}<button class="ghost small hall-tree" data-tree="${esc(c.code)}">Family tree</button></div>`).join('')
    : `<p class="muted">No retired horses yet. Finish a ${CAREER_RACES}-race career, or add a card from family and friends.</p>`;
  void paintCardArt($('hall-grid'), hall);
  $('hall-grid').querySelectorAll<HTMLButtonElement>('[data-tree]').forEach((b) => b.addEventListener('click', () => {
    const c = hall.find((x) => x.code === b.dataset.tree);
    if (c) showPedigree(c.horse, c.rank);
  }));
  $('hall-grid').querySelectorAll<HTMLButtonElement>('[data-newcode]').forEach((b) => b.addEventListener('click', async () => {
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again: the old code and QR stop working'; return; }
    const c = hall.find((x) => x.code === b.dataset.newcode);
    b.disabled = true;
    const code = c ? await newCardCode(c.code).catch(() => null) : null;
    if (!c || !code) { b.disabled = false; delete b.dataset.sure; b.textContent = 'Couldn\'t change it. Check your connection and try again'; return; }
    c.shareCode = code;
    if (retiredCard?.code === c.code) retiredCard.shareCode = code;
    saveHall(); save();
    renderHall();
  }));
  show('hall');
}

// ---------- Trophy Room: big-race trophies, rosettes, keepsakes, the Legends wall ----------
// Felt cut-out keepsake icons (drawn, so they're crisp and big on every phone).
const KS = (body: string) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;
const KEEPSAKE_ICON: Record<string, string> = {
  'Lucky old horseshoe': KS('<path d="M12 8 C2 26 10 42 24 42 S46 26 36 8 L29 10 C36 24 32 34 24 34 S12 24 19 10Z" fill="#B8AE9C" stroke="#2B2118" stroke-width="2.5" stroke-linejoin="round"/><g fill="#2B2118"><circle cx="13" cy="22" r="1.8"/><circle cx="16" cy="31" r="1.8"/><circle cx="35" cy="22" r="1.8"/><circle cx="32" cy="31" r="1.8"/></g><path d="M14 13 l3 -2" stroke="#fff" stroke-width="2" stroke-linecap="round"/>'),
  'Tin toy horse': KS('<rect x="9" y="18" width="24" height="12" rx="5" fill="#C8452D" stroke="#2B2118" stroke-width="2.5"/><path d="M29 20 L36 8 L42 10 L40 16 L34 24Z" fill="#C8452D" stroke="#2B2118" stroke-width="2.5" stroke-linejoin="round"/><circle cx="38" cy="12" r="1.5" fill="#2B2118"/><g stroke="#2B2118" stroke-width="2.5"><path d="M12 30v8M18 30v8M26 30v8M30 30v8"/></g><path d="M6 40h36" stroke="#8A5A34" stroke-width="4" stroke-linecap="round"/><circle cx="12" cy="42" r="3" fill="#E6B83A" stroke="#2B2118" stroke-width="1.5"/><circle cx="34" cy="42" r="3" fill="#E6B83A" stroke="#2B2118" stroke-width="1.5"/><path d="M9 22 q-5 2 -4 8" stroke="#2B2118" stroke-width="3" fill="none"/>'),
  'Blue glass marble': KS('<circle cx="24" cy="25" r="16" fill="#4F86C6" stroke="#2B2118" stroke-width="2.5"/><path d="M12 28 q8 -14 24 -8 q-6 10 -24 8Z" fill="#9CC3D5"/><path d="M15 30 q10 6 20 -2" stroke="#2F5DA8" stroke-width="3" fill="none"/><ellipse cx="18" cy="17" rx="4" ry="2.6" fill="#fff" transform="rotate(-30 18 17)"/>'),
  'Old pocket watch': KS('<path d="M24 4 v6" stroke="#B88A2E" stroke-width="3"/><circle cx="24" cy="5" r="3" fill="none" stroke="#B88A2E" stroke-width="2.5"/><circle cx="24" cy="27" r="16" fill="#E6B83A" stroke="#2B2118" stroke-width="2.5"/><circle cx="24" cy="27" r="12" fill="#FFFBF2" stroke="#2B2118" stroke-width="1.5"/><path d="M24 27 v-8 M24 27 l6 3" stroke="#2B2118" stroke-width="2.5" stroke-linecap="round"/><g fill="#2B2118"><circle cx="24" cy="17" r="1"/><circle cx="34" cy="27" r="1"/><circle cx="24" cy="37" r="1"/><circle cx="14" cy="27" r="1"/></g>'),
  'Brass bell': KS('<path d="M24 6 c-9 0 -12 8 -12 17 v6 l-5 7 h34 l-5 -7 v-6 c0 -9 -3 -17 -12 -17Z" fill="#E6B83A" stroke="#2B2118" stroke-width="2.5" stroke-linejoin="round"/><circle cx="24" cy="40" r="4" fill="#B88A2E" stroke="#2B2118" stroke-width="2"/><path d="M16 14 q2 -4 6 -5" stroke="#FFF3C4" stroke-width="2.5" fill="none" stroke-linecap="round"/><circle cx="24" cy="5" r="2.5" fill="#B88A2E" stroke="#2B2118" stroke-width="1.5"/>'),
  Arrowhead: KS('<path d="M24 4 L38 30 L28 28 L24 44 L20 28 L10 30Z" fill="#8C8574" stroke="#2B2118" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 10 L32 27 M24 10 L16 27" stroke="#B8AE9C" stroke-width="2"/><path d="M20 30h8" stroke="#8A5A34" stroke-width="4"/>'),
  'Painted wooden star': KS('<path d="M24 4 L29.5 17.5 L44 18 L32.5 27 L36.5 41 L24 33 L11.5 41 L15.5 27 L4 18 L18.5 17.5Z" fill="#FFD23F" stroke="#2B2118" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 12 L27 20 L35 20.5" stroke="#FFF3C4" stroke-width="2" fill="none"/><circle cx="24" cy="24" r="3" fill="#C8452D"/>'),
  'Rusty sheriff badge': KS('<path d="M24 4 L29 14 L40 12 L35 22 L42 30 L31 31 L28 42 L24 34 L20 42 L17 31 L6 30 L13 22 L8 12 L19 14Z" fill="#C9924A" stroke="#2B2118" stroke-width="2.5" stroke-linejoin="round"/><circle cx="24" cy="24" r="7" fill="#E6B83A" stroke="#2B2118" stroke-width="2"/><path d="M21 24 h6 M24 21 v6" stroke="#2B2118" stroke-width="2"/><g fill="#8A5A34" opacity=".5"><circle cx="13" cy="18" r="2"/><circle cx="33" cy="33" r="2.5"/></g>'),
  Seashell: KS('<path d="M24 42 L6 20 C10 8 38 8 42 20Z" fill="#F7C8B6" stroke="#2B2118" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 42 L13 14 M24 42 L21 11 M24 42 L28 11 M24 42 L35 14" stroke="#D98A7A" stroke-width="2"/><path d="M18 42 h12 l-2 4 h-8z" fill="#F7C8B6" stroke="#2B2118" stroke-width="2"/>'),
  'Antique coin': KS('<circle cx="24" cy="24" r="17" fill="#C9924A" stroke="#2B2118" stroke-width="2.5"/><circle cx="24" cy="24" r="12.5" fill="none" stroke="#7A5A14" stroke-width="1.5" stroke-dasharray="2 2"/><text x="24" y="30" text-anchor="middle" font-family="Georgia, serif" font-size="16" font-weight="900" fill="#7A5A14">H</text><path d="M14 16 q3 -4 7 -5" stroke="#F0CB8A" stroke-width="2.5" fill="none" stroke-linecap="round"/>'),
};
const TROPHY_EVENTS = ['Night Race', 'Rose Cup', 'Harvest Classic'];
const EVENT_COLOR: Record<string, string> = { 'Night Race': '#2B3D66', 'Rose Cup': '#E48AA6', 'Harvest Classic': '#D96C2C' };
function cupSVG(won: boolean, big = false): string {
  const s = big ? 64 : 52;
  return won
    ? `<svg viewBox="0 0 40 48" width="${s}" height="${s * 1.2}" aria-hidden="true"><path d="M10 6h20l-2 14q-3 8-8 8t-8-8z" fill="#E6B83A" stroke="#7A5A14" stroke-width="2"/><path d="M10 9q-7 0-6 6t7 5M30 9q7 0 6 6t-7 5" fill="none" stroke="#7A5A14" stroke-width="2"/><path d="M14 10l2 8" stroke="#FFF3C4" stroke-width="2" stroke-linecap="round"/><rect x="17.5" y="28" width="5" height="7" fill="#E6B83A" stroke="#7A5A14" stroke-width="1.5"/><rect x="11" y="35" width="18" height="7" rx="1.5" fill="#6E3F1C" stroke="#2B2118" stroke-width="1.5"/></svg>`
    : `<svg viewBox="0 0 40 48" width="${s}" height="${s * 1.2}" aria-hidden="true"><path d="M10 6h20l-2 14q-3 8-8 8t-8-8z" fill="none" stroke="#6E4A2C" stroke-width="2" stroke-dasharray="4 3"/><rect x="11" y="35" width="18" height="7" rx="1.5" fill="none" stroke="#6E4A2C" stroke-width="1.5" stroke-dasharray="3 2"/><text x="20" y="21" text-anchor="middle" font-size="12" font-weight="900" fill="#6E4A2C">?</text></svg>`;
}
/** Felt stopwatch for the personal-best shelf (an outline until there's a time). */
function watchSVG(set: boolean): string {
  const line = set ? '#2B2118' : '#6E4A2C';
  const dash = set ? '' : ' stroke-dasharray="4 3"';
  return `<svg viewBox="0 0 48 52" width="46" height="50" aria-hidden="true"><g fill="${set ? '#E6B83A' : 'none'}" stroke="${line}" stroke-width="2.5"${dash}><rect x="19" y="3" width="10" height="6" rx="2"/><circle cx="24" cy="30" r="18"/></g>${set
    ? '<circle cx="24" cy="30" r="13" fill="#FFFBF2" stroke="#2B2118" stroke-width="1.5"/><path d="M24 30V21M24 30l6 4" stroke="#C8452D" stroke-width="2.5" stroke-linecap="round"/><circle cx="24" cy="30" r="2" fill="#2B2118"/>'
    : '<text x="24" y="35" text-anchor="middle" font-size="14" font-weight="900" fill="#6E4A2C">?</text>'}</svg>`;
}
/** Every horse raised in this stable: the retired ones, plus the one racing now. */
function trophyTotals(): { cups: Record<string, number>; wins: number; events: string[] } {
  const own = hall.filter((c) => !c.guest);
  const cups: Record<string, number> = {};
  let wins = 0; const events: string[] = [];
  for (const c of own) {
    wins += c.record.w;
    for (const b of BIG_RACES) if (c.badges.includes(`🏆 ${b.name} winner`)) cups[b.name] = (cups[b.name] ?? 0) + 1;
    for (const e of TROPHY_EVENTS) if (c.badges.includes(`${e} winner`)) events.push(e);
  }
  const liveInHall = retiredCard && own.some((c) => c.code === retiredCard!.code);
  if (!liveInHall && raceCount > 0) {
    wins += record.w;
    for (const n of career.bigWins ?? []) cups[n] = (cups[n] ?? 0) + 1;
    events.push(...career.eventWins);
  }
  return { cups, wins, events };
}
/** Keep the ranch pavilion's cups in step with the stable's big-race wins. */
function ranchCups(): void {
  const { cups } = trophyTotals();
  ranch?.setTrophies(BIG_RACES.map((b) => ({ name: b.name, won: cups[b.name] ?? 0 })));
}
let trophyFrom: Screen = 'ranch';
function openTrophyRoom(from: Screen = onRanch() ? 'ranch' : 'stable'): void {
  trophyFrom = from;
  const { cups, wins, events } = trophyTotals();
  const own = hall.filter((c) => !c.guest);
  const guests = hall.filter((c) => c.guest);
  $('tr-sub').textContent = `${own.length + (retiredCard ? 0 : 1)} horse${own.length ? 's' : ''} raised · ${wins} win${wins === 1 ? '' : 's'}`;
  // Big-race trophies: gold if any of your horses has won it (×2 for repeats), an outline if not yet.
  const got = BIG_RACES.filter((b) => cups[b.name]).length;
  $('tr-cups-h').textContent = `Big race trophies · ${got} of ${BIG_RACES.length}`;
  $('tr-cups').innerHTML = BIG_RACES.map((b) => `<div class="tr-item${cups[b.name] ? ' won' : ''}">${cupSVG(!!cups[b.name])}${(cups[b.name] ?? 0) > 1 ? `<i class="tr-x">×${cups[b.name]}</i>` : ''}<b>${tr(b.name)}</b><span>${cups[b.name] ? 'Won!' : `Week ${b.week}`}</span></div>`).join('');
  // Personal bests: your fastest time at each distance, whichever horse ran it.
  const bests = getProfile().bests ?? {};
  $('tr-best').innerHTML = (Object.keys(DISTANCES) as DistanceKey[]).map((k) => {
    const b = bests[k];
    return `<div class="tr-item${b ? ' won' : ''}">${watchSVG(!!b)}<b>${DIST_INFO[k].label}</b><em class="tr-time">${b ? raceTime(b.time) : '–:––'}</em><span>${b ? escapeHtml(b.horse) : `${num(DISTANCES[k])} m`}</span></div>`;
  }).join('');
  // Rosette rail: one per win; event wins in their colours with a star.
  const shown = Math.min(wins, 30);
  const ros: string[] = events.slice(0, shown).map((e) => rosetteSVG(EVENT_COLOR[e] ?? '#7A3E8E', true));
  while (ros.length < shown) ros.push(rosetteSVG('#2F5D9E'));
  $('tr-ros-h').textContent = `Rosette rail · ${wins} win${wins === 1 ? '' : 's'}`;
  $('tr-ros').innerHTML = wins ? ros.join('') + (wins > shown ? `<span class="tr-more">+${wins - shown} more</span>` : '') : '<p class="muted">Every win hangs a rosette here. ★ marks a special event.</p>';
  // Keepsakes from the weekly dig spot.
  const have = keepsakes();
  $('tr-keep-h').textContent = `Keepsakes · ${have.length} of ${KEEPSAKES.length}`;
  $('tr-keep').innerHTML = KEEPSAKES.map((k) => have.includes(k)
    ? `<div class="tr-item won" title="${tr(k)}"><span class="tr-ico">${KEEPSAKE_ICON[k] ?? KS('<circle cx="24" cy="24" r="16" fill="#E2577A" stroke="#2B2118" stroke-width="2.5"/>')}</span><b>${tr(k)}</b></div>`
    : `<div class="tr-item"><span class="tr-ico empty">?</span><b>Still buried</b></div>`).join('');
  // Legends wall: a felt portrait of each retired horse (tap for its story).
  const wall = [...own, ...guests];
  $('tr-wall').innerHTML = wall.length
    ? wall.map((c, i) => `${i === own.length && guests.length ? '<p class="tr-guests">Guests from other stables</p>' : ''}<button class="tr-frame${c.rank === 'Legend' || c.rank === 'Champion' ? ' gold' : ''}${c.guest ? ' guest' : ''}" data-legend="${esc(c.code)}"><div class="hcard-art"></div><b>${esc(c.horse.name)}</b><span>${c.record.w} win${c.record.w === 1 ? '' : 's'} · ${esc(tr(c.rank))}</span></button>`).join('')
    : `<p class="muted">Retired horses hang here. Finish a ${CAREER_RACES}-race career to add your first legend.</p>`;
  void paintCardArt($('tr-wall'), wall);
  $('tr-legend').hidden = true;
  void renderFamilyCup(true);
  show('trophy');
}

// ---------- Family Cup: everyone's wins on one plaque (each phone posts its own) ----------
function myFamilyStats(): FamilyStats {
  const f = familyLink();
  const { cups, wins } = trophyTotals();
  const own = hall.filter((c) => !c.guest);
  const liveInHall = retiredCard && own.some((c) => c.code === retiredCard!.code);
  const cands = own.map((c) => ({ name: c.horse.name, wins: c.record.w, note: c.badges.find((b) => b.startsWith('🏆')) ?? c.rank }));
  if (!liveInHall && raceCount > 0) cands.push({ name: player.name, wins: record.w, note: (career.bigWins ?? []).length ? `🏆 ${career.bigWins![0]} winner` : `${currentClass(career).name} class` });
  cands.sort((a, b) => b.wins - a.wins);
  return { name: f?.name || (jockey.name !== 'You' ? jockey.name : 'Me'), wins, bigWins: Object.values(cups).reduce((a, n) => a + n, 0), horses: own.length + (liveInHall || raceCount === 0 ? 0 : 1), best: cands[0] ?? null, color: jockey.primary };
}
/** Post this phone's totals (quietly; the Cup catches up next time if offline). */
function postFamily(): void { if (familyLink()) void pushFamily(myFamilyStats()).catch(() => null); }
async function renderFamilyCup(post = false): Promise<void> {
  const box = $('tr-cup');
  const f = familyLink();
  if (!f) {
    const nm = jockey.name !== 'You' ? jockey.name : '';
    box.innerHTML = `<p class="tr-cup-note">Race your family! Start a Family Cup and share the code, or join with a code someone gave you. Everyone's wins count on one plaque.</p>
      <label class="tr-cup-l">Your name on the Cup<input id="fc-name" maxlength="16" value="${nm.replace(/"/g, '')}" placeholder="e.g. Dad" autocomplete="off"></label>
      <button class="big go" id="fc-start">Start a Family Cup</button>
      <div class="rename-row"><input id="fc-code" placeholder="FAM-XXXXXX" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Family code"><button class="big" id="fc-join">Join</button></div>
      <p class="muted tr-cup-msg" id="fc-msg" aria-live="polite"></p>`;
    return;
  }
  box.innerHTML = '<p class="tr-cup-note">Polishing the plaque…</p>';
  try {
    if (post) await pushFamily(myFamilyStats());
    const rows = (await fetchFamily()).sort((a, b) => b.wins - a.wins || b.bigWins - a.bigWins);
    const medal = ['🥇', '🥈', '🥉'];
    box.innerHTML = `<div class="tr-plaque"><div class="tr-plaque-h">FAMILY CUP</div>
      ${rows.length ? rows.map((m, i) => `<div class="tr-row${m.me ? ' me' : ''}"><span class="tr-medal">${medal[i] ?? `${i + 1}.`}</span><span class="tr-silk" style="background:${/^#[0-9a-f]{3,8}$/i.test(m.color) ? m.color : '#C8452D'}"></span><span class="tr-who"><b>${escapeHtml(m.name)}${m.me ? ' <i>(you)</i>' : ''}</b><small>${m.best ? `Best: ${escapeHtml(m.best.name)} · ${escapeHtml(tr(m.best.note))}` : 'No races yet'}</small></span><span class="tr-wins"><b>${m.wins}</b><small>win${m.wins === 1 ? '' : 's'}${m.bigWins ? ` · ${m.bigWins}🏆` : ''}</small></span></div>`).join('') : '<p class="tr-cup-note">No one has posted yet.</p>'}
      <p class="tr-plaque-foot">Counts wins from every horse, every career</p></div>
      <div class="tr-cup-code">Family code <b>${f.code}</b> · you're <b>${escapeHtml(f.name)}</b></div>
      <div class="tr-cup-btns"><button class="ghost small" id="fc-share">Share code</button><button class="ghost small" id="fc-refresh">Refresh</button><button class="ghost small" id="fc-leave">Leave</button></div>
      <p class="muted tr-cup-msg" id="fc-msg" aria-live="polite"></p>`;
  } catch {
    box.innerHTML = `<p class="tr-cup-note">Couldn't reach the Family Cup right now (offline?). Your wins will post next time.</p><div class="tr-cup-code">Family code <b>${f.code}</b></div><div class="tr-cup-btns"><button class="ghost small" id="fc-refresh">Try again</button><button class="ghost small" id="fc-leave">Leave</button></div><p class="muted tr-cup-msg" id="fc-msg"></p>`;
  }
}
const escapeHtml = (t: string): string => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
$('tr-cup').addEventListener('click', async (e) => {
  const id = (e.target as HTMLElement).closest('button')?.id;
  const msg = (t: string) => { const m = document.getElementById('fc-msg'); if (m) m.textContent = t; };
  const nameIn = () => ((document.getElementById('fc-name') as HTMLInputElement | null)?.value ?? '').trim().slice(0, 16);
  if (id === 'fc-start') {
    const name = nameIn();
    if (!name) { msg('Type your name for the Cup first.'); return; }
    if (rudeName(name)) { msg(RUDE_NOTE); return; }
    setFamilyLink({ code: newFamilyCode(), name });
    scheduleBackup();
    await renderFamilyCup(true);
    msg('Cup started! Share the code so the family can join.');
  } else if (id === 'fc-join') {
    const name = nameIn();
    const code = cleanFamilyCode((document.getElementById('fc-code') as HTMLInputElement).value);
    if (!name) { msg('Type your name for the Cup first.'); return; }
    if (rudeName(name)) { msg(RUDE_NOTE); return; }
    if (!code) { msg('That doesn\'t look like a family code (FAM- and 6 letters or numbers).'); return; }
    setFamilyLink({ code, name });
    scheduleBackup();
    await renderFamilyCup(true);
  } else if (id === 'fc-refresh') {
    await renderFamilyCup(true);
  } else if (id === 'fc-share') {
    const f = familyLink();
    if (!f) return;
    const text = `Join our Horse Champions Derby Family Cup! Open the Trophy Room and enter the code ${f.code}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(f.code); msg('Code copied.'); }
    } catch { /* cancelled */ }
  } else if (id === 'fc-leave') {
    const b = document.getElementById('fc-leave')!;
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Tap again to leave'; return; }
    await leaveFamily();
    scheduleBackup();
    await renderFamilyCup();
  }
});
function showLegend(code: string): void {
  const c = hall.find((x) => x.code === code);
  if (!c) return;
  const box = $('tr-legend');
  const date = new Date(c.retiredOn).toLocaleDateString(LANG, { year: 'numeric', month: 'short' });
  const best = (Object.keys(STAT_ABBR) as StatKey[]).map((k) => [k, c.horse.stats[k]] as const).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${STAT_ABBR[k]} ${Math.round(v)}`).join(' · ');
  box.innerHTML = `<div class="tr-lh"><b>${esc(c.horse.name)}</b><span class="tr-rank">${esc(tr(c.rank))}</span><button class="ghost small" data-close="1" aria-label="Close">✕</button></div>
    <p>${c.races} races · ${c.record.w}-${c.record.p}-${c.record.s}${c.earnings ? ` · won ${hd(c.earnings)}` : ''}</p>
    <p>Best: ${best}</p>
    ${c.badges.length ? `<p class="tr-badges">${c.badges.map((b) => `<span>${esc(tr(b))}</span>`).join('')}</p>` : ''}
    <p class="muted">${c.guest ? 'A guest card from another stable' : `Retired ${date}`}</p>
    <button class="big go" data-breedfrom="${esc(c.code)}">Use for breeding</button>`;
  box.hidden = false;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
$('tr-wall').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-legend]');
  if (b) showLegend(b.dataset.legend!);
});
$('tr-legend').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-close]')) { $('tr-legend').hidden = true; return; }
  const b = t.closest<HTMLButtonElement>('[data-breedfrom]');
  if (b) openBreeding(b.dataset.breedfrom);
});
$('tr-back').addEventListener('click', () => show(trophyFrom));
$('tr-cards').addEventListener('click', renderHall);
$('go-trophy').addEventListener('click', () => openTrophyRoom('stable'));

// ---------- Jockey (you: shared by every horse you raise) ----------
const JOCKEY_KEY = 'hcd-jockey-v1';
let jockey: Jockey = { ...DEFAULT_JOCKEY };
try { jockey = { ...DEFAULT_JOCKEY, ...JSON.parse(localStorage.getItem(JOCKEY_KEY) ?? '{}') }; } catch { /* defaults */ }
function applyJockey(): void {
  // Your silks colour is your horse's racing colour.
  player.color = jockey.primary;
  scene.setYouLabel(tr(jockey.name).toUpperCase());
}
function openJockeyRoom(): void {
  show('jockey');
  runJockeyRoom($('jockey-root'), player, jockey, (j) => {
    jockey = j;
    try { localStorage.setItem(JOCKEY_KEY, JSON.stringify(jockey)); scheduleBackup(); } catch { /* memory only */ }
    applyJockey();
  }, () => show('stable'));
}

// ---------- Barn friends (shared by every horse in your stable) ----------
const BARN_KEY = 'hcd-barn-v1';
let friends: FriendId[] = [];
let hen: HenState = NEW_HEN();
try {
  const b = JSON.parse(localStorage.getItem(BARN_KEY) ?? '{}');
  friends = b.friends ?? [];
  if (b.hen) hen = { ...NEW_HEN(), ...b.hen };
} catch { friends = []; }
if (hen.chick) { setChickName(hen.chick); if (!friends.includes('chick')) friends.push('chick'); }
const saveBarn = (): void => { try { localStorage.setItem(BARN_KEY, JSON.stringify({ friends, hen })); scheduleBackup(); } catch { /* memory only */ } };
let newFriends: FriendId[] = [];
let lastPlace = 0;
// Willa's word: only changes when you ask her, and the new word is ready after the next race.
let webWord = '';
let webPending = false;
let webFresh = false;

function unlockFriend(id: FriendId): void {
  if (friends.includes(id)) return;
  friends.push(id);
  newFriends.push(id);
  achievementChime();
  const f = FRIENDS.find((x) => x.id === id)!;
  growthLog.push({ text: `New barn friend: ${f.name} the ${f.kind} moved in!`, cls: 'big' });
  saveBarn();
}

function checkFriends(): void {
  if (record.w >= 1) unlockFriend('cat');
  if (trust >= 25) unlockFriend('spider');
  if (record.w >= 3) unlockFriend('hen');
  if (career.eventWins.includes('Night Race')) unlockFriend('owl');
  if (favKnown) unlockFriend('goat');
}

/** A barn week passes: Clementine's egg (laid after 5 weeks, hatches 3–4 weeks later) moves along. */
function barnWeek(): string | null {
  if (!friends.includes('hen') || hen.chick) return null;
  const r = henWeek(hen);
  hen = r.state;
  saveBarn();
  const name = FRIENDS.find((f) => f.id === 'hen')!.name;
  if (r.event === 'laid') return `${name} laid an egg! She'll keep it warm for a few weeks.`;
  if (r.event === 'ready') return `${name}'s egg is wobbling! Something is about to hatch.`;
  return null;
}

let hatching = false;
/** The hatching cinematic plays the next time you are at the barn or on the ranch. */
function maybeHatch(): void {
  const scr = document.body.dataset.screen;
  if (hatching || growing || (scr !== 'stable' && scr !== 'ranch') || !friends.includes('hen') || !eggReady(hen)) return;
  hatching = true;
  void runHatching(FRIENDS.find((f) => f.id === 'hen')!.name).then((name) => {
    hen = hatchEgg(hen, name);
    setChickName(name);
    if (!friends.includes('chick')) { friends.push('chick'); newFriends.push('chick'); }
    saveBarn();
    hatching = false;
    renderStable();
    ranch?.setEgg(false);
    ranch?.setFriends(friends);
  });
}

const STAT_WORD: Record<string, string> = { speed: 'SPEEDY', stamina: 'TIRELESS', accel: 'ZIPPY', guts: 'GRITTY', gate: 'SHARP', agility: 'NIMBLE' };
const TEMP_WORD: Record<string, string> = { hotshot: 'BOLD', proud: 'PROUD', skittish: 'SPIRITED', gentle: 'GENTLE' };
/** Lasting things worth weaving about your horse (passing states like hunger don't last long enough). */
function webNotes(): string[] {
  const n: string[] = [];
  if (lastPlace === 1) n.push(record.w >= 5 ? 'CHAMPION' : 'WINNER');
  else if (lastPlace && lastPlace <= 3) n.push('GREAT RUN');
  else if (lastPlace >= 7) n.push('CHIN UP');
  if (favKnown) n.push(`${FOODS[favoriteFeed()].name.toUpperCase()} FAN`);
  if (trust >= 75) n.push('LOYAL'); else if (trust >= 50) n.push('TRUSTY');
  if (look.mane !== 'loose' || look.crown || look.bow !== 'none') n.push('DAPPER');
  const top = (Object.keys(player.stats) as (keyof HorseDef['stats'])[]).sort((a, b) => player.stats[b] - player.stats[a])[0];
  n.push(STAT_WORD[top]);
  n.push(TEMP_WORD[temperamentOf(player)]);
  return n;
}
/** Pick a new word, different from the current one, favouring the freshest news. */
function weaveNewWord(): string {
  const notes = webNotes().filter((w) => w !== webWord);
  return notes.length ? notes[Math.floor(Math.random() * Math.min(3, notes.length))] : webWord;
}

function renderBarn(): void {
  const barnNews: string[] = [];
  // Rosettes: one per win; event wins get a star.
  const ev = career.eventWins.length;
  const EVC: Record<string, string> = { 'Night Race': '#2B3D66', 'Rose Cup': '#E48AA6', 'Harvest Classic': '#D96C2C' };
  const ros: string[] = [];
  career.eventWins.slice(0, 12).forEach((e) => ros.push(rosetteSVG(EVC[e] ?? '#7A3E8E', true)));
  for (let i = ev; i < Math.min(12, record.w); i++) ros.push(rosetteSVG('#2F5D9E'));
  if (career.horseshoe) ros.unshift('<span class="shoe" title="Lucky Horseshoe">🍀<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 4 C2 12 5 20 12 20 C19 20 22 12 19 4 L15 4 C17 11 15 16 12 16 C9 16 7 11 9 4 Z" fill="#E2A93B" stroke="#2B2118" stroke-width="1.5"/></svg></span>');
  $('st-rosettes').innerHTML = ros.join('');
  $('st-rosettes').hidden = ros.length === 0;
  $('st-rosettes').title = `${record.w} win${record.w === 1 ? '' : 's'}`;
  // Critters.
  const brooding = friends.includes('hen') && hasEgg(hen);
  $('st-friends').innerHTML = friends.filter((f) => f !== 'spider').map((f) => `<button class="critter c-${f}${f === 'hen' && brooding ? ' brood' : ''}${newFriends.includes(f) ? ' new' : ''}" data-friend="${f}" aria-label="${FRIENDS.find((x) => x.id === f)!.name}">${critterHTML(f, f === 'hen' && brooding ? 'hen_nest' : undefined)}</button>`).join('')
    + (brooding ? `<button class="critter c-egg" data-egg="1" aria-label="Clementine's egg">${artImg('egg')}</button>` : '');
  const web = $('st-web');
  web.hidden = !friends.includes('spider');
  if (!web.hidden) {
    if (!webWord) webWord = weaveNewWord();
    web.innerHTML = webSVG(webWord, webPending ? 'working' : webFresh ? 'fresh' : 'idle');
    web.classList.toggle('working', webPending);
    if (webFresh) { webFresh = false; barnNews.push(`Willa finished her new word: ${webWord}.`); }
  }
  // Album.
  $('friends-count').textContent = `${friends.length} of ${FRIENDS.length}`;
  $('album-list').innerHTML = FRIENDS.map((f) => friends.includes(f.id)
    ? `<li class="got"><span class="al-ico">${critterHTML(f.id)}</span><span><b>${f.name}</b> the ${f.kind}</span></li>`
    : `<li><span class="al-ico">?</span><span><b>???</b> ${f.unlock}</span></li>`).join('');
  if (newFriends.length) {
    const f = FRIENDS.find((x) => x.id === newFriends[newFriends.length - 1])!;
    barnNews.unshift(`New barn friend: ${f.name} the ${f.kind} moved in! Tap to say hi.`);
    const ids = newFriends.slice();
    newFriends = [];
    setTimeout(() => ids.forEach((id) => document.querySelector(`[data-friend="${id}"]`)?.classList.remove('new')), 2500);
  }
  if (barnNews.length) stableMsg(barnNews.join(' '));
  if (eggReady(hen)) setTimeout(maybeHatch, 900); // the egg is ready: let the week's message land first
}

// ---------- Special events ----------
interface RaceEvent { id: 'night' | 'rose' | 'harvest'; name: string; blurb: string }
const EVENTS: RaceEvent[] = [
  { id: 'night', name: 'Night Race', blurb: 'Under the lights. Win it for a prize meal.' },
  { id: 'rose', name: 'Rose Cup', blurb: 'A garden-party classic. Win it for a prize meal.' },
  { id: 'harvest', name: 'Harvest Classic', blurb: 'The autumn showpiece. Win it for a prize meal.' },
];
// Every third day the race office runs a special event.
const eventToday = (): RaceEvent | null => (day % 3 === 0 && !bigRaceOn(day) ? EVENTS[(day / 3 - 1) % EVENTS.length] : null);
/** Race office choices for this week's race. */
let bigEntered = false;
let upEntered = false;
const bigToday = (): BigRace | null => (activeRetired() ? null : bigRaceOn(day));
const terms = (): RaceTerms => termsFor(career, { up: upEntered && !bigEntered, big: bigEntered ? bigToday() : null });
/** The field for this week's race: class (or big-race) rivals, plus any named rivals. */
function buildField(): Entrant[] {
  const t = terms();
  const help = maskHelpFor(look.mask, temperamentOf(player));
  // A rare mask that suits the horse, and a coat kept gleaming with weekly baths, give quiet race-day help.
  const startConf = Math.min(confCap, confidence + (help === 'steady' ? 6 : 0) + (gleaming() ? 4 : 0));
  const f = makeField(fieldSeed, player, { ...plan }, rideAuto, startConf, 8, confCap, pendingBuff, t.rivals);
  const me = f.find((e) => e.isPlayer);
  if (me && help) me.maskHelp = help;
  const all = addRivals(f, rivalsFor(fieldSeed, bigEntered), t.rivals, fieldSeed * 3 + day);
  // Now and then a computer horse turns up in a rare coat, so players know they're out there.
  const coat = rivalCoat(fieldSeed);
  const wearer = coat && all.find((e) => !e.isPlayer && !rivalOf(e.def.id));
  if (coat && wearer) wearer.def.pattern = coat;
  return all;
}
/** The race that ran: kept for the results screen. */
let ranTerms: RaceTerms | null = null;
let ranBig: BigRace | null = null;
let eventEntered = false;
let raceEvent: RaceEvent | null = null;
let pendingGift: { food: FoodId; from: 'crowd' | 'prize' } | null = null;

// ---------- Grooming ----------
let look: Look = { ...DEFAULT_LOOK };
const groomed = { day: 0, brush: false, hooves: false, wash: false, styled: false };
function groomToday(): typeof groomed {
  if (groomed.day !== day) Object.assign(groomed, { day, brush: false, hooves: false, wash: false, styled: false });
  return groomed;
}
// Weekly baths: keep it up five weeks running and the coat takes on a deep shine (a quiet race-day boost).
let washDay = 0;
let washStreak = 0;
let outfits: (Look | null)[] = [null, null, null];
const gleaming = (): boolean => washStreak >= 5 && (washDay === day || washDay === day - 1);
let groomFrom: Screen = 'stable';
function openGrooming(from: Screen = onRanch() ? 'ranch' : 'stable'): void {
  groomFrom = from;
  const g = groomToday();
  show('groom');
  runGrooming($('groom-root'), {
    horse: player,
    look,
    temperament: temperamentOf(player),
    done: { brush: g.brush, hooves: g.hooves, wash: g.wash || washDay === day },
    masks: ownedMasks(),
    outfits,
    backLabel: from === 'ranch' ? '← Out to the ranch' : '← Back to stable',
    onLook: (l) => {
      look = l;
      player.look = l;
      // Show-offs love being dressed up (once a day).
      if (player.need === 'showoff' && !g.styled) { g.styled = true; growthLog = []; changeTrust(1, 'a new look'); }
      save();
    },
    onOutfits: (o) => { outfits = o; save(); },
    onCare: (kind: CareKind) => {
      g[kind] = true;
      growthLog = [];
      if (kind === 'wash') {
        washStreak = washDay === day - 1 ? washStreak + 1 : washDay === day ? washStreak : 1;
        washDay = day;
        save();
        if (washStreak === 5) return `Splash! ${player.name} is squeaky clean, and after all these weekly baths its coat has a deep, glossy shine you haven't seen before. ✨`;
        return washStreak >= 5 ? `Splash! ${player.name}'s coat is gleaming. ✨` : `Splash! ${player.name} is squeaky clean and sparkling.`;
      }
      let bonus = 0;
      changeTrust(1, kind === 'brush' ? 'a good brushing' : 'clean hooves');
      // Social horses soak up the attention.
      if (kind === 'brush' && player.need === 'social') { changeTrust(1, 'the attention'); bonus = 1; }
      save();
      return kind === 'brush'
        ? `${player.name} leans into the brush. Shiny coat! Trust +${1 + bonus}.`
        : `All four hooves picked clean. Trust +1.`;
    },
    onBack: () => show(groomFrom),
  });
}

type FatigueState = 'Fresh' | 'Ready' | 'Tired' | 'Exhausted';
const fatigueState = (): FatigueState => (fatigue < 40 ? 'Fresh' : fatigue < 70 ? 'Ready' : fatigue < 90 ? 'Tired' : 'Exhausted');
const startEnergy = (): number => Math.round(100 - Math.max(0, fatigue - 40) * 0.5 - (hungry() ? HUNGRY_ENERGY : 0) - (hungerStreak >= 3 ? 5 : 0));
const FATIGUE_MOOD: Record<FatigueState, string> = {
  Fresh: 'Perky and ready', Ready: 'Warmed up', Tired: 'Ears drooping a little', Exhausted: 'Needs a nap',
};

function stableMsg(text: string, warn = false): void {
  const m = $('st-msg');
  m.textContent = text;
  m.classList.toggle('warn', warn);
  if ($('ranch').classList.contains('active')) ranchToast(text, warn);
}

function renderStable(): void {
  if (portalActions >= 0 && actionsLeft < portalActions && home === 'ranch') {
    portalActions = -1;
    setTimeout(() => { if ($('stable').classList.contains('active')) show('ranch'); }, 900);
  }
  checkFriends();
  $('st-title').textContent = `${player.name}'s stable`;
  $('st-decor').innerHTML = decorSVG(ownedDecor());
  $('st-about-name').textContent = player.name;
  const nameplate = $('st-nameplate');
  nameplate.innerHTML = `${player.name.toUpperCase().replace(/[<>&]/g, '')}${canRename() ? PENCIL : ''}`;
  nameplate.classList.toggle('editable', canRename());
  nameplate.setAttribute('aria-label', canRename() ? `Rename ${player.name}` : player.name);
  void stableHorse(player, look, groomToday().brush);
  const wl = weeksLeft();
  $('st-day').textContent = `Week ${Math.min(day, CAREER_WEEKS)} of ${CAREER_WEEKS}`;
  const form = formOf(arcOf(player), day);
  const formEl = $('st-form');
  formEl.textContent = FORM_LABEL[form];
  formEl.dataset.form = form;
  formEl.hidden = activeRetired();
  const tight = wl <= racesLeft();
  $('st-weeks').textContent = tight
    ? `Only ${wl} week${wl === 1 ? '' : 's'} left for ${racesLeft()} race${racesLeft() === 1 ? '' : 's'}: race every week!`
    : `${ladderLine(career)} · ${racesLeft()} races, ${wl} weeks left${nextBigRace(day) ? ` · Next big race: ${nextBigRace(day)!.name} (week ${nextBigRace(day)!.week})` : ''}`;
  $('st-weeks').classList.toggle('warn', tight);
  $('go-week').querySelector('span')!.textContent = rustWeeks ? `Rusty after ${rustWeeks} week${rustWeeks === 1 ? '' : 's'} off` : 'Skip the race · uses a week';
  const fs = fatigueState();
  $('st-mood').textContent = pendingBuff ? 'In Form!' : rustWeeks >= 2 ? 'A bit rusty' : hungry() ? 'Hungry' : FATIGUE_MOOD[fs];
  $('feed-status').textContent = hungry() ? 'Feeding time' : `Fed this week${drillBoost ? ` · +${Math.round(drillBoost * 100)}% drill ready` : ''}`;
  // Action budget.
  $('st-actions').innerHTML = Array.from({ length: ACTIONS_PER_DAY }, (_, i) => `<i class="${i < actionsLeft ? 'on' : ''}"></i>`).join('');
  $('st-actions-num').textContent = actionsLeft ? `${actionsLeft} left` : 'Race next';
  for (const id of ['go-train', 'go-rest', 'go-feed']) $(id).classList.toggle('spent', actionsLeft === 0);
  const guests = hall.filter((c) => c.guest).length;
  $('hall-count').textContent = hall.length ? `${hall.length - guests} retired${guests ? ` · ${guests} guest${guests > 1 ? 's' : ''}` : ''}` : 'Cards and legends';
  const ev = eventToday();
  $('go-race').querySelector('span')!.textContent = ev ? `This week: ${ev.name}!` : 'Pick a race';
  $('feed-panel').hidden = true;
  $('rename-panel').hidden = true;
  const g = groomToday();
  $('groom-status').textContent = g.brush && g.hooves ? 'Groomed this week ✓' : 'Masks · braids · bath';
  $('st-fatigue').style.width = `${fatigue}%`;
  // Stretch the gradient across the whole track so the colour shows how tired, not just how full.
  $('st-fatigue').style.backgroundSize = `${(100 / Math.max(fatigue, 1)) * 100}% 100%`;
  $('st-fatigue-num').textContent = tr(fs);
  const n = treats.treatA + treats.treatB + treats.starfruit + bagCount();
  $('treat-count').textContent = n ? `${n} item${n > 1 ? 's' : ''}` : 'Empty';
  $('train-panel').hidden = true;
  $('treat-panel').hidden = true;
  $('jockey-status').innerHTML = `${silksBadge(jockey, 16)} ${esc(tr(jockey.name))}`;
  renderPaddock();
  renderBarn();
}

type StatKey = keyof HorseDef['stats'];
const STAT_LABEL: Record<StatKey, string> = { speed: 'Speed', stamina: 'Stamina', accel: 'Acceleration', guts: 'Guts', gate: 'Gate Skill', agility: 'Agility' };

// ---------- Stat changes on the Ability panel ----------
const STAT_ORDER: StatKey[] = ['speed', 'stamina', 'accel', 'guts', 'gate', 'agility'];
const STAT_ABBR: Record<StatKey, string> = { speed: 'SPD', stamina: 'STA', accel: 'ACC', guts: 'GUT', gate: 'GTE', agility: 'AGI' };
interface StatNote { day: number; k: StatKey; d: number; why: string }
interface StatWeek { day: number; race: boolean; s: Record<StatKey, number> }
let statWeeks: StatWeek[] = []; // end-of-week snapshots (the last 8)
let statBase: Record<StatKey, number> | null = null; // stats as of the last race (or the start of the career)
let statBaseDay = 0;
let statNotes: StatNote[] = []; // why each stat moved
let statOpen: StatKey | null = null;
function noteStat(k: StatKey, d: number, why: string): void {
  if (Math.abs(d) < 0.05) return;
  statNotes.push({ day, k, d: Math.round(d * 10) / 10, why });
  if (statNotes.length > 120) statNotes.splice(0, statNotes.length - 120);
}
/** Called at the end of every week, before the week counter moves on. */
function snapStatWeek(race: boolean): void {
  statWeeks.push({ day, race, s: { ...player.stats } });
  if (statWeeks.length > 8) statWeeks.splice(0, statWeeks.length - 8);
  if (race) { statBase = { ...player.stats }; statBaseDay = day; }
}
function sparkSVG(vals: number[], color: string): string {
  const w = 46, h = 18;
  if (vals.length < 2) return `<svg class="spark" width="${w}" height="${h}" aria-hidden="true"><line x1="2" x2="${w - 2}" y1="${h / 2}" y2="${h / 2}" stroke="${color}" stroke-width="1.8" stroke-dasharray="2 3" stroke-linecap="round"/></svg>`;
  const lo = Math.min(...vals) - 1, hi = Math.max(...vals) + 1;
  const pts = vals.map((v, i) => [2 + i * (w - 4) / (vals.length - 1), h - 2 - (v - lo) / (hi - lo) * (h - 4)]);
  const last = pts[pts.length - 1];
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.6" fill="${color}"/></svg>`;
}
function renderStatRows(): string {
  if (!statBase) { statBase = { ...player.stats }; statBaseDay = day - 1; }
  return STAT_ORDER.map((k) => {
    const v = player.stats[k];
    const now = Math.round(v), was = Math.round(statBase![k]);
    const d = now - was;
    const lo = Math.min(v, statBase![k]);
    const seg = d > 0 ? `<b style="left:${lo}%;width:${v - lo}%"></b>` : d < 0 ? `<s style="left:${v}%;width:${statBase![k] - v}%"></s>` : '';
    const chip = d > 0 ? `<span class="chip up">▲ +${d}</span>` : d < 0 ? `<span class="chip dn">▼ ${d}</span>` : `<span class="chip eq">–</span>`;
    const trend = [...statWeeks.slice(-6).map((w) => w.s[k]), v];
    const six = Math.round(trend[trend.length - 1]) - Math.round(trend[0]);
    const color = six > 0 ? '#3E6B48' : six < 0 ? '#C8452D' : '#9A8A74';
    const open = statOpen === k;
    return `<button type="button" class="stat trend${open ? ' open' : ''}" data-stat="${k}" aria-expanded="${open}" aria-label="${STAT_LABEL[k]} ${now}${d ? (d > 0 ? `, up ${d} since the last race` : `, down ${-d} since the last race`) : ''}"><span class="abbr">${STAT_ABBR[k]}</span><div class="bar"><i style="width:${lo}%"></i>${seg}</div><span class="num">${now}</span>${chip}${sparkSVG(trend, color)}</button>${open ? statBreakdown(k, trend) : ''}`;
  }).join('');
}
function statBreakdown(k: StatKey, trend: number[]): string {
  const notes = statNotes.filter((n) => n.k === k && n.day > statBaseDay);
  const lines = notes.length
    ? notes.map((n) => `<li><span>Wk ${n.day} · ${n.why}</span><b class="${n.d > 0 ? 'up' : 'dn'}">${n.d > 0 ? '+' : ''}${n.d.toFixed(1)}</b></li>`).join('')
    : `<li class="none">No change since the last race yet. Train ${STAT_LABEL[k]} to move it.</li>`;
  const weeks = trend.length - 1;
  const span = weeks ? `<p class="sb-trend">Last ${weeks} week${weeks > 1 ? 's' : ''}: ${Math.round(trend[0])} → ${Math.round(trend[trend.length - 1])}</p>` : '';
  return `<div class="stat-break"><p class="sb-tip"><b>${STAT_LABEL[k]}.</b> ${ABILITY_TIP[k]}</p><p class="sb-head">Since the last race</p><ul>${lines}</ul>${span}</div>`;
}
$('pc-stats').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-stat]');
  if (!b) return;
  const k = b.dataset.stat as StatKey;
  statOpen = statOpen === k ? null : k;
  $('pc-stats').innerHTML = renderStatRows();
});

interface DrillDef { id: string; name: string; trains: string; main?: StatKey; side?: StatKey; ready: boolean; fatigue?: number; trust?: boolean }
// Matches the work plan's training table (Section 19).
const DRILLS: DrillDef[] = [
  { id: 'gate', name: 'Gate Drill', trains: 'Gate Skill + Acceleration', main: 'gate', side: 'accel', ready: true },
  { id: 'duel', name: 'Stretch Duel', trains: 'Speed + Guts', main: 'speed', side: 'guts', ready: true },
  { id: 'gallop', name: 'Steady Gallop', trains: 'Stamina', main: 'stamina', ready: true },
  { id: 'cones', name: 'Cone Weave', trains: 'Agility', main: 'agility', ready: true },
  { id: 'partner', name: 'Pace Partner', trains: 'Stamina + Trust', main: 'stamina', ready: true, trust: true },
  { id: 'swim', name: 'Swim Session', trains: 'Stamina, eases fatigue', main: 'stamina', ready: true, fatigue: -10 },
];
const best: Record<string, string> = {};


function openTraining(): void {
  if (!needAction()) return;
  $('treat-panel').hidden = true;
  $('feed-panel').hidden = true;
  $('drill-list').innerHTML = DRILLS.map((d) => `<li><button data-drill="${d.id}" ${d.ready ? '' : 'disabled'}><b>${d.name}${best[d.id] ? ` <span class="best">· best ${best[d.id]}</span>` : ''}</b><span>${d.ready ? `Trains ${d.trains} · ${(d.fatigue ?? DRILL_FATIGUE) < 0 ? '' : '+'}${d.fatigue ?? DRILL_FATIGUE} fatigue` : `Coming soon · ${d.trains}`}</span></button></li>`).join('');
  $('train-boost').hidden = !owns('facility:track');
  $('train-panel').hidden = false;
  $('train-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function openTreats(): void {
  $('train-panel').hidden = true;
  $('feed-panel').hidden = true;
  const ids = (Object.keys(TREATS) as TreatId[]).filter((t) => treats[t] > 0);
  const foods = (Object.keys(bag) as FoodId[]).filter((f) => (bag[f] ?? 0) > 0);
  $('treat-list').innerHTML = ids.length || foods.length
    ? ids.map((t) => `<li><button data-treat="${t}"><b>${TREATS[t].name} ×${treats[t]}</b><span>${TREATS[t].effect} · tap to give</span></button></li>`).join('')
      + foods.map((f) => `<li><button data-bagfood="${f}" ${trainFoodUsed(f) ? 'disabled' : ''}><b><span class="feed-ico">${FOODS[f].ico}</span>${FOODS[f].name} ×${bag[f]}${tasteTag(f)}</b><span>${trainFoodUsed(f) ? TRAIN_FOOD_NOTE : `${FOODS[f].effect} · tap to give (no action, doesn't count as the weekly meal)${paidNote(f)}`}</span></button></li>`).join('')
    : '<li><button disabled><b>The bag is empty</b><span>Score an S in training, win an event, or buy the special on the feed board</span></button></li>';
  $('treat-panel').hidden = false;
  $('treat-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const tasteTag = (f: FoodId): string => {
  const t = tastesKnown[f];
  return t && t !== 'neutral' ? ` <span class="taste ${t}">${TASTE[t].tag} ${TASTE[t].label}</span>` : '';
};
const bagCount = (): number => Object.values(bag).reduce((a, n) => a + (n ?? 0), 0);

function openFeed(): void {
  $('train-panel').hidden = true;
  $('treat-panel').hidden = true;
  const bd = board();
  const fav = favoriteFeed();
  const favHere = favKnown && bd.free.includes(fav);
  $('feed-note').textContent = hungry()
    ? `This week's board. One meal a week, uses an action. ${favHere ? `♥ ${player.name}'s favourite is on the board!` : favKnown ? `${player.name} loves ${FOODS[fav].name.toLowerCase()} (not on the board this week).` : 'Every horse has favourites and foods it won\'t touch. Try them to find out.'} Racing hungry costs ${HUNGRY_ENERGY}% starting energy.`
    : `${player.name} has eaten this week. A new board comes next week.`;
  const sp = FOODS[bd.special];
  const bought = boughtDay === day;
  $('feed-list').innerHTML = bd.free.map((f) =>
    `<li><button data-feed="${f}" ${hungry() && !trainFoodUsed(f) ? '' : 'disabled'}><b><span class="feed-ico">${FOODS[f].ico}</span>${FOODS[f].name}${tasteTag(f)}</b><span>${trainFoodUsed(f) ? TRAIN_FOOD_NOTE : FOODS[f].effect}</span></button></li>`).join('')
    + `<li class="feed-special"><button data-buy="${bd.special}" ${bought ? 'disabled' : ''}><b><span class="feed-ico">${sp.ico}</span>${sp.name}${tasteTag(bd.special)} <span class="price">${bought ? 'Bought ✓' : hd(bd.price)}</span></b><span>${sp.effect} · ${sp.tier === 'rare' ? 'Rare! ' : ''}Goes in the treat bag and keeps</span></button></li>`;
  if (onRanch() && hungry()) {
    $('feed-note').textContent = `${player.name} noses around the trough. What will you offer? A meal uses an action; if it hates the food, it won't eat (and no action is used).${hungerStreak >= 2 ? ` It hasn't eaten in ${hungerStreak} weeks!` : ''}`;
    // At the trough: a fans' gift (free, it's this week's meal) and a plain no-frills option.
    const gift = pendingGift?.from === 'crowd' ? pendingGift.food : null;
    $('feed-list').insertAdjacentHTML('afterbegin', gift ? `<li class="feed-gift"><button data-gift="${gift}"><b><span class="feed-ico">🎁</span>From the fans: ${FOODS[gift].name}${tasteTag(gift)} <span class="price">Free</span></b><span>${FOODS[gift].effect} · no action needed</span></button></li>` : '');
    // At the trough the special is bought and eaten right away (it uses the meal and an action).
    const spBtn = $('feed-list').querySelector<HTMLElement>('.feed-special button > span');
    if (spBtn && !bought) spBtn.textContent = `${sp.effect} · ${sp.tier === 'rare' ? 'Rare! ' : ''}Buy it and ${player.name} eats it now`;
    if (spBtn && !bought && trainFoodUsed(bd.special)) { spBtn.textContent = TRAIN_FOOD_NOTE; (spBtn.parentElement as HTMLButtonElement).disabled = true; }
    // Anything in the treat bag can be this week's meal too (no action: it's already yours).
    const foods = (Object.keys(bag) as FoodId[]).filter((f) => (bag[f] ?? 0) > 0);
    if (foods.length) $('feed-list').insertAdjacentHTML('beforeend', `<li class="feed-bag-head">From your treat bag</li>` + foods.map((f) => `<li class="feed-bag"><button data-bagmeal="${f}" ${trainFoodUsed(f) ? 'disabled' : ''}><b><span class="feed-ico">${FOODS[f].ico}</span>${FOODS[f].name} ×${bag[f]}${tasteTag(f)}</b><span>${trainFoodUsed(f) ? TRAIN_FOOD_NOTE : `${FOODS[f].effect} · counts as this week's meal, no action${paidNote(f)}`}</span></button></li>`).join(''));
    $('feed-list').insertAdjacentHTML('beforeend', `<li class="feed-skip"><button data-skipmeal="1"><b>Skip: just some plain hay</b><span>Counts as eaten, no effects either way, no action</span></button></li>`);
  }
  $('feed-panel').hidden = false;
  refreshWallets();
  if (!onRanch()) $('feed-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- Meals at the trough (after a race, or on a visit) ----------
let hungerStreak = 0; // weeks in a row without eating
let hungerLoss = 0; // stat points lost to hunger this career (max 6)

/** The horse walks to the trough and eats (or refuses a food it hates: no action used). */
type MealFrom = 'board' | 'gift' | 'bag' | 'bought';
function serveMeal(f: FoodId, from: MealFrom = 'board'): void {
  if (!ranch) return;
  const free = from === 'gift' || from === 'bag';
  if (!free && !needAction()) return;
  if (trainFoodUsed(f)) { ranchToast(`${TRAIN_FOOD_NOTE}.`, true); return; }
  let paid = false;
  if (from === 'bought') {
    // Paid for at the trough: the money is spent now, and the horse eats it as this week's meal.
    const price = board().price;
    if (wallet() < price) { ranchToast(`Not enough Horse Dollars for ${FOODS[f].name} (${hd(price)}).`, true); return; }
    spend(price);
    coinSound();
    boughtDay = day;
    save();
  }
  if (from === 'bag') {
    if ((bag[f] ?? 0) <= 0) return;
    paid = takeFromBag(f);
    save();
  }
  closeSheet();
  const t = tastes()[f];
  const r = ranch;
  r.troughWalk(() => {
    if (t === 'hates') {
      tastesKnown[f] = 'hates';
      save();
      // Bought or bag food isn't wasted: it goes (back) into the treat bag.
      const kept = from === 'bought' || from === 'bag';
      if (kept) { putInBag(f, paid); save(); }
      r.troughRefuse(() => { ranchToast(`${player.name} sniffs the ${FOODS[f].name.toLowerCase()} and turns away. It won't touch it!${kept ? ' It goes in the treat bag instead.' : ''} No meal this time, no action used.`, true); endMoment(); });
      return;
    }
    r.troughEat(t, () => {
      if (free) { fedDay = day; const { lead, notes } = eat(f, paid); stableMsg(`${lead} ${notes.join(' ')}`); save(); renderStable(); }
      else if (from === 'bought' && !hungry()) { const { lead, notes } = eat(f); stableMsg(`${lead} ${notes.join(' ')}`); save(); renderStable(); }
      else feed(f);
      renderRanchHud();
      setTimeout(endMoment, 1500);
    });
  });
}
function skipMeal(): void {
  if (!ranch) return;
  closeSheet();
  const r = ranch;
  r.troughWalk(() => r.troughEat('neutral', () => {
    fedDay = day;
    stableMsg(`${player.name} munched some plain hay.`);
    save();
    renderRanchHud();
    setTimeout(endMoment, 1500);
  }));
}
/** The after-race sequence is over: back to free roaming. */
function endMoment(): void {
  if (ranch) ranch.moment = false;
  $('rn-stage').classList.remove('moment');
  renderRanchHud();
  maybeHerald(3500);
}
/** End of a week: count weeks without a meal (3 in a row: distracted; 4+: stats slip). */
function hungerWeekEnd(): void {
  if (fedDay === day) { hungerStreak = 0; return; }
  hungerStreak++;
  if (hungerStreak === 2) growthLog.push({ text: `${player.name} hasn't eaten in 2 weeks. Another hungry week and it'll be too distracted to focus.`, cls: 'big' });
  else if (hungerStreak === 3) {
    confidence = Math.max(0, confidence - 8);
    growthLog.push({ text: `3 weeks without a meal: ${player.name} is distracted (−8 Confidence, a sluggish start). Next hungry week its stats start to slip!`, cls: 'big' });
  } else if (hungerStreak >= 4 && hungerLoss < 6) {
    const k = (Object.keys(player.stats) as StatKey[]).sort((a, b) => player.stats[b] - player.stats[a])[0];
    const k0 = player.stats[k];
    player.stats[k] = Math.max(30, player.stats[k] - 1);
    noteStat(k, player.stats[k] - k0, 'Skipped meals');
    hungerLoss++;
    growthLog.push({ text: `${hungerStreak} weeks without a meal: ${player.name}'s ${STAT_LABEL[k]} slipped by 1. Feed it at the trough!`, cls: 'big' });
  }
}

function buySpecial(): void {
  const bd = board();
  if (boughtDay === day) return;
  if (wallet() < bd.price) { stableMsg(`Not enough Horse Dollars for ${FOODS[bd.special].name} (${num(bd.price)}).`, true); return; }
  spend(bd.price);
  coinSound();
  boughtDay = day;
  bag[bd.special] = (bag[bd.special] ?? 0) + 1;
  save();
  if (onRanch()) { ranchToast(`Bought ${FOODS[bd.special].name}. It's in the treat bag, saved for when you need it.`); openFeed(); renderRanchHud(); return; }
  stableMsg(`Bought ${FOODS[bd.special].name}. It's in the treat bag, saved for when you need it.`);
  openFeed();
  renderStable();
}

/** Apply a food's effect, scaled by how much the horse likes it. Returns the message lines. */
function eat(f: FoodId, paid = false): { lead: string; notes: string[] } {
  growthLog = [];
  const notes: string[] = [];
  if (TRAINING_FOODS.includes(f)) { trainFoodDay = day; if (paid) player.paidBoost = true; }
  const t = tastes()[f];
  const first = !tastesKnown[f];
  tastesKnown[f] = t;
  const m = TASTE[t].mult;
  const n = (x: number) => Math.max(1, Math.round(x * m));
  const tired = (x: number) => { fatigue = Math.max(0, fatigue - n(x)); notes.push(`Fatigue −${n(x)}.`); };
  const conf = (x: number) => { pendingConfBoost += n(x); notes.push(`+${n(x)} Confidence next race.`); };
  const trustUp = (x: number, why: string) => { changeTrust(n(x), why); notes.push(`Trust +${n(x)}.`); };
  const boost = (x: number) => { const v = Math.round(x * m * 100) / 100; drillBoost = Math.max(drillBoost, v); notes.push(`Next drill gains +${Math.round(v * 100)}%.`); };
  const food = FOODS[f];
  switch (f) {
    case 'hay': tired(15); break;
    case 'oats': boost(0.25); break;
    case 'carrots': trustUp(2, 'carrots'); break;
    case 'apples': conf(5); break;
    case 'clover': tired(10); trustUp(1, 'clover'); break;
    case 'bran': tired(20); break;
    case 'watermelon': tired(20); conf(3); break;
    case 'molasses': boost(0.6); fatigue = Math.min(100, fatigue + 10); notes.push('Sugar rush: Fatigue +10.'); break;
    case 'flaxseed': conf(3); trustUp(1, 'a glossy coat'); break;
    case 'chamomile': tired(10); conf(4); break;
    case 'brittle': weekBoostDay = day; notes.push(`Every drill this week +${Math.round(15 * m)}%.`); break;
    case 'goldenOats': boost(0.5); break;
    case 'honeyMash': tired(30); trustUp(2, 'honey mash'); break;
    case 'starfruit': notes.push(raisePeakNearest(Math.max(1, Math.round(3 * m)))); break;
    case 'rainbowCarrot': trustUp(4, 'a rainbow carrot'); if (!needRevealed && player.need) { needRevealed = true; notes.push(`The colours make it all clear: ${player.name} is ${NEED_INFO[player.need].label}.`); } break;
    case 'moonMelon': conf(8); break;
    case 'roseHip': trustUp(3, 'rose hip tea'); break;
    case 'pumpkin': tired(25); trustUp(1, 'pumpkin'); break;
    default:
      if (food.stat) { const v = Math.round(0.4 * m * 100) / 100; statBoost[food.stat] = Math.max(statBoost[food.stat] ?? 0, v); notes.push(`Next ${STAT_LABEL[food.stat]} drill +${Math.round(v * 100)}%.`); }
  }
  // How it felt about it.
  const tr = TASTE[t].trust;
  if (tr) { changeTrust(tr, tr > 0 ? 'a tasty meal' : 'a meal it disliked'); notes.push(`Trust ${tr > 0 ? '+' : '−'}${Math.abs(tr)}.`); }
  if (t === 'favourite') favKnown = true;
  return { lead: tasteLine(player.name, food.name, t, first), notes };
}

function feed(f: FeedId): void {
  if (!hungry() || trainFoodUsed(f) || !needAction()) return;
  spendAction();
  fedDay = day;
  const { lead, notes } = eat(f);
  stableMsg(`${lead} ${notes.join(' ')}`);
  save();
  renderStable();
}

function useTreat(t: TreatId): void {
  if (treats[t] <= 0) return;
  treats[t]--;
  growthLog = [];
  if (t === 'treatA') { changeTrust(5, 'a special treat'); stableMsg(`${player.name} loved it. Trust +5.`); }
  else if (t === 'starfruit') stableMsg(`${player.name} savours the Starfruit. ${raisePeakNearest(3)}`);
  else { pendingConfBoost += 8; stableMsg(`${player.name} perks up. +8 Confidence next race.`); }
  save();
  renderStable();
}

function rest(): void {
  const before = fatigue;
  if (!needAction()) return;
  spendAction();
  fatigue = Math.max(0, fatigue - (owns('facility:spa') ? 65 : 50));
  growthLog = [];
  if (before >= 50) changeTrust(1, 'a well-earned rest');
  stableMsg(before >= 50 ? `${player.name} had a good nap. Trust +1.` : `${player.name} lazed about.`);
  save();
  renderStable();
}

function startDrill(d: DrillDef): void {
  if (!needAction()) return;
  const exhausted = fatigueState() === 'Exhausted';
  $('drill-result').hidden = true;
  show('drill');
  cleanupDrill?.();
  const done = (r: DrillResult & { margin?: string; overWhips?: number }) => finishDrill(d, r);
  const RUNNERS = { duel: runStretchDuel, gallop: runSteadyGallop, cones: runConeWeave, swim: runSwimSession, partner: runPacePartner } as const;
  const run = RUNNERS[d.id as keyof typeof RUNNERS] ?? runGateDrill;
  cleanupDrill = run($('drill-root'), player, { exhausted }, done);
}

/** Raise a stat's hidden peak (rare foods and earned accessories). */
function raisePeak(k: StatKey, n: number): void {
  const pot = { ...(Object.fromEntries((Object.keys(player.stats) as StatKey[]).map((x) => [x, potentialOf(player, x)])) as unknown as HorseDef['stats']) };
  pot[k] = Math.min(100, pot[k] + n);
  player.potential = pot;
}
/** Raise the peak of whichever stat is closest to hitting its ceiling; returns the message. */
function raisePeakNearest(n: number): string {
  const keys = Object.keys(player.stats) as StatKey[];
  const k = keys.sort((a, b) => (potentialOf(player, a) - player.stats[a]) - (potentialOf(player, b) - player.stats[b]))[0];
  const before = potentialOf(player, k);
  raisePeak(k, n);
  return potentialOf(player, k) > before ? `${STAT_LABEL[k]} feels like it can go further now.` : `${STAT_LABEL[k]} is already at its absolute best.`;
}

/** Train a stat toward its hidden potential: gains taper over the last few points, then stop. */
function grow(k: StatKey, gain: number): number {
  const cur = player.stats[k];
  const room = potentialOf(player, k) - cur;
  if (room <= 0) return 0;
  const got = Math.min(room, gain * (pastPeak() ? PAST_PEAK_GAIN : 1) * Math.max(0.25, Math.min(1, room / 6)));
  player.stats[k] = cur + got;
  return got;
}
/** The trainer's hint when a stat is close to (or at) its hidden peak. */
function peakHint(k: StatKey, log: string[]): void {
  const room = potentialOf(player, k) - player.stats[k];
  if (room <= 0.05) log.push(`${STAT_LABEL[k]} has reached ${player.name}'s natural peak.`);
  else if (room < 4) log.push(`${STAT_LABEL[k]} is close to its peak. Gains are slowing.`);
}

function finishDrill(d: DrillDef, r: DrillResult & { margin?: string; overWhips?: number }): void {
  cleanupDrill?.();
  cleanupDrill = null;
  const log: string[] = [];
  if (r.quit) { show('stable'); stableMsg('Training stopped early. No action used.'); return; }
  spendAction();
  if (r.balked) {
    fatigue = Math.min(100, fatigue + 5);
    log.push(`${player.name} is too worn out and refused the gate.`, 'Rest first, then train.');
  } else {
    // Swimming is gentle, so being tired doesn't hurt it.
    const tired = fatigueState() === 'Tired' && d.id !== 'swim';
    // Meals: the general boost, a stat-focused feed for this drill's stats, and Peanut Brittle week.
    const fueled = drillBoost + (statBoost[d.main!] ?? 0) + (d.side ? statBoost[d.side] ?? 0 : 0) + (weekBoostDay === day ? 0.15 : 0);
    drillBoost = 0;
    delete statBoost[d.main!];
    if (d.side) delete statBoost[d.side];
    // Social horses thrive with a partner; loners would rather work alone.
    const company = d.id === 'partner' ? (player.need === 'social' ? 1.2 : player.need === 'loner' ? 0.8 : 1) : 1;
    const gain = GRADE_GAIN[r.grade] * (tired ? 0.5 : 1) * (1 + fueled) * company * (owns('facility:track') ? 1.1 : 1);
    const main = d.main!, side = d.side;
    // A single-stat drill puts all of its gain into that stat.
    // Swimming also eases fatigue, so it trains a little less hard.
    const mainGain = side ? gain : d.id === 'swim' ? gain : gain * 1.25;
    const m0 = Math.round(player.stats[main]);
    const mainGot = grow(main, mainGain);
    noteStat(main, mainGot, d.name);
    const fDelta = d.fatigue ?? DRILL_FATIGUE;
    fatigue = Math.max(0, Math.min(100, fatigue + fDelta));
    if (r.margin) log.push(r.margin);
    if (fDelta < 0) log.push(`The water eased tired legs: Fatigue −${-fDelta}.`);
    if (company !== 1) log.push(company > 1 ? `${player.name} loves having company: gains +20%.` : `${player.name} would rather work alone: gains −20%.`);
    if (fueled) log.push(`Fuelled by a good meal: gains +${Math.round(fueled * 100)}%.`);
    if (owns('facility:track')) log.push('🏟️ Training Stadium: gains +10%.');
    log.push(`${STAT_LABEL[main]} ${m0} → ${Math.round(player.stats[main])} (+${mainGot.toFixed(1)})`);
    peakHint(main, log);
    if (side) {
      const s0 = Math.round(player.stats[side]);
      const sideGot = grow(side, gain / 2);
      noteStat(side, sideGot, d.name);
      log.push(`${STAT_LABEL[side]} ${s0} → ${Math.round(player.stats[side])} (+${sideGot.toFixed(1)})`);
      peakHint(side, log);
    }
    if ((r.overWhips ?? 0) >= 3) { growthLog = []; changeTrust(-2, 'too much whip'); log.push(`${r.overWhips} off-beat whips: Trust −2.`); }
    if (tired) { log.push('Tired: gains halved, Trust −2.'); growthLog = []; changeTrust(-2, 'training while tired'); }
    if (d.trust && (r.grade === 'S' || r.grade === 'A')) { growthLog = []; changeTrust(2, 'a great session together'); log.push('Great teamwork: Trust +2.'); }
    if (d.id === 'swim' && r.grade === 'S') {
      const had = friends.includes('ducks');
      unlockFriend('ducks');
      if (!had) log.push('Two ducklings followed you home from the pool!');
    }
    if (r.grade === 'S') {
      achievementChime();
      // Rarely, an S drops a Starfruit (raises a hidden peak).
      const t: TreatId = Math.random() < 0.125 ? 'starfruit' : Math.random() < 0.5 ? 'treatA' : 'treatB';
      treats[t]++;
      log.push(`S rank! Found a ${TREATS[t].name} (${TREATS[t].effect}).`);
    }
    const order = ['D', 'C', 'B', 'A', 'S'];
    if (!best[d.id] || order.indexOf(r.grade) > order.indexOf(best[d.id])) best[d.id] = r.grade;
  }
  save();
  const g = $('dr-grade');
  g.textContent = r.balked ? '—' : r.grade;
  g.className = `dr-grade ${r.balked ? '' : r.grade}`;
  $('dr-pct').textContent = r.balked ? 'Balked' : `${Math.round(r.pct)}%`;
  $('dr-log').innerHTML = log.map((l) => `<li>${l}</li>`).join('');
  $('drill-result').hidden = false;
}

function save(): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      horse: player, career, retiredCard, lastPlace, webWord, webPending, webFresh,
      stats: player.stats, confidence, confCap, trust, needRevealed, pendingBuff, raceCount, record,
      fatigue, day, rustWeeks, rustApplied, declined, treats, pendingConfBoost, best, fedDay, drillBoost, favKnown, statBoost, weekBoostDay, boughtDay, tastesKnown, bag, paidBag, trainFoodDay, hungerStreak, hungerLoss, digDay, roamTrustDay, roamTrust, quirkSeen, statWeeks, statBase, statBaseDay, statNotes, heraldDay, heraldPassDay, washDay, washStreak, outfits, look, groomed, actionsLeft, vetSeen,
    }));
    scheduleBackup();
  } catch { /* storage unavailable: play on without saving */ }
}

function load(): void {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.horse) Object.assign(player, structuredClone(d.horse));
    Object.assign(player.stats, d.stats ?? {});
    career = { ...NEW_CAREER(), ...(d.career ?? {}) };
    retiredCard = d.retiredCard ?? null;
    lastPlace = d.lastPlace ?? 0;
    vetSeen = !!d.vetSeen;
    webWord = d.webWord ?? '';
    webPending = !!d.webPending;
    webFresh = !!d.webFresh;
    confidence = d.confidence ?? confidence;
    confCap = d.confCap ?? confCap;
    trust = d.trust ?? trust;
    needRevealed = !!d.needRevealed;
    pendingBuff = d.pendingBuff;
    raceCount = d.raceCount ?? 0;
    Object.assign(record, d.record ?? {});
    fatigue = d.fatigue ?? 0;
    day = d.day ?? 1;
    rustWeeks = d.rustWeeks ?? 0;
    rustApplied = d.rustApplied ?? 0;
    declined = d.declined ?? 0;
    Object.assign(treats, d.treats ?? {});
    pendingConfBoost = d.pendingConfBoost ?? 0;
    Object.assign(best, d.best ?? {});
    fedDay = d.fedDay ?? 0;
    drillBoost = d.drillBoost ?? (d.oatsBuff ? 0.25 : 0);
    actionsLeft = d.actionsLeft ?? ACTIONS_PER_DAY;
    favKnown = !!d.favKnown;
    statBoost = d.statBoost ?? {};
    weekBoostDay = d.weekBoostDay ?? 0;
    boughtDay = d.boughtDay ?? 0;
    tastesKnown = d.tastesKnown ?? {};
    hungerStreak = d.hungerStreak ?? 0;
    hungerLoss = d.hungerLoss ?? 0;
    digDay = d.digDay ?? 0;
    roamTrustDay = d.roamTrustDay ?? 0;
    roamTrust = d.roamTrust ?? 0;
    quirkSeen = !!d.quirkSeen;
    statWeeks = d.statWeeks ?? [];
    statBase = d.statBase ?? null;
    statBaseDay = d.statBaseDay ?? 0;
    statNotes = d.statNotes ?? [];
    heraldDay = d.heraldDay ?? 0;
    heraldPassDay = d.heraldPassDay ?? 0;
    washDay = d.washDay ?? 0;
    washStreak = d.washStreak ?? 0;
    outfits = Array.isArray(d.outfits) ? [0, 1, 2].map((i) => d.outfits[i] ?? null) : [null, null, null];
    for (const k of Object.keys(bag) as FoodId[]) delete bag[k];
    Object.assign(bag, d.bag ?? {});
    for (const k of Object.keys(paidBag) as FoodId[]) delete paidBag[k];
    Object.assign(paidBag, d.paidBag ?? {});
    trainFoodDay = d.trainFoodDay ?? 0;
    if (favKnown) tastesKnown[favoriteFeed()] = 'favourite';
    look = { ...DEFAULT_LOOK, ...(d.look ?? {}) };
    player.look = look;
    Object.assign(groomed, d.groomed ?? {});
    if (d.bestGate && !best.gate) best.gate = d.bestGate;
  } catch { /* corrupt or blocked save: start fresh */ }
}

$('go-train').addEventListener('click', openTraining);
$('train-close').addEventListener('click', () => { $('train-panel').hidden = true; if (onRanch()) closeSheet(); });
$('drill-list').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-drill]');
  const d = b && DRILLS.find((x) => x.id === b.dataset.drill && x.ready);
  if (!d) return;
  if (onRanch() && ranch) {
    if (!needAction()) return;
    closeSheet();
    returnAtGate = true;
    ranch.play('gate', () => startDrill(d));
  } else startDrill(d);
});
$('go-treats').addEventListener('click', openTreats);
$('treat-close').addEventListener('click', () => { $('treat-panel').hidden = true; });
$('treat-list').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-treat]');
  if (b) useTreat(b.dataset.treat as TreatId);
  const fb = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-bagfood]');
  if (fb) giveBagFood(fb.dataset.bagfood as FoodId);
});
function giveBagFood(f: FoodId): void {
  if ((bag[f] ?? 0) <= 0 || trainFoodUsed(f)) return;
  const { lead, notes } = eat(f, takeFromBag(f));
  stableMsg(`${lead} ${notes.join(' ')}`);
  save();
  renderStable();
  openTreats();
}
$('go-rest').addEventListener('click', rest);
let weekArmed = 0;
/** Skip the race and train another week: 3 fresh actions, one week gone, and a little rust. */
function trainWeek(): void {
  const b = $('go-week');
  if (Date.now() - weekArmed > 4000) {
    weekArmed = Date.now();
    const lose = weeksLeft() <= racesLeft();
    b.querySelector('span')!.textContent = lose ? 'Tap again: you\'ll lose a race!' : 'Tap again to skip this week\'s race';
    setTimeout(() => { if ($('stable').classList.contains('active')) renderStable(); }, 4000);
    return;
  }
  weekArmed = 0;
  growthLog = [];
  hungerWeekEnd();
  snapStatWeek(false);
  day++;
  actionsLeft = ACTIONS_PER_DAY;
  fatigue = Math.max(0, fatigue - 10);
  rustWeeks++;
  growthLog = [];
  // The first week off is free; then −3 confidence, then −6 a week, up to −15. Racing clears it.
  const step = rustWeeks < 2 ? 0 : rustWeeks === 2 ? 3 : 6;
  const hit = Math.min(step, 15 - rustApplied);
  if (hit > 0) { confidence = Math.max(0, confidence - hit); rustApplied += hit; }
  const turned = weekPassed();
  const tell = weeklyTell();
  const barn = barnWeek();
  save();
  if (careerOver()) { stableMsg(`${player.name}'s ${CAREER_WEEKS} weeks are up. Time to retire!`); retire(); return; }
  if (turned) { stableMsg(`${PRIME_MSG()}${hit > 0 ? ` Also a bit rusty (Confidence −${hit}).` : ''}${barn ? ` ${barn}` : ''}`, true); renderStable(); return; }
  if (tell || barn) { stableMsg(`${[tell, barn].filter(Boolean).join(' ')}${hit > 0 ? ` (A bit rusty: Confidence −${hit}.)` : ''}`); renderStable(); return; }
  stableMsg(hit > 0 ? `A week of training. ${player.name} is getting rusty (Confidence −${hit}). A race will shake it off.` : `A week of training. 3 fresh actions!`, hit > 0);
  renderStable();
}
$('go-week').addEventListener('click', () => { trainWeek(); maybeVet(); });
$('go-feed').addEventListener('click', openFeed);
$('go-groom').addEventListener('click', () => openGrooming());
$('go-jockey').addEventListener('click', openJockeyRoom);
$('feed-close').addEventListener('click', () => { $('feed-panel').hidden = true; if (onRanch()) { closeSheet(); endMoment(); } });
$('feed-list').addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('button[data-buy]')) {
    if (onRanch() && ranch && hungry()) { if (boughtDay !== day) { pendingGift = null; serveMeal(board().special, 'bought'); } return; }
    buySpecial();
    return;
  }
  const bm = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-bagmeal]');
  if (bm) { pendingGift = null; serveMeal(bm.dataset.bagmeal as FoodId, 'bag'); return; }
  if ((e.target as HTMLElement).closest('button[data-skipmeal]')) { pendingGift = null; skipMeal(); return; }
  const gb = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-gift]');
  if (gb) { career.crowdGifts++; pendingGift = null; serveMeal(gb.dataset.gift as FoodId, 'gift'); return; }
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-feed]');
  if (!b) return;
  if (onRanch() && ranch) serveMeal(b.dataset.feed as FeedId);
  else if (tastes()[b.dataset.feed as FeedId] === 'hates') refuseInBarn(b.dataset.feed as FeedId);
  else feed(b.dataset.feed as FeedId);
});
function refuseInBarn(f: FoodId): void {
  tastesKnown[f] = 'hates';
  stableMsg(`${player.name} sniffs the ${FOODS[f].name.toLowerCase()} and turns away. It won't touch it! No action used.`, true);
  save();
  openFeed();
}
$('go-race').addEventListener('click', () => {
  fieldSeed++;
  const n = raceCount + 1;
  $('pre-sub').textContent = n >= CAREER_RACES
    ? `Race ${n} of ${CAREER_RACES}: the Farewell Race. Make it count!`
    : bigToday() ? `Race ${n} of ${CAREER_RACES} · 🏆 ${bigToday()!.name} week! Enter it, or run a normal ${currentClass(career).name} race.` : `Race ${n} of ${CAREER_RACES} · ${currentClass(career).name} race. Choose a distance and your race plan, then load the gate.`;
  eventEntered = !!eventToday() && heraldPassDay !== day;
  bigEntered = !!bigToday() && heraldPassDay !== day;
  upEntered = false;
  renderEvent();
  renderPaddock();
  renderRaceOffice();
  show('pre');
  if (fatigue > 40 || hungry()) setTimeout(() => alertFatigue(), 0);
});
function alertFatigue(): void {
  const note = $('pc-buff');
  note.hidden = false;
  note.textContent = `${hungry() ? 'Hungry' + (fatigue > 40 ? ` and ${tr(fatigueState()).toLowerCase()}` : '') : tr(fatigueState())}: starts the race at ${startEnergy()}% energy.${pendingBuff ? ` In Form: ${IN_FORM_TEXT[player.need!]}.` : ''}`;
}
$('pre-back').addEventListener('click', () => show('stable'));

// ---------- Family race ----------
let lobby: Lobby | null = null;
let net: { room: Room; host: boolean; tv: boolean } | null = null;
let netDone = false;
let lastSnapMs = 0;
const handledRooms = new WeakSet<Room>();

/** The active horse is a foal still growing up. */
const unraised = (): boolean => hasHorse() && !!player.stage && player.stage !== 'racer';

function openFamily(mode: 'family' | 'big' = 'family', joinAsScreen?: string, rejoin?: Rejoin): void {
  // A foal can't race: finish raising it first. (A TV joining as the big screen needs no horse.)
  if (mode === 'family' && unraised()) { fromMenu = false; home = 'ranch'; show('stable'); return; }
  lobby?.leave();
  show('family');
  lobby = runLobby($('family-root'), {
    horse: () => structuredClone(player),
    ride: () => ({ plan: { ...plan }, confidence, confCap, startEnergy: startEnergy() }),
    jockey: () => jockey,
    distances: (Object.keys(DIST_INFO) as DistanceKey[]).map((k) => ({ key: k, label: DIST_INFO[k].label })),
    onStart: (room, start, members) => startFamilyRace(room, start, members),
    onBack: () => { lobby?.leave(); lobby = null; net = null; if (fromMenu || mode === 'big') { fromMenu = false; show('menu'); } else show('pre'); },
    mode,
    joinAsScreen,
    canRide: hasHorse() && !unraised(),
    whyNotRide: unraised() ? 'Your foal has to grow up before it can race. This device can still be the big screen.' : undefined,
    rejoin,
    // Horses that could take this one's place in the race: grown, with races left.
    stable: () => summaries(liveSummary())
      .filter((h) => !h.retired && h.races < CAREER_RACES && h.horse && (!(h.horse as HorseDef).stage || (h.horse as HorseDef).stage === 'racer'))
      .map((h) => ({ id: h.id, active: h.active, horse: h.horse as HorseDef })),
    // Changing horses reloads the game, so leave a note to come straight back to this room.
    onPickHorse: (id, back) => { setRejoin(back); switchTo(id, save); },
  });
}

function handleNet(room: Room, m: Msg): void {
  if (!net || net.room !== room || !race) return;
  if (m.type === 'input' && net.host) race.input(m.horseId as string, m.inp as Parameters<Race['input']>[1]);
  else if (m.type === 'gate') gateSync?.handle(m);
  else if (m.type === 'stride' && net.host) race.playStride(m.horseId as string, Number(m.score) || 0);
  else if (m.type === 'snap' && !net.host && snapOk(m.snap)) {
    if (gateSync?.waiting) gateSync.force(); // the host is already racing
    applySnapshot(race, m.snap as Snapshot);
    if (race.player?.finished && official === 'wait') official = photoFinish(race);
    tvCheckPhoto(race);
  }
  else if (m.type === 'final' && !net.host && snapOk(m.snap)) {
    applySnapshot(race, m.snap as Snapshot);
    race.finished = true;
    finishFamilyRace();
  }
}

function startFamilyRace(room: Room, start: StartMsg, members: Member[]): void {
  const host = members[0]?.id === deviceId;
  const tv = !start.roster.some((r) => r.id === deviceId);
  net = { room, host, tv };
  netDone = false;
  if (!handledRooms.has(room)) { handledRooms.add(room); room.onMessage((m) => handleNet(room, m)); }
  distKey = start.distKey as DistanceKey;
  tuning.gameSpeed = DIST_INFO[distKey].speed;
  field = buildEntrants(start.seed, start.roster, deviceId);
  myHorseId = horseIdFor(deviceId);
  const mine = start.roster.find((r) => r.id === deviceId);
  if (mine) Object.assign(plan, mine.ride.plan);
  race = new Race(field, start.seed, tuning, DISTANCES[distKey]);
  raceEvent = null;
  $('race').classList.remove('night');
  $('race').classList.toggle('tv', tv);
  $('rt-race').textContent = `Family race · ${DIST_INFO[distKey].label}`;
  launchRace(start.seed, start.roster, members.map((m) => m.id));
  raceFacts = null;
  if (!tv) noteRaceStart(`${room.code}-${start.seed}`, 'family', start.roster.length, false);
  stopBroadcast();
  if (tv) {
    const jockeys = new Map<string, Jockey>();
    for (const r of start.roster) if (r.jockey) jockeys.set(horseIdFor(r.id), { ...(r.jockey as Jockey), name: (r.jockey as Jockey).name || r.name });
    startBroadcast(jockeys, `Family race · ${DIST_INFO[distKey].label}`);
  }
}

// ---------- Stable portrait: the felt puppet, standing ----------
let stableKey = '';
async function stableHorse(def: HorseDef, lk: Look, shine: boolean): Promise<void> {
  const key = JSON.stringify([def.coat, def.marking, def.pattern, def.name, def.color, lk, shine]);
  if (key === stableKey) return;
  stableKey = key;
  const [pose] = await puppetFrames(def, null, 1, 580, { mode: 'stand', look: lk });
  if (key !== stableKey) return; // a newer request won
  // Shrink a little, feet on the floor, so the ears clear the stall top.
  const c = document.createElement('canvas');
  c.width = pose.width; c.height = pose.height;
  c.getContext('2d')!.drawImage(pose, c.width * 0.07, c.height * 0.14, c.width * 0.86, c.height * 0.86);
  if (shine) {
    // A soft gleam along the back after brushing.
    const g = c.getContext('2d')!;
    g.globalAlpha = 0.5; g.strokeStyle = '#FFFBF2'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(c.width * 0.32, c.height * 0.36); g.quadraticCurveTo(c.width * 0.45, c.height * 0.31, c.width * 0.6, c.height * 0.34); g.stroke();
  }
  const img = new Image();
  img.src = c.toDataURL('image/png');
  img.alt = def.name;
  $('st-horse').replaceChildren(img);
}

// ---------- Big-screen broadcast ----------
let broadcast: Broadcast | null = null;
function startBroadcast(jockeys: Map<string, Jockey>, title: string): void {
  if (!race) return;
  broadcast ??= new Broadcast($('stage'), () => {});
  broadcast.hush = tvHush;
  const r = race;
  void broadcast.load(r, jockeys).then(() => { if (race === r && broadcast) {
    for (const k of ['run', 'front'] as const) for (const [id, f] of broadcast.poses[k]) if (stretchArt && !stretchArt[k].has(id)) stretchArt[k].set(id, f);
    broadcast.start(); broadcast.setTitle(title); } });
}
function stopBroadcast(): void { broadcast?.stop(); }

/** The host called the finish: everyone gets their own results. */
function finishFamilyRace(): void {
  if (netDone || !race || !net) return;
  netDone = true;
  // Let a photo that's still on screen finish first.
  const r = race, n = net;
  if (photoPlaying) void photoPlaying.then(() => { if (race === r && net === n && $('race').classList.contains('active')) familyResults(r, n); });
  else familyResults(r, n);
}
function familyResults(race: Race, net: { tv: boolean }): void {
  stopBroadcast();
  if (net.tv) {
    const st = race.standings();
    lobby?.backToRoom();
    lobby?.showFinal(`<div class="card-title">Final results</div><ol class="lb-results">${st.map((h) => `<li><span class="lb-face">${portraitSVG(h.def, 36)}</span><b>${esc(h.def.name)}</b>${h.def.id.startsWith('p-') ? '' : ' <small>(computer)</small>'}</li>`).join('')}</ol>`);
    show('family');
    return;
  }
  showResults(race);
}

$('go-family').addEventListener('click', () => openFamily());
$('gift-accept').addEventListener('click', () => answerGift(true));
$('gift-decline').addEventListener('click', () => answerGift(false));
/** Big race and enter-up cards, and the entry fee, in the race office. */
function renderRaceOffice(): void {
  const big = bigToday();
  $('big-card').hidden = !big;
  if (big) {
    $('big-title').textContent = `${tr(big.name)} · ${DIST_INFO[big.dist].label}`;
    $('big-blurb').textContent = `${big.blurb} Prizes ×${big.prize}, a trophy, and a win counts double toward moving up. Entry ħ${num(big.fee)}.`;
    $('big-rivals').innerHTML = rivalsFor(0, true).map((r) => `<li><b>${r.name}</b> · ${r.tagline}</li>`).join('');
    $('big-enter').textContent = bigEntered ? 'Entered ✓ (tap to skip it)' : `Enter the ${big.name}`;
    $('big-card').classList.toggle('on', bigEntered);
    if (bigEntered) { distKey = big.dist; renderDistance(); }
  }
  const up = canEnterUp(career) && !bigEntered;
  $('up-card').hidden = !up;
  if (up) {
    const next = CLASSES[(career.cls ?? 0) + 1];
    $('up-blurb').textContent = `Race against ${next.name} horses for ×${next.prize} prizes and more career points. A win counts double toward moving up. Entry ħ${num(next.fee)}.`;
    $('up-enter').textContent = upEntered ? 'Entered up ✓ (tap to undo)' : `Enter up to ${next.name}`;
    $('up-card').classList.toggle('on', upEntered);
  }
  const t = terms();
  const nb = nextBigRace(day + 1);
  $('fee-line').innerHTML = `${t.label} race · Entry fee ${t.fee ? `${hd(t.fee)}` : 'free'}${nb && !big ? ` · Next big race: ${nb.name} in week ${nb.week}` : ''}`;
}
$('big-enter').addEventListener('click', () => { bigEntered = !bigEntered; if (bigEntered) upEntered = false; renderRaceOffice(); renderPaddock(); });
$('up-enter').addEventListener('click', () => { upEntered = !upEntered; renderRaceOffice(); renderPaddock(); });

function renderEvent(): void {
  const ev = eventToday();
  $('event-card').hidden = !ev;
  if (!ev) { eventEntered = false; return; }
  $('event-title').textContent = `Special event: ${ev.name}`;
  $('event-blurb').textContent = ev.blurb;
  $('event-enter').textContent = eventEntered ? 'Entered ✓ · tap to skip' : `Enter the ${ev.name}`;
  $('event-card').classList.toggle('on', eventEntered);
  $('event-card').classList.toggle('night', ev.id === 'night');
}
$('event-enter').addEventListener('click', () => { eventEntered = !eventEntered; renderEvent(); });
$('dr-done').addEventListener('click', () => { $('drill-result').hidden = true; show('stable'); });
let resetArmed = 0;
$('start-over').addEventListener('click', () => {
  const b = $('start-over');
  if (Date.now() - resetArmed > 4000) {
    resetArmed = Date.now();
    b.textContent = 'Tap again to erase all progress';
    setTimeout(() => { b.textContent = 'Start over (reset this horse)'; }, 4000);
    return;
  }
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
  location.reload();
});

$('ret-new').addEventListener('click', askFoalName);
$('ret-name-input').addEventListener('input', (e) => { const i = e.target as HTMLInputElement; const c = cleanName(i.value); if (c !== i.value) i.value = c; });
$('ret-name-go').addEventListener('click', () => {
  if (!pendingFoal) return;
  const n = cleanName(($('ret-name-input') as HTMLInputElement).value).trim();
  if (rudeName(n)) { $('ret-name-note').textContent = RUDE_NOTE; $('ret-name-input').focus(); return; }
  const err = newHorse({ ...pendingFoal, name: n || pendingFoal.name });
  if (err) $('ret-name-note').textContent = err;
});
// Rename your horse during its first 2 races; after that the name sticks.
const NAME_LOCK_RACES = 2;
const canRename = (): boolean => raceCount < NAME_LOCK_RACES;
const PENCIL = '<svg class="pencil" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z" fill="#FFD23F" stroke="#2B2118" stroke-width="2" stroke-linejoin="round"/><path d="M14 6l4 4" stroke="#2B2118" stroke-width="2"/><path d="M4 20l1-5 4 4z" fill="#2B2118"/></svg>';
function openRename(): void {
  if (!canRename()) { stableMsg(`${player.name}'s name is set for good now.`); return; }
  const left = NAME_LOCK_RACES - raceCount;
  $('rename-note').textContent = `You can change the name for ${left} more race${left === 1 ? '' : 's'}. After that it sticks.`;
  for (const id of ['train-panel', 'treat-panel', 'feed-panel']) $(id).hidden = true;
  const input = $('rename-input') as HTMLInputElement;
  input.value = player.name;
  $('rename-panel').hidden = false;
  $('rename-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
  input.focus();
  input.select();
}
function saveRename(): void {
  if (!canRename()) return;
  const n = cleanName(($('rename-input') as HTMLInputElement).value).trim();
  if (n !== player.name && rudeName(n)) { $('rename-note').textContent = RUDE_NOTE; $('rename-input').focus(); return; }
  if (n && n !== player.name) {
    const old = player.name;
    player.name = n;
    save();
    stableMsg(`${old} is now called ${n}.`);
  }
  renderStable();
}
$('st-nameplate').addEventListener('click', openRename);
$('pc-name').addEventListener('click', () => { if (canRename()) { show('stable'); openRename(); } });
$('rename-close').addEventListener('click', () => { $('rename-panel').hidden = true; });
$('rename-save').addEventListener('click', saveRename);
$('rename-input').addEventListener('input', (e) => { const i = e.target as HTMLInputElement; const c = cleanName(i.value); if (c !== i.value) i.value = c; });
$('rename-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveRename(); });
$('ret-breed').addEventListener('click', () => openBreeding(retiredCard?.code));
$('hall-breed').addEventListener('click', () => openBreeding());
$('ret-print').addEventListener('click', () => { try { window.print(); } catch { /* printing blocked here */ } });
$('go-hall').addEventListener('click', renderHall);
$('st-friends').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-friend], [data-egg]');
  if (!b) return;
  if (b.dataset.egg) {
    const hn = FRIENDS.find((x) => x.id === 'hen')!.name;
    stableMsg([`${hn}'s egg is warm. Something is growing in there!`, `${hn} fluffs the straw around her egg. Shh!`, 'The egg gives a tiny wiggle. Not yet!'][Math.floor(Math.random() * 3)]);
    b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop');
    return;
  }
  const f = FRIENDS.find((x) => x.id === b.dataset.friend)!;
  stableMsg(f.lines[Math.floor(Math.random() * f.lines.length)]);
  b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop');
});
$('st-web').addEventListener('click', () => {
  const web = $('st-web');
  if (webPending) {
    stableMsg('Willa is busy weaving. Check back after your next race.');
    web.classList.remove('nudge'); void web.offsetWidth; web.classList.add('nudge');
    return;
  }
  webPending = true;
  web.innerHTML = webSVG(webWord, 'working');
  web.classList.add('working');
  stableMsg("Willa scurries off to work! Her new word will be ready after your next race.");
  save();
});
$('hall-back').addEventListener('click', () => { if (hallFromRanch) { hallFromRanch = false; show('ranch'); } else if (fromMenu) { fromMenu = false; show('menu'); } else show(activeRetired() ? 'retire' : 'stable'); });
$('card-find').addEventListener('click', () => void findCard(($('card-code') as HTMLInputElement).value));
$('card-code').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') void findCard(($('card-code') as HTMLInputElement).value); });
$('card-add').addEventListener('click', () => {
  if (!foundCard) return;
  addGuest(foundCard);
  const name = foundCard.horse.name;
  foundCard = null;
  ($('card-code') as HTMLInputElement).value = '';
  renderHall();
  $('card-msg').textContent = `${name} is in your Hall of Fame as a guest, ready to breed.`;
});
$('card-scan').addEventListener('click', async () => {
  try { const t = await scanCard(); if (t) await findCard(t); } catch (e) { $('card-msg').textContent = (e as Error).message; }
});

// ---------- Backup & restore ----------
function renderBackup(): void {
  const code = backupCode();
  $('backup-code').textContent = code;
  $('backup-qr').innerHTML = qrSVG(restoreUrl(code), 120);
  const at = lastBackup();
  if (!$('backup-status').dataset.live) $('backup-status').textContent = at ? `Saved ${at.toLocaleDateString(LANG, { month: 'short', day: 'numeric' })}` : 'Not yet';
}
onBackupStatus((s) => {
  const el = $('backup-status');
  el.dataset.live = '1';
  el.textContent = s === 'saving' ? 'Saving…' : s === 'saved' ? 'Backed up ✓' : 'Offline: will retry';
  el.className = s === 'offline' ? 'warn' : '';
});
$('backup-box').addEventListener('toggle', renderBackup);
$('backup-copy').addEventListener('click', () => {
  void navigator.clipboard?.writeText(backupCode()).then(() => { $('backup-copy').textContent = 'Copied ✓'; setTimeout(() => { $('backup-copy').textContent = 'Copy'; }, 1500); });
});
let restoreCode: string | null = null;
async function findBackup(input: string): Promise<void> {
  const msg = $('restore-msg');
  $('restore-go').hidden = true;
  restoreCode = null;
  const code = cleanBackupCode(input);
  if (!code) { msg.textContent = 'That doesn\'t look like a backup code. It reads like SAVE-7KQ2-M9XA-4RTB.'; return; }
  ($('restore-code') as HTMLInputElement).value = code;
  if (code === backupCode()) { msg.textContent = 'That\'s this phone\'s own backup code.'; return; }
  msg.textContent = 'Looking up the backup…';
  try {
    const b = await peekBackup(code);
    if (!b) { msg.textContent = `No backup found for ${code}.`; return; }
    restoreCode = code;
    const when = new Date(b.at).toLocaleString(LANG, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    msg.textContent = `Found a stable${b.horse ? ` with ${b.horse}` : ''}${b.hall ? ` and ${b.hall} Hall of Fame card${b.hall > 1 ? 's' : ''}` : ''}, saved ${when}. Restoring replaces everything on this phone, and from then on both phones share one stable (the latest save wins), so play on one at a time.`;
    $('restore-go').hidden = false;
  } catch {
    msg.textContent = 'Couldn\'t reach the backups. Check the internet connection and try again.';
  }
}
$('restore-find').addEventListener('click', () => void findBackup(($('restore-code') as HTMLInputElement).value));
$('restore-go').addEventListener('click', async () => {
  if (!restoreCode) return;
  $('restore-go').textContent = 'Restoring…';
  if (await restoreBackup(restoreCode)) { history.replaceState(null, '', location.pathname); location.reload(); }
  else { $('restore-msg').textContent = 'That backup could not be loaded. Try again.'; $('restore-go').textContent = "Replace this phone's stable"; }
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void backupNow(); });

// ---------- The Ranch ----------
let ranch: Ranch | null = null;
let nearStation: Station | null = null;
let toastTimer = 0;
let toasted = '';
let portalActions = -1; // set while a portal opened a barn panel (feed)
const GAIT_LABEL: Record<string, string> = { stand: '', walk: 'WALK', trot: 'TROT', canter: 'CANTER' };

function ranchToast(text: string, warn = false): void {
  if (!text) return;
  toasted = text;
  const t = $('rn-toast');
  t.textContent = text;
  t.classList.toggle('warn', warn);
  t.classList.remove('low');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { t.hidden = true; }, Math.max(2600, text.length * 55));
}

// Two small drop-downs over the ranch: the horse's ability numbers (tap its name) and the menu.
const RN_POPS = [['rn-id', 'rn-abil'], ['rn-menu', 'rn-menu-pop']] as const;
function togglePop(pop: string | null): void {
  openLangs(false);
  for (const [btn, id] of RN_POPS) {
    const open = id === pop && $(id).hidden;
    if (open && id === 'rn-abil') { abilOpen = null; renderAbilities(); }
    $(id).hidden = !open;
    $(btn).setAttribute('aria-expanded', String(open));
  }
}
/** Close the curtain, reload in the new language, and come back to the same place. */
let changingLang = false;
async function changeLang(l: Lang, place: 'menu' | 'ranch'): Promise<void> {
  if (changingLang || l === LANG) return;
  changingLang = true;
  if (hasHorse()) save();
  await shutCurtain();
  setLang(l, place);
}
$('rn-lang-now').textContent = LANGS.find((l) => l.id === LANG)!.name;
$('rn-langs').innerHTML = LANGS.map((l) => `<button type="button" lang="${l.id}" data-lang="${l.id}" aria-pressed="${l.id === LANG}">${l.name}${l.id === LANG ? ' ✓' : ''}</button>`).join('');
const openLangs = (open: boolean): void => { $('rn-langs').hidden = !open; $('rn-lang').setAttribute('aria-expanded', String(open)); };
$('rn-lang').addEventListener('click', () => openLangs(!!$('rn-langs').hidden));
$('rn-langs').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-lang]');
  if (b) void changeLang(b.dataset.lang as Lang, 'ranch');
});
/** The ability whose one-line description is showing. */
let abilOpen: StatKey | null = null;
function renderAbilities(): void {
  $('rn-abil').innerHTML = STAT_ORDER.map((k) => {
    const now = Math.round(player.stats[k]);
    const d = statBase ? now - Math.round(statBase[k]) : 0;
    const open = abilOpen === k;
    return `<button type="button" class="ab-row${open ? ' open' : ''}" data-abil="${k}" aria-expanded="${open}"><span>${STAT_LABEL[k]}</span><span class="bar"><i style="width:${now}%"></i></span><b>${now}</b><em class="${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : ''}</em>${open ? `<span class="ab-tip">${ABILITY_TIP[k]}</span>` : ''}</button>`;
  }).join('') + '<p class="ab-hint">Tap or hold an ability to see what it does</p>';
}
wireAbilityTips($('rn-abil'), () => abilOpen, (k) => { abilOpen = k; renderAbilities(); });
for (const [btn, id] of RN_POPS) $(btn).addEventListener('click', () => togglePop(id));
// The name card grows on event weeks: what hangs below it moves down to match.
new ResizeObserver(() => { const h = $('rn-id').offsetHeight; if (h) $('rn-stage').style.setProperty('--rn-id-h', `${h}px`); }).observe($('rn-id'));
// A tap anywhere else puts them away.
document.addEventListener('pointerdown', (e) => {
  if (e.target instanceof Element && !e.target.closest('#rn-id, #rn-menu, .rn-pop')) togglePop(null);
}, { capture: true });

function renderRanchHud(): void {
  // The sky follows the day: sunrise with all actions left, golden evening with none.
  ranch?.setTimeOfDay((ACTIONS_PER_DAY - actionsLeft) / ACTIONS_PER_DAY);
  sceneAmb.tod = (ACTIONS_PER_DAY - actionsLeft) / ACTIONS_PER_DAY;
  ranch?.setFriends(friends);
  ranch?.setEgg(friends.includes('hen') && hasEgg(hen));
  $('rn-name').textContent = player.name;
  const ev = eventToday();
  $('rn-day').textContent = `Week ${Math.min(day, CAREER_WEEKS)} of ${CAREER_WEEKS}${ev ? ` · ${tr(ev.name)}!` : ''}${hungry() ? ' · Hungry' : ''}`;
  if (ranch) ranch.hungry = hungry();
  if (!$('rn-abil').hidden) renderAbilities();
  $('rn-actions').innerHTML = Array.from({ length: ACTIONS_PER_DAY }, (_, i) => `<i class="${i < actionsLeft ? 'on' : ''}"></i>`).join('');
  ($('rn-fatigue') as HTMLElement).style.width = `${Math.round(fatigue)}%`;
  ranchCups();
  // Countdown pennant for the next big race (from 4 weeks out).
  const nb = activeRetired() ? null : nextBigRace(day);
  const wks = nb ? nb.week - day : 99;
  $('rn-count').hidden = wks > 4;
  if (wks <= 4) $('rn-count').textContent = wks === 0 ? `🏆 ${nb!.name} this week!` : `🏆 ${nb!.name} in ${wks} week${wks > 1 ? 's' : ''}`;
}

// ---------- The messenger bird: brings the scroll for special races ----------
let heraldDay = 0; // the week the bird last delivered a scroll
let heraldPassDay = 0; // the week you said "maybe next time"
interface Herald { kind: string; name: string; blurb: string; facts: string[]; big: boolean }
function heraldFor(): Herald | null {
  if (raceCount >= CAREER_RACES) return null;
  const big = bigToday();
  if (big) {
    const t = termsFor(career, { big });
    return { kind: '🏆 Big race this week', name: tr(big.name), blurb: big.blurb, big: true,
      facts: [`🏁 ${DIST_INFO[big.dist].label} · ${num(DISTANCES[big.dist])} m`, `🏆 1st prize ${hd(Math.round(prizeFor(1) * t.prize))}`, `🎟 Entry ${t.fee ? hd(t.fee) : 'free'}`, `⭐ Every named rival turns up`] };
  }
  const ev = eventToday();
  if (ev) {
    const t = termsFor(career);
    return { kind: '✉ Special event this week', name: tr(ev.name), blurb: ev.blurb, big: false,
      facts: [`🏅 ${currentClass(career).name} class`, `🏆 1st prize ${hd(Math.round(prizeFor(1, true) * t.prize))} + a prize meal`, `🎟 Entry ${t.fee ? hd(t.fee) : 'free'}`] };
  }
  return null;
}
/** Out on the ranch with nothing going on: the bird flies in if there's news this week. */
function maybeHerald(delay = 2500): void {
  setTimeout(() => {
    if (!ranch || !onRanch() || ranch.moment || ranch.busy || ranch.heraldBusy) return;
    if (tourPending('ranch')) { maybeHerald(3000); return; } // one bird at a time
    if (heraldDay === day || !$('rn-sheet').hidden || !$('rn-greet').hidden) return;
    const h = heraldFor();
    if (!h) return;
    heraldDay = day;
    save();
    ranch.moment = true;
    ranch.heraldArrive(() => {
      $('rh-kind').textContent = h.kind;
      $('rh-name').textContent = h.name;
      $('rh-blurb').textContent = h.blurb;
      $('rh-facts').innerHTML = h.facts.map((f) => `<li>${f}</li>`).join('');
      $('rn-herald').classList.toggle('big', h.big);
      $('rn-herald').hidden = false;
    });
  }, delay);
}
function closeHerald(): void {
  $('rn-herald').hidden = true;
  ranch?.heraldLeave();
  if (ranch) ranch.moment = false;
}
$('rh-enter').addEventListener('click', () => {
  closeHerald();
  heraldPassDay = 0;
  setTimeout(() => $('go-race').click(), 700);
});
$('rh-pass').addEventListener('click', () => {
  closeHerald();
  heraldPassDay = day;
  save();
  ranchToast('The bird flies off. Changed your mind? You can still enter from the race office this week.');
});

// ---------- Roaming the ranch: Check In, stars and hearts, dig spots ----------
let digDay = 0; // the week this horse last dug up its dig spot
let roamTrustDay = 0; // trust from hearts is capped per week
let roamTrust = 0;
let quirkSeen = false;
const ROAM_TRUST_CAP = 2;
const hashSeed = (str: string): number => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 2147483646 + 1; };

/** Double-tap: the horse shows its personality (DOC's "check temperament"). */
function checkIn(): void {
  if (!ranch) return;
  const temp = temperamentOf(player);
  const q: Quirk = player.need === 'lazy' ? 'lie' : temp === 'hotshot' ? 'kick' : temp === 'proud' ? 'rear' : temp === 'skittish' ? 'shiver' : 'nod';
  ranch.showQuirk(q);
  const act: Record<Quirk, string> = { kick: 'kicks out behind', rear: 'rears up tall', shiver: 'shivers nervously', nod: 'shakes its head warmly', lie: 'flops down in the grass', prance: 'prances' };
  const what = player.need === 'lazy' ? 'Lazy: it would rather nap than work' : `${TEMPERAMENT_INFO[temp].label}: ${TEMPERAMENT_INFO[temp].blurb}`;
  ranchToast(quirkSeen ? `${player.name} ${act[q]}.` : `${player.name} ${act[q]}! ${what}`);
  if (!quirkSeen) { quirkSeen = true; save(); }
}

/** Ran through a paper star or heart. Hearts build trust (a little, capped per week); stars sometimes surprise. */
function pickup(kind: 'star' | 'heart'): void {
  pickupPop();
  if (kind === 'heart') {
    if (roamTrustDay !== day) { roamTrustDay = day; roamTrust = 0; }
    if (roamTrust < ROAM_TRUST_CAP) { roamTrust++; changeTrust(1, 'playing on the ranch'); ranchToast('♥ Trust +1'); save(); }
    return;
  }
  if (Math.random() > 0.16) return;
  const r = Math.random();
  if (r < 0.45) { ranch?.showQuirk('prance'); ranchToast(`★ ${player.name} does a happy little prance!`); }
  else if (r < 0.8) {
    const f = (['apples', 'carrots', 'clover'] as FoodId[])[Math.floor(Math.random() * 3)];
    bag[f] = (bag[f] ?? 0) + 1;
    ranchToast(`★ Found ${FOODS[f].name.toLowerCase()} in the grass! It's in the treat bag.`);
    save();
  } else { ranch?.surpriseVisit(); ranchToast('★ Look, visitors!'); }
}

/** Keepsakes dug up on the ranch (they'll sit on the Trophy Room shelf). */
const KEEPSAKES = ['Lucky old horseshoe', 'Tin toy horse', 'Blue glass marble', 'Old pocket watch', 'Brass bell', 'Arrowhead', 'Painted wooden star', 'Rusty sheriff badge', 'Seashell', 'Antique coin'];
const KEEPSAKE_KEY = 'hcd-keepsakes-v1';
function keepsakes(): string[] { try { return JSON.parse(localStorage.getItem(KEEPSAKE_KEY) ?? '[]'); } catch { return []; } }

/** What turned up at the dig spot. */
function dugUp(): void {
  const r = Math.random();
  const have = keepsakes();
  const left = KEEPSAKES.filter((k) => !have.includes(k));
  if (r < 0.3) {
    const f = (['carrots', 'apples', 'clover', 'peppermints'] as FoodId[])[Math.floor(Math.random() * 4)];
    bag[f] = (bag[f] ?? 0) + 1;
    ranchToast(`Dug up ${FOODS[f].name.toLowerCase()}! It's in the treat bag.`);
  } else if (r < 0.55 || (r < 0.75 && !left.length)) {
    const n = 1000 * (1 + Math.floor(Math.random() * 5));
    earn(n); coinSound();
    ranchToast(`Dug up a little pouch of Horse Dollars: ${num(n)}!`);
  } else if (r < 0.75) {
    const k = left[Math.floor(Math.random() * left.length)];
    try { localStorage.setItem(KEEPSAKE_KEY, JSON.stringify([...have, k])); } catch { /* ignore */ }
    achievementChime();
    ranchToast(`A keepsake! ${k} (${have.length + 1} of ${KEEPSAKES.length} found).`);
  } else if (r < 0.85) {
    const f: FoodId = Math.random() < 0.7 ? 'goldenOats' : 'starfruit';
    bag[f] = (bag[f] ?? 0) + 1;
    achievementChime();
    ranchToast(`Treasure! ${FOODS[f].name}! It's in the treat bag.`);
  } else if (r < 0.9 && unownedFrom('dig')) {
    const m = unownedFrom('dig')!;
    giveMask(m.id);
    achievementChime();
    ranchToast(`A muddy bundle… it's a race mask! The ${m.name}. Try it on at the Grooming Station.`);
  } else ranchToast(`Just a wiggly worm. ${player.name} snorts at it.`);
  save();
  renderRanchHud();
}

// ---------- After the race: greeting moment on the ranch ----------
let pendingGreet = false;
const MOOD_SAY: Record<string, string> = {
  proud: 'is prancing, head high. Proud of that run!', dejected: 'stands with its head hanging low.', rattled: 'is wide-eyed and trembling.',
  frustrated: 'is stamping and snorting. It still wants to run!', coasted: 'is grazing, barely out of breath.', overraced: 'is blowing hard, still fizzing.',
};
function startGreetMoment(): void {
  if (!ranch || !pendingGreet) return;
  pendingGreet = false;
  ranch.greetStart(lastMood);
  $('rn-mood').innerHTML = `<b>${player.name}</b> ${MOOD_SAY[lastMood] ?? `is ${MOOD_HINT[lastMood]}.`}<br>How do you greet it?`;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.greet[data-rg]')) { b.disabled = false; b.classList.remove('picked'); }
  $('rn-greet').hidden = false;
  $('rn-stage').classList.add('moment');
}
function finishGreet(out: GreetingResult | null, g: Greeting | null): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('.greet[data-rg]')) b.disabled = true;
  $('rn-greet-skip').setAttribute('disabled', '');
  const tier = out ? out.tier : 0;
  ranch?.greetReact(tier, temperamentOf(player) === 'hotshot', () => {
    $('rn-greet').hidden = true;
    $('rn-greet-skip').removeAttribute('disabled');
    if (!hungry() || !ranch) { endMoment(); return; }
    // Next beat: the horse walks over to the trough to see what's on offer.
    const r = ranch;
    r.troughWalk(() => { sheet('feed-panel'); openFeed(); });
  });
  setTimeout(() => {
    if (out) ranchToast(`${out.text}${out.why ? ` ${out.why}.` : ''}${g && out.trust ? ` (Trust ${out.trust > 0 ? '+' : ''}${out.trust})` : ''}`, out.tier < 0);
    else ranchToast(`You gave ${player.name} a friendly pat.`);
  }, 500);
}
for (const b of document.querySelectorAll<HTMLButtonElement>('.greet[data-rg]')) b.addEventListener('click', () => {
  const g = b.dataset.rg as Greeting;
  finishGreet(greet(g), g);
});
$('rn-greet-skip').addEventListener('click', () => { greeted = true; finishGreet(null, null); });

// Tapping the paddock or a visiting champion asks one question, nothing more.
let askGo = (): void => {};
function closeAsk(): void { $('rn-ask').hidden = true; }
function askHerd(tap: HerdTap): void {
  if (!$('rn-sheet').hidden) return;
  const visitor = tap.kind === 'visitor';
  $('rn-ask-t').textContent = visitor ? tap.name : tap.count ? 'Switch horses?' : 'Room for more horses';
  $('rn-ask-p').textContent = visitor ? 'Back for a visit. See all your retired horses?' : tap.count ? 'See everyone in your stable and pick who to ride.' : 'Your other horses will graze here.';
  $('rn-ask-go').textContent = visitor ? 'Hall of Fame' : 'My Stable';
  askGo = visitor
    ? () => { hallFromRanch = true; renderHall(); }
    : () => { stableFromRanch = true; show('menu'); };
  $('rn-ask').hidden = false;
}
$('rn-ask-no').addEventListener('click', closeAsk);
$('rn-ask-go').addEventListener('click', () => { closeAsk(); askGo(); });
document.addEventListener('pointerdown', (e) => {
  if (e.target instanceof Element && !e.target.closest('#rn-ask')) closeAsk();
}, { capture: true });

function enterRanch(): void {
  if (!ranch) {
    ranch = new Ranch($('rn-stage'), {
      onNear: (st) => {
        nearStation = st;
        const b = $('rn-use');
        b.hidden = !st;
        if (st) { b.querySelector('b')!.textContent = st.label; b.querySelector('span')!.textContent = st.hint; }
      },
      onGait: (g) => { $('rn-gait').textContent = GAIT_LABEL[g]; },
      onToast: (t) => ranchToast(t),
      onHoof: (g) => hoofClop(g),
      onCheckIn: checkIn,
      onPickup: pickup,
      onVisitor: (name) => { if ($('rn-toast').hidden) { ranchToast(`${name} is back for a visit!`); $('rn-toast').classList.add('low'); } },
      onHerd: askHerd,
    });
    setSteering(localStorage.getItem('hcd-ranch-tap') === '1');
    (window as unknown as { __ranch: Ranch }).__ranch = ranch; // handy for testing in the console
  }
  portalActions = -1;
  togglePop(null);
  ranch.setGrounds(owns('facility:track'));
  if (returnAtGate) { returnAtGate = false; ranch.homeFromDrill(); }
  renderRanchHud();
  ranch.setTimeOfDay((ACTIONS_PER_DAY - actionsLeft) / ACTIONS_PER_DAY, true);
  ranch.setDigSpot(digDay === day ? null : hashSeed(`${player.id}:dig:${day}`));
  ranchCups();
  closeAsk();
  // Your own horse first, then the ones in the background.
  void ranch.setHorse(player, look).then(() => {
    startGreetMoment(); maybeHerald();
    ranch!.setRetired(hall.filter((c) => !c.guest).map((c) => ({ id: c.code, def: c.horse, look: c.look })));
    void ranch!.setStable(stableMates().map((m) => {
      const def = m.horse as unknown as HorseDef;
      return { id: m.id, def, look: m.look as Look | undefined, foal: def.stage === 'newborn' || def.stage === 'foal' };
    }));
  });
  ranch.start();
  const msg = $('st-msg').textContent ?? '';
  if (msg && msg !== toasted) ranchToast(msg, $('st-msg').classList.contains('warn'));
}

function setSteering(tap: boolean): void {
  if (!ranch) return;
  ranch.tapMode = tap;
  ranch.setStick(0, 0);
  $('rn-stage').classList.toggle('tap', tap);
  $('rn-stick').hidden = tap;
  $('rn-mode').textContent = tap ? '🕹 Use stick' : '👆 Tap to go';
  try { localStorage.setItem('hcd-ranch-tap', tap ? '1' : '0'); } catch { /* ignore */ }
}

function openBarn(): void {
  home = 'stable';
  show('stable');
}

/** Walking up to a station opens its part of the game. */
let returnAtGate = false;
const sheetHome = new Map<string, { parent: Node; next: Node | null }>();
function sheet(panelId: string): void {
  const p = $(panelId);
  if (!sheetHome.has(panelId)) sheetHome.set(panelId, { parent: p.parentNode!, next: p.nextSibling });
  $('rn-sheet').append(p);
  $('rn-sheet').hidden = false;
  refreshWallets();
}
function closeSheet(): void {
  for (const [id, h] of sheetHome) { const p = $(id); p.hidden = true; h.parent.insertBefore(p, h.next); }
  sheetHome.clear();
  $('rn-sheet').hidden = true;
}
const onRanch = () => $('ranch').classList.contains('active');

function usePortal(id: Station['id']): void {
  if (!ranch || ranch.busy) return;
  if (id === 'barn') { openBarn(); return; }
  if (id === 'dig') { digDay = day; save(); ranch.dig(dugUp); return; }
  if (id === 'trophy') { openTrophyRoom('ranch'); return; }
  if (id === 'groom') { openGrooming('ranch'); return; }
  if (!needAction()) return;
  if (id === 'shade') {
    ranch.play('rest', () => { rest(); renderRanchHud(); });
    return;
  }
  // Feeding and training pick from a sheet over the ranch, then play their cutscene.
  sheet(id === 'feed' ? 'feed-panel' : 'train-panel');
  if (id === 'feed') openFeed(); else openTraining();
}

$('rn-use').addEventListener('click', () => { if (nearStation) usePortal(nearStation.id); });
window.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && $('ranch').classList.contains('active') && nearStation) { e.preventDefault(); usePortal(nearStation.id); }
});
$('rn-barn').addEventListener('click', openBarn);
$('rn-race').addEventListener('click', () => $('go-race').click());
$('st-to-ranch').addEventListener('click', () => { home = 'ranch'; show('ranch'); });
$('rn-mode').addEventListener('click', () => setSteering(!ranch?.tapMode));
// Sound: unlock on the first tap (browsers require it); mute toggle on the ranch.
window.addEventListener('pointerdown', unlockAudio, { capture: true });
window.addEventListener('keydown', unlockAudio, { capture: true });
const renderMute = () => {
  for (const id of ['rn-sound', 'snd']) { $(id).textContent = isMuted() ? '🔇' : '🔊'; $(id).setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Turn sound off'); }
};
for (const id of ['rn-sound', 'snd']) $(id).addEventListener('click', () => { setMuted(!isMuted()); renderMute(); });
renderMute();
{
  // Floating thumb stick: touch down anywhere on the open field (either thumb) and
  // the stick jumps under your finger and steers from there. When you let go it
  // slides back to its resting corner (right, or left if set in Options) as a hint.
  const stage = $('rn-stage');
  const stick = $('rn-stick');
  const knob = stick.querySelector('i') as HTMLElement;
  const DEAD = 0.1; // ignore tiny wobbles near the centre
  let id: number | null = null;
  let cx = 0;
  let cy = 0;
  let downAt = 0;
  let travel = 0;
  const move = (e: PointerEvent) => {
    const max = stick.offsetWidth / 2 - 8;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    travel = Math.max(travel, d);
    if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const m = Math.min(d, max) / max;
    if (m < DEAD) { ranch?.setStick(0, 0); return; }
    const s = (m - DEAD) / (1 - DEAD) / m; // rescale so just past the dead zone starts from zero
    ranch?.setStick((dx / max) * s, (dy / max) * s);
  };
  // Touches that start on a button, panel or sheet belong to that control, not the stick.
  const onControl = (t: EventTarget | null) =>
    t instanceof Element && !!t.closest('button, a, input, select, .rn-hud, .rn-btns, .rn-pop, .rn-sheet, .rn-toast, .rn-use, .rn-mode');
  stage.addEventListener('pointerdown', (e) => {
    if (id !== null || !ranch || ranch.tapMode || !onRanch() || !$('rn-sheet').hidden) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (onControl(e.target)) return;
    e.preventDefault();
    id = e.pointerId;
    downAt = performance.now();
    travel = 0;
    stage.setPointerCapture(e.pointerId);
    const sr = stage.getBoundingClientRect();
    const half = stick.offsetWidth / 2;
    // Keep the whole stick on screen even if the touch is right at an edge.
    const x = Math.max(half, Math.min(sr.width - half, e.clientX - sr.left));
    const y = Math.max(half, Math.min(sr.height - half, e.clientY - sr.top));
    cx = sr.left + x;
    cy = sr.top + y;
    stick.style.left = `${x - half}px`;
    stick.style.top = `${y - half}px`;
    stick.style.right = stick.style.bottom = 'auto';
    stick.classList.add('live');
    move(e);
  });
  stage.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = null;
    // A quick tap (no drag) on a critter: go play with it.
    if (e.type === 'pointerup' && travel < 10 && performance.now() - downAt < 350) ranch?.tapAt(e.clientX, e.clientY);
    knob.style.transform = '';
    stick.classList.remove('live');
    stick.style.left = stick.style.top = stick.style.right = stick.style.bottom = '';
    ranch?.setStick(0, 0);
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('lostpointercapture', end);
}

let hadSave = false;
try { hadSave = !!localStorage.getItem(SAVE_KEY); } catch { /* storage blocked */ }
load();
player.look = look;
// Test builds only: a few bought foods, to try the family race rule before the store exists.
if (PAID_TEST) for (const f of CASH_FOODS) if (!paidBag[f]) putInBag(f, true, 3);
// Welcome a shining-star foal the first time we see it.
if (sparksOf(player).length && raceCount === 0 && day === 1) {
  let seen = true;
  try { seen = !!localStorage.getItem(`hcd-spark-seen-${player.name}`); localStorage.setItem(`hcd-spark-seen-${player.name}`, '1'); } catch { /* ignore */ }
  const sp = sparksOf(player).map((k) => STAT_LABEL[k]);
  if (!seen) setTimeout(() => stableMsg(sp.length > 1
    ? `✨✨ A rare double star! ${player.name} was born with exceptional ${sp.join(' and ')}.`
    : `✨ A shining star! ${player.name} was born with exceptional ${sp[0]}.`), 50);
}
applyJockey();
// First run with the multi-horse stable: this horse is #1 and a second starter joins it.
initStable(
  hadSave,
  raceCount + hall.filter((h) => !h.guest).reduce((t, h) => t + h.races, 0),
);
/** Back to the active horse: its retirement ceremony if its career is over, else the ranch/stable. */
function continueGame(): void {
  fromMenu = false;
  if (!hasHorse()) { openBreeding(); return; }
  if (activeRetired()) retire(); else show('stable');
}
homeMenu = runHome($('menu-root'), {
  horse: () => player,
  look: () => look,
  jockey: () => jockey,
  live: liveSummary,
  summaries: () => summaries(liveSummary()),
  hasHorse,
  mustBreed,
  onContinue: continueGame,
  onFamily: () => { fromMenu = true; if (hasHorse()) openFamily('family'); else openBreeding(); },
  onBigScreen: () => { fromMenu = true; openFamily('big'); },
  onHall: () => { fromMenu = true; renderHall(); },
  onCoats: openCoatBook,
  onLang: (l) => { void changeLang(l, 'menu'); },
  onIntro: () => { enterScreen('intro'); playIntro(() => show('menu')); },
  onBackup: () => {
    openBarn();
    ($('backup-box') as HTMLDetailsElement).open = true;
    renderBackup();
    setTimeout(() => $('backup-box').scrollIntoView({ block: 'start' }), 100);
  },
  onSwitch: (id) => switchTo(id, save),
  onNewHorse: (kind) => {
    if (!roomForHorse()) return STABLE_FULL;
    // Never let a new horse take the stall of one whose retirement card isn't made yet.
    if (careerOver() && !retiredCard) { fromMenu = true; retire(); return; }
    if (kind === 'breed') { fromMenu = true; openBreeding(); return; }
    if (mustBreed()) return 'Breed your first two horses. Random horses open up after that.';
    return newHorse();
  },
});
initStats();
initTour({
  hasHorse,
  busy: () => growing || hatching || vetting || !!pendingScreen
    || (onRanch() && (pendingGreet || !!ranch?.busy || !!ranch?.moment || ['rn-greet', 'rn-herald', 'rn-sheet', 'rn-ask', 'rn-abil', 'rn-menu-pop'].some((id) => !$(id).hidden))),
  tapMode: () => !!ranch?.tapMode,
  horseAt: () => ranch?.at ?? null,
});
// After switching horses the page reloads straight into that horse's stable.
const nextScreen = takeNextScreen();
const rejoin = takeRejoin();
// A language change reloads too: skip the intro and land back where the player was.
const langReturn = takeLangReturn();
if (nextScreen && rejoin && hasHorse()) { fromMenu = true; openFamily('family', undefined, rejoin); }
else if (nextScreen || (langReturn === 'ranch' && hasHorse())) continueGame();
else show('menu');
if (langReturn) void raiseCurtain();
// Links from a card's QR (?card=) or a backup QR (?restore=).
{
  const q = new URLSearchParams(location.search);
  const card = q.get('card');
  const rest = q.get('restore');
  const bigScreen = q.get('screen');
  if (card || rest || bigScreen) history.replaceState(null, '', location.pathname + (q.has('local') ? '?local' : ''));
  if (bigScreen) openFamily('big', bigScreen);
  if (card) { renderHall(); ($('card-code') as HTMLInputElement).value = card; void findCard(card); }
  else if (rest) { openBarn(); ($('backup-box') as HTMLDetailsElement).open = true; renderBackup(); void findBackup(rest); setTimeout(() => $('backup-box').scrollIntoView({ block: 'start' }), 100); }
}
// Dev only: ?growtest replays the foal growing-up scenes for the current horse.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('growtest')) { player.stage = 'newborn'; show('stable'); }
// Opening sequence on every launch (Skip button), then the home menu.
if (langReturn) { /* already home */ } else if (!nextScreen && shouldPlayIntro()) {
  sceneAmb.set(null); // keep the barn ambience out of the score
  enterScreen('intro');
  playIntro(() => { show((document.body.dataset.screen as Screen) || 'menu'); void askStats(); });
} else if (!nextScreen && document.body.dataset.screen === 'menu') void askStats();
// Home buttons in the barn and on the ranch.
$('st-home').addEventListener('click', () => show('menu'));
$('rn-home').addEventListener('click', () => show('menu'));
setTimeout(() => { void backupNow(); void refreshCards(); }, 2500);
// Dev only: ?posetest draws every post-race body-language pose for the current horse.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('posetest')) {
  void (async () => {
    const { puppetFrames } = await import('./game/puppet');
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99;background:#7FB069;display:flex;flex-wrap:wrap;gap:4px;overflow:auto';
    document.body.append(wrap);
    for (const mode of (new URLSearchParams(location.search).get('posetest') || 'stand,proud,dejected,rattled,frustrated,overraced,nod,rear,kick').split(',') as PuppetMode[]) {
      for (const c of await puppetFrames(player, null, 4, 220, { mode, base: 266 / 290, look })) {
        const box = document.createElement('div'); box.style.cssText = 'font:12px sans-serif;background:#8cc07a'; box.textContent = mode; box.append(c); c.style.display = 'block'; wrap.append(box);
      }
    }
  })();
}
// Dev only: ?greettest=proud plays the after-race greeting on the ranch with that mood.
if (import.meta.env.DEV && new URLSearchParams(location.search).get('greettest')) {
  lastMood = new URLSearchParams(location.search).get('greettest') as Mood;
  pendingGreet = true;
  greeted = false;
  home = 'ranch';
  show('ranch');
}

// Dev only: ?trophytest fills the Hall with sample legends and opens the Trophy Room (or ?trophytest=ranch).
if (import.meta.env.DEV && new URLSearchParams(location.search).has('trophytest')) {
  const mk = (name: string, coat: string, w: number, rank: string, badges: string[], guest = false): RetiredCard => ({
    code: `HCD-TEST-${name.slice(0, 4).toUpperCase()}`, horse: { ...player, name, coat: coat as typeof player.coat }, look: { ...DEFAULT_LOOK },
    record: { w, p: 4, s: 3 }, races: 25, points: 300, rank, badges, trust: 80, earnings: w * 30000, retiredOn: new Date().toISOString(), guest,
  });
  hall = [
    mk('Maple Dash', 'chestnut', 9, 'Champion', ['🏆 Royal Derby winner', '🏆 Spring Classic winner', 'Night Race winner', 'Reached Stakes']),
    mk('Pepper', 'black', 4, 'Star', ['Rose Cup winner', 'Reached Graded']),
    mk('Biscuit', 'palomino', 1, 'Fan Favourite', []),
    mk('Comet', 'grey', 6, 'Contender', ['Harvest Classic winner'], true),
  ];
  localStorage.setItem(KEEPSAKE_KEY, JSON.stringify(KEEPSAKES));
  recordBest('sprint', 71.32, 'Maple Dash');
  recordBest('mile', 97.08, 'Sovereign Zenith');
  recordBest('classic', 149.6, 'Pepper');
  if (new URLSearchParams(location.search).get('trophytest') === 'ranch') { home = 'ranch'; show('ranch'); setTimeout(() => ranch?.place(2010, 250, 'back'), 2500); }
  else openTrophyRoom('stable');
}

// Dev only: ?masktest renders every mask on the side, front and back puppets.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('masktest')) {
  void (async () => {
    const { MASKS } = await import('./game/masks');
    const { puppetFrontFrames, puppetBackFrames } = await import('./game/puppet');
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#F6E7C8;overflow:auto;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px';
    document.body.append(wrap);
    const only = new URLSearchParams(location.search).get('masktest');
    for (const m of MASKS.filter((x) => !only || x.id === only)) {
      const l = { ...look, mask: m.id };
      const [s] = await puppetFrames(player, null, 1, 360, { mode: 'stand', look: l });
      const [f] = await puppetFrontFrames(player, null, 1, 180, 260, { mode: 'stand', look: l });
      const [b] = await puppetBackFrames(player, 1, 180, 260, { mode: 'stand', look: l });
      for (const c of [s, f, b]) { c.style.width = '100%'; c.title = m.id; wrap.append(c); }
    }
  })();
}
