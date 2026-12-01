import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { catalogNames } from '../scripts/catalog-source.mjs';
import { myAssets } from '../scripts/my-assets.mjs';

const png = await fs.readFile(new URL('./fixtures/person.png', import.meta.url));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'posewear-assets-'));
const assets = path.join(temporary, 'assets');
const outside = path.join(temporary, 'outside');
const blocked = path.join(temporary, 'block-network');
const attempts = path.join(temporary, 'node-attempts');
const childScript = fileURLToPath(new URL('../scripts/preview.mjs', import.meta.url));
const browsers = [];
const servers = [];
const children = [];

async function serve(handler) {
  const server = http.createServer(handler);
  server.listen(0, '127.0.0.1');
  servers.push(server);
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

async function preview(catalog, directory = assets) {
  const guard = `
    import { appendFileSync, existsSync } from 'node:fs';
    const original = globalThis.fetch;
    globalThis.fetch = (request, ...args) => {
      const url = request instanceof Request ? request.url : String(request);
      appendFileSync(${JSON.stringify(attempts)}, url + '\\n');
      if (existsSync(${JSON.stringify(blocked)})) throw Error('Test blocked Node request: ' + url);
      return original(request, ...args);
    };
  `;
  const child = spawn(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(guard), childScript], {
    env: { ...process.env, PORT: '0', POSEWEAR_ASSETS_DIR: directory, POSEWEAR_CATALOG_URL: catalog },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  children.push(child);
  const [output] = await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(([code]) => { throw Error('Preview exited: ' + code); }),
  ]);
  const origin = output.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(origin, 'preview started');
  return origin;
}

const imagePath = id => '/api/my-assets/image?' + new URLSearchParams({ id });

async function observe(context, origin, catalogOrigin) {
  const browserAttempts = [];
  const galleryRequests = [];
  let offline = false;
  const permitted = url => new URL(url).origin === origin;
  context.on('request', request => {
    if (!offline) return;
    const url = new URL(request.url());
    if (!permitted(url)) browserAttempts.push(request.url());
    if (['/', '/index.html', ...catalogNames.map(name => '/' + name + '.json')].includes(url.pathname)) {
      galleryRequests.push(url.pathname);
    }
  });
  await context.route('**/*', route => {
    const url = route.request().url();
    const allowed = permitted(url) || (!offline && new URL(url).origin === catalogOrigin);
    return allowed ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return {
    page,
    async block() {
      offline = true;
      await fs.writeFile(attempts, '');
      await fs.writeFile(blocked, '');
    },
    async verify() {
      assert.deepEqual(browserAttempts, [], 'browser made no outside requests');
      assert.deepEqual(galleryRequests, [], 'browser did not load the online homepage or catalogs');
      assert.equal(await fs.readFile(attempts, 'utf8'), '', 'Node made no upstream requests');
      assert.deepEqual(errors, [], 'no browser errors');
      await fs.unlink(blocked);
      offline = false;
    },
  };
}

async function imageDecodes(image) {
  await image.waitFor();
  const width = await image.evaluate(async element => {
    await element.decode();
    return element.naturalWidth;
  });
  assert.ok(width > 0, 'image decoded');
}

try {
  await fs.mkdir(path.join(assets, '服装', '忽略'), { recursive: true });
  await fs.mkdir(outside);
  await fs.writeFile(path.join(assets, '封面.png'), png);
  await fs.writeFile(path.join(assets, '服装', '忽略', '二级.png'), png);
  await fs.writeFile(path.join(assets, '服装', '图标.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="red"/></svg>');
  await fs.writeFile(path.join(outside, '外部.png'), png);
  await fs.symlink(outside, path.join(assets, '联接'), process.platform === 'win32' ? 'junction' : 'dir');
  await fs.symlink(path.join(assets, '服装', '忽略'), path.join(assets, '内部联接'), process.platform === 'win32' ? 'junction' : 'dir');

  let fixtureOrigin;
  fixtureOrigin = await serve((req, res) => {
    const json = value => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
    if (req.url === '/') return res.end('<script src="/app.js"></script>');
    if (req.url === '/app.js') return res.end(JSON.stringify(catalogNames.map(name => name + '.json')));
    if (req.url === '/sample.png') {
      return res.writeHead(200, { 'content-type': 'image/png', 'access-control-allow-origin': '*' }).end(png);
    }
    const image = fixtureOrigin + '/sample.png';
    return json([{
      id: 'fixture', cat: '春季', ti: '测试外套', zh: '测试外套', en: 'test coat',
      t: image, m: image, i: image, o: image,
      ...(req.url === '/poses.json' ? { angles: ['正面', '侧面'].map(zh => ({ zh, t: image, m: image, i: image, o: image })) } : {}),
    }]);
  });
  const origin = await preview(fixtureOrigin);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  browsers.push(browser);
  const context = await browser.newContext({ locale: 'zh-CN', reducedMotion: 'reduce' });
  const cold = await observe(context, origin, fixtureOrigin);
  await cold.block();
  await cold.page.goto(origin + '/my-assets/');
  assert.equal(cold.page.url(), origin + '/my-assets');
  await cold.page.getByRole('heading', { name: '我的素材', exact: true }).waitFor();
  const list = cold.page.locator('#myAssetsList');
  await imageDecodes(list.getByRole('button', { name: '封面.png' }).locator('img'));
  await imageDecodes(list.getByRole('button', { name: '图标.svg' }).locator('img'));

  const encoded = await cold.page.evaluate(async () => {
    const image = document.querySelector('#myAssetsList img');
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 12;
    canvas.getContext('2d').drawImage(image, 0, 0, 12, 12);
    return ['image/jpeg', 'image/webp'].map(type => canvas.toDataURL(type).split(',')[1]);
  });
  await fs.writeFile(path.join(assets, '服装', '更新 #1.jpeg'), Buffer.from(encoded[0], 'base64'));
  await fs.writeFile(path.join(assets, '样例.webp'), Buffer.from(encoded[1], 'base64'));
  await cold.page.getByRole('button', { name: '刷新', exact: true }).click();
  await imageDecodes(list.getByRole('button', { name: '样例.webp' }).locator('img'));
  await cold.page.getByLabel('分类', { exact: true }).selectOption({ label: '服装' });
  assert.equal(await list.getByRole('button').count(), 2);
  await imageDecodes(list.getByRole('button', { name: '更新 #1.jpeg' }).locator('img'));
  await list.getByRole('button', { name: '更新 #1.jpeg' }).click();
  await imageDecodes(cold.page.locator('#wbBoardCards img'));
  await fs.unlink(path.join(assets, '服装', '更新 #1.jpeg'));
  await list.getByRole('button', { name: '更新 #1.jpeg' }).click();
  await cold.page.getByText('图片已移走或无法读取，请刷新列表。').waitFor();
  await cold.verify();
  console.log('PASS cold offline entry, PNG/JPEG/WebP decoding, refresh, filter, add and missing file; browser=0 Node=0');
  await context.close();

  const usedContext = await browser.newContext({ locale: 'zh-CN', reducedMotion: 'reduce' });
  const used = await observe(usedContext, origin, fixtureOrigin);
  const page = used.page;
  await page.goto(origin + '/#costume');
  await page.locator('#grid .card[data-k="c:fixture"] .phk').click();
  await page.locator('#lbSide button[data-x="fav"]:visible').first().click();
  await page.evaluate(async () => {
    const image = await (await fetch(document.querySelector('#lbImg').src)).blob();
    await WB.db.put({ t: 1, after: image, mode: 'gen', prompt: 'Generated fixture', prov: 'openai' });
  });
  await page.locator('#lbSide button[data-x="try"]:visible').first().click();
  await imageDecodes(page.locator('#wbBoardCards .board-card[data-pk-key="c:fixture"] img'));
  await page.locator('#myAssetsList').getByRole('button', { name: '封面.png' }).click();
  await page.waitForFunction(() => WB._W.extraRefs[0]?.blob.type === 'image/png');
  assert.equal(await page.locator('#wbBoardCards .board-card img').count(), 2);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.evaluate(async () => {
    const end = performance.now() + 5000;
    while (!(await caches.match('/') && await caches.match('/index.html'))) {
      if (performance.now() > end) throw Error('Preview homepage was not cached');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  });
  const priorSelection = await page.evaluate(() => localStorage.getItem('wbSel'));
  assert.ok(priorSelection.includes('c:fixture'));
  await used.block();
  await page.locator('#myAssetsNav').click();
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'existing worker controls offline page');
  await page.locator('#wbBoardCards').getByText('需联网').waitFor();
  assert.equal(await page.locator('#wbBoardCards .board-idx').count(), 0);
  await page.evaluate(() => localStorage.setItem('pwUiLocale', 'en'));
  await page.reload();
  await page.getByRole('button', { name: 'Load online asset' }).first().waitFor();
  await page.evaluate(() => localStorage.removeItem('pwUiLocale'));
  await page.reload();
  await page.locator('#wbBoardCards').getByText('需联网').waitFor();
  await page.locator('#myAssetsList').getByRole('button', { name: '封面.png' }).click();
  await imageDecodes(page.locator('#wbBoardCards img'));
  assert.match(await page.locator('.cv-hub-wire small').textContent(), /1 项输入/);
  assert.equal(await page.locator('#wbBoardCards .board-idx').count(), 1);
  assert.equal(await page.evaluate(() => localStorage.getItem('wbSel')), priorSelection);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('fav'))), ['c:fixture']);
  assert.deepEqual(await page.evaluate(async () => (await WB.db.hist()).map(record => record.prompt)), ['Generated fixture']);
  await page.locator('#studio [data-go=history]').click();
  assert.equal(new URL(page.url()).pathname, '/my-assets');
  await page.locator('#histSec').waitFor();
  await page.goBack();
  await imageDecodes(page.locator('#wbBoardCards img'));
  await used.verify();
  await page.locator('#wbBoardCards [data-cv-card=online-load]').click();
  await imageDecodes(page.locator('#wbBoardCards .board-card[data-pk-key="c:fixture"] img'));
  assert.match(await page.locator('.cv-hub-wire small').textContent(), /2 项输入/);
  await page.locator('#wbBoardCards .board-card[data-pk-key="c:fixture"] [data-cv-card=rm]').click();
  await page.locator('#wbG [data-pick="costume"]').click();
  await page.locator('#pkG [data-k="c:fixture"]').click();
  await page.locator('#pkDone').click();
  await imageDecodes(page.locator('#wbBoardCards .board-card[data-pk-key="c:fixture"] img'));
  assert.equal(await page.locator('#wbBoardCards .board-card img').count(), 2);
  await page.locator('.tabs [data-tab="studio"]').click();
  await page.waitForURL(url => {
    const next = new URL(url);
    return next.pathname === '/' && next.hash === '#studio';
  });
  assert.equal(await page.locator('html').getAttribute('data-my-assets'), null);
  await page.getByRole('heading', { name: '创作工作台', exact: true }).waitFor();
  await imageDecodes(page.locator('#wbBoardCards .board-card[data-pk-key="c:fixture"] img'));
  console.log('PASS existing online selection, registered service worker, local placeholder and online recovery; browser=0 Node=0');
  await page.evaluate(() => localStorage.setItem('wbSel', JSON.stringify({ p: [['p:fixture', 0], ['p:fixture', 1]] })));
  await page.goto(origin + '/my-assets');
  for (const count of [1, 2]) {
    await page.locator('#wbBoardCards [data-cv-card=online-load]').first().click();
    await page.waitForFunction(n => WB._W.poses.length === n, count);
  }
  assert.deepEqual(await page.evaluate(() => WB._W.poses.map(ref => ref.ai)), [0, 1]);
  await page.locator('.step [data-pick="pose"]').click();
  await page.locator('#pkG [data-k="p:fixture"]').click();
  assert.deepEqual(await page.evaluate(() => WB._W.poses.map(ref => ref.ai)), [0]);
  await page.locator('#pkDone').click();
  console.log('PASS restoring two saved angles of the same pose, and the picker removes only the shown angle');
  await usedContext.close();

  const items = (await (await fetch(origin + '/api/my-assets/list')).json()).items;
  assert.equal((await fetch(origin + imagePath('封面.png'))).headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.equal(items.find(item => item.id === '封面.png').category, null);
  assert.equal(items.find(item => item.id === '服装/忽略/二级.png').category, '服装/忽略');
  assert.equal((await fetch(origin + imagePath('服装/忽略/二级.png'))).status, 200);
  assert.equal((await fetch(origin + imagePath('内部联接/二级.png'))).status, 200);
  assert.ok(!items.some(item => item.id.includes('外部.png')));
  for (const id of ['联接/外部.png', '../outside/外部.png', 'missing.png']) {
    assert.equal((await fetch(origin + imagePath(id))).status, 404, id);
  }
  const opened = [];
  async function api(directory) {
    const handler = myAssets(directory, target => opened.push(target));
    return serve((req, res) => handler(req, res, new URL(req.url, 'http://' + req.headers.host)));
  }
  for (const [directory, expected] of [['', 'unconfigured'], [path.join(temporary, 'missing'), 'unreadable'],
    [path.join(assets, '封面.png'), 'unreadable'], [await fs.mkdtemp(path.join(temporary, 'empty-')), 'empty']]) {
    const base = await api(directory);
    assert.equal((await (await fetch(base + '/api/my-assets/list')).json()).state, expected);
  }
  const base = await api(assets);
  const openUrl = base + '/api/my-assets/open';
  assert.equal((await fetch(openUrl, { method: 'POST', headers: { origin: 'https://example.invalid' } })).status, 403);
  assert.equal((await fetch(openUrl + '?' + new URLSearchParams({ path: outside }), {
    method: 'POST', headers: { origin: base, 'x-posewear-local': '1' },
  })).status, 200);
  assert.deepEqual(opened, [await fs.realpath(assets)]);
  console.log('PASS directory states, read boundaries, and configured folder passed to opener');
} finally {
  for (const browser of browsers) await browser.close();
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'exit');
      child.kill();
      await stopped;
    }
  }
  for (const server of servers) {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
  // Unlink the directory junction before recursively cleaning the temporary fixtures.
  for (const link of ['联接', '内部联接']) {
    await fs.unlink(path.join(assets, link)).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
  await fs.rm(temporary, { recursive: true, force: true });
}
