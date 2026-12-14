// v16：/api/proxy 端口、协议与内网拒绝（node 直跑，模拟出站，不打印请求头或正文）
// node tests/v16-proxy.mjs
import { onRequest, classifyHostname } from '../functions/api/proxy.js';
let pass = 0, fail = 0;
const ok = (n, c, d) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (d ? ' :: ' + d : '')); c ? pass++ : fail++; };
const SELF = 'https://posewear.pages.dev';

let fetchCalls = 0;
let forwarded;
function installFetch(handler) {
  fetchCalls = 0;
  forwarded = undefined;
  globalThis.fetch = async (url, init) => {
    fetchCalls += 1;
    forwarded = init && init.headers;
    if (handler) return handler(url, init);
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  };
}

// 默认不注入真实解析，避免单元测试访问网络。resolve: null 表示解析器不可用。
async function call(target, headers = {}, withOrigin = true, extra = {}) {
  installFetch(extra.fetch);
  const h = new Headers(headers);
  if (withOrigin) h.set('origin', SELF);
  if (target) h.set('x-target-url', target);
  const req = new Request(SELF + '/api/proxy', { method: extra.method || 'POST', headers: h, body: extra.method === 'GET' ? undefined : '{}' });
  const r = await onRequest({ request: req, env: {}, resolve: extra.resolve === undefined ? null : extra.resolve });
  await r.text().catch(() => '');
  return { status: r.status, fetchCalls };
}

function detail(r) { return r.status + ' fetch=' + r.fetchCalls; }

let r = await call('https://example.com:8443/v1/images/generations', { 'x-proxy-custom': '1', 'cookie':'test-cookie', 'authorization':'Bearer test-only', 'x-unrelated':'test' });
ok('custom https 非443 端口放行', r.status === 200 && r.fetchCalls === 1, detail(r));
ok('只转发上游必需的请求头', forwarded.get('authorization') === 'Bearer test-only' && !forwarded.has('cookie') && !forwarded.has('x-unrelated'));
r = await call('https://other.example/v1/models', { 'x-proxy-custom':'1' });
ok('任意公网中转可放行', r.status === 200 && r.fetchCalls === 1, detail(r));
r = await call('http://example.com:8080/v1/images/edits', { 'x-proxy-custom': '1' });
ok('custom http 非443 端口放行', r.status === 200 && r.fetchCalls === 1, detail(r));
r = await call('https://api.openai.com:8443/v1/images/generations', {});
ok('官方域名带端口仍拒绝', r.status === 400 && r.fetchCalls === 0, detail(r));
r = await call('https://api.openai.com/v1/images/generations', {});
ok('官方标准 https 仍放行', r.status === 200 && r.fetchCalls === 1, detail(r));
r = await call('https://192.168.1.5:8188/v1/images/generations', { 'x-proxy-custom': '1' });
ok('自定义内网地址仍拒绝', r.status === 403 && r.fetchCalls === 0, detail(r));
r = await call('https://10.1.2.3/v1/images/generations', { 'x-proxy-custom': '1' });
ok('10/8 仍拒绝', r.status === 403 && r.fetchCalls === 0, detail(r));
r = await call('http://127.0.0.1/v1/images/generations', { 'x-proxy-custom': '1' });
ok('127/8 仍拒绝', r.status === 403 && r.fetchCalls === 0, detail(r));
r = await call('http://169.254.169.254/v1/images/generations', { 'x-proxy-custom': '1' });
ok('169.254/16 仍拒绝', r.status === 403 && r.fetchCalls === 0, detail(r));
r = await call('http://localhost/v1/images/generations', { 'x-proxy-custom': '1' });
ok('localhost 仍拒绝', r.status === 403 && r.fetchCalls === 0, detail(r));
r = await call('https://example.com:8443/v1/chat/completions', { 'x-proxy-custom': '1' });
ok('自定义非图片路径仍拒绝', r.status === 403 && r.fetchCalls === 0, detail(r));
r = await call('https://example.com/v1/images/generations', { 'x-proxy-custom': '1' }, false);
ok('无同源来源仍拒绝', r.status === 403 && r.fetchCalls === 0, detail(r));

// ProxyTarget.scheme / hostname / addressClass / custom：拒绝表内不出站，公网 http 与 172.15 仍放行。
const blockedTargets = [
  ['172.16.0.1', 'https://172.16.0.1/v1/images/generations'],
  ['172.31.255.255', 'https://172.31.255.255/v1/images/generations'],
  ['0.0.0.0', 'http://0.0.0.0/v1/images/generations'],
  ['100.64.0.1', 'http://100.64.0.1/v1/images/generations'],
  ['metadata.google.internal', 'http://metadata.google.internal/v1/images/generations'],
  ['bracket ::1', 'http://[::1]/v1/images/generations'],
  ['bracket fc00::1', 'http://[fc00::1]/v1/images/generations'],
];
for (const [name, target] of blockedTargets) {
  r = await call(target, { 'x-proxy-custom': '1' });
  ok('拒绝 ' + name, r.status === 403 && r.fetchCalls === 0, detail(r));
}
ok('去掉方括号的 ::1 为 blocked', classifyHostname('::1') === 'blocked');
ok('去掉方括号的 fc00::1 为 blocked', classifyHostname('fc00::1') === 'blocked');
ok('带方括号的 ::1 为 blocked', classifyHostname('[::1]') === 'blocked');
ok('带方括号的 fc00::1 为 blocked', classifyHostname('[fc00::1]') === 'blocked');
ok('fe80::1 为 blocked', classifyHostname('fe80::1') === 'blocked' && classifyHostname('[fe80::1]') === 'blocked');
ok('metadata.goog 与 .local 为 blocked', classifyHostname('metadata.goog') === 'blocked' && classifyHostname('printer.local') === 'blocked');
r = await call('http://172.15.1.1/v1/images/generations', { 'x-proxy-custom': '1' });
ok('172.15 仍放行', r.status === 200 && r.fetchCalls === 1, detail(r));
r = await call('http://172.32.0.1/v1/images/generations', { 'x-proxy-custom': '1' });
ok('172.32 仍放行', r.status === 200 && r.fetchCalls === 1, detail(r));

r = await call('https://example.com/v1/images/generations', { 'x-proxy-custom': '1' }, true, {
  resolve: async () => ['10.9.8.7'],
});
ok('解析到私网地址则拒绝且不出站', r.status === 403 && r.fetchCalls === 0, detail(r));
r = await call('https://example.com/v1/images/generations', { 'x-proxy-custom': '1' }, true, {
  resolve: async () => ['1.1.1.1'],
});
ok('解析到公网地址仍放行', r.status === 200 && r.fetchCalls === 1, detail(r));

r = await call('https://example.com/v1/images/generations', { 'x-proxy-custom': '1' }, true, {
  fetch: async () => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/secret' } }),
});
ok('重定向只出站一次', r.status === 302 && r.fetchCalls === 1, detail(r));

r = await call('http://172.16.0.1/file.png', { 'x-proxy-kind': 'image' }, true, { method: 'GET' });
ok('图片种类不能放过私网字面量', r.status === 403 && r.fetchCalls === 0, detail(r));

installFetch();
let limited = 0;
let allowedFetches = 0;
for (let i = 0; i < 21; i++) {
  const once = await call('https://example.com/v1/images/generations', { 'x-proxy-custom': '1', 'cf-connecting-ip': '198.51.100.20' });
  if (once.status === 429) limited = i + 1;
  allowedFetches += once.fetchCalls;
}
ok('同一实例第 21 次接口调用被拒绝', limited === 21 && allowedFetches === 20, 'first429=' + limited + ' fetch=' + allowedFetches);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
