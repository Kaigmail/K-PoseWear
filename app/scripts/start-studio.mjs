import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const preview = fileURLToPath(new URL('./preview.mjs', import.meta.url));
const comfyOrigin = new URL(process.env.POSEWEAR_LOCAL_URL || 'http://127.0.0.1:8188').origin;

try {
  const status = await fetch(comfyOrigin + '/system_stats', { signal: AbortSignal.timeout(3000) });
  if (!status.ok) throw new Error('HTTP ' + status.status);
  console.log('ComfyUI is running at ' + comfyOrigin);
} catch (error) {
  const reason = error.cause?.code || error.message;
  console.error('ComfyUI is not running at ' + comfyOrigin + '. Start ComfyUI Desktop, then generate. PoseWear will still open. (' + reason + ')');
}

const child = spawn(process.execPath, [preview], {
  env: process.env,
  stdio: ['ignore', 'pipe', 'inherit'],
});
const origin = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(Error('PoseWear did not print its address')), 20000);
  let output = '';
  const onExit = code => {
    clearTimeout(timer);
    reject(Error('PoseWear exited ' + code));
  };
  child.once('exit', onExit);
  child.stdout.on('data', chunk => {
    const text = chunk.toString();
    process.stdout.write(text);
    output += text;
    const match = output.match(/http:\/\/127\.0\.0\.1:\d+\//);
    if (!match) return;
    clearTimeout(timer);
    child.off('exit', onExit);
    resolve(match[0]);
  });
});
const studio = origin + '#studio';
console.log('POSEWEAR_READY ' + studio);
if (process.env.POSEWEAR_OPEN !== '0' && process.platform === 'win32') {
  spawn('cmd', ['/c', 'start', '', studio], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}
if (process.env.POSEWEAR_START_EXIT === '1') {
  child.kill();
  await new Promise(resolve => child.once('exit', resolve));
  process.exit(0);
}
const code = await new Promise(resolve => child.once('exit', resolve));
process.exit(code ?? 0);
