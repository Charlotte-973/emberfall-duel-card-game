// ai.js — Vex, the Ash Broker: a readable opponent you can counter.
// He Kindles same-suit chains on purpose, removes your biggest threat with
// burn, hides behind Guards when behind, and goes for the kill when he can.

import { playable, wouldKindle, needsTarget, legalTargets, attackTargets, other } from './state.js';

const boardValue = (c) => c.atk * 2 + c.hp + (c.def.kw.includes('guard') ? 2 : 0);

// Score a card Vex might play right now; higher is better for him.
function scorePlay(g, card) {
  const me = g.vex, foe = g.you;
  let s = card.def.cost * 2 + (wouldKindle(g, card) ? 3 : 0);
  const fx = card.def.fx;
  if (card.def.kind === 'creature') {
    s += card.atk + card.hp * 0.6;
    if (card.def.kw.includes('guard') && me.life < foe.life) s += 3;
    if (card.def.kw.includes('rush') && foe.life <= card.atk) s += 50; // lethal
  }
  if (fx?.do === 'damage') {
    const biggest = foe.board.reduce((m, c) => Math.max(m, boardValue(c)), 0);
    s += biggest > 0 ? 4 : 1;
    if (foe.life <= fx.n) s += 50;
  }
  if (fx?.do === 'sweep') s += foe.board.length * 3;
  if (fx?.do === 'heal') s += me.life < 14 ? 5 : -2;
  if (fx?.do === 'draw') s += me.hand.length < 3 ? 4 : 1;
  if (fx?.do === 'buff') s += me.board.length ? 3 : -9;
  if (fx?.do === 'ember') s += me.hand.some((c) => c.def.cost > me.ember && c.def.cost <= me.ember + 2) ? 4 : -3;
  return s;
}

// Pick the target Vex wants for a card he is about to play.
function pickTarget(g, card) {
  const fx = card.def.fx;
  const targets = legalTargets(g, 'vex', card);
  if (!targets.length) return null;
  if (fx.do === 'damage') {
    if (g.you.life <= fx.n) return { side: 'you', uid: null }; // finish it
    // Kill the most valuable enemy creature the damage can finish.
    const killable = g.you.board.filter((c) => c.hp <= fx.n)
      .sort((a, b) => boardValue(b) - boardValue(a));
    if (killable.length && boardValue(killable[0]) >= 6) return { side: 'you', uid: killable[0].uid };
    if (fx.target === 'any') return { side: 'you', uid: null }; // burn face
    const any = [...g.you.board].sort((a, b) => boardValue(b) - boardValue(a));
    return any.length ? { side: 'you', uid: any[0].uid } : targets[0];
  }
  if (fx.do === 'buff') {
    const best = [...g.vex.board].sort((a, b) => boardValue(b) - boardValue(a))[0];
    return best ? { side: 'vex', uid: best.uid } : null;
  }
  return targets[0];
}

// Vex's next play, or null when he is done playing cards.
export function vexNextPlay(g) {
  const options = g.vex.hand.filter((c) => playable(g, 'vex', c));
  if (!options.length) return null;
  options.sort((a, b) => scorePlay(g, b) - scorePlay(g, a));
  const card = options[0];
  if (scorePlay(g, card) < 0 && g.vex.ember < g.vex.maxEmber) return null;
  return { uid: card.uid, target: needsTarget(card) ? pickTarget(g, card) : null };
}

// Vex's next attack: favourable trades, Guard first, face when it is free.
export function vexNextAttack(g) {
  const ready = g.vex.board.filter((c) => c.canAttack && c.atk > 0);
  if (!ready.length) return null;
  const targets = attackTargets(g, 'vex');
  const heroTarget = targets.find((t) => t.uid === null);
  // Lethal check: send everything face if it ends the game.
  const totalAtk = ready.reduce((s, c) => s + c.atk, 0);
  if (heroTarget && totalAtk >= g.you.life) {
    return { uid: ready[0].uid, target: heroTarget };
  }
  for (const atk of ready) {
    // A trade where Vex's creature survives and yours dies is always taken.
    const sweet = g.you.board.find((d) =>
      targets.some((t) => t.uid === d.uid) && d.hp <= atk.atk && atk.hp > d.atk);
    if (sweet) return { uid: atk.uid, target: { side: 'you', uid: sweet.uid } };
  }
  const atk = ready[0];
  if (heroTarget) {
    // Trade into a big threat instead of going face when far behind on board.
    const threat = g.you.board.find((d) => boardValue(d) >= 12 && d.hp <= atk.atk);
    if (threat && g.vex.life < 16) return { uid: atk.uid, target: { side: 'you', uid: threat.uid } };
    return { uid: atk.uid, target: heroTarget };
  }
  // Must attack a Guard: use the smallest attacker that can kill it, else biggest.
  const guard = g.you.board.find((c) => c.uid === targets[0].uid);
  const killer = ready.filter((c) => c.atk >= guard.hp).sort((a, b) => a.atk - b.atk)[0];
  const chosen = killer || [...ready].sort((a, b) => b.atk - a.atk)[0];
  return { uid: chosen.uid, target: { side: 'you', uid: guard.uid } };
}

export { other };
