import { Agent, buildConnector, getGlobalDispatcher } from 'undici';

export const AGENT_PLAN_MODEL = 'doubao-seedream-5.0-pro';
const endpoint = 'https://ark.cn-beijing.volces.com/api/plan/v3/images/generations';
const usesEnvProxy = process.env.NODE_USE_ENV_PROXY === '1' || process.execArgv.includes('--use-env-proxy')
  || process.env.NODE_OPTIONS?.split(/\s+/).includes('--use-env-proxy');
// The caller's abort signal controls the wait for the Ark response on either route.
const responseTimeouts = { headersTimeout: 0, bodyTimeout: 0 };
const connectIPv4 = buildConnector({ family: 4, timeout: 15000 });
const handshakeFailures = new WeakSet();
const ipv4 = usesEnvProxy ? undefined : new Agent({ ...responseTimeouts, connect(options, callback) {
  connectIPv4(options, (error, socket) => {
    if (error && ['ECONNRESET', 'ETIMEDOUT'].includes(error.code)) handshakeFailures.add(error);
    callback(error, socket);
  });
} });
const defaultRoute = {
  dispatch(options, handler) {
    return getGlobalDispatcher().dispatch({ ...options, ...responseTimeouts }, handler);
  },
};
const dialErrors = new Set(['UND_ERR_CONNECT_TIMEOUT', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'ECONNREFUSED']);
const sizes = {
  '2:3': '1664x2496', '3:4': '1776x2368', '9:16': '1584x2816',
  '1:1': '2048x2048', '4:3': '2368x1776', '16:9': '2816x1584',
};

const reply = (res, status, body) => res.writeHead(status, {
  'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8',
}).end(JSON.stringify(body));
const fail = (res, status, message) => reply(res, status, { error: { message } });
const fromWorkspace = (req, url) => req.headers.origin === url.origin && req.headers['x-posewear-local'] === '1';

function networkCode(error) {
  const code = error.cause?.code || error.cause?.errors?.find(item => item.code)?.code || error.code;
  return typeof code === 'string' && /^[A-Z0-9_]+$/.test(code) ? code : '';
}

async function requestArk(url, options) {
  try {
    return await fetch(url, { ...options, dispatcher: ipv4 || defaultRoute });
  } catch (error) {
    // Reopen only when DNS or dialing failed before the request was sent.
    if (options.signal.aborted || !(dialErrors.has(error.cause?.code) || handshakeFailures.has(error.cause))) throw error;
    return fetch(url, { ...options, dispatcher: defaultRoute });
  }
}

export async function checkAgentPlanConnection(req, res, url) {
  if (req.method !== 'POST') return fail(res, 405, '此接口仅接受 POST 请求');
  if (!fromWorkspace(req, url)) return fail(res, 403, '请从本机工作台测试方舟连接');
  try {
    const upstream = await requestArk(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(27000),
      redirect: 'error',
    });
    await upstream.body?.cancel();
    return reply(res, 200, { status: upstream.status });
  } catch (error) {
    const code = networkCode(error) || (error.name === 'TimeoutError' ? 'ETIMEDOUT' : '');
    return reply(res, 502, { error: { message: '本机预览无法连接方舟专属端点', code } });
  }
}

async function readJSON(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function downloadResult(value, signal) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !/(^|\.)(volces\.com|bytepluses\.com)$/.test(url.hostname)) {
    throw Error('Invalid Ark result URL');
  }
  const result = await requestArk(url, { signal, redirect: 'error' });
  const contentType = result.headers.get('content-type') || '';
  if (!result.ok || !/^(image\/|application\/octet-stream(?:;|$))/i.test(contentType)) {
    await result.body?.cancel();
    throw Error('Invalid Ark result response');
  }
  return Buffer.from(await result.arrayBuffer()).toString('base64');
}

export function agentPlanCredentials(startupKey) {
  let panelKey = '';
  const source = () => panelKey ? 'panel' : startupKey ? 'startup' : '';
  return {
    source,
    key: () => panelKey || startupKey,
    async handle(req, res, url) {
      if (req.method !== 'POST' && req.method !== 'DELETE') return fail(res, 405, '此接口仅接受 POST 或 DELETE 请求');
      if (!fromWorkspace(req, url)) return fail(res, 403, '请从本机工作台修改方舟设置');
      if (req.method === 'DELETE') {
        panelKey = '';
      } else {
        const input = await readJSON(req).catch(() => null);
        if (typeof input?.key !== 'string' || !input.key.trim()) return fail(res, 400, '请输入方舟 Agent Plan 专属 API Key');
        panelKey = input.key.trim();
      }
      return reply(res, 200, { source: source() });
    },
  };
}

export async function generateAgentPlan(req, res, url, key) {
  if (req.method !== 'POST') return fail(res, 405, '此接口仅接受 POST 请求');
  if (!fromWorkspace(req, url)) return fail(res, 403, '请从本机工作台发起方舟生图');
  if (!key) return fail(res, 503, '请在 API 设置填写方舟 Agent Plan 专属 API Key');
  let input;
  try {
    input = await readJSON(req);
  } catch {
    if (!res.destroyed) return fail(res, 400, '生图请求格式无效');
    return;
  }
  if (res.destroyed) return;
  const { prompt, ratio, model, size, images = [] } = input ?? {};
  if (typeof prompt !== 'string' || !prompt.trim()) return fail(res, 400, '请输入生图提示词');
  if (!Array.isArray(images) || images.some(image => typeof image !== 'string' || !image)) {
    return fail(res, 400, '参考图格式无效');
  }
  const canvasSize = Object.hasOwn(sizes, ratio) ? sizes[ratio] : ratio;

  const controller = new AbortController();
  res.once('close', () => { if (!res.writableEnded) controller.abort(); });
  const redact = value => typeof value === 'string' ? value.split(key).join('***') : undefined;
  let requestId;
  let failureMessage = '本机预览无法连接方舟专属端点';
  try {
    const upstream = await requestArk(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: model || AGENT_PLAN_MODEL, prompt: prompt.trim(),
        size: size || (ratio === 'auto' || !ratio ? '2K' : canvasSize),
        response_format: 'url', output_format: 'png', watermark: false,
        ...(images.length ? { image: images.length === 1 ? images[0] : images } : {}),
      }),
      signal: controller.signal,
      redirect: 'error',
    });
    requestId = redact(upstream.headers.get('x-request-id') || upstream.headers.get('x-tt-logid'));
    failureMessage = '本机预览读取方舟响应时中断';
    const body = await upstream.text();
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      if (upstream.ok) return reply(res, 502, { error: { message: '方舟返回了无法读取的生图结果', request_id: requestId } });
    }
    const image = data?.data?.[0];
    const error = data?.error || image?.error;
    if (!upstream.ok || error) {
      const status = upstream.ok ? 502 : upstream.status;
      return reply(res, status, { error: {
        message: redact(error?.message || data?.message || body) || '方舟生图失败',
        code: redact(error?.code),
        request_id: redact(error?.request_id) || requestId,
      } });
    }
    if (!image?.b64_json && !image?.url) return reply(res, 502, { error: { message: '方舟没有返回图片', request_id: requestId } });
    failureMessage = '方舟已生成图片，但本机预览下载结果失败';
    const b64_json = image.b64_json || await downloadResult(image.url, controller.signal);
    return reply(res, 200, { data: [{ b64_json }], request_id: requestId });
  } catch (error) {
    if (controller.signal.aborted) return;
    const code = networkCode(error);
    if (failureMessage === '本机预览无法连接方舟专属端点' && code === 'ECONNRESET' && !handshakeFailures.has(error.cause)) {
      failureMessage = '方舟连接在返回响应前被重置，尚无法确认请求是否已受理';
    }
    return reply(res, 502, { error: { message: failureMessage, code, request_id: requestId } });
  }
}
