(() => {
  'use strict';
  const { createGame, act, view } = globalThis.KleksGame;
  const elements = Object.fromEntries(
    ['scene', 'location', 'enemy', 'enemy-hp', 'party', 'log', 'inventory', 'objective', 'map', 'status']
      .map(id => [id, document.getElementById(id)])
  );
  const controls = [...document.querySelectorAll('button[data-action]')];
  const facingLabel = document.getElementById('facing');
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

  function memberCard(member) {
    const card = node('div', 'member');
    card.dataset.member = member.id;
    const portrait = node('span', 'portrait');
    portrait.setAttribute('aria-hidden', 'true');
    const info = node('div', 'member-info');
    info.append(node('strong', null, member.name),
      vital('HP', member.hp, member.maxHp, member.name),
      vital('MP', member.mp, member.maxMp, member.name));
    card.append(portrait, info);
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

  function render(effect = '') {
    const { room, facing, location, enemy, party, log, inventory, objective, map, status, chest } = view(state);
    const { scene } = elements;
    scene.dataset.room = room;
    scene.dataset.facing = facing;
    scene.dataset.foe = enemy?.id || '';
    scene.dataset.chest = chest ? (chest.opened ? 'open' : 'closed') : 'none';
    scene.dataset.effect = effect;
    const [dx, dy, direction] = headings[facing];
    const y = map.findIndex(row => row.includes('@'));
    const x = map[y].indexOf('@');
    const tileAhead = map[y + dy]?.[x + dx];
    const wall = !tileAhead || tileAhead === '#';
    scene.dataset.wall = String(wall);
    if (facingLabel) facingLabel.textContent = `${direction} (${facing})`;
    scene.setAttribute('aria-label',
      `${location}. Kierunek: ${direction.toLowerCase()}. ${enemy ? enemy.name : wall ? 'Przed tobą jest ściana' : 'Przed tobą jest przejście'}.${chest ? (chest.opened ? ' Otwarta skrzynia.' : ' Zamknięta skrzynia.') : ''}`);
    elements.location.textContent = location;
    elements.enemy.textContent = enemy?.name || 'BRAK WROGÓW';
    const hp = elements['enemy-hp'];
    hp.hidden = !enemy;
    hp.max = enemy?.maxHp || 1;
    hp.value = enemy?.hp || 0;
    hp.setAttribute('aria-label', enemy ? `HP: ${enemy.name}` : 'HP wroga');
    elements.party.replaceChildren(...party.map(memberCard));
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
    elements.map.textContent = map.join('\n');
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
    if (action === 'restart') {
      state = createGame();
    } else {
      state = act(state, action) ?? state;
    }
    render(action);
  }

  controls.forEach(control => control.addEventListener('click', () => dispatch(control.dataset.action)));
  elements.inventory.addEventListener('click', event => {
    const item = event.target.closest('button[data-item]');
    if (item && !item.disabled) dispatch(`item:${item.dataset.item}`);
  });
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
    const action = keys.get(event.key.toLowerCase());
    if (!action) return;
    event.preventDefault();
    dispatch(action);
  });
  render();
})();
