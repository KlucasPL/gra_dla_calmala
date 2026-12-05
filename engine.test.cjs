const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { createGame, act, view } = require('./engine.js');

const perform = (state, ...actions) => {
  for (const action of actions) assert.equal(act(state, action), state);
  return view(state);
};

test('objective gives actionable controls for the next opportunity and changes with facing', () => {
  const state = createGame();
  assert.match(view(state).objective, /naciśnij E .*Pinokia/i);
  const east = perform(state, 'interact').objective;
  assert.match(east, /biblioteki/i);
  assert.match(east, /naprzód.*W/i);
  assert.match(perform(state, 'left').objective, /prawo.*D/i);
  assert.match(perform(state, 'left').objective, /tył.*S/i);
  assert.match(perform(state, 'left').objective, /lewo.*A/i);
  assert.match(perform(state, 'right', 'back').objective, /pokonaj/i);
});

test('arrival reveals a chest without opening it and then guides the return', () => {
  const state = createGame();
  const approach = perform(state, 'right', 'forward');
  assert.match(approach.objective, /naprzód.*W.*skrzyni/i);
  const arrival = perform(state, 'forward');
  assert.deepEqual(arrival.chest, { opened: false });
  assert.match(arrival.objective, /E.*otworzyć skrzynię/i);
  const opened = perform(state, 'interact');
  assert.deepEqual(opened.chest, { opened: true });
  assert.match(opened.objective, /tył.*S.*wrócić/i);
});

test('map reveals only the tile faced, remembers discoveries on retreat, and resets', () => {
  const state = createGame();
  const initial = view(state).explorationMap;
  assert.ok(Array.isArray(initial), 'the map shows exploration progress');
  assert.deepEqual(initial, [
    '       ', '       ', '       ', ' @?    ',
    '       ', '       ', '       ', '       ',
  ]);
  assert.equal(initial[3][1], '@');
  assert.equal(initial[3][2], '?');
  assert.equal(initial[3][0], ' ');
  assert.equal(initial[2][1], ' ');
  const turned = perform(state, 'left');
  assert.equal(turned.explorationMap[2][1], '#');
  assert.equal(turned.explorationMap[3][0], ' ');
  assert.deepEqual(perform(state, 'forward').explorationMap, turned.explorationMap);
  const battle = perform(state, 'right', 'forward');
  assert.equal(battle.explorationMap[3][1], '·');
  assert.equal(battle.explorationMap[3][2], '@');
  assert.equal(battle.explorationMap[3][3], '?');
  const retreat = perform(state, 'flee');
  assert.equal(retreat.explorationMap[3][1], '@');
  assert.equal(retreat.explorationMap[3][2], '·');
  assert.equal(retreat.explorationMap[2][1], '#');
  assert.deepEqual(perform(state, 'restart').explorationMap, initial);
});

test('moving backward reveals the attempted tile without exposing other directions', () => {
  const state = createGame();
  const blocked = perform(state, 'back');
  assert.equal(blocked.explorationMap[3][0], '#');
  assert.equal(blocked.explorationMap[2][1], ' ');
  assert.equal(blocked.explorationMap[3][1], '@');
  const cellar = perform(state, 'right', 'forward');
  assert.equal(cellar.explorationMap[4][1], '@');
  assert.equal(cellar.explorationMap[5][1], '?');
  const returned = perform(state, 'back');
  assert.equal(returned.explorationMap[4][1], '·');
  assert.equal(returned.explorationMap[3][1], '@');
});

test('classic script exposes the API without CommonJS', () => {
  const sandbox = {};
  runInNewContext(readFileSync(`${__dirname}/engine.js`, 'utf8'), sandbox);
  assert.equal(sandbox.KleksGame.view(sandbox.KleksGame.createGame()).room, 'hall');
});

test('first-person movement respects walls, turns and reverse steps', () => {
  const state = createGame();
  const initial = view(state);
  assert.equal(initial.room, 'hall');
  assert.equal(initial.party[0].name, 'Pan Kleks (Ambroży Kleks)');
  assert.equal(initial.party[0].id, 'kleks');
  assert.equal(initial.party[0].hp, 17);
  assert.equal(initial.party[0].mp, 4);
  assert.equal(initial.facing, 'E');
  assert.ok(initial.map.some(row => row.includes('@')));
  assert.equal(perform(state, 'left', 'forward').facing, 'N');
  assert.equal(view(state).room, 'hall');
  assert.equal(perform(state, 'right', 'forward').enemy.id, 'ink');
  assert.equal(perform(state, 'back').room, 'library');
  assert.equal(perform(state, 'flee').room, 'hall');
  const { enemy, facing } = perform(state, 'right', 'right', 'back');
  assert.equal(facing, 'W');
  assert.equal(enemy.id, 'ink');
  assert.equal(enemy.hp, enemy.maxHp);
});

test('winning route recruits, heals, earns a lens and installs the laser', () => {
  const state = createGame();
  assert.equal(perform(state, 'interact', 'interact').party.length, 2);
  assert.equal(perform(state, 'forward', 'spell').party[0].mp, 2);
  assert.ok(view(state).party[0].hp < view(state).party[0].maxHp);
  assert.equal(perform(state, 'item').inventory.length, 0);
  assert.equal(perform(state, 'attack', 'interact').party.length, 3);
  assert.equal(perform(state, 'forward').enemy.id, 'tin');
  assert.equal(perform(state, 'spell', 'attack', 'attack').room, 'forge');
  assert.equal(perform(state, 'interact', 'forward').room, 'lab');
  assert.equal(perform(state, 'forward').room, 'lab');
  assert.match(perform(state, 'interact').inventory.join(), /laser/i);
  const core = perform(state, 'forward');
  assert.equal(core.enemy.id, 'electrician');
  assert.match(core.enemy.name, /strażnik Wielkiego Elektronika/i);
  const won = perform(state, 'attack', 'attack', 'attack');
  assert.equal(won.status, 'won');
  assert.equal(won.enemy, null);
  assert.ok(won.inventory.includes('Cudowna kula'));
  assert.match(won.log.at(-1), /odzyskujesz cudowną kulę/i);
});

test('a depleted party loses, terminal state is stable, and restart mutates in place', () => {
  const state = createGame();
  const initial = view(state);
  perform(state, 'forward', 'attack', 'attack', 'attack');
  assert.equal(view(state).status, 'lost');
  const defeated = view(state);
  assert.deepEqual(perform(state, 'forward', 'item', 'attack'), defeated);
  assert.deepEqual(perform(state, 'restart'), initial);
});

test('views and game instances do not share mutable data', () => {
  const state = createGame();
  const output = view(state);
  output.party[0].hp = -500;
  output.inventory.length = 0;
  output.log.length = 0;
  assert.deepEqual(view(state), view(createGame()));
  perform(state, 'interact');
  assert.equal(view(createGame()).party.length, 1);
});

test('cellar branches south from the hall, with a one-time potion chest that resets', () => {
  const state = createGame();
  assert.equal(view(state).chest, null);
  assert.match(view(state).objective, /południe|południu/);
  assert.equal(perform(state, 'right', 'forward').room, 'cellar');
  assert.equal(view(state).chest, null);
  assert.deepEqual(perform(state, 'forward').chest, { opened: false });
  const opened = perform(state, 'interact');
  assert.deepEqual(opened.chest, { opened: true });
  assert.deepEqual(opened.inventory, ['Mikstura piegowa', 'Mikstura piegowa']);
  assert.deepEqual(perform(state, 'item').inventory, opened.inventory);
  const mapAtChest = opened.map;
  assert.deepEqual(perform(state, 'forward', 'interact').map, mapAtChest);
  assert.equal(view(state).inventory.length, 2);
  assert.equal(perform(state, 'back', 'back').room, 'hall');
  assert.deepEqual(perform(state, 'forward', 'forward').chest, { opened: true });
  assert.deepEqual(perform(state, 'restart', 'right', 'forward', 'forward').chest, { opened: false });
});

test('archive elixir restores mana; unknown items do not change inventory', () => {
  const state = createGame();
  perform(state, 'interact', 'forward', 'spell', 'attack', 'interact');
  assert.equal(perform(state, 'left', 'forward', 'forward').room, 'archive');
  assert.deepEqual(view(state).chest, { opened: false });
  const elixir = 'Eliksir atramentowy';
  assert.ok(perform(state, 'interact').inventory.includes(elixir));
  assert.equal(perform(state, 'item:nieznany').inventory.length, 2);
  const restored = perform(state, `item:${elixir}`);
  assert.equal(restored.party[0].mp, 4);
  assert.deepEqual(restored.inventory, ['Mikstura piegowa']);
  assert.equal(perform(state, 'back', 'back').room, 'library');
});

test('vault scroll only works in combat; the core is locked until the laser upgrade', () => {
  const state = createGame();
  perform(state, 'interact', 'forward', 'spell', 'attack', 'interact', 'forward', 'spell', 'attack', 'attack');
  assert.equal(view(state).room, 'forge');
  assert.equal(perform(state, 'forward', 'interact', 'forward').room, 'lab');
  assert.equal(view(state).enemy, null);
  assert.equal(perform(state, 'back', 'interact', 'right', 'forward', 'forward', 'forward').room, 'vault');
  assert.deepEqual(view(state).chest, { opened: false });
  const scroll = 'Zwój piegowej iskry';
  assert.ok(perform(state, 'interact', `item:${scroll}`).inventory.includes(scroll));
  const boss = perform(state, 'back', 'back', 'back', 'left', 'forward', 'interact', 'forward');
  assert.equal(boss.enemy.hp, 28);
  const hit = perform(state, `item:${scroll}`);
  assert.equal(hit.enemy.hp, 18);
  assert.equal(hit.party[0].hp, 9);
  assert.ok(!hit.inventory.includes(scroll));
  assert.equal(perform(state, 'attack', 'attack').status, 'won');
});

test('Kleks scouts with his eye and reports traversable cardinal directions for 1 MP', () => {
  const state = createGame();
  const scout = perform(state, 'scout');
  assert.equal(scout.party[0].mp, 3);
  assert.equal(scout.room, 'hall');
  const report = scout.log.at(-1);
  assert.match(report, /oko.*koszyku.*balon/i);
  assert.match(report, /wschód \(E\).*Biblioteka Bajek/);
  assert.match(report, /południe \(S\).*Piwnica Piegów/);
  assert.doesNotMatch(report, /\(N\)|\(W\)/);
  assert.equal(perform(state, 'scout', 'scout', 'scout', 'scout').party[0].mp, 0);
  assert.match(view(state).log.at(-1), /many/i);
});

test('scouting is blocked before spending mana in a fight or a finished game', () => {
  const state = createGame();
  const battle = perform(state, 'forward');
  const blocked = perform(state, 'scout');
  assert.equal(blocked.party[0].mp, battle.party[0].mp);
  assert.equal(blocked.party[0].hp, battle.party[0].hp);
  assert.deepEqual(blocked.enemy, battle.enemy);
  assert.match(blocked.log.at(-1), /walki/i);
  const defeated = perform(state, 'attack', 'attack', 'attack');
  assert.equal(defeated.status, 'lost');
  assert.deepEqual(perform(state, 'scout'), defeated);
});
