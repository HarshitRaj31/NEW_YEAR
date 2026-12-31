import React, { memo } from 'react';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const FEATURED_LANGUAGES = [
  { code: 'en', nativeLabel: 'English', subLabel: 'Continue in English' },
  { code: 'hi', nativeLabel: 'हिन्दी', subLabel: 'Hindi' },
  { code: 'bn', nativeLabel: 'বাংলা', subLabel: 'Bengali' },
];

const LanguageWelcome = memo(function LanguageWelcome({ onSelect, currentLang }) {
  const { t } = useTranslation();

  return (
    <motion.section
      key="state-language"
      className="ny-welcome"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -18, scale: 0.98 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      aria-labelledby="welcome-heading"
    >
      <div className="ny-welcome-emblem" aria-hidden="true">
        <span className="ny-emblem-line" />
        <Sparkles size={16} />
        <span className="ny-emblem-year">2027</span>
        <Sparkles size={16} />
        <span className="ny-emblem-line" />
      </div>

      <h1 id="welcome-heading" className="ny-welcome-title gold-shimmer">
        {t('welcome.heading', { lng: 'en' })}
      </h1>

      <p className="ny-welcome-sub">{t('welcome.subtitle', { lng: 'en' })}</p>

      <div className="ny-lang-cards" role="group" aria-label={t('welcome.subtitle', { lng: 'en' })}>
        {FEATURED_LANGUAGES.map((lang) => {
          const isCurrent = currentLang === lang.code;
          return (
            <button
              key={lang.code}
              type="button"
              className={`ny-lang-card ${isCurrent ? 'is-current' : ''}`}
              onClick={() => onSelect(lang.code)}
              lang={lang.code}
            >
              <span className="ny-lang-card-native">{lang.nativeLabel}</span>
              <span className="ny-lang-card-sub" lang="en">
                {lang.subLabel}
              </span>
              <span className="ny-lang-card-shine" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div className="ny-welcome-note" aria-hidden="true">
        <span />
        <Sparkles size={12} />
        <span />
      </div>
    </motion.section>
  );
});

export default LanguageWelcome;
