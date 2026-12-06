import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const starter = fileURLToPath(new URL('../scripts/start-studio.mjs', import.meta.url));
const launcher = await readFile(new URL('../../Start-K-PoseWear.cmd', import.meta.url), 'utf8');
const script = await readFile(new URL('../scripts/start-studio.mjs', import.meta.url), 'utf8');
const optionsAt = launcher.indexOf('set "NODE_OPTIONS=--dns-result-order=ipv4first"');
const cdAt = launcher.search(/^\s*cd\b/m);
assert.ok(optionsAt >= 0 && cdAt > optionsAt);
assert.match(launcher, /\.runtime\\node\.exe/);
assert.match(launcher, /scripts\\start-studio\.mjs/);
assert.match(script, /ComfyUI is not running/);
assert.match(script, /#studio/);
assert.match(script, /127\.0\.0\.1:8188/);

const cache = await mkdtemp(join(tmpdir(), 'posewear-start-'));
const baseEnv = {
  ...process.env,
  PORT: '0',
  NODE_OPTIONS: '',
  POSEWEAR_LOCAL_ENGINE: 'off',
  POSEWEAR_OPEN: '0',
  POSEWEAR_START_EXIT: '1',
  POSEWEAR_CATALOG_URL: 'http://127.0.0.1:9/',
  POSEWEAR_CATALOG_CACHE: cache,
};
delete baseEnv.POSEWEAR_AGENT_PLAN_API_KEY;
delete baseEnv.POSEWEAR_ASSETS_DIR;

function run(env) {
  const child = spawn(process.execPath, [starter], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  return once(child, 'exit').then(([code]) => ({ code, stdout, stderr }));
}

const comfy = http.createServer((req, res) => {
  if (req.url === '/system_stats') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"system":{"os":"fixture"}}');
    return;
  }
  res.writeHead(404).end();
});
await new Promise(resolve => comfy.listen(0, '127.0.0.1', resolve));
try {
  const up = await run({ ...baseEnv, POSEWEAR_LOCAL_URL: 'http://127.0.0.1:' + comfy.address().port });
  assert.equal(up.code, 0, up.stderr);
  assert.match(up.stdout, /ComfyUI is running at http:\/\/127\.0\.0\.1:\d+/);
  assert.match(up.stdout, /POSEWEAR_READY http:\/\/127\.0\.0\.1:\d+\/#studio/);
  const down = await run({ ...baseEnv, POSEWEAR_LOCAL_URL: 'http://127.0.0.1:9' });
  assert.equal(down.code, 0, down.stderr);
  assert.match(down.stderr, /ComfyUI is not running at http:\/\/127\.0\.0\.1:9/);
  assert.match(down.stdout, /POSEWEAR_READY http:\/\/127\.0\.0\.1:\d+\/#studio/);
  console.log('PASS one-click start checks ComfyUI, starts PoseWear, and announces the studio URL');
} finally {
  await new Promise(resolve => comfy.close(resolve));
  await rm(cache, { recursive: true, force: true });
}
