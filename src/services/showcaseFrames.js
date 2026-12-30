// At ~120 ms per request, 3 at a time delivers 26 frames/s; playback needs 36.
const CONCURRENCY = 8;

// A small request queue lets the current frame take priority over background preload.
export function loadShowcaseFrames({ count, getPath, getFallbackPath, onLoad, ImageClass = Image, timeoutMs=8000, maxCached=count, keep=()=>false, canLoad=()=>true }) {
  const images = new Array(count);
  const ready = new Array(count).fill(false);
  const settled = new Array(count).fill(false);
  const pending = [];
  const started = new Set();
  const cancellations = new Map();
  let active = true, running = 0, focus = 0;
  const trim = () => {
    const cached=ready.flatMap((value,index)=>value?[index]:[]);
    const evictable=cached.filter(index=>!keep(index)).sort((a,b)=>Math.abs(b-focus)-Math.abs(a-focus));
    for(const index of evictable.slice(0,Math.max(0,cached.length-maxCached))){
      images[index]?.removeAttribute('src');images[index]=undefined;
      ready[index]=false;settled[index]=false;started.delete(index);
    }
  };
  const pump = () => {
    while (active && running < CONCURRENCY && pending.length) {
      const index = pending.shift();
      if (started.has(index)) continue;
      started.add(index);
      running++;
      const image = new ImageClass();
      images[index] = image;
      image.decoding = 'async';
      let fallback = false, finished = false, timer, attempt=0;
      const done = success => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);cancellations.delete(index);
        image.onload = image.onerror = null;
        running--;
        if (active) {
          ready[index] = success;
          settled[index] = true;
          trim();
          onLoad(index, success);
          pump();
        }
      };
      const fail = () => {
        if (!active || finished) return;
        if (!fallback && getFallbackPath) {
          fallback = true;
          start(getFallbackPath(index));
        } else done(false);
      };
      const start = path => {
      const currentAttempt=++attempt;
      clearTimeout(timer);
      timer=setTimeout(fail,timeoutMs);timer?.unref?.();
      image.onload = async () => {
        try {
          if (typeof image.decode === 'function') await image.decode();
          if (active && !finished && currentAttempt===attempt) done(image.naturalWidth > 0);
        } catch { if(currentAttempt===attempt)fail(); }
      };
      image.onerror = () => {if(currentAttempt===attempt)fail();};
      image.src = path;
      };
      cancellations.set(index,()=>{finished=true;clearTimeout(timer);image.onload=image.onerror=null;image.removeAttribute('src');running--;cancellations.delete(index);});
      start(getPath(index));
    }
  };
  return {
    images,
    ready,
    settled,
    maxCached,
    request(index) {
      if (!active || index < 0 || index >= count) return;
      focus=index;
      if(started.has(index)||!canLoad(index))return;
      const queued = pending.indexOf(index);
      if (queued >= 0) pending.splice(queued, 1);
      pending.unshift(index);
      pump();
    },
    preload(start = 0, end = count) {
      if (!active) return;
      for (let index = Math.max(0, start); index < Math.min(count, end); index++) {
        if (!started.has(index) && canLoad(index) && !pending.includes(index)) pending.push(index);
      }
      pump();
    },
    retry(index) {
      if (!active || index<0 || index>=count || ready[index]) return;
      cancellations.get(index)?.();
      images[index]?.removeAttribute('src');
      settled[index] = false;
      started.delete(index);
      pending.unshift(index);
      pump();
    },
    dispose() {
      active = false;
      for(const cancel of [...cancellations.values()])cancel();
      pending.length = 0;
      ready.fill(false);
      settled.fill(false);
      images.forEach(image => {if(!image)return;
        image.onload = image.onerror = null;
        image.removeAttribute('src');
      });
    },
  };
}

export const SHOWCASE_FRAME_COUNT = 150;
export const SHOWCASE_DURATION_MS = 299 / 72 * 1000;

// Every fourth frame loads first and stays decoded. Blending between these anchors plays the
// whole sequence at once, while the frames in between arrive in the background.
export const ANCHOR_STEP = 4;
export const showcaseAnchor = index => index === SHOWCASE_FRAME_COUNT - 1 ? index : index - index % ANCHOR_STEP;
const FRAMES = Array.from({length: SHOWCASE_FRAME_COUNT}, (_, index) => index);
const ANCHORS = FRAMES.filter(index => showcaseAnchor(index) === index);
// Halve the largest gaps before filling the rest.
const IN_BETWEENS = [...FRAMES.filter(index => index % ANCHOR_STEP === 2), ...FRAMES.filter(index => index % 2 && !ANCHORS.includes(index))];

let showcaseSequence;

// One decoded sequence per visit, shared by the entry screen and home page.
// On a slow network the page opens after entryTimeoutMs and the frames keep loading behind it.
export function prepareShowcaseFrames({entryTimeoutMs=4000,imageTimeoutMs=8000}={}) {
  if (showcaseSequence) return showcaseSequence;
  const listeners = new Set();
  let loadedCount = 0, ready = false, bypassed=false, disposed=false, nextDownload=0, deadline, idleTimer;
  const everLoaded=new Set();
  const downloaded=new Set(ANCHORS);
  let snapshot = { loadedCount: 0, ready: false, failed: false };
  const publish = () => {
    ready ||= ANCHORS.every(index => loader.ready[index]) || bypassed;
    if(ready)clearTimeout(deadline);
    snapshot = { loadedCount, ready, bypassed,
      failed: !ready && ANCHORS.some(index => loader.settled[index] && !loader.ready[index]) };
    listeners.forEach(listener => listener());
  };
  // In-between files go to the HTTP cache first, so decoding one during playback never waits for the network.
  const download = async () => {
    while (!disposed && nextDownload < IN_BETWEENS.length) {
      const index = IN_BETWEENS[nextDownload++];
      try { await (await fetch(getPath(index), {priority:'low'})).arrayBuffer(); } catch { /* the loader retries with its fallback */ }
      downloaded.add(index);
    }
  };
  const mobile = window.innerWidth < 768;
  const framePath = index => `/assets/animation-optimized/frame-${String(Math.round(index * 299 / (SHOWCASE_FRAME_COUNT - 1))).padStart(3, '0')}`;
  const getPath = index => `${framePath(index)}${mobile ? '-640' : ''}.avif?v=1`;
  const loader = loadShowcaseFrames({
    count: SHOWCASE_FRAME_COUNT,
    maxCached:72,keep:index=>ANCHORS.includes(index),canLoad:index=>downloaded.has(index),timeoutMs:imageTimeoutMs,
    getPath,
    // Also serves browsers without AVIF.
    getFallbackPath: index => `${framePath(index)}-640.webp?v=3`,
    onLoad: (index, loaded) => {
      if (loaded && !everLoaded.has(index)){everLoaded.add(index);loadedCount++;}
      publish();
      if (!nextDownload && ANCHORS.every(anchor => loader.settled[anchor])) for (let i = 0; i < CONCURRENCY; i++) download();
    },
  });
  showcaseSequence = {
    loader,
    getSnapshot: () => snapshot,
    subscribe: listener => {
      clearTimeout(idleTimer);listeners.add(listener);
      return () => {listeners.delete(listener);if(!listeners.size){idleTimer=setTimeout(()=>{disposed=true;loader.dispose();clearTimeout(deadline);showcaseSequence=undefined;},30000);idleTimer?.unref?.();}};
    },
    bypass() {bypassed=true;publish();},
    retry() {
      const failed=ANCHORS.filter(index=>!loader.ready[index]);
      failed.forEach(index => loader.retry(index));
      publish();
    },
    dispose(){disposed=true;clearTimeout(deadline);clearTimeout(idleTimer);loader.dispose();listeners.clear();if(showcaseSequence?.loader===loader)showcaseSequence=undefined;},
  };
  deadline=setTimeout(()=>{bypassed=true;publish();},entryTimeoutMs);deadline?.unref?.();
  ANCHORS.forEach(index => loader.preload(index, index + 1));
  return showcaseSequence;
}
