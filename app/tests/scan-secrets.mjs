// 扫描当前树。只打印位置、种类和类型，不打印命中原文。
// node tests/scan-secrets.mjs
// node tests/scan-secrets.mjs --self-test
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(dirname(here));
const allowlist = JSON.parse(readFileSync(new URL('./scan-allowlist.json', import.meta.url), 'utf8')).entries;
const skipDirs = new Set(['.git', 'node_modules', 'dist', 'dist-assets', '.cache', '.wrangler', 'screenshots', '__pycache__', 'coverage']);
const textExt = new Set(['.md', '.js', '.mjs', '.cjs', '.json', '.yml', '.yaml', '.html', '.css', '.py', '.ps1', '.cmd', '.toml', '.txt', '.svg', '.sh']);

const detectors = [
  { kind: 'secret', type: '私钥块', re: /-----BEGIN (?:RSA |OPENSSH |EC |DSA |ENCRYPTED )?PRIVATE KEY-----/g },
  { kind: 'secret', type: '云厂商访问键', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { kind: 'secret', type: '代码托管令牌', re: /\b(?:ghp_|gho_|ghu_|ghs_|ghr_|github_pat_|glpat-)[A-Za-z0-9_]{20,}\b/g },
  { kind: 'secret', type: '包令牌', re: /\bnpm_[A-Za-z0-9]{36}\b/g },
  { kind: 'secret', type: 'JWT', re: /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { kind: 'secret', type: '服务商密钥字面量', re: /\bsk-(?:proj-|ant-|or-)?[A-Za-z0-9_-]{20,}\b/g },
  { kind: 'path', type: '用户主目录', re: /[A-Za-z]:\\Users\\[A-Za-z0-9._-]+/gi },
  { kind: 'path', type: '用户主目录', re: /[A-Za-z]:\/Users\/[A-Za-z0-9._-]+/gi },
  { kind: 'path', type: '用户主目录', re: /\/Users\/[A-Za-z0-9._-]+/g },
  { kind: 'path', type: '用户主目录', re: /\/home\/[A-Za-z0-9._-]+/g },
  { kind: 'path', type: 'UNC 个人共享路径', re: /(?:^|[^A-Za-z0-9])\\\\[A-Za-z][A-Za-z0-9.-]{0,40}\\[A-Za-z0-9._$-]+/g },
];

const assignment = /(?:^|[^A-Za-z0-9_])(api[_-]?key|secret|password|passwd|private[_-]?key|token)\s*[:=]\s*(['"])([^'"\n]{20,})\2/gi;
const literalSkip = /^(?:process\.env|os\.environ|Read-Host|YOUR[_-]|changeme|example|placeholder|fixture|test-only|dummy|\$\{)/i;

function allowed(rel, kind, type) {
  return allowlist.some(entry => entry.path === rel && entry.kind === kind && entry.type === type);
}

function findingsInText(rel, text) {
  const found = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const loc = rel + ':' + (i + 1);
    for (const detector of detectors) {
      detector.re.lastIndex = 0;
      if (detector.re.test(line) && !allowed(rel, detector.kind, detector.type)) {
        found.push({ location: loc, kind: detector.kind, type: detector.type });
      }
    }
    assignment.lastIndex = 0;
    let match;
    while ((match = assignment.exec(line))) {
      const value = match[3];
      if (literalSkip.test(value) || value.includes('${') || value.includes('os.environ') || value.includes('process.env')) continue;
      if (/[A-Za-z]/.test(value) && /\d/.test(value) && !allowed(rel, 'secret', '高熵字面量')) {
        found.push({ location: loc, kind: 'secret', type: '高熵字面量' });
      }
    }
  }
  return found;
}

function walk(dir, root, out) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const full = join(dir, name);
    let info;
    try { info = statSync(full); } catch { continue; }
    if (info.isDirectory()) {
      walk(full, root, out);
      continue;
    }
    if (!info.isFile() || info.size > 2_000_000) continue;
    const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
    if (ext && !textExt.has(ext)) continue;
    if (name === 'package-lock.json') continue;
    let text;
    try { text = readFileSync(full, 'utf8'); } catch { continue; }
    if (text.includes('\0')) continue;
    const rel = relative(root, full).split(sep).join('/');
    out.push(...findingsInText(rel, text));
  }
}

function report(found) {
  const seen = new Set();
  for (const item of found) {
    const row = item.kind + '\t' + item.type + '\t' + item.location;
    if (seen.has(row)) continue;
    seen.add(row);
    console.log(row);
  }
  return seen.size;
}

function selfTest() {
  const sample = 'ghp_' + 'Aa1'.repeat(12);
  const dir = mkdtempSync(join(tmpdir(), 'posewear-scan-'));
  const file = join(dir, 'leak.txt');
  try {
    writeFileSync(file, 'token = "' + sample + '"\n');
    const found = findingsInText('leak.txt', readFileSync(file, 'utf8'));
    const output = [];
    const seen = new Set();
    for (const item of found) {
      const row = item.kind + '\t' + item.type + '\t' + item.location;
      if (seen.has(row)) continue;
      seen.add(row);
      output.push(row);
    }
    const text = output.join('\n');
    const leaked = text.includes(sample);
    const failed = found.length > 0 && !leaked;
    if (!failed || leaked) {
      console.log('secret\t夹具未按预期失败\tleak.txt:1');
      process.exitCode = 1;
      return;
    }
    console.log(text);
    console.log('夹具失败且输出不含原文');
    process.exitCode = 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv.includes('--self-test')) {
  selfTest();
} else {
  const found = [];
  walk(repoRoot, repoRoot, found);
  const count = report(found);
  if (count) {
    console.log('发现 ' + count);
    process.exitCode = 1;
  } else {
    console.log('发现 0');
  }
}
