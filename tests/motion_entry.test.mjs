import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';

const {outputFiles}=await build({
  stdin:{contents:`export {default as Skeleton,HomeSkeletonGate as Gate} from './src/components/PageSkeleton.jsx';
    export {prepareShowcaseFrames,SHOWCASE_DURATION_MS} from './src/services/showcaseFrames.js';`,resolveDir:process.cwd()},
  bundle:true,write:false,platform:'node',format:'esm',logLevel:'silent',
  plugins:[{name:'controlled-gate',setup(builder){
    builder.onResolve({filter:/^react$/},()=>({path:'react',namespace:'fixture'}));
    builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`
      export const useEffect=effect=>effect();
      export const useState=init=>[typeof init==='function'?init():init,()=>{}];
      export const useRef=current=>globalThis.gateRef||{current};
      export const useSyncExternalStore=(subscribe,getSnapshot)=>getSnapshot();
      export default {createElement(type,props,...children){return {type,props,children};}};
    `}));
  }}],
});
const moduleUrl=`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`;
class GateImage {
  static created=[];
  constructor(){GateImage.created.push(this);}
  set src(url){this.url=url;}
  decode(){return this.holdDecode?new Promise(resolve=>{this.resolveDecode=resolve;}):Promise.resolve();}
  async finish(){this.naturalWidth=this.width=640;this.height=360;await this.onload();}
  removeAttribute(){this.cancelled=true;}
}
const original=Object.fromEntries(['window','Image','performance','fetch'].map(key=>[key,globalThis[key]]));
const text=node=>Array.isArray(node)?node.map(text).join(''):node&&typeof node==='object'?(node.children||[]).map(text).join(''):typeof node==='boolean'?'':String(node??'');
let now=0;
Object.assign(globalThis,{window:{innerWidth:390},Image:GateImage,performance:{now:()=>now}});
try {
  const {Gate,Skeleton,prepareShowcaseFrames,SHOWCASE_DURATION_MS}=await import(moduleUrl);
  assert.ok(Math.abs(SHOWCASE_DURATION_MS-4152.78)<0.01);

  const nfcWaiting=Skeleton({nav:true});
  assert.equal(text(nfcWaiting),'Đang tải trang','The skeleton has no visible entry copy, only a screen-reader status');
  assert.equal(GateImage.created.length,0,'NFC/system preparation starts no homepage frame requests');
  const waiting=Skeleton({nav:true,home:true});
  assert.equal(waiting.props['aria-busy'],'true');
  assert.equal(text(Gate({children:'WEBSITE'})),'','Home stays a full-page skeleton until its showcase is playable');
  assert.equal(GateImage.created.length,8,'Preload remains bounded to eight simultaneous requests');
  const frameOf=image=>Number(image.url.match(/frame-(\d+)/)[1]);
  const requested=[],responses=[];
  globalThis.fetch=url=>{requested.push(url);return new Promise(resolve=>responses.push(()=>resolve({arrayBuffer:async()=>{}})));};
  const respond=async()=>{while(responses.length){responses.shift()();await new Promise(resolve=>setImmediate(resolve));}};
  const sequence=prepareShowcaseFrames();
  let updates=0;
  const unsubscribe=sequence.subscribe(()=>updates++);
  await GateImage.created[0].finish();unsubscribe();
  for(let i=1;i<38;i++)await GateImage.created[i].finish();
  assert.equal(updates,1,'Unsubscribed StrictMode consumers retain shared downloads without receiving updates');
  assert.equal(GateImage.created.length,39,'Only every fourth frame and the last one load before the page opens');
  const anchors=GateImage.created.map(frameOf);
  assert.equal(anchors[0],0);assert.equal(anchors.at(-1),299);
  assert.ok(anchors.slice(1).every((frame,i)=>frame-anchors[i]<=9),'The first frames cover the whole sequence evenly');
  assert.equal(requested.length,0,'In-between frames do not compete with the first ones');
  const boundary=GateImage.created[38];boundary.holdDecode=true;
  const decoding=boundary.finish();
  assert.equal(sequence.getSnapshot().ready,false,'Undecoded network responses cannot open the page');
  boundary.resolveDecode();await decoding;
  assert.equal(sequence.getSnapshot().ready,true,'The page opens as soon as the sparse sequence is playable');
  assert.equal(text(Gate({children:'WEBSITE'})),'WEBSITE');
  assert.equal(requested.length,8,'In-between frames download in the background, eight at a time');
  sequence.loader.request(1);sequence.loader.preload(0,150);
  assert.equal(GateImage.created.length,39,'A frame still downloading never occupies a decoding slot');
  await respond();
  assert.equal(new Set(requested).size,111,'Every in-between file is downloaded once');
  assert.ok(requested.slice(0,37).every(url=>!anchors.includes(Number(url.match(/frame-(\d+)/)[1]))));
  sequence.loader.request(149);sequence.loader.preload(0,150);
  for(let i=39;i<GateImage.created.length;i++)await GateImage.created[i].finish();
  assert.equal(sequence.getSnapshot().loadedCount,150,'All 150 samples remain available to playback');
  assert.ok(sequence.loader.ready.filter(Boolean).length<=72,'The whole sequence is never retained decoded at once');
  for(let i=0;i<150;i+=4)assert.ok(sequence.loader.ready[i],'The sparse sequence always stays decoded');
  const indices=GateImage.created.map(frameOf);
  const sortedIndices=[...new Set(indices)].sort((a,b)=>a-b);
  assert.equal(sortedIndices.length,150);
  assert.ok(sortedIndices.slice(1).every((index,i)=>index-sortedIndices[i]>=2&&index-sortedIndices[i]<=3),'Sampling preserves the whole original sequence evenly');
  window.innerWidth=1440;
  assert.equal(prepareShowcaseFrames(),sequence,'Remounts and viewport changes reuse the decoded mobile variant');
  assert.ok(GateImage.created.every(image=>image.url.includes('-640.avif')));
  assert.ok(GateImage.created.some(image=>image.cancelled),'Frames outside the playback window are released');
  sequence.dispose();

  GateImage.created=[];now=0;
  const failure=await import(`${moduleUrl}#failed-visit`);
  failure.Skeleton({home:true});
  for(let i=1;i<GateImage.created.length;i++)await GateImage.created[i].finish();
  const failedSequence=failure.prepareShowcaseFrames();
  assert.equal(failedSequence.getSnapshot().loadedCount,38);
  assert.equal(failedSequence.getSnapshot().ready,false,'The page waits for the closed necklace image');
  GateImage.created[0].onerror();
  assert.ok(GateImage.created[0].url.includes('-640.webp'),'Browsers without AVIF receive WebP');
  GateImage.created[0].onerror();
  assert.equal(failedSequence.getSnapshot().failed,true,'A missing first image reports failure so the showcase can offer a retry');
  globalThis.gateRef={current:false};
  assert.equal(text(failure.Gate({children:'WEBSITE'})),'WEBSITE','Failed frames never lock the page behind its skeleton');
  failedSequence.retry();
  assert.equal(text(failure.Gate({children:'WEBSITE'})),'WEBSITE','Retrying keeps the open page visible');delete globalThis.gateRef;
  assert.equal(GateImage.created.length,40,'Retry keeps decoded frames and reloads the missing first image');
  await GateImage.created[39].finish();
  assert.equal(failedSequence.getSnapshot().ready,true);
  failedSequence.dispose();
  const main=fs.readFileSync('src/main.jsx','utf8'),app=fs.readFileSync('src/App.jsx','utf8');
  assert.ok(!main.includes('PageSkeleton'),'Providers, system status and NFC routing mount without a global frame dependency');
  assert.ok(app.includes("<PageSkeleton nav home={currentView === 'home'} />"));
  console.log('PASS motion entry: 150 even samples, original duration, sparse first pass, background completion, bounded decoding, system/NFC priority, shared cache and retry.');
} finally {
  for(const [key,value] of Object.entries(original)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
}
