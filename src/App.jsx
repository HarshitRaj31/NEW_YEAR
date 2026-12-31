import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { MessageCircle, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { celebrationAudio } from './utils/audio.js';
import {
  DEFAULT_QUALITY,
  applyDocumentQuality,
  detectSuggestedQuality,
  getPreset,
  loadSavedQuality,
  saveQuality,
} from './utils/graphicsQuality.js';
import FireworksCanvas from './components/FireworksCanvas.jsx';
import LanguageSelector from './components/LanguageSelector.jsx';
import LanguageWelcome from './components/LanguageWelcome.jsx';
import GraphicsSettings from './components/GraphicsSettings.jsx';

const CELEBRATION_PALETTE = [
  '#ffd86b',
  '#ff5ea8',
  '#38d6ff',
  '#ff9b54',
  '#9c7dff',
  '#58f3c6',
  '#fff6dc',
];

function splitTrailingSparkle(text) {
  const str = String(text || '');
  if (str.endsWith('✨')) {
    return { main: str.slice(0, -1).trimEnd(), emoji: '✨' };
  }
  return { main: str, emoji: '' };
}

const REVEAL_EASE = [0.22, 1, 0.36, 1];

const GlowingRocket = memo(function GlowingRocket() {
  return (
    <svg viewBox="0 0 116 182" className="hero-rocket-svg" aria-hidden="true">
      <defs>
        <linearGradient id="nyBody" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#efe2c6" />
          <stop offset="46%" stopColor="#fffaf0" />
          <stop offset="100%" stopColor="#c7b086" />
        </linearGradient>
        <linearGradient id="nyCone" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#b0193b" />
          <stop offset="50%" stopColor="#ff4d72" />
          <stop offset="100%" stopColor="#85102b" />
        </linearGradient>
        <linearGradient id="nyGold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#b0811e" />
          <stop offset="50%" stopColor="#ffe79e" />
          <stop offset="100%" stopColor="#946814" />
        </linearGradient>
        <linearGradient id="nyFlameOuter" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff6c4" />
          <stop offset="42%" stopColor="#ff9e2c" />
          <stop offset="100%" stopColor="rgba(255, 68, 24, 0)" />
        </linearGradient>
      </defs>

      <g className="ny-flame-group">
        <path d="M42,122 Q58,178 74,122 Z" fill="url(#nyFlameOuter)" className="ny-flame-outer" />
        <path d="M48,122 Q58,154 68,122 Z" fill="#fffbe0" className="ny-flame-inner" />
      </g>

      <path d="M38,91 L14,121 L39,113 Z" fill="url(#nyCone)" />
      <path d="M78,91 L102,121 L77,113 Z" fill="url(#nyCone)" />
      <rect x="46" y="112" width="24" height="11" rx="3" fill="#3f342c" />
      <path
        d="M38,56 C38,34 48,16 58,8 C68,16 78,34 78,56 L78,113 L38,113 Z"
        fill="url(#nyBody)"
        stroke="url(#nyGold)"
        strokeWidth="2.1"
      />
      <path d="M58,8 C48,16 39.5,31 38.2,47 L77.8,47 C76.5,31 68,16 58,8 Z" fill="url(#nyCone)" />
      <rect x="38" y="46" width="40" height="5" fill="url(#nyGold)" />
      <rect x="38" y="99" width="40" height="6" fill="url(#nyGold)" />
      <circle cx="58" cy="72" r="11.5" fill="#101a3d" stroke="url(#nyGold)" strokeWidth="3.2" />
      <circle cx="54.5" cy="68.5" r="3.4" fill="rgba(255,255,255,0.72)" />
      <path d="M58,24 L60,30 L66,32 L60,34 L58,40 L56,34 L50,32 L56,30 Z" fill="#ffe9a3" />
    </svg>
  );
});

const HorizonSvg = memo(function HorizonSvg() {
  return (
    <div className="horizon-layer" aria-hidden="true">
      <svg viewBox="0 0 1440 150" preserveAspectRatio="none" className="horizon-svg">
        <path
          d="M0,150 L0,112 L62,112 L62,88 L96,88 L96,104 L148,104 L148,66 L170,42 L192,66 L192,102 L254,102 L254,78 L300,78 L300,108 L368,108 L368,58 L412,58 L412,92 L470,92 L470,74 L526,74 L526,108 L592,108 L592,52 L618,36 L644,52 L644,106 L720,106 L720,82 L784,82 L784,108 L852,108 L852,60 L886,60 L886,90 L948,90 L948,72 L1012,72 L1012,106 L1082,106 L1082,56 L1120,56 L1120,94 L1186,94 L1186,78 L1246,78 L1246,104 L1318,104 L1318,64 L1352,64 L1352,96 L1440,96 L1440,150 Z"
          fill="rgba(4, 6, 15, 0.88)"
        />
      </svg>
      <div className="horizon-reflection" />
    </div>
  );
});

export default function App() {
  const { t, i18n } = useTranslation();

  // 'language' | 'idle' | 'launching' | 'revealed'
  const [phase, setPhase] = useState('language');
  const [canReplay, setCanReplay] = useState(false);
  const [soundOn, setSoundOn] = useState(false);

  const initialSavedQuality = useMemo(() => loadSavedQuality(), []);
  const hardwareSuggestion = useMemo(() => detectSuggestedQuality(), []);
  const [quality, setQuality] = useState(() => initialSavedQuality || DEFAULT_QUALITY);
  const [hasSavedQuality, setHasSavedQuality] = useState(() => Boolean(initialSavedQuality));
  const preset = useMemo(() => getPreset(quality), [quality]);

  useEffect(() => {
    applyDocumentQuality(quality);
  }, [quality]);

  const fireworksRef = useRef(null);
  const rocketBtnRef = useRef(null);
  const phaseRef = useRef(phase);
  const canReplayRef = useRef(canReplay);
  const isLaunchingRef = useRef(false);
  const presetRef = useRef(preset);
  phaseRef.current = phase;
  canReplayRef.current = canReplay;
  presetRef.current = preset;

  const handleQualityChange = useCallback((nextMode) => {
    setQuality(nextMode);
    setHasSavedQuality(true);
    saveQuality(nextMode);
    applyDocumentQuality(nextMode);
  }, []);

  const whatsappUrl = useMemo(() => {
    const siteUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const text = `${t('revealed.shareText')}\n${siteUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [t, i18n.language]);

  const toggleSound = useCallback((e) => {
    e.stopPropagation();
    setSoundOn((prev) => {
      const next = !prev;
      try {
        celebrationAudio.setEnabled(next);
      } catch {
        // Ignore restricted audio context errors on older mobile WebViews
      }
      return next;
    });
  }, []);

  const launchCelebration = useCallback((originCoords) => {
    if (isLaunchingRef.current || phaseRef.current === 'launching') return;
    isLaunchingRef.current = true;
    setPhase('launching');
    setCanReplay(false);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      isLaunchingRef.current = false;
      setPhase('revealed');
      setCanReplay(true);
      return;
    }

    const activePreset = presetRef.current;
    const startX = originCoords?.x ?? window.innerWidth * 0.5;
    const startY = originCoords?.y ?? window.innerHeight * 0.72;

    fireworksRef.current?.launchSignatureRocket({
      startX,
      startY,
      onApex: () => {
        fireworksRef.current?.burstConfetti(
          window.innerWidth * 0.5,
          window.innerHeight * 0.28,
          activePreset.confettiApex,
          CELEBRATION_PALETTE
        );
        celebrationAudio.playSparkle();
      },
      onReveal: () => {
        if (typeof window !== 'undefined' && window.scrollY > 0) {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        setPhase('revealed');
        fireworksRef.current?.burstConfetti(
          window.innerWidth * 0.26,
          window.innerHeight * 0.24,
          activePreset.confettiSide,
          CELEBRATION_PALETTE
        );
        fireworksRef.current?.burstConfetti(
          window.innerWidth * 0.74,
          window.innerHeight * 0.24,
          activePreset.confettiSide,
          CELEBRATION_PALETTE
        );
      },
      onComplete: () => {
        isLaunchingRef.current = false;
        setCanReplay(true);
      },
    });
  }, []);

  const handleTapRocket = useCallback(
    (e) => {
      e.stopPropagation();
      const rect = rocketBtnRef.current?.getBoundingClientRect();
      const coords = rect
        ? { x: rect.left + rect.width / 2, y: rect.top + rect.height * 0.45 }
        : { x: window.innerWidth / 2, y: window.innerHeight * 0.72 };
      launchCelebration(coords);
    },
    [launchCelebration]
  );

  const handleReplay = useCallback(
    (e) => {
      e.stopPropagation();
      if (!canReplayRef.current || phaseRef.current === 'launching') return;
      launchCelebration({ x: window.innerWidth * 0.5, y: window.innerHeight * 0.88 });
    },
    [launchCelebration]
  );

  const handleSelectWelcomeLanguage = useCallback(
    (code) => {
      i18n.changeLanguage(code);
      if (typeof window !== 'undefined' && window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      setPhase('idle');
    },
    [i18n]
  );

  const handleSkyTap = useCallback((e) => {
    if (phaseRef.current === 'language' || phaseRef.current === 'launching') return;
    if (e.target.closest('button, a, .wish-card, .lang-wrap, .gfx-wrap, .ny-topbar')) return;
    fireworksRef.current?.launchAt(e.clientX, e.clientY, CELEBRATION_PALETTE);
  }, []);

  const stopProp = useCallback((e) => e.stopPropagation(), []);

  const durScale = preset.revealDurationScale;
  const lowMode = quality === 'low';

  return (
    <MotionConfig reducedMotion="user">
      {/* Single unified pooled canvas stays mounted forever so switching languages OR quality NEVER loses state */}
      <div className="night-sky-bg" aria-hidden="true" />
      <FireworksCanvas
        ref={fireworksRef}
        palette={CELEBRATION_PALETTE}
        showHorizon
        ambientEnabled={phase !== 'language' && !lowMode}
        quality={quality}
      />
      <HorizonSvg />

      <div className={`ny-shell ${phase === 'language' ? 'is-welcome' : ''}`} onClick={handleSkyTap}>
        <header className="ny-topbar">
          <span className="ny-year-mark">
            <Sparkles size={14} aria-hidden="true" />
            <span>{phase === 'language' ? '2027' : t('idle.year')}</span>
          </span>

          <div className="ny-topbar-right">
            <button
              type="button"
              className={`ny-sound-btn ${soundOn ? 'active' : ''}`}
              onClick={toggleSound}
              aria-pressed={soundOn}
              aria-label={
                phase === 'language'
                  ? t(soundOn ? 'topbar.muteLabel' : 'topbar.unmuteLabel', { lng: 'en' })
                  : t(soundOn ? 'topbar.muteLabel' : 'topbar.unmuteLabel')
              }
              title={
                phase === 'language'
                  ? t(soundOn ? 'topbar.muteLabel' : 'topbar.unmuteLabel', { lng: 'en' })
                  : t(soundOn ? 'topbar.muteLabel' : 'topbar.unmuteLabel')
              }
            >
              {soundOn ? (
                <Volume2 size={16} aria-hidden="true" />
              ) : (
                <VolumeX size={16} aria-hidden="true" />
              )}
              <span className="sound-btn-text">
                {phase === 'language'
                  ? t(soundOn ? 'topbar.soundOn' : 'topbar.soundOff', { lng: 'en' })
                  : t(soundOn ? 'topbar.soundOn' : 'topbar.soundOff')}
              </span>
            </button>

            <GraphicsSettings
              quality={quality}
              onChange={handleQualityChange}
              suggestedQuality={hardwareSuggestion.suggested}
              hasSavedPreference={hasSavedQuality}
              lngOverride={phase === 'language' ? 'en' : null}
            />

            {phase !== 'language' && <LanguageSelector />}
          </div>
        </header>

        <main className="ny-stage">
          <AnimatePresence mode="wait">
            {phase === 'language' && (
              <LanguageWelcome
                key="state-language"
                currentLang={i18n.language}
                onSelect={handleSelectWelcomeLanguage}
              />
            )}

            {phase === 'idle' && (
              <motion.section
                key="state-idle"
                className="ny-idle"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                aria-labelledby="ny-headline"
              >
                <p className="ny-eyebrow">
                  <Sparkles size={13} aria-hidden="true" />
                  <span>{t('idle.eyebrow')}</span>
                </p>

                <h1 id="ny-headline" className="ny-headline gold-shimmer">
                  {t('idle.headline')}
                  <span className="ny-year gold-shimmer">{t('idle.year')}</span>
                </h1>

                <p className="ny-subtitle">{t('idle.subtitle')}</p>

                <div className="ny-rocket-wrap">
                  <button
                    ref={rocketBtnRef}
                    type="button"
                    className="ny-rocket-btn"
                    onClick={handleTapRocket}
                    aria-label={t('idle.rocketAria')}
                  >
                    <span className="ny-rocket-aura" aria-hidden="true" />
                    <GlowingRocket />
                  </button>
                  <div className="ny-pad-glow" aria-hidden="true" />
                </div>

                <p className="ny-tap-cue">
                  <Sparkles size={14} aria-hidden="true" />
                  <span>{t('idle.tapCue')}</span>
                </p>
              </motion.section>
            )}

            {phase === 'launching' && (
              <motion.section
                key="state-launching"
                className="ny-launching"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28 }}
                aria-live="polite"
              >
                <p className="ny-countdown-caption">{t('launching.caption')}</p>
              </motion.section>
            )}

            {phase === 'revealed' && (() => {
              const chapterParts = splitTrailingSparkle(t('revealed.chapter'));
              return (
                <motion.section
                  key="state-revealed"
                  className="ny-revealed"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.32 * durScale, ease: REVEAL_EASE }}
                  aria-labelledby="revealed-heading"
                >
                  <motion.h1
                    id="revealed-heading"
                    className="ny-revealed-title gold-shimmer"
                    initial={lowMode ? { opacity: 0 } : { opacity: 0, y: 12 }}
                    animate={lowMode ? { opacity: 1 } : { opacity: 1, y: 0 }}
                    transition={{ duration: 0.52 * durScale, ease: REVEAL_EASE }}
                  >
                    {t('revealed.title')}
                  </motion.h1>

                  <motion.article
                    className="wish-card"
                    initial={lowMode ? { opacity: 0 } : { opacity: 0, y: 16 }}
                    animate={lowMode ? { opacity: 1 } : { opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.56 * durScale,
                      delay: lowMode ? 0 : 0.08 * durScale,
                      ease: REVEAL_EASE,
                    }}
                  >
                    <div className="wish-corner tl" aria-hidden="true" />
                    <div className="wish-corner tr" aria-hidden="true" />
                    <div className="wish-corner bl" aria-hidden="true" />
                    <div className="wish-corner br" aria-hidden="true" />

                    <motion.div
                      className="wish-body"
                      initial={lowMode ? { opacity: 0 } : { opacity: 0, y: 8 }}
                      animate={lowMode ? { opacity: 1 } : { opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.48 * durScale,
                        delay: lowMode ? 0 : 0.16 * durScale,
                        ease: REVEAL_EASE,
                      }}
                    >
                      <h2 className="wish-chapter">
                        <span className="gold-shimmer">{chapterParts.main}</span>
                        {chapterParts.emoji && (
                          <span className="wish-emoji" aria-hidden="true">
                            {chapterParts.emoji}
                          </span>
                        )}
                      </h2>
                      <p>{t('revealed.p1')}</p>
                      <p>{t('revealed.p2')}</p>
                      <p>{t('revealed.p3')}</p>
                      <p>{t('revealed.p4')}</p>
                      <p>{t('revealed.p5')}</p>
                      <p className="wish-toast">{t('revealed.toast')}</p>
                      <p className="wish-finale">{t('revealed.finale')}</p>
                    </motion.div>

                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{
                        duration: 0.42 * durScale,
                        delay: lowMode ? 0 : 0.24 * durScale,
                        ease: REVEAL_EASE,
                      }}
                    >
                      <div className="wish-divider" aria-hidden="true">
                        <span />
                        <Sparkles size={14} />
                        <span />
                      </div>

                      <footer className="wish-signature">
                        <span className="sig-warm">{t('revealed.warmWishes')}</span>
                        <span className="sig-name gold-shimmer" dir="ltr">
                          {t('revealed.signature')}
                        </span>
                      </footer>
                    </motion.div>
                  </motion.article>

                  <motion.div
                    className="ny-actions"
                    initial={lowMode ? { opacity: 0 } : { opacity: 0, y: 10 }}
                    animate={lowMode ? { opacity: 1 } : { opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.44 * durScale,
                      delay: lowMode ? 0 : 0.28 * durScale,
                      ease: REVEAL_EASE,
                    }}
                  >
                    <button
                      type="button"
                      className="ny-btn-primary"
                      onClick={handleReplay}
                      disabled={!canReplay}
                    >
                      <RotateCcw size={17} aria-hidden="true" />
                      <span>{t('revealed.replay')}</span>
                    </button>

                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ny-btn-whatsapp"
                      onClick={stopProp}
                    >
                      <MessageCircle size={17} aria-hidden="true" />
                      <span>{t('revealed.whatsapp')}</span>
                    </a>
                  </motion.div>

                  <motion.p
                    className="ny-sky-tip"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{
                      duration: 0.4 * durScale,
                      delay: lowMode ? 0 : 0.34 * durScale,
                      ease: REVEAL_EASE,
                    }}
                  >
                    {t('revealed.skyTip')}
                  </motion.p>
                </motion.section>
              );
            })()}
          </AnimatePresence>
        </main>

        <footer className="ny-footer">
          {phase === 'language'
            ? t('footer.madeWithLove', { lng: 'en' })
            : t('footer.madeWithLove')}
        </footer>
      </div>
    </MotionConfig>
  );
}
