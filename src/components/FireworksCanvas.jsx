import React, { forwardRef, memo, useEffect, useImperativeHandle, useRef } from 'react';
import { celebrationAudio } from '../utils/audio.js';
import { DEFAULT_QUALITY, getPreset } from '../utils/graphicsQuality.js';

const DEFAULT_PALETTE = [
  '#ffd86b',
  '#ff5ea8',
  '#38d6ff',
  '#ff9b54',
  '#9c7dff',
  '#58f3c6',
  '#fff6dc',
];

const PATTERNS = ['chrysanthemum', 'willow', 'ring', 'double', 'heart'];

// Pool pre-allocated at High mode cap so switching modes never reallocates arrays
const POOL_CAPACITY_PARTICLES = 150;
const POOL_CAPACITY_ROCKETS = 10;
const POOL_CAPACITY_SMOKE = 18;
const POOL_CAPACITY_FLASHES = 6;
const PARTICLE_TRAIL_CAPACITY = 5;
const ROCKET_TRAIL_CAPACITY = 11;

const KIND_SPARK = 0;
const KIND_GLITTER = 1;
const KIND_CONFETTI = 2;

const TWO_PI = Math.PI * 2;

function createGlowSprite(color, size = 28, innerStop = 0.28) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (!gctx) return c;
  const half = size * 0.5;
  const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(innerStop, color);
  grad.addColorStop(0.62, color + '55');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

function createFlashSprite(color, size = 96) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (!gctx) return c;
  const half = size * 0.5;
  const grad = gctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, color);
  grad.addColorStop(0.45, color + '66');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

function createSmokeSprite(size = 48) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (!gctx) return c;
  const half = size * 0.5;
  const grad = gctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, 'rgba(218, 212, 232, 0.72)');
  grad.addColorStop(0.55, 'rgba(182, 178, 206, 0.25)');
  grad.addColorStop(1, 'rgba(182, 178, 206, 0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

function createStarSprite(size = 16) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (!gctx) return c;
  const half = size * 0.5;
  const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 246, 214, 1)');
  grad.addColorStop(0.38, 'rgba(255, 230, 168, 0.65)');
  grad.addColorStop(1, 'rgba(255, 224, 150, 0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

/**
 * Single Unified Pooled Canvas Engine (Android-safe)
 * - No `desynchronized: true` (avoids Android Chrome/WebView tearing & ghost frames)
 * - CSS owns layout size (`inset: 0; width: 100%; height: 100%`); backing store
 *   matches `canvas.getBoundingClientRect()` exactly via ResizeObserver + orientationchange
 * - True adaptive resolution scale & particle limits:
 *     Low:      0.5x internal scale, max 38 particles, idle rAF pauses completely
 *     Balanced: 0.75x internal scale, max 80 particles (default)
 *     High:     up to 1.5x internal scale, max 150 particles
 * - Single requestAnimationFrame loop, paused when tab hidden or reduced-motion enabled
 */
const FireworksCanvas = memo(
  forwardRef(function FireworksCanvas(
    { palette, showHorizon = true, ambientEnabled = true, quality = DEFAULT_QUALITY },
    ref
  ) {
    const canvasRef = useRef(null);
    const engineRef = useRef(null);
    const paletteRef = useRef(palette?.length ? palette : DEFAULT_PALETTE);
    const horizonRef = useRef(showHorizon);
    const ambientRef = useRef(ambientEnabled);
    const qualityRef = useRef(quality);

    useEffect(() => {
      paletteRef.current = palette?.length ? palette : DEFAULT_PALETTE;
    }, [palette]);

    useEffect(() => {
      horizonRef.current = showHorizon;
    }, [showHorizon]);

    useEffect(() => {
      ambientRef.current = ambientEnabled;
      if (ambientEnabled) {
        engineRef.current?.wake();
      }
    }, [ambientEnabled]);

    useEffect(() => {
      qualityRef.current = quality;
      engineRef.current?.applyQuality(quality);
    }, [quality]);

    useImperativeHandle(
      ref,
      () => ({
        launchSignatureRocket({ startX, startY, onApex, onReveal, onComplete } = {}) {
          if (!engineRef.current) {
            onApex?.();
            onReveal?.();
            onComplete?.();
            return;
          }
          engineRef.current.runSignatureSequence({
            startX,
            startY,
            onApex,
            onReveal,
            onComplete,
          });
        },
        launchAt(clientX, clientY, customPalette) {
          engineRef.current?.launchAtClientPoint(clientX, clientY, customPalette);
        },
        burstConfetti(originX, originY, count, customPalette) {
          engineRef.current?.spawnConfetti(originX, originY, count, customPalette);
        },
        launchVolley(count = 4, customPalette) {
          engineRef.current?.launchVolley(count, customPalette);
        },
        launchGrandFinale(customPalette) {
          engineRef.current?.launchGrandFinale(customPalette);
        },
      }),
      []
    );

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      // Avoid `desynchronized: true` — causes tearing & flicker on Android Chrome/WebView
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;

      let disposed = false;

      const reduceQuery =
        typeof window.matchMedia === 'function'
          ? window.matchMedia('(prefers-reduced-motion: reduce)')
          : null;
      let prefersReduced = Boolean(reduceQuery?.matches);

      let preset = getPreset(qualityRef.current);
      let width = window.innerWidth || 360;
      let height = window.innerHeight || 640;
      let isMobile = width < 640;

      const computeScale = () => {
        if (preset.fixedScale !== null) return preset.fixedScale;
        return Math.min(window.devicePixelRatio || 1, preset.maxScale);
      };

      let scale = computeScale();
      let maxParticles = preset.maxParticles;

      // Lazy sprite caches (never allocates radial gradients in Low mode!)
      const glowCache = new Map();
      const flashCache = new Map();
      let smokeSprite = null;
      let starSprite = null;
      let heroHaloSprite = null;

      const ensureGlowSprite = (color) => {
        let s = glowCache.get(color);
        if (!s) {
          s = createGlowSprite(color, 28, 0.28);
          glowCache.set(color, s);
        }
        return s;
      };

      const ensureFlashSprite = (color) => {
        let s = flashCache.get(color);
        if (!s) {
          s = createFlashSprite(color, 96);
          flashCache.set(color, s);
        }
        return s;
      };

      const ensureSharedSprites = () => {
        if (!starSprite) starSprite = createStarSprite(16);
        if (!smokeSprite) smokeSprite = createSmokeSprite(48);
        if (!heroHaloSprite) heroHaloSprite = createFlashSprite('#ff9e34', 64);
      };

      const warmupSpritesForMode = () => {
        if (preset.simpleDraw) return;
        ensureSharedSprites();
        for (let i = 0; i < DEFAULT_PALETTE.length; i++) {
          ensureGlowSprite(DEFAULT_PALETTE[i]);
          ensureFlashSprite(DEFAULT_PALETTE[i]);
        }
        ensureFlashSprite('#fff1c2');
        ensureGlowSprite('#fff6d6');
      };

      // Pre-allocated object pools
      const particlePool = Array.from({ length: POOL_CAPACITY_PARTICLES }, () => ({
        active: false,
        kind: KIND_SPARK,
        priority: 1,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        alpha: 0,
        decay: 0.01,
        gravity: 0.04,
        drag: 0.976,
        color: '#ffd86b',
        sprite: null,
        flicker: false,
        w: 6,
        h: 4,
        shape: 0,
        rotation: 0,
        rotSpeed: 0,
        wobble: 0,
        wobbleSpeed: 0,
        trailX: new Float32Array(PARTICLE_TRAIL_CAPACITY),
        trailY: new Float32Array(PARTICLE_TRAIL_CAPACITY),
        trailHead: 0,
        trailCount: 0,
        trailMax: PARTICLE_TRAIL_CAPACITY,
      }));

      const rocketPool = Array.from({ length: POOL_CAPACITY_ROCKETS }, () => ({
        active: false,
        x: 0,
        y: 0,
        startX: 0,
        startY: 0,
        targetX: 0,
        targetY: 0,
        elapsed: 0,
        duration: 40,
        curveOffset: 0,
        color: '#ffd86b',
        customPalette: null,
        pattern: null,
        loud: false,
        isHero: false,
        onExplode: null,
        smokeAccum: 0,
        sparkAccum: 0,
        angle: -Math.PI / 2,
        trailX: new Float32Array(ROCKET_TRAIL_CAPACITY),
        trailY: new Float32Array(ROCKET_TRAIL_CAPACITY),
        trailHead: 0,
        trailCount: 0,
      }));

      const smokePool = Array.from({ length: POOL_CAPACITY_SMOKE }, () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        r: 8,
        maxR: 26,
        alpha: 0,
        decay: 0.01,
      }));

      const flashPool = Array.from({ length: POOL_CAPACITY_FLASHES }, () => ({
        active: false,
        x: 0,
        y: 0,
        r: 120,
        alpha: 0,
        sprite: null,
      }));

      let activeParticles = 0;
      let activeRockets = 0;
      let activeSmoke = 0;
      let activeFlashes = 0;
      let particleCursor = 0;

      // Normalized star coords keep stars steady across resizes & orientation changes
      let stars = [];
      const initStars = () => {
        const baseCount = Math.min(isMobile ? 40 : 66, Math.max(24, Math.floor(width / 22)));
        const count = Math.max(14, Math.round(baseCount * preset.starScale));
        stars = Array.from({ length: count }, () => ({
          nx: Math.random(),
          ny: Math.random() * 0.78,
          size: 4 + Math.random() * 8,
          alpha: 0.3 + Math.random() * 0.55,
          speed: 0.012 + Math.random() * 0.018,
          phase: Math.random() * TWO_PI,
        }));
      };

      const drawStaticFrame = () => {
        if (disposed) return;
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, width, height);
        if (preset.simpleDraw) {
          ctx.fillStyle = '#fff3cf';
          for (let i = 0; i < stars.length; i++) {
            const s = stars[i];
            const dot = Math.max(1.5, s.size * 0.28);
            ctx.globalAlpha = s.alpha * 0.85;
            ctx.fillRect(s.nx * width, s.ny * height, dot, dot);
          }
        } else {
          ensureSharedSprites();
          for (let i = 0; i < stars.length; i++) {
            const s = stars[i];
            const half = s.size * 0.5;
            ctx.globalAlpha = s.alpha * 0.85;
            ctx.drawImage(starSprite, s.nx * width - half, s.ny * height - half, s.size, s.size);
          }
        }
        ctx.globalAlpha = 1;
      };

      const trimPoolsToPreset = () => {
        maxParticles = preset.maxParticles;
        if (activeParticles > maxParticles) {
          let toDeactivate = activeParticles - maxParticles;
          for (let i = 0; i < particlePool.length && toDeactivate > 0; i++) {
            const p = particlePool[i];
            if (p.active) {
              p.active = false;
              activeParticles -= 1;
              toDeactivate -= 1;
            }
          }
        }
        if (!preset.useSmoke && activeSmoke > 0) {
          for (let i = 0; i < smokePool.length; i++) smokePool[i].active = false;
          activeSmoke = 0;
        }
        if (!preset.useFlashes && activeFlashes > 0) {
          for (let i = 0; i < flashPool.length; i++) flashPool[i].active = false;
          activeFlashes = 0;
        }
        const trailCap = preset.particleTrailLen;
        for (let i = 0; i < particlePool.length; i++) {
          const p = particlePool[i];
          if (p.active && p.kind === KIND_SPARK && p.trailMax > trailCap) {
            p.trailMax = trailCap;
            if (trailCap === 0) p.trailCount = 0;
          }
        }
      };

      // Sync backing store directly to CSS layout box (zero distortion, zero bottom gap)
      const syncCanvasSize = (force = false) => {
        if (disposed) return;
        const rect = canvas.getBoundingClientRect();
        const nextW = Math.max(1, Math.round(rect.width || window.innerWidth));
        const nextH = Math.max(1, Math.round(rect.height || window.innerHeight));
        const nextScale = computeScale();
        const nextBackingW = Math.max(1, Math.round(nextW * nextScale));
        const nextBackingH = Math.max(1, Math.round(nextH * nextScale));

        if (
          !force &&
          canvas.width === nextBackingW &&
          canvas.height === nextBackingH &&
          scale === nextScale
        ) {
          return;
        }

        const prevW = width;
        const prevH = height;
        width = nextW;
        height = nextH;
        isMobile = width < 640;
        scale = nextScale;

        canvas.width = nextBackingW;
        canvas.height = nextBackingH;
        ctx.setTransform(scale, 0, 0, scale, 0, 0);

        trimPoolsToPreset();

        if (
          force ||
          stars.length === 0 ||
          Math.abs(nextW - prevW) > 120 ||
          Math.abs(nextH - prevH) > 180
        ) {
          initStars();
        }

        if (prefersReduced || (!running && !hasDynamicWork())) {
          drawStaticFrame();
        }
      };

      const hasDynamicWork = () =>
        activeRockets > 0 || activeParticles > 0 || activeSmoke > 0 || activeFlashes > 0;

      let frameId = null;
      let running = false;
      let lastTime = performance.now();
      let lastAmbient = lastTime;

      const startLoop = () => {
        if (disposed || running || prefersReduced || document.hidden) return;
        // In Low mode, only run rAF when there is actual dynamic work to animate
        if (preset.ambientInterval === 0 && !preset.starTwinkle && !hasDynamicWork()) {
          drawStaticFrame();
          return;
        }
        running = true;
        lastTime = performance.now();
        frameId = window.requestAnimationFrame(render);
      };

      const stopLoop = () => {
        running = false;
        if (frameId !== null) {
          window.cancelAnimationFrame(frameId);
          frameId = null;
        }
      };

      const wake = () => {
        if (disposed || prefersReduced || document.hidden) return;
        if (!running) {
          lastAmbient = performance.now();
          startLoop();
        }
      };

      const applyQuality = (mode) => {
        if (disposed) return;
        const nextPreset = getPreset(mode);
        if (nextPreset.id === preset.id && canvas.width > 0) return;
        preset = nextPreset;
        warmupSpritesForMode();
        syncCanvasSize(true);
        if (prefersReduced || (!hasDynamicWork() && preset.ambientInterval === 0 && !preset.starTwinkle)) {
          stopLoop();
          drawStaticFrame();
        } else {
          wake();
        }
      };

      const acquireParticle = (priority = 1) => {
        const poolLen = particlePool.length;
        if (activeParticles < maxParticles) {
          for (let i = 0; i < poolLen; i++) {
            const idx = (particleCursor + i) % poolLen;
            const slot = particlePool[idx];
            if (!slot.active) {
              particleCursor = (idx + 1) % poolLen;
              slot.active = true;
              slot.priority = priority;
              slot.trailHead = 0;
              slot.trailCount = 0;
              activeParticles += 1;
              return slot;
            }
          }
        }
        let victim = null;
        let lowestScore = Infinity;
        for (let i = 0; i < poolLen; i++) {
          const slot = particlePool[i];
          if (!slot.active || slot.priority > priority) continue;
          const score = slot.priority * 10 + slot.alpha;
          if (score < lowestScore) {
            lowestScore = score;
            victim = slot;
          }
        }
        if (victim) {
          victim.priority = priority;
          victim.trailHead = 0;
          victim.trailCount = 0;
          return victim;
        }
        return null;
      };

      const acquireSmoke = () => {
        if (!preset.useSmoke || preset.maxSmoke <= 0) return null;
        let oldest = null;
        let lowestAlpha = Infinity;
        for (let i = 0; i < preset.maxSmoke; i++) {
          const s = smokePool[i];
          if (!s.active) {
            s.active = true;
            activeSmoke += 1;
            return s;
          }
          if (s.alpha < lowestAlpha) {
            lowestAlpha = s.alpha;
            oldest = s;
          }
        }
        return oldest;
      };

      const acquireFlash = () => {
        if (!preset.useFlashes || preset.maxFlashes <= 0) return null;
        let oldest = null;
        let lowestAlpha = Infinity;
        for (let i = 0; i < preset.maxFlashes; i++) {
          const f = flashPool[i];
          if (!f.active) {
            f.active = true;
            activeFlashes += 1;
            return f;
          }
          if (f.alpha < lowestAlpha) {
            lowestAlpha = f.alpha;
            oldest = f;
          }
        }
        return oldest;
      };

      const acquireRocket = () => {
        for (let i = 0; i < rocketPool.length; i++) {
          const r = rocketPool[i];
          if (!r.active) {
            r.active = true;
            r.trailHead = 0;
            r.trailCount = 0;
            r.smokeAccum = 0;
            r.sparkAccum = 0;
            activeRockets += 1;
            return r;
          }
        }
        return null;
      };

      const timers = new Set();
      let sequenceTimers = [];

      const schedule = (fn, ms, isSequence = false) => {
        if (disposed) return null;
        const id = window.setTimeout(() => {
          timers.delete(id);
          if (isSequence) {
            const idx = sequenceTimers.indexOf(id);
            if (idx !== -1) sequenceTimers.splice(idx, 1);
          }
          if (!disposed) fn();
        }, ms);
        timers.add(id);
        if (isSequence) sequenceTimers.push(id);
        return id;
      };

      const clearSequenceTimers = () => {
        for (let i = 0; i < sequenceTimers.length; i++) {
          const id = sequenceTimers[i];
          window.clearTimeout(id);
          timers.delete(id);
        }
        sequenceTimers = [];
      };

      const clearAllTimers = () => {
        timers.forEach((id) => window.clearTimeout(id));
        timers.clear();
        sequenceTimers = [];
      };

      const spawnSmoke = (x, y, size = 8) => {
        const sm = acquireSmoke();
        if (!sm) return;
        sm.x = x + (Math.random() - 0.5) * 6;
        sm.y = y + (Math.random() - 0.5) * 4;
        sm.vx = (Math.random() - 0.5) * 0.35;
        sm.vy = 0.22 + Math.random() * 0.38;
        sm.r = size;
        sm.maxR = size * 2.8;
        sm.alpha = 0.32;
        sm.decay = 0.012 + Math.random() * 0.005;
      };

      const spawnGlitter = (x, y, count) => {
        if (count <= 0 || preset.simpleDraw) return;
        for (let i = 0; i < count; i++) {
          const p = acquireParticle(2);
          if (!p) return;
          const color = i % 3 === 0 ? '#ffffff' : '#ffe79c';
          p.kind = KIND_GLITTER;
          p.x = Math.max(12, Math.min(width - 12, x + (Math.random() - 0.5) * (isMobile ? 140 : 240)));
          p.y = y + (Math.random() - 0.5) * 70;
          p.vx = (Math.random() - 0.5) * 1.0;
          p.vy = 0.55 + Math.random() * 1.1;
          p.size = 2.0 + Math.random() * 1.6;
          p.alpha = 0.96;
          p.decay = 0.008 + Math.random() * 0.005;
          p.gravity = 0.01;
          p.drag = 0.992;
          p.color = color;
          p.sprite = ensureGlowSprite(color);
          p.wobble = Math.random() * TWO_PI;
          p.wobbleSpeed = 0.14 + Math.random() * 0.06;
          p.flicker = true;
          p.trailMax = 0;
        }
        wake();
      };

      const spawnConfetti = (originX, originY, requestedCount, customPalette) => {
        if (disposed || prefersReduced) return;
        const colors = customPalette?.length ? customPalette : DEFAULT_PALETTE;
        const rawX = originX ?? width * 0.5;
        const x = Math.max(24, Math.min(width - 24, rawX));
        const y = Math.max(36, Math.min(height * 0.65, originY ?? height * 0.32));
        const count = requestedCount ?? preset.confettiApex;
        if (count <= 0) return;
        const speedScale = isMobile ? Math.max(0.65, Math.min(0.95, width / 420)) : 1;

        for (let i = 0; i < count; i++) {
          const p = acquireParticle(2);
          if (!p) return;
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2;
          const speed = ((isMobile ? 2.8 : 4.0) + Math.random() * (isMobile ? 5.0 : 7.2)) * speedScale;
          p.kind = KIND_CONFETTI;
          p.x = Math.max(12, Math.min(width - 12, x + (Math.random() - 0.5) * (isMobile ? 42 : 70)));
          p.y = y + (Math.random() - 0.5) * 24;
          p.vx = Math.cos(angle) * speed;
          p.vy = Math.sin(angle) * speed - 1.4;
          p.gravity = 0.16 + Math.random() * 0.1;
          p.drag = 0.985;
          p.w = 6 + Math.random() * 5;
          p.h = 3.5 + Math.random() * 3.5;
          p.shape = i % 4 === 0 ? 1 : 0;
          p.color = colors[i % colors.length];
          p.sprite = null;
          p.rotation = Math.random() * TWO_PI;
          p.rotSpeed = (Math.random() - 0.5) * 0.2;
          p.wobble = Math.random() * TWO_PI;
          p.wobbleSpeed = 0.08 + Math.random() * 0.1;
          p.alpha = 1;
          p.decay = 0.006 + Math.random() * 0.004;
          p.trailMax = 0;
        }
        wake();
      };

      const addSpark = (x, y, angle, speed, size, decay, gravity, color, trailMax, priority) => {
        const p = acquireParticle(priority);
        if (!p) return;
        p.kind = KIND_SPARK;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.size = size;
        p.alpha = 1;
        p.decay = decay;
        p.gravity = gravity;
        p.drag = 0.974;
        p.color = color;
        p.sprite = preset.simpleDraw ? null : ensureGlowSprite(color);
        p.flicker = !preset.simpleDraw && Math.random() > 0.48;
        p.trailMax = Math.min(preset.particleTrailLen, trailMax);
      };

      const explode = (x, y, forcedPattern, loud = false, customPalette, isMega = false) => {
        const colors = customPalette?.length ? customPalette : paletteRef.current;
        const pattern =
          forcedPattern || PATTERNS[Math.floor(Math.random() * (PATTERNS.length - 1))];
        const spreadScale = isMobile ? Math.max(0.62, Math.min(0.92, width / 440)) : 1;

        celebrationAudio.playPop(isMega ? 1.0 : loud ? 0.85 : 0.45);

        const fl = acquireFlash();
        if (fl) {
          fl.x = x;
          fl.y = y;
          fl.r = isMega
            ? isMobile
              ? Math.min(160, width * 0.36)
              : 255
            : isMobile
              ? Math.min(92, width * 0.24)
              : 145;
          fl.alpha = isMega ? 0.6 : 0.42;
          fl.sprite = ensureFlashSprite(isMega ? '#fff1c2' : colors[0]);
        }

        if (isMega) {
          for (let i = 0; i < preset.megaOuter; i++) {
            const angle = Math.random() * TWO_PI;
            const speed = (1.9 + Math.pow(Math.random(), 0.62) * (isMobile ? 4.4 : 5.8)) * spreadScale;
            addSpark(
              x,
              y,
              angle,
              speed,
              2.6 + Math.random() * 1.4,
              preset.simpleDraw ? 0.015 : 0.009 + Math.random() * 0.005,
              0.036,
              DEFAULT_PALETTE[i % DEFAULT_PALETTE.length],
              5,
              2
            );
          }
          for (let i = 0; i < preset.megaInner; i++) {
            const angle = (TWO_PI * i) / preset.megaInner;
            addSpark(
              x,
              y,
              angle,
              (2.7 + Math.random() * 0.35) * spreadScale,
              3.0,
              preset.simpleDraw ? 0.017 : 0.0115,
              0.026,
              '#fff6d6',
              4,
              2
            );
          }
          spawnGlitter(x, y, preset.glitter);
          wake();
          return;
        }

        const baseCount = preset.burstBase;
        const prio = loud ? 1 : 0;

        if (pattern === 'heart') {
          for (let i = 0; i < preset.heartCount; i++) {
            const t = (TWO_PI * i) / preset.heartCount;
            const hx = 16 * Math.pow(Math.sin(t), 3);
            const hy = -(
              13 * Math.cos(t) -
              5 * Math.cos(2 * t) -
              2 * Math.cos(3 * t) -
              Math.cos(4 * t)
            );
            addSpark(
              x,
              y,
              Math.atan2(hy, hx),
              Math.hypot(hx, hy) * (isMobile ? 0.17 : 0.21) * spreadScale,
              2.6,
              preset.simpleDraw ? 0.016 : 0.012,
              0.018,
              colors[i % colors.length],
              4,
              prio
            );
          }
        } else if (pattern === 'ring') {
          for (let i = 0; i < baseCount; i++) {
            const angle = (TWO_PI * i) / baseCount;
            addSpark(
              x,
              y,
              angle,
              (2.9 + Math.random() * 0.35) * spreadScale,
              2.5,
              preset.simpleDraw ? 0.016 : 0.012,
              0.028,
              colors[i % colors.length],
              4,
              prio
            );
          }
        } else if (pattern === 'willow') {
          for (let i = 0; i < baseCount; i++) {
            const angle = Math.random() * TWO_PI;
            addSpark(
              x,
              y,
              angle,
              (1.4 + Math.random() * 3.2) * spreadScale,
              2.3,
              preset.simpleDraw ? 0.014 : 0.009,
              0.052,
              colors[i % colors.length],
              5,
              prio
            );
          }
        } else if (pattern === 'double') {
          const outer = Math.floor(baseCount * 0.65);
          const inner = baseCount - outer;
          for (let i = 0; i < outer; i++) {
            const angle = (TWO_PI * i) / outer;
            addSpark(
              x,
              y,
              angle,
              (3.2 + Math.random() * 1.1) * spreadScale,
              2.6,
              preset.simpleDraw ? 0.015 : 0.011,
              0.036,
              colors[i % colors.length],
              4,
              prio
            );
          }
          for (let i = 0; i < inner; i++) {
            const angle = (TWO_PI * i) / inner;
            addSpark(
              x,
              y,
              angle,
              (1.4 + Math.random() * 0.5) * spreadScale,
              2.2,
              0.015,
              0.028,
              colors[0],
              3,
              prio
            );
          }
        } else {
          for (let i = 0; i < baseCount; i++) {
            const angle = Math.random() * TWO_PI;
            const speed = (1.5 + Math.pow(Math.random(), 0.66) * 4.0) * spreadScale;
            addSpark(
              x,
              y,
              angle,
              speed,
              2.3 + Math.random() * 1.1,
              preset.simpleDraw ? 0.015 : 0.011 + Math.random() * 0.005,
              0.038,
              colors[i % colors.length],
              5,
              prio
            );
          }
        }
        wake();
      };

      const spawnRocketTo = (targetX, targetY, customPalette, loud = false, opts = {}) => {
        if (disposed || prefersReduced || (document.hidden && !opts.onExplode)) {
          if (!disposed) opts.onExplode?.();
          return;
        }
        const edgePadX = isMobile ? Math.max(28, width * 0.14) : 56;
        const clampedX = Math.max(edgePadX, Math.min(width - edgePadX, targetX));
        const clampedY = Math.max(
          Math.max(48, height * 0.14),
          Math.min(height * (height < 520 ? 0.52 : 0.58), targetY)
        );
        const r = acquireRocket();
        if (!r) {
          if (opts.onExplode) opts.onExplode();
          else explode(clampedX, clampedY, opts.pattern, loud, customPalette, false);
          return;
        }
        const rawStartX = opts.startX ?? clampedX + (Math.random() - 0.5) * (isMobile ? 48 : 90);
        const startX = Math.max(20, Math.min(width - 20, rawStartX));
        const startY = opts.startY ?? height + 10;
        const dist = Math.max(120, Math.abs(startY - clampedY));
        const colors = customPalette?.length ? customPalette : paletteRef.current;

        celebrationAudio.playLaunch();

        r.x = startX;
        r.y = startY;
        r.startX = startX;
        r.startY = startY;
        r.targetX = clampedX;
        r.targetY = clampedY;
        r.elapsed = 0;
        r.duration = opts.isHero
          ? Math.max(38, Math.min(54, dist / 9.5))
          : Math.max(22, Math.min(40, dist / 14));
        r.curveOffset = opts.isHero
          ? (Math.random() > 0.5 ? 1 : -1) * (isMobile ? 14 : 24)
          : (Math.random() - 0.5) * (isMobile ? 16 : 24);
        r.color = opts.isHero ? '#ffcb57' : colors[0];
        r.customPalette = customPalette || null;
        r.pattern = opts.pattern || null;
        r.loud = loud;
        r.isHero = Boolean(opts.isHero);
        r.onExplode = opts.onExplode || null;
        r.angle = -Math.PI / 2;

        wake();
      };

      const launchAtClientPoint = (clientX, clientY, customPalette) => {
        const rect = canvas.getBoundingClientRect();
        spawnRocketTo(clientX - rect.left, clientY - rect.top, customPalette, true);
      };

      const runSignatureSequence = ({ startX, startY, onApex, onReveal, onComplete }) => {
        if (disposed) return;
        if (prefersReduced) {
          onApex?.();
          onReveal?.();
          onComplete?.();
          return;
        }

        clearSequenceTimers();

        const rect = canvas.getBoundingClientRect();
        const sx = (startX ?? rect.left + width * 0.5) - rect.left;
        const sy = (startY ?? rect.top + height * 0.78) - rect.top;
        const apexX = width * 0.5;
        const apexY = height * 0.24;

        spawnRocketTo(apexX, apexY, DEFAULT_PALETTE, true, {
          startX: sx,
          startY: sy,
          isHero: true,
          onExplode: () => {
            onApex?.();
            explode(apexX, apexY, 'chrysanthemum', true, DEFAULT_PALETTE, true);

            const allSecondary = [
              [0.2, 0.29, 'double', ['#ffd86b', '#ff5ea8', '#fff4d4'], 300],
              [0.8, 0.27, 'willow', ['#38d6ff', '#9c7dff', '#ffffff'], 620],
              [0.33, 0.19, 'ring', ['#ff9b54', '#ffd86b', '#ff5ea8'], 960],
              [0.67, 0.21, 'heart', ['#ff5ea8', '#ffd1e1', '#fff2f6'], 1320],
              [0.18, 0.39, 'chrysanthemum', ['#58f3c6', '#38d6ff', '#fff4c9'], 1700],
              [0.82, 0.37, 'double', ['#ffd86b', '#ff7722', '#fff6dc'], 2060],
            ];
            const limit = Math.min(allSecondary.length, preset.secondaryBurstCount);

            for (let i = 0; i < limit; i++) {
              const [fx, fy, pat, pal, delay] = allSecondary[i];
              schedule(
                () => {
                  spawnRocketTo(width * fx, height * fy, pal, true, { pattern: pat });
                },
                delay,
                true
              );
            }

            schedule(
              () => {
                onReveal?.();
                if (preset.revealGlitter > 0) {
                  spawnGlitter(width * 0.5, height * 0.34, preset.revealGlitter);
                }
              },
              preset.id === 'low' ? 520 : 680,
              true
            );

            schedule(
              () => {
                onComplete?.();
              },
              preset.id === 'low' ? 1600 : 2500,
              true
            );
          },
        });
      };

      const launchVolley = (count = 4, customPalette) => {
        if (disposed || prefersReduced) return;
        const maxCount = preset.id === 'low' ? Math.min(2, count) : count;
        for (let i = 0; i < maxCount; i++) {
          schedule(() => {
            spawnRocketTo(
              width * (0.16 + Math.random() * 0.68),
              height * (0.16 + Math.random() * 0.34),
              customPalette,
              true
            );
          }, i * 260);
        }
      };

      const launchGrandFinale = (customPalette) => {
        if (disposed || prefersReduced) return;
        const spots = [
          [0.18, 0.28],
          [0.82, 0.26],
          [0.5, 0.16],
          [0.3, 0.33],
          [0.7, 0.31],
          [0.24, 0.2],
          [0.76, 0.19],
        ];
        const limit = preset.id === 'low' ? 2 : spots.length;
        for (let i = 0; i < limit; i++) {
          const [fx, fy] = spots[i];
          schedule(() => {
            spawnRocketTo(width * fx, height * fy, customPalette, true);
          }, i * 280);
        }
      };

      engineRef.current = {
        spawnRocketTo,
        launchAtClientPoint,
        runSignatureSequence,
        spawnConfetti,
        launchVolley,
        launchGrandFinale,
        applyQuality,
        wake,
      };

      const render = (now) => {
        if (!running || disposed) return;
        const dt = Math.min(2.5, Math.max(0.25, (now - lastTime) / 16.667));
        lastTime = now;

        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, width, height);

        // 1. Stars
        if (preset.simpleDraw) {
          ctx.fillStyle = '#fff3cf';
          for (let i = 0; i < stars.length; i++) {
            const s = stars[i];
            const dot = Math.max(1.5, s.size * 0.28);
            ctx.globalAlpha = s.alpha * 0.85;
            ctx.fillRect(s.nx * width, s.ny * height, dot, dot);
          }
        } else {
          ensureSharedSprites();
          for (let i = 0; i < stars.length; i++) {
            const s = stars[i];
            if (preset.starTwinkle) s.phase += s.speed * dt;
            const a = s.alpha * (0.55 + Math.sin(s.phase) * 0.45);
            const half = s.size * 0.5;
            ctx.globalAlpha = a;
            ctx.drawImage(starSprite, s.nx * width - half, s.ny * height - half, s.size, s.size);
          }
        }
        ctx.globalAlpha = 1;

        // 2. Ambient background firework (disabled completely in Low mode)
        if (
          preset.ambientInterval > 0 &&
          ambientRef.current &&
          now - lastAmbient > preset.ambientInterval &&
          activeRockets === 0 &&
          activeParticles < Math.floor(maxParticles * 0.25)
        ) {
          lastAmbient = now;
          spawnRocketTo(
            width * (0.18 + Math.random() * 0.64),
            height * (0.16 + Math.random() * 0.28),
            undefined,
            false
          );
        }

        // 3. Smoke puffs
        if (preset.useSmoke && activeSmoke > 0) {
          ensureSharedSprites();
          for (let i = 0; i < smokePool.length; i++) {
            const sm = smokePool[i];
            if (!sm.active) continue;
            sm.x += sm.vx * dt;
            sm.y += sm.vy * dt;
            sm.r = Math.min(sm.maxR, sm.r + 0.3 * dt);
            sm.alpha -= sm.decay * dt;
            if (sm.alpha <= 0.008) {
              sm.active = false;
              activeSmoke -= 1;
              continue;
            }
            const d = sm.r * 2;
            ctx.globalAlpha = sm.alpha;
            ctx.drawImage(smokeSprite, sm.x - sm.r, sm.y - sm.r, d, d);
          }
        }

        // 4. Glow layer (normal source-over in Low mode)
        ctx.globalCompositeOperation = preset.useAdditive ? 'lighter' : 'source-over';

        if (preset.useFlashes && activeFlashes > 0) {
          const wy = height * 0.9;
          for (let i = 0; i < flashPool.length; i++) {
            const f = flashPool[i];
            if (!f.active) continue;
            const d = f.r * 2;
            ctx.globalAlpha = f.alpha;
            ctx.drawImage(f.sprite, f.x - f.r, f.y - f.r, d, d);

            if (preset.useHorizonReflection && horizonRef.current) {
              const rw = f.r * 1.1;
              const rh = 32;
              ctx.globalAlpha = f.alpha * 0.4;
              ctx.drawImage(f.sprite, f.x - rw * 0.5, wy - rh * 0.2, rw, rh);
            }

            f.alpha -= 0.016 * dt;
            f.r *= 1 + 0.01 * dt;
            if (f.alpha <= 0.012) {
              f.active = false;
              activeFlashes -= 1;
            }
          }
        }

        // Rising rockets
        if (activeRockets > 0) {
          ctx.lineCap = 'round';
          for (let i = 0; i < rocketPool.length; i++) {
            const r = rocketPool[i];
            if (!r.active) continue;
            r.elapsed += dt;
            const progress = Math.min(1, r.elapsed / r.duration);
            const eased = 1 - Math.pow(1 - progress, 1.55);
            const curve = Math.sin(progress * Math.PI) * r.curveOffset;
            const nextX = r.startX + (r.targetX - r.startX) * eased + curve;
            const nextY = r.startY + (r.targetY - r.startY) * eased;
            r.angle = Math.atan2(nextY - r.y, nextX - r.x);
            r.x = nextX;
            r.y = nextY;

            r.trailX[r.trailHead] = r.x;
            r.trailY[r.trailHead] = r.y;
            r.trailHead = (r.trailHead + 1) % ROCKET_TRAIL_CAPACITY;
            if (r.trailCount < ROCKET_TRAIL_CAPACITY) r.trailCount += 1;

            const trailLimit = r.isHero ? preset.rocketTrailLen : Math.min(6, preset.rocketTrailLen);
            const count = Math.min(r.trailCount, trailLimit);
            if (count > 1) {
              ctx.beginPath();
              for (let t = 0; t < count; t++) {
                const idx = (r.trailHead - count + t + ROCKET_TRAIL_CAPACITY) % ROCKET_TRAIL_CAPACITY;
                if (t === 0) ctx.moveTo(r.trailX[idx], r.trailY[idx]);
                else ctx.lineTo(r.trailX[idx], r.trailY[idx]);
              }
              ctx.globalAlpha = r.isHero ? 0.9 : 0.65;
              ctx.strokeStyle = r.isHero ? '#ff9b3d' : r.color;
              ctx.lineWidth = r.isHero ? (preset.simpleDraw ? 3.2 : 4.6) : 2.0;
              ctx.stroke();
            }

            if (r.isHero) {
              if (preset.useSmoke) {
                r.smokeAccum += dt;
                if (r.smokeAccum >= 1.6) {
                  r.smokeAccum = 0;
                  spawnSmoke(r.x, r.y + 8, isMobile ? 7 : 9);
                }
              }
              if (preset.useExhaustSparks) {
                r.sparkAccum += dt;
                if (r.sparkAccum >= 0.95) {
                  r.sparkAccum = 0;
                  const spCount = isMobile ? 1 : 2;
                  for (let s = 0; s < spCount; s++) {
                    const col = s === 0 ? '#ffe28a' : '#ff7b29';
                    addSpark(
                      r.x + (Math.random() - 0.5) * 5,
                      r.y + 6,
                      Math.PI / 2 + (Math.random() - 0.5) * 0.9,
                      1.6 + Math.random() * 2.0,
                      2.3,
                      0.05,
                      0.08,
                      col,
                      2,
                      0
                    );
                  }
                }
              }

              if (!preset.simpleDraw) {
                ensureSharedSprites();
                ctx.globalAlpha = 0.9;
                ctx.drawImage(heroHaloSprite, r.x - 24, r.y - 10, 48, 48);
              }

              const rot = r.angle + Math.PI * 0.5;
              const cos = Math.cos(rot) * scale;
              const sin = Math.sin(rot) * scale;
              ctx.setTransform(cos, sin, -sin, cos, r.x * scale, r.y * scale);
              ctx.globalAlpha = 1;
              ctx.fillStyle = '#fdf4df';
              ctx.beginPath();
              ctx.moveTo(0, -18);
              ctx.lineTo(8, 2);
              ctx.lineTo(8, 12);
              ctx.lineTo(-8, 12);
              ctx.lineTo(-8, 2);
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = '#e0425c';
              ctx.beginPath();
              ctx.moveTo(0, -18);
              ctx.lineTo(8, -2);
              ctx.lineTo(-8, -2);
              ctx.closePath();
              ctx.fill();
              ctx.setTransform(scale, 0, 0, scale, 0, 0);
            } else if (preset.simpleDraw) {
              ctx.globalAlpha = 1;
              ctx.fillStyle = '#fff5cf';
              ctx.fillRect(r.x - 2, r.y - 2, 4, 4);
            } else {
              const sprite = ensureGlowSprite(r.color);
              ctx.globalAlpha = 0.95;
              ctx.drawImage(sprite, r.x - 7, r.y - 7, 14, 14);
            }

            if (progress >= 1) {
              const cb = r.onExplode;
              const tx = r.targetX;
              const ty = r.targetY;
              const pat = r.pattern;
              const loud = r.loud;
              const pal = r.customPalette;
              r.active = false;
              r.onExplode = null;
              activeRockets -= 1;
              if (cb) cb();
              else explode(tx, ty, pat, loud, pal, false);
            }
          }
        }

        // Firework sparks & golden glitter
        let hasConfetti = false;
        if (activeParticles > 0) {
          const dragPow = Math.pow(0.974, dt);
          for (let i = 0; i < particlePool.length; i++) {
            const p = particlePool[i];
            if (!p.active) continue;
            if (p.kind === KIND_CONFETTI) {
              hasConfetti = true;
              continue;
            }

            if (p.kind === KIND_SPARK) {
              if (p.trailMax > 0) {
                p.trailX[p.trailHead] = p.x;
                p.trailY[p.trailHead] = p.y;
                p.trailHead = (p.trailHead + 1) % PARTICLE_TRAIL_CAPACITY;
                if (p.trailCount < p.trailMax) p.trailCount += 1;
              }
              p.vx *= dragPow;
              p.vy = p.vy * dragPow + p.gravity * dt;
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              p.alpha -= p.decay * dt;

              if (p.alpha <= 0.015) {
                p.active = false;
                activeParticles -= 1;
                continue;
              }

              const a = p.flicker ? p.alpha * (0.68 + Math.random() * 0.32) : p.alpha;
              if (p.trailMax > 0 && p.trailCount > 1) {
                ctx.beginPath();
                for (let t = 0; t < p.trailCount; t++) {
                  const idx =
                    (p.trailHead - p.trailCount + t + PARTICLE_TRAIL_CAPACITY) %
                    PARTICLE_TRAIL_CAPACITY;
                  if (t === 0) ctx.moveTo(p.trailX[idx], p.trailY[idx]);
                  else ctx.lineTo(p.trailX[idx], p.trailY[idx]);
                }
                ctx.strokeStyle = p.color;
                ctx.globalAlpha = a * 0.42;
                ctx.lineWidth = p.size * 0.72;
                ctx.stroke();
              }

              ctx.globalAlpha = a;
              if (preset.simpleDraw || !p.sprite) {
                const sz = p.size * 1.9;
                const half = sz * 0.5;
                ctx.fillStyle = p.color;
                ctx.fillRect(p.x - half, p.y - half, sz, sz);
              } else {
                const gs = p.size * 5.2;
                const half = gs * 0.5;
                ctx.drawImage(p.sprite, p.x - half, p.y - half, gs, gs);
              }
            } else {
              // KIND_GLITTER
              p.wobble += p.wobbleSpeed * dt;
              p.x += (p.vx + Math.sin(p.wobble) * 0.35) * dt;
              p.y += p.vy * dt;
              p.alpha -= p.decay * dt;
              if (p.alpha <= 0.015 || p.y > height + 12) {
                p.active = false;
                activeParticles -= 1;
                continue;
              }
              const twinkle = 0.45 + Math.sin(p.wobble * 1.4) * 0.55;
              const gs = p.size * 4.4;
              const half = gs * 0.5;
              ctx.globalAlpha = p.alpha * twinkle;
              ctx.drawImage(p.sprite, p.x - half, p.y - half, gs, gs);
            }
          }
        }

        // 5. Confetti layer
        if (hasConfetti) {
          ctx.globalCompositeOperation = 'source-over';
          const cDrag = Math.pow(0.985, dt);
          for (let i = 0; i < particlePool.length; i++) {
            const p = particlePool[i];
            if (!p.active || p.kind !== KIND_CONFETTI) continue;

            p.vx *= cDrag;
            p.vy += p.gravity * dt;
            p.wobble += p.wobbleSpeed * dt;
            p.x += (p.vx + Math.sin(p.wobble) * 0.65) * dt;
            p.y += p.vy * dt;
            p.rotation += p.rotSpeed * dt;
            p.alpha -= p.decay * dt;

            if (p.alpha <= 0.01 || p.y > height + 36) {
              p.active = false;
              activeParticles -= 1;
              continue;
            }

            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = p.color;
            if (preset.simpleDraw) {
              ctx.fillRect(p.x - p.w * 0.5, p.y - p.h * 0.5, p.w, p.h);
            } else {
              const cos = Math.cos(p.rotation);
              const sin = Math.sin(p.rotation);
              const wobbleX = Math.cos(p.wobble);
              ctx.setTransform(
                cos * wobbleX * scale,
                sin * wobbleX * scale,
                -sin * scale,
                cos * scale,
                p.x * scale,
                p.y * scale
              );
              if (p.shape === 1) {
                const rr = p.w * 0.45;
                ctx.fillRect(-rr, -rr, rr * 2, rr * 2);
              } else {
                ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
              }
              ctx.setTransform(scale, 0, 0, scale, 0, 0);
            }
          }
        }

        ctx.globalAlpha = 1;

        // Auto-sleep rAF in Low mode when all bursts have faded out (0% idle CPU/GPU)
        if (preset.ambientInterval === 0 && !preset.starTwinkle && !hasDynamicWork()) {
          stopLoop();
          return;
        }

        frameId = window.requestAnimationFrame(render);
      };

      const onVisibilityChange = () => {
        if (document.hidden) {
          stopLoop();
        } else if (prefersReduced) {
          drawStaticFrame();
        } else {
          lastAmbient = performance.now();
          startLoop();
        }
      };

      let resizeTimer = null;
      const scheduleSync = (force = false, delay = 120) => {
        if (resizeTimer !== null) window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
          resizeTimer = null;
          syncCanvasSize(force);
        }, delay);
      };

      const onResize = () => scheduleSync(false, 100);
      const onOrientationChange = () => scheduleSync(true, 180);

      let resizeObserver = null;
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => scheduleSync(false, 60));
        resizeObserver.observe(canvas);
      }

      const onReduceChange = (e) => {
        prefersReduced = Boolean(e.matches);
        if (prefersReduced) {
          stopLoop();
          clearAllTimers();
          drawStaticFrame();
        } else if (!document.hidden) {
          wake();
        }
      };

      warmupSpritesForMode();
      syncCanvasSize(true);

      window.addEventListener('resize', onResize, { passive: true });
      window.addEventListener('orientationchange', onOrientationChange, { passive: true });
      document.addEventListener('visibilitychange', onVisibilityChange);
      if (reduceQuery?.addEventListener) {
        reduceQuery.addEventListener('change', onReduceChange);
      }

      if (prefersReduced || (preset.ambientInterval === 0 && !preset.starTwinkle)) {
        drawStaticFrame();
      } else {
        startLoop();
      }

      return () => {
        disposed = true;
        stopLoop();
        clearAllTimers();
        if (resizeTimer !== null) window.clearTimeout(resizeTimer);
        resizeObserver?.disconnect();
        window.removeEventListener('resize', onResize);
        window.removeEventListener('orientationchange', onOrientationChange);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        if (reduceQuery?.removeEventListener) {
          reduceQuery.removeEventListener('change', onReduceChange);
        }
        glowCache.clear();
        flashCache.clear();
        smokeSprite = null;
        starSprite = null;
        heroHaloSprite = null;
        engineRef.current = null;
      };
    }, []);

    return <canvas ref={canvasRef} className="fireworks-canvas" aria-hidden="true" />;
  })
);

export default FireworksCanvas;
