// ASCII rendering for When the Mountain Calls.
// One canvas, one monospace grid: the map reads at a glance, and the side panel
// names the seed, the region, the quest, the clue and the gear — each readable
// when the screenshot is shrunk.
import { TILE, MAP_W, MAP_H, regionOf, regionName } from './world.js';
import { ENEMY, GEAR, sightRadius } from './entities.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_DEAD = 'dead';
export const SCREEN_WIN = 'win';

const FONT = '14px "DejaVu Sans Mono", "Courier New", monospace';
const CHAR_W = 8.4;
const CHAR_H = 16;
const MAP_X = 12;
const MAP_Y = 46;
const HUD_X = 740;

const TILE_COLOR = {
  [TILE.ROCK]: '#70707e',
  [TILE.TRAIL]: '#a8906a',
  [TILE.ICE]: '#6ec8e8',
  [TILE.SCREE]: '#a08050',
  [TILE.SNOW]: '#d8d8e0',
  [TILE.CHASM]: '#3a6ad8',
  [TILE.SHRINE]: '#ffd75e',
  [TILE.CAIRN]: '#b8a888',
  [TILE.CAMP]: '#78d878',
  [TILE.SIGN]: '#e8c860',
  [TILE.CACHE]: '#c8a878',
  [TILE.GATE]: '#c8b060',
};

const MOUNTAIN_ART = [
  '              /\\',
  '             /  \\        /\\',
  '            /    \\      /  \\   /\\',
  '           /  /\\  \\    /    \\ /  \\',
  '          /  /  \\  \\  /  /\\  /    \\',
  '         /__/    \\__\\/  /  \\/  /\\  \\',
  '        /    WHEN THE MOUNTAIN CALLS    \\',
  '       /________________________________\\',
];

function drawText(ctx, text, x, y, color, font) {
  ctx.fillStyle = color;
  ctx.font = font || FONT;
  ctx.fillText(text, x, y);
}

function hpBar(hp, maxHp) {
  const filled = Math.max(0, Math.round((hp / maxHp) * 10));
  return '[' + '#'.repeat(filled) + '-'.repeat(10 - filled) + ']';
}

function drawMap(ctx, world, player) {
  const radius = sightRadius(world, player);
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      const t = world.tiles[y][x];
      const px = MAP_X + x * CHAR_W;
      const py = MAP_Y + y * CHAR_H;
      const dist = Math.abs(x - player.x) + Math.abs(y - player.y);
      let color = TILE_COLOR[t] || '#888888';
      if (dist > radius) color = '#484854';
      // Gear lying on the ground shows over the trail.
      const gear = world.gear.find((g) => g.x === x && g.y === y && !g.taken);
      if (gear && dist <= radius) {
        drawText(ctx, GEAR[gear.kind].glyph, px, py, GEAR[gear.kind].color);
        continue;
      }
      const cache = world.caches.find((c) => c.x === x && c.y === y && c.stones > 0);
      if (cache && dist <= radius && (!cache.hidden || player.gear.includes('lantern'))) {
        drawText(ctx, 'o', px, py, '#c8a878');
        continue;
      }
      drawText(ctx, t, px, py, color);
    }
  }
  // Enemies, then the adventurer on top.
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const dist = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
    if (dist > radius) continue;
    drawText(ctx, ENEMY[e.kind].glyph, MAP_X + e.x * CHAR_W, MAP_Y + e.y * CHAR_H, ENEMY[e.kind].color);
  }
  drawText(ctx, '@', MAP_X + player.x * CHAR_W, MAP_Y + player.y * CHAR_H, '#ffe14d');
}

const HUD_WIDTH_CHARS = 62; // HUD_X 740 + 62 chars at 14px ≈ 1260 < 1280

/** Wrap text to the HUD width so no line ever runs off the canvas. */
function wrapLines(text) {
  const words = text.split(' ');
  const lines = [''];
  for (const word of words) {
    const current = lines[lines.length - 1];
    if (current.length === 0) {
      lines[lines.length - 1] = word;
    } else if (current.length + 1 + word.length <= HUD_WIDTH_CHARS) {
      lines[lines.length - 1] = current + ' ' + word;
    } else {
      lines.push(word);
    }
  }
  return lines;
}

function drawHud(ctx, world, player, log) {
  let y = 60;
  const line = (text, color) => {
    for (const part of wrapLines(text)) {
      drawText(ctx, part, HUD_X, y, color || '#d8d8c8');
      y += 20;
    }
  };
  drawText(ctx, 'WHEN THE MOUNTAIN CALLS', HUD_X, y, '#ffd75e', 'bold 16px "DejaVu Sans Mono", monospace');
  y += 28;
  line(`Seed ${world.seed}    Region ${regionOf(player.x, player.y) + 1}/9: ${regionName(regionOf(player.x, player.y))}`);
  line(`HP ${player.hp}/${player.maxHp} ${hpBar(player.hp, player.maxHp)}   Turns ${world.turns}   Kills ${world.kills}`);
  y += 8;
  line(`QUEST: ${world.quest.name}`, '#ffd75e');
  line(`  ${world.quest.brief}`, '#c8c8b8');
  if (player.clueFound) {
    line(`CLUE: ${world.quest.clue}`, '#a8d8ff');
  } else {
    line('CLUE: not found — seek the signpost (?)', '#888888');
  }
  const gearNames = player.gear.map((g) => GEAR[g].name).join(', ') || 'none';
  line(`GEAR: ${gearNames}`, '#a8d878');
  line(`Stones ${player.stones}   Torch ${player.torch} use${player.torch === 1 ? '' : 's'}`, '#c8c8b8');
  if (world.changed) line('THE PASS HAS CHANGED — snowstorm, old way sealed', '#ff7a5c');
  y += 8;
  drawText(ctx, '— log —', HUD_X, y, '#888888');
  y += 20;
  for (const entry of log.slice(-6)) {
    line(entry, '#b8b8a8');
  }
  y = 700;
  drawText(ctx, 'Move: arrows / WASD / hjkl   . wait   g get   e eat   t throw   f torch', HUD_X, y, '#888888', '12px "DejaVu Sans Mono", monospace');
  drawText(ctx, 'r rest   x examine   q quit   — death ends the run', HUD_X, y + 18, '#888888', '12px "DejaVu Sans Mono", monospace');
  drawText(ctx, 'Art: original ASCII — no external assets. Built for make.fun.', HUD_X, y + 40, '#666666', '12px "DejaVu Sans Mono", monospace');
}

function drawTitle(ctx, world) {
  ctx.fillStyle = '#101018';
  ctx.fillRect(0, 0, 1280, 800);
  let y = 120;
  for (const row of MOUNTAIN_ART) {
    drawText(ctx, row, 330, y, '#8a9ab8', '16px "DejaVu Sans Mono", monospace');
    y += 20;
  }
  y += 30;
  drawText(ctx, 'WHEN THE MOUNTAIN CALLS', 330, y, '#ffd75e', 'bold 28px "DejaVu Sans Mono", monospace');
  y += 44;
  drawText(ctx, 'An ASCII roguelike: nine regions, one @, one quest.', 330, y, '#d8d8c8');
  y += 26;
  drawText(ctx, `Seed ${world.seed}  —  Quest: ${world.quest.name}`, 330, y, '#a8d8ff');
  y += 26;
  drawText(ctx, world.quest.brief, 330, y, '#c8c8b8');
  y += 26;
  drawText(ctx, `Clue: ${world.quest.clue}`, 330, y, '#a8d8ff');
  y += 48;
  drawText(ctx, 'Climb from Base Camp to The Summit and come home.', 330, y, '#d8d8c8');
  drawText(ctx, 'Gear opens the way: rope crosses the chasm, crampons hold the ice,', 330, y + 24, '#b8b8a8');
  drawText(ctx, 'the lantern lights the dark. The pass changes behind you.', 330, y + 48, '#b8b8a8');
  y += 92;
  drawText(ctx, 'Press any key to begin.  Arrows / WASD to move, bump to attack.', 330, y, '#ffd75e');
  drawText(ctx, 'Art: original ASCII — no external assets. Built for make.fun.', 330, y + 60, '#666666', '12px "DejaVu Sans Mono", monospace');
}

function drawEnd(ctx, world, player, won) {
  ctx.fillStyle = '#101018';
  ctx.fillRect(0, 0, 1280, 800);
  let y = 180;
  drawText(ctx, won ? 'THE SUMMIT ANSWERS YOU' : 'THE MOUNTAIN KEEPS YOU', 330, y, won ? '#ffd75e' : '#ff7a5c', 'bold 30px "DejaVu Sans Mono", monospace');
  y += 48;
  drawText(ctx, won
    ? 'You carried the quest home to Base Camp. The pass lets you through.'
    : `You fell in ${regionName(regionOf(player.x, player.y))} on turn ${world.turns}. Death ends the run.`,
  330, y, '#d8d8c8');
  y += 40;
  drawText(ctx, `Quest: ${world.quest.name} — ${player.questStage === 'done' ? 'settled' : 'unfinished'}`, 330, y, '#a8d8ff');
  y += 28;
  drawText(ctx, `Turns ${world.turns}    Kills ${world.kills}    Gear found: ${player.gear.length}    Regions reached: ${player.regionsSeen.size}/9`, 330, y, '#c8c8b8');
  y += 28;
  if (world.changed) drawText(ctx, 'The pass changed behind you: rockfall, a goat-track, snow.', 330, y, '#ff7a5c');
  y += 60;
  drawText(ctx, 'Press R to climb again with a new seed.', 330, y, '#ffd75e');
  drawText(ctx, 'Art: original ASCII — no external assets. Built for make.fun.', 330, y + 60, '#666666', '12px "DejaVu Sans Mono", monospace');
}

/** Draw the whole frame for the current state. */
export function render(ctx, state) {
  const { world, player, screen, log } = state;
  ctx.fillStyle = '#101018';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textBaseline = 'top';
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, world);
    return;
  }
  drawText(ctx, `Region ${regionOf(player.x, player.y) + 1}/9 — ${regionName(regionOf(player.x, player.y))}`, MAP_X, 18, '#a8a8b8', 'bold 15px "DejaVu Sans Mono", monospace');
  drawMap(ctx, world, player);
  drawHud(ctx, world, player, log);
  if (screen === SCREEN_DEAD) drawEnd(ctx, world, player, false);
  if (screen === SCREEN_WIN) drawEnd(ctx, world, player, true);
}
