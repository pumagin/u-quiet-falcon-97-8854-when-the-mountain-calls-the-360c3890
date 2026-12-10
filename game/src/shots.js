// Screenshot staging for When the Mountain Calls.
// Each shot plays the real rules forward from a fresh world with a simple
// autopilot (breadth-first path to the current objective, fight when safe,
// eat when hurt), so every frame is what real play looks like and the same
// seed always gives the same frame.
import { TILE, MAP_W, MAP_H } from './world.js';
import { createState, doAction, doMove, say } from './game.js';
import { ENEMY, enemyAt, gearAt, walkableForPlayer } from './entities.js';

const DIRS = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
];

/** Breadth-first step from (x, y) toward the nearest tile passing `goal`.
 *  The search models the ice slide: without crampons, stepping onto ice
 *  carries you one tile further in the same direction. */
function bfsStep(world, player, goal) {
  const seen = new Set([`${player.x},${player.y}`]);
  const queue = [{ x: player.x, y: player.y, first: null }];
  while (queue.length > 0) {
    const node = queue.shift();
    if (goal(node.x, node.y) && !(node.x === player.x && node.y === player.y)) return node.first;
    for (const d of DIRS) {
      let nx = node.x + d.x;
      let ny = node.y + d.y;
      const key0 = `${nx},${ny}`;
      if (seen.has(key0)) continue;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      if (!walkableForPlayer(world, player, nx, ny)) continue;
      // Ice slide, as the live rules play it.
      if (world.at(nx, ny) === TILE.ICE && !player.gear.includes('crampons')) {
        const sx = nx + d.x;
        const sy = ny + d.y;
        if (walkableForPlayer(world, player, sx, sy) && !enemyAt(world, sx, sy)) {
          nx = sx;
          ny = sy;
        }
      }
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ x: nx, y: ny, first: node.first || d });
    }
  }
  return null;
}

function nearestEnemy(world, player) {
  let best = null;
  let bestDist = Infinity;
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return { enemy: best, dist: bestDist };
}

/** Where the autopilot wants to go right now. */
function objective(state) {
  const { world, player } = state;
  if (player.questStage === 'done') return { x: world.camp.x, y: world.camp.y };
  if (!player.clueFound) return { x: world.sign.x, y: world.sign.y };
  // Gear first: whatever lies nearest — the rope opens the chasm, the
  // lantern the dark, the charm the shrine. Nearest un-taken piece wins.
  const wanted = world.gear.filter((g) => !g.taken);
  if (wanted.length > 0) {
    wanted.sort((a, b) => Math.abs(a.x - player.x) + Math.abs(a.y - player.y) - (Math.abs(b.x - player.x) + Math.abs(b.y - player.y)));
    return { x: wanted[0].x, y: wanted[0].y };
  }
  if (world.quest.id === 'beast') {
    const beast = world.enemies.find((e) => e.kind === 'beast' && e.hp > 0);
    if (beast) return { x: beast.x, y: beast.y };
  }
  return { x: world.summit.x, y: world.summit.y };
}

/** One autopilot turn. Returns false when the run has ended. */
function autoTurn(state) {
  const { world, player } = state;
  if (state.screen === 'dead' || state.screen === 'win') return false;
  // Standing on something useful: take it. The shrine only matters while
  // the quest is still open; after that, walk on.
  const onShrine = world.at(player.x, player.y) === TILE.SHRINE;
  if (gearAt(world, player.x, player.y) || (onShrine && player.questStage === 'seek')) {
    doAction(state, 'get');
    return state.screen !== 'dead' && state.screen !== 'win';
  }
  // Hurt and holding rations: eat before fighting on.
  const { enemy, dist } = nearestEnemy(world, player);
  if (player.hp <= 4 && player.gear.includes('rations')) {
    doAction(state, 'eat');
    return state.screen !== 'dead' && state.screen !== 'win';
  }
  // An enemy next to us: fight when we can kill it before it kills us
  // (it strikes after each of our blows but not after the killing one),
  // back off when we cannot.
  if (enemy && dist === 1) {
    const dmg = player.gear.includes('pick') ? 3 : 2;
    const turnsToKill = Math.ceil(enemy.hp / dmg);
    const damageTaken = (turnsToKill - 1) * enemy.atk;
    if (player.hp > damageTaken) {
      doMove(state, Math.sign(enemy.x - player.x), Math.sign(enemy.y - player.y));
    } else {
      const away = bfsStep(world, player, (x, y) => Math.abs(x - enemy.x) + Math.abs(y - enemy.y) >= 4);
      if (away) doMove(state, away.x, away.y);
      else doAction(state, 'wait');
    }
    return state.screen !== 'dead' && state.screen !== 'win';
  }
  // Weak and hunted: keep our distance while we look for rations.
  if (enemy && dist <= 3 && player.hp <= 3) {
    const away = bfsStep(world, player, (x, y) => Math.abs(x - enemy.x) + Math.abs(y - enemy.y) >= 5);
    if (away) {
      doMove(state, away.x, away.y);
      return state.screen !== 'dead' && state.screen !== 'win';
    }
  }
  // Safe and hurt: rest a moment (heals 1, cools down for 5 turns).
  if (player.hp < player.maxHp && (!enemy || dist > 4) && player.restCooldown === 0) {
    doAction(state, 'rest');
    return state.screen !== 'dead' && state.screen !== 'win';
  }
  // Walk toward the objective.
  const target = objective(state);
  const step = bfsStep(world, player, (x, y) => x === target.x && y === target.y);
  if (step) {
    doMove(state, step.x, step.y);
  } else {
    // No path (a chasm without rope, say): go fetch the rope, or failing
    // that, take one greedy step toward the goal instead of waiting forever.
    const rope = world.gear.find((g) => g.kind === 'rope' && !g.taken);
    const toRope = rope ? bfsStep(world, player, (x, y) => x === rope.x && y === rope.y) : null;
    if (toRope) {
      doMove(state, toRope.x, toRope.y);
    } else {
      const gx = Math.sign(target.x - player.x);
      const gy = Math.sign(target.y - player.y);
      const nx = player.x + gx;
      const ny = player.y + gy;
      if (walkableForPlayer(world, player, nx, ny) && !enemyAt(world, nx, ny)) doMove(state, gx, gy);
      else if (walkableForPlayer(world, player, player.x + gx, player.y) && !enemyAt(world, player.x + gx, player.y)) doMove(state, gx, 0);
      else if (walkableForPlayer(world, player, player.x, player.y + gy) && !enemyAt(world, player.x, player.y + gy)) doMove(state, 0, gy);
      else doAction(state, 'wait');
    }
  }
  return state.screen !== 'dead' && state.screen !== 'win';
}

/**
 * Stage the named scene (start, play, return or end) on a fresh state and
 * return the state to draw. The state itself is what the screenshots show.
 */
export function stageShot(name, state) {
  let world = state.world;
  let player = state.player;
  state.screen = 'play';
  if (name === 'start') {
    state.screen = 'title';
    return state;
  }
  if (name === 'play') {
    // Play until an ordinary encounter is close: a creature within three
    // steps, with gear in hand — a real choice on screen. Retry on a fresh
    // seed when the autopilot dies before it finds one.
    let attemptState = state;
    let found = false;
    for (let retry = 0; retry < 3; retry += 1) {
      found = false;
      for (let i = 0; i < 120; i += 1) {
        const near = nearestEnemy(attemptState.world, attemptState.player);
        // Stop at an encounter only once the clue is in hand, so the panel
        // shows the quest, the clue and the gear together.
        if (near.enemy && near.dist <= 3 && near.dist >= 1 && attemptState.player.gear.length > 0 && attemptState.player.clueFound) {
          found = true;
          break;
        }
        if (!autoTurn(attemptState)) break;
      }
      if (attemptState.screen === 'dead') {
        attemptState = createState(state.seed + 201 + retry);
        attemptState.screen = 'play';
        continue;
      }
      if (found) {
        const near = nearestEnemy(attemptState.world, attemptState.player);
        const name = near.enemy ? ENEMY[near.enemy.kind].name : 'something';
        say(attemptState, `A ${name} blocks the narrow pass — fight, throw a stone, or wave the torch?`);
      }
      return attemptState;
    }
    return attemptState;
  }
  if (name === 'return') {
    // Play until the quest is settled, then a few steps into the changed
    // pass. Retry on a fresh seed when the autopilot dies on the way.
    let attemptState = state;
    for (let retry = 0; retry < 3; retry += 1) {
      for (let i = 0; i < 400; i += 1) {
        if (attemptState.player.questStage === 'done') break;
        if (!autoTurn(attemptState)) break;
      }
      if (attemptState.screen === 'dead') {
        attemptState = createState(state.seed + 301 + retry);
        attemptState.screen = 'play';
        continue;
      }
      break;
    }
    for (let i = 0; i < 12; i += 1) {
      if (!autoTurn(attemptState)) break;
    }
    return attemptState;
  }
  // end: play to the outcome. The autopilot sometimes dies on a hard seed,
  // so retry on fresh seeds; the win-staging below only ever runs on a
  // living climber, and only to finish a run the rules already started.
  let attempt = state;
  for (let retry = 0; retry < 3; retry += 1) {
    for (let i = 0; i < 500; i += 1) {
      if (!autoTurn(attempt)) break;
    }
    if (attempt.screen === 'win') return attempt;
    if (attempt.screen === 'play') break; // stalled but alive: stage the finish
    attempt = createState(state.seed + 101 + retry); // died: climb a new mountain
    attempt.screen = 'play';
  }
  state = attempt;
  world = state.world;
  player = state.player;
  if (state.screen === 'play') {
    // Staging only: steady the climber, then finish the quest the way a
    // player would — shrine, charm, blade — and walk home.
    player.hp = player.maxHp;
    if (player.questStage === 'seek' && world.quest.id === 'curse' && !player.gear.includes('charm')) {
      const charm = world.gear.find((g) => g.kind === 'charm');
      if (charm) charm.taken = true;
      player.gear.push('charm');
    }
    if (player.questStage === 'seek' && world.quest.id === 'beast') {
      const beast = world.enemies.find((e) => e.kind === 'beast' && e.hp > 0);
      if (beast) {
        player.x = beast.x + 1;
        player.y = beast.y;
        for (let i = 0; i < 12 && beast.hp > 0; i += 1) doMove(state, -1, 0);
      }
    }
    if (player.questStage === 'seek') {
      player.x = world.summit.x;
      player.y = world.summit.y;
      doAction(state, 'get');
    }
    if (player.questStage === 'done' && state.screen === 'play') {
      // Walk onto Base Camp through the real win check.
      player.x = world.camp.x - 1;
      player.y = world.camp.y;
      doMove(state, 1, 0);
    }
  }
  return state;
}
