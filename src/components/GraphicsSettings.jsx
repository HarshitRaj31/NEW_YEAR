import React, { memo, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Gauge, Settings, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const OPTIONS = [
  { id: 'high', icon: Sparkles },
  { id: 'balanced', icon: SlidersHorizontal },
  { id: 'low', icon: Gauge },
];

const GraphicsSettings = memo(function GraphicsSettings({
  quality,
  onChange,
  suggestedQuality,
  hasSavedPreference,
  lngOverride,
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);

  const tr = (key) => (lngOverride ? t(key, { lng: lngOverride }) : t(key));
  const showSuggestDot = !hasSavedPreference && suggestedQuality === 'low' && quality !== 'low';

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const handleSelect = (mode) => {
    onChange(mode);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="gfx-wrap" ref={wrapRef} onClick={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        className={`ny-gfx-btn ${open ? 'active' : ''}`}
        onClick={() => setOpen((p) => !p)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={tr('settings.ariaLabel')}
        title={tr('settings.title')}
      >
        <Settings size={16} aria-hidden="true" />
        {showSuggestDot && <span className="ny-gfx-dot" aria-hidden="true" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="ny-gfx-popover"
            role="menu"
            aria-label={tr('settings.title')}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: quality === 'low' ? 0.12 : 0.18 }}
          >
            <div className="ny-gfx-head">
              <span className="ny-gfx-title">{tr('settings.title')}</span>
              {suggestedQuality === 'low' && (
                <p className="ny-gfx-hint">{tr('settings.lowHint')}</p>
              )}
            </div>

            <div className="ny-gfx-list" role="radiogroup" aria-label={tr('settings.title')}>
              {OPTIONS.map(({ id, icon: Icon }) => {
                const active = quality === id;
                const isSuggested = suggestedQuality === id && id === 'low';
                return (
                  <button
                    key={id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    className={`ny-gfx-option ${active ? 'selected' : ''}`}
                    onClick={() => handleSelect(id)}
                  >
                    <span className="ny-gfx-icon" aria-hidden="true">
                      <Icon size={16} />
                    </span>
                    <span className="ny-gfx-copy">
                      <span className="ny-gfx-name-row">
                        <span className="ny-gfx-name">{tr(`settings.${id}Title`)}</span>
                        {isSuggested && (
                          <span className="ny-gfx-badge">{tr('settings.suggested')}</span>
                        )}
                      </span>
                      <span className="ny-gfx-desc">{tr(`settings.${id}Desc`)}</span>
                    </span>
                    <span className="ny-gfx-check" aria-hidden="true">
                      {active && <Check size={15} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

export default GraphicsSettings;
