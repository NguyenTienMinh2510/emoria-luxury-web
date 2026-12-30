import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Exercise the real component with decoded images, pointer input and screen ticks.
const fixture = { effects: [], writes: [], nextState: 0 };
globalThis.showcaseFixture = fixture;
const { outputFiles } = await build({
  stdin: { contents: `export {default} from './src/components/ProductExplodedShowcase.jsx';
    export {prepareShowcaseFrames} from './src/services/showcaseFrames.js';`, resolveDir: process.cwd() }, bundle: true,
  write: false, platform: 'node', format: 'esm', logLevel: 'silent',
  plugins: [{ name: 'controlled-ui', setup(builder) {
    builder.onResolve({ filter: /^(react|framer-motion|lucide-react|gsap\/gsap-core)$/ }, args => ({ path: args.path, namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: path === 'react' ? `
      const f = globalThis.showcaseFixture;
      export const useRef = value => ({current:value});
      export const useState = value => {const index=f.nextState++;return [value,next=>f.writes.push([index,next])];};
      export const useEffect = effect => f.effects.push(effect);
      export const useCallback = fn => fn;
      export default {createElement(type,props,...children){if(props?.ref)props.ref.current=f.elements[type];return {type,props,children};}};
    ` : path === 'gsap/gsap-core' ? `
      // Minimal tween on the fixture's screen ticks: eased, pausable, one update per tick.
      export const gsap={ticker:{lagSmoothing(){}},to(target,{frame,duration,onUpdate,onComplete}){
        const from=target.frame;let elapsed=0,raf=0,paused=false;
        const tick=()=>{raf=0;elapsed=Math.min(duration,elapsed+1/60);const p=elapsed/duration;
          target.frame=p===1?frame:from+(frame-from)*(1-Math.cos(Math.PI*p))/2;onUpdate();
          if(p===1)onComplete();else if(!paused)raf=requestAnimationFrame(tick);};
        raf=requestAnimationFrame(tick);
        const stop=()=>{cancelAnimationFrame(raf);raf=0;paused=true;};
        return {pause:stop,kill:stop,paused:()=>paused,play(){paused=false;raf ||= requestAnimationFrame(tick);}};
      }};
    ` : path === 'framer-motion' ? 'export const motion={div:"div",button:"button"};export const AnimatePresence="presence";' :
      'export const Sparkles=0,ShieldCheck=0,Cpu=0,Layers=0,Disc=0,ChevronDown=0,Smartphone=0,FastForward=0,Lock=0,Unlock=0,X=0;' }));
  } }],
});
const { default: Showcase } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
const listeners = new Map(), listenerOptions = new Map(), documentListeners = new Map(), raf = new Map();
let nextRaf = 1, layoutReads = 0, rect = { width: 800, height: 500 }, resized, now = 0;
let hotspotRect = { left:100,right:300,top:100,bottom:400 };
const draws = [];
const canvas = { width: 300, height: 150, getBoundingClientRect: () => {layoutReads++;return rect;},
  getContext: () => ({ fillRect() {}, createLinearGradient: () => ({ addColorStop() {} }), drawImage: (image,...geometry) => draws.push({url:image.url,geometry}) }) };
fixture.elements = { section: {offsetTop:0,offsetHeight:900}, canvas };
class ImageFixture {
  static created = [];
  constructor() { ImageFixture.created.push(this); }
  set src(url) { this.url=url; }
  decode() { return Promise.resolve(); }
  async finish() {this.naturalWidth=this.width=960;this.height=540;await this.onload();}
  removeAttribute() {}
}
const responses = [], originalFetch = globalThis.fetch;
Object.assign(globalThis, {
  Image: ImageFixture,
  fetch: () => new Promise(resolve => responses.push(() => resolve({ arrayBuffer: async () => {} }))),
  window: { innerWidth: 1280, devicePixelRatio: 2, scrollY: 0, matchMedia: () => ({matches:false}),
    scrollTo() { listeners.get('scroll')?.(); },
    addEventListener: (name,fn,options) => {listeners.set(name,fn);listenerOptions.set(name,options);},
    removeEventListener: name => {listeners.delete(name);listenerOptions.delete(name);} },
  document: { hidden:false, addEventListener:(name,fn)=>documentListeners.set(name,fn),removeEventListener:name=>documentListeners.delete(name) },
  ResizeObserver: class {constructor(fn){resized=fn;}observe(){}disconnect(){}},
  requestAnimationFrame: fn => {const id=nextRaf++;raf.set(id,fn);return id;},
  cancelAnimationFrame: id => raf.delete(id),
});
const flush = () => {now+=1000/60;const callbacks=[...raf.values()];raf.clear();callbacks.forEach(fn=>fn(now));};
const respond = async () => {while(responses.length){responses.shift()();await new Promise(resolve=>setImmediate(resolve));}};
const finishPending = async () => {for(const image of ImageFixture.created)if(image.onload)await image.finish();};
const runToEnd = async () => {await finishPending();let ticks=0;for(;ticks<650&&raf.size;ticks++){flush();await finishPending();}assert.equal(raf.size,0,'Playback stops at its endpoint');return ticks;};
const find = (node,predicate) => {
  if (!node || typeof node!=='object') return;
  if (predicate(node)) return node;
  for(const child of (Array.isArray(node)?node:node.children||[])) {const match=find(child,predicate);if(match)return match;}
};
const lastFrame = () => Number(draws.at(-1).url.match(/frame-(\d+)/)[1]);
const hotspotElement = {getBoundingClientRect:()=>hotspotRect};
const event = (pointerType='mouse',extra={}) => ({pointerType,isPrimary:true,button:0,clientX:200,clientY:200,
  currentTarget:hotspotElement,...extra});
const touch = (identifier=7,extra={}) => ({identifier,clientX:200,clientY:200,...extra});
const touchEvent = (touches,changedTouches=touches) => ({touches,changedTouches,currentTarget:hotspotElement});
const focusEvent = (visible=true) => ({currentTarget:{matches:selector=>{assert.equal(selector,':focus-visible');return visible;}}});
try {
  const tree=Showcase({});
  const layers=find(tree,node=>Object.hasOwn(node.props||{},'data-showcase-layers'));
  assert.ok(layers,'The homepage restores the five layer cards');
  const cards=layers.children.flat().flatMap(group=>group.children.flat()).filter(node=>node.type==='article');
  assert.equal(cards.length,5);
  assert.ok(layers.props.className.includes('hidden md:block'),'The five-card layout is desktop only');
  const mobilePanel=find(tree,node=>Object.hasOwn(node.props||{},'data-showcase-mobile-layer'));
  assert.ok(mobilePanel,'Mobile has one persistent layer panel outside the animation stage');
  assert.ok(!mobilePanel.props.className.includes('absolute'),'The mobile panel never covers the motion');
  assert.ok(!mobilePanel.props.className.includes('overflow-x'),'Mobile layers need no horizontal scrolling');
  assert.ok(cards.every(card=>card.props.hidden),'Layer cards wait for the corresponding decoded frame');
  assert.equal(find(tree,node=>node.type==='progress'||node.props?.role==='status'),undefined,'The image stage has no loading percentages or status messages');
  const hotspot=find(tree,node=>node.type==='button'&&node.props?.onPointerEnter).props;
  const cleanups=fixture.effects.map(effect=>effect()).filter(fn=>typeof fn==='function');
  assert.equal(listeners.has('wheel'),false,'Wheel events never control frames or block native scrolling');
  for(const name of ['scroll','touchmove','touchend','touchcancel'])
    assert.equal(listenerOptions.get(name)?.passive,true,`${name} never blocks native mobile scrolling`);
  assert.equal(hotspot.style.touchAction,'pan-y','The image permits native vertical scrolling');
  assert.equal(ImageFixture.created.length,8,'Full preload starts immediately, with bounded concurrency');
  hotspot.onPointerEnter(event());flush();
  assert.equal(draws.length,0,'Undecoded frames are never drawn');
  await ImageFixture.created[0].finish();flush();
  assert.equal(draws.length,1,'The original closed image appears while remaining frames preload');
  for(let i=1;i<38;i++)await ImageFixture.created[i].finish();
  assert.ok(!fixture.writes.some(([index,value])=>index===0&&value),'An incomplete sparse sequence cannot enable playback');
  await ImageFixture.created[38].finish();
  assert.ok(fixture.writes.some(([index,value])=>index===0&&value),'Playback starts from the sparse sequence before the other frames arrive');
  const beforeWrites=fixture.writes.length;
  const openingTicks=await runToEnd();
  assert.equal(ImageFixture.created.length,39,'The first playback needs no frame that is still downloading');
  assert.ok(openingTicks<=252,'Playback over the sparse sequence keeps the original 4.2-second rate without stalling');
  assert.ok(draws.at(-1).url.includes('frame-299.avif'));
  assert.ok(fixture.writes.length-beforeWrites<=6,'Animation updates React only for five layer boundaries and the endpoint');
  assert.ok(fixture.writes.some(([index,value])=>index===3&&value===5),'All five cards appear at the expanded frame');
  assert.equal(layoutReads,1,'Playback never measures layout');
  assert.equal(draws.at(-1).geometry[0],(800-800*1.28)/2,'The original contain scale and center are retained');
  const sparse=new Set(draws.map(draw=>draw.url));
  await respond();
  hotspot.onPointerLeave(event());await runToEnd();
  assert.ok(new Set(draws.map(draw=>draw.url)).size>sparse.size+80,'Later playback draws the in-between frames');
  assert.ok(draws.at(-1).url.includes('frame-000.avif'),'Leaving the image plays back to the closed frame');
  assert.equal(fixture.writes.filter(([index])=>index===3).at(-1)[1],0,'Closing also hides every layer card');
  hotspot.onPointerEnter(event('touch'));flush();
  assert.equal(raf.size,0,'Touch hover alone does not open the image');
  hotspot.onPointerDown(event('touch'));
  flush();assert.equal(raf.size,0,'Touch pointer events alone do not begin a finger session');
  const primary=touch(), secondary=touch(9,{clientY:500});
  hotspot.onTouchStart(touchEvent([primary]));
  for(let i=0;i<30;i++)flush();
  const beforeScrollFrame=lastFrame();
  for(let i=0;i<80;i++){
    listeners.get('touchmove')(touchEvent([primary]));
    hotspot.onPointerMove(event('touch'));
    hotspot.onPointerCancel(event('touch'));
    hotspot.onPointerLeave(event('touch'));
    hotspot.onPointerUp(event('touch'));
    hotspot.onBlur();listeners.get('scroll')();flush();
  }
  const expandedDraws=draws.length;
  assert.ok(lastFrame()>beforeScrollFrame,'Holding through repeated movement, native scroll and pointer cancellation advances playback');
  hotspot.onTouchStart(touchEvent([primary,secondary],[secondary]));
  listeners.get('touchmove')(touchEvent([secondary,primary]));
  listeners.get('touchend')(touchEvent([primary],[secondary]));
  listeners.get('touchcancel')(touchEvent([primary],[secondary]));
  await runToEnd();assert.equal(lastFrame(),299,'Secondary touch starts, movement order, releases and cancellations cannot replace the held finger');
  listeners.get('touchend')(touchEvent([secondary],[primary]));await runToEnd();
  assert.ok(draws.length>expandedDraws);assert.equal(lastFrame(),0,'Physical primary-finger release reverses even while a secondary finger remains');
  hotspot.onFocus(focusEvent(false));flush();
  assert.equal(lastFrame(),0);assert.equal(raf.size,0,'Touch-generated focus cannot reopen after release');
  hotspot.onTouchStart(touchEvent([primary]));await runToEnd();
  listeners.get('touchmove')(touchEvent([touch(7,{clientY:500})]));await runToEnd();
  assert.equal(lastFrame(),0,'Moving the held finger outside collapses');
  listeners.get('touchmove')(touchEvent([primary]));await runToEnd();
  assert.equal(lastFrame(),299,'Moving the same held finger back inside resumes');
  hotspotRect={left:100,right:300,top:-400,bottom:-100};listeners.get('scroll')();await runToEnd();
  assert.equal(lastFrame(),0,'Scrolling uses current image bounds rather than the touch-start rectangle');
  hotspotRect={left:100,right:300,top:100,bottom:400};listeners.get('scroll')();await runToEnd();
  assert.equal(lastFrame(),299,'The held finger resumes when scrolling puts the image back under it');
  listeners.get('touchcancel')(touchEvent([secondary],[primary]));await runToEnd();
  assert.equal(lastFrame(),0,'Actual primary touch cancellation closes the image');
  listeners.get('touchmove')(touchEvent([primary]));flush();
  assert.equal(raf.size,0,'A cancelled session cannot be revived by further touch movement');
  hotspot.onPointerDown(event('pen'));for(let i=0;i<30;i++){hotspot.onPointerMove(event('pen'));flush();}
  const penFrame=lastFrame();hotspot.onPointerUp(event('pen',{isPrimary:false}));flush();
  assert.ok(lastFrame()>=penFrame,'Secondary pen input cannot interrupt playback');
  hotspot.onPointerMove(event('pen',{clientY:500}));await runToEnd();assert.equal(lastFrame(),0);
  hotspot.onPointerMove(event('pen'));await runToEnd();assert.equal(lastFrame(),299,'Pen movement back into the image still opens');
  hotspot.onPointerUp(event('pen'));await runToEnd();assert.equal(lastFrame(),0,'Pen release still closes');
  for(const stop of [()=>listeners.get('scroll')(),()=>listeners.get('blur')(),()=>hotspot.onPointerCancel(event()),()=>hotspot.onBlur(),()=>hotspot.onKeyDown({key:'Escape'})]) {
    hotspot.onFocus(focusEvent());for(let i=0;i<30;i++)flush();stop();await runToEnd();
    assert.ok(draws.at(-1).url.includes('frame-000.avif'),'Scroll, lost focus, cancellation and Escape collapse');
  }
  for(const stop of [()=>listeners.get('blur')(),()=>{document.hidden=true;documentListeners.get('visibilitychange')();},()=>hotspot.onKeyDown({key:'Escape'})]) {
    hotspot.onTouchStart(touchEvent([primary]));for(let i=0;i<30;i++)flush();stop();await runToEnd();
    assert.equal(lastFrame(),0,'Window blur, hidden tab and Escape close a held touch session');
    listeners.get('touchmove')(touchEvent([primary]));flush();assert.equal(raf.size,0,'Hard exits clear the held finger');
    document.hidden=false;
  }
  hotspot.onClick({detail:0});await runToEnd();
  assert.ok(draws.at(-1).url.includes('frame-299.avif'),'Assistive technology can activate without pointer input');
  hotspot.onKeyDown({key:'Escape'});await runToEnd();
  hotspot.onKeyDown({key:'Enter',preventDefault(){}});await runToEnd();
  assert.ok(draws.at(-1).url.includes('frame-299.avif'),'Enter replays after Escape');
  rect={width:400,height:350};resized();flush();
  assert.equal(canvas.width,750);assert.equal(canvas.height,656,'Canvas resolution is capped at the source frame, below device resolution');
  hotspot.onTouchStart(touchEvent([primary]));flush();cleanups.forEach(fn=>fn());
  assert.equal(raf.size,0);assert.equal(listeners.size,0);assert.equal(listenerOptions.size,0);assert.equal(documentListeners.size,0);
  const preparedImages=ImageFixture.created.length;
  fixture.effects=[];fixture.writes=[];fixture.nextState=0;
  Showcase({});
  const cachedCleanups=fixture.effects.map(effect=>effect()).filter(fn=>typeof fn==='function');flush();
  await finishPending();flush();assert.equal(ImageFixture.created.length,preparedImages,'Home remount reuses the decoded sparse sequence');
  assert.ok(fixture.writes.some(([index,value])=>index===0&&value),'Cached-ready home initializes readiness immediately');
  cachedCleanups.forEach(fn=>fn());
  fixture.effects=[];fixture.writes=[];fixture.nextState=0;ImageFixture.created=[];
  window.innerWidth=390;window.matchMedia=()=>({matches:true});
  const {default:MobileShowcase}=await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}#mobile`);
  const mobileTree=MobileShowcase({});
  const mobileHotspot=find(mobileTree,node=>node.type==='button'&&node.props?.onPointerEnter).props;
  const mobileCleanups=fixture.effects.map(effect=>effect()).filter(fn=>typeof fn==='function');
  assert.ok(ImageFixture.created.every(image=>image.url.includes('-640.avif')),'Phones prepare the lighter full sequence');
  for(let i=0;i<ImageFixture.created.length;i++)await ImageFixture.created[i].finish();flush();
  mobileHotspot.onFocus(focusEvent());await finishPending();flush();
  assert.ok(draws.at(-1).url.includes('frame-299-640.avif'),'Reduced motion shows the endpoint immediately');
  mobileHotspot.onBlur();await finishPending();flush();assert.ok(draws.at(-1).url.includes('frame-000-640.avif'));
  mobileCleanups.forEach(fn=>fn());
  fixture.effects=[];fixture.writes=[];fixture.nextState=0;ImageFixture.created=[];window.matchMedia=()=>({matches:false});
  const late=await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}#late`);
  const lateHotspot=find(late.default({}),node=>node.type==='button'&&node.props?.onPointerEnter).props;
  const lateCleanups=fixture.effects.map(effect=>effect()).filter(fn=>typeof fn==='function');
  const finishExcept=async names=>{for(const image of ImageFixture.created)if(image.onload&&!names.some(name=>image.url.includes(name)))await image.finish();};
  const held=[96,149].map(index=>`frame-${String(Math.round(index*299/149)).padStart(3,'0')}`);
  await finishExcept(held);late.prepareShowcaseFrames().bypass();
  lateHotspot.onFocus(focusEvent());for(let i=0;i<650;i++)flush();
  assert.equal(raf.size,0,'After the entry deadline a stalled tween pauses instead of burning screen ticks');
  const heldFrame=lastFrame();assert.ok(heldFrame>150&&heldFrame<193,'A missing sparse frame holds the previous image');
  await finishExcept(held.slice(1));for(let i=0;i<650;i++)flush();
  assert.ok(lastFrame()>heldFrame&&lastFrame()<299,'Playback resumes when the frame arrives and holds before a missing last frame');
  await finishPending();for(let i=0;i<650;i++)flush();
  assert.equal(lastFrame(),299,'The last frame is drawn when it arrives after the tween reached its end');
  lateCleanups.forEach(fn=>fn());window.matchMedia=()=>({matches:true});
  fixture.effects=[];fixture.writes=[];fixture.nextState=0;ImageFixture.created=[];
  const {default:MissingShowcase}=await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}#missing`);
  const missingTree=MissingShowcase({});
  const missingHotspot=find(missingTree,node=>node.type==='button'&&node.props?.onPointerEnter).props;
  const missingCleanups=fixture.effects.map(effect=>effect()).filter(fn=>typeof fn==='function');
  missingHotspot.onFocus(focusEvent());flush();
  const beforeMissing=draws.length;
  for(let i=0;i<ImageFixture.created.length;i++){ImageFixture.created[i].onerror();ImageFixture.created[i].onerror();}
  flush();
  assert.equal(ImageFixture.created.length,39,'Terminal failures finish only the sparse sequence');
  assert.equal(draws.length,beforeMissing);
  assert.ok(!fixture.writes.some(([index,value])=>index===0&&value),'Missing images never enable playback');
  assert.deepEqual(fixture.writes.filter(([index])=>index===4),[[4,true]],'Missing images replace the endless skeleton wait with one retry offer');
  missingCleanups.forEach(fn=>fn());
  console.log('PASS showcase: skeleton failure retry, late last frame, five restored layer cards, 150 samples, buffered playback and stall/resume, original framing, held touch through native scroll, finger isolation, live bounds, keyboard, reduced motion and cleanup.');
} finally {
  globalThis.fetch=originalFetch;
  for(const name of ['showcaseFixture','Image','window','document','ResizeObserver','requestAnimationFrame','cancelAnimationFrame']) delete globalThis[name];
}
