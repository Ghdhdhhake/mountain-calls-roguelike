// render.js — draws the pass as coloured ASCII on canvas: the map with its
// field of view and telegraphed danger tiles, a side panel that always names
// the seed, region, quest, clue and gear, the message log, and the outcome.

import { W, H, TILE, GEAR, REGION_GRID, REGION_NAMES, ALTITUDE, regionAt } from './world.js';
import { BEAST_INFO, visible, threatenedTiles, nearestThreat, tileAt, fovRadius } from './rules.js';

export const VIEW_W = 46;
export const VIEW_H = 27;
const CELL_W = 19, CELL_H = 21, MAP_X = 14, MAP_Y = 52;

const TILE_COLORS = {
  '#': '#5b6b7f', 'T': '#3f9e5f', '.': '#cfe3f2', ',': '#d8b26a', '=': '#7fd4ff',
  ':': '#a08b6d', 'v': '#ff5d5d', '~': '#4da3ff', 'F': '#ffb347', 'A': '#ffe27a',
  'S': '#c792ff', '?': '#7affd4', '>': '#8dff7a', '_': '#e0e6ee',
};
const BEAST_COLORS = { wolf: '#ff9d5c', ibex: '#ffd35c', raven: '#b8c4ff', leopard: '#ff7ab8', beast: '#ff4040' };

export function cameraFor(g) {
  return {
    x: Math.max(0, Math.min(W - VIEW_W, g.px - Math.floor(VIEW_W / 2))),
    y: Math.max(0, Math.min(H - VIEW_H, g.py - Math.floor(VIEW_H / 2))),
  };
}

export function draw(ctx, g, ui) {
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textBaseline = 'top';

  // Header
  ctx.font = 'bold 26px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = '#ffe27a';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 14, 10);
  ctx.font = '15px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = '#9fb4cc';
  const region = regionAt(g.px, g.py);
  ctx.fillText(`seed ${g.seed} · region ${region}/9 ${REGION_NAMES[region]} · ${ALTITUDE[region]} m · ${g.weather} · turn ${g.turn}`, 470, 16);

  drawMap(ctx, g);
  drawPanel(ctx, g, region);
  drawLog(ctx, g);

  if (g.banner && g.phase === 'return') {
    ctx.fillStyle = 'rgba(120,20,20,0.92)';
    ctx.fillRect(MAP_X, MAP_Y + VIEW_H * CELL_H - 30, VIEW_W * CELL_W, 30);
    ctx.font = 'bold 16px ui-monospace, monospace';
    ctx.fillStyle = '#fff';
    ctx.fillText(g.banner, MAP_X + 12, MAP_Y + VIEW_H * CELL_H - 23);
  }
  if (ui.help) drawHelp(ctx);
  if (g.outcome) drawOutcome(ctx, g);
}

function drawMap(ctx, g) {
  const cam = cameraFor(g);
  const threats = threatenedTiles(g);
  ctx.fillStyle = '#0e1830';
  ctx.fillRect(MAP_X - 4, MAP_Y - 4, VIEW_W * CELL_W + 8, VIEW_H * CELL_H + 8);
  ctx.font = 'bold 18px ui-monospace, Menlo, Consolas, monospace';

  const itemAt = new Map(g.world.items.map((i) => [i.x + ',' + i.y, i]));
  for (let vy = 0; vy < VIEW_H; vy++) {
    for (let vx = 0; vx < VIEW_W; vx++) {
      const x = cam.x + vx, y = cam.y + vy;
      const px = MAP_X + vx * CELL_W, py = MAP_Y + vy * CELL_H;
      const seen = visible(g, x, y);
      const explored = g.explored.has(x + ',' + y);
      if (!seen && !explored) continue;
      const t = tileAt(g, x, y);
      if (threats.has(x + ',' + y) && seen) {
        ctx.fillStyle = 'rgba(255,60,60,0.38)';
        ctx.fillRect(px - 1, py, CELL_W, CELL_H);
      }
      let glyph = t, color = TILE_COLORS[t] || '#cfe3f2';
      const item = itemAt.get(x + ',' + y);
      if (item && seen) { glyph = GEAR[item.kind].glyph; color = '#ffe27a'; }
      ctx.globalAlpha = seen ? 1 : 0.32;
      ctx.fillStyle = color;
      ctx.fillText(glyph, px + 2, py + 1);
      ctx.globalAlpha = 1;
    }
  }
  // Beasts, with their declared intent written beside the dangerous ones.
  for (const b of g.world.beasts) {
    if (b.hp <= 0 || !visible(g, b.x, b.y)) continue;
    const vx = b.x - cam.x, vy = b.y - cam.y;
    if (vx < 0 || vy < 0 || vx >= VIEW_W || vy >= VIEW_H) continue;
    const px = MAP_X + vx * CELL_W, py = MAP_Y + vy * CELL_H;
    ctx.fillStyle = BEAST_COLORS[b.kind];
    ctx.font = 'bold 19px ui-monospace, monospace';
    ctx.fillText(BEAST_INFO[b.kind].glyph, px + 2, py);
    if (b.stunned > 0) { ctx.fillStyle = '#fff'; ctx.font = '12px monospace'; ctx.fillText('*', px + 12, py - 2); }
    if (b.intent && b.intent.tiles.length) {
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.fillStyle = '#ff8080';
      ctx.fillText('!' + b.intent.kind.toUpperCase(), px + 14, py - 8);
    }
  }
  // The adventurer.
  const pvx = g.px - cam.x, pvy = g.py - cam.y;
  ctx.fillStyle = 'rgba(255,226,122,0.25)';
  ctx.fillRect(MAP_X + pvx * CELL_W - 1, MAP_Y + pvy * CELL_H, CELL_W, CELL_H);
  ctx.font = 'bold 20px ui-monospace, monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('@', MAP_X + pvx * CELL_W + 2, MAP_Y + pvy * CELL_H);
}

function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = '#22314d'; ctx.fillRect(x, y, w, 14);
  ctx.fillStyle = color; ctx.fillRect(x, y, Math.max(0, w * frac), 14);
  ctx.font = '12px ui-monospace, monospace'; ctx.fillStyle = '#dbe7f5';
  ctx.fillText(label, x + 6, y + 1);
}

function wrap(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) { ctx.fillText(line, x, y); y += lineH; line = ''; }
    line += word + ' ';
  }
  if (line) { ctx.fillText(line, x, y); y += lineH; }
  return y;
}

function drawPanel(ctx, g, region) {
  const x = 902, w = 364;
  let y = MAP_Y;
  ctx.fillStyle = '#101c33';
  ctx.fillRect(x - 8, y - 4, w + 16, VIEW_H * CELL_H + 8);
  ctx.font = 'bold 16px ui-monospace, monospace';
  ctx.fillStyle = g.phase === 'return' ? '#ff9d5c' : '#7affd4';
  ctx.fillText(g.phase === 'return' ? 'QUEST DONE — RETURN TO >' : 'QUEST: ' + g.world.quest.title.toUpperCase(), x, y);
  y += 22;
  ctx.font = '13.5px ui-monospace, monospace';
  ctx.fillStyle = '#dbe7f5';
  y = wrap(ctx, g.world.quest.goal, x, y, w, 16);
  ctx.fillStyle = g.clueRead ? '#7affd4' : '#8fa5bf';
  y = wrap(ctx, g.clueRead ? 'Clue: ' + g.world.quest.clue.replace(/^The clue stone is cut deep: /, '') : 'Clue: unread — the stone (?) in region 2 tells the truth.', x, y + 2, w, 16);

  y += 6;
  bar(ctx, x, y, 170, g.hp / g.maxHp, '#e5484d', `HP ${g.hp}/${g.maxHp}`);
  bar(ctx, x + 182, y, 170, g.warmth / g.maxWarmth, '#4da3ff', `WARMTH ${g.warmth}/${g.maxWarmth}`);
  y += 24;

  // Encounter box: the tactical choice, spelled out.
  const threat = nearestThreat(g);
  ctx.fillStyle = threat ? 'rgba(140,30,30,0.55)' : 'rgba(30,60,50,0.55)';
  ctx.fillRect(x - 4, y, w + 8, 90);
  ctx.font = 'bold 14px ui-monospace, monospace';
  ctx.fillStyle = '#fff';
  if (threat) {
    const info = BEAST_INFO[threat.kind];
    ctx.fillText(`ENCOUNTER: ${info.name} (${threat.hp}/${threat.maxHp} HP) will ${threat.intent.kind.toUpperCase()}`, x, y + 5);
    ctx.font = '13px ui-monospace, monospace';
    ctx.fillStyle = '#ffd9d9';
    let yy = wrap(ctx, info.move + ' — red tiles are where it lands.', x, y + 26, w, 16);
    ctx.fillStyle = '#ffe27a';
    wrap(ctx, 'Choose: sidestep · [b]race · [t]hrow stone · Shift+dir shove · [f]lare.', x, yy, w, 16);
  } else {
    ctx.fillText('No beast is winding up. Climb.', x, y + 5);
    ctx.font = '13px ui-monospace, monospace';
    ctx.fillStyle = '#c9e8d8';
    wrap(ctx, 'Beasts telegraph lunges, charges, pounces and thefts a turn ahead — red tiles never lie.', x, y + 26, w, 16);
  }
  y += 98;

  ctx.font = 'bold 14px ui-monospace, monospace';
  ctx.fillStyle = '#ffe27a';
  ctx.fillText('GEAR — found in the pass, opens the way', x, y); y += 18;
  ctx.font = '13px ui-monospace, monospace';
  for (const kind of ['rope', 'crampons', 'lantern', 'axe', 'cloak']) {
    const has = g.gear.has(kind);
    ctx.fillStyle = has ? '#8dff7a' : '#66788f';
    ctx.fillText(`${has ? '[x]' : '[ ]'} ${GEAR[kind].glyph} ${GEAR[kind].name} — ${GEAR[kind].use}`, x, y);
    y += 16;
  }
  ctx.fillStyle = '#dbe7f5';
  ctx.fillText(`Pack: ! draught x${g.pack.potion} [q] · * flare x${g.pack.flare} [f]`, x, y + 2);
  ctx.fillText(`      % ration x${g.pack.ration} [e] · s stones x${g.pack.stone} [t]`, x, y + 19);
  y += 40;

  // 3x3 pass map: nine regions, where you are, where the summit waits.
  ctx.font = 'bold 14px ui-monospace, monospace';
  ctx.fillStyle = '#ffe27a';
  ctx.fillText('THE PASS — 9 REGIONS', x, y); y += 22;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const n = REGION_GRID[row][col];
      const bx = x + col * 62, by = y + row * 31;
      ctx.fillStyle = n === region ? '#ffe27a' : g.visited.has(n) ? '#2c4a73' : '#1a2942';
      ctx.fillRect(bx, by, 56, 28);
      ctx.font = 'bold 15px ui-monospace, monospace';
      ctx.fillStyle = n === region ? '#14213a' : '#dbe7f5';
      ctx.fillText(String(n) + (n === 9 ? ' A' : n === 1 ? ' >' : ''), bx + 8, by + 6);
    }
  }
  ctx.font = '12.5px ui-monospace, monospace';
  ctx.fillStyle = '#9fb4cc';
  wrap(ctx, `You: region ${region}. Summit A in 9, trailhead > in 1. Sight radius ${fovRadius(g)} (${g.weather}${g.gear.has('lantern') ? ', lantern lit' : ''}).`, x + 196, y + 4, 168, 16);
  y += 100;

  ctx.fillStyle = '#9fb4cc';
  ctx.font = '12.5px ui-monospace, monospace';
  y = wrap(ctx, 'Move: arrows / WASD / hjkl+yubn · bump = attack · . wait · [b]race · [t]hrow · Shift+dir shove · [?] help · [R]estart · [N]ew seed · click a tile to step toward it', x, y, w, 16);
  ctx.fillStyle = '#66788f';
  ctx.fillText('# rock  , trail  = ice  v crevasse  F fire  ? clue', x, y + 2);
}

function drawLog(ctx, g) {
  const y0 = MAP_Y + VIEW_H * CELL_H + 14;
  ctx.fillStyle = '#0e1830';
  ctx.fillRect(10, y0 - 4, 1260, 128);
  ctx.font = '15px ui-monospace, monospace';
  const lines = g.log.slice(-6);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? '#ffffff' : '#9fb4cc';
    ctx.fillText('> ' + line.slice(0, 118), 18, y0 + i * 19);
  });
  ctx.font = '12px ui-monospace, monospace';
  ctx.fillStyle = '#66788f';
  ctx.fillText('Original ASCII art & code, drawn for this game — no external assets. Death ends the run; the seed is the save file.', 18, y0 + 118);
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(5,10,20,0.94)';
  ctx.fillRect(240, 90, 800, 560);
  ctx.strokeStyle = '#ffe27a'; ctx.strokeRect(240, 90, 800, 560);
  ctx.font = 'bold 22px ui-monospace, monospace'; ctx.fillStyle = '#ffe27a';
  ctx.fillText('HOW TO CLIMB', 270, 115);
  ctx.font = '15.5px ui-monospace, monospace'; ctx.fillStyle = '#dbe7f5';
  const lines = [
    'One @, nine seeded regions, one quest. Reach the summit (region 9),',
    'settle the quest, then return to the trailhead (>) through a pass',
    'that has changed behind you: storm, rockfalls, floodwater, wolves.',
    '',
    'Beasts telegraph: wolves LUNGE, ibex CHARGE a lane, leopards POUNCE',
    'a ring, ravens STEAL. Red tiles show where it lands — sidestep,',
    '[b]race for a counter, [t]hrow a stone to stun, Shift+direction to',
    'SHOVE a beast onto a ledge (_) or into a crevasse (v), or burn a',
    '[f]lare. Bump a beast to attack it.',
    '',
    'Gear gates danger: rope crosses crevasses, crampons grip ice,',
    'a lantern sees through storm and reads shrine runes, an ice axe',
    'hits harder and chips relic ice, a cloak holds warmth at altitude.',
    'Every gate has a long way round — gear is a route choice.',
    '',
    'Cold drains warmth above region 7 and in storms; campfires (F),',
    'rations [e] and ember draughts [q] answer it. Death ends the run.',
    '',
    'Keys: arrows/WASD/hjkl+yubn move · . wait · ? help · R restart seed',
    'N new seed. Mouse: click a tile to step toward it, hover to inspect.',
    'Share a run with ?seed=NAME in the address bar.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, 270, 155 + i * 22));
}

function drawOutcome(ctx, g) {
  ctx.fillStyle = 'rgba(5,10,20,0.9)';
  ctx.fillRect(290, 220, 700, 300);
  ctx.strokeStyle = g.outcome.won ? '#8dff7a' : '#ff5d5d';
  ctx.lineWidth = 2;
  ctx.strokeRect(290, 220, 700, 300);
  ctx.font = 'bold 30px ui-monospace, monospace';
  ctx.fillStyle = g.outcome.won ? '#8dff7a' : '#ff8080';
  ctx.fillText(g.outcome.title, 330, 255);
  ctx.font = '16px ui-monospace, monospace';
  ctx.fillStyle = '#dbe7f5';
  let y = 310;
  for (const line of g.outcome.lines) y = wrap(ctx, line, 330, y, 620, 24) + 8;
}
