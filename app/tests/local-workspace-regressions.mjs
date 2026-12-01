import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { catalogNames } from '../scripts/catalog-source.mjs';

const input = fileURLToPath(new URL('./fixtures/person.png', import.meta.url));
const output = await readFile(new URL('./fixtures/mk1.png', import.meta.url));
const workflow = fileURLToPath(new URL('../docs/comfyui/img2img-api.json', import.meta.url));
const previewScript = fileURLToPath(new URL('../scripts/preview.mjs', import.meta.url));

const checkpoints = ['fashion/base.safetensors','wardrobe-v2.safetensors'];

async function check(browser, profile) {
  const standard = profile === 'default';
  const comfy = profile !== 'sd-cpp';
  const name = comfy ? 'ComfyUI' : 'sd.cpp';
  const prompt = 'A blue linen outfit, photographed in soft light.';
  const requests = [];
  let reachable = true;
  let receivedPrompt, uploadedImage, receivedCheckpoint, outputNode;
  const upstream = http.createServer(async (req,res) => {
    const json = value => res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(value));
    const url = new URL(req.url, 'http://'+req.headers.host);
    const imageURL = url.origin + '/sample.png';
    const route = url.pathname;
    if (route === '/') return res.end('<script src="/app.js"></script>');
    if (route === '/app.js') return res.end(JSON.stringify(catalogNames.map(n => n+'.json')));
    if (route.endsWith('.json')) {
      const item = {id:'fixture', cat:'春季', ti:'蓝色外套', zh:'蓝色外套', en:'blue coat',
        line:'单人', lineEn:'solo', t:imageURL, m:imageURL, i:imageURL, o:imageURL};
      item.angles = route === '/poses.json' ? [{...item, zh:'正面', en:'front'}] : undefined;
      return json([item]);
    }
    if (route === '/sample.png') return res.writeHead(200,{'content-type':'image/png','access-control-allow-origin':'*'}).end(output);

    requests.push(route);
    if (!reachable) return res.writeHead(503).end('fixture engine is offline');
    if (route === '/object_info/CheckpointLoaderSimple') return json({
      CheckpointLoaderSimple:{input:{required:{ckpt_name:[checkpoints,{}]}}}
    });
    if (route === '/system_stats') return json({system:{os:'fixture'}});
    if (route === '/v1/models') return json({data:[{id:'fixture'}]});
    if (route === '/upload/image' || route === '/v1/images/edits') {
      const form = await new Response(Readable.toWeb(req),{headers:req.headers}).formData();
      const image = form.get(route === '/upload/image' ? 'image' : 'image[]');
      uploadedImage = image && {type:image.type, bytes:Buffer.from(await image.arrayBuffer())};
      if (route === '/upload/image') return json({name:'fixture.jpg'});
      receivedPrompt = form.get('prompt');
      return json({data:[{b64_json:output.toString('base64')}]});
    }
    if (route === '/prompt') {
      const {prompt:graph} = await new Response(Readable.toWeb(req)).json();
      const nodes = Object.entries(graph);
      receivedPrompt = nodes.find(([,node])=>node._meta?.title==='PoseWear Prompt')?.[1].inputs.text;
      receivedCheckpoint = nodes.find(([,node])=>node.class_type==='CheckpointLoaderSimple')?.[1].inputs.ckpt_name;
      outputNode = nodes.find(([,node])=>node._meta?.title==='PoseWear Output')?.[0];
      return json({prompt_id:'demo-job'});
    }
    if (route === '/history/demo-job') return json({'demo-job':{outputs:{[outputNode]:{images:[{filename:'result.png',type:'output'}]}}}});
    if (route === '/view') return res.writeHead(200,{'content-type':'image/png'}).end(output);
    res.writeHead(404).end();
  });
  upstream.listen(0,'127.0.0.1');
  await once(upstream,'listening');
  const origin = 'http://127.0.0.1:'+upstream.address().port;
  const env = {...process.env, PORT:'0', POSEWEAR_CATALOG_URL:origin, POSEWEAR_LOCAL_URL:origin};
  delete env.POSEWEAR_LOCAL_ENGINE;
  delete env.POSEWEAR_COMFY_WORKFLOW;
  if (!standard) env.POSEWEAR_LOCAL_ENGINE = comfy ? 'comfyui' : 'sd-cpp';
  if (profile === 'workflow') env.POSEWEAR_COMFY_WORKFLOW = workflow;
  const preview = spawn(process.execPath,[previewScript],{stdio:['ignore','pipe','inherit'],env});
  const context = await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce',locale:'zh-CN'});
  try {
    const lines = createInterface({input:preview.stdout});
    const {value} = await lines[Symbol.asyncIterator]().next();
    const url = value?.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
    assert.ok(url, 'local preview started');
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://**', route => route.abort());
    await page.goto(url+'#studio');
    await page.locator('#wbCfg').click();
    const save = page.locator('#cfSave');
    const checkpoint = page.locator('#cfCheckpoint');
    const testConnection = page.locator('#cfTest');
    const status = page.locator('#cfMsg');
    if (standard) {
      assert.equal(await page.locator('[name=prov]:checked').inputValue(),'openai');
      assert.ok(await page.locator('#cfKey').isVisible());
      await page.locator('[name=prov][value=local]').check();
      assert.ok(await checkpoint.isVisible());
      assert.equal(await checkpoint.inputValue(),'');
      if (await save.isEnabled()) await save.click();
      assert.ok(await page.locator('#cfg').isVisible());
      assert.equal(await page.evaluate(()=>WB._cfg.prov),'openai');

      // An older local preset can lack a checkpoint. It still needs a model before generating.
      await page.evaluate(()=>localStorage.setItem('wbCfg',JSON.stringify({prov:'local',model:'',key:''})));
      await page.reload();
      await page.locator('#trayFab').click();
      await page.locator('#tgPrompt').fill('Missing checkpoint');
      await page.locator('#tgGo').click();
      await checkpoint.waitFor();
      assert.equal(await page.evaluate(()=>WB.configured()),false);
      assert.equal(requests.filter(r=>r==='/prompt'||r==='/upload/image').length,0);
      reachable = false;
      const [failure] = await Promise.all([
        page.waitForResponse(r=>r.url().endsWith('/api/local/status')),
        testConnection.click()
      ]);
      assert.ok(!failure.ok());
      await page.locator('#cfMsg.bad').waitFor();
      assert.doesNotMatch(await status.innerText(),/已连接/);
      assert.equal(await checkpoint.inputValue(),'');
      reachable = true;
    } else {
      assert.equal(await page.locator('[name=prov]:checked').inputValue(),'local');
      assert.ok(await checkpoint.isHidden());
    }
    assert.ok(await page.locator('#cfKey').isHidden());
    const [connection] = await Promise.all([
      page.waitForResponse(r=>r.url().endsWith('/api/local/status')),
      testConnection.click()
    ]);
    assert.ok(connection.ok());
    await status.filter({hasText:'已连接'}).waitFor();
    if (standard) {
      assert.deepEqual((await connection.json()).checkpoints,checkpoints);
      await checkpoint.locator('option').filter({hasText:checkpoints[1]}).waitFor({state:'attached'});
      assert.deepEqual(await checkpoint.locator('option').evaluateAll(options=>options.map(o=>o.value).filter(Boolean)), checkpoints);
      assert.equal(await checkpoint.inputValue(),'');
      if (await save.isEnabled()) await save.click();
      assert.ok(await page.locator('#cfg').isVisible());
      await checkpoint.selectOption(checkpoints[1]);
    }
    await save.click();
    if (standard) {
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('wbCfg')).checkpoint),checkpoints[1]);
      await page.locator('#trayMin').click();
    }
    let expectedReference;
    if (comfy) {
      await page.locator('[data-mode=gen]').click();
      await page.locator('#wbGFile').setInputFiles(input);
      await page.locator('#wbG .pick').waitFor();
      expectedReference = await page.evaluate(async()=>{
        const bytes = await crypto.subtle.digest('SHA-256',await WB._W.garments[0].blob.arrayBuffer());
        return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
      });
      await page.locator('details.adv summary').click();
      await page.locator('#wbNeutral').uncheck();
      await page.locator('#wbPrompt').fill(prompt);
      await page.locator('#wbGo').click();
      await page.locator('#wbAfter[src^=blob]').waitFor();
      await page.locator('#personalMenu summary').click();
      await page.locator('.tabs [data-tab=history]').click();
    } else {
      await page.locator('#trayFab').click();
      assert.equal(await page.locator('#tgProv').textContent(),name);
      await page.locator('#tray [data-add=costume]').click();
      await page.locator('#pkG [data-k]').click();
      await page.locator('#pkDone').click();
      await page.locator('#tgPrompt').fill(prompt);
      await page.locator('#tgGo').click();
      await page.locator('#tgRes button').click();
      await page.locator('#tgViewImg[src^=blob]').waitFor();
      await page.locator('#tgHist').click();
    }
    const card = page.locator('#histGrid .hist-card');
    await card.waitFor();
    const recordedModel = standard ? checkpoints[1] : name;
    assert.ok((await card.innerText()).includes(recordedModel));
    await page.reload();
    await card.waitFor();
    const record = await page.evaluate(async () => {
      const [r] = await WB.db.hist();
      return {model:r.model, provider:r.prov, bytes:[...new Uint8Array(await r.after.arrayBuffer())]};
    });
    assert.equal(record.model,recordedModel);
    assert.equal(record.provider,'local');
    assert.deepEqual(Buffer.from(record.bytes),output);
    assert.ok(receivedPrompt?.includes(prompt));
    assert.equal(uploadedImage.type,'image/jpeg');
    if (comfy) {
      assert.equal(createHash('sha256').update(uploadedImage.bytes).digest('hex'),expectedReference);
      assert.equal(receivedPrompt,prompt);
      assert.equal(receivedCheckpoint, standard ? checkpoints[1] : 'YOUR_CHECKPOINT.safetensors');
    }
    assert.deepEqual(requests.filter(r=>!['/system_stats','/object_info/CheckpointLoaderSimple','/v1/models'].includes(r)),
      comfy ? ['/upload/image','/prompt','/history/demo-job','/view'] : ['/v1/images/edits']);
    assert.deepEqual(errors,[]);
    if (standard) console.log('PASS cloud default, local model required, failed connection, live checkpoint selection');
    console.log('PASS '+profile+' local preview, browser generation, displayed result and persisted history');
  } finally {
    await context.close();
    if (preview.exitCode === null && preview.signalCode === null) {
      const stopped = once(preview,'exit');
      preview.kill();
      await stopped;
    }
    upstream.closeAllConnections();
    await new Promise(resolve=>upstream.close(resolve));
  }
}

async function checkAgentPlan(browser, withKey) {
  const key = 'agent-plan-regression-key';
  const endpoint = 'https://ark.cn-beijing.volces.com/api/plan/v3/images/generations';
  const resultUrl = 'https://ark-test.tos-cn-beijing.volces.com/output.png?signature=fixture';
  const prompt = 'A blue linen jacket in soft afternoon light.';
  const assets = await mkdtemp(join(tmpdir(), 'posewear-ark-'));
  const svg = join(assets, 'shape.svg');
  await writeFile(svg, '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="24"><rect x="2" y="2" width="10" height="10" fill="blue"/></svg>');
  const preload = `
    import { createHash } from 'node:crypto';
    const hash = value => createHash('sha256').update(value).digest('hex');
    let quotaError = true;
    let firstConnection = true;
    let preferredDispatcher;
    globalThis.fetch = async (url, init) => {
      if (String(url) === ${JSON.stringify(resultUrl)}) {
        if (init.headers?.Authorization || init.redirect !== 'error') throw Error('Unsafe Ark result download');
        return new Response(Buffer.from(${JSON.stringify(output.toString('base64'))}, 'base64'), {
          headers: { 'content-type': 'image/png' },
        });
      }
      if (String(url) === ${JSON.stringify(resultUrl + '&expired=1')}) return new Response(null, { status: 403 });
      if (String(url) !== ${JSON.stringify(endpoint)}) throw Error('Unexpected upstream request');
      if (!init.headers.Authorization) {
        if (init.body !== '{}') throw Error('Connectivity probe included unexpected data');
        return Response.json({ error: { code: 'AuthenticationError' } }, { status: 401 });
      }
      const auth = init.headers.Authorization === 'Bearer ' + ${JSON.stringify(key)};
      const body = JSON.parse(init.body);
      const { image, ...params } = body;
      const references = Array.isArray(image) ? image.map(hash) : image ? hash(image) : undefined;
      preferredDispatcher ??= init.dispatcher;
      console.log('ark-fixture ' + JSON.stringify({ url, auth, params, image: references, preferredRoute: init.dispatcher === preferredDispatcher }));
      if (body.prompt === 'Reject this reference') {
        return Response.json({ error: { message: 'Invalid image, ' + ${JSON.stringify(key)}, code: 'InvalidImage', request_id: 'ark-test-id' } }, { status: 400 });
      }
      if (body.prompt === 'Simulate a quota error' && quotaError) {
        quotaError = false;
        return new Response(null, { status: 429 });
      }
      if (body.prompt === 'Simulate a broken PNG') {
        return Response.json({ data: [{ b64_json: 'iVBORw0KGgo=' }] });
      }
      if (body.prompt === 'Simulate a network failure') {
        throw new TypeError('fetch failed', { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } });
      }
      if (body.prompt === 'Simulate a transient connection timeout' && firstConnection) {
        firstConnection = false;
        throw new TypeError('fetch failed', { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } });
      }
      if (body.prompt === 'Simulate an interrupted response') {
        return new Response(new ReadableStream({ start(stream) { stream.error(Error('Connection closed')); } }));
      }
      if (body.prompt === 'Reset before response headers') {
        throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
      }
      const urlResult = ${JSON.stringify(resultUrl)} + (body.prompt === 'Simulate an expired image URL' ? '&expired=1' : '');
      return Response.json({ data: [{ url: urlResult }] }, { headers: { 'x-request-id': 'ark-image-test-id' } });
    };
  `;
  // Replace only the preview process's outbound fetch. The browser uses the real local route.
  const preview = spawn(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(preload), previewScript], {
    env: { ...process.env, NODE_USE_ENV_PROXY: '', NODE_OPTIONS: '', PORT: '0', POSEWEAR_LOCAL_ENGINE: '', POSEWEAR_ASSETS_DIR: assets,
      POSEWEAR_AGENT_PLAN_API_KEY: withKey ? key : '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const logs = [];
  const calls = [];
  const lines = createInterface({ input: preview.stdout });
  lines.on('line', line => {
    logs.push(line);
    if (line.startsWith('ark-fixture ')) calls.push(JSON.parse(line.slice('ark-fixture '.length)));
  });
  preview.stderr.on('data', data => logs.push(data.toString()));
  const [ready] = await Promise.race([
    once(lines, 'line'),
    once(preview, 'exit').then(([code]) => { throw Error('Preview exited: ' + code); }),
  ]);
  const origin = ready.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'zh-CN' });
  try {
    assert.ok(origin);
    const api = '/api/agent-plan/generate';
    const browserCalls = [];
    const foreignRequests = [];
    const errors = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin || url.protocol === 'blob:') return route.continue();
      foreignRequests.push(url.href);
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (request.url().endsWith(api)) browserCalls.push({
        body: request.postData(), headers: request.headers(),
      });
    });
    const home = await page.goto(origin + '/my-assets');
    assert.ok(!(await home.text()).includes(key));
    const go = page.locator('#wbGo');
    const promptField = page.locator('#wbPrompt');
    const error = page.locator('#wbErr');
    await page.locator('#wbCfg').click();
    await page.locator('[name=prov][value=agent-plan]').check();
    assert.doesNotMatch(await page.locator('#cfNote').innerText(), /保存在此浏览器/);
    assert.match(await page.locator('#cfNote').innerText(), /本机预览进程/);
    assert.ok(await page.locator('#cfKey').isVisible());
    assert.ok(await page.locator('#cfTest').isVisible());
    assert.match(await page.locator('#cfHelp').innerText(), withKey ? /已设置专属密钥/ : /填写 Agent Plan 专属/);
    await page.locator('#cfSave').click();
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.wbCfg)), { prov: 'agent-plan', model: '', agentSize: '' });
    await page.locator('[data-mode=gen]').click();
    await promptField.fill(prompt);
    const send = (body, requestOrigin = origin) => context.request.post(origin + api, {
      data: body, headers: { Origin: requestOrigin, 'x-posewear-local': '1' },
    });
    const valid = { prompt, ratio: '1:1', images: [] };
    if (!withKey) {
      const collision = spawn(process.execPath, [previewScript], {
        env: { ...process.env, PORT: new URL(origin).port }, stdio: ['ignore', 'ignore', 'pipe'],
      });
      let stderr = '';
      collision.stderr.on('data', data => { stderr += data.toString(); });
      const [exitCode] = await once(collision, 'close');
      assert.equal(exitCode, 1);
      assert.match(stderr, /端口 \d+ 已被占用.*\$env:PORT.*npm\.cmd start/);
      await go.click();
      assert.match(await error.innerText(), /专属 API Key/);
      assert.equal((await send(valid)).status(), 503);
      assert.deepEqual(calls, []);
      assert.deepEqual(browserCalls, []);
      console.log('PASS Agent Plan missing key, browser and server reject with zero upstream requests');
      const credentials = origin + '/api/agent-plan/credentials';
      assert.equal((await context.request.post(credentials, {
        data: { key }, headers: { Origin: 'http://external.test', 'x-posewear-local': '1' },
      })).status(), 403);
      await page.locator('#wbCfg').click();
      await page.locator('#cfTest').click();
      await page.locator('#cfMsg').getByText(/方舟端点已响应（HTTP 401）/).waitFor();
      assert.deepEqual(calls, []);
      await page.locator('#cfKey').fill(key);
      await page.locator('#cfTest').click();
      assert.match(await page.locator('#cfMsg').innerText(), /点击保存/);
      const [saved] = await Promise.all([
        page.waitForResponse(r => r.url() === credentials), page.locator('#cfSave').click(),
      ]);
      assert.deepEqual(await saved.json(), { source: 'panel' });
      await page.locator('#cfg').waitFor({ state: 'hidden' });
      await page.reload();
      assert.equal(await page.locator('html').getAttribute('data-agent-plan-key-source'), 'panel');
      assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes(key));
      await promptField.fill(prompt);
      await go.click();
      await page.waitForFunction(() => WB._W.hist?.length === 1);
      assert.equal(calls[0].auth, true);
      assert.ok(!JSON.stringify(browserCalls).includes(key));
      await page.locator('#wbCfg').click();
      assert.equal(await page.locator('#cfKey').inputValue(), '');
      const [cleared] = await Promise.all([
        page.waitForResponse(r => r.url() === credentials), page.locator('#cfClr').click(),
      ]);
      assert.deepEqual(await cleared.json(), { source: '' });
      assert.equal((await send(valid)).status(), 503);
      assert.equal(calls.length, 1);
      assert.ok(logs.every(line => !line.includes(key)));
      console.log('PASS Agent Plan browser key input, save, reload, generation and clear');
      return;
    }

    await page.locator('details.adv summary').click();
    await page.locator('#wbNeutral').uncheck();
    assert.equal((await send({ ...valid, images: 'invalid' })).status(), 400);
    assert.equal((await send(valid, 'http://unrelated.test')).status(), 403);
    assert.deepEqual(calls, []);
    assert.deepEqual(browserCalls, []);

    async function generate(ratio, size, imageCount, expectedCount) {
      await page.locator('#wbAR').selectOption(ratio);
      const [response] = await Promise.all([page.waitForResponse(r => r.url().endsWith(api)), go.click()]);
      assert.equal(response.status(), 200);
      assert.deepEqual(Buffer.from((await response.json()).data[0].b64_json, 'base64'), output);
      await page.waitForFunction(count => WB._W.hist?.length === count, expectedCount);
      await page.locator('#wbAfter[src^=blob]').evaluate(image => image.decode());
      assert.equal(calls.length, expectedCount);
      const { image, ...last } = calls.at(-1);
      assert.deepEqual(last, {
        url: endpoint, auth: true, preferredRoute: true,
        params: { model: 'doubao-seedream-5.0-pro', prompt, size: size || '2K',
          response_format: 'url', output_format: 'png', watermark: false },
      });
      const localImages = JSON.parse(browserCalls.at(-1).body).images
        .map(value => createHash('sha256').update(value).digest('hex'));
      assert.equal(localImages.length, imageCount);
      assert.deepEqual(image, imageCount > 1 ? localImages : localImages[0]);
      if (imageCount > 1) assert.notEqual(image[0], image[1]);
    }

    await generate('auto', undefined, 0, 1);
    await page.locator('#wbGFile').setInputFiles([input, fileURLToPath(new URL('./fixtures/mk1.png', import.meta.url))]);
    await page.locator('#wbG .pick').nth(1).waitFor();
    await promptField.fill(prompt);
    await generate('1:1', '2048x2048', 2, 2);
    await page.locator('#wbG [data-rm=costume]').last().click();
    await promptField.fill(prompt);
    await generate('9:16', '1584x2816', 1, 3);
    await page.locator('#wbHist [data-t]').nth(1).waitFor({ state: 'attached' });
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#wbDl').click()]);
    assert.match(download.suggestedFilename(), /\.png$/);
    const file = await readFile(await download.path());
    assert.deepEqual(file, output);
    const dimensions = await page.evaluate(async bytes => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
      const result = [image.width, image.height];
      image.close();
      return result;
    }, [...file]);
    assert.ok(dimensions.every(n => n > 0));

    await promptField.fill('Reject this reference');
    const [failure] = await Promise.all([page.waitForResponse(r => r.url().endsWith(api)), go.click()]);
    assert.equal(failure.status(), 400);
    assert.doesNotMatch(await failure.text(), new RegExp(key));
    await error.getByText(/InvalidImage · ark-test-id/).waitFor();
    assert.ok(await page.locator('#wbRetry').isVisible());
    assert.equal(await promptField.inputValue(), 'Reject this reference');
    assert.equal(await page.locator('#wbG .pick').count(), 1);
    assert.equal(calls.length, 4);
    assert.equal(typeof calls.at(-1).image, 'string');

    for (const [fixture, status, message] of [
      ['Simulate a quota error', 429, /额度已用完/],
      ['Simulate a broken PNG', 200, /返回的图片无法打开/],
    ]) {
      await promptField.fill(fixture);
      const before = calls.length;
      const [response] = await Promise.all([page.waitForResponse(r => r.url().endsWith(api)), go.click()]);
      assert.equal(response.status(), status);
      await error.getByText(message).waitFor();
      assert.equal(calls.length, before + 1);
      assert.ok(await page.locator('#wbRetry').isVisible());
      assert.equal(await promptField.inputValue(), fixture);
      if (status === 429) {
        await page.locator('#wbRetry').click();
        await page.waitForFunction(() => WB._W.hist?.length === 4);
        assert.equal(calls.length, before + 2);
      }
    }

    await page.locator('#wbCfg').click();
    await page.locator('#cfModel').fill('another-plan-model');
    await page.locator('#cfAgentSize').fill('2K');
    await page.locator('#cfSave').click();
    await promptField.fill(prompt);
    await page.locator('#wbN').selectOption('2');
    await go.click();
    await page.waitForFunction(() => WB._W.hist?.length === 6);
    assert.equal(calls.length, 9);
    assert.ok(calls.slice(-2).every(({ params }) => params.model === 'another-plan-model' && params.size === '2K'));

    await page.reload();
    const history = await page.evaluate(async () => {
      const records = await WB.db.hist();
      return records.map(({ prov, model, prompt }) => ({ prov, model, prompt }));
    });
    assert.equal(history.length, 6);
    assert.ok(history.every(record => record.prov === 'agent-plan'));
    assert.equal(history.filter(record => record.model === 'another-plan-model').length, 2);
    assert.equal(browserCalls.length, 9);
    assert.ok(browserCalls.every(request => !JSON.stringify(request).includes(key) && !request.headers.authorization));
    assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes(key));
    assert.ok(logs.every(line => !line.includes(key)));
    assert.deepEqual(foreignRequests, []);
    assert.deepEqual(errors, []);
    console.log('PASS Agent Plan text, single and ordered multiple references, batch, manual retry, custom model and size, errors, history, download and key isolation');

    await page.locator('#wbCfg').click();
    await page.locator('[name=prov][value=seedream]').check();
    assert.ok(await page.locator('#cfKey').isVisible());
    await page.locator('#cfKey').fill('standard-seedream-fixture');
    await page.locator('#cfSave').click();
    await page.locator('#wbN').selectOption('1');
    let failSeedream = false;
    await page.route('**/api/proxy', route => {
      const request = route.request();
      assert.equal(request.headers()['x-target-url'], 'https://ark.cn-beijing.volces.com/api/v3/images/generations');
      assert.equal(request.headers().authorization, 'Bearer standard-seedream-fixture');
      if (failSeedream) return route.fulfill({ status: 500, json: { error: { message: 'Fixture failure' } } });
      return route.fulfill({ json: { data: [{ b64_json: output.toString('base64') }] } });
    });
    await promptField.fill(prompt);
    await go.click();
    await page.waitForFunction(() => WB._W.hist?.[0]?.prov === 'seedream');
    assert.equal(calls.length, 9);
    failSeedream = true;
    await go.click();
    await page.locator('#wbRetry').waitFor();
    await page.locator('#wbCfg').click();
    await page.locator('[name=prov][value=agent-plan]').check();
    await page.locator('#cfSave').click();
    assert.ok(await page.locator('#wbRetry').isVisible());
    assert.equal(calls.length, 9);
    await page.locator('#wbRetry').click();
    await page.waitForFunction(() => WB._W.hist?.[0]?.prov === 'agent-plan');
    assert.equal(calls.length, 10);
    assert.deepEqual(errors, []);
    console.log('PASS ordinary Seedream still uses the original provider settings, proxy and history');

    await page.locator('#myAssetsList').getByRole('button', { name: 'shape.svg' }).click();
    await page.waitForFunction(() => WB._W.extraRefs[0]?.blob.type === 'image/svg+xml');
    await go.click();
    await page.waitForFunction(() => WB._W.hist?.length === 9);
    const [converted] = JSON.parse(browserCalls.at(-1).body).images;
    assert.match(converted, /^data:image\/png;base64,/);
    const convertedDimensions = await page.evaluate(async data => {
      const image = new Image();
      image.src = data;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, converted);
    assert.deepEqual(convertedDimensions, [32, 24]);
    assert.equal(calls.at(-1).image, createHash('sha256').update(converted).digest('hex'));
    assert.equal(await page.evaluate(() => WB._W.extraRefs[0]?.blob.type), 'image/svg+xml');
    console.log('PASS local SVG keeps its original in the workspace and reaches Ark as a PNG');

    await page.evaluate(() => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="6"><rect width="10" height="6" fill="red"/></svg>';
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      WB._W.extraRefs = [{ kind: 'file', blob, name: 'charset.svg' }];
    });
    await promptField.fill(prompt);
    const [charsetRequest] = await Promise.all([
      page.waitForRequest(request => request.url().endsWith(api)),
      go.click(),
    ]);
    const [charsetImage] = JSON.parse(charsetRequest.postData()).images;
    assert.match(charsetImage, /^data:image\/png;base64,/);
    await page.waitForFunction(() => WB._W.hist?.length === 10);
    console.log('PASS SVG with a charset parameter is still converted to PNG');

    await page.locator('#trayFab').click();
    await page.locator('#tgPrompt').fill('Reject this reference');
    await page.locator('#tgGo').click();
    await page.locator('#tgStat').filter({ hasText: /InvalidImage/ }).waitFor();
    await page.locator('#tgStat').filter({ hasText: /ark-test-id/ }).waitFor();
    console.log('PASS the floating tray keeps the Ark error code and request id');

    const start = calls.length;
    const recovered = await send({ ...valid, prompt: 'Simulate a transient connection timeout', images: [converted, converted] });
    assert.equal(recovered.status(), 200);
    assert.equal((await recovered.json()).data[0].b64_json, output.toString('base64'));
    assert.equal(calls.length, start + 2);
    const { preferredRoute: firstRoute, ...firstAttempt } = calls[start];
    const { preferredRoute: fallbackRoute, ...secondAttempt } = calls[start + 1];
    assert.equal(firstRoute, true);
    assert.equal(fallbackRoute, false);
    assert.deepEqual(firstAttempt, secondAttempt);
    assert.equal(firstAttempt.image.length, 2);
    const offline = await send({ ...valid, prompt: 'Simulate a network failure' });
    assert.equal(offline.status(), 502);
    assert.deepEqual(await offline.json(), {
      error: { message: '本机预览无法连接方舟专属端点', code: 'UND_ERR_CONNECT_TIMEOUT' },
    });
    assert.equal(calls.length, start + 4);
    const interrupted = await send({ ...valid, prompt: 'Simulate an interrupted response' });
    assert.equal(interrupted.status(), 502);
    assert.match((await interrupted.json()).error.message, /读取方舟响应时中断/);
    assert.equal(calls.length, start + 5);
    console.log('PASS Agent Plan retries an initial connect timeout once and never replays an interrupted response');

    const expired = await send({ ...valid, prompt: 'Simulate an expired image URL' });
    assert.equal(expired.status(), 502);
    const expiredFailure = (await expired.json()).error;
    assert.match(expiredFailure.message, /下载结果失败/);
    assert.equal(expiredFailure.request_id, 'ark-image-test-id');
    assert.equal(calls.length, start + 6);
    console.log('PASS Agent Plan downloads URL results locally and retains the request ID on a download failure');

    const reset = await send({ ...valid, prompt: 'Reset before response headers' });
    assert.equal(reset.status(), 502);
    assert.match((await reset.json()).error.message, /是否已受理/);
    assert.equal(calls.length, start + 7);

    await promptField.fill('Keep waiting for Ark');
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    let release;
    const delayed = new Promise(resolve => { release = resolve; });
    await page.route('**/api/agent-plan/generate', async route => {
      const response = await route.fetch();
      await delayed;
      await route.fulfill({ response });
    });
    const requested = page.waitForRequest(request => request.url().endsWith(api));
    await go.evaluate(button => button.click());
    await requested;
    await page.clock.fastForward(6 * 60_000);
    assert.ok(await page.locator('#wbBusy').isVisible());
    assert.ok(await error.isHidden());
    await page.clock.fastForward(60_000);
    assert.match(await page.locator('#wbStage1').innerText(), /已等待 7 分钟/);
    assert.ok(await page.locator('#wbStop').isVisible());
    await page.clock.resume();
    release();
    await page.waitForFunction(() => WB._W.hist?.[0]?.prompt === 'Keep waiting for Ark', null, { polling: 100 });
    await page.locator('#wbAfter').evaluate(image => image.decode());
    assert.ok(await error.isHidden());
    console.log('PASS Agent Plan displays and saves an image delivered after seven minutes');

    await page.unroute('**/api/agent-plan/generate');
    let releaseTray;
    const holdTray = new Promise(resolve => { releaseTray = resolve; });
    await page.route('**/api/agent-plan/generate', async route => {
      await holdTray;
      await route.fulfill({ json: { data: [{ b64_json: output.toString('base64') }] } });
    });
    await page.evaluate(() => { window.__TMO = 300; });
    await page.locator('#tgPrompt').fill('Wait in the tray');
    await page.locator('#tgGo').click();
    await page.locator('#tgStat').filter({ hasText: /已等待 7 分钟/ }).waitFor();
    assert.ok(await page.locator('#tgStop').isVisible());
    await page.locator('#tgStop').click();
    releaseTray();
    await page.waitForFunction(() => !WB.busy());
    await page.evaluate(() => { delete window.__TMO; });
    console.log('PASS the floating tray explains that Agent Plan is still waiting after seven minutes');
  } finally {
    await context.close();
    if (preview.exitCode === null && preview.signalCode === null) {
      const stopped = once(preview, 'exit');
      preview.kill();
      await stopped;
    }
    await unlink(svg);
    await rmdir(assets);
  }
}

const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
try {
  await checkAgentPlan(browser, true);
  await checkAgentPlan(browser, false);
  for (const profile of ['default','workflow','sd-cpp']) await check(browser,profile);
} finally {
  await browser.close();
}
