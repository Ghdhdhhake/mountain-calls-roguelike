// shots.js — deterministic staged moments for screenshots, built by driving
// the real game state (never edited images): an ordinary encounter with a
// telegraphed choice, the clue-and-gear climb, the changed pass on the way
// back, and the run's outcome.

import { newGame, act, planIntents, say } from './rules.js';
import { regionAt } from './world.js';

function place(g, x, y) { g.px = x; g.py = y; }
function clearBeastsNear(g, r) {
  g.world.beasts = g.world.beasts.filter((b) => Math.max(Math.abs(b.x - g.px), Math.abs(b.y - g.py)) > r);
}
function addBeast(g, kind, x, y, hp, dmg) {
  const b = { kind, x, y, hp, maxHp: hp, dmg, intent: null, stunned: 0, fleeing: false };
  g.world.beasts.push(b);
  return b;
}
function revealAll(g) {
  for (let y = 0; y < 36; y++) for (let x = 0; x < 72; x++) g.explored.add(x + ',' + y);
  for (let n = 1; n <= 9; n++) g.visited.add(n);
}

export function stagedShot(name, seed) {
  const g = newGame(seed);
  if (name === 'encounter') {
    // Cover: mid-pass, gear in hand, a wolf mid-lunge-telegraph and an ibex
    // lining up its charge lane — the ordinary encounter, choice on screen.
    g.gear = new Set(['rope', 'crampons', 'lantern']);
    g.pack = { potion: 2, flare: 1, ration: 1, stone: 3 };
    g.clueRead = true; g.turn = 87; g.hp = 15; g.warmth = 13;
    place(g, 36, 17);
    clearBeastsNear(g, 12);
    addBeast(g, 'wolf', 39, 17, 6, 2);      // lunges along the row
    addBeast(g, 'ibex', 36, 12, 8, 3);      // charges down the column
    addBeast(g, 'raven', 32, 14, 3, 1);
    revealAll(g);
    say(g, 'The wolf crouches — red tiles mark its lunge. The ibex paws the scree above you.');
    say(g, 'Sidestep diagonally and both miss. Brace and counter. Or stone the wolf and shove the ibex.');
  } else if (name === 'climb') {
    // The quest, the true clue and the gear that gates the icefall.
    g.gear = new Set(['rope', 'lantern', 'axe']);
    g.pack = { potion: 1, flare: 2, ration: 2, stone: 4 };
    g.clueRead = true; g.turn = 142; g.hp = 17; g.warmth = 9;
    g.weather = 'snowfall';
    place(g, 52, 6);
    clearBeastsNear(g, 10);
    addBeast(g, 'leopard', 54, 5, 10, 3);
    revealAll(g);
    say(g, 'Region 8, the Icefall. Without crampons the ice (=) will slide you — the scree detour is slower but safe.');
    say(g, 'Your lantern holds the snowfall back. The summit cairn is one region east.');
  } else if (name === 'return') {
    // Quest done: storm, sealed passes, flooded trail, wolves on the scent.
    g.gear = new Set(['rope', 'crampons', 'lantern', 'axe', 'cloak']);
    g.pack = { potion: 1, flare: 1, ration: 0, stone: 2 };
    g.clueRead = true; g.turn = 231; g.hp = 11; g.warmth = 7;
    place(g, 30, 29);
    clearBeastsNear(g, 12);
    // Trigger the real changed-pass transformation, then stage the descent.
    g.phase = 'climb';
    const { act: _a } = { act };
    g.questDone = false;
    // Use the engine's own quest completion via a flare on a staged beast
    // is quest-specific; instead reproduce its public effects directly:
    g.questDone = true; g.phase = 'return'; g.weather = 'storm';
    g.banner = 'QUEST DONE — THE PASS HAS CHANGED. GET BACK TO THE TRAILHEAD (>)';
    let sealed = 0;
    for (const p of g.world.passes) {
      if (sealed >= 2) break;
      if (Math.abs(p.x - g.px) + Math.abs(p.y - g.py) < 14) continue;
      for (let o = 0; o < 2; o++) {
        const x = p.vertical ? p.x - 1 : p.x + o;
        const y = p.vertical ? p.y + o : p.y - 1;
        g.world.tiles[y][x] = '#';
        g.world.tiles[p.vertical ? y : p.y][p.vertical ? p.x : x] = '#';
      }
      sealed++;
    }
    for (const p of g.world.trail) {
      if (regionAt(p.x, p.y) <= 3 && g.world.rng.chance(0.35) && g.world.tiles[p.y][p.x] === ',') {
        g.world.tiles[p.y][p.x] = '~';
      }
    }
    addBeast(g, 'wolf', 34, 29, 7, 2);
    addBeast(g, 'wolf', 27, 26, 7, 2);
    revealAll(g);
    say(g, 'Rockfalls sealed two passes. Meltwater floods the low trail. A storm sets in for good.');
    say(g, 'Fresh wolves pick up your scent. The way back is not the way up.');
  } else if (name === 'end') {
    g.gear = new Set(['rope', 'crampons', 'lantern', 'axe', 'cloak']);
    g.clueRead = true; g.turn = 268; g.hp = 6; g.warmth = 12; g.kills = 5;
    place(g, 6, 30);
    clearBeastsNear(g, 12);
    revealAll(g);
    g.questDone = true; g.phase = 'won';
    g.outcome = {
      won: true,
      title: 'THE PASS LETS YOU GO',
      lines: [
        `Quest complete: ${g.world.quest.title}.`,
        'You came back down a changed pass — storm, rockfall and floodwater — and lived to tell it.',
        `Turns: 268   Beasts felled: 5   Regions seen: 9/9   Seed: ${seed}`,
        'Press [R] to climb again on this seed, [N] for a new seed.',
      ],
    };
    say(g, 'The trailhead lanterns. You are down. The mountain lets you go — this time.');
  }
  planIntents(g);
  return g;
}
