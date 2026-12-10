// World generation for When the Mountain Calls.
// A seeded mountain pass of nine connected regions (3x3). One seed sets exactly one
// quest (relic / curse / beast), one true clue, gear that gates danger, and a pass
// that changes behind the player once the quest is settled.
import { makeRng, pick, randInt, shuffle } from './rng.js';

export const TILE = {
  ROCK: '#',
  TRAIL: '.',
  ICE: '~',
  SCREE: '^',
  SNOW: '*',
  CHASM: '=',
  SHRINE: 'S',
  CAIRN: 'n',
  CAMP: 'C',
  SIGN: '?',
  CACHE: 'o',
  GATE: '+',
};

export const REGION_W = 26;
export const REGION_H = 11;
export const GAP = 3;
export const MAP_W = 3 * REGION_W + 2 * GAP; // 84
export const MAP_H = 3 * REGION_H + 2 * GAP; // 39

export const QUESTS = {
  relic: {
    id: 'relic',
    name: 'Recover the Sun Disc',
    brief: 'The Sun Disc sleeps at the summit shrine. Carry it back to base camp.',
    clue: '“Where the wind has no voice, the Disc keeps its light.”',
    targetName: 'the Sun Disc',
  },
  curse: {
    id: 'curse',
    name: 'Break the White Curse',
    brief: 'Find the mountain charm, then break the curse at the summit shrine.',
    clue: '“Only a charm warmed by a living hand wakes the shrine.”',
    targetName: 'the cursed shrine',
  },
  beast: {
    id: 'beast',
    name: 'Drive Out the Pale Beast',
    brief: 'The Pale Beast lairs at the summit. Drive it out — blade or torch.',
    clue: '“The Beast fears fire more than steel, and steel more than noise.”',
    targetName: 'the Pale Beast',
  },
};

const REGION_NAMES = [
  'Base Camp', 'Goat Trail', 'Wind Gap',
  'Old Quarry', 'Frozen Tarn', 'Scree Slope',
  'Pine Hollow', 'Echo Caves', 'The Summit',
];

/** Region index (0-8) for a map position, or -1 in a gap/corridor. */
export function regionOf(x, y) {
  const col = Math.floor(x / (REGION_W + GAP));
  const row = Math.floor(y / (REGION_H + GAP));
  if (col < 0 || col > 2 || row < 0 || row > 2) return -1;
  const lx = x - col * (REGION_W + GAP);
  const ly = y - row * (REGION_H + GAP);
  if (lx >= REGION_W || ly >= REGION_H) return -1;
  return row * 3 + col;
}

export function regionName(i) {
  return REGION_NAMES[i] || 'the pass';
}

/** Centre tile of a region. */
export function regionCentre(i) {
  const col = i % 3;
  const row = Math.floor(i / 3);
  return {
    x: col * (REGION_W + GAP) + Math.floor(REGION_W / 2),
    y: row * (REGION_H + GAP) + Math.floor(REGION_H / 2),
  };
}

/**
 * Build a fresh world for a seed. Returns the mutable world object the game
 * loop and the screenshot autopilot both play on.
 */
export function buildWorld(seed) {
  const rng = makeRng(seed);
  const tiles = [];
  for (let y = 0; y < MAP_H; y += 1) {
    tiles.push(new Array(MAP_W).fill(TILE.ROCK));
  }

  // Carve each region's floor.
  for (let r = 0; r < 9; r += 1) {
    const c = regionCentre(r);
    const x0 = c.x - Math.floor(REGION_W / 2) + 1;
    const y0 = c.y - Math.floor(REGION_H / 2) + 1;
    for (let y = y0; y < y0 + REGION_H - 2; y += 1) {
      for (let x = x0; x < x0 + REGION_W - 2; x += 1) {
        tiles[y][x] = TILE.TRAIL;
      }
    }
  }

  // Corridors between neighbouring regions (right and down neighbours).
  const corridors = [];
  const carveCorridor = (x0, y0, x1, y1) => {
    let x = x0;
    let y = y0;
    while (x !== x1) {
      tiles[y][x] = TILE.TRAIL;
      x += Math.sign(x1 - x);
    }
    while (y !== y1) {
      tiles[y][x] = TILE.TRAIL;
      y += Math.sign(y1 - y);
    }
    tiles[y][x] = TILE.TRAIL;
  };
  for (let r = 0; r < 9; r += 1) {
    const c = regionCentre(r);
    if (r % 3 < 2) {
      const n = regionCentre(r + 1);
      carveCorridor(c.x + Math.floor(REGION_W / 2) - 1, c.y, n.x - Math.floor(REGION_W / 2) + 1, n.y);
      corridors.push({ from: r, to: r + 1, x: c.x + Math.floor(REGION_W / 2) + 1, y: c.y, horizontal: true });
    }
    if (r < 6) {
      const n = regionCentre(r + 3);
      carveCorridor(c.x, c.y + Math.floor(REGION_H / 2) - 1, n.x, n.y - Math.floor(REGION_H / 2) + 1);
      corridors.push({ from: r, to: r + 3, x: c.x, y: c.y + Math.floor(REGION_H / 2) + 1, horizontal: false });
    }
  }

  const at = (x, y) => (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H ? TILE.ROCK : tiles[y][x]);
  const set = (x, y, t) => {
    if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) tiles[y][x] = t;
  };
  const freeFloor = (region, avoid) => {
    for (let tries = 0; tries < 200; tries += 1) {
      const c = regionCentre(region);
      const x = c.x - Math.floor(REGION_W / 2) + 2 + randInt(rng, 0, REGION_W - 5);
      const y = c.y - Math.floor(REGION_H / 2) + 2 + randInt(rng, 0, REGION_H - 5);
      if (tiles[y][x] !== TILE.TRAIL) continue;
      if (avoid && avoid.some((p) => p.x === x && p.y === y)) continue;
      return { x, y };
    }
    return null;
  };

  // Scatter terrain inside regions: ice, scree, snowdrifts.
  for (let r = 0; r < 9; r += 1) {
    const c = regionCentre(r);
    const x0 = c.x - Math.floor(REGION_W / 2) + 2;
    const y0 = c.y - Math.floor(REGION_H / 2) + 2;
    const patches = 2 + randInt(rng, 0, 2);
    for (let p = 0; p < patches; p += 1) {
      const kind = pick(rng, [TILE.ICE, TILE.SCREE, TILE.SNOW]);
      const px = x0 + randInt(rng, 0, REGION_W - 6);
      const py = y0 + randInt(rng, 0, REGION_H - 6);
      const w = 2 + randInt(rng, 0, 3);
      const h = 1 + randInt(rng, 0, 2);
      for (let y = py; y < py + h; y += 1) {
        for (let x = px; x < px + w; x += 1) {
          if (tiles[y][x] === TILE.TRAIL) tiles[y][x] = kind;
        }
      }
    }
  }

  // A chasm cuts across two regions; only a rope gets you over it.
  const chasmRegions = shuffle(rng, [3, 4, 5, 6]).slice(0, 2);
  const chasmTiles = [];
  for (const r of chasmRegions) {
    const c = regionCentre(r);
    const x = c.x + randInt(rng, -6, 6);
    const y0 = c.y - Math.floor(REGION_H / 2) + 2;
    for (let y = y0; y < y0 + REGION_H - 4; y += 1) {
      if (tiles[y][x] === TILE.TRAIL) {
        tiles[y][x] = TILE.CHASM;
        chasmTiles.push({ x, y });
      }
    }
  }

  // Base camp and summit shrine.
  const camp = regionCentre(0);
  set(camp.x, camp.y, TILE.CAMP);
  const summit = regionCentre(8);
  set(summit.x, summit.y, TILE.SHRINE);

  // The quest: one per seed.
  const questId = pick(rng, ['relic', 'curse', 'beast']);
  const quest = QUESTS[questId];

  // True clue: a signpost in region 2 (Wind Gap).
  const sign = freeFloor(2, [camp, summit]);
  set(sign.x, sign.y, TILE.SIGN);

  // Gear, each placed where its danger waits.
  const gearSpots = [];
  const placeGear = (kind, region) => {
    const p = freeFloor(region, [camp, summit, sign, ...gearSpots]);
    if (!p) return null;
    gearSpots.push(p);
    return { kind, x: p.x, y: p.y, taken: false };
  };
  const gear = [
    placeGear('rope', 1),
    placeGear('lantern', 3),
    placeGear('crampons', 4),
    placeGear('torch', 5),
    placeGear('pick', 7),
    placeGear('rations', 2),
    placeGear('rations', 6),
  ].filter(Boolean);
  if (questId === 'curse') gear.push(placeGear('charm', 6));

  // Hidden caches: stone piles the lantern reveals.
  const caches = [];
  for (let i = 0; i < 3; i += 1) {
    const p = freeFloor(randInt(rng, 1, 7), [camp, summit, sign, ...gearSpots]);
    if (!p) continue;
    set(p.x, p.y, TILE.CACHE);
    caches.push({ x: p.x, y: p.y, stones: 3, hidden: true });
  }

  // Cairns: quiet markers, nothing more.
  for (let i = 0; i < 4; i += 1) {
    const p = freeFloor(randInt(rng, 0, 8), [camp, summit, sign, ...gearSpots]);
    if (p) set(p.x, p.y, TILE.CAIRN);
  }

  // Enemies, by region: goats low, wolves mid, trolls high.
  const enemies = [];
  const placeEnemy = (kind, region, hp, atk) => {
    const p = freeFloor(region, [camp, summit, sign, ...gearSpots, ...enemies]);
    if (!p) return;
    enemies.push({ kind, x: p.x, y: p.y, hp, maxHp: hp, atk, slow: kind === 'troll' || kind === 'beast', moved: false });
  };
  placeEnemy('goat', 1, 3, 2);
  placeEnemy('goat', 2, 3, 2);
  placeEnemy('goat', 3, 3, 2);
  placeEnemy('wolf', 4, 4, 1);
  placeEnemy('wolf', 5, 4, 1);
  placeEnemy('wolf', 6, 4, 1);
  placeEnemy('troll', 7, 8, 3);
  placeEnemy('troll', 8, 8, 3);
  if (questId === 'beast') {
    const p = { x: summit.x + 1, y: summit.y };
    enemies.push({ kind: 'beast', x: p.x, y: p.y, hp: 12, maxHp: 12, atk: 3, slow: true, moved: false });
  }

  return {
    seed,
    tiles,
    at,
    set,
    quest,
    sign,
    gear,
    caches,
    enemies,
    corridors,
    chasmTiles,
    camp,
    summit,
    changed: false, // the pass has not changed yet
    changeLog: '',
    turns: 0,
    kills: 0,
  };
}

/**
 * The mountain answers the finished quest: rockfall seals one old corridor,
 * a goat-track shortcut opens elsewhere, and a snowstorm closes in.
 * Called once, the moment the quest is settled.
 */
export function changePass(world, rng) {
  if (world.changed) return;
  world.changed = true;
  // Seal the first horizontal corridor with rockfall.
  const corridor = world.corridors.find((c) => c.horizontal) || world.corridors[0];
  const sealed = [];
  for (let i = 0; i < 3; i += 1) {
    const x = corridor.x + i;
    const y = corridor.y;
    if (world.at(x, y) === TILE.TRAIL) {
      world.set(x, y, TILE.ROCK);
      sealed.push({ x, y });
    }
  }
  // Open a goat-track: carve a fresh diagonal trail between two regions.
  const track = [];
  let x = world.camp.x + 10;
  let y = world.camp.y + 8;
  for (let i = 0; i < 14; i += 1) {
    if (world.at(x, y) === TILE.ROCK) {
      world.set(x, y, TILE.TRAIL);
      track.push({ x, y });
    }
    x += 1;
    if (i % 3 === 2) y += 1;
  }
  // Snowstorm: fresh snowdrifts across the high regions.
  for (let r = 6; r < 9; r += 1) {
    const c = regionCentre(r);
    for (let i = 0; i < 6; i += 1) {
      const sx = c.x - 10 + randInt(rng, 0, 20);
      const sy = c.y - 4 + randInt(rng, 0, 8);
      if (world.at(sx, sy) === TILE.TRAIL) world.set(sx, sy, TILE.SNOW);
    }
  }
  world.changeLog = 'The mountain answers — rockfall seals the old pass, a goat-track opens, snow closes in.';
  world.sealed = sealed;
  world.track = track;
}
