const { spawn } = require('node:child_process');
const { mkdtemp, rm, readFile, writeFile } = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const assert = require('node:assert/strict');
const { test } = require('node:test');

test('Chromium: od pierwszego kroku przez finał z laserem po restart; widok mobilny', { timeout: 20_000 }, async () => {
  const profile = await mkdtemp('/tmp/opencode/kleks-browser-');
  const browser = spawn(process.env.CHROMIUM || 'chromium', [
    '--headless', '--no-sandbox', '--disable-gpu', '--no-first-run',
    `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'
  ], { stdio: 'ignore' });
  let socket;
  try {
    let port;
    for (let i = 0; i < 100 && !port; i++) {
      try { [port] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n'); }
      catch { await delay(50); }
    }
    assert.ok(port, 'Chromium exposes DevTools');
    const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    let id = 0;
    const pending = new Map(), exceptions = [];
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails);
      if (message.id) {
        const [resolve, reject] = pending.get(message.id);
        pending.delete(message.id);
        message.error ? reject(new Error(message.error.message)) : resolve(message.result);
      }
    });
    const call = (method, params = {}) => new Promise((resolve, reject) => {
      pending.set(++id, [resolve, reject]);
      socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async expression => {
      const result = await call('Runtime.evaluate', { expression, returnByValue: true });
      assert.equal(result.exceptionDetails, undefined, expression);
      return result.result.value;
    };
    await call('Runtime.enable');
    await call('Page.navigate', { url: pathToFileURL(join(__dirname, 'index.html')).href });
    for (let i = 0; i < 60 && !(await evaluate("document.querySelector('#scene') && document.readyState === 'complete'")); i++) {
      await delay(50);
    }
    const snapshot = () => evaluate(`({
      room: document.querySelector('#scene')?.dataset.room,
      facing: document.querySelector('#scene')?.dataset.facing,
      wall: document.querySelector('#scene')?.dataset.wall,
      party: document.querySelector('#party')?.textContent,
      objective: document.querySelector('#objective')?.textContent
    })`);
    const initial = await snapshot();
    assert.equal(initial.room, 'hall');
    assert.equal(initial.wall, 'false');
    assert.match(initial.party, /Kleks/);
    assert.ok(initial.objective.trim());
    assert.equal(await evaluate("document.querySelector('#inventory button[data-icon=\"potion\"]')?.textContent"), 'Mikstura piegowa');
    const sceneArt = () => evaluate("getComputedStyle(document.querySelector('#scene')).backgroundImage");
    const hallArt = await sceneArt();
    assert.match(hallArt, /url\(/, 'the hall has illustrated scenery');
    await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowLeft', bubbles:true}))");
    const turned = await snapshot();
    assert.notEqual(turned.facing, initial.facing);
    assert.equal(turned.wall, 'true');
    const click = action => evaluate(`document.querySelector('[data-action="${action}"]').click()`);
    await click('right');
    assert.equal((await snapshot()).facing, initial.facing);
    for (const action of ['interact', 'forward', 'attack']) await click(action);
    const combatFeedback = await evaluate(`({
      impact: document.querySelector('#combat-feedback')?.textContent,
      hurt: document.querySelector('.member[data-hurt="true"]')?.textContent,
      enemyHp: document.querySelector('#enemy-hp').value
    })`);
    assert.match(combatFeedback.impact || '', /-5/);
    assert.match(combatFeedback.hurt || '', /Kleks/);
    assert.equal(combatFeedback.enemyHp, 7);
    await click('interact');
    assert.equal(await evaluate("document.querySelector('#combat-feedback')?.textContent"), '');
    assert.equal(await evaluate("!!document.querySelector('.member[data-hurt=\"true\"]')"), false);
    await click('attack');
    assert.match(await evaluate("document.querySelector('#combat-feedback').textContent"), /-5/);
    await click('attack');
    assert.match(await evaluate("document.querySelector('#combat-feedback').textContent"), /-2/);
    assert.equal(await evaluate("!!document.querySelector('.member[data-hurt=\"true\"]')"), false);
    await click('restart');
    await click('forward');
    await click('flee');
    assert.equal(await evaluate("document.querySelector('#combat-feedback').textContent"), '');
    await click('restart');
    for (const action of ['interact', 'forward', 'spell']) await click(action);
    await evaluate("document.querySelector('#inventory button[data-icon=\"potion\"]').click()");
    assert.equal(await evaluate("document.querySelector('#inventory button[data-icon=\"potion\"]')"), null);
    for (const action of [
      'attack', 'interact',
      'forward', 'spell', 'attack', 'attack', 'interact',
      'forward', 'interact', 'forward'
    ]) await click(action);
    const boss = await snapshot();
    assert.equal(boss.room, 'core');
    assert.notEqual(await sceneArt(), hallArt, 'the boss chamber does not reuse the hall backdrop');
    assert.match(boss.party, /Pinokio/);
    assert.match(boss.party, /Czerwony Kapturek/);
    assert.match(await evaluate("document.querySelector('#inventory').textContent"), /laser/i);
    assert.equal(await evaluate("document.querySelector('#enemy-hp').value"), 28);
    for (const height of [1080, 960]) {
      await call('Emulation.setDeviceMetricsOverride', { width: 1920, height, deviceScaleFactor: 1, mobile: false });
      const bounds = await evaluate(`(() => {
        const rect = selector => Math.round(document.querySelector(selector).getBoundingClientRect().bottom);
        return { cabinet: rect('.cabinet'), map: rect('#map'), restart: rect('[data-action="restart"]'),
          width: document.documentElement.scrollWidth };
      })()`);
      assert.ok(bounds.cabinet <= height && bounds.map <= height && bounds.restart <= height && bounds.width <= 1920,
        `1920×${height}: panel gry, mapa i restart mają się mieścić: ${JSON.stringify(bounds)}`);
    }
    if (process.env.KLEKS_SCREENSHOT) {
      await call('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
      const { data } = await call('Page.captureScreenshot');
      await writeFile(process.env.KLEKS_SCREENSHOT, Buffer.from(data, 'base64'));
    }
    for (let i = 0; i < 3; i++) await click('attack');
    assert.match(await evaluate("document.querySelector('#status').textContent"), /ZWYCIĘSTWO/);
    await click('restart');
    assert.deepEqual(await snapshot(), initial);
    const inventoryText = () => evaluate("document.querySelector('#inventory').textContent");
    const initialInventory = await inventoryText();
    for (const action of ['right', 'forward', 'forward']) await click(action);
    assert.equal(await evaluate("document.querySelector('#scene').dataset.chest"), 'closed');
    await click('interact');
    assert.equal(await evaluate("document.querySelector('#scene').dataset.chest"), 'open');
    if (process.env.KLEKS_CHEST_SCREENSHOT) {
      await call('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
      const { data } = await call('Page.captureScreenshot');
      await writeFile(process.env.KLEKS_CHEST_SCREENSHOT, Buffer.from(data, 'base64'));
    }
    const chestLoot = await inventoryText();
    assert.notEqual(chestLoot, initialInventory);
    await click('interact');
    assert.equal(await inventoryText(), chestLoot);
    await click('restart');
    await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', {key:'q', bubbles:true}))");
    assert.match(await evaluate("document.querySelector('#log').textContent"), /oko|balon/i);
    for (const [width, height, mobile] of [[1920, 600, false], [320, 568, true]]) {
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      assert.equal(await evaluate("!!document.querySelector('#open-map')"), true, 'map can be opened');
      await evaluate("document.querySelector('#open-map').focus(); document.querySelector('#open-map').click()");
      const mapBounds = await evaluate(`(() => {
        const dialog = document.querySelector('#map-dialog'), map = document.querySelector('#map');
        const rect = dialog.getBoundingClientRect();
        return {open: dialog.open, fits: rect.top >= 0 && rect.left >= 0 && rect.bottom <= innerHeight && rect.right <= innerWidth,
          mapFits: map.scrollHeight <= map.clientHeight && map.scrollWidth <= map.clientWidth,
          dialogFits: dialog.scrollHeight <= dialog.clientHeight && dialog.scrollWidth <= dialog.clientWidth,
          focusInside: dialog.contains(document.activeElement)};
      })()`);
      assert.deepEqual(mapBounds, { open: true, fits: true, mapFits: true, dialogFits: true, focusInside: true },
        `${width}×${height}: cała mapa i legenda są widoczne bez przewijania`);
      const facingBeforeMapKey = (await snapshot()).facing;
      await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 });
      await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 });
      assert.equal((await snapshot()).facing, facingBeforeMapKey, 'game controls do not fire inside the map');
      if (mobile) {
        await evaluate("document.querySelector('#close-map').click()");
      } else {
        await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      }
      assert.equal(await evaluate("!document.querySelector('#map-dialog').open && document.activeElement.id === 'open-map'"), true);
    }
    assert.deepEqual(exceptions, []);
    await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    assert.equal(await evaluate('document.documentElement.scrollWidth <= 390 && window.innerWidth === 390'), true);
  } finally {
    socket?.close();
    if (browser.exitCode === null && browser.pid) {
      const closed = new Promise(resolve => browser.once('exit', resolve));
      browser.kill();
      await closed;
    }
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
