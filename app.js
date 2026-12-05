(() => {
  'use strict';
  const { createGame, act, view } = globalThis.KleksGame;
  const elements = Object.fromEntries(
    ['scene', 'location', 'enemy', 'enemy-hp', 'party', 'log', 'inventory', 'objective', 'map', 'status']
      .map(id => [id, document.getElementById(id)])
  );
  const controls = [...document.querySelectorAll('button[data-action]')];
  const facingLabel = document.getElementById('facing');
  const mapDialog = document.getElementById('map-dialog');
  const openMap = document.getElementById('open-map');
  openMap.addEventListener('click', () => mapDialog.showModal());
  document.getElementById('close-map').addEventListener('click', () => mapDialog.close());
  mapDialog.addEventListener('close', () => openMap.focus());
  const headings = {
    N: [0, -1, 'PÓŁNOC'], E: [1, 0, 'WSCHÓD'],
    S: [0, 1, 'POŁUDNIE'], W: [-1, 0, 'ZACHÓD']
  };
  const combatActions = new Set(['attack', 'spell', 'flee']);
  const movement = new Set(['forward', 'back', 'left', 'right']);
  const keys = new Map([
    ['arrowup', 'forward'], ['w', 'forward'], ['arrowdown', 'back'], ['s', 'back'],
    ['arrowleft', 'left'], ['a', 'left'], ['arrowright', 'right'], ['d', 'right'],
    ['1', 'attack'], ['2', 'spell'], ['3', 'item'], ['4', 'flee'], ['e', 'interact'], ['q', 'scout']
  ]);
  let state = createGame();
  let lastLog = '';

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function meter(value, max, label) {
    const element = node('progress');
    element.max = Math.max(1, max);
    element.value = value;
    element.setAttribute('aria-label', label);
    return element;
  }

  function vital(label, value, max, name) {
    const row = node('div', `vital ${label.toLowerCase()}`);
    row.title = `${label} ${value}/${max}`;
    row.append(node('span', null, label), meter(value, max, `${label}: ${name}`));
    return row;
  }

  function memberCard(member, damage = 0) {
    const card = node('div', 'member');
    card.dataset.member = member.id;
    if (damage) card.dataset.hurt = 'true';
    const portrait = node('span', 'portrait');
    portrait.setAttribute('aria-hidden', 'true');
    const info = node('div', 'member-info');
    info.append(node('strong', null, member.name),
      vital('HP', member.hp, member.maxHp, member.name),
      vital('MP', member.mp, member.maxMp, member.name));
    card.append(portrait, info);
    if (damage) card.append(node('span', 'party-damage', `-${damage} HP`));
    return card;
  }

  function inventoryItem(name, tag, active) {
    const item = node(tag, 'item', name);
    item.dataset.icon = /mikstura/i.test(name) ? 'potion'
      : /soczewka/i.test(name) ? 'lens'
      : /laser/i.test(name) ? 'laser'
      : /tonik|eliksir/i.test(name) ? 'tonic'
      : /zwój/i.test(name) ? 'scroll' : 'loot';
    const consumable = ['potion', 'tonic', 'scroll'].includes(item.dataset.icon);
    if (consumable) {
      const button = node('button', 'item', name);
      button.type = 'button';
      button.dataset.item = name;
      button.dataset.icon = item.dataset.icon;
      button.disabled = !active;
      button.setAttribute('aria-label', `Użyj: ${name}`);
      if (tag === 'li') {
        item.className = '';
        delete item.dataset.icon;
        item.replaceChildren(button);
      } else {
        return button;
      }
    }
    return item;
  }

  function render(effect = '', feedback = {}) {
    const { room, facing, location, enemy, party, log, inventory, objective, map, explorationMap, status, chest } = view(state);
    const { scene } = elements;
    scene.dataset.room = room;
    scene.dataset.facing = facing;
    scene.dataset.foe = enemy?.id || '';
    scene.dataset.chest = chest ? (chest.opened ? 'open' : 'closed') : 'none';
    scene.dataset.effect = effect;
    const combatFeedback = document.getElementById('combat-feedback');
    combatFeedback.replaceChildren(...(feedback.enemyDamage ? [node('span', 'enemy-damage', `-${feedback.enemyDamage} HP`)] : []));
    const [dx, dy, direction] = headings[facing];
    const y = map.findIndex(row => row.includes('@'));
    const x = map[y].indexOf('@');
    const tileAhead = map[y + dy]?.[x + dx];
    const wall = !tileAhead || tileAhead === '#';
    scene.dataset.wall = String(wall);
    if (facingLabel) facingLabel.textContent = direction;
    scene.setAttribute('aria-label',
      `${location}. Kierunek: ${direction.toLowerCase()}. ${enemy ? enemy.name : wall ? 'Przed tobą jest ściana' : 'Przed tobą jest przejście'}.${chest ? (chest.opened ? ' Otwarta skrzynia.' : ' Zamknięta skrzynia.') : ''}`);
    elements.location.textContent = location;
    elements.enemy.textContent = enemy?.name || 'BRAK WROGÓW';
    const hp = elements['enemy-hp'];
    hp.hidden = !enemy;
    hp.max = enemy?.maxHp || 1;
    hp.value = enemy?.hp || 0;
    hp.setAttribute('aria-label', enemy ? `HP: ${enemy.name}` : 'HP wroga');
    elements.party.replaceChildren(...party.map(member => memberCard(member, feedback.partyDamage?.[member.id])));
    const logLines = log.slice(-3);
    if (JSON.stringify(logLines) !== lastLog) {
      lastLog = JSON.stringify(logLines);
      elements.log.replaceChildren(...logLines.map(line => node('p', null, line)));
    }
    const inventoryTag = elements.inventory.matches('ul, ol') ? 'li' : 'span';
    const focusedItem = elements.inventory.contains(document.activeElement) ? document.activeElement.dataset.item : null;
    elements.inventory.replaceChildren(...inventory.map(item => inventoryItem(item, inventoryTag, status === 'playing')));
    if (focusedItem) {
      const next = [...elements.inventory.querySelectorAll('button[data-item]')].find(button => button.dataset.item === focusedItem)
        || controls.find(button => button.dataset.action === 'item')
        || controls.find(button => button.dataset.action === 'restart');
      next?.focus({ preventScroll: true });
    }
    elements.objective.textContent = objective;
    elements.map.textContent = explorationMap.join('\n');
    const mapNames = { '#': 'ściana', '@': 'tu jesteś', '·': 'odwiedzone', '?': 'widziane, nieodwiedzone', ' ': 'nieodkryte' };
    elements.map.setAttribute('aria-label', `Mapa, północ u góry. ${explorationMap.map((row, index) =>
      `Rząd ${index + 1}: ${[...row].map(tile => mapNames[tile]).join(', ')}`
    ).join('. ')}`);
    const won = status === 'won';
    const lost = status === 'lost';
    elements.status.textContent = won ? 'ZWYCIĘSTWO' : lost ? 'PORAŻKA' : enemy ? 'WALKA' : 'EKSPLORACJA';
    scene.dataset.status = status;
    for (const control of controls) {
      const { action } = control.dataset;
      control.disabled = action !== 'restart' && (
        won || lost || (!enemy && combatActions.has(action)) || (enemy && (movement.has(action) || action === 'scout'))
      );
    }
  }

  function dispatch(action) {
    if (controls.some(control => control.dataset.action === action && control.disabled)) return;
    const before = view(state);
    if (action === 'restart') {
      state = createGame();
    } else {
      state = act(state, action) ?? state;
    }
    const after = view(state);
    const feedback = {};
    if (action !== 'restart') {
      if (before.enemy && (before.enemy.id === after.enemy?.id || (!after.enemy && state.defeated.includes(before.enemy.id)))) {
        feedback.enemyDamage = Math.max(0, before.enemy.hp - (after.enemy?.hp ?? 0));
      }
      feedback.partyDamage = Object.fromEntries(after.party.map(member => {
        const previous = before.party.find(person => person.id === member.id);
        return [member.id, previous ? Math.max(0, previous.hp - member.hp) : 0];
      }));
      let overlap = Math.min(before.log.length, after.log.length);
      while (overlap && before.log.slice(-overlap).some((line, i) => line !== after.log[i])) overlap--;
      for (const line of after.log.slice(overlap)) {
        const hit = line.match(/zadaje (\d+) pkt\. obrażeń\. Cel: (.+)\.$/);
        const target = hit && after.party.find(member => member.name === hit[2]);
        if (target) feedback.partyDamage[target.id] = Number(hit[1]);
      }
    }
    render(action, feedback);
  }

  controls.forEach(control => control.addEventListener('click', () => dispatch(control.dataset.action)));
  elements.inventory.addEventListener('click', event => {
    const item = event.target.closest('button[data-item]');
    if (item && !item.disabled) dispatch(`item:${item.dataset.item}`);
  });
  document.addEventListener('keydown', event => {
    if (mapDialog.open) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
    const action = keys.get(event.key.toLowerCase());
    if (!action) return;
    event.preventDefault();
    dispatch(action);
  });
  render();
})();
