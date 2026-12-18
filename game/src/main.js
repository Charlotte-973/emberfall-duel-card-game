// main.js — Emberfall Duel flow: title, your turn, Vex's turn, win/loss.
// Mouse: click cards and targets. Keyboard: 1-7 hand, Shift+1-4 creatures,
// arrows cycle targets, Enter confirms, Space ends turn, M mute, H help.

import { SUITS, suitMark, cardById } from './cards.js';
import {
  newGame, beginTurn, playCard, attack, playable, needsTarget,
  legalTargets, attackTargets, findCreature, instantiate, logLine, other,
} from './state.js';
import { vexNextPlay, vexNextAttack } from './ai.js';
import { renderAll, cardHTML, portrait, floatText, popBanner, shake, els } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');           // screenshot staging: title|table|win|loss
const seed = Number(params.get('seed')) || undefined;

let g = newGame(seed);
const ui = { selected: null, targets: [], cursor: null, hint: '', busy: false };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const render = () => renderAll(g, ui);

function clearSelection() {
  ui.selected = null; ui.targets = []; ui.cursor = null; ui.hint = '';
}

function anchorFor(side, uid) {
  if (uid === null) return document.querySelector(`[data-hero="${side}"] .life-orb`);
  return document.querySelector(`.card[data-uid="${uid}"]`);
}

// Turn engine events into floating numbers, shakes and sounds.
function showEvents(events) {
  for (const ev of events) {
    if (ev.type === 'hero-hit') {
      floatText(anchorFor(ev.side, null), `-${ev.amount}`, '');
      shake(document.querySelector(`[data-hero="${ev.side}"]`));
      sfx.hurt();
    } else if (ev.type === 'creature-hit' && ev.amount > 0) {
      floatText(anchorFor(ev.side, ev.uid), `-${ev.amount}`, '');
      shake(anchorFor(ev.side, ev.uid));
    } else if (ev.type === 'heal' && ev.amount > 0) {
      floatText(anchorFor(ev.side, null), `+${ev.amount}`, 'heal'); sfx.heal();
    } else if (ev.type === 'buff') {
      floatText(anchorFor(ev.side, ev.uid), `+${ev.amount}`, 'buff');
    } else if (ev.type === 'play' && ev.kindled) {
      popBanner('KINDLED!'); sfx.kindle();
    } else if (ev.type === 'attack') {
      const el = anchorFor(ev.side, ev.uid);
      if (el) { el.classList.add(ev.side === 'you' ? 'lunge-up' : 'lunge-down'); }
    } else if (ev.type === 'draw') sfx.draw();
    else if (ev.type === 'ember') floatText(anchorFor(ev.side, null), `+${ev.amount}◆`, 'buff');
  }
}

function checkEnd() {
  if (!g.winner) return false;
  g.phase = 'over';
  clearSelection();
  render();
  showEndScreen();
  return true;
}

function showEndScreen() {
  const won = g.winner === 'you';
  const draw = g.winner === 'draw';
  const screen = document.getElementById('end-screen');
  screen.classList.remove('hidden');
  screen.classList.toggle('defeat', !won);
  document.getElementById('end-title').textContent = draw ? 'STALEMATE' : won ? 'VICTORY!' : 'DEFEAT';
  document.getElementById('end-sub').textContent = draw
    ? 'Both duelists fall as the last ember dies.'
    : won
      ? 'Vex bows over his scattered ashes. The table — and the dawn — are yours.'
      : 'Vex collects his due in ash and ember. Shuffle up and take it back.';
  document.getElementById('end-emblem').innerHTML =
    portrait(won ? 'you' : 'vex', 120);
  document.getElementById('end-stats').innerHTML = `
    <div class="stat-box"><b>${g.turn}</b><span>TURNS</span></div>
    <div class="stat-box"><b>${g.stats.damageDealt}</b><span>DAMAGE DEALT</span></div>
    <div class="stat-box"><b>${g.stats.cardsPlayed}</b><span>CARDS PLAYED</span></div>
    <div class="stat-box"><b>${g.stats.creaturesSlain}</b><span>CREATURES SLAIN</span></div>
    <div class="stat-box"><b>${Math.max(g.you.life, 0)}</b><span>LIFE LEFT</span></div>`;
  if (won) { sfx.win(); launchConfetti(); } else sfx.lose();
}

let confettiRun = 0;
function launchConfetti(still = false) {
  const run = ++confettiRun;
  const cv = document.getElementById('confetti');
  const cx = cv.getContext('2d');
  const colors = ['#ffd76a', '#ff8a3c', '#2fb7ff', '#57d95e', '#c07bff', '#fff3d6'];
  const bits = Array.from({ length: 170 }, () => ({
    x: Math.random() * 1280, y: still ? Math.random() * 560 : -30 - Math.random() * 320,
    w: 6 + Math.random() * 7, h: 9 + Math.random() * 9,
    vy: 2 + Math.random() * 3.2, vx: -1.4 + Math.random() * 2.8,
    rot: Math.random() * Math.PI, vr: -0.12 + Math.random() * 0.24,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));
  const t0 = performance.now();
  (function frame(now) {
    if (run !== confettiRun) return; // a newer launch supersedes this one
    cx.clearRect(0, 0, 1280, 720);
    for (const b of bits) {
      b.x += b.vx; b.y += b.vy; b.rot += b.vr;
      cx.save(); cx.translate(b.x, b.y); cx.rotate(b.rot);
      cx.fillStyle = b.color; cx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      cx.restore();
    }
    if (still) return; // screenshot staging: one frozen frame of falling confetti
    if (now - t0 < 4200) requestAnimationFrame(frame);
    else cx.clearRect(0, 0, 1280, 720);
  })(t0);
}

async function startDuel() {
  document.getElementById('title-screen').classList.add('hidden');
  document.getElementById('end-screen').classList.add('hidden');
  g = newGame(seed);
  g.phase = 'play';
  g.turn = 1;
  clearSelection();
  logLine(g, 'The duel begins. Vex shuffles with a gambler\'s grin.');
  beginTurn(g, 'you');
  ui.hint = 'Click a glowing card to play it.';
  render();
  sfx.turn();
}

async function endYourTurn() {
  if (g.phase !== 'play' || g.active !== 'you' || ui.busy) return;
  clearSelection();
  ui.busy = true;
  g.turn += 0; // Vex plays inside the same round number
  beginTurn(g, 'vex');
  render();
  if (checkEnd()) { ui.busy = false; return; }
  await sleep(750);
  // Vex plays his cards one at a time so you can read his plan.
  for (let guard = 0; guard < 12; guard++) {
    const move = vexNextPlay(g);
    if (!move || g.winner) break;
    const events = playCard(g, 'vex', move.uid, move.target);
    sfx.play();
    render(); showEvents(events);
    if (checkEnd()) { ui.busy = false; return; }
    await sleep(720);
  }
  for (let guard = 0; guard < 8; guard++) {
    const move = vexNextAttack(g);
    if (!move || g.winner) break;
    const events = attack(g, 'vex', move.uid, move.target);
    sfx.attack();
    render(); showEvents(events);
    if (checkEnd()) { ui.busy = false; return; }
    await sleep(680);
  }
  g.turn += 1;
  beginTurn(g, 'you');
  ui.busy = false;
  ui.hint = 'Your move — chain same-suit cards to Kindle.';
  render();
  sfx.turn();
  checkEnd();
}

function chooseTarget(target) {
  const sel = ui.selected;
  if (!sel) return;
  clearSelection();
  let events = [];
  if (sel.kind === 'hand') {
    events = playCard(g, 'you', sel.uid, target);
    sfx.play();
  } else {
    events = attack(g, 'you', sel.uid, target);
    sfx.attack();
  }
  render(); showEvents(events);
  checkEnd();
}

function selectHandCard(uid) {
  const card = g.you.hand.find((c) => c.uid === uid);
  if (!card || g.active !== 'you' || ui.busy) return;
  if (!playable(g, 'you', card)) {
    ui.hint = card.def.cost > g.you.ember
      ? `${card.def.name} costs ${card.def.cost} Ember — you have ${g.you.ember}.`
      : 'No room, or no legal target for that card.';
    sfx.error(); render(); return;
  }
  sfx.select();
  if (needsTarget(card)) {
    ui.selected = { kind: 'hand', uid };
    ui.targets = legalTargets(g, 'you', card);
    ui.cursor = ui.targets[0] || null;
    ui.hint = `Choose a target for ${card.def.name} (←/→ + Enter, Esc cancels).`;
    render();
  } else {
    clearSelection();
    const events = playCard(g, 'you', uid, null);
    sfx.play();
    render(); showEvents(events);
    checkEnd();
  }
}

function selectAttacker(uid) {
  const c = findCreature(g, 'you', uid);
  if (!c || g.active !== 'you' || ui.busy) return;
  if (!c.canAttack) {
    ui.hint = c.summonedTurn === g.turn && !c.def.kw.includes('rush')
      ? `${c.def.name} just arrived — it attacks next turn (Rush strikes at once).`
      : `${c.def.name} has already attacked this turn.`;
    sfx.error(); render(); return;
  }
  sfx.select();
  ui.selected = { kind: 'board', uid };
  ui.targets = attackTargets(g, 'you');
  ui.cursor = ui.targets[0] || null;
  const guardUp = g.vex.board.some((x) => x.def.kw.includes('guard'));
  ui.hint = guardUp
    ? `${c.def.name} must attack a Guard first.`
    : `${c.def.name} attacks — pick Vex or a creature.`;
  render();
}

document.getElementById('stage').addEventListener('click', (e) => {
  if (g.phase !== 'play' || g.active !== 'you' || ui.busy) return;
  const heroEl = e.target.closest('[data-hero]');
  const cardEl = e.target.closest('.card');
  // A click on a highlighted target resolves the pending action.
  if (ui.selected) {
    if (heroEl && ui.targets.some((t) => t.side === heroEl.dataset.hero && t.uid === null)) {
      chooseTarget({ side: heroEl.dataset.hero, uid: null }); return;
    }
    if (cardEl) {
      const uid = Number(cardEl.dataset.uid);
      const t = ui.targets.find((x) => x.uid === uid);
      if (t) { chooseTarget(t); return; }
    }
    clearSelection(); render(); return;
  }
  if (!cardEl) return;
  const uid = Number(cardEl.dataset.uid);
  if (cardEl.classList.contains('hand')) selectHandCard(uid);
  else if (cardEl.dataset.side === 'you') selectAttacker(uid);
});

els.endTurn().addEventListener('click', endYourTurn);
document.getElementById('start-btn').addEventListener('click', startDuel);
document.getElementById('again-btn').addEventListener('click', startDuel);

function toggleMute() {
  setMuted(!isMuted());
  document.getElementById('mute-btn').classList.toggle('off', isMuted());
}
document.getElementById('mute-btn').addEventListener('click', toggleMute);
document.getElementById('help-btn').addEventListener('click', () => {
  document.getElementById('title-screen').classList.toggle('hidden');
});

document.addEventListener('keydown', (e) => {
  const titleUp = !document.getElementById('title-screen').classList.contains('hidden');
  const endUp = !document.getElementById('end-screen').classList.contains('hidden');
  if (e.key === 'm' || e.key === 'M') { toggleMute(); return; }
  if (e.key === 'h' || e.key === 'H') {
    document.getElementById('title-screen').classList.toggle('hidden'); return;
  }
  if (titleUp && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startDuel(); return; }
  if (endUp && e.key === 'Enter') { startDuel(); return; }
  if (g.phase !== 'play' || g.active !== 'you' || ui.busy) return;
  if (e.key === ' ') { e.preventDefault(); endYourTurn(); }
  else if (e.key === 'Escape') { clearSelection(); render(); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    if (!ui.targets.length) return;
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    let i = ui.targets.findIndex((t) => ui.cursor && t.side === ui.cursor.side && t.uid === ui.cursor.uid);
    i = (i + dir + ui.targets.length) % ui.targets.length;
    ui.cursor = ui.targets[i];
    sfx.select(); render();
  } else if (e.key === 'Enter') {
    if (ui.selected && ui.cursor) chooseTarget(ui.cursor);
  } else if (/^[1-7]$/.test(e.key)) {
    const card = g.you.hand[Number(e.key) - 1];
    if (card) selectHandCard(card.uid);
  } else if (/^[!@#$]$/.test(e.key)) { // Shift+1..4 selects your creatures
    const c = g.you.board['!@#$'.indexOf(e.key)];
    if (c) selectAttacker(c.uid);
  }
});

// Scale the fixed 1280x720 stage to any desktop window.
function fitStage() {
  const s = Math.min(innerWidth / 1280, innerHeight / 720);
  document.getElementById('stage').style.transform = `scale(${s})`;
}
addEventListener('resize', fitStage);
fitStage();

// Title screen dressing: four suit marks and a fan of real cards.
document.getElementById('title-suits').innerHTML =
  Object.keys(SUITS).map((s) => suitMark(s, 46)).join('');
document.getElementById('title-fan').innerHTML =
  ['ashwing', 'tide-serpent', 'oakheart', 'falling-star', 'comet-rider']
    .map((id, i) => cardHTML(instantiate(id), { mode: 'board', tilt: (i - 2) * 7 })).join('');

// ---- Screenshot staging (?shot=...): real renders of real game states. ----
function stageShot(kind) {
  g = newGame(seed ?? 7);
  g.phase = 'play';
  const give = (side, ids) => ids.map((id) => instantiate(id));
  if (kind === 'table') {
    g.turn = 6;
    g.you.life = 24; g.vex.life = 19;
    g.you.maxEmber = 6; g.you.ember = 4;
    g.vex.maxEmber = 6; g.vex.ember = 6;
    g.you.board = give('you', ['pyre-knight', 'coral-guard', 'thorn-archer']);
    g.you.board[0].hp = 3; g.you.board[0].canAttack = true;
    g.you.board[2].canAttack = true;
    g.vex.board = give('vex', ['ember-hound', 'celestial', 'star-adept']);
    g.vex.board[0].hp = 1;
    g.you.hand = give('you', ['kindle-bolt', 'comet-rider', 'rain', 'ashwing', 'verdant']);
    g.vex.hand = give('vex', ['cinder-imp', 'falling-star', 'mist-sprite', 'oakheart']);
    g.lastSuit = 'flame'; g.cardsPlayedThisTurn = 1;
    logLine(g, '— Your turn 6 · 4 Ember —', 'turn');
    logLine(g, 'You play Pyre Knight.', '');
    logLine(g, 'Kindle Bolt is Kindled — chain Flame again!', 'kindle');
    logLine(g, 'Ember Hound strikes You for 3!', 'bad');
    ui.hint = 'Kindle Bolt glows: play it now for 4 damage.';
    document.getElementById('title-screen').classList.add('hidden');
    render();
  } else if (kind === 'win' || kind === 'loss') {
    g.turn = 11;
    g.you.life = kind === 'win' ? 13 : 0;
    g.vex.life = kind === 'win' ? 0 : 9;
    g.you.maxEmber = 8; g.you.ember = 3; g.vex.maxEmber = 8; g.vex.ember = 8;
    g.you.board = give('you', ['ashwing', 'pyre-knight', 'celestial']);
    g.vex.board = give('vex', ['ember-hound']);
    g.you.hand = give('you', ['kindle-bolt', 'rain', 'comet-rider']);
    g.vex.hand = give('vex', ['cinder-imp', 'mist-sprite', 'falling-star']);
    g.stats = { damageDealt: 31, cardsPlayed: 14, creaturesSlain: 6 };
    g.winner = kind === 'win' ? 'you' : 'vex';
    g.phase = 'over';
    document.getElementById('title-screen').classList.add('hidden');
    render();
    showEndScreen();
    if (kind === 'win') launchConfetti(true); // frozen mid-fall for the still
  } else {
    render(); // title
  }
}

if (shot) stageShot(shot);
else render();

// Test hooks (harmless in normal play): let an automated check drive a duel.
window.__emberfall = { get game() { return g; }, startDuel, endYourTurn, selectHandCard, selectAttacker, chooseTarget };
