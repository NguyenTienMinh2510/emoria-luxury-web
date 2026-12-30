import React, { useRef, useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { gsap } from 'gsap/gsap-core';
import { prepareShowcaseFrames, showcaseAnchor, ANCHOR_STEP, SHOWCASE_FRAME_COUNT, SHOWCASE_DURATION_MS } from '../services/showcaseFrames.js';
import { ChevronDown } from 'lucide-react';

// Evenly sampled frames retain the original framing and playback duration.
const TOTAL_FRAMES = SHOWCASE_FRAME_COUNT;
// A stalled tab resumes where it stopped instead of jumping through the sequence.
gsap.ticker.lagSmoothing(100, 33);
const SHOWCASE_LAYERS = [
  { name: 'Nắp Vòm Bạc S925 Đúc Khối', description: 'Mặt nạ bảo vệ đúc khối, khắc logo EMORIA và họa tiết mặt trời.', frame: 30 },
  { name: 'Seal Silicon Kháng Nước', description: 'Vòng đệm đàn hồi giúp khoang linh kiện kín khít, chống ẩm và mồ hôi.', frame: 48 },
  { name: 'Vi Chip NFC & Cuộn Đồng', description: 'Chạm điện thoại để mở Memory Space, hoạt động bằng cảm ứng từ và không cần pin.', frame: 66 },
  { name: 'Lá Chắn Từ Ferrite', description: 'Lớp chống nhiễu giúp điện thoại đọc chip NFC bên trong trang sức bạc.', frame: 80 },
  { name: 'Khung Đáy Bạc S925 & Quai Dây', description: 'Khung đế nguyên khối giữ và bảo vệ toàn bộ linh kiện của kỷ vật.', frame: 86 }
];

export default function ProductExplodedShowcase({ currentUser, onOpenAuth }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const frameLoaderRef = useRef(null);
  const canvasSizeRef = useRef(null);
  const paintFrameRef = useRef(0);
  const tweenRef = useRef(null);
  const currentFrameRef = useRef(0);
  const targetFrameRef = useRef(0);
  const paintedPositionRef = useRef(null);
  const preparedRef = useRef(false);
  const reducedMotionRef = useRef(false);
  const touchBoundsRef = useRef(null);
  const activeTouchRef = useRef(null);
  const visibleLayersRef = useRef(0);
  const frameVisibleRef=useRef(false), readinessRef=useRef(false), failedRef=useRef(false);

  const [isLoaded, setIsLoaded] = useState(false);
  const [hasFrame,setHasFrame]=useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [visibleLayers, setVisibleLayers] = useState(0);
  const [failed, setFailed] = useState(false);
  const revealed = isLoaded && hasFrame;
  const activeLayer = SHOWCASE_LAYERS[Math.max(0, visibleLayers - 1)];

  const drawFrame = useCallback((index) => {
    currentFrameRef.current = index;
    if (paintFrameRef.current) return;
    paintFrameRef.current = requestAnimationFrame(() => {
      paintFrameRef.current = 0;
      const loader = frameLoaderRef.current;
      const canvas = canvasRef.current;
      if (!loader || !canvas || !canvasSizeRef.current) return;
      let frameIndex = Math.floor(currentFrameRef.current);
      // Keep a valid image visible if both delivery and original copies fail.
      while (frameIndex >= 0 && !loader.ready[frameIndex]) frameIndex--;
      if (frameIndex < 0) frameIndex = loader.ready.findIndex(Boolean);
      if (frameIndex < 0) return;
      // Blend towards the next sample so motion follows the display rate, not the 36 fps source.
      // Until the in-between frames arrive, the next sample is the next anchor.
      let nextIndex = Math.floor(currentFrameRef.current) + 1;
      while (nextIndex < TOTAL_FRAMES && !loader.ready[nextIndex] && showcaseAnchor(nextIndex) !== nextIndex) nextIndex++;
      const fraction = (currentFrameRef.current - frameIndex) / (nextIndex - frameIndex);
      const blend = fraction > 0 && fraction < 1 && loader.ready[nextIndex] && nextIndex - frameIndex <= ANCHOR_STEP ? fraction : 0;
      const position = `${frameIndex}/${nextIndex}/${blend}`;
      if (paintedPositionRef.current === position) return;
      loader.request(frameIndex);
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;
      const img = loader.images[frameIndex];
      paintedPositionRef.current = position;
      const layerFrame = frameIndex * 119 / (TOTAL_FRAMES - 1);
      const layerCount = SHOWCASE_LAYERS.filter(layer => layerFrame >= layer.frame).length;
      if (visibleLayersRef.current !== layerCount) {
        visibleLayersRef.current = layerCount;
        setVisibleLayers(layerCount);
      }
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const imgAspect = img.width / img.height;
      const canvasAspect = canvas.width / canvas.height;
      const scale = canvasSizeRef.current.scale;
      const drawW = canvasAspect > imgAspect ? canvas.height * scale * imgAspect : canvas.width * scale;
      const drawH = drawW / imgAspect;
      const drawX = (canvas.width - drawW) / 2;
      const yOffset = -canvas.height * 0.035 * Math.min(1, Math.max(0, (layerFrame - 40) / 8));
      const drawY = (canvas.height - drawH) / 2 + yOffset;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      if (blend) {
        ctx.globalAlpha = blend;
        ctx.drawImage(loader.images[nextIndex], drawX, drawY, drawW, drawH);
        ctx.globalAlpha = 1;
      }
      if(!frameVisibleRef.current){frameVisibleRef.current=true;setHasFrame(true);}
      // Fade the visible frame edges into the black page so no video rectangle shows.
      const left = Math.max(0, drawX), right = Math.min(canvas.width, drawX + drawW);
      const top = Math.max(0, drawY), bottom = Math.min(canvas.height, drawY + drawH);
      const fadeX = (right - left) * 0.12, fadeY = (bottom - top) * 0.16;
      const width = right - left, height = bottom - top;
      // Each strip starts at an outer edge and overlaps it by 1px to hide the resampled image border.
      for (const [x0, y0, x1, y1, ...strip] of [
        [0, top, 0, top + fadeY, left, top - 1, width, fadeY + 1],
        [0, bottom, 0, bottom - fadeY, left, bottom - fadeY, width, fadeY + 1],
        [left, 0, left + fadeX, 0, left - 1, top, fadeX + 1, height],
        [right, 0, right - fadeX, 0, right - fadeX, top, fadeX + 1, height],
      ]) {
        const fade = ctx.createLinearGradient(x0, y0, x1, y1);
        fade.addColorStop(0, '#000');
        fade.addColorStop(1, 'transparent');
        ctx.fillStyle = fade;
        ctx.fillRect(...strip);
      }
    });
  }, []);

  const animateTo = useCallback((target) => {
    const loader = frameLoaderRef.current;
    const isPending = index => !loader.settled[showcaseAnchor(index)];
    if (targetFrameRef.current === target && tweenRef.current) {
      const { tween, playhead, finish } = tweenRef.current;
      if (!tween.paused() || isPending(Math.floor(playhead.frame))) return;
      if (playhead.frame === target) finish();
      else tween.play();
      return;
    }
    targetFrameRef.current = target;
    tweenRef.current?.tween.kill();
    tweenRef.current = null;
    if (!preparedRef.current) return;
    if (reducedMotionRef.current) {
      loader.request(target);
      drawFrame(target);
      setIsExpanded(target === TOTAL_FRAMES - 1 && loader.ready[target]);
      return;
    }
    const start = currentFrameRef.current;
    if (target === start) return;
    if (target === 0) setIsExpanded(false);
    const forward = target > start;
    const playhead = { frame: start };
    const finish = () => {
      drawFrame(target);
      tweenRef.current = null;
      setIsExpanded(target === TOTAL_FRAMES - 1);
    };
    const tween = gsap.to(playhead, {
      frame: target,
      duration: Math.abs(target - start) / (TOTAL_FRAMES - 1) * SHOWCASE_DURATION_MS / 1000,
      ease: 'sine.inOut',
      onUpdate: () => {
        const index = Math.floor(playhead.frame);
        loader.request(index);
        loader.preload(Math.max(0, index - (forward ? 8 : 24)), Math.min(TOTAL_FRAMES, index + (forward ? 25 : 9)));
        // Hold the last decoded frame during a network stall; the loader resumes the tween.
        if (isPending(index)) tween.pause();
        else drawFrame(playhead.frame);
      },
      onComplete: () => { if (!isPending(target)) finish(); },
    });
    tweenRef.current = { tween, playhead, finish };
  }, [drawFrame]);

  useEffect(() => {
    preparedRef.current = false;
    reducedMotionRef.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    const sequence = prepareShowcaseFrames();
    frameLoaderRef.current = sequence.loader;
    sequence.loader.request(0);
    const sync = () => {
      const { loadedCount, ready, failed: stopped } = sequence.getSnapshot();
      preparedRef.current = ready;
      if(readinessRef.current!==ready){readinessRef.current=ready;setIsLoaded(ready);}
      const nowFailed = stopped || (ready && !loadedCount);
      if (failedRef.current !== nowFailed) { failedRef.current = nowFailed; setFailed(nowFailed); }
      if (loadedCount) drawFrame(currentFrameRef.current);
      if (ready) animateTo(targetFrameRef.current);
    };
    const unsubscribe = sequence.subscribe(sync);
    sync();
    return () => {
      preparedRef.current = false;
      unsubscribe();
      frameLoaderRef.current = null;
      cancelAnimationFrame(paintFrameRef.current);
      tweenRef.current?.tween.kill();
      tweenRef.current = null;
      paintFrameRef.current = 0;
      currentFrameRef.current = targetFrameRef.current = 0;
      paintedPositionRef.current = null;
      visibleLayersRef.current = 0;
    };
  }, [drawFrame, animateTo]);

  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const scale = window.innerWidth < 768 ? 1.4 : window.innerWidth < 1024 ? 1.18 : 1.28;
      // Pixels beyond the source frame add compositing cost but no detail.
      const sourceWidth = window.innerWidth < 768 ? 640 : 960;
      const dpr = Math.min(window.devicePixelRatio || 1, Math.max(1, sourceWidth / (rect.width * scale)));
      const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
      if (!width || !height) return;
      if (canvas.width !== width || canvas.height !== height || canvasSizeRef.current?.scale !== scale) {
        canvas.width = width;
        canvas.height = height;
        canvasSizeRef.current = { scale };
        paintedPositionRef.current = null;
        drawFrame(currentFrameRef.current);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    if (canvasRef.current) observer?.observe(canvasRef.current);
    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [drawFrame]);

  const collapse = useCallback(() => {
    touchBoundsRef.current = null;
    activeTouchRef.current = null;
    animateTo(0);
  }, [animateTo]);

  const updateTouch = useCallback(() => {
    const touch = activeTouchRef.current;
    if (!touch) return;
    const bounds = touch.element.getBoundingClientRect();
    const inside = touch.clientX >= bounds.left && touch.clientX <= bounds.right &&
      touch.clientY >= bounds.top && touch.clientY <= bounds.bottom;
    animateTo(inside ? TOTAL_FRAMES - 1 : 0);
  }, [animateTo]);

  useEffect(() => {
    const hide = () => { if (document.hidden) collapse(); };
    const scroll = () => { if (activeTouchRef.current) updateTouch(); else collapse(); };
    const moveTouch = (event) => {
      const active = activeTouchRef.current;
      const touch = active && Array.from(event.touches).find(touch => touch.identifier === active.identifier);
      if (!touch) return;
      active.clientX = touch.clientX;
      active.clientY = touch.clientY;
      updateTouch();
    };
    const endTouch = (event) => {
      const active = activeTouchRef.current;
      if (active && !Array.from(event.touches).some(touch => touch.identifier === active.identifier)) collapse();
    };
    window.addEventListener('scroll', scroll, { passive: true });
    // Native scrolling cancels pointer events; touch events track the actual finger until release.
    window.addEventListener('touchmove', moveTouch, { passive: true });
    window.addEventListener('touchend', endTouch, { passive: true });
    window.addEventListener('touchcancel', endTouch, { passive: true });
    window.addEventListener('blur', collapse);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('touchmove', moveTouch);
      window.removeEventListener('touchend', endTouch);
      window.removeEventListener('touchcancel', endTouch);
      window.removeEventListener('blur', collapse);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [collapse, updateTouch]);

  const handleScrollToNext = () => {
    collapse();
    if (containerRef.current) {
      const targetY = containerRef.current.offsetTop + containerRef.current.offsetHeight;
      window.scrollTo({ top: targetY, behavior: 'smooth' });
    }
  };

  const handlePointerDown = (event) => {
    if (!event.isPrimary || event.button !== 0 || event.pointerType === 'touch') return;
    touchBoundsRef.current = event.currentTarget.getBoundingClientRect();
    animateTo(TOTAL_FRAMES - 1);
  };

  const handlePointerMove = (event) => {
    const bounds = touchBoundsRef.current;
    if (!event.isPrimary || !bounds || event.pointerType !== 'pen') return;
    const inside = event.clientX >= bounds.left && event.clientX <= bounds.right &&
      event.clientY >= bounds.top && event.clientY <= bounds.bottom;
    animateTo(inside ? TOTAL_FRAMES - 1 : 0);
  };

  return (
    <section
      id="product-exploded-showcase"
      ref={containerRef}
      className="relative min-h-[100svh] md:h-[100dvh] md:min-h-[600px] w-full bg-black text-white selection:bg-silver/20 select-none overflow-hidden flex flex-col justify-between items-center"
    >
      {/* Above the opaque canvas, so header and stage share one lit, textured surface */}
      <div aria-hidden="true" className="showcase-surface" />

      {/* 1. TOP HERO BRAND HEADER */}
      <div className="shrink-0 w-full max-w-4xl mx-auto flex flex-col items-center text-center relative z-30 pt-9 sm:pt-10 pb-0.5 px-4">
        {/* 3D Metallic EMORIA Logo */}
        <motion.div
          animate={{ y: [-3, 3, -3] }}
          transition={{ duration: 6, ease: "easeInOut", repeat: Infinity }}
          className="relative inline-flex flex-col items-center select-none mt-0.5"
        >
          <img
            src="/assets/logo.png"
            alt="EMORIA Logo"
            style={{ imageRendering: '-webkit-optimize-contrast' }}
            className="w-[60vw] max-w-[240px] sm:max-w-[280px] md:max-w-[310px] h-auto object-contain drop-shadow-[0_6px_28px_rgba(255,255,255,0.25)] select-none"
          />
        </motion.div>

        {/* Official Slogan with Silver Gradients & Diamond Accents */}
        <div className="flex items-center justify-center gap-2 sm:gap-3 mt-0.5 sm:mt-1 px-4">
          <span className="w-6 sm:w-10 h-px bg-gradient-to-r from-transparent via-slate-400/40 to-transparent" />
          <p className="text-[10px] sm:text-xs md:text-sm font-sans font-medium tracking-[0.28em] sm:tracking-[0.38em] text-transparent bg-clip-text bg-gradient-to-r from-slate-300 via-white to-slate-300 uppercase text-center drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
            MỘT CHẠM MỞ KÍ ỨC · TRỌN ĐỜI GIỮ YÊU THƯƠNG
          </p>
          <span className="w-6 sm:w-10 h-px bg-gradient-to-r from-transparent via-slate-400/40 to-transparent" />
        </div>

        {/* PURE TEXT AUTH LINKS: KHÔNG Ô BUTTON, KHÔNG ICON, KHÔNG LỖI FONT */}
        <div className="mt-1 sm:mt-1.5 flex items-center justify-center">
          {currentUser ? (
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-300 font-sans tracking-wide">
                Xin chào, <strong className="text-white font-medium">{currentUser}</strong>
              </span>
              <span className="text-slate-600 text-xs">✦</span>
              <button
                onClick={() => onOpenAuth && onOpenAuth('login')}
                className="text-xs font-sans tracking-[0.2em] uppercase text-slate-300 hover:text-white underline underline-offset-4 transition-colors cursor-pointer"
              >
                Tài khoản
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-6 sm:gap-8">
              <button
                onClick={() => onOpenAuth && onOpenAuth('login')}
                className="text-xs sm:text-sm font-sans font-medium tracking-[0.22em] text-slate-300 hover:text-white uppercase transition-colors cursor-pointer hover:drop-shadow-[0_0_8px_rgba(255,255,255,0.6)]"
              >
                Đăng nhập
              </button>
              <span className="text-slate-500 text-xs select-none">✦</span>
              <button
                onClick={() => onOpenAuth && onOpenAuth('register')}
                className="text-xs sm:text-sm font-sans font-medium tracking-[0.22em] text-slate-300 hover:text-white uppercase transition-colors cursor-pointer hover:drop-shadow-[0_0_8px_rgba(255,255,255,0.6)]"
              >
                Đăng ký
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. MAIN CENTER CANVAS (FULL VIEWPORT WIDTH - ABSOLUTE TRUE CENTER) */}
      <div className="relative w-full flex-1 min-h-[clamp(320px,50svh,560px)] md:min-h-0 flex items-center justify-center">

        {/* RESPONSIVE CANVAS STAGE (Đảm bảo dây chuyền nằm đúng tuyệt đối chính tâm màn hình) */}
        <div
          className="relative w-full h-full min-h-[clamp(320px,50svh,560px)] md:min-h-0 flex items-center justify-center overflow-hidden"
        >
          {!revealed && <div data-showcase-skeleton aria-hidden="true" className="skeleton-block !absolute inset-x-0 mx-auto h-64 w-52 rounded-3xl md:top-[4%] md:h-[78%] md:w-[400px]" />}
          <canvas
            ref={canvasRef}
            className={`absolute inset-0 w-full h-full block pointer-events-none transition-opacity duration-700 ${revealed ? 'opacity-100' : 'opacity-0'}`}
          />
          {failed && <button type="button" onClick={() => prepareShowcaseFrames().retry()}
            className="absolute bottom-6 z-20 min-h-11 px-4 text-sm text-slate-200 underline underline-offset-4">
            Chưa tải được hình ảnh. Thử lại
          </button>}

          <button
            type="button"
            aria-label="Bung 5 tầng linh kiện: rê chuột hoặc giữ chạm, rời ảnh để thu lại"
            aria-busy={!isLoaded}
            aria-expanded={isExpanded}
            onPointerEnter={event => { if (event.pointerType === 'mouse') animateTo(TOTAL_FRAMES - 1); }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerLeave={event => { if (event.isPrimary && event.pointerType !== 'touch') collapse(); }}
            onPointerUp={event => { if (event.isPrimary && event.pointerType !== 'touch') collapse(); }}
            onPointerCancel={event => { if (event.isPrimary && event.pointerType !== 'touch') collapse(); }}
            onTouchStart={event => {
              if (activeTouchRef.current) return;
              const touch = event.changedTouches[0];
              if (!touch) return;
              activeTouchRef.current = { identifier: touch.identifier, clientX: touch.clientX,
                clientY: touch.clientY, element: event.currentTarget };
              animateTo(TOTAL_FRAMES - 1);
            }}
            onFocus={event => { if (event.currentTarget.matches(':focus-visible')) animateTo(TOTAL_FRAMES - 1); }}
            onBlur={() => { if (!activeTouchRef.current) collapse(); }}
            onClick={event => { if (event.detail === 0) animateTo(TOTAL_FRAMES - 1); }}
            onKeyDown={event => {
              if (event.key === 'Escape') collapse();
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                animateTo(TOTAL_FRAMES - 1);
              }
            }}
            className="absolute inset-0 md:left-[32%] md:right-[32%] md:top-[8%] md:bottom-[5%] z-10 rounded-3xl bg-transparent cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60"
            style={{ touchAction: 'pan-y' }}
          />
        </div>

        <div data-showcase-layers aria-label="5 tầng linh kiện của kỷ vật"
          aria-hidden={visibleLayers === 0}
          className="hidden md:block absolute z-20 inset-0 pointer-events-none">
          {[0, 2].map(start => (
            <div key={start} className={`contents md:absolute md:top-1/2 md:-translate-y-1/2 md:flex md:flex-col md:gap-1.5 md:w-[27%] md:max-w-[290px] ${start === 0 ? 'md:left-3 lg:left-8' : 'md:right-3 lg:right-8'}`}>
              {SHOWCASE_LAYERS.slice(start, start === 0 ? 2 : 5).map((layer, offset) => (
                <article key={layer.frame} hidden={start + offset >= visibleLayers}
                  className={`shrink-0 min-w-0 w-full rounded-xl border border-white/20 bg-black/90 pointer-events-auto ${start === 0 ? 'p-3' : 'p-2.5'}`}>
                  <p className="text-[10px] uppercase tracking-[.2em] text-amber-300">Tầng 0{start + offset + 1}</p>
                  <h4 className={`mt-1 font-semibold text-white ${start === 0 ? 'text-xs lg:text-sm' : 'text-[11px] lg:text-xs leading-snug'}`}>{layer.name}</h4>
                  <p className={`mt-1 text-slate-300 ${start === 0 ? 'text-[11px] leading-relaxed' : 'text-[10px] leading-snug'}`}>{layer.description}</p>
                </article>
              ))}
            </div>
          ))}
        </div>

      </div>

      <article data-showcase-mobile-layer aria-label="Tầng linh kiện đang xem"
        className="md:hidden shrink-0 relative z-20 w-[calc(100%_-_1.5rem)] max-w-sm h-[128px] rounded-xl border border-white/20 bg-white/[.04] p-3 mb-3">
        <p className="text-[10px] uppercase tracking-[.2em] text-amber-300">Tầng {Math.max(1, visibleLayers)} / 5</p>
        <h4 className="mt-1 text-xs leading-4 font-semibold text-white">{activeLayer.name}</h4>
        <p className="mt-1 text-[11px] leading-4 text-slate-300">{activeLayer.description}</p>
      </article>

      {/* Collection navigation stays available while the frames are preparing. */}
      <div className="shrink-0 relative z-30 w-full max-w-2xl mx-auto flex flex-col items-center gap-2 pb-3 px-3 sm:px-6">
        <button type="button" onClick={handleScrollToNext}
          className="cta-luxury-gold !px-8 !py-3.5 text-xs sm:text-sm tracking-[0.2em]">
          <span>Khám phá bộ sưu tập</span>
          <ChevronDown className="w-4 h-4 text-dark-950" />
        </button>
      </div>

    </section>
  );
}
