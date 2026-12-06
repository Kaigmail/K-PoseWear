import dns from 'node:dns';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { catalogIndex, catalogNames, publishedSite, readCatalog } from './catalog-source.mjs';
import { onRequest } from '../functions/api/proxy.js';
import { localEngine, localRequest } from './local-engine.mjs';
import { myAssets } from './my-assets.mjs';
import { AGENT_PLAN_MODEL, agentPlanCredentials, checkAgentPlanConnection, generateAgentPlan } from './agent-plan.mjs';
// npm start and this process prefer IPv4. This host's IPv6 path to Cloudflare is reset.
dns.setDefaultResultOrder('ipv4first');
const engine = localEngine(process.env);
const agentPlan = agentPlanCredentials(process.env.POSEWEAR_AGENT_PLAN_API_KEY?.trim());

const root = fileURLToPath(new URL('../src/', import.meta.url));
const assetsDirectory = process.env.POSEWEAR_ASSETS_DIR;
const handleAssets = myAssets(assetsDirectory);
const stagedPages = process.env.POSEWEAR_STAGING || fileURLToPath(new URL('../dist/', import.meta.url));
const release = new URL(publishedSite).origin;
const media = 'https://pwimg.0vo.pro';
const port = Number(process.env.PORT || 8787);
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml',
  '.png':'image/png','.webmanifest':'application/manifest+json','.json':'application/json'};
const catalogs = catalogNames;
// Previous successful directory listings. A later remote failure reuses them.
const catalogCache = process.env.POSEWEAR_CATALOG_CACHE || fileURLToPath(new URL('../.cache/remote-catalog/', import.meta.url));
let snapshot;
let galleryWarned;
const statNames = {poses:'pose',depths:'depth',costumes:'cos',anime:'ani',portraits:'por',expressions:'exp',
  hair:'hair',dynasties:'dyn',scenes:'scene',lights:'light',props:'prop',furniture:'furn'};
async function discover() {
  const index = await catalogIndex(process.env.POSEWEAR_CATALOG_URL || publishedSite);
  const data = new Map(), counts = {};
  for (let i = 0; i < catalogs.length; i += 4) {
    await Promise.all(catalogs.slice(i,i+4).map(async name => {
      const {text,items} = await readCatalog(index,name);
      if (!items.length) throw new Error('Empty catalog: '+name);
      const publicItems = items.filter(item => !item.a);
      const key = statNames[name];
      if (key) counts[key] = [publicItems.length, items.length];
      data.set(name,text);
    }));
  }
  return {data,counts};
}
async function writeAtomic(file, text) {
  const temporary = file + '.tmp';
  await fs.writeFile(temporary, text);
  await fs.rename(temporary, file);
}
function persistCatalog(value) {
  fs.mkdir(catalogCache, {recursive:true}).then(async () => {
    await writeAtomic(path.join(catalogCache, 'counts.json'), JSON.stringify(value.counts));
    await Promise.all(catalogs.map(name => writeAtomic(path.join(catalogCache, name + '.json'), value.data.get(name))));
  }).catch(() => {});
}
async function readCatalogCache() {
  try {
    const counts = JSON.parse(await fs.readFile(path.join(catalogCache, 'counts.json'), 'utf8'));
    const data = new Map();
    for (const name of catalogs) {
      const text = await fs.readFile(path.join(catalogCache, name + '.json'), 'utf8');
      const payload = JSON.parse(text);
      const items = Array.isArray(payload) ? payload : payload.items;
      if (!Array.isArray(items) || !items.length) return;
      data.set(name, text);
    }
    for (const key of new Set(Object.values(statNames))) {
      const pair = counts[key];
      if (!Array.isArray(pair) || pair.length !== 2 || pair.some(count => typeof count !== 'number')) return;
    }
    return {data,counts};
  } catch {
    return;
  }
}
// A failed remote directory fetch must not reject the preview document.
function publishedSnapshot() {
  snapshot ??= discover().then(value => {
    persistCatalog(value);
    return { ...value, fromCache: false };
  }).catch(async error => {
    const saved = await readCatalogCache();
    if (saved) {
      console.error('PoseWear 无法读取在线图库目录，改用本地缓存：' + error.message);
      return { ...saved, fromCache: true };
    }
    snapshot = undefined;
    throw error;
  });
  return snapshot;
}
async function gallerySnapshot() {
  try {
    return await publishedSnapshot();
  } catch (error) {
    if (!galleryWarned) {
      galleryWarned = true;
      console.error('PoseWear 图库目录暂不可用，首页改为空图库：' + error.message);
    }
    return null;
  }
}
function streamOut(res, body) {
  const stream = Readable.fromWeb(body);
  // Drop only the aborted response when upstream resets mid-stream instead of crashing the preview process.
  stream.on('error', () => { if (!res.writableEnded) res.destroy(); });
  res.on('error', () => {});
  stream.pipe(res);
}
async function remote(res, url, method, successStatus) {
  const r = await fetch(url, { method });
  const headers = {};
  for (const key of ['content-type','cache-control']) if (r.headers.has(key)) headers[key] = r.headers.get(key);
  res.writeHead(r.ok && successStatus ? successStatus : r.status, headers);
  if (r.body) streamOut(res, r.body); else res.end();
  return r.status;
}
const server = http.createServer(async (req,res) => {
  try {
    const currentPort = server.address().port;
    if (!['127.0.0.1:'+currentPort,'localhost:'+currentPort].includes(req.headers.host)) return res.writeHead(400).end();
    const u = new URL(req.url, 'http://'+req.headers.host);
    if (u.pathname === '/api/agent-plan/credentials') return await agentPlan.handle(req, res, u);
    if (u.pathname === '/api/agent-plan/connectivity') return await checkAgentPlanConnection(req, res, u);
    if (u.pathname === '/api/agent-plan/generate') return await generateAgentPlan(req, res, u, agentPlan.key());
    if (u.pathname.startsWith('/api/my-assets/')) return await handleAssets(req, res, u);
    if (u.pathname.startsWith('/api/local/')) {
      const controller = new AbortController();
      res.once('close',()=>{ if(!res.writableEnded) controller.abort(); });
      const request = new Request(u,{method:req.method,headers:req.headers,signal:controller.signal,
        ...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})});
      const reply = await localRequest(engine,request);
      res.writeHead(reply.status,Object.fromEntries(reply.headers));
      if(reply.body) streamOut(res, reply.body); else res.end();
      return;
    }
    if (u.pathname === '/api/proxy') {
      const request = new Request(u,{method:req.method,headers:req.headers,
        ...(req.method === 'POST' ? {body:Readable.toWeb(req),duplex:'half'} : {})});
      const response = await onRequest({request,env:process.env});
      res.writeHead(response.status,Object.fromEntries(response.headers));
      if (response.body) streamOut(res, response.body); else res.end();
      return;
    }
    if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
    if (u.pathname === '/my-assets/') {
      return res.writeHead(308, { location: '/my-assets' + u.search }).end();
    }
    const name = u.pathname.slice(1).replace(/\.json$/,'');
    if (u.pathname === '/'+name+'.json' && catalogs.includes(name)) {
      const gallery = await gallerySnapshot();
      const body = gallery?.data.get(name);
      if (!body) {
        res.writeHead(503,{'content-type':mime['.json'],'cache-control':'no-store'}).end('[]');
        return;
      }
      res.writeHead(200,{'content-type':mime['.json'],'cache-control':'no-cache'}).end(body);
      return;
    }
    const assetsPage = u.pathname === '/my-assets';
    const rel = assetsPage || u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
    if (/^[a-zA-Z0-9.-]+$/.test(rel) && rel !== '.' && rel !== '..') {
      try {
        let content = await fs.readFile(path.join(root,rel));
        let catalogFromCache = false;
        if (rel === 'index.html' && !assetsPage) {
          const gallery = await gallerySnapshot();
          catalogFromCache = !!gallery?.fromCache;
          const html = content.toString();
          content = gallery
            ? html.replace(/<b data-stat="(\w+)"[^>]*>[^<]*<\/b>/g, (_,key) => {
              const pair = gallery.counts[key];
              if (!pair) return `<b data-stat="${key}" data-n="0" data-na="0">0</b>`;
              const [visible,total] = pair;
              return `<b data-stat="${key}" data-n="${visible}" data-na="${total}">${visible.toLocaleString('en-US')}</b>`;
            })
            : html.replace(/<b data-stat="(\w+)"[^>]*>[^<]*<\/b>/g, (_,key) =>
              `<b data-stat="${key}" data-n="0" data-na="0">0</b>`);
        }
        if (rel === 'index.html') {
          const mode = assetsPage ? ' data-my-assets="1"' : '';
          const keySource = agentPlan.source();
          const agentPlanAttributes = ` data-agent-plan-model="${AGENT_PLAN_MODEL}" data-agent-plan-ready="${keySource ? '1' : '0'}" data-agent-plan-key-source="${keySource}"`;
          const assets = assetsDirectory ? ' data-posewear-assets="1"' : '';
          const cacheAttr = catalogFromCache ? ' data-catalog-cache="1"' : '';
          content = content.toString().replace('<html ', `<html data-posewear-preview="1"${cacheAttr}${mode}${agentPlanAttributes}${assets} `);
          if (assetsPage) content = content.replace(/^.*<link rel="preload" href="poses\.json"[^>]*>\r?\n/m, '');
          if (catalogFromCache) {
            content = content.replace('</body>', '<p id="offlineCatalog" style="position:fixed;z-index:80;top:12px;right:12px;margin:0;padding:4px 10px;border-radius:999px;background:#17130f;color:#fff;font:600 13px/1.4 sans-serif">离线素材</p></body>');
          }
        }
        if (rel === 'index.html' && engine) {
          const preset = engine.preset ? ' data-local-preset="1"' : '';
          content = content.toString().replace('<html ',`<html data-local-engine="${engine.name}"${preset} `);
        }
        if (rel === 'app.js') content = content.toString().replace("const AH='';","const AH='"+media+"/';");
        res.writeHead(200,{'content-type':mime[path.extname(rel)] || 'application/octet-stream','cache-control':'no-store'}).end(content);
        return;
      } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    // Static pages use the theme asset from the same build as their HTML.
    if (/^\/assets\/theme\.[0-9a-f]{10}\.js$/.test(u.pathname)) {
      try {
        const script = await fs.readFile(path.join(stagedPages,u.pathname));
        return res.writeHead(200,{'content-type':mime['.js']}).end(script);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      await remote(res,release+u.pathname,req.method);
      return;
    }
    const seoRoute = /^\/(?:en|pose|costume|anime|portrait|tag)\/[\w/-]*$/.test(u.pathname);
    if (seoRoute) {
      try {
        const html = await fs.readFile(path.join(stagedPages,u.pathname,'index.html'));
        return res.writeHead(200,{'content-type':mime['.html'],'cache-control':'no-cache'}).end(html);
      } catch (error) {
        if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
      }
    }
    if (seoRoute || /^\/[pcareysltf]\/(?:m|i)\/[\w.%-]+\.webp$/.test(u.pathname)) {
      await remote(res,release+u.pathname,req.method);
      return;
    }
    if ((req.headers.accept || '').includes('text/html')) {
      try {
        const html = await fs.readFile(path.join(stagedPages,'404.html'));
        return res.writeHead(404,{'content-type':mime['.html']}).end(html);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      // The published 404 document itself returns 200. Keep the unknown route a 404.
      await remote(res,release+'/404.html',req.method,404);
      return;
    }
    res.writeHead(404).end();
  } catch (error) {
    if (!res.headersSent) res.writeHead(502,{'content-type':'text/plain; charset=utf-8'});
    res.end('Preview unavailable: '+error.message);
  }
});
server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    const nextPort = port === 8788 ? 8789 : 8788;
    console.error(`PoseWear 端口 ${port} 已被占用。可先关闭原来的预览服务，或在 PowerShell 中执行 $env:PORT = '${nextPort}' 后重新运行 npm.cmd start。`);
  } else {
    console.error('PoseWear 无法启动：' + error.message);
  }
  process.exitCode = 1;
});
server.listen(port,'127.0.0.1',() => console.log('PoseWear: http://127.0.0.1:'+server.address().port+'/'));
