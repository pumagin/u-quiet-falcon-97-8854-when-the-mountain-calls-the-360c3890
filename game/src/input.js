// Keyboard input for When the Mountain Calls.
// Arrows, WASD and vi keys move; every other key is one action a turn.
export const KEYS = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  w: { dx: 0, dy: -1 },
  s: { dx: 0, dy: 1 },
  a: { dx: -1, dy: 0 },
  d: { dx: 1, dy: 0 },
  k: { dx: 0, dy: -1 },
  j: { dx: 0, dy: 1 },
  h: { dx: -1, dy: 0 },
  l: { dx: 1, dy: 0 },
  y: { dx: -1, dy: -1 },
  u: { dx: 1, dy: -1 },
  b: { dx: -1, dy: 1 },
  n: { dx: 1, dy: 1 },
};

export const ACTIONS = {
  '.': 'wait',
  g: 'get',
  G: 'get',
  e: 'eat',
  E: 'eat',
  t: 'throw',
  T: 'throw',
  f: 'torch',
  F: 'torch',
  r: 'rest',
  R: 'rest',
  x: 'examine',
  X: 'examine',
  q: 'quit',
  Q: 'quit',
};

/** Translate a KeyboardEvent key into {move} or {action}, or null. */
export function keyToCommand(key) {
  if (key in KEYS) return { move: KEYS[key] };
  if (key in ACTIONS) return { action: ACTIONS[key] };
  return null;
}
