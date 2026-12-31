import React, { forwardRef, memo, useEffect, useImperativeHandle, useRef } from 'react';
import { celebrationAudio } from '../utils/audio.js';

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

// Hard active particle budgets across ALL sparks, glitter, and confetti combined
const MAX_PARTICLES_DESKTOP = 150;
const MAX_PARTICLES_MOBILE = 60;
const MAX_ROCKETS = 10;
const MAX_SMOKE = 18;
const MAX_FLASHES = 6;
const PARTICLE_TRAIL_LEN = 5;
const ROCKET_TRAIL_LEN = 11;
const MAX_DPR = 1.5;

const KIND_SPARK = 0;
const KIND_GLITTER = 1;
const KIND_CONFETTI = 2;

const TWO_PI = Math.PI * 2;

function createGlowSprite(color, size = 32, innerStop = 0.25) {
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
 * Single Unified High-Performance Pooled Canvas Engine
 * - Single <canvas> renders stars, rockets, smoke, flashes, water reflections,
 *   firework sparks, golden glitter, AND celebration confetti
 * - Fixed-size object pools with Float32Array ring-buffer trails (zero per-frame GC)
 * - Hard active particle limit: 150 desktop / 60 mobile
 * - DPR capped at 1.5
 * - Pre-rendered radial glow sprites (zero createRadialGradient in the render loop)
 * - Delta-time normalized physics for smooth 30-60 FPS on low/mid-range devices
 * - Pauses rAF completely when tab/page is hidden (`visibilitychange`)
 * - Draws a single static starfield frame when `prefers-reduced-motion` is enabled
 */
const FireworksCanvas = memo(
  forwardRef(function FireworksCanvas(
    { palette, showHorizon = true, ambientEnabled = true },
    ref
  ) {
    const canvasRef = useRef(null);
    const engineRef = useRef(null);
    const paletteRef = useRef(palette?.length ? palette : DEFAULT_PALETTE);
    const horizonRef = useRef(showHorizon);
    const ambientRef = useRef(ambientEnabled);

    useEffect(() => {
      paletteRef.current = palette?.length ? palette : DEFAULT_PALETTE;
    }, [palette]);

    useEffect(() => {
      horizonRef.current = showHorizon;
    }, [showHorizon]);

    useEffect(() => {
      ambientRef.current = ambientEnabled;
    }, [ambientEnabled]);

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
        launchAt(targetX, targetY, customPalette) {
          engineRef.current?.spawnRocketTo(targetX, targetY, customPalette, true);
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
      const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
      if (!ctx) return;

      const reduceQuery =
        typeof window.matchMedia === 'function'
          ? window.matchMedia('(prefers-reduced-motion: reduce)')
          : null;
      let prefersReduced = Boolean(reduceQuery?.matches);

      let width = window.innerWidth;
      let height = window.innerHeight;
      let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      let isMobile = width < 640;
      let maxParticles = isMobile ? MAX_PARTICLES_MOBILE : MAX_PARTICLES_DESKTOP;

      // Sprite caches (created lazily once, reused every frame)
      const glowCache = new Map();
      const flashCache = new Map();
      const smokeSprite = createSmokeSprite(48);
      const starSprite = createStarSprite(16);
      const heroHaloSprite = createFlashSprite('#ff9e34', 64);
      const warmupColors = [...DEFAULT_PALETTE, '#fff6d6', '#ffd1e1', '#fff2f6', '#f5d996', '#d4af37', '#ff7722', '#fff1c2', '#ffe28a', '#ff7b29', '#ffe79c', '#ffffff'];

      const getGlowSprite = (color) => {
        let s = glowCache.get(color);
        if (!s) {
          s = createGlowSprite(color, 28, 0.28);
          glowCache.set(color, s);
        }
        return s;
      };

      const getFlashSprite = (color) => {
        let s = flashCache.get(color);
        if (!s) {
          s = createFlashSprite(color, 96);
          flashCache.set(color, s);
        }
        return s;
      };

      // Pre-warm common palette sprites before first launch so there is zero frame stall on tap
      for (let i = 0; i < warmupColors.length; i++) {
        getGlowSprite(warmupColors[i]);
      }
      getFlashSprite('#fff1c2');
      for (let i = 0; i < DEFAULT_PALETTE.length; i++) {
        getFlashSprite(DEFAULT_PALETTE[i]);
      }

      // Pre-allocated fixed object pools (zero per-frame heap allocation)
      const particlePool = Array.from({ length: MAX_PARTICLES_DESKTOP }, () => ({
        active: false,
        kind: KIND_SPARK, // 0=spark, 1=glitter, 2=confetti
        priority: 1, // 0=exhaust, 1=ambient, 2=hero/confetti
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
        // Confetti / glitter extras
        w: 6,
        h: 4,
        shape: 0, // 0=rect, 1=circle
        rotation: 0,
        rotSpeed: 0,
        wobble: 0,
        wobbleSpeed: 0,
        // Fixed ring-buffer trail (no push/shift allocations)
        trailX: new Float32Array(PARTICLE_TRAIL_LEN),
        trailY: new Float32Array(PARTICLE_TRAIL_LEN),
        trailHead: 0,
        trailCount: 0,
        trailMax: PARTICLE_TRAIL_LEN,
      }));

      const rocketPool = Array.from({ length: MAX_ROCKETS }, () => ({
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
        trailX: new Float32Array(ROCKET_TRAIL_LEN),
        trailY: new Float32Array(ROCKET_TRAIL_LEN),
        trailHead: 0,
        trailCount: 0,
      }));

      const smokePool = Array.from({ length: MAX_SMOKE }, () => ({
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

      const flashPool = Array.from({ length: MAX_FLASHES }, () => ({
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

      // Stars pool (scaled proportionally on resize so stars never jump)
      let stars = [];
      const initStars = () => {
        const count = Math.min(isMobile ? 42 : 68, Math.max(28, Math.floor(width / 22)));
        stars = Array.from({ length: count }, () => ({
          nx: Math.random(),
          ny: Math.random() * 0.78,
          size: 4 + Math.random() * 8.5,
          alpha: 0.24 + Math.random() * 0.56,
          speed: 0.012 + Math.random() * 0.02,
          phase: Math.random() * TWO_PI,
        }));
      };

      const applyCanvasSize = (newWidth, newHeight, forceStars = false) => {
        const prevWidth = width;
        const prevHeight = height;
        width = newWidth;
        height = newHeight;
        dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        isMobile = width < 640;
        maxParticles = isMobile ? MAX_PARTICLES_MOBILE : MAX_PARTICLES_DESKTOP;

        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Enforce strict mobile cap immediately if viewport shrunk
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

        if (
          forceStars ||
          stars.length === 0 ||
          Math.abs(newWidth - prevWidth) > 120 ||
          Math.abs(newHeight - prevHeight) > 180
        ) {
          initStars();
        }
        if (prefersReduced) {
          drawStaticFrame();
        }
      };

      const resize = (forceStars = false) => {
        const newW = document.documentElement.clientWidth || window.innerWidth;
        const newH = window.innerHeight;
        // Ignore minor mobile URL-bar height shifts to prevent canvas clear flicker during scroll
        if (
          !forceStars &&
          canvas.width > 0 &&
          Math.abs(newW - width) < 2 &&
          Math.abs(newH - height) < 120
        ) {
          return;
        }
        applyCanvasSize(newW, newH, forceStars);
      };

      const drawStaticFrame = () => {
        ctx.globalCompositeOperation = 'source-over';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          const sx = s.nx * width;
          const sy = s.ny * height;
          const half = s.size * 0.5;
          ctx.globalAlpha = s.alpha * 0.85;
          ctx.drawImage(starSprite, sx - half, sy - half, s.size, s.size);
        }
        ctx.globalAlpha = 1;
      };

      const acquireParticle = (priority = 1) => {
        const poolLen = particlePool.length;
        // Fast path: find an inactive slot if under the active budget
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

        // Pool at budget: recycle the faintest slot with equal or lower priority
        let victim = null;
        let lowestScore = Infinity;
        for (let i = 0; i < poolLen; i++) {
          const slot = particlePool[i];
          if (!slot.active) continue;
          if (slot.priority > priority) continue;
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
        const smokeCap = isMobile ? 10 : MAX_SMOKE;
        let oldest = null;
        let lowestAlpha = Infinity;
        for (let i = 0; i < smokeCap; i++) {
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
        let oldest = null;
        let lowestAlpha = Infinity;
        for (let i = 0; i < flashPool.length; i++) {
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
        const id = window.setTimeout(() => {
          timers.delete(id);
          if (isSequence) {
            const idx = sequenceTimers.indexOf(id);
            if (idx !== -1) sequenceTimers.splice(idx, 1);
          }
          fn();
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
        sm.maxR = size * 2.9;
        sm.alpha = 0.34;
        sm.decay = 0.011 + Math.random() * 0.005;
      };

      const spawnGlitter = (x, y, count) => {
        for (let i = 0; i < count; i++) {
          const p = acquireParticle(2);
          if (!p) return;
          const color = i % 3 === 0 ? '#ffffff' : '#ffe79c';
          p.kind = KIND_GLITTER;
          p.x = x + (Math.random() - 0.5) * (isMobile ? 140 : 240);
          p.y = y + (Math.random() - 0.5) * 70;
          p.vx = (Math.random() - 0.5) * 1.0;
          p.vy = 0.55 + Math.random() * 1.1;
          p.size = 2.0 + Math.random() * 1.6;
          p.alpha = 0.96;
          p.decay = 0.008 + Math.random() * 0.005;
          p.gravity = 0.01;
          p.drag = 0.992;
          p.color = color;
          p.sprite = getGlowSprite(color);
          p.wobble = Math.random() * TWO_PI;
          p.wobbleSpeed = 0.14 + Math.random() * 0.06;
          p.flicker = true;
          p.trailMax = 0;
        }
      };

      const spawnConfetti = (originX, originY, requestedCount, customPalette) => {
        if (prefersReduced) return;
        const colors = customPalette?.length ? customPalette : DEFAULT_PALETTE;
        const rawX = originX ?? width * 0.5;
        const x = Math.max(24, Math.min(width - 24, rawX));
        const y = Math.max(36, Math.min(height * 0.65, originY ?? height * 0.32));
        const count =
          requestedCount ?? (isMobile ? 14 : 30);
        const speedScale = isMobile ? Math.max(0.65, Math.min(0.95, width / 420)) : 1;

        for (let i = 0; i < count; i++) {
          const p = acquireParticle(2);
          if (!p) return;
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2;
          const speed = ((isMobile ? 3.0 : 4.0) + Math.random() * (isMobile ? 5.2 : 7.8)) * speedScale;
          p.kind = KIND_CONFETTI;
          p.x = Math.max(12, Math.min(width - 12, x + (Math.random() - 0.5) * (isMobile ? 42 : 70)));
          p.y = y + (Math.random() - 0.5) * 24;
          p.vx = Math.cos(angle) * speed;
          p.vy = Math.sin(angle) * speed - 1.6;
          p.gravity = 0.16 + Math.random() * 0.1;
          p.drag = 0.985;
          p.w = 6 + Math.random() * 5.5;
          p.h = 3.5 + Math.random() * 4;
          p.shape = i % 4 === 0 ? 1 : 0;
          p.color = colors[i % colors.length];
          p.sprite = null;
          p.rotation = Math.random() * TWO_PI;
          p.rotSpeed = (Math.random() - 0.5) * 0.2;
          p.wobble = Math.random() * TWO_PI;
          p.wobbleSpeed = 0.08 + Math.random() * 0.1;
          p.alpha = 1;
          p.decay = 0.0055 + Math.random() * 0.004;
          p.trailMax = 0;
        }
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
        p.sprite = getGlowSprite(color);
        p.flicker = Math.random() > 0.48;
        p.trailMax = isMobile ? Math.min(3, trailMax) : Math.min(PARTICLE_TRAIL_LEN, trailMax);
      };

      const explode = (x, y, forcedPattern, loud = false, customPalette, isMega = false) => {
        const colors = customPalette?.length ? customPalette : paletteRef.current;
        const pattern =
          forcedPattern || PATTERNS[Math.floor(Math.random() * (PATTERNS.length - 1))];
        // Scale burst velocity smoothly on narrow mobile screens so explosions stay fully visible
        const spreadScale = isMobile ? Math.max(0.62, Math.min(0.92, width / 440)) : 1;

        celebrationAudio.playPop(isMega ? 1.0 : loud ? 0.85 : 0.45);

        const fl = acquireFlash();
        if (fl) {
          fl.x = x;
          fl.y = y;
          fl.r = isMega
            ? isMobile
              ? Math.min(165, width * 0.38)
              : 270
            : isMobile
              ? Math.min(95, width * 0.24)
              : 150;
          fl.alpha = isMega ? 0.62 : 0.42;
          fl.sprite = getFlashSprite(isMega ? '#fff1c2' : colors[0]);
        }

        if (isMega) {
          const outerCount = isMobile ? 26 : 64;
          for (let i = 0; i < outerCount; i++) {
            const angle = Math.random() * TWO_PI;
            const speed = (1.9 + Math.pow(Math.random(), 0.62) * (isMobile ? 4.4 : 6.0)) * spreadScale;
            addSpark(
              x,
              y,
              angle,
              speed,
              2.6 + Math.random() * 1.4,
              0.0085 + Math.random() * 0.005,
              0.036,
              DEFAULT_PALETTE[i % DEFAULT_PALETTE.length],
              5,
              2
            );
          }
          const innerCount = isMobile ? 10 : 20;
          for (let i = 0; i < innerCount; i++) {
            const angle = (TWO_PI * i) / innerCount;
            addSpark(
              x,
              y,
              angle,
              (2.7 + Math.random() * 0.35) * spreadScale,
              3.0,
              0.011,
              0.026,
              '#fff6d6',
              4,
              2
            );
          }
          spawnGlitter(x, y, isMobile ? 8 : 16);
          return;
        }

        const baseCount = isMobile ? (loud ? 15 : 12) : loud ? 32 : 24;
        const prio = loud ? 1 : 0;

        if (pattern === 'heart') {
          const count = isMobile ? 18 : 30;
          for (let i = 0; i < count; i++) {
            const t = (TWO_PI * i) / count;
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
              0.0115,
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
              0.0115,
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
              0.0085,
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
              0.0105,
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
              0.013,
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
              0.0105 + Math.random() * 0.005,
              0.038,
              colors[i % colors.length],
              5,
              prio
            );
          }
        }
      };

      const spawnRocketTo = (targetX, targetY, customPalette, loud = false, opts = {}) => {
        if (prefersReduced || (document.hidden && !opts.onExplode)) {
          opts.onExplode?.();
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
          ? Math.max(38, Math.min(56, dist / 9.5))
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
      };

      const runSignatureSequence = ({ startX, startY, onApex, onReveal, onComplete }) => {
        if (prefersReduced) {
          onApex?.();
          onReveal?.();
          onComplete?.();
          return;
        }

        // Prevent stale sequence callbacks if replayed rapidly
        clearSequenceTimers();

        const sx = startX ?? width * 0.5;
        const sy = startY ?? height * 0.78;
        const apexX = width * 0.5;
        const apexY = height * 0.24;

        spawnRocketTo(apexX, apexY, DEFAULT_PALETTE, true, {
          startX: sx,
          startY: sy,
          isHero: true,
          onExplode: () => {
            onApex?.();
            explode(apexX, apexY, 'chrysanthemum', true, DEFAULT_PALETTE, true);

            // Cleanly staggered colorful secondary bursts (each with its own pattern, no duplicates)
            const secondarySpots = [
              [0.2, 0.29, 'double', ['#ffd86b', '#ff5ea8', '#fff4d4'], 280],
              [0.8, 0.27, 'willow', ['#38d6ff', '#9c7dff', '#ffffff'], 560],
              [0.33, 0.19, 'ring', ['#ff9b54', '#ffd86b', '#ff5ea8'], 920],
              [0.67, 0.21, 'heart', ['#ff5ea8', '#ffd1e1', '#fff2f6'], 1280],
              [0.18, 0.39, 'chrysanthemum', ['#58f3c6', '#38d6ff', '#fff4c9'], 1660],
              [0.82, 0.37, 'double', ['#ffd86b', '#ff7722', '#fff6dc'], 2020],
            ];

            for (let i = 0; i < secondarySpots.length; i++) {
              const [fx, fy, pat, pal, delay] = secondarySpots[i];
              schedule(
                () => {
                  spawnRocketTo(width * fx, height * fy, pal, true, { pattern: pat });
                },
                delay,
                true
              );
            }

            // Reveal message while golden glow peaks
            schedule(
              () => {
                onReveal?.();
                spawnGlitter(width * 0.5, height * 0.34, isMobile ? 6 : 14);
              },
              680,
              true
            );

            schedule(
              () => {
                onComplete?.();
              },
              2600,
              true
            );
          },
        });
      };

      const launchVolley = (count = 4, customPalette) => {
        if (prefersReduced) return;
        for (let i = 0; i < count; i++) {
          schedule(() => {
            spawnRocketTo(
              width * (0.14 + Math.random() * 0.72),
              height * (0.14 + Math.random() * 0.36),
              customPalette,
              true
            );
          }, i * 240);
        }
      };

      const launchGrandFinale = (customPalette) => {
        if (prefersReduced) return;
        const spots = [
          [0.18, 0.28],
          [0.82, 0.26],
          [0.5, 0.16],
          [0.3, 0.33],
          [0.7, 0.31],
          [0.24, 0.2],
          [0.76, 0.19],
        ];
        for (let i = 0; i < spots.length; i++) {
          const [fx, fy] = spots[i];
          schedule(() => {
            spawnRocketTo(width * fx, height * fy, customPalette, true);
          }, i * 260);
        }
      };

      engineRef.current = {
        spawnRocketTo,
        runSignatureSequence,
        spawnConfetti,
        launchVolley,
        launchGrandFinale,
      };

      // Render loop management (stops completely when hidden or reduced-motion)
      let frameId = null;
      let running = false;
      let lastTime = performance.now();
      let lastAmbient = lastTime;

      const render = (now) => {
        if (!running) return;
        // Clamp dt for consistent speed across 30Hz, 60Hz, 120Hz displays & tab resumes
        const dt = Math.min(2.5, Math.max(0.25, (now - lastTime) / 16.667));
        lastTime = now;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, width, height);

        // 1. Twinkling stars (single pre-rendered sprite, normalized coords never jump on resize)
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          s.phase += s.speed * dt;
          const a = s.alpha * (0.55 + Math.sin(s.phase) * 0.45);
          const half = s.size * 0.5;
          ctx.globalAlpha = a;
          ctx.drawImage(starSprite, s.nx * width - half, s.ny * height - half, s.size, s.size);
        }
        ctx.globalAlpha = 1;

        // 2. Gentle sparse ambient firework when enabled & idle
        if (
          ambientRef.current &&
          now - lastAmbient > (isMobile ? 4800 : 3800) &&
          activeRockets === 0 &&
          activeParticles < (isMobile ? 16 : 36)
        ) {
          lastAmbient = now;
          spawnRocketTo(
            width * (0.16 + Math.random() * 0.68),
            height * (0.16 + Math.random() * 0.28),
            undefined,
            false
          );
        }

        // 3. Smoke puffs (cached sprite)
        if (activeSmoke > 0) {
          for (let i = 0; i < smokePool.length; i++) {
            const sm = smokePool[i];
            if (!sm.active) continue;
            sm.x += sm.vx * dt;
            sm.y += sm.vy * dt;
            sm.r = Math.min(sm.maxR, sm.r + 0.32 * dt);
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

        // 4. Additive glow layer (flashes, reflections, rockets, sparks, glitter)
        ctx.globalCompositeOperation = 'lighter';

        // Flashes + horizon reflection (sprite drawImage, zero createRadialGradient!)
        if (activeFlashes > 0) {
          const wy = height * 0.9;
          for (let i = 0; i < flashPool.length; i++) {
            const f = flashPool[i];
            if (!f.active) continue;
            const d = f.r * 2;
            ctx.globalAlpha = f.alpha;
            ctx.drawImage(f.sprite, f.x - f.r, f.y - f.r, d, d);

            if (horizonRef.current) {
              const rw = f.r * 1.15;
              const rh = 34;
              ctx.globalAlpha = f.alpha * 0.42;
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

        // Rising rockets (including Hero Rocket)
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
            r.trailHead = (r.trailHead + 1) % ROCKET_TRAIL_LEN;
            if (r.trailCount < ROCKET_TRAIL_LEN) r.trailCount += 1;

            // Trail line
            const trailLimit = r.isHero ? ROCKET_TRAIL_LEN : 7;
            const count = Math.min(r.trailCount, trailLimit);
            if (count > 1) {
              ctx.beginPath();
              for (let t = 0; t < count; t++) {
                const idx = (r.trailHead - count + t + ROCKET_TRAIL_LEN) % ROCKET_TRAIL_LEN;
                if (t === 0) ctx.moveTo(r.trailX[idx], r.trailY[idx]);
                else ctx.lineTo(r.trailX[idx], r.trailY[idx]);
              }
              ctx.globalAlpha = r.isHero ? 0.9 : 0.62;
              ctx.strokeStyle = r.isHero ? '#ff9b3d' : r.color;
              ctx.lineWidth = r.isHero ? 4.8 : 2.0;
              ctx.stroke();
            }

            if (r.isHero) {
              // Emit smoke & exhaust sparks at steady rate independent of refresh rate
              r.smokeAccum += dt;
              if (r.smokeAccum >= 1.5) {
                r.smokeAccum = 0;
                spawnSmoke(r.x, r.y + 8, isMobile ? 7 : 9);
              }
              r.sparkAccum += dt;
              if (r.sparkAccum >= 0.85) {
                r.sparkAccum = 0;
                const spCount = isMobile ? 1 : 2;
                for (let s = 0; s < spCount; s++) {
                  const col = s === 0 ? '#ffe28a' : '#ff7b29';
                  addSpark(
                    r.x + (Math.random() - 0.5) * 5,
                    r.y + 6,
                    Math.PI / 2 + (Math.random() - 0.5) * 0.9,
                    1.6 + Math.random() * 2.1,
                    2.4,
                    0.048,
                    0.08,
                    col,
                    2,
                    0
                  );
                }
              }

              // Draw glowing thruster halo via sprite
              ctx.globalAlpha = 0.92;
              ctx.drawImage(heroHaloSprite, r.x - 24, r.y - 10, 48, 48);

              // Draw rotated rocket body using fast setTransform (no save/restore)
              const rot = r.angle + Math.PI * 0.5;
              const cos = Math.cos(rot) * dpr;
              const sin = Math.sin(rot) * dpr;
              ctx.setTransform(cos, sin, -sin, cos, r.x * dpr, r.y * dpr);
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
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            } else {
              const sprite = getGlowSprite(r.color);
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

        // Firework sparks & golden glitter (zero save/restore, zero allocations)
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
                p.trailHead = (p.trailHead + 1) % PARTICLE_TRAIL_LEN;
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
              if (p.trailCount > 1) {
                ctx.beginPath();
                for (let t = 0; t < p.trailCount; t++) {
                  const idx = (p.trailHead - p.trailCount + t + PARTICLE_TRAIL_LEN) % PARTICLE_TRAIL_LEN;
                  if (t === 0) ctx.moveTo(p.trailX[idx], p.trailY[idx]);
                  else ctx.lineTo(p.trailX[idx], p.trailY[idx]);
                }
                ctx.strokeStyle = p.color;
                ctx.globalAlpha = a * 0.42;
                ctx.lineWidth = p.size * 0.72;
                ctx.stroke();
              }

              const gs = p.size * 5.2;
              const half = gs * 0.5;
              ctx.globalAlpha = a;
              ctx.drawImage(p.sprite, p.x - half, p.y - half, gs, gs);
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

        // 5. Confetti layer (normal blending, fast direct setTransform without save/restore)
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

            const cos = Math.cos(p.rotation);
            const sin = Math.sin(p.rotation);
            const wobbleX = Math.cos(p.wobble);
            ctx.setTransform(
              cos * wobbleX * dpr,
              sin * wobbleX * dpr,
              -sin * dpr,
              cos * dpr,
              p.x * dpr,
              p.y * dpr
            );
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = p.color;
            if (p.shape === 1) {
              const r = p.w * 0.45;
              ctx.fillRect(-r, -r, r * 2, r * 2);
            } else {
              ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
            }
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        ctx.globalAlpha = 1;
        frameId = window.requestAnimationFrame(render);
      };

      const startLoop = () => {
        if (running || prefersReduced || document.hidden) return;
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
      const onResize = () => {
        if (resizeTimer !== null) window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
          resizeTimer = null;
          resize(false);
        }, 150);
      };

      const onOrientationChange = () => {
        if (resizeTimer !== null) window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
          resizeTimer = null;
          resize(true);
        }, 200);
      };

      const onReduceChange = (e) => {
        prefersReduced = Boolean(e.matches);
        if (prefersReduced) {
          stopLoop();
          clearAllTimers();
          drawStaticFrame();
        } else if (!document.hidden) {
          startLoop();
        }
      };

      resize(true);
      window.addEventListener('resize', onResize, { passive: true });
      window.addEventListener('orientationchange', onOrientationChange, { passive: true });
      document.addEventListener('visibilitychange', onVisibilityChange);
      if (reduceQuery?.addEventListener) {
        reduceQuery.addEventListener('change', onReduceChange);
      }

      if (prefersReduced) {
        drawStaticFrame();
      } else {
        startLoop();
      }

      return () => {
        stopLoop();
        clearAllTimers();
        if (resizeTimer !== null) window.clearTimeout(resizeTimer);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('orientationchange', onOrientationChange);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        if (reduceQuery?.removeEventListener) {
          reduceQuery.removeEventListener('change', onReduceChange);
        }
        glowCache.clear();
        flashCache.clear();
        engineRef.current = null;
      };
    }, []);

    return <canvas ref={canvasRef} className="fireworks-canvas" aria-hidden="true" />;
  })
);

export default FireworksCanvas;
