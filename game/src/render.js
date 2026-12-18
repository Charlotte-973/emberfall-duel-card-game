// render.js — draws the table: hero bars, boards, hand, cards, log, overlays.
// Cards are pure DOM/CSS with inline SVG suit marks; big readable cost gems,
// attack/health badges and suit-coloured art windows for thumbnail legibility.

import { SUITS, suitMark } from './cards.js';
import { playable, wouldKindle } from './state.js';

const $ = (id) => document.getElementById(id);
export const els = {
  oppBar: () => $('opp-bar'), youBar: () => $('you-bar'),
  oppBoard: () => $('opp-board'), youBoard: () => $('you-board'),
  hand: () => $('you-hand'), log: () => $('log-lines'),
  banner: () => $('turn-banner'), hint: () => $('hint-line'),
  endTurn: () => $('end-turn'), fx: () => $('fx-layer'),
  pop: () => $('banner-pop'),
};

// Portraits: the Ember Keeper (hooded) and Vex (horned ash mask), inline SVG.
export function portrait(side, size = 74) {
  if (side === 'you') {
    return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="50" cy="50" r="48" fill="#123a3a"/>
      <path d="M50 8 C28 8 18 30 18 52 L82 52 C82 30 72 8 50 8Z" fill="#0e6b5c"/>
      <path d="M50 16 C34 16 27 32 27 50 L73 50 C73 32 66 16 50 16Z" fill="#083f36"/>
      <ellipse cx="50" cy="52" rx="19" ry="21" fill="#f2c79b"/>
      <circle cx="43" cy="50" r="3.2" fill="#26221e"/><circle cx="57" cy="50" r="3.2" fill="#26221e"/>
      <path d="M43 63 Q50 68 57 63" stroke="#8a5a34" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M22 96 C26 78 38 72 50 72 C62 72 74 78 78 96Z" fill="#0e6b5c"/>
      <path d="M50 74 L54 84 L50 94 L46 84Z" fill="#ffb02e"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="50" cy="50" r="48" fill="#2a1024"/>
    <path d="M24 34 C10 26 8 10 16 4 C22 14 30 18 38 20Z" fill="#e8ddc8"/>
    <path d="M76 34 C90 26 92 10 84 4 C78 14 70 18 62 20Z" fill="#e8ddc8"/>
    <ellipse cx="50" cy="54" rx="24" ry="30" fill="#d9cdb4"/>
    <path d="M50 24 L74 40 L70 84 L50 74 L30 84 L26 40Z" fill="#efe4cb"/>
    <path d="M34 48 L46 44 L44 54 L35 55Z" fill="#1c1420"/>
    <path d="M66 48 L54 44 L56 54 L65 55Z" fill="#1c1420"/>
    <circle cx="40" cy="50" r="2.6" fill="#ff5a2f"/><circle cx="60" cy="50" r="2.6" fill="#ff5a2f"/>
    <path d="M40 70 Q50 64 60 70" stroke="#7a2b3a" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="M50 28 L55 38 L50 46 L45 38Z" fill="#c07bff"/>
  </svg>`;
}

function emberPips(p) {
  let out = '';
  for (let i = 0; i < 8; i++) {
    const cls = i < p.ember ? 'pip lit' : i < p.maxEmber ? 'pip spent' : 'pip locked';
    out += `<span class="${cls}"></span>`;
  }
  return out;
}

export function heroBar(g, side, ui) {
  const p = g[side];
  const isTarget = ui.targets.some((t) => t.side === side && t.uid === null);
  const isCursor = ui.cursor && ui.cursor.side === side && ui.cursor.uid === null;
  const low = p.life <= 8 ? ' low' : '';
  const handBacks = side === 'vex'
    ? `<div class="opp-hand">${p.hand.map((_, i) =>
        `<div class="card-back mini" style="--tilt:${(i - (p.hand.length - 1) / 2) * 5}deg;--lift:${Math.abs(i - (p.hand.length - 1) / 2) * 3}px"></div>`).join('')}</div>`
    : '';
  return `
    <div class="hero-card ${isTarget ? 'targetable' : ''} ${isCursor ? 'cursor' : ''}" data-hero="${side}">
      <div class="portrait">${portrait(side)}</div>
      <div class="hero-meta">
        <div class="hero-name">${p.name} <span>${p.title}</span></div>
        <div class="ember-row" title="Ember">${emberPips(p)}<b>${p.ember}/${p.maxEmber}</b></div>
      </div>
      <div class="life-orb${low}"><span class="life-num">${Math.max(p.life, 0)}</span><span class="life-word">LIFE</span></div>
    </div>
    ${handBacks}
    <div class="deck-pile" title="Cards left in deck">
      <div class="card-back deck"></div>
      <div class="deck-count">${p.deck.length}</div>
      <div class="deck-word">DECK</div>
    </div>`;
}

const KW_LABEL = { guard: '🛡 GUARD', rush: '⚡ RUSH' };

// One face-up card. mode: 'hand' (big, in your hand), 'board', 'fan' (title art).
export function cardHTML(card, { mode = 'board', g = null, side = 'you', ui = null, tilt = 0 } = {}) {
  const d = card.def;
  const suit = SUITS[d.suit];
  const isCreature = d.kind === 'creature';
  const hurt = isCreature && card.hp < card.maxHp;
  const buffed = isCreature && (card.atk > d.atk || card.maxHp > d.hp);
  const classes = ['card', `suit-${d.suit}`, mode];
  if (mode === 'hand' && g) {
    if (playable(g, side, card) && g.active === side && g.phase === 'play') classes.push('playable');
    else classes.push('unplayable');
    if (wouldKindle(g, card)) classes.push('kindle-ready');
  }
  if (mode === 'board') {
    if (side === 'you' && card.canAttack && g?.active === 'you' && g?.phase === 'play') classes.push('ready');
    if (side === 'you' && !card.canAttack && g?.active === 'you') classes.push('spent');
  }
  if (ui?.selected?.uid === card.uid) classes.push('selected');
  if (ui?.targets?.some((t) => t.uid === card.uid)) classes.push('targetable');
  if (ui?.cursor?.uid === card.uid) classes.push('cursor');
  const kw = (d.kw || []).map((k) => `<span class="kw kw-${k}">${KW_LABEL[k]}</span>`).join('');
  const stats = isCreature
    ? `<div class="badge atk" title="Attack">${card.atk}</div>
       <div class="badge hp ${hurt ? 'hurt' : ''}" title="Health">${card.hp}</div>`
    : `<div class="spell-tag">SPELL</div>`;
  return `<article class="${classes.join(' ')}" data-uid="${card.uid}" data-side="${side}"
      style="--suit:${suit.color};--deep:${suit.deep};--soft:${suit.soft};--tilt:${tilt}deg"
      title="${d.name} — ${d.text}">
    <div class="cost-gem"><span>${d.cost}</span></div>
    <div class="card-name">${d.name}</div>
    <div class="card-art">${suitMark(d.suit, mode === 'hand' ? 62 : 52)}
      <span class="art-suit">${suit.name.toUpperCase()}</span>${kw}</div>
    <div class="card-text">${d.text}${card.kindled ? ' <b class="kindled-note">Kindled +1/+1</b>' : ''}${buffed && !card.kindled ? ' <b class="kindled-note">Empowered</b>' : ''}</div>
    ${stats}
  </article>`;
}

export function renderAll(g, ui) {
  els.oppBar().innerHTML = heroBar(g, 'vex', ui);
  els.youBar().innerHTML = heroBar(g, 'you', ui);
  const boardRow = (side) => g[side].board.length
    ? g[side].board.map((c) => cardHTML(c, { mode: 'board', g, side, ui })).join('')
    : `<div class="board-empty">${side === 'you' ? 'Your creatures stand here' : "Vex's creatures stand here"}</div>`;
  els.oppBoard().innerHTML = boardRow('vex');
  els.youBoard().innerHTML = boardRow('you');
  const n = g.you.hand.length;
  els.hand().innerHTML = g.you.hand.map((c, i) =>
    cardHTML(c, { mode: 'hand', g, side: 'you', ui, tilt: (i - (n - 1) / 2) * 2.4 })).join('');
  els.log().innerHTML = g.log.slice(-6).map((l) => `<div class="log-line ${l.cls}">${l.text}</div>`).join('');
  els.log().scrollTop = els.log().scrollHeight;
  els.banner().innerHTML = g.phase === 'play'
    ? (g.active === 'you'
        ? `<span class="banner-you">YOUR TURN</span><span class="banner-sub">Turn ${g.turn} · ${g.you.ember} Ember</span>`
        : `<span class="banner-vex">VEX IS THINKING…</span><span class="banner-sub">Turn ${g.turn}</span>`)
    : '';
  els.hint().textContent = ui.hint || '';
  const btn = els.endTurn();
  btn.disabled = !(g.phase === 'play' && g.active === 'you' && !ui.busy);
  btn.classList.toggle('pulse', !btn.disabled && !g.you.hand.some((c) => playable(g, 'you', c)) &&
    !g.you.board.some((c) => c.canAttack));
}

// Floating combat text over a hero or creature element.
export function floatText(anchorEl, text, cls) {
  if (!anchorEl) return;
  const stage = document.getElementById('stage').getBoundingClientRect();
  const r = anchorEl.getBoundingClientRect();
  const scale = stage.width / 1280;
  const el = document.createElement('div');
  el.className = `float-text ${cls}`;
  el.textContent = text;
  el.style.left = `${(r.left - stage.left) / scale + r.width / scale / 2}px`;
  el.style.top = `${(r.top - stage.top) / scale + 6}px`;
  els.fx().appendChild(el);
  setTimeout(() => el.remove(), 1250);
}

export function popBanner(text, cls = '') {
  const el = els.pop();
  el.textContent = text;
  el.className = `show ${cls}`;
  clearTimeout(popBanner._t);
  popBanner._t = setTimeout(() => { el.className = ''; }, 1100);
}

export function shake(el) {
  if (!el) return;
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}
