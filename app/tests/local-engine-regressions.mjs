import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { localEngine, localRequest } from '../scripts/local-engine.mjs';

const bytes=await readFile(new URL('./fixtures/mk1.png',import.meta.url));
const events=[];
const models = ['base.safetensors','服饰/portrait v2.safetensors'];
let listed = models, submittedGraph, devices = null;
const server=http.createServer(async(req,res)=>{
  events.push(req.url);
  const json=value=>res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(value));
  if(req.url==='/v1/models')return json({data:[{id:'local'}]});
  if(req.url==='/system_stats')return json(devices ? {system:{os:'fixture'}, devices} : {system:{os:'fixture'}});
  if(req.url==='/object_info/CheckpointLoaderSimple')
    return json({CheckpointLoaderSimple:{input:{required:{ckpt_name:[listed,{tooltip:'checkpoint'}]}}}});
  if(req.url==='/upload/image'||req.url==='/v1/images/edits'){
    const form=await new Response(Readable.toWeb(req),{headers:req.headers}).formData();
    if(req.url==='/upload/image'){
      assert.deepEqual(Buffer.from(await form.get('image').arrayBuffer()),bytes);
      return json({name:'loaded.jpg',subfolder:'input-folder'});
    }
    assert.equal(form.get('prompt'),'reference test');
    for (const file of form.getAll('image[]'))assert.deepEqual(Buffer.from(await file.arrayBuffer()),bytes);
    assert.equal(form.getAll('image[]').length,2);
    return json({data:[{b64_json:bytes.toString('base64')}]});
  }
  if(req.url==='/v1/images/generations'){
    const data=await new Response(Readable.toWeb(req)).json(); assert.equal(data.prompt,'reference test');
    return json({data:[{b64_json:bytes.toString('base64')}]});
  }
  if(req.url==='/prompt'){
    const {prompt}=await new Response(Readable.toWeb(req)).json();
    submittedGraph = prompt;
    const outputId = Object.entries(prompt).find(([,n]) => n._meta?.title === 'PoseWear Output')?.[0] || '8';
    const promptNode = Object.values(prompt).find(n => n._meta?.title === 'PoseWear Prompt');
    const promptText = promptNode.inputs.text ?? promptNode.inputs.prompt;
    if (/QwenImageEdit/i.test(promptNode.class_type || '')) assert.match(promptText, /图1|Image 1/);
    else assert.equal(promptText, 'reference test');
    const imageNodes = Object.values(prompt).filter(n => /^PoseWear Image \d+$/.test(n._meta?.title));
    assert.ok(imageNodes.every(n => n.inputs.image === 'input-folder/loaded.jpg'));
    return json({prompt_id:'job-'+outputId});
  }
  if(req.url.startsWith('/history/job-')){
    const id = req.url.slice('/history/'.length);
    const outNode = id.slice('job-'.length);
    return json({[id]:{outputs:{[outNode]:{images:[{filename:'output.png',type:'output'}]}}}});
  }
  if(req.url.startsWith('/view?'))return res.writeHead(200,{'content-type':'image/png'}).end(bytes);
  res.writeHead(404).end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const preview='http://127.0.0.1:8787';
const request=(engine,method,refs=0,checkpoint,size,prompt='reference test',turbo=false)=>{
  const form=new FormData();form.set('prompt',prompt);
  if (turbo) form.set('turbo','1');
  if(checkpoint!==undefined)form.set('checkpoint',checkpoint);
  if(size!==undefined)form.set('size',size);
  for(let i=0;i<refs;i++)form.append('image[]',new Blob([bytes],{type:'image/png'}),'reference.png');
  return localRequest(engine,new Request(preview+'/api/local/'+(method==='GET'?'status':'generate'),{
    method,headers:{origin:preview,'x-posewear-local':'1'},body:method==='POST'?form:undefined}));
};
const preset = localEngine({POSEWEAR_LOCAL_URL:origin});
try{
  const defaults=localEngine({});
  assert.equal(defaults.name,'comfyui');
  assert.equal(defaults.origin,'http://127.0.0.1:8188');
  assert.equal(defaults.preset,true);
  assert.equal(localEngine({POSEWEAR_LOCAL_ENGINE:'off'}),null);
  assert.throws(()=>localEngine({POSEWEAR_LOCAL_URL:'https://remote.example'}),/loopback/);
  assert.deepEqual(events,[],'configuring the optional preset contacted an engine');
  for(const [method,headers] of [
    ['GET',{}],['POST',{'x-posewear-local':'1',origin:'https://other.example'}]
  ]){
    const path=method==='GET'?'status':'generate';
    assert.equal((await localRequest(preset,new Request(preview+'/api/local/'+path,{method,headers}))).status,403);
  }
  assert.deepEqual(events,[]);
  assert.deepEqual(await (await request(preset,'GET')).json(),{engine:'comfyui',checkpoints:models});
  assert.deepEqual(events,['/system_stats','/object_info/CheckpointLoaderSimple']);
  listed=[];
  assert.deepEqual(await (await request(preset,'GET')).json(),{engine:'comfyui',checkpoints:[]});
  listed=null;
  assert.equal((await request(preset,'GET')).status,502);
  listed=models;
  const before=events.length;
  assert.equal((await request(preset,'POST',1)).status,400);
  assert.equal((await request(preset,'POST',0,models[1])).status,400);
  assert.equal((await request(preset,'POST',2,models[1])).status,400);
  assert.equal((await request(preset,'POST',1,models[1],'portrait')).status,400);
  assert.equal(events.length,before,'invalid preset input uploaded files');
  for(const [name,size] of [[models[1],'576x1024'],[models[0],undefined]]) {
    const image=await request(preset,'POST',1,name,size);
    assert.equal(image.status,200);
    assert.deepEqual(Buffer.from(await image.arrayBuffer()),bytes);
    assert.equal(submittedGraph['1'].inputs.ckpt_name,name);
    if (size) {
      assert.deepEqual(submittedGraph['5'].inputs.pixels,['9',0]);
      assert.deepEqual(submittedGraph['9'],{class_type:'ImageScale',inputs:{image:['2',0],upscale_method:'lanczos',width:576,height:1024,crop:'center'}});
    } else {
      assert.deepEqual(submittedGraph['5'].inputs.pixels,['2',0]);
      assert.ok(!submittedGraph['9']);
    }
  }
  console.log('PASS preview preset model discovery, explicit selection and reference validation');
  for(const name of ['sd-cpp','comfyui']){
    const engine=localEngine({POSEWEAR_LOCAL_ENGINE:name,POSEWEAR_LOCAL_URL:origin,
      POSEWEAR_COMFY_WORKFLOW:new URL('../docs/comfyui/img2img-api.json',import.meta.url)});
    assert.equal(engine.preset,false);
    assert.deepEqual(await (await request(engine,'GET')).json(),{engine:name});
    const image=await request(engine,'POST',name==='comfyui'?1:2,name==='comfyui'?models[1]:undefined);
    assert.equal(image.status,200);
    assert.deepEqual(Buffer.from(await image.arrayBuffer()),bytes);
    if(name==='comfyui'){
      assert.equal(submittedGraph['1'].inputs.ckpt_name,'YOUR_CHECKPOINT.safetensors','custom workflow model changed');
      assert.equal((await request(engine,'POST',1,models[1],'576x1024')).status,502,'custom workflow still needs a size node');
      const previous=events.length;assert.equal((await request(engine,'POST',2)).status,502);assert.equal(events.length,previous);
    }else assert.equal((await request(engine,'POST')).status,200);
    console.log('PASS local '+name+' connection, submission and result');
  }
  const depthEngine=localEngine({POSEWEAR_LOCAL_ENGINE:'comfyui',POSEWEAR_LOCAL_URL:origin,
    POSEWEAR_COMFY_WORKFLOW:new URL('../docs/comfyui/depth-controlnet-api.json',import.meta.url)});
  const depthImg=await request(depthEngine,'POST',1,undefined,'576x1024');
  assert.equal(depthImg.status,200);
  assert.equal(submittedGraph['4'].inputs.text,'reference test');
  assert.equal(submittedGraph['7'].inputs.width,576);
  assert.equal(submittedGraph['7'].inputs.height,1024);

  const qwenEngine=localEngine({POSEWEAR_LOCAL_ENGINE:'comfyui',POSEWEAR_LOCAL_URL:origin,
    POSEWEAR_COMFY_WORKFLOW:new URL('../docs/comfyui/multi-ref-qwen-edit-api.json',import.meta.url)});
  assert.equal((await request(qwenEngine,'POST',2)).status,502,'3-ref workflow should reject 2 references');
  const qwenImg=await request(qwenEngine,'POST',3,undefined,'1024x1536');
  assert.equal(qwenImg.status,200);
  assert.equal(submittedGraph['8'].inputs.prompt,'Use the references in order: Image 1, Image 2, Image 3. reference test');
  assert.equal(submittedGraph['10'].inputs.width,1024);
  assert.equal(submittedGraph['10'].inputs.height,1536);
  const chinese='时尚生图。第 1 张是人物照片；第 2–3 张是服装和姿势。';
  assert.equal((await request(qwenEngine,'POST',3,undefined,undefined,chinese)).status,200);
  assert.equal(submittedGraph['8'].inputs.prompt,'时尚生图。图1是人物照片；图2至图3是服装和姿势。');
  const english='images 1–2 show the outfit, image 3 is the pose';
  assert.equal((await request(qwenEngine,'POST',3,undefined,undefined,english)).status,200);
  assert.equal(submittedGraph['8'].inputs.prompt,'Image 1 and Image 2 show the outfit, Image 3 is the pose');
  assert.doesNotMatch(submittedGraph['8'].inputs.prompt,/<image\d+>/);
  const gib = n => Math.round(n * 1024 ** 3);
  devices = [{ name: 'cuda:0', type: 'cuda', vram_total: gib(16.3), vram_free: gib(1.2) }];
  const low = await request(qwenEngine, 'POST', 3, undefined, '1024x1536');
  assert.equal(low.status, 200);
  assert.equal(submittedGraph['10'].inputs.width, 512);
  assert.equal(submittedGraph['10'].inputs.height, 768);
  assert.match(decodeURIComponent(low.headers.get('x-posewear-warn')), /低于 2 GB/);
  devices = [{ name: 'cuda:0', type: 'cuda', vram_total: gib(12), vram_free: gib(11) }];
  assert.equal((await request(qwenEngine, 'POST', 3, undefined, '1024x1536')).status, 200);
  assert.equal(submittedGraph['10'].inputs.width, 512);
  devices = [{ name: 'cuda:0', type: 'cuda', vram_total: gib(16.3), vram_free: gib(16) }];
  const roomy = await request(qwenEngine, 'POST', 3, undefined, '1024x1536');
  assert.equal(submittedGraph['10'].inputs.width, 1024);
  assert.equal(submittedGraph['10'].inputs.height, 1536);
  assert.equal(roomy.headers.get('x-posewear-warn'), null);
  devices = null;
  assert.equal((await request(qwenEngine,'POST',3,undefined,'1024x1536','reference test',true)).status,200);
  assert.equal(submittedGraph['11'].inputs.steps,8);
  console.log('PASS bundled ComfyUI depth ControlNet and 3-ref Qwen-Image-Edit templates');

  const workflowRoot = await mkdtemp(join(tmpdir(), 'posewear-workflows-'));
  const qwen = (count, prefix) => {
    const graph = {
      '8': { class_type: 'TextEncodeQwenImageEditPlus', _meta: { title: 'PoseWear Prompt' }, inputs: { prompt: '' } },
      '13': { class_type: 'SaveImage', _meta: { title: 'PoseWear Output' }, inputs: { filename_prefix: prefix, images: ['12', 0] } },
    };
    for (let i = 1; i <= count; i++) {
      const id = String(20 + i);
      graph[id] = { class_type: 'LoadImage', _meta: { title: 'PoseWear Image ' + i }, inputs: { image: 'ref.jpg' } };
      graph['8'].inputs['image' + i] = [id, 0];
    }
    return graph;
  };
  try {
    const directory = join(workflowRoot, 'numbered');
    await mkdir(directory);
    await writeFile(join(directory, 'qwen-image-2.1-edit-1ref-api.json'), JSON.stringify(qwen(1, 'one-ref')));
    await writeFile(join(directory, 'qwen-image-2.1-edit-1ref-turbo-api.json'), JSON.stringify(qwen(1, 'one-turbo')));
    await writeFile(join(directory, 'qwen-image-2.1-edit-3ref-api.json'), JSON.stringify(qwen(3, 'three-ref')));
    const directoryEngine = localEngine({ POSEWEAR_LOCAL_ENGINE: 'comfyui', POSEWEAR_LOCAL_URL: origin, POSEWEAR_COMFY_WORKFLOW: directory });
    assert.equal((await request(directoryEngine, 'POST', 1)).status, 200);
    assert.equal(submittedGraph['13'].inputs.filename_prefix, 'one-ref');
    assert.equal((await request(directoryEngine, 'POST', 1, undefined, undefined, 'reference test', true)).status, 200);
    assert.equal(submittedGraph['13'].inputs.filename_prefix, 'one-turbo');
    assert.equal((await request(directoryEngine, 'POST', 1)).status, 200);
    assert.equal(submittedGraph['13'].inputs.filename_prefix, 'one-ref');
    assert.equal(Object.values(submittedGraph).filter(node => /^PoseWear Image /.test(node._meta?.title || '')).length, 1);
    assert.equal((await request(directoryEngine, 'POST', 3)).status, 200);
    assert.equal(submittedGraph['13'].inputs.filename_prefix, 'three-ref');
    assert.equal((await request(directoryEngine, 'POST', 2)).status, 502);

    const template = join(workflowRoot, 'qwen-edit-template.json');
    await writeFile(template, JSON.stringify(qwen(4, 'trimmed')));
    const templateEngine = localEngine({ POSEWEAR_LOCAL_ENGINE: 'comfyui', POSEWEAR_LOCAL_URL: origin, POSEWEAR_COMFY_WORKFLOW: template });
    assert.equal((await request(templateEngine, 'POST', 2)).status, 200);
    const kept = Object.values(submittedGraph).filter(node => /^PoseWear Image /.test(node._meta?.title || '')).map(node => node._meta.title).sort();
    assert.deepEqual(kept, ['PoseWear Image 1', 'PoseWear Image 2']);
    assert.deepEqual(Object.keys(submittedGraph['8'].inputs).filter(key => key.startsWith('image')).sort(), ['image1', 'image2']);

    const fixed = join(workflowRoot, 'fixed-4ref-api.json');
    await writeFile(fixed, JSON.stringify(qwen(4, 'fixed')));
    const fixedEngine = localEngine({ POSEWEAR_LOCAL_ENGINE: 'comfyui', POSEWEAR_LOCAL_URL: origin, POSEWEAR_COMFY_WORKFLOW: fixed });
    assert.equal((await request(fixedEngine, 'POST', 2)).status, 502, 'a single fixed workflow still requires an exact reference count');
    console.log('PASS workflow directory selection and template trimming');
  } finally {
    await rm(workflowRoot, { recursive: true, force: true });
  }
  assert.equal((await request(null,'GET')).status,404);
}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
const unavailable=await request(preset,'GET');
assert.equal(unavailable.status,503);
assert.ok((await unavailable.text()).includes('Start ComfyUI at '+origin));
console.log('PASS unavailable engine and disabled bridge have distinct HTTP responses');
