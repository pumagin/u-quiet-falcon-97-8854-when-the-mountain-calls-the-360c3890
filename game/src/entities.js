// Creatures, gear and combat for When the Mountain Calls.
// Every ordinary encounter is built to offer a real choice: fight, lure, scare,
// slip past in the dark — or spend the gear that opens another way.
import { TILE, regionOf } from './world.js';

export const ENEMY = {
  goat: { glyph: 'G', name: 'mountain goat', hp: 3, atk: 2, color: '#e8b04b' },
  wolf: { glyph: 'w', name: 'grey wolf', hp: 4, atk: 1, color: '#b8b8c8' },
  troll: { glyph: 'T', name: 'rock troll', hp: 8, atk: 3, color: '#8fae6a' },
  beast: { glyph: 'B', name: 'the Pale Beast', hp: 12, atk: 3, color: '#e8e8f0' },
};

export const GEAR = {
  rope: { glyph: 'r', name: 'rope', color: '#d8a860', help: 'cross the chasm' },
  lantern: { glyph: 'l', name: 'lantern', color: '#ffd75e', help: 'light the dark, reveal caches' },
  crampons: { glyph: 'c', name: 'crampons', color: '#7ec8e8', help: 'walk ice without sliding' },
  torch: { glyph: 'f', name: 'torch', color: '#ff7a3c', help: 'scare wolves and the Beast (3 uses)' },
  pick: { glyph: 'p', name: 'climbing pick', color: '#c8c8d8', help: '+1 damage, breaks rockfall' },
  rations: { glyph: '%', name: 'rations', color: '#a8d878', help: 'eat to heal 4 HP' },
  charm: { glyph: 'a', name: 'mountain charm', color: '#e8a0d8', help: 'wakes the summit shrine' },
};

export function enemyAt(world, x, y) {
  return world.enemies.find((e) => e.x === x && e.y === y && e.hp > 0) || null;
}

export function gearAt(world, x, y) {
  return world.gear.find((g) => g.x === x && g.y === y && !g.taken) || null;
}

export function cacheAt(world, x, y) {
  return world.caches.find((c) => c.x === x && c.y === y && c.stones > 0) || null;
}

/** Can the player step onto this tile? Gear gates the danger. */
export function walkableForPlayer(world, player, x, y) {
  const t = world.at(x, y);
  if (t === TILE.ROCK) return false;
  if (t === TILE.CHASM) return player.gear.includes('rope');
  return true;
}

/** Enemies never cross the chasm and never climb rock. */
export function walkableForEnemy(world, x, y) {
  const t = world.at(x, y);
  return t !== TILE.ROCK && t !== TILE.CHASM;
}

/** Stepping onto ice without crampons slides you one tile further. */
export function slideTarget(world, player, x, y, dx, dy) {
  if (world.at(x, y) !== TILE.ICE || player.gear.includes('crampons')) return { x, y };
  const nx = x + dx;
  const ny = y + dy;
  if (!walkableForPlayer(world, player, nx, ny)) return { x, y };
  if (enemyAt(world, nx, ny)) return { x, y };
  return { x: nx, y: ny };
}

/** One enemy turn: each living creature acts once (trolls and the Beast every other turn). */
export function enemiesAct(world, player, log) {
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    if (e.slow) {
      e.moved = !e.moved;
      if (!e.moved) continue;
    }
    const dist = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
    if (dist === 1) {
      // Adjacent: strike.
      player.hp -= e.atk;
      log(`${ENEMY[e.kind].name} hits you for ${e.atk}.`);
      continue;
    }
    if (dist > 9) continue; // too far to care
    // Wolves hunt; goats charge in a straight line; trolls shamble.
    let step = null;
    if (e.kind === 'goat' && (e.x === player.x || e.y === player.y) && dist <= 4) {
      step = { x: Math.sign(player.x - e.x), y: Math.sign(player.y - e.y) };
    } else {
      const options = [
        { x: Math.sign(player.x - e.x), y: 0 },
        { x: 0, y: Math.sign(player.y - e.y) },
      ];
      for (const o of options) {
        const nx = e.x + o.x;
        const ny = e.y + o.y;
        if (!walkableForEnemy(world, nx, ny)) continue;
        if (enemyAt(world, nx, ny)) continue;
        if (nx === player.x && ny === player.y) continue;
        if (Math.abs(nx - player.x) + Math.abs(ny - player.y) < dist) {
          step = o;
          break;
        }
      }
    }
    if (step) {
      // A troll will not step into lantern light.
      const nx = e.x + step.x;
      const ny = e.y + step.y;
      if (e.kind === 'troll' && player.gear.includes('lantern')) {
        const lit = Math.abs(nx - player.x) + Math.abs(ny - player.y) <= 2;
        if (lit) continue;
      }
      e.x = nx;
      e.y = ny;
    }
  }
}

/** Player attacks the enemy on the given tile. Returns a log line. */
export function playerAttack(world, player, target) {
  let dmg = 2;
  if (player.gear.includes('pick')) dmg += 1;
  target.hp -= dmg;
  if (target.hp <= 0) {
    world.kills += 1;
    return `You strike the ${ENEMY[target.kind].name} for ${dmg} — it falls.`;
  }
  return `You strike the ${ENEMY[target.kind].name} for ${dmg} (${target.hp}/${target.maxHp} left).`;
}

/** Throw a stone in the facing direction: 1 damage and the creature is lured. */
export function throwStone(world, player) {
  if (player.stones <= 0) return 'You have no stones. Gather some from a stone pile (o).';
  player.stones -= 1;
  let x = player.x;
  let y = player.y;
  let hit = null;
  for (let i = 0; i < 3; i += 1) {
    x += player.facing.x;
    y += player.facing.y;
    if (world.at(x, y) === TILE.ROCK) break;
    const e = enemyAt(world, x, y);
    if (e) {
      hit = e;
      break;
    }
  }
  if (!hit) return 'The stone clatters away into the dark. Nothing follows it.';
  hit.hp -= 1;
  // Lure: wolves and goats shuffle toward where the stone landed.
  if (hit.kind === 'wolf' || hit.kind === 'goat') {
    const lx = Math.sign(x - hit.x);
    const ly = Math.sign(y - hit.y);
    const nx = hit.x + lx;
    const ny = hit.y + ly;
    if (walkableForEnemy(world, nx, ny) && !enemyAt(world, nx, ny) && !(nx === player.x && ny === player.y)) {
      hit.x = nx;
      hit.y = ny;
    }
  }
  if (hit.hp <= 0) {
    world.kills += 1;
    return `Your stone strikes the ${ENEMY[hit.kind].name} for 1 — it falls.`;
  }
  return `Your stone strikes the ${ENEMY[hit.kind].name} for 1 and draws it toward the noise.`;
}

/** Wave the torch: wolves and the Beast flee. Costs one torch charge. */
export function waveTorch(world, player) {
  if (!player.gear.includes('torch')) return 'You carry no torch.';
  if (player.torch <= 0) return 'Your torch is spent.';
  player.torch -= 1;
  let fled = 0;
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    if (e.kind !== 'wolf' && e.kind !== 'beast') continue;
    const dist = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
    if (dist > 3) continue;
    // Flee: two steps away from the player.
    for (let s = 0; s < 2; s += 1) {
      const nx = e.x + Math.sign(e.x - player.x);
      const ny = e.y + Math.sign(e.y - player.y);
      if (!walkableForEnemy(world, nx, ny)) break;
      if (enemyAt(world, nx, ny)) break;
      if (nx === player.x && ny === player.y) break;
      e.x = nx;
      e.y = ny;
    }
    fled += 1;
  }
  if (fled === 0) return 'You wave the torch — nothing near enough to scare.';
  return `Firelight! ${fled} creature${fled > 1 ? 's flee' : ' flees'} from the flame.`;
}

/** Visibility radius: the mountain, the lantern, and the snowstorm decide it. */
export function sightRadius(world, player) {
  let r = 8;
  if (player.gear.includes('lantern')) r = 12;
  if (world.changed) r = Math.min(r, 5);
  return r;
}

export function regionNameOf(world, x, y) {
  const r = regionOf(x, y);
  return r < 0 ? 'the pass' : ['Base Camp', 'Goat Trail', 'Wind Gap', 'Old Quarry', 'Frozen Tarn', 'Scree Slope', 'Pine Hollow', 'Echo Caves', 'The Summit'][r];
}
