// Boot for When the Mountain Calls: keyboard turns in the browser, or one
// deterministic screenshot frame (?shot=start|play|return|end&seed=N).
import { createState, doAction, doMove, say } from './game.js';
import { keyToCommand } from './input.js';
import { render, SCREEN_DEAD, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import { regionOf } from './world.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
canvas.width = 1280;
canvas.height = 800;
const ctx = canvas.getContext('2d');

function draw(state) {
  render(ctx, state);
  statusEl.textContent = `Region ${regionOf(state.player.x, state.player.y) + 1} of 9. HP ${state.player.hp}. ${state.world.quest.name}. ${state.log[state.log.length - 1] || ''}`;
}

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 7;
const shot = params.get('shot');
let state = createState(seed);

if (shot) {
  // Deterministic screenshot staging: real rules, autopilot, one frame.
  state = stageShot(shot, state);
  draw(state);
  window.__game = state;
} else {
  draw(state);
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (state.screen === SCREEN_TITLE) {
      state.screen = SCREEN_PLAY;
      say(state, 'You step onto the trail. The mountain calls.');
      draw(state);
      return;
    }
    if (state.screen === SCREEN_DEAD || state.screen === SCREEN_WIN) {
      if (event.key === 'r' || event.key === 'R') {
        state = createState(state.seed + 1);
        draw(state);
      }
      return;
    }
    const cmd = keyToCommand(event.key);
    if (!cmd) return;
    if (cmd.move) doMove(state, cmd.move.dx, cmd.move.dy);
    else if (cmd.action) doAction(state, cmd.action);
    draw(state);
  });
  window.__game = state;
}
