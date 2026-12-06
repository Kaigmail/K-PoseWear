import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogNames } from '../scripts/catalog-source.mjs';

const previewScript = fileURLToPath(new URL('../scripts/preview.mjs', import.meta.url));
const launcher = await readFile(new URL('../../Start-K-PoseWear.cmd', import.meta.url), 'utf8');
const catalog = JSON.stringify([{ id: 'fixture', cat: '春季', ti: '蓝色外套', zh: '蓝色外套', en: 'blue coat' }]);
const resetFetch = `
  globalThis.fetch = async () => {
    throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
  };
`;

function previewEnv(extra) {
  const env = { ...process.env, PORT: '0', NODE_OPTIONS: '', POSEWEAR_LOCAL_ENGINE: 'off', ...extra };
  delete env.POSEWEAR_AGENT_PLAN_API_KEY;
  delete env.POSEWEAR_ASSETS_DIR;
  return env;
}

function startPreview(args, env) {
  const child = spawn(process.execPath, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  const origin = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('preview did not start\n' + stderr + stdout)), 10000);
    const done = () => {
      const match = stdout.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (!match) return;
      clearTimeout(timer);
      resolve(match[0]);
    };
    child.stdout.on('data', done);
    child.once('exit', code => {
      clearTimeout(timer);
      reject(Error('preview exited ' + code + '\n' + stderr));
    });
  });
  return { child, origin, stderr: () => stderr };
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode) return;
  const exited = once(child, 'exit');
  child.kill();
  await exited;
}

async function listen(handler) {
  const server = http.createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return server;
}

async function waitForLog(preview, pattern) {
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    if (pattern.test(preview.stderr())) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.match(preview.stderr(), pattern);
}

async function waitForCache(directory) {
  const files = ['counts.json', ...catalogNames.map(name => name + '.json')];
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const ready = await Promise.all(files.map(name => access(join(directory, name)).then(() => true, () => false)));
    if (ready.every(Boolean)) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw Error('catalog cache was not written');
}

const optionsAt = launcher.indexOf('set "NODE_OPTIONS=--dns-result-order=ipv4first"');
const cdAt = launcher.search(/^\s*cd\b/m);
assert.ok(optionsAt >= 0, 'start script sets NODE_OPTIONS=--dns-result-order=ipv4first');
assert.ok(cdAt > optionsAt, 'NODE_OPTIONS is set before cd');
console.log('PASS start script prefers IPv4 before entering app');

const root = await mkdtemp(join(tmpdir(), 'posewear-gallery-'));
const emptyCache = join(root, 'empty');
const filledCache = join(root, 'filled');
const children = [];
let upstream;
let published = catalog;
try {
  upstream = await listen((req, res) => {
    if (req.url === '/') return res.end('<script src="/app.js"></script>');
    if (req.url === '/app.js') return res.end(JSON.stringify(catalogNames.map(name => name + '.json')));
    if (catalogNames.some(name => req.url === '/' + name + '.json')) {
      return res.writeHead(200, { 'content-type': 'application/json' }).end(published);
    }
    res.writeHead(404).end();
  });
  const catalogURL = 'http://127.0.0.1:' + upstream.address().port + '/';
  const live = startPreview([previewScript], previewEnv({
    POSEWEAR_CATALOG_URL: catalogURL,
    POSEWEAR_CATALOG_CACHE: filledCache,
  }));
  children.push(live.child);
  const liveOrigin = await live.origin;
  const liveHome = await fetch(liveOrigin + '/');
  const liveHtml = await liveHome.text();
  assert.equal(liveHome.status, 200);
  assert.doesNotMatch(liveHtml, /id="offlineCatalog"/);
  assert.match(liveHtml, /data-stat="pose" data-n="1" data-na="1">1</);
  const liveCatalog = await fetch(liveOrigin + '/poses.json');
  assert.equal(liveCatalog.status, 200);
  assert.match(await liveCatalog.text(), /"id":"fixture"/);
  await waitForCache(filledCache);
  await stop(live.child);

  const offlineArgs = ['--import', 'data:text/javascript,' + encodeURIComponent(resetFetch), previewScript];
  const cached = startPreview(offlineArgs, previewEnv({
    POSEWEAR_CATALOG_URL: catalogURL,
    POSEWEAR_CATALOG_CACHE: filledCache,
  }));
  children.push(cached.child);
  const cachedOrigin = await cached.origin;
  const cachedHome = await fetch(cachedOrigin + '/');
  const cachedHtml = await cachedHome.text();
  assert.equal(cachedHome.status, 200);
  assert.match(cachedHome.headers.get('content-type'), /text\/html/);
  assert.doesNotMatch(cachedHtml, /Preview unavailable/);
  assert.match(cachedHtml, /id="offlineCatalog"/);
  assert.match(cachedHtml, /离线素材/);
  assert.match(cachedHtml, /data-catalog-cache="1"/);
  assert.match(cachedHtml, /data-stat="pose" data-n="1" data-na="1">1</);
  const cachedCatalog = await fetch(cachedOrigin + '/poses.json');
  assert.equal(cachedCatalog.status, 200);
  assert.match(await cachedCatalog.text(), /"id":"fixture"/);
  await waitForLog(cached, /改用本地缓存/);
  assert.doesNotMatch(cached.stderr(), /首页改为空图库/);
  const cachedAssets = await fetch(cachedOrigin + '/my-assets');
  assert.equal(cachedAssets.status, 200);
  assert.match(await cachedAssets.text(), /data-my-assets="1"/);
  await stop(cached.child);
  console.log('PASS remote gallery failure serves the cached catalogs');

  published = JSON.stringify([
    { id: 'fixture', cat: '春季', ti: '蓝色外套', zh: '蓝色外套', en: 'blue coat' },
    { id: 'fixture-2', cat: '夏季', ti: '白衬衫', zh: '白衬衫', en: 'white shirt' },
  ]);
  const refreshed = startPreview([previewScript], previewEnv({
    POSEWEAR_CATALOG_URL: catalogURL,
    POSEWEAR_CATALOG_CACHE: filledCache,
  }));
  children.push(refreshed.child);
  const refreshedOrigin = await refreshed.origin;
  const refreshedHome = await fetch(refreshedOrigin + '/');
  const refreshedHtml = await refreshedHome.text();
  assert.equal(refreshedHome.status, 200);
  assert.doesNotMatch(refreshedHtml, /id="offlineCatalog"/);
  assert.match(refreshedHtml, /data-stat="pose" data-n="2" data-na="2">2</);
  let counts;
  const refreshDeadline = Date.now() + 5000;
  while (Date.now() < refreshDeadline) {
    try {
      counts = JSON.parse(await readFile(join(filledCache, 'counts.json'), 'utf8'));
      if (counts.pose?.[0] === 2) break;
    } catch { /* A refresh can replace the cache file between read and parse. */ }
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.deepEqual(counts.pose, [2, 2]);
  await stop(refreshed.child);
  const refreshedOffline = startPreview(offlineArgs, previewEnv({
    POSEWEAR_CATALOG_URL: catalogURL,
    POSEWEAR_CATALOG_CACHE: filledCache,
  }));
  children.push(refreshedOffline.child);
  const refreshedOfflineHtml = await (await fetch((await refreshedOffline.origin) + '/')).text();
  assert.match(refreshedOfflineHtml, /离线素材/);
  assert.match(refreshedOfflineHtml, /data-stat="pose" data-n="2"/);
  await stop(refreshedOffline.child);
  console.log('PASS a successful catalog fetch refreshes the cache and the offline badge follows it');

  await writeFile(join(filledCache, 'counts.json'), '{');
  const broken = startPreview(offlineArgs, previewEnv({
    POSEWEAR_CATALOG_URL: 'http://127.0.0.1:9/',
    POSEWEAR_CATALOG_CACHE: filledCache,
  }));
  children.push(broken.child);
  const brokenOrigin = await broken.origin;
  const brokenHome = await fetch(brokenOrigin + '/');
  assert.equal(brokenHome.status, 200);
  assert.match(await brokenHome.text(), /data-stat="pose" data-n="0"/);
  await stop(broken.child);

  const offline = startPreview(offlineArgs, previewEnv({
    POSEWEAR_CATALOG_URL: 'http://127.0.0.1:9/',
    POSEWEAR_CATALOG_CACHE: emptyCache,
  }));
  children.push(offline.child);
  const origin = await offline.origin;
  const home = await fetch(origin + '/');
  const html = await home.text();
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-type'), /text\/html/);
  assert.doesNotMatch(html, /Preview unavailable/);
  assert.match(html, /data-posewear-preview="1"/);
  assert.match(html, /data-stat="pose" data-n="0" data-na="0">0</);
  assert.match(html, /id="grid"/);
  assert.doesNotMatch(html, /离线素材/);
  const poses = await fetch(origin + '/poses.json');
  assert.equal(poses.status, 503);
  assert.equal(await poses.text(), '[]');
  assert.doesNotMatch(poses.headers.get('content-type') || '', /text\/plain/);
  const assets = await fetch(origin + '/my-assets');
  const assetsHtml = await assets.text();
  assert.equal(assets.status, 200);
  assert.match(assetsHtml, /data-my-assets="1"/);
  assert.doesNotMatch(assetsHtml, /Preview unavailable/);
  const script = await fetch(origin + '/app.js');
  assert.equal(script.status, 200);
  assert.match(await script.text(), /CATALOG_FILES/);
  const style = await fetch(origin + '/style.css');
  assert.equal(style.status, 200);
  await waitForLog(offline, /fetch failed/);
  assert.match(offline.stderr(), /首页改为空图库/);
  console.log('PASS remote gallery ECONNRESET serves an empty gallery instead of HTTP 502');
} finally {
  await Promise.all(children.map(stop));
  if (upstream) await new Promise(resolve => upstream.close(resolve));
  await rm(root, { recursive: true, force: true });
}
