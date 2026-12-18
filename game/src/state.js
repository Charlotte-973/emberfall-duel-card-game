// state.js — Emberfall Duel game state and rules engine (no DOM in here).
// A turn: Ember refills and grows by one (cap 8), draw a card, play cards,
// attack with ready creatures, end turn. Same-suit chains Kindle for a bonus.

import { cardById, DECK_YOU, DECK_VEX } from './cards.js';

export const START_LIFE = 30;
export const MAX_BOARD = 4;
export const MAX_HAND = 8;
export const MAX_EMBER = 8;

// Small seeded RNG so screenshot staging and tests are deterministic.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let nextUid = 1;
export function instantiate(defId) {
  const def = cardById(defId);
  return {
    uid: nextUid++, def,
    atk: def.atk ?? 0, hp: def.hp ?? 0, maxHp: def.hp ?? 0,
    canAttack: false, summonedTurn: -1, kindled: false,
  };
}

function makeDuelist(name, title, deckIds, rng) {
  const deck = deckIds.map(instantiate);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return {
    name, title, life: START_LIFE, maxLife: START_LIFE,
    deck, hand: [], board: [], discard: [],
    ember: 0, maxEmber: 0, fatigue: 0,
  };
}

export function newGame(seed = Date.now() % 2147483647) {
  const rng = makeRng(seed);
  const g = {
    rng, seed, turn: 0, active: 'you', phase: 'title',
    you: makeDuelist('You', 'Ember Keeper', DECK_YOU, rng),
    vex: makeDuelist('Vex', 'the Ash Broker', DECK_VEX, rng),
    lastSuit: null, cardsPlayedThisTurn: 0,
    log: [], stats: { damageDealt: 0, cardsPlayed: 0, creaturesSlain: 0 },
    winner: null,
  };
  for (let i = 0; i < 4; i++) { drawCard(g, 'you'); drawCard(g, 'vex'); }
  drawCard(g, 'you'); // first player starts with 5, Vex with 4 + first draw
  return g;
}

export const other = (side) => (side === 'you' ? 'vex' : 'you');

export function logLine(g, text, cls = '') {
  g.log.push({ text, cls });
  if (g.log.length > 40) g.log.shift();
}

export function drawCard(g, side) {
  const p = g[side];
  if (p.deck.length === 0) {
    p.fatigue += 1;
    p.life -= p.fatigue;
    logLine(g, `${p.name} has no cards left — fatigue ${p.fatigue}!`, 'bad');
    return null;
  }
  const card = p.deck.pop();
  if (p.hand.length >= MAX_HAND) {
    p.discard.push(card);
    logLine(g, `${p.name}'s hand is full — ${card.def.name} burns away.`, 'bad');
    return null;
  }
  p.hand.push(card);
  return card;
}

export function beginTurn(g, side) {
  const p = g[side];
  g.active = side;
  g.lastSuit = null;
  g.cardsPlayedThisTurn = 0;
  p.maxEmber = Math.min(MAX_EMBER, p.maxEmber + 1);
  p.ember = p.maxEmber;
  for (const c of p.board) c.canAttack = true;
  drawCard(g, side);
  logLine(g, side === 'you' ? `— Your turn ${g.turn} · ${p.ember} Ember —` : `— Vex's turn · ${p.ember} Ember —`, 'turn');
}

// Would playing this card Kindle? (same suit as the previous card this turn)
export function wouldKindle(g, card) {
  return g.cardsPlayedThisTurn > 0 && g.lastSuit === card.def.suit;
}

export function playable(g, side, card) {
  const p = g[side];
  if (card.def.cost > p.ember) return false;
  if (card.def.kind === 'creature' && p.board.length >= MAX_BOARD) return false;
  if (card.def.kind === 'spell' && card.def.fx?.target === 'friendly' && p.board.length === 0) return false;
  if (card.def.kind === 'spell' && card.def.fx?.target === 'creature' &&
      p.board.length + g[other(side)].board.length === 0) return false;
  return true;
}

// Does this card need a chosen target before it resolves?
export function needsTarget(card) {
  const t = card.def.fx?.target;
  return t === 'any' || t === 'creature' || t === 'friendly';
}

// Legal targets for a card / attacker, as {side, uid|null-for-hero}.
export function legalTargets(g, side, card) {
  const foe = other(side);
  const t = card.def.fx?.target;
  if (t === 'friendly') return g[side].board.map((c) => ({ side, uid: c.uid }));
  if (t === 'creature') {
    return [...g[side].board.map((c) => ({ side, uid: c.uid })),
            ...g[foe].board.map((c) => ({ side: foe, uid: c.uid }))];
  }
  if (t === 'any') {
    return [{ side, uid: null }, { side: foe, uid: null },
            ...g[side].board.map((c) => ({ side, uid: c.uid })),
            ...g[foe].board.map((c) => ({ side: foe, uid: c.uid }))];
  }
  return [];
}

export function attackTargets(g, side) {
  const foe = other(side);
  const guards = g[foe].board.filter((c) => c.def.kw.includes('guard'));
  if (guards.length) return guards.map((c) => ({ side: foe, uid: c.uid }));
  return [{ side: foe, uid: null }, ...g[foe].board.map((c) => ({ side: foe, uid: c.uid }))];
}

export function findCreature(g, side, uid) {
  return g[side].board.find((c) => c.uid === uid) || null;
}

function sweepDead(g) {
  for (const side of ['you', 'vex']) {
    const dead = g[side].board.filter((c) => c.hp <= 0);
    for (const c of dead) {
      logLine(g, `${c.def.name} is destroyed.`, side === 'vex' ? 'good' : 'bad');
      if (side === 'vex') g.stats.creaturesSlain += 1;
      g[side].discard.push(c);
    }
    g[side].board = g[side].board.filter((c) => c.hp > 0);
  }
}

export function checkWinner(g) {
  if (g.you.life <= 0 && g.vex.life <= 0) g.winner = 'draw';
  else if (g.vex.life <= 0) g.winner = 'you';
  else if (g.you.life <= 0) g.winner = 'vex';
  if (g.winner) g.phase = 'over';
  return g.winner;
}

// Apply an effect. bonus = Kindled +1. Returns events for animation/sound.
export function applyEffect(g, side, fx, target, bonus = 0) {
  const events = [];
  if (!fx) return events;
  const p = g[side];
  const n = (fx.n ?? 0) + bonus;
  if (fx.do === 'damage' && target) {
    if (target.uid === null) {
      g[target.side].life -= n;
      if (side === 'you' && target.side === 'vex') g.stats.damageDealt += n;
      events.push({ type: 'hero-hit', side: target.side, amount: n });
      logLine(g, `${n} damage to ${g[target.side].name}.`, target.side === 'vex' ? 'good' : 'bad');
    } else {
      const c = findCreature(g, target.side, target.uid);
      if (c) { c.hp -= n; events.push({ type: 'creature-hit', side: target.side, uid: c.uid, amount: n }); }
    }
  } else if (fx.do === 'heal') {
    const healed = Math.min(n, p.maxLife - p.life);
    p.life += healed;
    events.push({ type: 'heal', side, amount: healed });
    if (healed > 0) logLine(g, `${p.name} ${side === 'you' ? 'restore' : 'restores'} ${healed} life.`, side === 'you' ? 'good' : '');
  } else if (fx.do === 'draw') {
    for (let i = 0; i < n; i++) drawCard(g, side);
    events.push({ type: 'draw', side, amount: n });
    logLine(g, `${p.name} ${side === 'you' ? 'draw' : 'draws'} ${n} card${n > 1 ? 's' : ''}.`);
  } else if (fx.do === 'buff' && target) {
    const c = findCreature(g, target.side, target.uid);
    if (c) {
      c.atk += fx.atk + bonus; c.hp += fx.hp + bonus; c.maxHp += fx.hp + bonus;
      events.push({ type: 'buff', side: target.side, uid: c.uid, amount: fx.atk + bonus });
      logLine(g, `${c.def.name} grows to ${c.atk}/${c.hp}.`, side === 'you' ? 'good' : '');
    }
  } else if (fx.do === 'sweep') {
    const foe = other(side);
    for (const c of g[foe].board) {
      c.hp -= n;
      events.push({ type: 'creature-hit', side: foe, uid: c.uid, amount: n });
    }
    logLine(g, `Wildfire scorches Vex's board for ${n}.`.replace('Vex', g[foe].name), side === 'you' ? 'good' : 'bad');
  } else if (fx.do === 'ember') {
    p.ember += n;
    events.push({ type: 'ember', side, amount: n });
    logLine(g, `${p.name} ${side === 'you' ? 'gain' : 'gains'} ${n} Ember.`);
  }
  sweepDead(g);
  checkWinner(g);
  return events;
}

// Play a card from hand. target may be null for untargeted cards.
export function playCard(g, side, uid, target = null) {
  const p = g[side];
  const idx = p.hand.findIndex((c) => c.uid === uid);
  if (idx < 0) return [];
  const card = p.hand[idx];
  if (!playable(g, side, card)) return [];
  const kindled = wouldKindle(g, card);
  p.hand.splice(idx, 1);
  p.ember -= card.def.cost;
  g.lastSuit = card.def.suit;
  g.cardsPlayedThisTurn += 1;
  if (side === 'you') g.stats.cardsPlayed += 1;
  const events = [{ type: 'play', side, uid, kindled }];
  logLine(g, `${p.name} ${side === 'you' ? 'play' : 'plays'} ${card.def.name}${kindled ? ' — KINDLED!' : ''}.`, kindled ? 'kindle' : '');
  if (card.def.kind === 'creature') {
    if (kindled) { card.atk += 1; card.hp += 1; card.maxHp += 1; card.kindled = true; }
    card.summonedTurn = g.turn;
    card.canAttack = card.def.kw.includes('rush');
    p.board.push(card);
  } else {
    p.discard.push(card);
  }
  if (card.def.fx) events.push(...applyEffect(g, side, card.def.fx, target, kindled ? 1 : 0));
  checkWinner(g);
  return events;
}

// A ready creature attacks a hero or creature; creatures trade damage back.
export function attack(g, side, attackerUid, target) {
  const atk = findCreature(g, side, attackerUid);
  if (!atk || !atk.canAttack) return [];
  atk.canAttack = false;
  const events = [{ type: 'attack', side, uid: attackerUid, target }];
  if (target.uid === null) {
    g[target.side].life -= atk.atk;
    if (side === 'you') g.stats.damageDealt += atk.atk;
    events.push({ type: 'hero-hit', side: target.side, amount: atk.atk });
    logLine(g, `${atk.def.name} strikes ${g[target.side].name} for ${atk.atk}!`, target.side === 'vex' ? 'good' : 'bad');
  } else {
    const def = findCreature(g, target.side, target.uid);
    if (!def) return events;
    def.hp -= atk.atk;
    atk.hp -= def.atk;
    events.push({ type: 'creature-hit', side: target.side, uid: def.uid, amount: atk.atk });
    events.push({ type: 'creature-hit', side, uid: atk.uid, amount: def.atk });
    logLine(g, `${atk.def.name} (${atk.atk}/${Math.max(atk.hp, 0)}) fights ${def.def.name} (${def.atk}/${Math.max(def.hp, 0)}).`);
  }
  sweepDead(g);
  checkWinner(g);
  return events;
}
