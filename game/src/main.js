// main.js — boot and input: keyboard turns (arrows/WASD/vi-keys), mouse
// step-toward clicks, seed from the address bar, and the screenshot hook.

import { newGame, act, say } from './rules.js';
import { draw, cameraFor, VIEW_W, VIEW_H } from './render.js';
import { stagedShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const ui = { help: false };

let seed = params.get('seed') || 'first-ascent';
let game = params.get('shot') ? stagedShot(params.get('shot'), seed) : newGame(seed);

function render() {
  draw(ctx, game, ui);
  if (params.get('shot')) window.__shotReady = true;
}
render();

const DIRS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: null, n: null, // b = brace, n = new seed (below)
};
const DIAG = { q: [-1, -1], e: null, z: [-1, 1], c: [1, 1] };

let pending = null; // 'throw' after pressing t

addEventListener('keydown', (ev) => {
  const key = ev.key;
  if (key === '?' || key === 'F1') { ui.help = !ui.help; render(); ev.preventDefault(); return; }
  if (ui.help) { ui.help = false; render(); return; }
  if (key === 'R') { game = newGame(seed); pending = null; render(); return; }
  if (key === 'N') {
    seed = 'ascent-' + Math.floor(Math.random() * 100000);
    history.replaceState(null, '', '?seed=' + encodeURIComponent(seed));
    game = newGame(seed); pending = null; render(); return;
  }
  if (game.phase === 'won' || game.phase === 'dead') return;

  const lower = key.length === 1 ? key.toLowerCase() : key;
  const dir = DIRS[key] || DIRS[lower] || DIAG[lower] || null;

  if (pending === 'throw') {
    pending = null;
    if (dir) act(game, { type: 'throw', dx: dir[0], dy: dir[1] });
    else say(game, 'Throw cancelled.');
    render(); return;
  }
  if (lower === 't') { pending = 'throw'; say(game, 'Throw a stone which way? (direction key, stuns on hit)'); render(); return; }
  if (lower === 'b') { act(game, { type: 'brace' }); render(); return; }
  if (key === '.') { act(game, { type: 'wait' }); render(); return; }
  if (lower === 'q') { act(game, { type: 'potion' }); render(); return; }
  if (lower === 'f') { act(game, { type: 'flare' }); render(); return; }
  if (lower === 'e') { act(game, { type: 'ration' }); render(); return; }
  if (key === 'Enter' || key === ' ') { act(game, { type: 'interact' }); render(); return; }
  if (dir) {
    if (ev.shiftKey) act(game, { type: 'shove', dx: dir[0], dy: dir[1] });
    else act(game, { type: 'move', dx: dir[0], dy: dir[1] });
    render();
    ev.preventDefault();
  }
});

canvas.addEventListener('click', (ev) => {
  if (game.phase === 'won' || game.phase === 'dead') return;
  const rect = canvas.getBoundingClientRect();
  const mx = (ev.clientX - rect.left) * (1280 / rect.width);
  const my = (ev.clientY - rect.top) * (800 / rect.height);
  const cam = cameraFor(game);
  const tx = cam.x + Math.floor((mx - 14) / 19);
  const ty = cam.y + Math.floor((my - 52) / 21);
  if (tx < cam.x || ty < cam.y || tx >= cam.x + VIEW_W || ty >= cam.y + VIEW_H) return;
  const dx = Math.sign(tx - game.px), dy = Math.sign(ty - game.py);
  if (dx || dy) { act(game, { type: 'move', dx, dy }); render(); }
});

// Exposed for headless smoke tests: drive turns without a keyboard.
window.__game = () => game;
window.__act = (action) => { act(game, action); render(); return game; };
