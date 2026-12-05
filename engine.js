(function () {
  'use strict';

  const grid = [
    '#######',
    '##A####',
    '##A####',
    '#HLFWC#',
    '#B#V###',
    '#B#V###',
    '###V###',
    '#######',
  ];
  const areas = {
    H: ['hall', 'Hol Akademii'],
    L: ['library', 'Biblioteka Bajek'],
    F: ['forge', 'Kuźnia Guzików'],
    W: ['lab', 'Laboratorium Kleksa'],
    C: ['core', 'Rdzeń Akademii'],
    B: ['cellar', 'Piwnica Piegów'],
    A: ['archive', 'Archiwum Zaginionych Bajek'],
    V: ['vault', 'Skarbiec Guzików'],
  };
  const directions = ['N', 'E', 'S', 'W'];
  const directionNames = ['północ', 'wschód', 'południe', 'zachód'];
  const steps = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const roomsWithEnemies = { L: 'ink', F: 'tin', C: 'electrician' };
  const enemies = {
    ink: { name: 'Atramentowy Kleks', maxHp: 12, damage: 6 },
    tin: { name: 'Blaszany Strażnik', maxHp: 20, damage: 4 },
    electrician: { name: 'Robot Elektryk — chromowany strażnik Wielkiego Elektronika', maxHp: 28, damage: 8 },
  };
  const potion = 'Mikstura piegowa';
  const elixir = 'Eliksir atramentowy';
  const scroll = 'Zwój piegowej iskry';
  const lens = 'Soczewka pryzmatyczna';
  const laser = 'Ulepszony laser Kleksa';
  const sphere = 'Cudowna kula';
  const branches = {
    cellar: { chestY: 5, reward: potion, deeper: 'południe (S)', exit: 'północ (N) do holu' },
    archive: { chestY: 1, reward: elixir, deeper: 'północ (N)', exit: 'południe (S) do biblioteki' },
    vault: { chestY: 6, reward: scroll, deeper: 'południe (S)', exit: 'północ (N) do kuźni' },
  };

  function member(id, name, maxHp, maxMp) {
    return { id, name, hp: maxHp, maxHp, mp: maxMp, maxMp };
  }

  function createGame() {
    return {
      x: 1, y: 3, heading: 1, status: 'playing', battle: null, entry: null,
      party: [member('kleks', 'Pan Kleks (Ambroży Kleks)', 17, 4)], inventory: [potion],
      defeated: [], pinocchio: false, hood: false, openedChests: [], upgraded: false,
      visited: ['1,3'], known: ['1,3', '2,3'],
      log: [
        'Wielki Elektronik odciął prąd w mojej Akademii i zostawił robota na straży cudownej kuli. Zbiorę drużynę, uruchomię laser i odzyskam kulę!',
        'Piegowa iskra i laser to pomysły stworzone na potrzeby tej gry.',
      ],
    };
  }

  function say(state, text) {
    state.log.push(text);
    if (state.log.length > 10) state.log.shift();
  }

  function blockedBy(state, tile) {
    if (!tile || tile === '#') return 'Kamienna ściana. Tędy nie przejdziesz.';
    if (tile === 'W' && !state.defeated.includes('tin')) {
      return 'Strażnik kuźni blokuje drogę do laboratorium.';
    }
    if (tile === 'C' && !state.upgraded) {
      return 'Pole ochronne rdzenia ustąpi dopiero przed ulepszonym laserem.';
    }
    return null;
  }

  function remember(state, x, y) {
    if (!grid[y]?.[x]) return;
    const position = `${x},${y}`;
    if (!state.known.includes(position)) state.known.push(position);
  }

  function lookAhead(state) {
    const [dx, dy] = steps[state.heading];
    remember(state, state.x + dx, state.y + dy);
  }

  function enter(state, x, y) {
    const tile = grid[y]?.[x];
    remember(state, x, y);
    const obstacle = blockedBy(state, tile);
    if (obstacle) return say(state, obstacle);
    state.entry = [state.x, state.y];
    state.x = x;
    state.y = y;
    const position = `${x},${y}`;
    if (!state.visited.includes(position)) state.visited.push(position);
    lookAhead(state);
    say(state, `Wchodzisz: ${areas[tile][1]}.`);
    const id = roomsWithEnemies[tile];
    if (id && !state.defeated.includes(id)) {
      state.battle = { id, hp: enemies[id].maxHp };
      say(state, `${enemies[id].name} atakuje!`);
    }
  }

  function scout(state) {
    if (state.battle) return say(state, 'Nie możesz wysłać oka na zwiad w trakcie walki.');
    const kleks = state.party.find(person => person.id === 'kleks' && person.hp > 0);
    if (!kleks) return say(state, 'Kleks musi być przytomny, żeby wysłać oko na zwiad.');
    if (!kleks.mp) return say(state, 'Kleksowi brakuje many na zwiad.');
    kleks.mp -= 1;
    const paths = [];
    for (const [index, [dx, dy]] of steps.entries()) {
      const y = state.y + dy;
      const tile = grid[y]?.[state.x + dx];
      if (blockedBy(state, tile)) continue;
      const [room, location] = areas[tile];
      const id = roomsWithEnemies[tile];
      const foe = id && !state.defeated.includes(id) ? ` — wróg: ${enemies[id].name}` : '';
      const chest = branches[room]?.chestY === y && !state.openedChests.includes(room) ? ' — zamknięta skrzynia' : '';
      paths.push(`${directionNames[index]} (${directions[index]}): ${location}${foe}${chest}`);
    }
    say(state, `Kleks wysyła własne oko w koszyku pod balonem. Zwiad: ${paths.join('; ') || 'brak przejść'}.`);
  }

  function counter(state) {
    const target = state.party.find(person => person.hp > 0);
    const enemy = enemies[state.battle.id];
    target.hp = Math.max(0, target.hp - enemy.damage);
    say(state, `${enemy.name} zadaje ${enemy.damage} pkt. obrażeń. Cel: ${target.name}.`);
    if (!target.hp) say(state, `${target.name} pada.`);
    if (!state.party.some(person => person.hp > 0)) {
      state.status = 'lost';
      say(state, 'Drużyna przegrała. Zacznij od nowa, by spróbować ponownie.');
    }
  }

  function interact(state) {
    const tile = grid[state.y][state.x];
    const room = areas[tile][0];
    const branch = branches[room];
    if (branch?.chestY === state.y) {
      if (state.openedChests.includes(room)) return say(state, 'Skrzynia jest już pusta.');
      state.openedChests.push(room);
      state.inventory.push(branch.reward);
      return say(state, `Otwierasz skrzynię. Zdobycz: ${branch.reward}.`);
    }

    switch (tile) {
      case 'H':
        if (!state.pinocchio) {
          state.pinocchio = true;
          state.party.push(member('pinocchio', 'Pinokio', 12, 0));
          return say(state, 'Pinokio dołącza. „Obiecuję, że tym razem nie ucieknę!”');
        }
        break;
      case 'L':
        if (!state.hood) {
          state.hood = true;
          state.party.push(member('hood', 'Czerwony Kapturek', 11, 2));
          return say(state, 'Czerwony Kapturek dołącza i dorzuca do księgi własne zaklęcie.');
        }
        break;
      case 'F':
        if (!state.upgraded && !state.inventory.includes(lens)) {
          state.inventory.push(lens);
          return say(state, 'Z imadła wyjmujesz soczewkę pryzmatyczną. Zanieś ją do laboratorium.');
        }
        break;
      case 'W':
        if (!state.upgraded && state.inventory.includes(lens)) {
          state.inventory.splice(state.inventory.indexOf(lens), 1, laser);
          state.upgraded = true;
          for (const person of state.party) {
            person.hp = person.maxHp;
            person.mp = person.maxMp;
          }
          return say(state, 'Laser ulepszony! Automat Kleksa przywraca drużynie zdrowie i manę.');
        }
        if (!state.upgraded) return say(state, 'Laser potrzebuje soczewki. Leży w imadle kuźni.');
        break;
    }
    say(state, 'Nie ma tu nic więcej do zrobienia.');
  }

  function strike(state, name, damage) {
    const { id } = state.battle;
    say(state, `${name}: ${damage} pkt. obrażeń.`);
    state.battle.hp -= damage;
    if (state.battle.hp > 0) return counter(state);
    state.defeated.push(id);
    state.battle = null;
    say(state, `Pokonano: ${enemies[id].name}.`);
    if (id === 'electrician') {
      state.inventory.push(sphere);
      state.status = 'won';
      say(state, 'Odzyskujesz cudowną kulę i przywracasz zasilanie w Akademii. Czas na święto piegów!');
    }
  }

  function useItem(state, name) {
    if (![potion, elixir, scroll].includes(name)) return say(state, 'Tego przedmiotu nie da się użyć w ten sposób.');
    const index = state.inventory.indexOf(name);
    if (index < 0) {
      return say(state, name === potion ? 'Nie masz mikstury piegowej.' : `Nie masz przedmiotu: ${name}.`);
    }
    if (name === scroll) {
      if (!state.battle) return say(state, 'Zwoju możesz użyć tylko w walce.');
      state.inventory.splice(index, 1);
      return strike(state, scroll, 10);
    }
    const mana = name === elixir;
    const stat = mana ? 'mp' : 'hp';
    const cap = mana ? 'maxMp' : 'maxHp';
    const target = state.party.find(person => person.hp > 0 && person[stat] < person[cap]);
    if (!target) {
      return say(state, mana ? 'Żaden przytomny bohater nie potrzebuje many.' : 'Żaden przytomny bohater nie potrzebuje leczenia.');
    }
    state.inventory.splice(index, 1);
    target[stat] = Math.min(target[cap], target[stat] + (mana ? 3 : 10));
    say(state, `${name} przywraca ${mana ? 'manę' : 'siły'}. Cel: ${target.name}.`);
    if (state.battle) counter(state);
  }

  // Every action returns the original state object; restart replaces its contents in place.
  function act(state, action) {
    if (action === 'restart') return Object.assign(state, createGame());
    if (state.status !== 'playing') return state;
    if (action === 'item' || (typeof action === 'string' && action.startsWith('item:'))) {
      useItem(state, action === 'item' ? potion : action.slice(5));
      return state;
    }
    switch (action) {
      case 'scout':
        scout(state);
        break;
      case 'left':
      case 'right':
      case 'forward':
      case 'back': {
        if (state.battle) {
          say(state, 'Walka blokuje ruch. Wybierz atak, zaklęcie, miksturę albo odwrót.');
        } else if (action === 'left' || action === 'right') {
          state.heading = (state.heading + (action === 'left' ? 3 : 1)) % 4;
          lookAhead(state);
        } else {
          const [dx, dy] = steps[state.heading];
          const sign = action === 'forward' ? 1 : -1;
          enter(state, state.x + dx * sign, state.y + dy * sign);
        }
        break;
      }
      case 'flee':
        if (state.battle) {
          [state.x, state.y] = state.entry;
          state.battle = null;
          lookAhead(state);
          say(state, 'Cofasz się do poprzedniego pola. Wróg odzyskuje siły.');
        }
        break;
      case 'interact':
        if (state.battle) say(state, 'Najpierw pokonaj przeciwnika.');
        else interact(state);
        break;
      case 'attack':
      case 'spell': {
        if (!state.battle) {
          say(state, 'Nie ma tu przeciwnika.');
          break;
        }
        const active = state.party.filter(person => person.hp > 0);
        let damage = state.upgraded ? 10 : 1 + 2 * active.length;
        if (action === 'spell') {
          const caster = active.find(person => person.mp >= 2);
          if (!caster) {
            say(state, 'Brakuje many na zaklęcie.');
            break;
          }
          caster.mp -= 2;
          damage = 7;
        }
        const attackName = action === 'spell' ? 'Piegowa iskra' : state.upgraded ? 'Strzał laserem' : 'Atak drużyny';
        strike(state, attackName, damage);
        break;
      }
    }
    return state;
  }

  function objective(state, room) {
    if (state.status === 'won') return 'Akademia uratowana!';
    if (state.status === 'lost') return 'Spróbuj ponownie. W holu poproś Pinokia o pomoc.';
    if (state.battle) {
      if (state.battle.id === 'electrician') return 'Atak uruchamia laser. Pokonaj strażnika Wielkiego Elektronika i odzyskaj cudowną kulę!';
      return 'Pokonaj wroga. Zaklęcie kosztuje 2 pkt. many; odwrót cofa o jedno pole.';
    }
    const branch = branches[room];
    const guide = direction => {
      const difference = (direction - state.heading + 4) % 4;
      return [
        'Idź naprzód (W / ↑)',
        'Skręć w prawo (D / →), potem idź naprzód (W / ↑)',
        'Idź w tył (S / ↓)',
        'Skręć w lewo (A / ←), potem idź naprzód (W / ↑)',
      ][difference];
    };
    if (branch) {
      const deeper = room === 'archive' ? 0 : 2;
      if (state.openedChests.includes(room)) return `Skrzynia jest już pusta. ${guide((deeper + 2) % 4)}, aby wrócić.`;
      if (state.y === branch.chestY) return 'Naciśnij E (ZBADAJ), aby otworzyć skrzynię.';
      return `${guide(deeper)} do skrzyni albo zawróć.`;
    }
    if (room === 'hall' && !state.pinocchio) {
      return 'Naciśnij E (ZBADAJ), by zaprosić Pinokia. Opcjonalnie: piwnica na południu.';
    }
    if (room === 'library' && !state.hood) {
      return 'Naciśnij E (ZBADAJ), by zaprosić Czerwonego Kapturka. Opcjonalnie: archiwum na północy.';
    }
    if (room === 'forge' && !state.upgraded && !state.inventory.includes(lens)) {
      return 'Naciśnij E (ZBADAJ), by wyjąć soczewkę z imadła. Opcjonalnie: skarbiec na południu.';
    }
    if (room === 'lab' && !state.upgraded) {
      return state.inventory.includes(lens) ? 'Naciśnij E (ZBADAJ), by zainstalować soczewkę i uleczyć drużynę.'
        : `${guide(3)} po soczewkę z kuźni.`;
    }
    const destinations = { hall: 'biblioteki', library: 'kuźni', forge: 'laboratorium', lab: 'rdzenia' };
    const detours = { hall: ' piwnica na południu', library: ' archiwum na północy', forge: ' skarbiec na południu' };
    const detour = detours[room] ? ` Opcjonalnie:${detours[room]}.` : '';
    return `${guide(1)} do ${destinations[room]}.${detour}`;
  }

  function view(state) {
    const [room, location] = areas[grid[state.y][state.x]];
    const battle = state.battle;
    return {
      room, location,
      enemy: battle ? {
        id: battle.id, hp: battle.hp,
        name: enemies[battle.id].name, maxHp: enemies[battle.id].maxHp,
      } : null,
      party: state.party.map(person => ({ ...person })),
      log: [...state.log], inventory: [...state.inventory],
      objective: objective(state, room),
      chest: branches[room]?.chestY === state.y ? { opened: state.openedChests.includes(room) } : null,
      // North-up minimap: # wall, @ player, letters mark areas.
      map: grid.map((row, y) => y === state.y ? row.slice(0, state.x) + '@' + row.slice(state.x + 1) : row),
      explorationMap: grid.map((row, y) => [...row].map((tile, x) =>
        x === state.x && y === state.y ? '@' : !state.known.includes(`${x},${y}`) ? ' '
          : tile === '#' ? '#' : state.visited.includes(`${x},${y}`) ? '·' : '?'
      ).join('')),
      status: state.status, facing: directions[state.heading],
    };
  }

  const api = { createGame, act, view };
  globalThis.KleksGame = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}());
