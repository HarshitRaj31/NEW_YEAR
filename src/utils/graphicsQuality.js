/**
 * Graphics Quality Presets, Persistence & Safe Hardware Detection
 *
 * Internal canvas resolution scale & active particle limits:
 * - Low:      0.5x internal scale, max 38 particles, reduced bursts, no glow/smoke/flashes, no idle ambient animations
 * - Balanced: 0.75x internal scale, max 80 particles (default)
 * - High:     up to 1.5x internal scale (capped at devicePixelRatio), max 150 particles
 */

export const GRAPHICS_STORAGE_KEY = 'hny2027_graphics_quality';
export const QUALITY_MODES = ['high', 'balanced', 'low'];
export const DEFAULT_QUALITY = 'balanced';

export const QUALITY_PRESETS = {
  high: {
    id: 'high',
    maxScale: 1.5,
    fixedScale: null,
    maxParticles: 150,
    maxSmoke: 18,
    maxFlashes: 6,
    particleTrailLen: 5,
    rocketTrailLen: 11,
    secondaryBurstCount: 6,
    megaOuter: 68,
    megaInner: 22,
    glitter: 18,
    revealGlitter: 14,
    confettiApex: 28,
    confettiSide: 12,
    burstBase: 32,
    heartCount: 30,
    useAdditive: true,
    useFlashes: true,
    useHorizonReflection: true,
    useSmoke: true,
    useExhaustSparks: true,
    ambientInterval: 3800,
    starScale: 1.0,
    starTwinkle: true,
    simpleDraw: false,
    revealDurationScale: 1.0,
  },
  balanced: {
    id: 'balanced',
    maxScale: 0.75,
    fixedScale: 0.75,
    maxParticles: 80,
    maxSmoke: 10,
    maxFlashes: 4,
    particleTrailLen: 3,
    rocketTrailLen: 8,
    secondaryBurstCount: 4,
    megaOuter: 38,
    megaInner: 14,
    glitter: 10,
    revealGlitter: 8,
    confettiApex: 18,
    confettiSide: 8,
    burstBase: 20,
    heartCount: 22,
    useAdditive: true,
    useFlashes: true,
    useHorizonReflection: true,
    useSmoke: true,
    useExhaustSparks: true,
    ambientInterval: 5200,
    starScale: 0.8,
    starTwinkle: true,
    simpleDraw: false,
    revealDurationScale: 0.85,
  },
  low: {
    id: 'low',
    maxScale: 0.5,
    fixedScale: 0.5,
    maxParticles: 38,
    maxSmoke: 0,
    maxFlashes: 0,
    particleTrailLen: 0,
    rocketTrailLen: 4,
    secondaryBurstCount: 2,
    megaOuter: 18,
    megaInner: 6,
    glitter: 0,
    revealGlitter: 0,
    confettiApex: 10,
    confettiSide: 4,
    burstBase: 10,
    heartCount: 12,
    useAdditive: false,
    useFlashes: false,
    useHorizonReflection: false,
    useSmoke: false,
    useExhaustSparks: false,
    ambientInterval: 0, // No unnecessary background fireworks in Low mode
    starScale: 0.5,
    starTwinkle: false,
    simpleDraw: true,
    revealDurationScale: 0.4,
  },
};

export function getPreset(mode) {
  return QUALITY_PRESETS[mode] || QUALITY_PRESETS[DEFAULT_QUALITY];
}

export function loadSavedQuality() {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(GRAPHICS_STORAGE_KEY);
    if (val && QUALITY_MODES.includes(val)) return val;
  } catch {
    // Ignore storage access errors in private browsing modes
  }
  return null;
}

export function saveQuality(mode) {
  if (typeof window === 'undefined' || !QUALITY_MODES.includes(mode)) return;
  try {
    window.localStorage.setItem(GRAPHICS_STORAGE_KEY, mode);
  } catch {
    // Ignore storage access errors
  }
}

export function applyDocumentQuality(mode) {
  if (typeof document === 'undefined') return;
  const safeMode = QUALITY_MODES.includes(mode) ? mode : DEFAULT_QUALITY;
  document.documentElement.dataset.quality = safeMode;
}

/**
 * Safely inspect device hardware/network hints to *suggest* (never force)
 * Low Resolution on weaker devices.
 */
export function detectSuggestedQuality() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { suggested: DEFAULT_QUALITY, reason: null };
  }

  const memory = typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : null;
  const cores =
    typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null;
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  const coarsePointer = Boolean(
    window.matchMedia && window.matchMedia('(pointer: coarse)').matches
  );
  const isSmallMobile = window.innerWidth < 768 || coarsePointer;

  if (saveData) {
    return { suggested: 'low', reason: 'dataSaver' };
  }
  if (memory !== null && memory <= 3) {
    return { suggested: 'low', reason: 'memory' };
  }
  if (cores !== null && cores <= 4 && isSmallMobile) {
    return { suggested: 'low', reason: 'mobileHardware' };
  }
  if (memory !== null && memory <= 4 && isSmallMobile) {
    return { suggested: 'low', reason: 'mobileHardware' };
  }
  if (cores !== null && cores <= 2) {
    return { suggested: 'low', reason: 'cpu' };
  }

  return { suggested: DEFAULT_QUALITY, reason: null };
}
