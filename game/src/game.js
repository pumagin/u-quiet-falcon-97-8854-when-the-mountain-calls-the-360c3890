// Turn rules for When the Mountain Calls, shared by the live game and the
// screenshot autopilot: one keyboard turn at a time, the player acts, the
// mountain answers, and death ends the run.
import { buildWorld, changePass, TILE, regionOf } from './world.js';
import { makeRng } from './rng.js';
import { ENEMY, GEAR, cacheAt, enemyAt, enemiesAct, gearAt, playerAttack, slideTarget, throwStone, walkableForPlayer, waveTorch } from './entities.js';

export function newPlayer(world) {
  return {
    x: world.camp.x,
    y: world.camp.y,
    hp: 10,
    maxHp: 10,
    gear: [],
    stones: 0,
    torch: 0,
    facing: { x: 0, y: 1 },
    clueFound: false,
    questStage: 'seek', // seek -> done -> home (win at camp)
    restCooldown: 0,
    regionsSeen: new Set([0]),
  };
}

export function createState(seed) {
  const world = buildWorld(seed);
  const player = newPlayer(world);
  return {
    world,
    player,
    seed,
    screen: 'title',
    log: [`Seed ${seed}: ${world.quest.name}.`, 'Find the signpost (?) — the clue tells the truth.'],
  };
}

export function say(state, line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.shift();
}

export function settleQuest(state) {
  const { world, player } = state;
  if (player.questStage !== 'seek') return;
  player.questStage = 'done';
  changePass(world, makeRng(state.seed * 31 + 7));
  say(state, 'Quest settled! ' + world.changeLog);
  say(state, 'Now come home to Base Camp.');
}

function checkWin(state) {
  const { world, player } = state;
  if (player.questStage === 'done' && world.at(player.x, player.y) === TILE.CAMP) {
    state.screen = 'win';
    say(state, 'Home. The mountain lets you through.');
  }
}

export function endTurn(state) {
  const { world, player } = state;
  world.turns += 1;
  if (player.restCooldown > 0) player.restCooldown -= 1;
  enemiesAct(world, player, (line) => say(state, line));
  const r = regionOf(player.x, player.y);
  if (r >= 0) player.regionsSeen.add(r);
  if (player.hp <= 0) {
    player.hp = 0;
    state.screen = 'dead';
    say(state, 'You fall. The mountain keeps you.');
  }
}

function readSign(state) {
  const { world, player } = state;
  player.clueFound = true;
  say(state, `Signpost: ${world.quest.clue}`);
}

export function doMove(state, dx, dy) {
  const { world, player } = state;
  player.facing = { x: dx, y: dy };
  const nx = player.x + dx;
  const ny = player.y + dy;
  const target = enemyAt(world, nx, ny);
  if (target) {
    say(state, playerAttack(world, player, target));
    if (target.kind === 'beast' && target.hp <= 0 && world.quest.id === 'beast') {
      say(state, 'The Pale Beast is driven out!');
      settleQuest(state);
    }
    endTurn(state);
    return;
  }
  const tile = world.at(nx, ny);
  if (tile === TILE.SIGN) {
    // Bumping the signpost reads it.
    player.x = nx;
    player.y = ny;
    readSign(state);
    endTurn(state);
    return;
  }
  if (tile === TILE.ROCK) {
    say(state, 'Rock. The mountain says no.');
    return; // no turn spent
  }
  if (tile === TILE.CHASM && !player.gear.includes('rope')) {
    say(state, 'A chasm. You need a rope to cross.');
    return;
  }
  if (!walkableForPlayer(world, player, nx, ny)) {
    say(state, 'You cannot go that way.');
    return;
  }
  player.x = nx;
  player.y = ny;
  if (tile === TILE.ICE && !player.gear.includes('crampons')) {
    const slid = slideTarget(world, player, nx, ny, dx, dy);
    if (slid.x !== nx || slid.y !== ny) {
      player.x = slid.x;
      player.y = slid.y;
      say(state, 'Ice! You slide onward.');
    }
  }
  if (tile === TILE.SNOW) say(state, 'Snow crunches underfoot.');
  if (tile === TILE.SCREE) say(state, 'Scree shifts — something may have heard.');
  endTurn(state);
  checkWin(state);
}

function doGet(state) {
  const { world, player } = state;
  const gear = gearAt(world, player.x, player.y);
  if (gear) {
    gear.taken = true;
    if (gear.kind === 'torch') {
      player.torch += 3;
      player.gear.push('torch');
      say(state, 'Picked up a torch (3 uses). Fire scares wolves and the Beast.');
    } else if (gear.kind === 'rations') {
      player.gear.push('rations');
      say(state, 'Picked up rations. Press e to eat and heal 4 HP.');
    } else {
      player.gear.push(gear.kind);
      say(state, `Picked up ${GEAR[gear.kind].name} — ${GEAR[gear.kind].help}.`);
    }
    endTurn(state);
    return;
  }
  const cache = cacheAt(world, player.x, player.y);
  if (cache) {
    player.stones += cache.stones;
    cache.stones = 0;
    say(state, `Gathered ${player.stones} stones from the pile. Press t to throw one.`);
    endTurn(state);
    return;
  }
  // The summit shrine: the quest itself is picked up here.
  if (world.at(player.x, player.y) === TILE.SHRINE) {
    if (player.questStage === 'done') {
      say(state, 'The shrine is quiet now — the quest is settled. Come home.');
      endTurn(state);
      return;
    }
    if (world.quest.id === 'relic') {
      say(state, 'You lift the Sun Disc from the shrine. It is warm as morning.');
      settleQuest(state);
      endTurn(state);
      return;
    }
    if (world.quest.id === 'curse') {
      if (player.gear.includes('charm')) {
        say(state, 'The charm warms in your hand — the White Curse breaks like ice in spring.');
        settleQuest(state);
      } else {
        say(state, 'The shrine is cold and silent. It waits for the mountain charm.');
      }
      endTurn(state);
      return;
    }
    say(state, 'The shrine stands empty. The Beast is the quest here — find it.');
    endTurn(state);
    return;
  }
  say(state, 'Nothing here to take.');
}

export function doAction(state, action) {
  const { world, player } = state;
  switch (action) {
    case 'wait':
      say(state, 'You wait, listening to the mountain.');
      endTurn(state);
      break;
    case 'get':
      doGet(state);
      break;
    case 'eat': {
      const i = player.gear.indexOf('rations');
      if (i < 0) {
        say(state, 'No rations to eat.');
        break;
      }
      player.gear.splice(i, 1);
      player.hp = Math.min(player.maxHp, player.hp + 4);
      say(state, `You eat. HP ${player.hp}/${player.maxHp}.`);
      endTurn(state);
      break;
    }
    case 'throw':
      say(state, throwStone(world, player));
      endTurn(state);
      break;
    case 'torch':
      say(state, waveTorch(world, player));
      endTurn(state);
      break;
    case 'rest':
      if (player.restCooldown > 0) {
        say(state, `You are still catching your breath (${player.restCooldown} turns).`);
        break;
      }
      player.hp = Math.min(player.maxHp, player.hp + 1);
      player.restCooldown = 5;
      say(state, `You rest a moment. HP ${player.hp}/${player.maxHp}.`);
      endTurn(state);
      break;
    case 'examine': {
      const here = world.at(player.x, player.y);
      if (here === TILE.SHRINE) say(state, 'The summit shrine. ' + world.quest.brief);
      else if (here === TILE.CAMP) say(state, 'Base Camp. Home is here — return with the quest settled.');
      else if (here === TILE.SIGN) readSign(state);
      else say(state, 'Nothing remarkable here. The mountain watches.');
      break;
    }
    case 'quit':
      state.screen = 'dead';
      say(state, 'You turn back. The mountain keeps its secret.');
      break;
    default:
      break;
  }
}
