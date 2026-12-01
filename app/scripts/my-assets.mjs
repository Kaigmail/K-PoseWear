import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

const types = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.avif', 'image/avif'],
  ['.bmp', 'image/bmp'],
  ['.ico', 'image/x-icon'],
  ['.svg', 'image/svg+xml'],
]);
const mime = name => types.get(path.extname(name).toLowerCase());
const inside = (root, target) => {
  const relative = path.relative(root, target);
  return relative && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
};

async function imagePath(root, id) {
  const parts = id.split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || /[\\:\x00]/.test(part)) || !mime(id)) return null;
  const resolved = await fs.realpath(path.join(root, ...parts));
  if (!inside(root, resolved)) return null;
  const info = await fs.stat(resolved, { bigint: true });
  return info.isFile() ? { resolved, info } : null;
}

function openInExplorer(directory) {
  return new Promise((resolve, reject) => {
    const child = spawn('explorer.exe', [directory], { detached: true, stdio: 'ignore', windowsHide: true });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}

export function myAssets(config, openDirectory = openInExplorer) {
  return async function handle(req, res, url) {
    const json = (status, body) => res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
      'cross-origin-resource-policy': 'same-origin',
    }).end(JSON.stringify(body));
    const action = url.pathname.slice('/api/my-assets/'.length);
    if (!['list', 'image', 'open'].includes(action)) return json(404, { state: 'missing' });
    if (req.method !== (action === 'open' ? 'POST' : 'GET')) return json(405, { state: 'method' });
    if (action === 'open' && (req.headers.origin !== url.origin || req.headers['x-posewear-local'] !== '1')) {
      return json(403, { state: 'forbidden' });
    }
    if (!config) return json(404, { state: 'unconfigured' });
    let root, entries;
    try {
      root = await fs.realpath(config);
      if (!(await fs.stat(root)).isDirectory()) throw Error('directory required');
      await fs.access(root, constants.R_OK);
      if (action === 'list') entries = await fs.readdir(root, { withFileTypes: true });
    } catch {
      return json(404, { state: 'unreadable' });
    }

    if (action === 'open') {
      try {
        await openDirectory(root);
        return json(200, { state: 'ok' });
      } catch {
        return json(500, { state: 'open-failed' });
      }
    }
    if (action === 'image') {
      const id = url.searchParams.get('id') || '';
      try {
        const file = await imagePath(root, id);
        if (file) {
          const handle = await fs.open(file.resolved, 'r');
          try {
            const opened = await handle.stat({ bigint: true });
            const current = await imagePath(root, id);
            if (current && opened.isFile() && opened.dev === current.info.dev && opened.ino === current.info.ino) {
              const image = await handle.readFile();
              const type = mime(id);
              return res.writeHead(200, {
                'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
                'cross-origin-resource-policy': 'same-origin',
                ...(type === 'image/svg+xml' ? {
                  'content-security-policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'",
                } : {}),
              }).end(image);
            }
          } finally {
            await handle.close();
          }
        }
      } catch {
        return json(404, { state: 'missing' });
      }
      return json(404, { state: 'missing' });
    }

    const items = [];
    async function scan(entries, category, ancestors) {
      for (const entry of entries) {
        const id = category ? category + '/' + entry.name : entry.name;
        try {
          if (entry.isDirectory() || entry.isSymbolicLink()) {
            const resolved = await fs.realpath(path.join(root, id));
            if (!inside(root, resolved) || ancestors.has(resolved)) continue;
            if ((await fs.stat(resolved)).isDirectory()) {
              const children = await fs.readdir(resolved, { withFileTypes: true });
              await scan(children, id, new Set([...ancestors, resolved]));
              continue;
            }
          }
          if (mime(id) && await imagePath(root, id)) items.push({ id, name: entry.name, category });
        } catch {
          // An entry can disappear or become unreadable during the scan.
        }
      }
    }
    await scan(entries, null, new Set([root]));
    items.sort((a, b) => a.id.localeCompare(b.id, 'zh-CN'));
    return json(200, { state: items.length ? 'ok' : 'empty', items });
  };
}
