// rules.js — the turn engine. Every beast telegraphs its next move (a lunge
// line, a charge lane, a pounce ring) before it happens, so an ordinary
// encounter is a real choice: brace, sidestep, shove it onto a ledge, throw
// a stone to stun it, burn a flare, or spend the turn running. Gear changes
// which of those choices exist; weather and altitude tax all of them.

import { W, H, TILE, SOLID, GEAR, REGION_NAMES, ALTITUDE, regionAt, generateWorld } from './world.js';

export const BEAST_INFO = {
  wolf:    { glyph: 'w', name: 'pass wolf',      move: 'LUNGE — leaps 2 tiles in a line' },
  ibex:    { glyph: 'g', name: 'angry ibex',     move: 'CHARGE — rushes a straight lane' },
  raven:   { glyph: 'r', name: 'thieving raven', move: 'STEAL — snatches a consumable, flees' },
  leopard: { glyph: 'L', name: 'snow leopard',   move: 'POUNCE — strikes the ring around it' },
  beast:   { glyph: 'B', name: 'Hollow Beast',   move: 'MAUL — heavy blow, fears fire' },
};

const WEATHERS = ['clear', 'wind', 'snowfall', 'storm'];

export function newGame(seed) {
  const world = generateWorld(seed);
  const g = {
    world, seed,
    px: world.start.x, py: world.start.y,
    hp: 20, maxHp: 20, warmth: 20, maxWarmth: 20,
    gear: new Set(), pack: { potion: 1, flare: 0, ration: 1, stone: 3 },
    turn: 0, weather: 'clear', weatherTurns: 14,
    phase: 'climb', // climb -> return -> won | dead
    questDone: false, clueRead: false, braced: false,
    log: [], explored: new Set(), visited: new Set([1]),
    kills: 0, outcome: null, throwMode: false, shoveMode: false,
    banner: '',
  };
  say(g, 'The mountain calls. ' + world.quest.title + '.');
  say(g, 'Follow the trail (,) through 9 regions to the summit. A clue stone (?) waits in region 2.');
  updateExplored(g);
  planIntents(g);
  return g;
}

export function say(g, text) {
  g.log.push(text);
  if (g.log.length > 40) g.log.shift();
}

export function fovRadius(g) {
  let r = g.gear.has('lantern') ? 11 : 8;
  if (g.weather === 'snowfall') r -= 2;
  if (g.weather === 'storm') r -= g.gear.has('lantern') ? 2 : 4;
  if (regionAt(g.px, g.py) === 6 && !g.gear.has('lantern')) r = Math.min(r, 4); // cave-mouth dark
  return Math.max(3, r);
}

export function visible(g, x, y) {
  const dx = x - g.px, dy = y - g.py;
  return dx * dx + dy * dy <= fovRadius(g) * fovRadius(g);
}

function updateExplored(g) {
  const r = fovRadius(g);
  for (let y = Math.max(0, g.py - r); y <= Math.min(H - 1, g.py + r); y++)
    for (let x = Math.max(0, g.px - r); x <= Math.min(W - 1, g.px + r); x++)
      if (visible(g, x, y)) g.explored.add(x + ',' + y);
  g.visited.add(regionAt(g.px, g.py));
}

export function tileAt(g, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return TILE.ROCK;
  return g.world.tiles[y][x];
}

export function beastAt(g, x, y) {
  return g.world.beasts.find((b) => b.hp > 0 && b.x === x && b.y === y);
}

function passable(g, x, y, forBeast = false) {
  const t = tileAt(g, x, y);
  if (SOLID.has(t)) return false;
  if (t === TILE.CHASM && forBeast) return false;
  return true;
}

// ---- telegraphed intents -------------------------------------------------
// Each beast declares what it will do next turn and which tiles it threatens.
// The renderer paints those tiles; the player answers with a choice.

export function planIntents(g) {
  for (const b of g.world.beasts) {
    b.intent = null;
    if (b.hp <= 0 || b.stunned > 0) continue;
    const dx = g.px - b.x, dy = g.py - b.y;
    const dist = Math.max(Math.abs(dx), Math.abs(dy));
    const sx = Math.sign(dx), sy = Math.sign(dy);
    if (b.fleeing) { b.intent = { kind: 'flee', tiles: [] }; continue; }
    if (dist > 7) continue;
    if (b.kind === 'wolf' && dist <= 3 && (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy))) {
      b.intent = { kind: 'lunge', dx: sx, dy: sy, tiles: [[b.x + sx, b.y + sy], [b.x + sx * 2, b.y + sy * 2]] };
    } else if (b.kind === 'ibex' && dist <= 5 && (dx === 0 || dy === 0)) {
      const tiles = [];
      for (let i = 1; i <= dist; i++) tiles.push([b.x + sx * i, b.y + sy * i]);
      b.intent = { kind: 'charge', dx: sx, dy: sy, tiles };
    } else if (b.kind === 'leopard' && dist <= 2) {
      const tiles = [];
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++)
        if (ox || oy) tiles.push([b.x + ox, b.y + oy]);
      b.intent = { kind: 'pounce', tiles };
    } else if (b.kind === 'raven' && dist <= 2) {
      b.intent = { kind: 'steal', tiles: [[g.px, g.py]] };
    } else if (b.kind === 'beast' && dist <= 1) {
      b.intent = { kind: 'maul', tiles: [[g.px, g.py]] };
    } else if (dist <= 7) {
      b.intent = { kind: 'stalk', tiles: [] };
    }
  }
}

export function threatenedTiles(g) {
  const set = new Map();
  for (const b of g.world.beasts) {
    if (!b.intent) continue;
    for (const [x, y] of b.intent.tiles) set.set(x + ',' + y, b);
  }
  return set;
}

export function nearestThreat(g) {
  let best = null, bestD = 99;
  for (const b of g.world.beasts) {
    if (b.hp <= 0 || !b.intent || b.intent.kind === 'stalk' || b.intent.kind === 'flee') continue;
    const d = Math.max(Math.abs(b.x - g.px), Math.abs(b.y - g.py));
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

// ---- player actions ------------------------------------------------------

function hurt(g, dmg, why) {
  if (g.braced) { dmg = Math.max(0, Math.ceil(dmg / 2) - 1); say(g, `Braced! ${why} is blunted to ${dmg}.`); }
  g.hp -= dmg;
  if (g.hp <= 0) endRun(g, false, why);
}

function endRun(g, won, why) {
  g.phase = won ? 'won' : 'dead';
  g.outcome = {
    won,
    title: won ? 'THE PASS LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU',
    lines: [
      won ? `Quest complete: ${g.world.quest.title}.` : `Died in region ${regionAt(g.px, g.py)} (${REGION_NAMES[regionAt(g.px, g.py)]}), ${ALTITUDE[regionAt(g.px, g.py)]} m.`,
      won ? 'You came back down a changed pass and lived to tell it.' : `Cause: ${why}. Death ends the run — the seed remembers.`,
      `Turns: ${g.turn}   Beasts felled: ${g.kills}   Regions seen: ${g.visited.size}/9   Seed: ${g.seed}`,
      'Press [R] to climb again on this seed, [N] for a new seed.',
    ],
  };
  say(g, g.outcome.title);
}

export function act(g, action) {
  if (g.phase === 'won' || g.phase === 'dead') return;
  g.braced = false;
  let spent = true;

  if (action.type === 'wait') {
    say(g, 'You hold still, breathing thin air.');
  } else if (action.type === 'brace') {
    g.braced = true;
    say(g, 'You brace behind your pack — next blow blunted, and you counter for 2.');
  } else if (action.type === 'potion') {
    if (!g.pack.potion) { say(g, 'No ember draught left.'); spent = false; }
    else { g.pack.potion--; g.hp = Math.min(g.maxHp, g.hp + 8); say(g, 'Ember draught: +8 HP, warmth floods back.'); }
  } else if (action.type === 'ration') {
    if (!g.pack.ration) { say(g, 'No rations left.'); spent = false; }
    else { g.pack.ration--; g.warmth = g.maxWarmth; g.hp = Math.min(g.maxHp, g.hp + 3); say(g, 'You eat. Warmth restored, +3 HP.'); }
  } else if (action.type === 'flare') {
    if (!g.pack.flare) { say(g, 'No flare to burn.'); spent = false; }
    else {
      g.pack.flare--;
      let scattered = 0;
      for (const b of g.world.beasts) {
        if (b.hp > 0 && Math.max(Math.abs(b.x - g.px), Math.abs(b.y - g.py)) <= 4) {
          b.stunned = 2; b.fleeing = b.kind !== 'beast'; scattered++;
          if (b.kind === 'beast' && !g.questDone) completeQuest(g, 'The flare bursts in the Hollow Beast\'s face — it flees over the ridge, howling!');
        }
      }
      say(g, scattered ? `Flare! ${scattered} beast(s) blinded and scattering.` : 'The flare burns alone. Pretty, though.');
    }
  } else if (action.type === 'throw') {
    spent = throwStone(g, action.dx, action.dy);
  } else if (action.type === 'shove') {
    spent = shove(g, action.dx, action.dy);
  } else if (action.type === 'move') {
    spent = movePlayer(g, action.dx, action.dy);
  } else if (action.type === 'interact') {
    spent = interact(g);
  }
  if (!spent || g.phase === 'won' || g.phase === 'dead') { planIntents(g); return; }

  g.turn++;
  beastsTurn(g);
  if (g.phase === 'won' || g.phase === 'dead') return;
  weatherTurn(g);
  updateExplored(g);
  planIntents(g);
}

function movePlayer(g, dx, dy) {
  const nx = g.px + dx, ny = g.py + dy;
  const beast = beastAt(g, nx, ny);
  if (beast) { attack(g, beast); return true; }
  const t = tileAt(g, nx, ny);
  if (SOLID.has(t)) {
    if (t === TILE.CLUE) readClue(g);
    else if ((t === TILE.CAIRN || t === TILE.SHRINE)) return interact(g);
    else say(g, t === TILE.TREE ? 'Pines bar the way.' : 'Solid rock.');
    return false;
  }
  if (t === TILE.CHASM && !g.gear.has('rope')) {
    say(g, 'A crevasse (v) yawns here. Without a rope, crossing means falling. Find another way — or the rope in region 2.');
    return false;
  }
  g.px = nx; g.py = ny;
  if (t === TILE.CHASM) say(g, 'You inch across the crevasse on your rope.');
  if (t === TILE.ICE && !g.gear.has('crampons')) {
    // Slide one extra tile in the same direction, if it is open.
    const sx = nx + dx, sy = ny + dy;
    if (passable(g, sx, sy) && !beastAt(g, sx, sy)) { g.px = sx; g.py = sy; say(g, 'Ice! Without crampons you slide a tile further.'); }
    else { g.hp -= 1; say(g, 'Ice! You slam to a stop (-1 HP). Crampons would fix this.'); if (g.hp <= 0) endRun(g, false, 'a fall on the ice'); }
  }
  if (t === TILE.WATER) say(g, 'Meltwater soaks your boots. Warmth drains faster here.');
  if (t === TILE.FIRE) {
    g.hp = Math.min(g.maxHp, g.hp + 4); g.warmth = g.maxWarmth;
    say(g, 'A shepherd\'s campfire. You thaw out (+4 HP, warmth full) — but the weather moves on.');
  }
  if (t === TILE.EXIT && g.phase === 'return' && g.questDone) { endRun(g, true); return true; }
  if (t === TILE.EXIT && g.phase === 'climb') say(g, 'The trailhead. The summit is the other way — up.');
  pickup(g);
  return true;
}

function pickup(g) {
  const idx = g.world.items.findIndex((i) => i.x === g.px && i.y === g.py);
  if (idx < 0) return;
  const item = g.world.items.splice(idx, 1)[0];
  const info = GEAR[item.kind];
  if (['potion', 'flare', 'ration'].includes(item.kind)) {
    g.pack[item.kind]++;
    say(g, `Picked up ${info.name} (${info.glyph}) — ${info.use}.`);
  } else if (item.kind === 'stone') {
    g.pack.stone += 3;
    say(g, 'Picked up 3 throwing stones (s) — [t] then a direction: 2 dmg + stun.');
  } else {
    g.gear.add(item.kind);
    say(g, `GEAR: ${info.name} (${info.glyph}) — now you can ${info.use}.`);
  }
}

function readClue(g) {
  if (!g.clueRead) { g.clueRead = true; say(g, g.world.quest.clue); }
  else say(g, 'The clue stone repeats itself. It has never lied.');
}

function interact(g) {
  const q = g.world.quest;
  const nearSummit = Math.max(Math.abs(g.px - g.world.summit.x), Math.abs(g.py - g.world.summit.y)) <= 1;
  const nearClue = Math.max(Math.abs(g.px - g.world.clueSpot.x), Math.abs(g.py - g.world.clueSpot.y)) <= 1;
  if (nearClue) { readClue(g); return false; }
  if (!nearSummit) { say(g, 'Nothing to do here. The summit cairn is in region 9.'); return false; }
  if (g.questDone) { say(g, 'Done here. Get back down to the trailhead (>).'); return false; }
  if (q.id === 'relic') {
    if (!g.gear.has('axe')) { say(g, 'The Sun Relic glows inside blue ice. Bare hands will not chip it — you need the ice axe (region 5).'); return true; }
    completeQuest(g, 'The axe bites, the ice sings, and the Sun Relic comes free in your hands!');
  } else if (q.id === 'curse') {
    if (!g.gear.has('lantern')) { say(g, 'Runes cover the shrine, but in this light they are only scratches. A lantern (region 3) would show their names.'); return true; }
    completeQuest(g, 'By lantern light you read the curse its own name backwards. It breaks like thin ice!');
  } else {
    say(g, 'The Hollow Beast owns this cairn. Wound it below half, or burn a flare in its face.');
    return false;
  }
  return true;
}

function attack(g, beast) {
  const dmg = g.gear.has('axe') ? 5 : 3;
  beast.hp -= dmg;
  say(g, `You hit the ${BEAST_INFO[beast.kind].name} for ${dmg}. (${Math.max(0, beast.hp)}/${beast.maxHp} HP)`);
  if (beast.hp <= 0) killBeast(g, beast);
  else if (beast.kind === 'beast' && beast.hp <= beast.maxHp / 2 && !g.questDone) {
    beast.fleeing = true;
    completeQuest(g, 'Bloodied and beaten, the Hollow Beast breaks and flees over the ridge!');
  }
}

function killBeast(g, beast) {
  g.kills++;
  say(g, `The ${BEAST_INFO[beast.kind].name} is down. The pass is quieter.`);
  if (beast.kind === 'beast' && !g.questDone) completeQuest(g, 'The Hollow Beast is dead. The summit is yours.');
  if (g.world.rng.chance(0.4)) g.world.items.push({ kind: 'ration', x: beast.x, y: beast.y });
}

function throwStone(g, dx, dy) {
  if (!g.pack.stone) { say(g, 'No stones left.'); return false; }
  g.pack.stone--;
  for (let i = 1; i <= 4; i++) {
    const x = g.px + dx * i, y = g.py + dy * i;
    const beast = beastAt(g, x, y);
    if (beast) {
      beast.hp -= 2; beast.stunned = Math.max(beast.stunned, 1);
      say(g, `Stone cracks the ${BEAST_INFO[beast.kind].name}: 2 dmg, stunned — its telegraphed move is cancelled!`);
      if (beast.hp <= 0) killBeast(g, beast);
      return true;
    }
    if (SOLID.has(tileAt(g, x, y))) { say(g, 'The stone clatters off rock.'); return true; }
  }
  say(g, 'The stone sails into the snow.');
  return true;
}

function shove(g, dx, dy) {
  const beast = beastAt(g, g.px + dx, g.py + dy);
  if (!beast) { say(g, 'Nothing there to shove. (Shift+direction shoves an adjacent beast.)'); return false; }
  const nx = beast.x + dx, ny = beast.y + dy;
  const t = tileAt(g, nx, ny);
  if (t === TILE.CHASM || t === TILE.LEDGE) {
    beast.hp = 0;
    say(g, `You shove the ${BEAST_INFO[beast.kind].name} off the ${t === TILE.CHASM ? 'crevasse edge' : 'ledge'}! Terrain does the killing.`);
    killBeast(g, beast);
  } else if (SOLID.has(t) || beastAt(g, nx, ny)) {
    beast.hp -= 2; beast.stunned = Math.max(beast.stunned, 1);
    say(g, `You slam the ${BEAST_INFO[beast.kind].name} into rock: 2 dmg, stunned.`);
    if (beast.hp <= 0) killBeast(g, beast);
  } else {
    beast.x = nx; beast.y = ny; beast.stunned = Math.max(beast.stunned, 1);
    say(g, `Shoved! The ${BEAST_INFO[beast.kind].name} staggers back, its move cancelled.`);
  }
  return true;
}

// ---- the changed pass ----------------------------------------------------
// Completing the quest turns the mountain against you: permanent storm,
// rockfalls sealing two passes, meltwater flooding the low trail, fresh
// wolves on your scent. The way back is not the way up.

function completeQuest(g, how) {
  g.questDone = true;
  g.phase = 'return';
  g.weather = 'storm';
  g.banner = 'QUEST DONE — THE PASS HAS CHANGED. GET BACK TO THE TRAILHEAD (>)';
  say(g, how);
  const rng = g.world.rng;
  let sealed = 0;
  for (const p of rng.shuffle(g.world.passes)) {
    if (sealed >= 2) break;
    if (Math.abs(p.x - g.px) + Math.abs(p.y - g.py) < 10) continue;
    for (let o = -1; o <= 2; o++) {
      const x = p.vertical ? p.x + (o < 1 ? -1 : 0) : p.x + (o === -1 || o === 2 ? o : o);
      const y = p.vertical ? p.y + (o === -1 ? 0 : o === 2 ? 1 : o) : p.y + (o < 1 ? -1 : 0);
      if (x > 0 && y > 0 && x < W - 1 && y < H - 1) g.world.tiles[y][x] = TILE.ROCK;
    }
    sealed++;
  }
  say(g, 'Rockfalls thunder down — two passes are sealed. Scree slopes and detours remain.');
  let flooded = 0;
  for (const p of g.world.trail) {
    if (regionAt(p.x, p.y) <= 3 && rng.chance(0.3) && tileAt(g, p.x, p.y) === TILE.TRAIL) {
      g.world.tiles[p.y][p.x] = TILE.WATER; flooded++;
    }
  }
  say(g, `Meltwater floods ${flooded} stretches of the low trail. A storm sets in for good.`);
  for (const region of [4, 6, 8]) {
    for (let tries = 0; tries < 80; tries++) {
      const x = rng.int(2, W - 3), y = rng.int(2, H - 3);
      if (regionAt(x, y) !== region || SOLID.has(tileAt(g, x, y))) continue;
      if (Math.abs(x - g.px) + Math.abs(y - g.py) < 6) continue;
      g.world.beasts.push({ kind: 'wolf', x, y, hp: 7, maxHp: 7, dmg: 2, intent: null, stunned: 0, fleeing: false });
      break;
    }
  }
  say(g, 'Fresh wolves pick up your scent. The way back is not the way up.');
}

// ---- beasts & weather ----------------------------------------------------

function beastsTurn(g) {
  for (const b of g.world.beasts) {
    if (g.phase === 'dead') return;
    if (b.hp <= 0) continue;
    if (b.stunned > 0) { b.stunned--; continue; }
    const dx = g.px - b.x, dy = g.py - b.y;
    const dist = Math.max(Math.abs(dx), Math.abs(dy));
    const intent = b.intent;

    if (b.fleeing) {
      stepBeast(g, b, -Math.sign(dx), -Math.sign(dy));
      if (dist > 9) b.hp = 0; // gone over the ridge
      continue;
    }
    if (intent && intent.kind === 'lunge') {
      const tx = b.x + intent.dx * 2, ty = b.y + intent.dy * 2;
      if (g.px === tx && g.py === ty || (g.px === b.x + intent.dx && g.py === b.y + intent.dy)) {
        hurt(g, b.dmg + 1, 'a wolf lunge');
        say(g, 'The wolf lunges exactly where it promised!');
        if (g.braced) counter(g, b);
      } else say(g, 'The wolf lunges through empty snow — you read it right.');
      if (passable(g, tx, ty, true) && !beastAt(g, tx, ty) && !(tx === g.px && ty === g.py)) { b.x = tx; b.y = ty; }
      continue;
    }
    if (intent && intent.kind === 'charge') {
      let hit = false;
      for (const [x, y] of intent.tiles) if (x === g.px && y === g.py) hit = true;
      if (hit) { hurt(g, b.dmg + 1, 'an ibex charge'); say(g, 'The ibex charges down its lane and connects!'); if (g.braced) counter(g, b); }
      else say(g, 'The ibex charges past, hooves sparking on scree.');
      const last = intent.tiles[intent.tiles.length - 1] || [b.x, b.y];
      const stopX = last[0] - intent.dx, stopY = last[1] - intent.dy;
      if (passable(g, stopX, stopY, true) && !beastAt(g, stopX, stopY)) { b.x = stopX; b.y = stopY; }
      continue;
    }
    if (intent && intent.kind === 'pounce') {
      if (dist <= 1) { hurt(g, b.dmg, 'a leopard pounce'); say(g, 'The leopard pounces inside its ring!'); if (g.braced) counter(g, b); }
      else say(g, 'The leopard pounces on empty snow.');
      continue;
    }
    if (intent && intent.kind === 'steal') {
      const kinds = ['potion', 'flare', 'ration'].filter((k) => g.pack[k] > 0);
      if (dist <= 1 && kinds.length) {
        const k = kinds[0]; g.pack[k]--;
        say(g, `The raven snatches your ${GEAR[k].name} and is gone! (Stun it, flare it, or keep your distance.)`);
        b.fleeing = true;
      } else if (dist <= 1) { hurt(g, 1, 'a raven peck'); say(g, 'The raven pecks you — nothing worth stealing.'); }
      else stepBeast(g, b, Math.sign(dx), Math.sign(dy));
      continue;
    }
    if (intent && intent.kind === 'maul') {
      if (dist <= 1) { hurt(g, b.dmg, 'the Hollow Beast'); say(g, 'The Hollow Beast mauls you!'); if (g.braced) counter(g, b); }
      continue;
    }
    if (dist <= 7 && dist > 1) stepBeast(g, b, Math.sign(dx), Math.sign(dy));
    else if (dist === 1) { hurt(g, b.dmg, `a ${BEAST_INFO[b.kind].name}`); say(g, `The ${BEAST_INFO[b.kind].name} bites you for ${b.dmg}.`); if (g.braced) counter(g, b); }
    else if (g.world.rng.chance(0.4)) stepBeast(g, b, g.world.rng.int(-1, 1), g.world.rng.int(-1, 1));
  }
}

function counter(g, beast) {
  beast.hp -= 2;
  say(g, `Your brace turns into a counter: 2 dmg to the ${BEAST_INFO[beast.kind].name}.`);
  if (beast.hp <= 0) killBeast(g, beast);
}

function stepBeast(g, b, dx, dy) {
  const tries = [[dx, dy], [dx, 0], [0, dy], [dy, dx], [-dy, dx]];
  for (const [mx, my] of tries) {
    if (!mx && !my) continue;
    const nx = b.x + mx, ny = b.y + my;
    if (nx === g.px && ny === g.py) continue;
    if (passable(g, nx, ny, true) && !beastAt(g, nx, ny)) { b.x = nx; b.y = ny; return; }
  }
}

function weatherTurn(g) {
  const region = regionAt(g.px, g.py);
  if (g.phase === 'climb') {
    if (--g.weatherTurns <= 0) {
      const idx = Math.min(WEATHERS.length - 1, Math.max(0, WEATHERS.indexOf(g.weather) + g.world.rng.int(-1, 1)));
      g.weather = WEATHERS[idx];
      g.weatherTurns = g.world.rng.int(10, 18);
      say(g, `Weather turns: ${g.weather}.`);
    }
  }
  // Cold: altitude + storm drain warmth; the cloak and campfires answer it.
  let drain = 0;
  if (region >= 7) drain += 1;
  if (g.weather === 'storm') drain += 1;
  if (tileAt(g, g.px, g.py) === TILE.WATER) drain += 1;
  if (g.gear.has('cloak')) drain = Math.max(0, drain - 1);
  if (drain > 0) {
    g.warmth -= drain;
    if (g.warmth <= 0) {
      g.warmth = 0; g.hp -= 1;
      say(g, 'You are freezing (-1 HP). Eat, find fire, or get lower.');
      if (g.hp <= 0) endRun(g, false, 'the cold');
    }
  } else if (region <= 3) g.warmth = Math.min(g.maxWarmth, g.warmth + 1);
  // Wind shoves you on the exposed ridge.
  if (g.weather === 'wind' && region === 7 && g.world.rng.chance(0.3)) {
    const nx = g.px + 1;
    if (passable(g, nx, g.py) && !beastAt(g, nx, g.py)) { g.px = nx; say(g, 'A gust shoves you a tile east on the ridge!'); }
  }
}
