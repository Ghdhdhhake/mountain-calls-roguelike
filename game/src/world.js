// world.js — generates the seeded mountain pass: nine connected regions in a
// 3x3 climb (serpentine 1..9, trailhead in region 1, summit in region 9),
// one quest, one true clue, gear placed before the danger it opens, and the
// beasts that patrol each altitude band.

import { Rng } from './rng.js';

export const W = 72;
export const H = 36;
export const RW = 24; // region width
export const RH = 12; // region height

// Serpentine numbering: bottom row 1,2,3 — middle 6,5,4 — top 7,8,9.
export const REGION_GRID = [
  [7, 8, 9],
  [6, 5, 4],
  [1, 2, 3],
];

export const REGION_NAMES = {
  1: 'Trailhead Pines', 2: 'Marmot Meadows', 3: 'Riverbend Ford',
  4: 'Goat Ledges', 5: 'The Crevasse Field', 6: 'Lantern Cave Mouth',
  7: 'Wind-Scoured Ridge', 8: 'The Icefall', 9: 'Summit Cairn',
};

export const ALTITUDE = { 1: 1800, 2: 2100, 3: 2400, 4: 2900, 5: 3300, 6: 3700, 7: 4200, 8: 4600, 9: 5100 };

export function regionAt(x, y) {
  const col = Math.min(2, Math.max(0, Math.floor(x / RW)));
  const row = Math.min(2, Math.max(0, Math.floor(y / RH)));
  return REGION_GRID[row][col];
}

export const TILE = {
  ROCK: '#', TREE: 'T', SNOW: '.', TRAIL: ',', ICE: '=', SCREE: ':',
  CHASM: 'v', WATER: '~', FIRE: 'F', CAIRN: 'A', SHRINE: 'S',
  CLUE: '?', EXIT: '>', LEDGE: '_',
};

export const SOLID = new Set([TILE.ROCK, TILE.TREE, TILE.CAIRN, TILE.SHRINE, TILE.CLUE]);

const QUESTS = [
  {
    id: 'relic', title: 'Recover the Sun Relic',
    goal: 'Chip the Sun Relic (*) from the summit ice with the ice axe, then carry it back to the trailhead (>).',
    clue: 'The clue stone is cut deep: "The relic sleeps in blue ice. Only an ice axe wakes it — and the pass will not let you leave quietly."',
    needs: 'axe',
  },
  {
    id: 'curse', title: 'Break the Hollow Curse',
    goal: 'Read the summit shrine (S) by lantern light to break the curse, then return to the trailhead (>).',
    clue: 'The clue stone is cut deep: "The shrine\'s runes are invisible in daylight. Carry a lantern, or the curse keeps its name."',
    needs: 'lantern',
  },
  {
    id: 'beast', title: 'Drive Out the Hollow Beast',
    goal: 'Drive the Hollow Beast (B) from the summit cairn — wound it below half, or burn a flare in its face — then return to the trailhead (>).',
    clue: 'The clue stone is cut deep: "The beast fears fire more than steel. A flare in its face ends the argument; so does enough blood."',
    needs: 'flare',
  },
];

export const GEAR = {
  rope:     { glyph: 'o', name: 'climbing rope',  use: 'cross crevasses (v)' },
  crampons: { glyph: 'c', name: 'crampons',       use: 'grip ice (=), no slide' },
  lantern:  { glyph: 'l', name: 'storm lantern',  use: 'storm sight; read runes' },
  axe:      { glyph: '/', name: 'ice axe',        use: '+2 dmg; chip relic ice' },
  cloak:    { glyph: 'k', name: 'wool cloak',     use: 'warmth at altitude' },
  potion:   { glyph: '!', name: 'ember draught',  use: '[q] heal 8 HP' },
  flare:    { glyph: '*', name: 'signal flare',   use: '[f] blind & scatter beasts' },
  ration:   { glyph: '%', name: 'trail ration',   use: '[e] restore warmth & 3 HP' },
  stone:    { glyph: 's', name: 'throwing stones', use: '[t] throw: 2 dmg + stun' },
};

function blank(fill) {
  return Array.from({ length: H }, () => Array(W).fill(fill));
}

export function generateWorld(seed) {
  const rng = new Rng('mountain:' + seed);
  const tiles = blank(TILE.SNOW);
  const quest = QUESTS[rng.int(0, QUESTS.length - 1)];

  // Terrain by altitude band: pines below, scree mid, snow & ice above.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const r = regionAt(x, y);
      const roll = rng.next();
      if (r <= 3) tiles[y][x] = roll < 0.16 ? TILE.TREE : roll < 0.2 ? TILE.SCREE : TILE.SNOW;
      else if (r <= 6) tiles[y][x] = roll < 0.07 ? TILE.TREE : roll < 0.24 ? TILE.SCREE : roll < 0.3 ? TILE.ICE : TILE.SNOW;
      else tiles[y][x] = roll < 0.3 ? TILE.ICE : roll < 0.38 ? TILE.SCREE : TILE.SNOW;
    }
  }

  // Rock walls on region borders, each pierced by a two-wide pass.
  const passes = [];
  for (const bx of [RW, RW * 2]) {
    for (let row = 0; row < 3; row++) {
      const gapY = row * RH + rng.int(3, RH - 4);
      for (let y = row * RH; y < (row + 1) * RH; y++) {
        tiles[y][bx - 1] = TILE.ROCK;
        tiles[y][bx] = TILE.ROCK;
      }
      for (const y of [gapY, gapY + 1]) {
        tiles[y][bx - 1] = TILE.TRAIL;
        tiles[y][bx] = TILE.TRAIL;
      }
      passes.push({ x: bx, y: gapY, vertical: true });
    }
  }
  for (const by of [RH, RH * 2]) {
    for (let col = 0; col < 3; col++) {
      const gapX = col * RW + rng.int(3, RW - 4);
      for (let x = col * RW; x < (col + 1) * RW; x++) {
        if (tiles[by - 1][x] !== TILE.TRAIL) tiles[by - 1][x] = TILE.ROCK;
        if (tiles[by][x] !== TILE.TRAIL) tiles[by][x] = TILE.ROCK;
      }
      for (const x of [gapX, gapX + 1]) {
        tiles[by - 1][x] = TILE.TRAIL;
        tiles[by][x] = TILE.TRAIL;
      }
      passes.push({ x: gapX, y: by, vertical: false });
    }
  }
  for (let x = 0; x < W; x++) { tiles[0][x] = TILE.ROCK; tiles[H - 1][x] = TILE.ROCK; }
  for (let y = 0; y < H; y++) { tiles[y][0] = TILE.ROCK; tiles[y][W - 1] = TILE.ROCK; }

  // A winding trail from trailhead to summit through every region centre,
  // so the climb always reads at a glance; detours are the player's choice.
  const centres = [];
  for (let n = 1; n <= 9; n++) {
    for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
      if (REGION_GRID[row][col] === n) centres.push({ x: col * RW + RW / 2, y: row * RH + RH / 2, n });
    }
  }
  const carve = (x, y) => {
    if (x > 0 && y > 0 && x < W - 1 && y < H - 1 && tiles[y][x] !== TILE.ROCK) tiles[y][x] = TILE.TRAIL;
    else if (x > 0 && y > 0 && x < W - 1 && y < H - 1) tiles[y][x] = TILE.TRAIL;
  };
  let cx = 4, cy = H - 5;
  const trail = [{ x: cx, y: cy }];
  for (const c of centres) {
    let guard = 0;
    while ((cx !== c.x || cy !== c.y) && guard++ < 400) {
      if (cx !== c.x && (cy === c.y || rng.chance(0.62))) cx += Math.sign(c.x - cx);
      else cy += Math.sign(c.y - cy);
      carve(cx, cy);
      trail.push({ x: cx, y: cy });
    }
  }
  const summit = { x: W - 6, y: 4 };
  let guard = 0;
  while ((cx !== summit.x || cy !== summit.y) && guard++ < 200) {
    if (cx !== summit.x && rng.chance(0.6)) cx += Math.sign(summit.x - cx);
    else cy += Math.sign(summit.y - cy);
    carve(cx, cy);
    trail.push({ x: cx, y: cy });
  }

  // Gear gates on the trail: crevasse band in region 5 (rope), icefall in
  // region 8 (crampons). Both have a long way round — gear is a choice of
  // route, not a locked door.
  const gateTiles = { chasm: [], ice: [] };
  for (const p of trail) {
    const r = regionAt(p.x, p.y);
    if (r === 5 && rng.chance(0.55)) { tiles[p.y][p.x] = TILE.CHASM; gateTiles.chasm.push(p); }
    if (r === 8 && rng.chance(0.8)) { tiles[p.y][p.x] = TILE.ICE; gateTiles.ice.push(p); }
  }
  // A meltwater ford in region 3 and ledges in region 4 (shove country).
  for (let i = 0; i < 26; i++) {
    const x = rng.int(RW * 2 + 3, W - 4), y = rng.int(RH * 2 + 2, H - 3);
    if (tiles[y][x] === TILE.SNOW) tiles[y][x] = TILE.WATER;
  }
  for (let i = 0; i < 18; i++) {
    const x = rng.int(RW * 2 + 3, W - 4), y = rng.int(RH + 2, RH * 2 - 3);
    if (tiles[y][x] === TILE.SNOW) tiles[y][x] = TILE.LEDGE;
  }

  const start = { x: 4, y: H - 5 };
  tiles[start.y][start.x] = TILE.EXIT;
  tiles[summit.y][summit.x] = quest.id === 'curse' ? TILE.SHRINE : TILE.CAIRN;
  const clueSpot = { x: RW + 5, y: H - 6 };
  tiles[clueSpot.y][clueSpot.x] = TILE.CLUE;
  carve(clueSpot.x, clueSpot.y + 1);

  // Campfires: one per band, a place to heal while the weather moves on.
  const fires = [];
  for (const n of [2, 5, 7]) {
    const c = centres[n - 1];
    const fx = c.x + rng.int(-4, 4), fy = c.y + rng.int(-2, 2);
    tiles[fy][fx] = TILE.FIRE;
    fires.push({ x: fx, y: fy });
  }

  // Items: each key piece of gear sits before the danger it opens.
  const items = [];
  const drop = (kind, region, nearTrail = true) => {
    for (let tries = 0; tries < 200; tries++) {
      let x, y;
      if (nearTrail) {
        const p = rng.pick(trail.filter((t) => regionAt(t.x, t.y) === region));
        if (!p) break;
        x = p.x + rng.int(-2, 2); y = p.y + rng.int(-2, 2);
      } else {
        x = rng.int(2, W - 3); y = rng.int(2, H - 3);
        if (regionAt(x, y) !== region) continue;
      }
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
      if (SOLID.has(tiles[y][x]) || tiles[y][x] === TILE.CHASM) continue;
      if (items.some((i) => i.x === x && i.y === y)) continue;
      items.push({ kind, x, y });
      return;
    }
  };
  drop('rope', 2); drop('lantern', 3); drop('crampons', 4);
  drop('axe', 5); drop('cloak', 6);
  drop('potion', 2); drop('potion', 6); drop('potion', 8);
  drop('flare', 3); drop('flare', 7); drop('flare', 8);
  drop('ration', 1); drop('ration', 5); drop('ration', 7);
  drop('stone', 1); drop('stone', 4); drop('stone', 6);

  // Beasts by band. Intents are telegraphed (see rules.js), so every
  // ordinary encounter is a decision, not a dice roll.
  const beasts = [];
  const spawn = (kind, region, hp, dmg) => {
    for (let tries = 0; tries < 200; tries++) {
      const x = rng.int(2, W - 3), y = rng.int(2, H - 3);
      if (regionAt(x, y) !== region || SOLID.has(tiles[y][x]) || tiles[y][x] === TILE.CHASM) continue;
      if (Math.abs(x - start.x) + Math.abs(y - start.y) < 8) continue;
      beasts.push({ kind, x, y, hp, maxHp: hp, dmg, intent: null, stunned: 0, fleeing: false });
      return;
    }
  };
  spawn('wolf', 2, 6, 2); spawn('wolf', 3, 6, 2); spawn('raven', 3, 3, 1);
  spawn('ibex', 4, 8, 3); spawn('wolf', 5, 7, 2); spawn('raven', 5, 3, 1);
  spawn('ibex', 6, 8, 3); spawn('leopard', 7, 9, 3); spawn('wolf', 7, 7, 2);
  spawn('leopard', 8, 10, 3); spawn('ibex', 8, 8, 3);
  if (quest.id === 'beast') {
    beasts.push({ kind: 'beast', x: summit.x - 2, y: summit.y + 1, hp: 16, maxHp: 16, dmg: 4, intent: null, stunned: 0, fleeing: false });
  }

  return { seed, rng, tiles, quest, start, summit, clueSpot, passes, fires, items, beasts, centres, trail };
}
