import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID, randomInt } from 'node:crypto';

// This adapter runs in the loopback preview process. Only its operator chooses the backend and workflow.
export function localEngine(env) {
  const name = env.POSEWEAR_LOCAL_ENGINE || 'comfyui';
  if (name === 'off') return null;
  if (!['comfyui','sd-cpp'].includes(name)) throw Error('POSEWEAR_LOCAL_ENGINE must be comfyui, sd-cpp or off');
  const origin = new URL(env.POSEWEAR_LOCAL_URL || (name === 'comfyui' ? 'http://127.0.0.1:8188' : 'http://127.0.0.1:1234'));
  if (!['127.0.0.1','localhost','[::1]'].includes(origin.hostname) || !['http:','https:'].includes(origin.protocol) ||
      origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw Error('POSEWEAR_LOCAL_URL must be a loopback origin');
  const preset = name === 'comfyui' && !env.POSEWEAR_COMFY_WORKFLOW;
  const workflow = preset ? new URL('../docs/comfyui/img2img-api.json',import.meta.url) : env.POSEWEAR_COMFY_WORKFLOW;
  return {name,origin:origin.origin,workflow,preset};
}

async function upstream(engine, path, signal, init = {}) {
  const res = await fetch(engine.origin+path,{...init,signal,redirect:'error'});
  if (!res.ok) throw Error('Local engine HTTP '+res.status+' · '+(await res.text()).slice(0,600));
  return res;
}
function promptField(node) {
  if (typeof node.inputs?.text === 'string') return 'text';
  if (typeof node.inputs?.prompt === 'string') return 'prompt';
  return null;
}
function workflowSlots(graph, count) {
  const nodes = Object.entries(graph);
  const prompts = nodes.filter(([,n]) => n._meta?.title === 'PoseWear Prompt').map(([,n]) => n);
  const images = nodes.filter(([,n]) => /^PoseWear Image \d+$/.test(n._meta?.title))
    .map(([,n]) => ({node:n,index:Number(n._meta.title.split(' ').at(-1))})).sort((a,b)=>a.index-b.index);
  const outputs = nodes.filter(([,n])=>n._meta?.title==='PoseWear Output');
  if (!prompts.length || prompts.some(n=>!promptField(n)) || outputs.length!==1)
    throw Error('The workflow needs a text node named PoseWear Prompt and one image output named PoseWear Output.');
  if (images.length!==count || images.some((it,i)=>it.index!==i+1 || it.node.class_type!=='LoadImage'))
    throw Error(`Workflow expects ${images.length} numbered LoadImage reference(s); selection has ${count}.`);
  return {prompts, images, output:outputs[0][0]};
}
function workflowLocation(workflow) {
  return workflow instanceof URL ? fileURLToPath(workflow) : String(workflow);
}
function applyTurbo(graph) {
  for (const node of Object.values(graph)) {
    if (node.class_type === 'KSampler' && Number(node.inputs?.steps) > 8) node.inputs.steps = 8;
  }
}
async function resolveWorkflow(workflow, count, turbo = false) {
  const location = workflowLocation(workflow);
  const info = await stat(location);
  if (!info.isDirectory()) {
    const base = path.basename(location);
    return { file: location, trim: /template|\{n\}ref/i.test(base) };
  }
  const names = (await readdir(location)).filter(name => name.toLowerCase().endsWith('.json'));
  const numbered = names.flatMap(name => {
    const match = name.match(/(\d+)\s*ref/i);
    return match ? [{ name, n: Number(match[1]), turbo: /turbo/i.test(name) }] : [];
  });
  if (numbered.length) {
    const pool = numbered.filter(item => item.n === count);
    const hit = (turbo && pool.find(item => item.turbo)) || pool.find(item => !item.turbo) || pool[0];
    if (!hit) throw Error(`No ${count}-reference workflow in ${location}. Found: ${numbered.map(item => item.name).join(', ')}`);
    return { file: path.join(location, hit.name), trim: false };
  }
  if (names.length === 1) return { file: path.join(location, names[0]), trim: true };
  throw Error('Workflow directory needs {n}ref JSON files or a single template.');
}
// Qwen-Image-Edit numbers images by input order: 图N / Image N (or [Image N]).
// https://www.alibabacloud.com/help/en/model-studio/qwen-image-edit-guide
function qwenEditPrompt(prompt, count) {
  const text = String(prompt || '');
  let next = text
    .replace(/第\s*(\d+)\s*[–-]\s*(\d+)\s*张/g, (_, start, end) => `图${start}至图${end}`)
    .replace(/第\s*(\d+)\s*张/g, (_, n) => `图${n}`)
    .replace(/\bimages\s+(\d+)\s*[–-]\s*(\d+)/gi, (_, start, end) => `Image ${start} and Image ${end}`)
    .replace(/\bimage\s+(\d+)/gi, (_, n) => `Image ${n}`);
  if (count > 0 && !/图1|Image 1/.test(next)) {
    const marks = Array.from({ length: count }, (_, i) => (/[\u3400-\u9fff]/.test(text) ? `图${i + 1}` : `Image ${i + 1}`));
    const lead = /[\u3400-\u9fff]/.test(text)
      ? `按顺序参考${marks.join('、')}。`
      : `Use the references in order: ${marks.join(', ')}.`;
    next = lead + (next ? ' ' + next : '');
  }
  return next;
}
function usesQwenEdit(graph) {
  return Object.values(graph).some(node => /QwenImageEdit/i.test(node.class_type || ''));
}
// Qwen Image 2.1 edit int8 peaked at about 15.5 GB on a 16.3 GB card, leaving ~0.8 GB.
// Full resolution needs a card at least that large and 2 GB free. Less free memory means
// the card is already busy, so the long side drops to 768 instead of assuming 15.5 GB is idle.
const QWEN_PEAK_BYTES = Math.round(15.5 * 1024 ** 3);
const FULL_RES_FREE_BYTES = 2 * 1024 ** 3;
function vramWarning(stats) {
  const devices = Array.isArray(stats?.devices) ? stats.devices : [];
  const best = devices.reduce((chosen, device) => {
    const free = Number(device?.vram_free) || 0;
    return !chosen || free > (Number(chosen.vram_free) || 0) ? device : chosen;
  }, null);
  if (!best) return '';
  const free = Number(best.vram_free) || 0;
  const total = Number(best.vram_total) || 0;
  const gib = bytes => (bytes / 1024 ** 3).toFixed(1) + ' GB';
  if (total && total < QWEN_PEAK_BYTES) return `显存总量 ${gib(total)} 低于 Qwen Image 2.1 edit 实测峰值 15.5 GB，已将长边降到 768。`;
  if (free < FULL_RES_FREE_BYTES) return `可用显存 ${gib(free)} 低于 2 GB（16.3 GB 卡上生成峰值约 15.5 GB，峰值时约剩 0.8 GB），已将长边降到 768。`;
  return '';
}
function capLongSide(width, height, side = 768) {
  const long = Math.max(width, height);
  if (!(width > 0) || !(height > 0) || long <= side) return [width, height];
  const scale = side / long;
  const round = value => Math.max(64, Math.round(value * scale / 8) * 8);
  return [round(width), round(height)];
}
function trimWorkflow(graph, count) {
  const images = Object.entries(graph)
    .filter(([, node]) => /^PoseWear Image \d+$/.test(node._meta?.title || ''))
    .map(([id, node]) => ({ id, index: Number(node._meta.title.split(' ').at(-1)) }))
    .sort((a, b) => a.index - b.index);
  if (images.length < count) throw Error(`Workflow expects ${images.length} numbered LoadImage reference(s); selection has ${count}.`);
  const drop = new Set(images.filter(item => item.index > count).map(item => item.id));
  for (const id of drop) delete graph[id];
  for (const node of Object.values(graph)) {
    if (!node.inputs) continue;
    for (const [key, value] of Object.entries(node.inputs)) {
      const linked = Array.isArray(value) && drop.has(String(value[0]));
      const extra = /^image(\d+)$/.test(key) && Number(key.slice(5)) > count;
      if (linked || extra) delete node.inputs[key];
    }
  }
}
async function comfyImage(engine, form, signal) {
  const refs = form.getAll('image[]');
  const turbo = form.get('turbo') === '1';
  const chosen = await resolveWorkflow(engine.workflow, refs.length, turbo);
  const graph = JSON.parse(await readFile(chosen.file, 'utf8'));
  if (chosen.trim) trimWorkflow(graph, refs.length);
  const slots = workflowSlots(graph, refs.length);
  let warning = '';
  try {
    warning = vramWarning(await (await upstream(engine, '/system_stats', signal)).json());
  } catch { /* A missing stats payload must not block a card that can still generate. */ }
  if (engine.preset) graph['1'].inputs.ckpt_name = form.get('checkpoint');
  const promptText = usesQwenEdit(graph) ? qwenEditPrompt(form.get('prompt'), refs.length) : form.get('prompt');
  for (const node of slots.prompts) node.inputs[promptField(node)] = promptText;
  let width, height;
  if (form.has('size')) [width, height] = form.get('size').split('x').map(Number);
  if (warning) {
    if (width && height) [width, height] = capLongSide(width, height);
    else {
      const sized = Object.values(graph).find(node => node._meta?.title === 'PoseWear Size');
      if (sized?.inputs?.width && sized.inputs.height) [width, height] = capLongSide(Number(sized.inputs.width), Number(sized.inputs.height));
      else if (engine.preset) [width, height] = [768, 768];
    }
  }
  if (width && height && (form.has('size') || warning)) {
    if (engine.preset) {
      // The bundled graph connects LoadImage (2) directly to VAEEncode (5) in Auto mode.
      graph['9'] = {class_type:'ImageScale',inputs:{image:['2',0],upscale_method:'lanczos',width,height,crop:'center'}};
      graph['5'].inputs.pixels = ['9',0];
    } else {
      const sizes=Object.values(graph).filter(n=>n._meta?.title==='PoseWear Size');
      if (!sizes.length) {
        if (form.has('size')) throw Error('Use Auto aspect ratio, or name a width/height node PoseWear Size.');
      } else for (const node of sizes) Object.assign(node.inputs,{width,height});
    }
  }
  for (const n of Object.values(graph)) if(n._meta?.title==='PoseWear Seed') n.inputs.seed=randomInt(0,2**32);
  if (turbo) applyTurbo(graph);
  const id = randomUUID();
  for (const {node,index} of slots.images) {
    const upload = new FormData();
    upload.set('image',refs[index-1],`posewear-${id}-${index}.jpg`);
    const saved = await (await upstream(engine,'/upload/image',signal,{method:'POST',body:upload})).json();
    if (!saved.name) throw Error('ComfyUI did not return an input filename.');
    node.inputs.image=[saved.subfolder,saved.name].filter(Boolean).join('/');
  }
  const job=await (await upstream(engine,'/prompt',signal,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:graph,client_id:id})})).json();
  if(!job.prompt_id) throw Error('ComfyUI did not accept the workflow.');
  const path='/history/'+encodeURIComponent(job.prompt_id);
  try {
    for (;;) {
      const record=(await (await upstream(engine,path,signal)).json())[job.prompt_id];
      if (record) {
        if(record.status?.status_str==='error') throw Error('ComfyUI workflow failed. '+(record.status.messages?.find(([kind])=>kind==='execution_error')?.[1]?.exception_message||''));
        const result=record.outputs?.[slots.output]?.images;
        if(result?.length!==1) throw Error('PoseWear Output must return one image per request.');
        const {filename,subfolder='',type='output'}=result[0];
        return { response: await upstream(engine,'/view?'+new URLSearchParams({filename,subfolder,type}),signal), warning };
      }
      await delay(500,undefined,{signal});
    }
  } finally {
    // Delete only this pending job. An already executing job may finish on the local engine.
    if (signal.aborted) await upstream(engine,'/queue',AbortSignal.timeout(1500),{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify({delete:[job.prompt_id]})}).catch(()=>{});
  }
}
export async function localRequest(engine,request) {
  if (!engine) return new Response(null,{status:404});
  const url=new URL(request.url);
  if (request.headers.get('x-posewear-local')!=='1' || (request.method==='POST' && request.headers.get('origin')!==url.origin))
    return new Response(null,{status:403});
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(180000)]);
  try {
    if(url.pathname==='/api/local/status' && request.method==='GET') {
      const path=engine.name==='comfyui'?'/system_stats':'/v1/models';
      const status=await (await upstream(engine,path,signal)).json();
      if (engine.name==='comfyui'? !status.system : !Array.isArray(status.data)) throw Error('Unexpected local engine response.');
      const result = {engine:engine.name};
      if (engine.preset) {
        const info = await (await upstream(engine,'/object_info/CheckpointLoaderSimple',signal)).json();
        const checkpoints = info.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0];
        if (!Array.isArray(checkpoints) || !checkpoints.every(name => typeof name === 'string'))
          throw Error('ComfyUI did not return its checkpoint list.');
        result.checkpoints = checkpoints;
      }
      return Response.json(result,{headers:{'cache-control':'no-store'}});
    }
    if (url.pathname!=='/api/local/generate' || request.method!=='POST') return new Response(null,{status:404});
    const form=await request.formData();
    if(!form.get('prompt') || form.getAll('image[]').some(i=>typeof i==='string')) return new Response('Invalid image request',{status:400});
    if (engine.preset) {
      const checkpoint = form.get('checkpoint');
      if (typeof checkpoint !== 'string' || !checkpoint.trim()) return new Response('Select a ComfyUI checkpoint.',{status:400});
      if (form.getAll('image[]').length !== 1) return new Response('The ComfyUI preset needs one reference image.',{status:400});
      if (form.has('size') && !/^[1-9]\d*x[1-9]\d*$/.test(form.get('size'))) return new Response('Invalid image size.',{status:400});
    }
    let image, warning = '';
    if(engine.name==='comfyui') {
      const generated = await comfyImage(engine,form,signal);
      image = generated.response;
      warning = generated.warning;
    }
    else {
      const imgs=form.getAll('image[]');
      const result=imgs.length ? await upstream(engine,'/v1/images/edits',signal,{method:'POST',body:form}) :
        await upstream(engine,'/v1/images/generations',signal,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries(form))});
      const data=(await result.json()).data?.[0]?.b64_json;
      if(!data) throw Error('sd-server did not return image data.');
      image=new Response(Buffer.from(data,'base64'),{headers:{'content-type':'image/png'}});
    }
    const contentType=image.headers.get('content-type')||'';
    if(!contentType.startsWith('image/')) throw Error('The local engine did not return an image.');
    const headers = {'content-type':contentType,'cache-control':'no-store'};
    if (warning) headers['x-posewear-warn'] = encodeURIComponent(warning);
    return new Response(image.body,{headers});
  } catch(e) {
    if (['ECONNREFUSED','ECONNRESET','UND_ERR_SOCKET'].includes(e.cause?.code)) {
      const name = engine.name === 'comfyui' ? 'ComfyUI' : 'sd-server';
      return new Response(`Start ${name} at ${engine.origin}, then reconnect.`,{status:503,headers:{'cache-control':'no-store'}});
    }
    return new Response(e.message,{status:502,headers:{'cache-control':'no-store'}});
  }
}
