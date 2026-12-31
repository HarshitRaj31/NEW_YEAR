/**
 * Graphics Quality Presets, Persistence & Safe Hardware Detection
 * Controls actual Canvas 2D DPR, particle budgets, trails, blending, smoke,
 * flashes, confetti counts, and CSS visual effect complexity.
 */

export const GRAPHICS_STORAGE_KEY = 'hny2027_graphics_quality';
export const QUALITY_MODES = ['high', 'balanced', 'low'];
export const DEFAULT_QUALITY = 'balanced';

export const QUALITY_PRESETS = {
  high: {
    id: 'high',
    maxDpr: 2,
    fixedDpr: null,
    maxParticlesDesktop: 220,
    maxParticlesMobile: 110,
    maxSmokeDesktop: 22,
    maxSmokeMobile: 12,
    maxFlashes: 6,
    particleTrailDesktop: 6,
    particleTrailMobile: 4,
    rocketTrailLen: 12,
    secondaryBurstCount: 6,
    megaOuterDesktop: 88,
    megaOuterMobile: 44,
    megaInnerDesktop: 28,
    megaInnerMobile: 14,
    glitterDesktop: 26,
    glitterMobile: 14,
    revealGlitterDesktop: 18,
    revealGlitterMobile: 10,
    confettiApexDesktop: 38,
    confettiApexMobile: 18,
    confettiSideDesktop: 16,
    confettiSideMobile: 8,
    burstBaseDesktop: 40,
    burstBaseMobile: 20,
    heartDesktop: 38,
    heartMobile: 22,
    useAdditive: true,
    useFlashes: true,
    useHorizonReflection: true,
    useSmoke: true,
    useExhaustSparks: true,
    ambientIntervalDesktop: 3200,
    ambientIntervalMobile: 4200,
    starScale: 1.0,
    starTwinkle: true,
    simpleDraw: false,
    revealDurationScale: 1.0,
  },
  balanced: {
    id: 'balanced',
    maxDpr: 1.5,
    fixedDpr: null,
    maxParticlesDesktop: 150,
    maxParticlesMobile: 60,
    maxSmokeDesktop: 16,
    maxSmokeMobile: 8,
    maxFlashes: 5,
    particleTrailDesktop: 5,
    particleTrailMobile: 3,
    rocketTrailLen: 10,
    secondaryBurstCount: 5,
    megaOuterDesktop: 64,
    megaOuterMobile: 26,
    megaInnerDesktop: 20,
    megaInnerMobile: 10,
    glitterDesktop: 16,
    glitterMobile: 8,
    revealGlitterDesktop: 12,
    revealGlitterMobile: 6,
    confettiApexDesktop: 28,
    confettiApexMobile: 14,
    confettiSideDesktop: 12,
    confettiSideMobile: 6,
    burstBaseDesktop: 30,
    burstBaseMobile: 15,
    heartDesktop: 30,
    heartMobile: 18,
    useAdditive: true,
    useFlashes: true,
    useHorizonReflection: true,
    useSmoke: true,
    useExhaustSparks: true,
    ambientIntervalDesktop: 4200,
    ambientIntervalMobile: 5200,
    starScale: 0.9,
    starTwinkle: true,
    simpleDraw: false,
    revealDurationScale: 0.9,
  },
  low: {
    id: 'low',
    maxDpr: 0.5,
    fixedDpr: 0.5,
    maxParticlesDesktop: 48,
    maxParticlesMobile: 42,
    maxSmokeDesktop: 0,
    maxSmokeMobile: 0,
    maxFlashes: 0,
    particleTrailDesktop: 0,
    particleTrailMobile: 0,
    rocketTrailLen: 4,
    secondaryBurstCount: 2,
    megaOuterDesktop: 22,
    megaOuterMobile: 20,
    megaInnerDesktop: 8,
    megaInnerMobile: 6,
    glitterDesktop: 0,
    glitterMobile: 0,
    revealGlitterDesktop: 0,
    revealGlitterMobile: 0,
    confettiApexDesktop: 12,
    confettiApexMobile: 10,
    confettiSideDesktop: 4,
    confettiSideMobile: 4,
    burstBaseDesktop: 14,
    burstBaseMobile: 12,
    heartDesktop: 16,
    heartMobile: 14,
    useAdditive: false,
    useFlashes: false,
    useHorizonReflection: false,
    useSmoke: false,
    useExhaustSparks: false,
    ambientIntervalDesktop: 7600,
    ambientIntervalMobile: 8200,
    starScale: 0.52,
    starTwinkle: false,
    simpleDraw: true,
    revealDurationScale: 0.45,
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
