// cards.js — the Emberfall Duel card pool: four suits, creatures and spells.
// Every card is original to this game. A suit is told apart by colour AND shape:
// Flame (orange flame), Tide (blue droplet), Thorn (green leaf), Star (violet star).

export const SUITS = {
  flame: { name: 'Flame', color: '#ff7a2f', deep: '#8a2b06', soft: '#ffd9b8' },
  tide:  { name: 'Tide',  color: '#2fb7ff', deep: '#0a4a73', soft: '#c4ecff' },
  thorn: { name: 'Thorn', color: '#57d95e', deep: '#14541c', soft: '#d2f7cf' },
  star:  { name: 'Star',  color: '#c07bff', deep: '#4a1a78', soft: '#ecd9ff' },
};

// Inline SVG suit marks (no image files, no network).
export function suitMark(suit, size = 40) {
  const c = SUITS[suit].color;
  const paths = {
    flame: 'M32 4 C38 16 48 22 48 36 a16 16 0 1 1 -32 0 C16 26 22 20 26 12 C28 18 31 20 33 21 C31 14 31 9 32 4 Z',
    tide:  'M32 4 C32 4 14 28 14 40 a18 18 0 1 0 36 0 C50 28 32 4 32 4 Z',
    thorn: 'M50 10 C30 12 14 24 12 46 C12 50 14 52 18 52 C38 50 50 32 50 10 Z M16 50 C24 36 34 24 46 16',
    star:  'M32 4 L39 24 L60 25 L43 38 L49 58 L32 46 L15 58 L21 38 L4 25 L25 24 Z',
  };
  const fill = suit === 'thorn' ? `fill="${c}" stroke="${c}" stroke-width="3" stroke-linejoin="round"` : `fill="${c}"`;
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><path d="${paths[suit]}" ${fill}/></svg>`;
}

// kind: 'creature' | 'spell'. kw: guard (must be attacked first), rush (attacks at once).
// fx: battlecry / spell effect — damage, heal, draw, buff, sweep (all enemy creatures), ember.
export const CARD_POOL = [
  // ---- Flame: fast, aggressive ----
  { id: 'cinder-imp',   name: 'Cinder Imp',    suit: 'flame', cost: 1, kind: 'creature', atk: 2, hp: 1, kw: ['rush'],  text: 'Rush.' },
  { id: 'ember-hound',  name: 'Ember Hound',   suit: 'flame', cost: 2, kind: 'creature', atk: 3, hp: 2, kw: [],        text: 'It fetches burning sticks.' },
  { id: 'pyre-knight',  name: 'Pyre Knight',   suit: 'flame', cost: 4, kind: 'creature', atk: 4, hp: 4, kw: [],        text: 'Sworn to the last bonfire.' },
  { id: 'ashwing',      name: 'Ashwing Drake', suit: 'flame', cost: 6, kind: 'creature', atk: 6, hp: 5, kw: ['rush'],  text: 'Rush.' },
  { id: 'kindle-bolt',  name: 'Kindle Bolt',   suit: 'flame', cost: 2, kind: 'spell', fx: { do: 'damage', n: 3, target: 'any' }, text: 'Deal 3 damage.' },
  { id: 'wildfire',     name: 'Wildfire',      suit: 'flame', cost: 5, kind: 'spell', fx: { do: 'sweep', n: 2 }, text: 'Deal 2 damage to all enemy creatures.' },
  // ---- Tide: draw and endurance ----
  { id: 'mist-sprite',  name: 'Mist Sprite',   suit: 'tide', cost: 1, kind: 'creature', atk: 1, hp: 2, kw: [], fx: { do: 'draw', n: 1 }, text: 'Draw 1 when played.' },
  { id: 'coral-guard',  name: 'Coral Guardian',suit: 'tide', cost: 3, kind: 'creature', atk: 2, hp: 5, kw: ['guard'], text: 'Guard.' },
  { id: 'tide-serpent', name: 'Tide Serpent',  suit: 'tide', cost: 5, kind: 'creature', atk: 5, hp: 6, kw: [], text: 'The harbour bell tolls for it.' },
  { id: 'rain',         name: 'Renewing Rain', suit: 'tide', cost: 2, kind: 'spell', fx: { do: 'heal', n: 5 }, text: 'Restore 5 life.' },
  { id: 'deep-current', name: 'Deep Current',  suit: 'tide', cost: 3, kind: 'spell', fx: { do: 'draw', n: 2 }, text: 'Draw 2 cards.' },
  // ---- Thorn: walls and growth ----
  { id: 'bramble-cub',  name: 'Bramble Cub',   suit: 'thorn', cost: 1, kind: 'creature', atk: 1, hp: 3, kw: ['guard'], text: 'Guard.' },
  { id: 'thorn-archer', name: 'Thorn Archer',  suit: 'thorn', cost: 3, kind: 'creature', atk: 3, hp: 3, kw: [], fx: { do: 'damage', n: 1, target: 'any' }, text: 'Deal 1 when played.' },
  { id: 'oakheart',     name: 'Ancient Oakheart', suit: 'thorn', cost: 7, kind: 'creature', atk: 6, hp: 9, kw: ['guard'], text: 'Guard.' },
  { id: 'root-snare',   name: 'Root Snare',    suit: 'thorn', cost: 2, kind: 'spell', fx: { do: 'damage', n: 2, target: 'creature' }, text: 'Deal 2 damage to a creature.' },
  { id: 'verdant',      name: 'Verdant Blessing', suit: 'thorn', cost: 2, kind: 'spell', fx: { do: 'buff', atk: 2, hp: 3, target: 'friendly' }, text: 'Give a friendly creature +2/+3.' },
  // ---- Star: bursts and second chances ----
  { id: 'star-adept',   name: 'Starlight Adept', suit: 'star', cost: 2, kind: 'creature', atk: 2, hp: 3, kw: [], fx: { do: 'heal', n: 2 }, text: 'Heal 2 when played.' },
  { id: 'comet-rider',  name: 'Comet Rider',   suit: 'star', cost: 4, kind: 'creature', atk: 5, hp: 3, kw: ['rush'], text: 'Rush.' },
  { id: 'celestial',    name: 'Celestial Warden', suit: 'star', cost: 5, kind: 'creature', atk: 4, hp: 7, kw: ['guard'], text: 'Guard.' },
  { id: 'falling-star', name: 'Falling Star',  suit: 'star', cost: 4, kind: 'spell', fx: { do: 'damage', n: 5, target: 'any' }, text: 'Deal 5 damage.' },
  { id: 'second-dawn',  name: 'Second Dawn',   suit: 'star', cost: 1, kind: 'spell', fx: { do: 'ember', n: 2 }, text: 'Gain 2 Ember this turn.' },
];

export const cardById = (id) => CARD_POOL.find((c) => c.id === id);

// Both duelists draw from the same pool; Vex leans Flame/Star, you lean balanced.
export const DECK_YOU = [
  'cinder-imp', 'cinder-imp', 'mist-sprite', 'bramble-cub', 'ember-hound', 'star-adept',
  'kindle-bolt', 'kindle-bolt', 'rain', 'coral-guard', 'thorn-archer', 'deep-current',
  'verdant', 'root-snare', 'pyre-knight', 'comet-rider', 'falling-star', 'tide-serpent',
  'celestial', 'wildfire', 'ashwing', 'oakheart', 'second-dawn', 'ember-hound',
];
export const DECK_VEX = [
  'cinder-imp', 'cinder-imp', 'ember-hound', 'ember-hound', 'star-adept', 'bramble-cub',
  'kindle-bolt', 'kindle-bolt', 'second-dawn', 'thorn-archer', 'coral-guard', 'root-snare',
  'pyre-knight', 'comet-rider', 'comet-rider', 'falling-star', 'falling-star', 'tide-serpent',
  'celestial', 'wildfire', 'ashwing', 'oakheart', 'mist-sprite', 'verdant',
];
