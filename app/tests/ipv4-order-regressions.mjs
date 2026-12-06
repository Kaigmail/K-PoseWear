import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
const preview = fileURLToPath(new URL('../scripts/preview.mjs', import.meta.url));
const launcher = await readFile(new URL('../../Start-K-PoseWear.cmd', import.meta.url), 'utf8');
const mcp = await readFile(new URL('../mcp/server.mjs', import.meta.url), 'utf8');
const optionsAt = launcher.indexOf('set "NODE_OPTIONS=--dns-result-order=ipv4first"');
const cdAt = launcher.search(/^\s*cd\b/m);
assert.ok(optionsAt >= 0 && cdAt > optionsAt, 'start script sets ipv4first before cd');
assert.match(mcp, /dns\.setDefaultResultOrder\('ipv4first'\)/);

const env = { ...process.env, PORT: '0', NODE_OPTIONS: '', POSEWEAR_LOCAL_ENGINE: 'off' };
delete env.POSEWEAR_AGENT_PLAN_API_KEY;
const child = spawn(process.execPath, ['--input-type=module', '-e', `
import dns from 'node:dns';
await import(${JSON.stringify(preview)});
console.log('ORDER=' + dns.getDefaultResultOrder());
process.exit(0);
`], { cwd: app, env, stdio: ['ignore', 'pipe', 'pipe'] });
let out = '';
let err = '';
child.stdout.on('data', chunk => { out += chunk; });
child.stderr.on('data', chunk => { err += chunk; });
const [code] = await once(child, 'exit');
assert.equal(code, 0, err || out);
assert.match(out, /ORDER=ipv4first/);
console.log('PASS npm start entrypoint and MCP set dns result order to ipv4first');
