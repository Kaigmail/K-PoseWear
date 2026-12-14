import { readdirSync, realpathSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const directory = new URL('./', import.meta.url);
// sweep.js 只做截图，页面错误不以非零退出，文件名也不符合套件规则，因此不进入阻断检查。
export const offlineSuites = [
  'build-post-regressions.mjs',
  'creative-update-regressions.js',
  'gallery-fetch-regressions.mjs',
  'ipv4-order-regressions.mjs',
  'start-studio-regressions.mjs',
  'gallery-regressions.js',
  'locale-regressions.js',
  'local-engine-regressions.mjs',
  'local-workspace-regressions.mjs',
  'mcp-regressions.mjs',
  'my-assets-regressions.mjs',
  'polish-regressions.js',
  'pose-pair-regressions.js',
  'pose-picker-regressions.js',
  'provider-connection-regressions.js',
  'reference-regressions.js',
  'theme-regressions.js',
  'v16-proxy.mjs',
  'scan-secrets.mjs',
];
export function isSuiteName(name) {
  return /^v\d+(?:-.*)?\.m?js$/.test(name) || /-regressions\.(?:m?js|cjs)$/.test(name);
}
// preview = 符合套件文件名、且不在离线名单里的差集。新增套件会自动进入预览，不必再手抄文件名。
export function selectSuites(names, argv) {
  const all = names.filter(isSuiteName).sort();
  if (argv.includes('--preview')) return all.filter(name => !offlineSuites.includes(name));
  if (argv.includes('--offline')) return offlineSuites.slice();
  return all;
}
function invokedDirectly() {
  if (!process.argv[1]) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}
if (invokedDirectly()) {
  const suites = selectSuites(readdirSync(directory), process.argv);
  const failed = [];
  for (const suite of suites) {
    console.log('\n'+suite);
    const result = spawnSync(process.execPath, [fileURLToPath(new URL(suite, directory))], {stdio:'inherit'});
    if (result.status !== 0) failed.push(suite);
  }
  console.log(`\n${suites.length - failed.length} / ${suites.length} suites passed`);
  if (failed.length) {
    console.error('Failed suites: '+failed.join(', '));
    process.exitCode = 1;
  }
}
